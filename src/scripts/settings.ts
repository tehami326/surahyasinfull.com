// Reading settings: keeps the form, <html> attributes and localStorage in step.
// HeadBootstrap.astro applies the saved values before first paint; this script
// only handles changes. Storage is optional: every access is in try/catch.

export type Settings = {
  tr?: 'en' | 'ur' | 'hi';
  mode?: 'full' | 'arabic';
  arfont?: 'amiri' | 'simple';
  translit?: boolean;
  ar?: number; // Arabic size, px
  trs?: number; // translation size, px
};

const KEY = 'sy:settings';
const DEFAULTS = { ar: 28, trs: 16 };
const root = document.documentElement;

function load(): Settings {
  try {
    return JSON.parse(localStorage.getItem(KEY) || '{}') || {};
  } catch {
    return {};
  }
}

function save(s: Settings) {
  try {
    localStorage.setItem(KEY, JSON.stringify(s));
  } catch {
    /* storage blocked: settings last for this page only */
  }
}

function apply(s: Settings) {
  const available = (root.dataset.trAvailable ?? '').split(' ');
  if (s.tr && available.includes(s.tr)) root.dataset.tr = s.tr;
  if (s.mode === 'arabic') root.dataset.mode = 'arabic';
  else delete root.dataset.mode;
  if (s.arfont === 'simple') root.dataset.arfont = 'simple';
  else delete root.dataset.arfont;
  if (s.translit) root.dataset.translitOn = '';
  else delete root.dataset.translitOn;
  root.style.setProperty('--arabic-size', `${s.ar ?? DEFAULTS.ar}px`);
  root.style.setProperty('--translation-size', `${s.trs ?? DEFAULTS.trs}px`);
  document.dispatchEvent(new CustomEvent('sy:settings', { detail: s }));
}

/** Reads a size variable ("28px" or "1.75rem") as whole pixels. */
function cssPx(name: string): number | undefined {
  const raw = getComputedStyle(root).getPropertyValue(name).trim();
  const n = parseFloat(raw);
  if (!Number.isFinite(n)) return undefined;
  return Math.round(raw.endsWith('rem') ? n * parseFloat(getComputedStyle(root).fontSize) : n);
}

const form = document.querySelector<HTMLFormElement>('form[data-settings]');

function syncForm() {
  if (!form) return;
  const els = form.elements as HTMLFormControlsCollection & Record<string, any>;
  const tr = root.dataset.tr;
  form.querySelectorAll<HTMLInputElement>('input[name="tr"]').forEach((r) => (r.checked = r.value === tr));
  form.querySelectorAll<HTMLInputElement>('input[name="arfont"]').forEach(
    (r) => (r.checked = r.value === (root.dataset.arfont === 'simple' ? 'simple' : 'amiri')),
  );
  if (els.arabicOnly) els.arabicOnly.checked = root.dataset.mode === 'arabic';
  if (els.translit) els.translit.checked = 'translitOn' in root.dataset;
  const ar = cssPx('--arabic-size') ?? DEFAULTS.ar;
  const trs = cssPx('--translation-size') ?? DEFAULTS.trs;
  if (els.ar) els.ar.value = String(ar);
  if (els.trs) els.trs.value = String(trs);
  form.querySelector('[data-out="ar"]')!.textContent = `${ar}px`;
  form.querySelector('[data-out="trs"]')!.textContent = `${trs}px`;
}

if (form) {
  syncForm();

  form.addEventListener('input', () => {
    const data = new FormData(form);
    const s: Settings = {
      ...load(),
      arfont: data.get('arfont') === 'simple' ? 'simple' : 'amiri',
      ...(form.elements.namedItem('translit') ? { translit: data.get('translit') === 'on' } : {}),
      ar: Number(data.get('ar')),
      trs: Number(data.get('trs')),
    };
    // A language landing page shows its own language first; changing it here
    // is still remembered for the rest of the site.
    save(s);
    apply(s);
    syncForm();
  });

  form.querySelector('[data-reset]')?.addEventListener('click', () => {
    // Reset covers font and sizes only; the translation is chosen in the control bar.
    const cur = load();
    const s: Settings = { tr: cur.tr, mode: cur.mode };
    save(s);
    apply(s);
    syncForm();
  });
}

/** Translation choice from the control bar: a language, or Arabic only. */
export function setTranslation(choice: 'en' | 'ur' | 'hi' | 'arabic') {
  const s: Settings = { ...load() };
  if (choice === 'arabic') s.mode = 'arabic';
  else {
    s.tr = choice;
    s.mode = 'full';
  }
  save(s);
  apply(s);
  syncForm();
}
