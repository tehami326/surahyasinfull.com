#!/usr/bin/env node
// After the build: proves every surah page in dist/ shows each verse's Arabic
// exactly as in the validated data (nothing changed, dropped or duplicated).

import { readFile, readdir } from 'node:fs/promises';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const dist = join(root, 'dist');

const unescape = (s) =>
  s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&');

async function htmlFiles(dir) {
  const out = [];
  for (const e of await readdir(dir, { withFileTypes: true })) {
    const p = join(dir, e.name);
    if (e.isDirectory()) out.push(...(await htmlFiles(p)));
    else if (e.name.endsWith('.html')) out.push(p);
  }
  return out;
}

// Text inside the <span ...> that starts at `start`, nested tags removed.
function spanText(html, start) {
  const open = /<span\b[^>]*>|<\/span>/g;
  open.lastIndex = html.indexOf('>', start) + 1;
  const from = open.lastIndex;
  let depth = 1;
  let m;
  while ((m = open.exec(html))) {
    depth += m[0].startsWith('</') ? -1 : 1;
    if (depth === 0) return unescape(html.slice(from, m.index).replace(/<[^>]+>/g, ''));
  }
  return null;
}
// For each match, the verse number and the text of the span the match ends with.
const spans = (html, re) => [...html.matchAll(re)].map((m) => [+m[1], spanText(html, m.index + m[0].lastIndexOf('<span'))]);

const SUFFIX = ' | Surah Yasin Full';
const pngSize = (buf) => (buf.toString('ascii', 1, 4) === 'PNG' ? [buf.readUInt32BE(16), buf.readUInt32BE(20)] : null);
const imageCache = new Map();
const data = JSON.parse(await readFile(join(root, 'src/data/surahs/yasin.json'), 'utf8'));
let pages = 0;
let mushafPages = 0;
const fail0 = (rel, msg) => {
  console.error(`✗ ${rel}: ${msg}`);
  failed = true;
};
let failed = false;

for (const file of await htmlFiles(dist)) {
  const html = await readFile(file, 'utf8');
  const isPrint = html.includes('data-print-list');
  if (!html.includes('data-verse-list') && !isPrint) continue;
  pages++;
  const re = isPrint ? /<span data-ar data-n="(\d+)"[^>]*>/g : /<article[^>]*data-verse="(\d+)"[\s\S]*?<span data-ar[^>]*>/g;
  const found = spans(html, re);
  const rel = file.slice(dist.length + 1);
  if (found.length !== data.verses.length) {
    console.error(`✗ ${rel}: ${found.length} verses rendered, expected ${data.verses.length}`);
    failed = true;
    continue;
  }
  found.forEach(([n, ar], i) => {
    if (n !== i + 1 || ar !== data.verses[i].ar) {
      console.error(`✗ ${rel}: verse ${i + 1} differs from data`);
      failed = true;
    }
  });
  // Mushaf view: the same 83 verses again, as continuous text.
  if (html.includes('data-mushaf-list')) {
    const mushaf = spans(html, /<span data-mushaf-ar data-n="(\d+)"[^>]*>/g);
    if (mushaf.length !== data.verses.length) fail0(rel, `mushaf view has ${mushaf.length} verses, expected ${data.verses.length}`);
    mushaf.forEach(([n, ar], i) => {
      if (n !== i + 1 || ar !== data.verses[i]?.ar) fail0(rel, `mushaf verse ${i + 1} differs from data`);
    });
    mushafPages++;
  }
  if (!html.includes(data.bismillah)) {
    console.error(`✗ ${rel}: Bismillah missing`);
    failed = true;
  }
}

// SEO basics on every public page: one <h1>, unique title and description,
// a canonical URL, and JSON-LD that parses.
const seen = { title: new Map(), description: new Map() };
let seoPages = 0;
for (const file of await htmlFiles(dist)) {
  const rel = file.slice(dist.length + 1).replace(/\\/g, '/');
  if (rel.startsWith('print/')) continue;
  const html = await readFile(file, 'utf8');
  const is404 = rel === '404.html' || rel === '500.html'; // error pages: noindex, no canonical
  seoPages++;
  const fail = (msg) => {
    console.error(`✗ ${rel}: ${msg}`);
    failed = true;
  };
  const h1s = (html.match(/<h1[\s>]/g) || []).length;
  if (h1s !== 1) fail(`${h1s} <h1> elements`);
  const title = html.match(/<title>([^<]*)<\/title>/)?.[1];
  const desc = html.match(/<meta name="description" content="([^"]*)"/)?.[1];
  if (!title) fail('no <title>');
  if (!desc) fail('no meta description');
  for (const [k, v] of [['title', title], ['description', desc]]) {
    if (!v) continue;
    if (seen[k].has(v)) fail(`${k} duplicates ${seen[k].get(v)}`);
    seen[k].set(v, rel);
  }
  if (!is404 && !/<link rel="canonical" href="https:\/\/[^"]+\/"/.test(html)) fail('missing canonical URL');
  for (const m of html.matchAll(/<script type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/g)) {
    try {
      JSON.parse(m[1]);
    } catch {
      fail('JSON-LD does not parse');
    }
  }
  // Every internal link must lead to a file that exists.
  for (const m of html.matchAll(/\shref="(\/[^"#?]*)/g)) {
    const path = m[1];
    const target = path.endsWith('/') ? join(dist, path, 'index.html') : join(dist, path);
    try {
      await readFile(target);
    } catch {
      fail(`broken internal link ${path}`);
    }
  }
  // Ads must never sit inside a verse (between its Arabic and translation).
  for (const m of html.matchAll(/<article[^>]*data-verse[\s\S]*?<\/article>/g)) {
    if (/data-ad=|adsbygoogle/.test(m[0])) fail('ad inside a verse');
  }
  for (const m of html.matchAll(/<[a-z]+[^>]*\slang="(ar|ur)"[^>]*>/g)) {
    if (!m[0].includes('dir="rtl"')) fail(`lang="${m[1]}" element without dir="rtl"`);
  }

  // Google Analytics: on every page except the self-contained 500 page; consent
  // defaults before config; gtag.js never in the HTML (loaded later by script).
  if (rel !== '500.html') {
    const n = [...html.matchAll(/<script[^>]*>([\s\S]*?)<\/script>/g)].filter((m) => m[1].includes('G-4V65FYBQ1C')).length;
    if (n !== 1) fail(`Analytics ID appears ${n} times (expected 1)`);
    const consent = html.indexOf("'consent', 'default'"), config = html.indexOf("gtag('config'");
    if (consent < 0 || config < 0 || consent > config) fail('Consent Mode defaults must come before gtag config');
    if (!html.includes('cfg.hosts.indexOf(location.hostname)')) fail('Analytics is not limited to the live hosts');
    if (!html.includes('id="consent"') || !html.includes('data-consent-open')) fail('consent banner or Cookie settings link missing');
  } else if (/G-4V65FYBQ1C|googletagmanager/.test(html)) fail('500 page must not load Analytics');
  if (/<script[^>]+src="https:\/\/www\.googletagmanager/.test(html)) fail('gtag.js must not be loaded directly in the HTML');
  if (!is404) await seoChecks(rel, html, title, desc, fail);
}

// Verse pages: exactly one per verse, each showing that verse's Arabic as in the data.
const ayat = (await htmlFiles(join(dist, 'ayat'))).map((f) => f.slice(dist.length + 1).replace(/\\/g, '/'));
if (ayat.length !== data.verses.length) fail0('ayat/', `${ayat.length} verse pages, expected ${data.verses.length}`);
for (const v of data.verses) {
  const rel = `ayat/${v.n}/index.html`;
  const html = await readFile(join(dist, rel), 'utf8').catch(() => '');
  if (!html) {
    fail0(rel, 'missing');
    continue;
  }
  const found = spans(html, /<span data-ar data-n="(\d+)"[^>]*>/g);
  if (found.length !== 1 || found[0][0] !== v.n || found[0][1] !== v.ar) fail0(rel, `Arabic of verse ${v.n} differs from data`);
}

// --- SEO rules (on-page brief) ---------------------------------------------
async function seoChecks(rel, html, title, desc, fail) {
  const attr = (re) => unescape(html.match(re)?.[1] ?? '');
  const t = unescape(title ?? '');
  const d = unescape(desc ?? '');
  if (!t.endsWith(SUFFIX)) fail(`title does not end with "${SUFFIX}"`);
  if ([...t].length < 50 || [...t].length > 60) fail(`title is ${[...t].length} characters (50–60): ${t}`);
  if ([...d].length < 140 || [...d].length > 160) fail(`description is ${[...d].length} characters (140–160)`);
  if (!/<html lang="en" dir="ltr"[ >]/.test(html)) fail('missing <html lang dir>');
  if (attr(/<meta name="robots" content="([^"]*)"/) !== 'index, follow, max-image-preview:large') fail('robots meta is not "index, follow, max-image-preview:large"');
  const canonical = attr(/<link rel="canonical" href="([^"]*)"/);
  const expected = `https://surahyasinfull.com/${rel.replace(/index\.html$/, '')}`;
  if (canonical !== expected) fail(`canonical ${canonical} should be ${expected}`);
  const og = (p) => attr(new RegExp(`<meta property="og:${p}" content="([^"]*)"`));
  const tw = (p) => attr(new RegExp(`<meta name="twitter:${p}" content="([^"]*)"`));
  if (og('type') !== (rel === 'index.html' ? 'website' : 'article')) fail(`og:type is ${og('type')}`);
  if (og('locale') !== 'en_US') fail('og:locale is not en_US');
  if (og('url') !== canonical) fail('og:url differs from canonical');
  if (og('title') !== t || !og('description')) fail('og:title/og:description missing or different');
  for (const k of ['image:alt', 'site_name']) if (!og(k)) fail(`og:${k} missing`);
  if (og('image:width') !== '1200' || og('image:height') !== '630') fail('og:image size is not declared as 1200×630');
  if (tw('card') !== 'summary_large_image' || !tw('title') || !tw('description') || !tw('image') || !tw('image:alt')) fail('Twitter tags incomplete');
  const img = og('image');
  if (!img.startsWith('https://surahyasinfull.com/og/')) fail(`og:image ${img} is not one of our OG images`);
  else {
    if (!imageCache.has(img)) imageCache.set(img, await readFile(join(dist, new URL(img).pathname)).then(pngSize, () => null));
    const size = imageCache.get(img);
    if (!size) fail(`og:image ${img} missing or not a PNG`);
    else if (size[0] !== 1200 || size[1] !== 630) fail(`og:image ${img} is ${size.join('×')}, expected 1200×630`);
  }
  if ((html.match(/<meta name="theme-color"/g) || []).length !== 2) fail('expected two theme-color metas (light and dark)');
  for (const href of ['/favicon.ico', '/favicon.svg', '/apple-touch-icon.png']) if (!html.includes(`href="${href}"`)) fail(`missing icon link ${href}`);
  for (const m of html.matchAll(/<img\b[^>]*>/g)) if (!/\salt="[^"]+"/.test(m[0]) && !/\salt=""[^>]*aria-hidden|aria-hidden[^>]*\salt=""/.test(m[0])) fail(`<img> without alt text: ${m[0].slice(0, 80)}`);
  // Structured data: WebSite + BreadcrumbList everywhere, plus the page type's own items.
  const items = [...html.matchAll(/<script type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/g)].flatMap((m) => {
    try {
      const j = JSON.parse(m[1]);
      return j['@graph'] ?? [j];
    } catch {
      return [];
    }
  });
  const types = items.flatMap((i) => [i['@type']].flat());
  const need = ['WebSite', 'BreadcrumbList', 'WebPage'];
  if (rel === 'index.html') need.push('Article', 'FAQPage');
  if (rel === 'surah-yasin-pdf/index.html') need.push('DigitalDocument');
  if (rel === 'surah-yasin-image/index.html') need.push('ImageObject');
  if (rel === 'surah-yasin-audio/index.html') need.push('AudioObject');
  for (const n of need) if (!types.includes(n)) fail(`JSON-LD has no ${n}`);
  for (const i of items) {
    const ty = [i['@type']].flat();
    if (ty.includes('BreadcrumbList') && !(i.itemListElement?.length >= 1 && i.itemListElement.every((e, k) => e.position === k + 1 && e.name && e.item?.startsWith('https://')))) fail('BreadcrumbList is malformed');
    if (ty.includes('FAQPage') && !(i.mainEntity?.length >= 5 && i.mainEntity.every((q) => q['@type'] === 'Question' && q.name && q.acceptedAnswer?.text))) fail('FAQPage is malformed');
    if (ty.includes('Article') && !(i.headline && i.datePublished && i.dateModified && i.image && i.author)) fail('Article is missing headline, dates, image or author');
    if (ty.includes('ImageObject') && !(i.contentUrl && i.width && i.height && i.license && i.creditText)) fail('ImageObject is incomplete');
    if (ty.includes('DigitalDocument') && !(i.contentUrl && i.encodingFormat === 'application/pdf')) fail('DigitalDocument is incomplete');
    if (ty.includes('AudioObject') && !(i.contentUrl && i.encodingFormat)) fail('AudioObject is incomplete');
    for (const u of [i.contentUrl, i.thumbnailUrl].filter((u) => typeof u === 'string' && u.startsWith('https://surahyasinfull.com/'))) {
      try {
        await readFile(join(dist, new URL(u).pathname));
      } catch {
        fail(`JSON-LD points to a missing file ${u}`);
      }
    }
  }
  // FAQ: at most one FAQPage, and it must say exactly what the accordion shows.
  const faqLd = items.filter((i) => [i['@type']].flat().includes('FAQPage'));
  if (faqLd.length > 1) fail(`${faqLd.length} FAQPage blocks (only one allowed)`);
  const shown = [...html.matchAll(/<h3[^>]*data-faq-q[^>]*>([\s\S]*?)<\/h3>[\s\S]*?<div[^>]*data-faq-a[^>]*>([\s\S]*?)<\/div>\s*<\/details>/g)].map((m) => [unescape(m[1]), m[2]]);
  if (shown.length || faqLd.length) {
    const ld = faqLd[0]?.mainEntity ?? [];
    if (shown.length !== ld.length) fail(`FAQ shows ${shown.length} questions, JSON-LD has ${ld.length}`);
    shown.forEach(([q, a], k) => {
      const abs = a.replace(/href="\//g, 'href="https://surahyasinfull.com/');
      if (ld[k]?.name !== q) fail(`FAQ question ${k + 1} differs from JSON-LD`);
      if (unescape(abs) !== unescape(ld[k]?.acceptedAnswer?.text ?? '')) fail(`FAQ answer ${k + 1} differs from JSON-LD`);
    });
  }
  // Visible breadcrumbs on every inner page.
  if (rel !== 'index.html' && !html.includes('aria-label="Breadcrumb"')) fail('no visible breadcrumbs');
}

// Error pages: right status pages exist, are noindex, and stay out of the sitemap.
for (const f of ['404.html', '500.html']) {
  const html = await readFile(join(dist, f), 'utf8').catch(() => '');
  if (!html) fail0(f, 'missing');
  else if (!/<meta name="robots" content="noindex/.test(html)) fail0(f, 'must be noindex');
}
{
  const sm = await readFile(join(dist, 'sitemap-0.xml'), 'utf8');
  if (/\/(404|500)(\.html|\/)?</.test(sm)) fail0('sitemap-0.xml', 'lists an error page');
  // The 500 page must not depend on any other file (the site may be down).
  const e500 = await readFile(join(dist, '500.html'), 'utf8');
  if (/<link[^>]+(stylesheet|preload)|<script[^>]+src=|<img[^>]+src=/.test(e500)) fail0('500.html', 'loads other files; it must be self-contained');
}

// robots.txt: points to a sitemap that exists, and blocks nothing search
// engines need (pages, images, PDFs, CSS/JS, fonts). Only /print/ is blocked.
{
  const robots = await readFile(join(dist, 'robots.txt'), 'utf8').catch(() => '');
  if (!robots) fail0('robots.txt', 'missing');
  const sm = robots.match(/^Sitemap: https:\/\/surahyasinfull\.com\/(\S+)$/m)?.[1];
  if (!sm) fail0('robots.txt', 'no Sitemap line');
  else await readFile(join(dist, sm)).catch(() => fail0('robots.txt', `sitemap ${sm} does not exist`));
  const blocked = [...robots.matchAll(/^Disallow:\s*(\S*)/gm)].map((m) => m[1]).filter(Boolean);
  for (const b of blocked) if (b !== '/print/') fail0('robots.txt', `unexpected Disallow: ${b}`);
}

// sitemap.xml: exactly the indexable pages (no print, error or noindex pages),
// each once, with absolute trailing-slash URLs, and image entries for /surah-yasin-image/.
{
  const xml = await readFile(join(dist, 'sitemap.xml'), 'utf8').catch(() => '');
  if (!xml.startsWith('<?xml') || !xml.includes('<urlset')) fail0('sitemap.xml', 'missing or not a urlset');
  const listed = [...xml.matchAll(/<url><loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
  if (new Set(listed).size !== listed.length) fail0('sitemap.xml', 'duplicate URLs');
  const expected = [];
  for (const file of await htmlFiles(dist)) {
    const rel = file.slice(dist.length + 1).replace(/\\/g, '/');
    if (rel.startsWith('print/')) continue;
    const html = await readFile(file, 'utf8');
    if (/<meta name="robots" content="noindex/.test(html)) continue;
    expected.push(`https://surahyasinfull.com/${rel.replace(/index\.html$/, '')}`);
  }
  for (const u of expected) if (!listed.includes(u)) fail0('sitemap.xml', `missing ${u}`);
  for (const u of listed) {
    if (!expected.includes(u)) fail0('sitemap.xml', `lists a page that is not indexable: ${u}`);
    if (!u.endsWith('/')) fail0('sitemap.xml', `URL without trailing slash: ${u}`);
  }
  const imgs = [...xml.matchAll(/<image:loc>https:\/\/surahyasinfull\.com(\/[^<]+)<\/image:loc>/g)].map((m) => m[1]);
  if (!imgs.length) fail0('sitemap.xml', 'no image entries');
  for (const i of imgs) await readFile(join(dist, i)).catch(() => fail0('sitemap.xml', `image ${i} does not exist`));
  if (!failed) console.log(`✓ sitemap.xml: ${listed.length} pages (all indexable pages, nothing else), ${imgs.length} images`);
}

if (!pages) {
  console.error('✗ No surah pages found in dist/');
  process.exit(1);
}
if (failed) process.exit(1);
console.log(`✓ dist: ${pages} surah and print page(s) (${mushafPages} with Mushaf view); all ${data.verses.length} verses render exactly as in the data`);
console.log(`✓ dist: ${seoPages} public page(s) have one <h1>, unique titles and descriptions, canonical URLs, valid JSON-LD, RTL marked, no broken internal links`);
console.log(`✓ dist: SEO rules pass (title 50–60 + suffix, description 140–160, robots, OG/Twitter with 1200×630 image, icons, alt text, breadcrumbs, JSON-LD types)`);
console.log(`✓ dist: ${ayat.length} verse pages (/ayat/1/–/ayat/${data.verses.length}/), each with its Arabic exactly as in the data`);
