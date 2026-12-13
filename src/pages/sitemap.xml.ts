// /sitemap.xml: every indexable page, plus image entries for the images page.
// A static endpoint (see Astro docs, "Endpoints"), so it is served by the dev
// server as well as written to dist/ at build time. The page list comes from
// the same config and feature flags the routes use; scripts/check-dist.mjs
// fails the build if it ever differs from the pages actually built.
// (@astrojs/sitemap also writes sitemap-index.xml + sitemap-0.xml at build.)
import type { APIRoute } from 'astro';
import { CONTENT_UPDATED, PAGES } from '../config/seo';
import { FEATURES } from '../config/site';
import { enabledLandings } from '../data/landings';
import { VIRTUES } from '../data/virtues';
import { getSurah } from '../lib/surahs';
import images from '../data/surah-images.json';

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

export const GET: APIRoute = ({ site }) => {
  const abs = (path: string) => new URL(path, site).href;
  const { data } = getSurah('yasin');
  const paths = [
    PAGES.home.path,
    ...enabledLandings().map((l) => l.seo.path),
    PAGES.audio.path,
    PAGES.pdf.path,
    PAGES.image.path,
    ...(FEATURES.benefitsPage && VIRTUES.length ? [PAGES.benefits.path] : []),
    ...data.verses.map((v) => `/ayat/${v.n}/`),
    PAGES.about.path,
    PAGES.contact.path,
    PAGES.privacy.path,
    PAGES.terms.path,
    PAGES.disclaimer.path,
  ];
  const imageEntries = Object.keys(images)
    .map((id) => `<image:image><image:loc>${esc(abs(`/images/surah-yasin/${id}.png`))}</image:loc></image:image>`)
    .join('');
  const urls = paths
    .map((p) => `<url><loc>${esc(abs(p))}</loc><lastmod>${CONTENT_UPDATED}</lastmod>${p === PAGES.image.path ? imageEntries : ''}</url>`)
    .join('');
  const xml = `<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">${urls}</urlset>\n`;
  return new Response(xml, { headers: { 'Content-Type': 'application/xml; charset=utf-8' } });
};
