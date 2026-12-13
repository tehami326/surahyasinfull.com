// PDF downloads. Each is printed from /print/<id>/ by scripts/generate-pdfs.mjs
// and saved to public/pdf/<id>.pdf.

export type PdfVariant = {
  id: string;
  surah: string;
  translation: 'en' | 'ur' | 'hi' | null;
  /** 'mushaf': framed pages, fixed lines per page, Arabic only. */
  style: 'mushaf' | 'translation';
  title: string;
  heading: string;
  label: string;
  note: string;
};

export const PDF_VARIANTS: PdfVariant[] = [
  {
    id: 'surah-yasin-arabic',
    surah: 'yasin',
    translation: null,
    style: 'mushaf',
    title: 'Surah Yasin (Arabic)',
    heading: 'Surah Yasin',
    label: 'Arabic only',
    note: 'Mushaf-style pages: the full Arabic text in Uthmani script, 15 lines a page in a decorative frame, with verse markers and page numbers.',
  },
  {
    id: 'surah-yasin-arabic-english',
    surah: 'yasin',
    translation: 'en',
    style: 'translation',
    title: 'Surah Yasin (Arabic with English translation)',
    heading: 'Surah Yasin with English Translation',
    label: 'Arabic + English',
    note: 'Each verse in Arabic followed by its English translation and the translator’s footnotes.',
  },
];
