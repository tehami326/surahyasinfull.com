const ARABIC_INDIC = ['٠', '١', '٢', '٣', '٤', '٥', '٦', '٧', '٨', '٩'];

/** 12 -> "١٢" (Arabic-Indic digits, used inside the verse-end marker). */
export function toArabicDigits(n: number): string {
  return String(n).replace(/\d/g, (d) => ARABIC_INDIC[+d]);
}

/**
 * Splits a translation into plain text and footnote markers so markers can be
 * shown as links. Display only: joining the parts gives back the exact text.
 */
export function splitFootnoteMarkers(text: string): ({ type: 'text'; value: string } | { type: 'mark'; value: string })[] {
  const parts: ({ type: 'text'; value: string } | { type: 'mark'; value: string })[] = [];
  let last = 0;
  for (const m of text.matchAll(/\[(\d+)\]/g)) {
    if (m.index! > last) parts.push({ type: 'text', value: text.slice(last, m.index) });
    parts.push({ type: 'mark', value: m[1] });
    last = m.index! + m[0].length;
  }
  if (last < text.length) parts.push({ type: 'text', value: text.slice(last) });
  return parts;
}

export const LANG_LABEL = { en: 'English', ur: 'Urdu', hi: 'Hindi' } as const;
export const LANG_NATIVE = { en: 'English', ur: 'اردو', hi: 'हिन्दी' } as const;

/**
 * Splits verse text into groups that must not be separated by a line break:
 * a stand-alone pause sign (ۖ ۗ ۘ ۙ ۚ ۛ ۜ) stays with the word before it, and
 * the hizb sign ۞ with the word after it. Display only and lossless:
 * groups.join(' ') === text, character for character.
 */
export function arabicGroups(text: string): string[] {
  const words = text.split(' ');
  const groups: string[][] = [];
  let carry: string[] = [];
  for (const w of words) {
    if (/^[\u06D6-\u06DC]+$/u.test(w) && groups.length && !carry.length) {
      groups[groups.length - 1].push(w);
    } else if (w === '\u06DE') {
      carry.push(w);
    } else {
      groups.push([...carry, w]);
      carry = [];
    }
  }
  if (carry.length) groups.push(carry);
  const out = groups.map((g) => g.join(' '));
  if (out.join(' ') !== text) throw new Error('arabicGroups must be lossless');
  return out;
}
