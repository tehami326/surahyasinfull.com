// Reading views (tabs), jump to verse, resume reading, footnote toggles.

const root = document.documentElement;
const controls = document.querySelector<HTMLElement>('[data-reading-controls]');
const tabsBar = document.querySelector<HTMLElement>('[data-view-tabs]');
const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const views = (root.dataset.views || '').split(' ').filter(Boolean);

export const currentView = () => root.dataset.view || 'verses';

/**
 * Off-screen verses skip layout (content-visibility in global.css), so their
 * heights are only estimates. Before any long jump, lay them all out once so
 * the scroll lands exactly. Costs one layout, and only when a reader jumps.
 */
export function layoutAllVerses() {
  root.setAttribute('data-cv-off', '');
}

/** The element showing verse n in the current view. */
function verseEl(n: number) {
  return document.getElementById(currentView() === 'mushaf' ? `m-${n}` : `verse-${n}`);
}

function flash(el: HTMLElement) {
  el.setAttribute('data-flash', '');
  setTimeout(() => el.removeAttribute('data-flash'), 1600);
}

export function goToVerse(n: number, { focus = true, smooth = true } = {}) {
  if (currentView() === 'virtues') setView('verses', { save: false, keepPlace: false });
  const el = verseEl(n);
  if (!el) return;
  layoutAllVerses();
  el.scrollIntoView({ behavior: smooth && !reduceMotion ? 'smooth' : 'instant', block: 'start' });
  if (currentView() === 'verses') history.replaceState(null, '', `#verse-${n}`);
  else if (location.hash) history.replaceState(null, '', location.pathname);
  flash(el);
  if (focus) {
    el.setAttribute('tabindex', '-1');
    el.focus({ preventScroll: true });
  }
}

// --- Tabs -----------------------------------------------------------------
let current = 0; // verse at the top of the screen (kept up to date below)

function syncTabs() {
  document.querySelectorAll<HTMLElement>('[data-tab]').forEach((t) => {
    const on = t.dataset.tab === currentView();
    t.setAttribute('aria-selected', String(on));
    t.tabIndex = on ? 0 : -1;
  });
}

/** First verse that starts at or below the top edge (under the sticky tabs). */
function placeIn(view: string, edge: number) {
  const sel = view === 'mushaf' ? '[data-m]' : view === 'verses' ? '[data-verse]' : '';
  if (!sel) return 0;
  for (const el of document.querySelectorAll<HTMLElement>(sel)) {
    const r = el.getClientRects()[0] ?? el.getBoundingClientRect();
    if (r.top >= edge - 4) return Number(el.dataset.m ?? el.dataset.verse);
  }
  return 0;
}

export function setView(v: string, { save = true, keepPlace = true } = {}) {
  if (!views.includes(v)) return;
  const before = currentView();
  if (save) {
    try {
      localStorage.setItem('sy:view', v);
    } catch {}
  }
  if (v === before) return;
  // Were we already reading below the tabs? Then keep the reader's place.
  const tabsBottom = tabsBar?.getBoundingClientRect().bottom ?? 0;
  const panelTop = document.getElementById(`panel-${before}`)?.getBoundingClientRect().top ?? 0;
  const reading = panelTop < tabsBottom;
  const place = placeIn(before, tabsBottom);
  root.dataset.view = v;
  syncTabs();
  if (!reading) return;
  if (keepPlace && place && v !== 'virtues') {
    goToVerse(place, { focus: false, smooth: false });
  } else {
    const top = (document.getElementById(`panel-${v}`)?.getBoundingClientRect().top ?? 0) + scrollY - tabsBottom - 8;
    scrollTo({ top, behavior: 'instant' });
  }
}

if (tabsBar && views.length > 1) {
  syncTabs();
  const tabs = [...tabsBar.querySelectorAll<HTMLElement>('[data-tab]')];
  tabsBar.addEventListener('click', (e) => {
    const t = (e.target as Element).closest<HTMLElement>('[data-tab]');
    if (t) setView(t.dataset.tab!);
  });
  // Arrow keys move between tabs (WAI-ARIA tabs pattern).
  tabsBar.addEventListener('keydown', (e) => {
    const i = tabs.indexOf(document.activeElement as HTMLElement);
    if (i < 0) return;
    const step = ({ ArrowRight: 1, ArrowLeft: -1, Home: -i, End: tabs.length - 1 - i } as Record<string, number>)[e.key];
    if (step === undefined) return;
    e.preventDefault();
    const next = tabs[(i + step + tabs.length) % tabs.length];
    next.focus();
    setView(next.dataset.tab!);
  });
}

// --- Jump to verse ----------------------------------------------------------
const max = Number(controls?.dataset.verses) || 0;
document.querySelector<HTMLFormElement>('form[data-jump]')?.addEventListener('submit', (e) => {
  e.preventDefault();
  const input = (e.currentTarget as HTMLFormElement).elements.namedItem('v') as HTMLInputElement;
  const n = Math.round(Number(input.value));
  if (n >= 1 && n <= max) {
    goToVerse(n);
    input.blur();
  }
});

// --- Resume reading ---------------------------------------------------------
if (controls) {
  const key = `sy:last:${controls.dataset.slug}`;
  let saved = 0;
  try {
    saved = Number(JSON.parse(localStorage.getItem(key) || '{}').v) || 0;
  } catch {}
  const box = controls.querySelector<HTMLElement>('[data-resume]');
  if (box && saved > 3 && saved <= max && !location.hash) {
    box.querySelector('[data-resume-n]')!.textContent = String(saved);
    const link = box.querySelector<HTMLAnchorElement>('[data-resume-link]')!;
    link.href = `#verse-${saved}`;
    link.addEventListener('click', (e) => {
      e.preventDefault();
      box.hidden = true;
      goToVerse(saved);
    });
    box.querySelector('[data-resume-dismiss]')?.addEventListener('click', () => (box.hidden = true));
    box.hidden = false;
  }

  // Remember the verse at the top of the screen (saved at most every 1.5s).
  let timer = 0;
  const seen = new Set<HTMLElement>();
  const num = (el: HTMLElement) => Number(el.dataset.verse ?? el.dataset.m);
  const io = new IntersectionObserver(
    (entries) => {
      for (const e of entries) e.isIntersecting ? seen.add(e.target as HTMLElement) : seen.delete(e.target as HTMLElement);
      const top = [...seen].map(num).sort((a, b) => a - b)[0];
      if (!top || top === current) return;
      current = top;
      clearTimeout(timer);
      timer = window.setTimeout(() => {
        try {
          localStorage.setItem(key, JSON.stringify({ v: current, t: Date.now() }));
        } catch {}
      }, 1500);
    },
    { rootMargin: '-120px 0px -55% 0px' },
  );
  document.querySelectorAll<HTMLElement>('[data-verse], [data-m]').forEach((el) => io.observe(el));
}

// --- Links inside the page ------------------------------------------------
document.addEventListener('click', (e) => {
  const a = (e.target as Element).closest?.<HTMLAnchorElement>('a[href^="#"]');
  if (!a) return;
  // Mushaf verse-end marker: show that verse with its translation.
  if (a.dataset.toVerse) {
    e.preventDefault();
    setView('verses', { save: false, keepPlace: false });
    goToVerse(Number(a.dataset.toVerse));
    return;
  }
  if (a.getAttribute('href') === '#main') return;
  layoutAllVerses();
  // A footnote marker opens its (collapsed) notes.
  const target = document.getElementById(a.getAttribute('href')!.slice(1));
  const notes = target?.closest('details');
  if (notes) notes.open = true;
});

// Opening a shared link such as /#verse-40: the browser's own jump used
// estimated heights, so redo it once everything is laid out.
if (/^#(verse|fn)-[\w-]+$/.test(location.hash)) {
  const target = document.getElementById(location.hash.slice(1));
  if (target) {
    const notes = target.closest('details');
    if (notes) notes.open = true;
    layoutAllVerses();
    let userMoved = false;
    const stop = () => (userMoved = true);
    for (const ev of ['wheel', 'touchstart', 'keydown', 'pointerdown']) addEventListener(ev, stop, { once: true, passive: true });
    const align = () => !userMoved && target.scrollIntoView({ block: 'start', behavior: 'instant' });
    requestAnimationFrame(align);
    // Web fonts arriving later change line heights: align again once they are in.
    document.fonts?.ready.then(() => requestAnimationFrame(align));
  }
}
