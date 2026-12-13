#!/usr/bin/env node
// Prints each /print/<id>/ page from the built site to public/pdf/<id>.pdf.
// Chromium shapes Arabic, Nastaliq and Devanagari correctly, which PDF
// libraries often do not. Run after `npm run build`:
//   npm run pdf
// The PDFs are committed; run again only when the data or design changes,
// then rebuild so dist/ has the new files.

import { createServer } from 'node:http';
import { readFile, mkdir, writeFile, stat } from 'node:fs/promises';
import { join, dirname, extname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const dist = join(root, 'dist');
const outDir = join(root, 'public', 'pdf');

// Variant ids, read from the built print pages' folder names via the data file.
const pdfsTs = await readFile(join(root, 'src/data/pdfs.ts'), 'utf8');
const ids = [...pdfsTs.matchAll(/id:\s*'([^']+)'/g)].map((m) => m[1]);
if (!ids.length) throw new Error('No PDF variants found in src/data/pdfs.ts');

const TYPES = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.woff2': 'font/woff2', '.woff': 'font/woff', '.svg': 'image/svg+xml' };
const server = createServer(async (req, res) => {
  try {
    let p = join(dist, decodeURIComponent(new URL(req.url, 'http://x').pathname));
    if ((await stat(p).catch(() => null))?.isDirectory()) p = join(p, 'index.html');
    const body = await readFile(p);
    res.writeHead(200, { 'Content-Type': TYPES[extname(p)] ?? 'application/octet-stream' });
    res.end(body);
  } catch {
    res.writeHead(404).end();
  }
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const base = `http://127.0.0.1:${server.address().port}`;

await mkdir(outDir, { recursive: true });
const browser = await chromium.launch();
try {
  // Page count and size of each file, for the on-page viewer (src/data/pdf-files.json).
  const manifest = {};
  for (const id of ids) {
    const page = await browser.newPage();
    const res = await page.goto(`${base}/print/${id}/`, { waitUntil: 'networkidle' });
    if (!res?.ok()) throw new Error(`/print/${id}/ returned ${res?.status()}; run npm run build first`);
    await page.evaluate(() => document.fonts.ready);
    const missing = await page.evaluate(() =>
      [...document.fonts].filter((f) => f.status === 'error').map((f) => f.family),
    );
    if (missing.length) throw new Error(`Fonts failed to load for ${id}: ${missing.join(', ')}`);
    // Mushaf-style pages build themselves in the browser (fixed lines per page)
    // and verify every verse word for word; never print if that failed.
    const mushaf = await page.evaluate(() => document.documentElement.hasAttribute('data-mushaf-pdf'));
    if (mushaf) {
      await page.waitForFunction(() => document.documentElement.dataset.paginated, null, { timeout: 30000 });
      const r = await page.evaluate(() => ({ ...document.documentElement.dataset }));
      if (r.paginated !== 'ok') throw new Error(`${id}: ${r.paginated}`);
      console.log(`  ${id}: ${r.lines} lines on ${r.pages} mushaf pages; all verses verified word for word`);
    }
    const pdf = await page.pdf(mushaf ? { preferCSSPageSize: true, printBackground: true, tagged: true } : {
      format: 'A4',
      printBackground: true,
      preferCSSPageSize: true,
      displayHeaderFooter: true,
      headerTemplate: '<span></span>',
      footerTemplate:
        '<div style="width:100%;font:8px sans-serif;color:#8f8f8f;text-align:center">surahyasinfull.com · <span class="pageNumber"></span> / <span class="totalPages"></span></div>',
      tagged: true,
    });
    await writeFile(join(outDir, `${id}.pdf`), pdf);
    const pages = (pdf.toString('latin1').match(/\/Type\s*\/Page(?![a-zA-Z])/g) ?? []).length;
    manifest[id] = { pages, bytes: pdf.length };
    console.log(`✓ public/pdf/${id}.pdf (${Math.round(pdf.length / 1024)} KB)`);
    await page.close();
  }
  await writeFile(join(root, 'src', 'data', 'pdf-files.json'), JSON.stringify(manifest, null, 2) + '\n');
  console.log('✓ src/data/pdf-files.json', JSON.stringify(manifest));
} finally {
  await browser.close();
  server.close();
}
