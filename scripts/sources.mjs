// Where every piece of text comes from, and how to read each raw file.
// Shared by fetch-data.mjs (to build) and validate.mjs (to check).

export const SOURCES = {
  tanzil: {
    file: 'quran-uthmani.txt',
    url: 'https://tanzil.net/pub/download/index.php?marks=true&sajdah=true&rub=false&tatweel=true&quranType=uthmani&outType=txt-2&agree=true',
    name: 'Tanzil Quran Text (Uthmani, Version 1.1)',
    license: 'CC BY 3.0; verbatim copies only; credit Tanzil Project and link to tanzil.net',
  },
  tanzilMeta: {
    file: 'quran-data.js',
    url: 'https://tanzil.net/res/text/metadata/quran-data.js',
    name: 'Tanzil Quran Metadata (ver 1.0)',
    license: 'CC BY 3.0',
  },
};

// Surahs the site publishes. Add Al-Mulk (67) or Al-Kahf (18) here later.
// Translations. Each is copied verbatim; the credit fields are shown on the
// site under the translation, as each source's terms require.
//   QuranEnc terms: no modification/addition/deletion; credit the publisher and
//   QuranEnc.com; show the version; keep the "Translation Info" block; report
//   notes to QuranEnc; keep to the latest version; no inappropriate ads.
//   Tanzil translations: "for non-commercial purposes only"; permission is being
//   requested before ads go on (see FEATURES.urduTranslation in src/config/site.ts).
export const TRANSLATIONS = [
  {
    lang: 'en',
    format: 'quranenc-csv',
    file: 'quranenc-english_saheeh-v1.1.2.csv',
    url: 'https://quranenc.com/downloads/csv/english_saheeh_v1.1.2-csv.1.csv',
    id: 'english_saheeh',
    version: '1.1.2',
    title: 'English Translation - Noor International Center',
    publisher: 'Noor International Center',
    translator: null,
    source: 'QuranEnc.com',
    sourceUrl: 'https://quranenc.com/en/browse/english_saheeh',
  },
  {
    lang: 'ur',
    format: 'tanzil-txt',
    file: 'tanzil-ur.jalandhry.txt',
    url: 'https://tanzil.net/trans/?transID=ur.jalandhry&type=txt-2',
    id: 'ur.jalandhry',
    version: 'Last Update: December 24, 2010',
    title: 'Urdu Translation - Fateh Muhammad Jalandhry',
    publisher: null,
    translator: 'Fateh Muhammad Jalandhry',
    source: 'Tanzil.net',
    sourceUrl: 'https://tanzil.net/trans/',
  },
  {
    lang: 'hi',
    format: 'quranenc-csv',
    file: 'quranenc-hindi_omari-v1.1.5.csv',
    url: 'https://quranenc.com/downloads/csv/hindi_omari_v1.1.5-csv.1.csv',
    id: 'hindi_omari',
    version: '1.1.5',
    title: 'Hindi Translation - Azizul Haq Al-Omari',
    publisher: null,
    translator: 'Azizul Haq Al-Omari',
    source: 'QuranEnc.com',
    sourceUrl: 'https://quranenc.com/en/browse/hindi_omari',
  },
];

// Every raw file, for downloading and checksum pinning.
export const RAW_FILES = [
  ...Object.values(SOURCES).map(({ file, url }) => ({ file, url })),
  ...TRANSLATIONS.map(({ file, url }) => ({ file, url })),
];

export const SURAHS = [{ number: 36, slug: 'yasin', verses: 83 }];

/**
 * Tanzil "txt-2" format: one verse per line, `surah|verse|text`, followed by a
 * `#` copyright block. Returns verses by surah, the Bismillah string (1:1), and
 * each verse's 1-based position in the whole Quran (used by the audio CDN).
 */
export function parseTanzil(text) {
  const surahs = new Map();
  const globalIndex = new Map();
  let position = 0;
  for (const line of text.split('\n')) {
    const clean = line.replace(/\r$/, '');
    if (clean === '' || clean.startsWith('#')) continue;
    const m = /^(\d+)\|(\d+)\|(.+)$/.exec(clean);
    if (!m) throw new Error(`Unexpected Tanzil line: ${clean.slice(0, 40)}`);
    const [, s, v, t] = m;
    position++;
    if (!surahs.has(+s)) surahs.set(+s, new Map());
    surahs.get(+s).set(+v, t);
    globalIndex.set(`${s}:${v}`, position);
  }
  return { surahs, globalIndex, bismillah: surahs.get(1).get(1), total: position };
}

/**
 * Tanzil quran-data.js, read as text (never executed). Returns the surah row
 * plus the ruku and juz boundaries that fall inside the surah.
 */
export function parseTanzilMeta(text, surahNumber) {
  const section = (name) => {
    const start = text.indexOf(`QuranData.${name} = [`);
    if (start < 0) throw new Error(`quran-data.js: no ${name} section`);
    return text.slice(start, text.indexOf('];', start));
  };
  const pairs = (name) => [...section(name).matchAll(/\[(\d+),\s*(\d+)\]/g)].map((m) => [+m[1], +m[2]]);

  const rows = [...section('Sura').matchAll(/\[(\d+), (\d+), (\d+), (\d+), '([^']*)', "([^"]*)", '([^']*)', '(\w+)'\]/g)];
  const row = rows[surahNumber - 1];
  if (!row) throw new Error(`quran-data.js: no row for surah ${surahNumber}`);
  const [, start, ayas, order, rukus, name, tname, ename, type] = row;

  const rukuStarts = pairs('Ruku').filter(([s]) => s === surahNumber).map(([, a]) => a);

  // Juz numbering: the k-th [sura, aya] entry starts juz k.
  const juzStarts = pairs('Juz');
  const juzOf = (aya) => {
    let juz = 0;
    juzStarts.forEach(([s, a], i) => {
      if (s < surahNumber || (s === surahNumber && a <= aya)) juz = i + 1;
    });
    return juz;
  };
  const juz = [];
  for (let a = 1; a <= +ayas; a++) {
    const j = juzOf(a);
    if (!juz.length || juz.at(-1).juz !== j) juz.push({ juz: j, fromVerse: a });
  }

  const sajda = [...section('Sajda').matchAll(/\[(\d+), (\d+), '(\w+)'\]/g)]
    .filter((m) => +m[1] === surahNumber)
    .map((m) => ({ verse: +m[2], type: m[3] }));

  return {
    globalAyahStart: +start + 1,
    verses: +ayas,
    revelationOrder: +order,
    rukus: +rukus,
    rukuStarts,
    juz,
    sajda,
    nameArabic: name,
    nameTanzil: tname,
    meaningTanzil: ename,
    revelation: type, // 'Meccan' | 'Medinan'
  };
}

/** Minimal RFC 4180 CSV reader (quoted fields may contain commas, quotes and newlines). */
export function parseCsv(text) {
  const rows = [];
  let row = [], field = '', quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === '"') {
        if (text[i + 1] === '"') { field += '"'; i++; } else quoted = false;
      } else field += c;
    } else if (c === '"') quoted = true;
    else if (c === ',') { row.push(field); field = ''; }
    else if (c === '\n') { row.push(field.replace(/\r$/, '')); rows.push(row); row = []; field = ''; }
    else field += c;
  }
  if (field !== '' || row.length) { row.push(field); rows.push(row); }
  return rows;
}

/**
 * QuranEnc CSV: a quoted "Translation Info" block (kept verbatim, as the terms
 * require), a header row `id,sura,aya,translation,footnotes`, then one row per verse.
 */
export function parseQuranEncCsv(text, surahNumber) {
  const rows = parseCsv(text);
  const info = rows[0][0];
  if (!info.startsWith('Translation Info:')) throw new Error('QuranEnc CSV: missing Translation Info block');
  const header = rows[1].join(',');
  if (header !== 'id,sura,aya,translation,footnotes') throw new Error(`QuranEnc CSV: unexpected header ${header}`);
  const verses = new Map();
  for (const r of rows.slice(2)) {
    if (r.length < 5 || +r[1] !== surahNumber) continue;
    verses.set(+r[2], { text: r[3], footnotes: r[4] });
  }
  return { info, verses };
}

/** Tanzil translation txt-2: `surah|verse|text` lines plus a trailing `#` info block (kept verbatim). */
export function parseTanzilTranslation(text, surahNumber) {
  const verses = new Map();
  const infoLines = [];
  for (const raw of text.split('\n')) {
    const line = raw.replace(/\r$/, '');
    if (line.startsWith('#')) { infoLines.push(line); continue; }
    const m = /^(\d+)\|(\d+)\|(.*)$/.exec(line);
    if (m && +m[1] === surahNumber) verses.set(+m[2], { text: m[3] });
  }
  return { info: infoLines.join('\n'), verses };
}
