// Copy and share for every verse, via one delegated click listener.
// Text is read from the rendered page, so it is exactly what the reader sees.

const root = document.documentElement;
const list = document.querySelector<HTMLElement>('[data-verse-list]');

function announce(message: string) {
  const el = document.getElementById('sy-toast');
  if (!el) return;
  el.textContent = message;
  el.dataset.show = '';
  clearTimeout(Number(el.dataset.timer));
  el.dataset.timer = String(window.setTimeout(() => delete el.dataset.show, 2200));
}

function verseUrl(n: number) {
  return `${location.origin}${location.pathname}#verse-${n}`;
}

function verseText(n: number): string {
  const article = document.getElementById(`verse-${n}`);
  if (!article || !list) return '';
  const surahName = list.dataset.surahName ?? '';
  const surahNo = list.dataset.surah ?? '';
  const ar = article.querySelector('[data-ar]')?.textContent ?? '';
  const lines = [`${ar} ﴿${n}﴾`];

  const lang = root.dataset.mode === 'arabic' ? null : root.dataset.tr;
  if (lang) {
    const tr = article.querySelector(`[data-tr-lang="${lang}"] [data-tr-text]`)?.textContent?.trim();
    if (tr) lines.push('', tr);
  }
  const credit = lang ? list.dataset[`credit${lang[0].toUpperCase()}${lang.slice(1)}`] : '';
  lines.push('', `Surah ${surahName} ${surahNo}:${n}${credit ? ` (${credit})` : ''}`, verseUrl(n));
  return lines.join('\n');
}

async function copy(text: string, done: string) {
  try {
    await navigator.clipboard.writeText(text);
    announce(done);
  } catch {
    announce('Copy failed. Select the text to copy it.');
  }
}

document.addEventListener('click', async (event) => {
  const btn = (event.target as Element).closest<HTMLButtonElement>('[data-action]');
  if (!btn) return;
  const n = Number(btn.dataset.v);
  if (btn.dataset.action === 'copy') {
    await copy(verseText(n), `Verse ${n} copied`);
  } else if (btn.dataset.action === 'share') {
    const title = `Surah ${list?.dataset.surahName ?? ''}, verse ${n}`;
    if (navigator.share) {
      try {
        await navigator.share({ title, text: verseText(n), url: verseUrl(n) });
      } catch {
        /* user closed the share sheet */
      }
    } else {
      await copy(verseUrl(n), 'Link copied');
    }
  }
});
