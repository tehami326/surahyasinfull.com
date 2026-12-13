// Hadith about Surah Yasin, for the Virtues tab and /surah-yasin-benefits/.
//
// RELIGIOUS CONTENT: this list is filled ONLY with entries the site owner has
// checked and approved (text, book + number, grading exactly as approved).
// Never add, reword or re-grade an entry without that approval. Both places
// stay hidden until FEATURES.benefitsPage is true AND this list is not empty.

export type Virtue = {
  /** The hadith in English, exactly as approved. */
  text: string;
  /** Book and number, e.g. "Jami' at-Tirmidhi 2887". */
  source: string;
  /** Grading as shown to readers, e.g. "Sahih (Al-Albani)", "Weak". */
  grading: string;
  /** Drives the badge colour only. */
  strength: 'authentic' | 'weak' | 'fabricated';
  /** Optional short note, e.g. who graded it differently. */
  note?: string;
};

export const VIRTUES: Virtue[] = [];
