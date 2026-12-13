#!/usr/bin/env node
// Proves the site's verse data matches the raw sources exactly. Runs before
// every build (npm "prebuild"); any failure stops the build.
//
//   node scripts/validate.mjs         check
//   node scripts/validate.mjs --pin   record SHA-256 of the raw files (after a reviewed re-download)
//
// The checks search the raw files directly for the exact expected lines/rows,
// so a bug in the parsers used by fetch-data.mjs cannot hide itself.

import { readFile, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { RAW_FILES, SOURCES, SURAHS, TRANSLATIONS, parseTanzilMeta } from './sources.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const rawPath = (file) => join(root, 'data', 'raw', file);
const pinFile = join(root, 'data', 'raw', 'checksums.json');

const errors = [];
const fail = (msg) => errors.push(msg);
const sha256 = (buf) => createHash('sha256').update(buf).digest('hex');

// 1. Raw files are exactly the ones we reviewed.
const rawBuf = {};
for (const { file } of RAW_FILES) rawBuf[file] = await readFile(rawPath(file));

if (process.argv.includes('--pin')) {
  const pins = Object.fromEntries(RAW_FILES.map(({ file }) => [file, sha256(rawBuf[file])]));
  await writeFile(pinFile, JSON.stringify(pins, null, 2) + '\n');
  console.log('Pinned checksums:', pins);
  process.exit(0);
}

const pins = JSON.parse(await readFile(pinFile, 'utf8'));
for (const { file } of RAW_FILES) {
  if (pins[file] !== sha256(rawBuf[file])) fail(`Checksum mismatch: data/raw/${file} changed since it was pinned`);
}

const rawText = (file) => rawBuf[file].toString('utf8');
const tanzilText = rawText(SOURCES.tanzil.file);
const tanzilLines = tanzilText.split('\n').map((l) => l.replace(/\r$/, ''));
if (!tanzilText.includes('PLEASE DO NOT REMOVE OR CHANGE THIS COPYRIGHT BLOCK')) fail('Tanzil copyright block missing from raw file');

const verseLines = tanzilLines.filter((l) => /^\d+\|\d+\|/.test(l));
if (verseLines.length !== 6236) fail(`Tanzil file has ${verseLines.length} verses, expected 6236`);
const bismillahRaw = verseLines[0].split('|')[2];

const csvQuote = (s) => '"' + s.replaceAll('"', '""') + '"';

for (const surah of SURAHS) {
  const data = JSON.parse(await readFile(join(root, 'src', 'data', 'surahs', `${surah.slug}.json`), 'utf8'));
  const where = `${surah.slug}.json`;

  // 2. Shape: exactly N verses, numbered 1..N in order.
  if (data.surah !== surah.number) fail(`${where}: surah is ${data.surah}, expected ${surah.number}`);
  if (data.verses.length !== surah.verses) fail(`${where}: ${data.verses.length} verses, expected ${surah.verses}`);
  data.verses.forEach((v, i) => {
    if (v.n !== i + 1) fail(`${where}: verse at index ${i} is numbered ${v.n}`);
  });

  // 3. Arabic is byte-identical to the Tanzil line.
  if (data.bismillah !== bismillahRaw) fail(`${where}: Bismillah differs from Tanzil 1:1`);
  for (const v of data.verses) {
    const expected = `${surah.number}|${v.n}|` + (v.n === 1 ? `${data.bismillah} ${v.ar}` : v.ar);
    if (!tanzilLines.includes(expected)) fail(`${where}: Arabic ${surah.number}:${v.n} does not match Tanzil byte-for-byte`);
    if (!v.ar?.trim() || /[A-Za-z0-9<>]/.test(v.ar)) fail(`${where}: empty or stray characters in Arabic ${v.n}`);
  }

  // 4. Global ayah number (audio URLs) and surah facts from Tanzil metadata.
  const pos = verseLines.findIndex((l) => l.startsWith(`${surah.number}|1|`)) + 1;
  if (data.globalAyahStart !== pos) fail(`${where}: globalAyahStart ${data.globalAyahStart}, Tanzil says ${pos}`);
  const meta = parseTanzilMeta(rawText(SOURCES.tanzilMeta.file), surah.number);
  if (JSON.stringify(data.meta) !== JSON.stringify(meta)) fail(`${where}: meta differs from Tanzil quran-data.js`);
  if (meta.globalAyahStart !== pos) fail(`${where}: Tanzil metadata start ${meta.globalAyahStart} disagrees with text position ${pos}`);
  if (meta.verses !== surah.verses || meta.rukuStarts.length !== meta.rukus) fail(`${where}: Tanzil metadata is inconsistent`);

  // 5. Every translation is verbatim, with its credit block kept.
  for (const t of TRANSLATIONS) {
    const text = rawText(t.file);
    const lines = text.split('\n').map((l) => l.replace(/\r$/, ''));
    const tr = data.translations[t.lang];
    if (!tr) { fail(`${where}: translation ${t.lang} missing`); continue; }
    if (tr.version !== t.version || tr.id !== t.id) fail(`${where}: ${t.lang} credit/version differs from sources.mjs`);
    if (!tr.info || !(text.includes(tr.info) || text.replace(/\r\n/g, '\n').includes(tr.info))) fail(`${where}: ${t.lang} info block is not verbatim from ${t.file}`);
    if (t.format === 'quranenc-csv' && !tr.info.includes(`(v${t.version}-`)) fail(`${where}: ${t.lang} info block is not version ${t.version}`);

    for (const v of data.verses) {
      const got = v.tr?.[t.lang];
      if (!got?.text) { fail(`${where}: ${t.lang} ${surah.number}:${v.n} missing`); continue; }
      let ok;
      if (t.format === 'quranenc-csv') {
        const row = [pos + v.n - 1, surah.number, v.n, csvQuote(got.text), csvQuote(got.footnotes ?? '')].join(',');
        ok = lines.includes(row) || text.includes(row + '\n') || text.includes(row + '\r\n');
      } else {
        ok = lines.includes(`${surah.number}|${v.n}|${got.text}`) && got.footnotes === undefined;
      }
      if (!ok) fail(`${where}: ${t.lang} ${surah.number}:${v.n} does not match ${t.file} verbatim`);
    }
  }

  if (!errors.length) {
    console.log(`✓ ${where}: ${data.verses.length} verses; Arabic byte-identical to Tanzil; translations ${TRANSLATIONS.map((t) => `${t.lang} (${t.id} ${t.version})`).join(', ')} verbatim; audio offset ${pos}`);
  }
}

if (errors.length) {
  console.error(`✗ Data validation failed (${errors.length}):\n  - ` + errors.join('\n  - '));
  process.exit(1);
}
console.log('✓ Raw source checksums match');
