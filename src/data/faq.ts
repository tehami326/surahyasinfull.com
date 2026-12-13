// Home page FAQ: the single source for both the visible accordion and the
// FAQPage JSON-LD, so the two can never differ. Answers are original text.
// Numbers, names and sources come from the validated data and config, never
// typed by hand. Answer HTML may use <p>, <a>, <strong>, <span lang>;
// links are root-relative here and made absolute for the JSON-LD.
// Rules (owner's brief): 40–80 words per answer, at most one internal link,
// no virtue claims, no single interpretation of the opening letters.

import { FEATURES } from '../config/site';
import { RECITERS } from '../config/audio';
import { availableTranslations, getSurah } from '../lib/surahs';

export type FaqItem = { q: string; html: string };

const words = (html: string) => html.replace(/<[^>]+>/g, ' ').split(/\s+/).filter((w) => /[\p{L}\p{N}]/u.test(w)).length;
const NUM: Record<number, string> = { 2: 'Two', 3: 'Three', 4: 'Four', 5: 'Five', 6: 'Six' };
const list = (xs: string[]) => `${xs.slice(0, -1).join(', ')} and ${xs.at(-1)}`;

export function homeFaqs(): FaqItem[] {
  const { data } = getSurah('yasin');
  const m = data.meta;
  const langs = availableTranslations(data);
  const en = data.translations.en;
  const ur = data.translations.ur;
  const juz2 = m.juz.find((j) => j.fromVerse > 1)!;
  const makki = m.revelation === 'Meccan';
  const name = `<span lang="ar" dir="rtl">${m.nameArabic}</span>`;

  const items: (FaqItem | false)[] = [
    {
      q: 'What is Surah Yasin?',
      html: `<p>Surah Yasin is the ${data.surah}th chapter (surah) of the Quran. It has ${m.verses} verses and was revealed in ${makki ? 'Makkah' : 'Madinah'}. It confirms the message of the Prophet Muhammad ﷺ, tells the story of a town that rejected its messengers, points to signs in nature such as the night, the sun and the moon, and ends by speaking about the resurrection and the Day of Judgement.</p>`,
    },
    {
      q: 'How many verses are in Surah Yasin?',
      html: `<p>Surah Yasin has ${m.verses} verses (ayat), from “Ya Sin” to the final verse. The Bismillah at its start is not counted as one of its verses. The verses are grouped into ${m.rukus} sections called rukus, which begin at verses ${list(m.rukuStarts.map(String))}. Every verse also has its own page with its translations and audio, starting with <a href="/ayat/1/">the first verse</a>.</p>`,
    },
    {
      q: 'Which juz and para is Surah Yasin in?',
      html: `<p>It starts in Juz ${m.juz[0].juz} and continues into Juz ${juz2.juz}. In South Asia a juz is usually called a para, so you will also hear Para ${m.juz[0].juz} and Para ${juz2.juz}. Verses 1 to ${juz2.fromVerse - 1} are in Juz ${m.juz[0].juz}, and Juz ${juz2.juz} begins at verse ${juz2.fromVerse}, partway through the story of the town and its messengers.</p>`,
    },
    {
      q: 'Is Surah Yasin Makki or Madani?',
      html: makki
        ? `<p>It is a Makki surah, which means it was revealed in Makkah, before the Prophet Muhammad ﷺ migrated to Madinah. In the traditional order of revelation recorded in the Tanzil metadata, it is number ${m.revelationOrder}. Like many Makki surahs, it centres on belief: the truth of the message, the signs of Allah in creation, and life after death.</p>`
        : `<p>It is a Madani surah, revealed in Madinah after the Prophet Muhammad ﷺ migrated there. In the traditional order of revelation recorded in the Tanzil metadata, it is number ${m.revelationOrder}.</p>`,
    },
    {
      q: 'What does "Ya Sin" mean?',
      html: `<p>Ya Sin (${name}) is made of two separate Arabic letters, ya and sin. They are among the <em>huruf muqatta‘at</em>, the “disconnected letters” that open 29 surahs of the Quran. Scholars have suggested different explanations for them, but none is certain, and their full meaning is known to Allah. The surah takes its name from these two letters, which form its first verse.</p>`,
    },
    {
      q: 'Can I read Surah Yasin full Arabic text online?',
      html: `<p>Yes. All ${m.verses} verses are on this page in the Uthmani script from the Tanzil Project, shown exactly as published. You can read them as continuous Mushaf text or verse by verse, make the letters larger, switch to a simpler Arabic font, or jump straight to any verse. The site also remembers where you stopped, so you can carry on later.</p>`,
    },
    {
      q: 'Can I download Surah Yasin full PDF for free?',
      html: `<p>Yes, both PDFs are free, with no sign-up. One has the Arabic only, set in mushaf-style A4 pages; the other has the Arabic with the English translation. The text in them is real and selectable, not a scan. You can look through either file on the <a href="/surah-yasin-pdf/">Surah Yasin PDF page</a> before you download or print it.</p>`,
    },
    langs.includes('ur') && ur && {
      q: 'Is Surah Yasin available with Urdu translation?',
      html: `<p>Yes. The translation by ${ur.translator}, from ${ur.source}, is shown in Urdu under every verse, in Nastaliq script and without any changes. Open the <a href="/surah-yasin-urdu/">Urdu translation page</a>, or choose Urdu from the translation menu on this page; your choice is remembered the next time you visit.</p>`,
    },
    {
      q: 'Is there a Surah Yasin English translation?',
      html: `<p>Yes. The English translation published by ${en.publisher}, from ${en.source}, appears under each verse, and the translator’s notes sit under a small “Notes” button so they don’t interrupt your reading. English is the default on this page, and the <a href="/surah-yasin-english/">English page</a> opens straight to the verse-by-verse view.</p>`,
    },
    FEATURES.banglaTranslation && {
      q: 'Can I read Surah Yasin in Bangla?',
      html: `<p>Yes. The Bengali translation is shown under every verse on the <a href="/surah-yasin-bangla/">Bangla page</a>, word for word as its publisher released it, so you can read the Arabic and its meaning together.</p>`,
    },
    {
      q: 'Can I listen to Surah Yasin online?',
      html: `<p>Yes. You can play the whole surah from the Bismillah to the last verse, or start from any verse. ${NUM[RECITERS.length] ?? RECITERS.length} reciters are available: ${list(RECITERS.map((r) => r.name))}. The verse being recited is highlighted, and you can repeat a verse or change the speed. The <a href="/surah-yasin-audio/">listen page</a> has more about each reciter.</p>`,
    },
    {
      q: 'What is Surah Yasin ayat 9 about?',
      html: `<p>Verse 9 paints a picture of people who refused to believe: a barrier set in front of them, another behind them, and a covering over them, so that they do not see. The verses around it (7–10) describe those who would not believe whether they were warned or not. This summary follows the English translation by ${en.publisher}; <a href="/ayat/9/">read ayat 9</a> in Arabic with every translation.</p>`,
    },
    {
      q: 'What are the benefits of Surah Yasin?',
      html: FEATURES.benefitsPage
        ? `<p>Many narrations about the special virtues of this surah are weak, and some are not reliable at all, so we make no claims about them here. Muslims recite it as part of the Quran. The <a href="/surah-yasin-benefits/">benefits page</a> lists the best-known narrations, each with its source and how scholars graded it, so you can judge them for yourself.</p>`
        : `<p>Many narrations about the special virtues of this surah are weak, and some are not reliable at all, so we make no claims about them here. Muslims recite it as part of the Quran. A page listing the best-known narrations, each with its source and how scholars graded it, is coming soon, once every reference has been checked.</p>`,
    },
    {
      q: 'Can I download Surah Yasin full image or calligraphy?',
      html: `<p>Yes. There are free images made from the same verified Arabic text: each mushaf-style page, one tall picture of the whole surah, and three designs of its name, ${name}. Each one comes as a high-resolution PNG and JPG. The <a href="/surah-yasin-image/">images page</a> also explains how to share them with credit to the Tanzil Project.</p>`,
    },
  ];

  const faqs = items.filter((f): f is FaqItem => !!f);
  // Guard the brief's rules at build time.
  for (const f of faqs) {
    const n = words(f.html);
    if (n < 40 || n > 80) throw new Error(`FAQ "${f.q}": answer has ${n} words (40–80)`);
    if ((f.html.match(/<a /g) ?? []).length > 1) throw new Error(`FAQ "${f.q}": more than one link`);
  }
  return faqs;
}

export const faqWordCount = words;
