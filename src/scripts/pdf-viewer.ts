// On-page PDF reader for /surah-yasin-pdf/ (PDF.js, self-hosted).
//
// Speed: nothing heavy loads with the page. PDF.js (legacy build, for older
// phones) and the PDF are fetched only after the page has loaded and gone
// idle. Pages render on <canvas> only when they are near the screen, and far
// pages give their memory back.
//
// The page placeholders are already in the HTML at their final size (page
// count from src/data/pdf-files.json), so nothing jumps when PDF.js arrives.
import type { PDFDocumentLoadingTask, PDFDocumentProxy, PDFWorker, RenderTask } from 'pdfjs-dist';

type Doc = { id: string; href: string; pages: number; label: string };

const viewer = document.querySelector<HTMLElement>('[data-pdf-viewer]');
if (viewer) init(viewer);

function init(viewer: HTMLElement) {
  const docs: Doc[] = JSON.parse(viewer.dataset.docs || '[]');
  const frame = viewer.querySelector<HTMLElement>('[data-pdf-frame]')!;
  const scroller = viewer.querySelector<HTMLElement>('[data-pdf-scroller]')!;
  const pagesEl = viewer.querySelector<HTMLElement>('[data-pdf-pages]')!;
  const status = viewer.querySelector<HTMLElement>('[data-pdf-status]')!;
  const pageNow = viewer.querySelector<HTMLElement>('[data-page-now]')!;
  const pageTotal = viewer.querySelector<HTMLElement>('[data-page-total]')!;
  const zoomLabel = viewer.querySelector<HTMLElement>('[data-zoom-label]')!;
  const btn = (name: string) => viewer.querySelector<HTMLButtonElement>(`[data-pdf-action="${name}"]`)!;

  // A4 width in CSS px at 100% (595.28pt at 96/72).
  const BASE_W = (595.28 * 96) / 72;
  const STEPS = [0.5, 0.67, 0.75, 0.9, 1, 1.1, 1.25, 1.5, 1.75, 2, 2.5, 3];
  const PAD = 16; // horizontal padding around pages, per side
  const narrow = matchMedia('(max-width: 1023px)');
  const idle = (fn: () => void) =>
    'requestIdleCallback' in window ? requestIdleCallback(() => fn(), { timeout: 1500 }) : setTimeout(fn, 200);

  let current = docs.find((d) => d.id === viewer.dataset.initial) ?? docs[0];
  let fit = true; // fit-to-width (default; on wide screens it is capped at 100%)
  let zoom = 1; // relative to BASE_W, used when fit is off
  let pdf: PDFDocumentProxy | null = null;
  let loading: PDFDocumentLoadingTask | null = null;
  let worker: PDFWorker | null = null; // one worker, shared by both PDFs
  let loadSeq = 0;
  const tasks = new Map<number, RenderTask>();
  const drawnAt = new Map<number, number>(); // page -> CSS width it was drawn at
  let pdfjs: typeof import('pdfjs-dist') | null = null;

  // ---------- size ----------
  function available() {
    return Math.max(200, scroller.clientWidth - PAD * 2);
  }
  function pageWidth() {
    if (!fit) return Math.round(BASE_W * zoom);
    const w = available();
    // "Fit" fills the width on phones; on desktop it never goes past 100%
    // unless the reader chose fit-to-width themselves.
    return Math.round(viewer.dataset.fitFull === 'true' || narrow.matches ? w : Math.min(w, BASE_W));
  }
  // The zoom at which a page fills the viewer's width.
  function fitZoom() {
    return available() / BASE_W;
  }
  function effectiveZoom() {
    return pageWidth() / BASE_W;
  }
  function applySize(keepPlace = true) {
    const anchor = keepPlace ? place() : null;
    pagesEl.style.setProperty('--pw', `${pageWidth()}px`);
    zoomLabel.textContent = `${Math.round(effectiveZoom() * 100)}%`;
    btn('fit').setAttribute('aria-pressed', String(fit && (viewer.dataset.fitFull === 'true' || narrow.matches || available() <= BASE_W)));
    btn('zoom-out').disabled = effectiveZoom() <= Math.min(STEPS[0], fitZoom()) + 0.001;
    btn('zoom-in').disabled = effectiveZoom() >= STEPS[STEPS.length - 1] - 0.001;
    if (anchor) restore(anchor);
    queueRedraw();
  }

  // Where the reader is: page index + how far down that page, + horizontal centre.
  function place() {
    const els = pageEls();
    const top = scroller.scrollTop;
    let i = els.findIndex((el) => el.offsetTop + el.offsetHeight > top);
    if (i < 0) i = 0;
    const el = els[i];
    return {
      i,
      f: el ? (top - el.offsetTop) / el.offsetHeight : 0,
      x: (scroller.scrollLeft + scroller.clientWidth / 2) / Math.max(1, scroller.scrollWidth),
    };
  }
  function restore(a: { i: number; f: number; x: number }) {
    const el = pageEls()[a.i];
    if (!el) return;
    scroller.scrollTop = el.offsetTop + a.f * el.offsetHeight;
    scroller.scrollLeft = a.x * scroller.scrollWidth - scroller.clientWidth / 2;
  }

  // ---------- pages ----------
  const pageEls = () => [...pagesEl.querySelectorAll<HTMLElement>('[data-page]')];

  function buildPlaceholders(n: number) {
    if (pageEls().length === n) return;
    pagesEl.textContent = '';
    for (let i = 1; i <= n; i++) {
      const p = document.createElement('div');
      p.className = 'pdf-page';
      p.dataset.page = String(i);
      p.setAttribute('role', 'img');
      p.setAttribute('aria-label', `Page ${i} of ${n}`);
      pagesEl.appendChild(p);
    }
  }

  function release(n: number) {
    tasks.get(n)?.cancel();
    tasks.delete(n);
    drawnAt.delete(n);
    const c = pagesEl.querySelector<HTMLCanvasElement>(`[data-page="${n}"] canvas`);
    if (c) {
      c.width = 0; // frees the bitmap right away on iOS
      c.height = 0;
      c.remove();
    }
  }

  async function draw(n: number) {
    if (!pdf || !pdfjs) return;
    const el = pagesEl.querySelector<HTMLElement>(`[data-page="${n}"]`);
    if (!el) return;
    const cssW = pageWidth();
    if (drawnAt.get(n) === cssW || tasks.has(n)) return;
    const seq = loadSeq;
    const page = await pdf.getPage(n);
    if (seq !== loadSeq) return;
    const base = page.getViewport({ scale: 1 });
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    let scale = (cssW / base.width) * dpr;
    // Keep each canvas under ~8 megapixels (mobile Safari's limit is ~16).
    const maxPx = 8e6;
    if (base.width * base.height * scale * scale > maxPx) scale = Math.sqrt(maxPx / (base.width * base.height));
    const vp = page.getViewport({ scale });
    const canvas = document.createElement('canvas');
    canvas.width = Math.floor(vp.width);
    canvas.height = Math.floor(vp.height);
    canvas.setAttribute('aria-hidden', 'true');
    const task = page.render({ canvas, canvasContext: canvas.getContext('2d', { alpha: false })!, viewport: vp });
    tasks.set(n, task);
    try {
      await task.promise;
    } catch (e) {
      if ((e as Error)?.name !== 'RenderingCancelledException') console.warn(e);
      return;
    } finally {
      if (tasks.get(n) === task) tasks.delete(n);
    }
    if (seq !== loadSeq) return;
    const old = el.querySelector('canvas');
    el.appendChild(canvas);
    if (old) {
      old.width = 0;
      old.height = 0;
      old.remove();
    }
    el.dataset.drawn = '';
    drawnAt.set(n, cssW);
  }

  // Which pages to draw, and in what order:
  //  - pages on screen first, one at a time (keeps the main thread free);
  //  - pages within ~1.5 screens next, only when the browser is idle;
  //  - pages further away give their memory back.
  const visible = new Set<number>();
  const near = new Set<number>();
  let pumping = false;
  const yieldNow = () => new Promise<void>((r) => setTimeout(r, 0));
  function nextPage(): { n: number; urgent: boolean } | null {
    const w = pageWidth();
    const todo = (set: Set<number>) => [...set].sort((a, b) => a - b).find((n) => drawnAt.get(n) !== w && !tasks.has(n));
    const v = todo(visible);
    if (v) return { n: v, urgent: true };
    const n = todo(near);
    return n ? { n, urgent: false } : null;
  }
  async function pump() {
    if (pumping || !pdf) return;
    pumping = true;
    try {
      for (let job = nextPage(); job && pdf; job = nextPage()) {
        if (!job.urgent) await new Promise<void>((r) => idle(r));
        const again = nextPage(); // things may have moved while waiting
        if (!again) break;
        await draw(again.n);
        await yieldNow();
      }
    } finally {
      pumping = false;
    }
  }
  const watch = (set: Set<number>, margin: string, onLeave?: (n: number) => void) =>
    new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          const n = Number((e.target as HTMLElement).dataset.page);
          if (e.isIntersecting) set.add(n);
          else {
            set.delete(n);
            onLeave?.(n);
          }
        }
        pump();
      },
      { root: scroller, rootMargin: margin },
    );
  const ioVisible = watch(visible, '0px');
  const ioNear = watch(near, '150% 0px', release);
  function observeAll() {
    for (const io of [ioVisible, ioNear]) io.disconnect();
    visible.clear();
    near.clear();
    pageEls().forEach((el) => {
      ioVisible.observe(el);
      ioNear.observe(el);
    });
  }

  let redrawTimer = 0;
  function queueRedraw() {
    clearTimeout(redrawTimer);
    redrawTimer = window.setTimeout(pump, 120);
  }

  // "Page X of Y": the page that covers the upper third of the view.
  let raf = 0;
  function updatePageNow() {
    raf = 0;
    const line = scroller.scrollTop + scroller.clientHeight / 3;
    const els = pageEls();
    let n = 1;
    for (const el of els) {
      if (el.offsetTop <= line) n = Number(el.dataset.page);
      else break;
    }
    pageNow.textContent = String(n);
  }
  scroller.addEventListener('scroll', () => (raf ||= requestAnimationFrame(updatePageNow)), { passive: true });

  // ---------- loading ----------
  async function load(doc: Doc) {
    const seq = ++loadSeq;
    current = doc;
    viewer.dataset.current = doc.id;
    tasks.forEach((t) => t.cancel());
    tasks.clear();
    drawnAt.clear();
    pagesEl.querySelectorAll('canvas').forEach((c) => {
      c.width = 0;
      c.height = 0;
      c.remove();
    });
    pagesEl.querySelectorAll<HTMLElement>('[data-drawn]').forEach((el) => delete el.dataset.drawn);
    buildPlaceholders(doc.pages);
    pageTotal.textContent = String(doc.pages);
    pageNow.textContent = '1';
    scroller.scrollTop = 0;
    applySize(false);
    status.hidden = false;
    status.textContent = 'Loading PDF…';
    viewer.setAttribute('aria-busy', 'true');
    try {
      if (!pdfjs) {
        const [lib, worker] = await Promise.all([
          import('pdfjs-dist/legacy/build/pdf.min.mjs'),
          import('pdfjs-dist/legacy/build/pdf.worker.min.mjs?url'),
        ]);
        pdfjs = lib as unknown as typeof import('pdfjs-dist');
        pdfjs.GlobalWorkerOptions.workerSrc = worker.default;
      }
      worker ??= new pdfjs.PDFWorker();
      pdf = null;
      loading?.destroy(); // closes the previous document (or its unfinished load)
      const task = pdfjs.getDocument({ url: doc.href, worker, isEvalSupported: false });
      loading = task;
      const loaded = await task.promise;
      if (seq !== loadSeq) return;
      pdf = loaded;
      if (pdf.numPages !== doc.pages) {
        buildPlaceholders(pdf.numPages);
        pageTotal.textContent = String(pdf.numPages);
        applySize(false);
      }
      status.hidden = true;
      viewer.removeAttribute('aria-busy');
      observeAll();
    } catch (e) {
      if (seq !== loadSeq) return;
      console.warn(e);
      viewer.removeAttribute('aria-busy');
      status.hidden = false;
      status.innerHTML = '';
      status.append('The PDF could not be shown here. ');
      const a = document.createElement('a');
      a.href = doc.href;
      a.textContent = 'Open the PDF';
      a.className = 'underline';
      status.append(a);
    }
  }

  // ---------- version choice (tabs, sidebar radios, mobile menu) ----------
  function choose(id: string, focusTab = false) {
    const doc = docs.find((d) => d.id === id);
    if (!doc) return;
    document.querySelectorAll<HTMLElement>('[data-pdf-tab]').forEach((t) => {
      const on = t.dataset.pdfTab === id;
      t.setAttribute('aria-selected', String(on));
      t.tabIndex = on ? 0 : -1;
      if (on && focusTab) t.focus();
    });
    document.querySelectorAll<HTMLInputElement>('input[name="pdf-version"]').forEach((r) => (r.checked = r.value === id));
    document.querySelectorAll<HTMLAnchorElement>('[data-pdf-download]').forEach((a) => {
      a.href = doc.href;
      a.setAttribute('aria-label', `Download PDF: ${doc.label}`);
    });
    document.querySelectorAll<HTMLElement>('[data-pdf-chosen]').forEach((el) => (el.textContent = doc.label));
    if (doc.id !== current.id || !pdf) load(doc);
  }
  const tabs = [...document.querySelectorAll<HTMLElement>('[data-pdf-tab]')];
  tabs.forEach((t, i) => {
    t.addEventListener('click', () => choose(t.dataset.pdfTab!));
    t.addEventListener('keydown', (e) => {
      const k = e.key;
      if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(k)) return;
      e.preventDefault();
      const j = k === 'Home' ? 0 : k === 'End' ? tabs.length - 1 : (i + (k === 'ArrowRight' ? 1 : -1) + tabs.length) % tabs.length;
      choose(tabs[j].dataset.pdfTab!, true);
    });
  });
  document.querySelectorAll<HTMLInputElement>('input[name="pdf-version"]').forEach((r) =>
    r.addEventListener('change', () => r.checked && choose(r.value)),
  );

  // ---------- toolbar ----------
  btn('zoom-in').addEventListener('click', () => {
    const z = effectiveZoom();
    zoom = STEPS.find((s) => s > z + 0.01) ?? STEPS[STEPS.length - 1];
    fit = false;
    applySize();
  });
  btn('zoom-out').addEventListener('click', () => {
    const z = effectiveZoom();
    // On a phone, fit-to-width is smaller than the smallest step: stop there.
    const steps = [...STEPS, fitZoom()].sort((a, b) => b - a);
    const next = steps.find((s) => s < z - 0.01) ?? steps[steps.length - 1];
    if (next === fitZoom()) {
      fit = true;
      viewer.dataset.fitFull = 'true';
    } else {
      zoom = next;
      fit = false;
    }
    applySize();
  });
  btn('fit').addEventListener('click', () => {
    fit = true;
    viewer.dataset.fitFull = 'true';
    applySize();
  });

  // Fullscreen: the real Fullscreen API where it exists; otherwise (iPhone)
  // the viewer simply covers the screen.
  const fsBtn = btn('fullscreen');
  const isFs = () => document.fullscreenElement === frame || frame.hasAttribute('data-fs');
  function syncFs() {
    const on = isFs();
    fsBtn.setAttribute('aria-pressed', String(on));
    fsBtn.setAttribute('aria-label', on ? 'Exit full screen' : 'Full screen');
    document.documentElement.toggleAttribute('data-pdf-fs', on);
    applySize();
  }
  fsBtn.addEventListener('click', async () => {
    if (isFs()) {
      if (document.fullscreenElement) await document.exitFullscreen().catch(() => {});
      frame.removeAttribute('data-fs');
    } else if (document.fullscreenEnabled && frame.requestFullscreen) {
      try {
        await frame.requestFullscreen();
      } catch {
        frame.setAttribute('data-fs', '');
      }
    } else {
      frame.setAttribute('data-fs', '');
    }
    syncFs();
    scroller.focus({ preventScroll: true });
  });
  document.addEventListener('fullscreenchange', syncFs);
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && frame.hasAttribute('data-fs')) {
      frame.removeAttribute('data-fs');
      syncFs();
    }
  });

  // Re-fit when the viewer changes width (rotation, sidebar, full screen).
  let lastW = scroller.clientWidth;
  new ResizeObserver(() => {
    if (scroller.clientWidth === lastW) return;
    lastW = scroller.clientWidth;
    if (fit) applySize();
  }).observe(scroller);

  // ---------- print ----------
  document.querySelectorAll<HTMLButtonElement>('[data-pdf-print]').forEach((b) =>
    b.addEventListener('click', () => printPdf(current.href)),
  );

  // ---------- start ----------
  buildPlaceholders(current.pages);
  applySize(false);
  viewer.dataset.ready = '';
  const start = () => choose(current.id);
  // Wait until the page itself has finished loading, then for a quiet moment.
  if (document.readyState === 'complete') idle(start);
  else addEventListener('load', () => idle(start), { once: true });
}

// Desktop browsers print a PDF from a hidden frame. Phones can't, so there the
// PDF opens in a new tab, where the system viewer offers Print / Share.
function printPdf(href: string) {
  const phone = matchMedia('(pointer: coarse)').matches || (navigator as Navigator & { pdfViewerEnabled?: boolean }).pdfViewerEnabled === false;
  if (phone) {
    window.open(href, '_blank', 'noopener');
    return;
  }
  document.querySelector('iframe[data-print-frame]')?.remove();
  const f = document.createElement('iframe');
  f.dataset.printFrame = '';
  f.title = 'Print';
  f.setAttribute('aria-hidden', 'true');
  f.style.cssText = 'position:fixed;right:0;bottom:0;width:1px;height:1px;border:0;opacity:0;pointer-events:none';
  f.src = href;
  f.addEventListener('load', () => {
    try {
      setTimeout(() => {
        f.contentWindow?.focus();
        f.contentWindow?.print();
      }, 100);
    } catch {
      window.open(href, '_blank', 'noopener');
    }
  });
  document.body.appendChild(f);
}
