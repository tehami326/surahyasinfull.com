// Typed access to the generated surah data. Pages and components import from
// here, never from the JSON directly. Adding Al-Mulk or Al-Kahf later means:
// add it to scripts/sources.mjs SURAHS, run `npm run data:build`, then add an
// entry to REGISTRY below.

import { z } from 'astro/zod';
import { FEATURES } from '../config/site';
import yasinJson from '../data/surahs/yasin.json';

const VerseTranslation = z.object({
  text: z.string().min(1),
  /** Translator's footnotes, verbatim, e.g. "[1260] See footnote to 2:1." */
  footnotes: z.string().min(1).optional(),
});

const Verse = z.object({
  n: z.number().int().positive(),
  ar: z.string().min(1),
  tr: z.object({
    en: VerseTranslation.optional(),
    ur: VerseTranslation.optional(),
    hi: VerseTranslation.optional(),
  }),
  translit: z.string().min(1).optional(),
});

const TranslationCredit = z.object({
  id: z.string(),
  version: z.string(),
  title: z.string(),
  publisher: z.string().nullable(),
  translator: z.string().nullable(),
  source: z.string(),
  sourceUrl: z.string().url(),
  rawFile: z.string(),
  /** Source's own info block, kept verbatim as its terms require. */
  info: z.string(),
});

const SurahData = z.object({
  surah: z.number().int(),
  slug: z.string(),
  bismillah: z.string(),
  globalAyahStart: z.number().int().positive(),
  meta: z.object({
    globalAyahStart: z.number(),
    verses: z.number(),
    revelationOrder: z.number(),
    rukus: z.number(),
    rukuStarts: z.array(z.number()),
    juz: z.array(z.object({ juz: z.number(), fromVerse: z.number() })),
    sajda: z.array(z.object({ verse: z.number(), type: z.string() })),
    nameArabic: z.string(),
    nameTanzil: z.string(),
    meaningTanzil: z.string(),
    revelation: z.enum(['Meccan', 'Medinan']),
  }),
  translations: z.record(z.string(), TranslationCredit),
  verses: z.array(Verse),
});

export type Verse = z.infer<typeof Verse>;
export type SurahData = z.infer<typeof SurahData>;
export type TranslationLang = 'en' | 'ur' | 'hi';

/** Display details we write ourselves (not Quran text). */
type SurahInfo = {
  slug: string;
  /** Common English spelling used across the site. */
  name: string;
  /** Plain-English note on the name, shown under the title. */
  nameNote: string;
  data: SurahData;
};

const REGISTRY: Record<string, SurahInfo> = {
  yasin: {
    slug: 'yasin',
    name: 'Yasin',
    nameNote: 'Named after its opening letters, Ya and Sin',
    data: SurahData.parse(yasinJson),
  },
};

export function getSurah(slug: string): SurahInfo {
  const s = REGISTRY[slug];
  if (!s) throw new Error(`Unknown surah: ${slug}`);
  return s;
}

const ENABLED: Record<TranslationLang, boolean> = {
  en: true,
  ur: FEATURES.urduTranslation,
  hi: FEATURES.hindiTranslation,
};

/** Translations switched on in config that have text for every verse. */
export function availableTranslations(s: SurahData): TranslationLang[] {
  return (['en', 'ur', 'hi'] as const).filter((lang) => ENABLED[lang] && s.verses.every((v) => v.tr[lang]));
}

/** Splits translator footnotes "[5] text [6] text" into numbered notes. */
export function splitFootnotes(raw: string | undefined): { mark: string; text: string }[] {
  if (!raw) return [];
  return [...raw.matchAll(/\[(\d+)\]\s*([\s\S]*?)(?=\s*\[\d+\]|$)/g)].map((m) => ({ mark: m[1], text: m[2] }));
}

/** Ruku number (1-based) that a verse belongs to. */
export function rukuOf(s: SurahData, verse: number): number {
  return s.meta.rukuStarts.filter((start) => start <= verse).length;
}

