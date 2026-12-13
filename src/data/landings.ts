// Language landing pages. Each shows the full surah with its own translation
// first and its own introduction (original text written for this site).

import { FEATURES } from '../config/site';
import type { TranslationLang } from '../lib/surahs';
import { PAGES, type PageSeo } from '../config/seo';

export type Landing = {
  slug: string; // URL path segment
  lang: TranslationLang;
  enabled: boolean;
  /** Title, description, H1 and keywords: src/config/seo.ts. */
  seo: PageSeo;
  intro: string[];
};

export const LANDINGS: Landing[] = [
  {
    slug: 'surah-yasin-english',
        lang: 'en',
    enabled: true,
    seo: PAGES.english,
    intro: [
      'This page shows Surah Yasin, the 36th surah of the Quran, with an English translation directly under each Arabic verse. The translation is the one issued by Noor International Center and published on QuranEnc.com. It is reproduced word for word, including the translator’s footnotes, which appear in smaller text below the verses they explain.',
      'Words in square brackets are part of the translation itself. The translator adds them to make the meaning clear in English where the Arabic implies more than it states.',
      'To hear each verse while you read, press play on any verse or use “Play full surah”. You can switch to the Urdu or Hindi translation, or hide the translation completely, from Reading settings at the top of the page.',
    ],
  },
  {
    slug: 'surah-yasin-urdu',
        lang: 'ur',
    enabled: FEATURES.urduTranslation,
    seo: PAGES.urdu,
    intro: [
      'Here you can read the complete Surah Yasin with the Urdu translation by Maulana Fateh Muhammad Jalandhry shown under each Arabic verse. It is a widely used Urdu translation, set here in Nastaliq, the script most Urdu readers know from printed books.',
      'Words in brackets are the translator’s own additions, which explain the meaning in fuller Urdu. The translation text comes from Tanzil.net and is shown exactly as published there.',
      'Every verse has a play button, so you can listen to the recitation while following the Urdu. Use Reading settings to make the Arabic or the Urdu larger, or to switch to the English or Hindi translation.',
    ],
  },
  {
    slug: 'surah-yasin-hindi',
        lang: 'hi',
    enabled: FEATURES.hindiTranslation,
    seo: PAGES.hindi,
    intro: [
      'This page presents Surah Yasin in full, with the Hindi translation by Azizul Haq Al-Omari written in Devanagari under each Arabic verse. The translation is published on QuranEnc.com and is reproduced here without any changes, including the translator’s footnotes.',
      'The Arabic is shown in its original script rather than written out in Hindi letters, because the Quran is recited from the Arabic. If you are learning to recite, play each verse and follow the Arabic while you read its meaning in Hindi.',
      'Reading settings at the top of the page let you change the text size, hide the translation, or switch to English or Urdu.',
    ],
  },
];

export const enabledLandings = () => LANDINGS.filter((l) => l.enabled);
