#!/usr/bin/env node
// Builds src/data/surahs/<slug>.json from the raw source files in data/raw/.
//
//   node scripts/fetch-data.mjs             use the committed raw files
//   node scripts/fetch-data.mjs --download  re-download the raw files first
//
// Rules: Quran text and translations are copied, never edited. The only
// processing is moving Tanzil's Bismillah prefix off verse 1 into its own
// field. scripts/validate.mjs proves nothing was lost or changed.

import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  SOURCES, TRANSLATIONS, RAW_FILES, SURAHS,
  parseTanzil, parseTanzilMeta, parseQuranEncCsv, parseTanzilTranslation,
} from './sources.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const raw = (file) => join(root, 'data', 'raw', file);

async function download() {
  await mkdir(join(root, 'data', 'raw'), { recursive: true });
  for (const { file, url } of RAW_FILES) {
    process.stdout.write(`Downloading ${file} … `);
    const res = await fetch(url, { headers: { 'User-Agent': 'Mozilla/5.0 (compatible; site-build)' } });
    if (!res.ok) throw new Error(`${url} -> HTTP ${res.status}`);
    await writeFile(raw(file), Buffer.from(await res.arrayBuffer()));
    console.log('ok');
  }
  console.log('Raw files changed: review the diff, then re-pin with `node scripts/validate.mjs --pin`.');
}

function readTranslation(t, text, surahNumber) {
  if (t.format === 'quranenc-csv') return parseQuranEncCsv(text, surahNumber);
  if (t.format === 'tanzil-txt') return parseTanzilTranslation(text, surahNumber);
  throw new Error(`Unknown translation format ${t.format}`);
}

async function build() {
  const tanzil = parseTanzil(await readFile(raw(SOURCES.tanzil.file), 'utf8'));
  const metaText = await readFile(raw(SOURCES.tanzilMeta.file), 'utf8');
  const trTexts = Object.fromEntries(
    await Promise.all(TRANSLATIONS.map(async (t) => [t.lang, await readFile(raw(t.file), 'utf8')])),
  );

  for (const surah of SURAHS) {
    const lines = tanzil.surahs.get(surah.number);
    if (!lines) throw new Error(`Surah ${surah.number} not found in Tanzil file`);

    const first = lines.get(1);
    const prefix = tanzil.bismillah + ' ';
    if (!first.startsWith(prefix)) throw new Error(`Verse 1 of surah ${surah.number} has no Bismillah prefix`);

    const meta = parseTanzilMeta(metaText, surah.number);
    if (meta.verses !== surah.verses) throw new Error(`Metadata says ${meta.verses} verses for surah ${surah.number}`);

    const translations = {};
    const parsed = {};
    for (const t of TRANSLATIONS) {
      parsed[t.lang] = readTranslation(t, trTexts[t.lang], surah.number);
      const { lang, format, file, url, ...credit } = t;
      translations[lang] = { ...credit, rawFile: file, info: parsed[lang].info };
    }

    const verses = [];
    for (let n = 1; n <= surah.verses; n++) {
      const ar = n === 1 ? first.slice(prefix.length) : lines.get(n);
      if (ar === undefined) throw new Error(`Missing Arabic ${surah.number}:${n}`);
      const tr = {};
      for (const t of TRANSLATIONS) {
        const v = parsed[t.lang].verses.get(n);
        if (!v?.text) throw new Error(`Missing ${t.lang} translation ${surah.number}:${n}`);
        tr[t.lang] = v.footnotes ? { text: v.text, footnotes: v.footnotes } : { text: v.text };
      }
      verses.push({ n, ar, tr });
    }

    const out = {
      surah: surah.number,
      slug: surah.slug,
      bismillah: tanzil.bismillah,
      globalAyahStart: tanzil.globalIndex.get(`${surah.number}:1`),
      meta,
      translations,
      verses,
    };
    const file = join(root, 'src', 'data', 'surahs', `${surah.slug}.json`);
    await mkdir(dirname(file), { recursive: true });
    await writeFile(file, JSON.stringify(out, null, 2) + '\n', 'utf8');
    console.log(`Wrote ${file} (${verses.length} verses; translations: ${Object.keys(translations).join(', ')})`);
  }
}

if (process.argv.includes('--download')) await download();
await build();
