#!/usr/bin/env node
// Renders every image the site serves, from our own print pages in the built
// site (no images from other websites):
//   npm run build && npm run images && npm run build
// Outputs (committed):
//   public/og/<kind>.png                 social images, 1200×630, one per page type
//   public/images/surah-yasin/<id>.png|.jpg   downloads for /surah-yasin-image/
//   src/assets/surah-yasin/<id>.jpg      preview sources (Astro makes WebP from them)
//   src/data/surah-images.json           sizes, captions and verse ranges
//   public/icon-192.png, icon-512.png, apple-touch-icon.png, favicon-32.png, favicon.ico

import { createServer } from 'node:http';
import { mkdir, readFile, stat, writeFile } from 'node:fs/promises';
import { join, dirname, extname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const dist = join(root, 'dist');
const pub = join(root, 'public');
const imgDir = join(pub, 'images', 'surah-yasin');
const previewDir = join(root, 'src', 'assets', 'surah-yasin');
const TYPES = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.woff2': 'font/woff2', '.svg': 'image/svg+xml', '.js': 'text/javascript' };
const seoTs = await readFile(join(root, 'src/config/seo.ts'), 'utf8');
const ogKinds = [...seoTs.slice(seoTs.indexOf('OG_IMAGES')).matchAll(/^  (\w+): \{ title:/gm)].map((m) => m[1]);

const server = createServer(async (req, res) => {
  try {
    let p = join(dist, decodeURIComponent(new URL(req.url, 'http://x').pathname));
    if ((await stat(p).catch(() => null))?.isDirectory()) p = join(p, 'index.html');
    res.writeHead(200, { 'Content-Type': TYPES[extname(p)] ?? 'application/octet-stream' }).end(await readFile(p));
  } catch {
    res.writeHead(404).end();
  }
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const base = `http://127.0.0.1:${server.address().port}`;
const browser = await chromium.launch();
const kb = (b) => `${Math.round(b.length / 1024)} KB`;

async function open(path, viewport, scale = 1) {
  const page = await browser.newPage({ viewport, deviceScaleFactor: scale });
  const res = await page.goto(base + path, { waitUntil: 'networkidle' });
  if (!res?.ok()) throw new Error(`${path} returned ${res?.status()}; run npm run build first`);
  await page.evaluate(() => document.fonts.ready);
  const failed = await page.evaluate(() => [...document.fonts].filter((f) => f.status === 'error').map((f) => f.family));
  if (failed.length) throw new Error(`${path}: fonts failed to load: ${failed.join(', ')}`);
  // Pages with centred calligraphy finish positioning it after the fonts load.
  if (await page.evaluate(() => !!document.querySelector('[data-ink-center]'))) {
    await page.waitForFunction(() => document.documentElement.hasAttribute('data-ink-ready'), null, { timeout: 10000 });
  }
  return page;
}

// Saves one image as PNG + JPG (downloads) and a 1x JPG preview source.
const manifest = {};
async function save(id, info, shoot) {
  const png = await shoot({ type: 'png' }, info.scale);
  const jpg = await shoot({ type: 'jpeg', quality: 90 }, info.scale);
  const preview = await shoot({ type: 'jpeg', quality: 82 }, 1);
  await writeFile(join(imgDir, `${id}.png`), png);
  await writeFile(join(imgDir, `${id}.jpg`), jpg);
  await writeFile(join(previewDir, `${id}.jpg`), preview);
  const { scale, ...rest } = info;
  manifest[id] = { ...rest, width: Math.round(info.cssWidth * scale), height: Math.round(info.cssHeight * scale), png: png.length, jpg: jpg.length };
  delete manifest[id].cssWidth;
  delete manifest[id].cssHeight;
  console.log(`✓ images/surah-yasin/${id}.png (${kb(png)}) + .jpg (${kb(jpg)}) ${manifest[id].width}×${manifest[id].height}`);
}

try {
  await mkdir(join(pub, 'og'), { recursive: true });
  await mkdir(imgDir, { recursive: true });
  await mkdir(previewDir, { recursive: true });

  // 1. Social images
  for (const kind of ogKinds) {
    const og = await open(`/print/og/${kind}/`, { width: 1200, height: 630 });
    await og.screenshot({ path: join(pub, 'og', `${kind}.png`) });
    await og.close();
    console.log(`✓ public/og/${kind}.png`);
  }

  // 2. Mushaf pages: the same pages as the Arabic PDF, verified word for word
  //    in the browser before anything is captured.
  const SCALE = 2;
  const mp = await open('/print/surah-yasin-arabic/', { width: 900, height: 1200 }, SCALE);
  await mp.waitForFunction(() => document.documentElement.dataset.paginated, null, { timeout: 30000 });
  const state = await mp.evaluate(() => document.documentElement.dataset.paginated);
  if (state !== 'ok') throw new Error(`Mushaf pages: ${state}`);
  const pages = await mp.$$('#pages > .page');
  for (let i = 0; i < pages.length; i++) {
    const verses = await pages[i].evaluate((el) => [...el.querySelectorAll('[data-mark]')].map((m) => Number(m.dataset.mark)));
    const box = await pages[i].boundingBox();
    await save(`surah-yasin-page-${i + 1}`, {
      kind: 'page', page: i + 1, pages: pages.length, from: verses[0], to: verses.at(-1),
      cssWidth: box.width, cssHeight: box.height, scale: SCALE,
    }, async (opts, scale) => {
      if (scale === SCALE) return pages[i].screenshot(opts);
      const p1 = await open('/print/surah-yasin-arabic/', { width: 900, height: 1200 }, 1);
      await p1.waitForFunction(() => document.documentElement.dataset.paginated === 'ok', null, { timeout: 30000 });
      const shot = await (await p1.$$('#pages > .page'))[i].screenshot(opts);
      await p1.close();
      return shot;
    });
  }
  await mp.close();

  // 3. The whole surah in one image.
  for (const scale of [1.5]) {
    const full = await open('/print/image-full/', { width: 1000, height: 1000 }, scale);
    const sheet = await full.$('#sheet');
    const box = await sheet.boundingBox();
    await save('surah-yasin-full-image', { kind: 'full', from: 1, to: 83, cssWidth: box.width, cssHeight: box.height, scale }, async (opts, s) => {
      if (s === scale) return sheet.screenshot(opts);
      const f1 = await open('/print/image-full/', { width: 1000, height: 1000 }, 1);
      const shot = await (await f1.$('#sheet')).screenshot(opts);
      await f1.close();
      return shot;
    });
    await full.close();
  }

  // 4. Calligraphy title designs.
  for (const d of ['1', '2', '3']) {
    const c = await open(`/print/calligraphy/${d}/`, { width: 1080, height: 1080 }, 2);
    const art = await c.$('#art');
    await save(`surah-yasin-calligraphy-${d}`, { kind: 'calligraphy', design: Number(d), cssWidth: 1080, cssHeight: 1080, scale: 2 }, async (opts, s) => {
      if (s === 2) return art.screenshot(opts);
      const c1 = await open(`/print/calligraphy/${d}/`, { width: 1080, height: 1080 }, 1);
      const shot = await (await c1.$('#art')).screenshot(opts);
      await c1.close();
      return shot;
    });
    await c.close();
  }
  await writeFile(join(root, 'src', 'data', 'surah-images.json'), JSON.stringify(manifest, null, 2) + '\n');
  console.log('✓ src/data/surah-images.json');

  // 5. App icons and favicons from favicon.svg.
  const svg = await readFile(join(pub, 'favicon.svg'), 'utf8');
  const icons = {};
  for (const [name, size] of [['icon-512.png', 512], ['icon-192.png', 192], ['apple-touch-icon.png', 180], ['favicon-32.png', 32], ['favicon-48.png', 48]]) {
    const p = await browser.newPage({ viewport: { width: size, height: size } });
    await p.setContent(`<style>html,body{margin:0;background:transparent}svg{display:block;width:${size}px;height:${size}px}</style>${svg}`);
    icons[name] = await p.screenshot({ omitBackground: name !== 'apple-touch-icon.png' });
    if (name !== 'favicon-48.png') await writeFile(join(pub, name), icons[name]);
    await p.close();
    console.log(`✓ ${name}`);
  }
  // favicon.ico: an ICO file holding 48×48 and 32×32 PNGs.
  const entries = [[48, icons['favicon-48.png']], [32, icons['favicon-32.png']]];
  const header = Buffer.alloc(6 + 16 * entries.length);
  header.writeUInt16LE(0, 0);
  header.writeUInt16LE(1, 2);
  header.writeUInt16LE(entries.length, 4);
  let offset = header.length;
  entries.forEach(([size, png], i) => {
    const o = 6 + i * 16;
    header.writeUInt8(size, o);
    header.writeUInt8(size, o + 1);
    header.writeUInt16LE(1, o + 4);
    header.writeUInt16LE(32, o + 6);
    header.writeUInt32LE(png.length, o + 8);
    header.writeUInt32LE(offset, o + 12);
    offset += png.length;
  });
  await writeFile(join(pub, 'favicon.ico'), Buffer.concat([header, ...entries.map(([, png]) => png)]));
  console.log('✓ favicon.ico');
} finally {
  await browser.close();
  server.close();
}
