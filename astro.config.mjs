// @ts-check
import { defineConfig, fontProviders } from 'astro/config';

import tailwindcss from '@tailwindcss/vite';
import sitemap from '@astrojs/sitemap';
import { readFileSync } from 'node:fs';

const SITE = 'https://surahyasinfull.com';
// Last content change (kept in step with CONTENT_UPDATED in src/config/seo.ts).
const CONTENT_UPDATED = readFileSync(new URL('./src/config/seo.ts', import.meta.url), 'utf8').match(/CONTENT_UPDATED = '([\d-]+)'/)?.[1];
// Image sitemap entries for the image page, from the generator's manifest.
const surahImages = Object.keys(JSON.parse(readFileSync(new URL('./src/data/surah-images.json', import.meta.url), 'utf8')));

// https://astro.build/config
export default defineConfig({
  site: SITE,
  trailingSlash: 'always',
  // The floating dev toolbar sat on top of the audio player. Dev-only, never in the built site.
  devToolbar: { enabled: false },

  vite: {
    plugins: [tailwindcss()],
  },

  integrations: [
    sitemap({
      // Print-only pages (used to generate the PDFs) are not for search engines.
      filter: (page) => !page.includes('/print/') && !/\/(404|500)\/?$/.test(page),
      namespaces: { news: false, video: false, image: true, xhtml: false },
      serialize(item) {
        // The sitemap library writes <image:image> entries from `img`; the
        // integration's own type does not list it.
        /** @type {any} */ const out = { ...item, lastmod: CONTENT_UPDATED };
        if (item.url === `${SITE}/surah-yasin-image/`) {
          out.img = surahImages.map((id) => ({ url: `${SITE}/images/surah-yasin/${id}.png` }));
        }
        return out;
      },
    }),
  ],

  // Every font is downloaded at build time and served from our own domain.
  // font-display defaults to "swap".
  fonts: [
    {
      provider: fontProviders.fontsource(),
      name: 'Geist',
      cssVariable: '--font-geist',
      weights: ['100 900'],
      styles: ['normal'],
      // latin-ext covers transliterated names (Muḥammad, Qurʾān); fetched only when used.
      subsets: ['latin', 'latin-ext'],
      fallbacks: ['Arial', 'sans-serif'],
    },
    {
      provider: fontProviders.fontsource(),
      name: 'Geist Mono',
      cssVariable: '--font-geist-mono',
      weights: ['100 900'],
      styles: ['normal'],
      subsets: ['latin'],
      fallbacks: ['ui-monospace', 'monospace'],
    },
    // Default Quran font: the only font we preload.
    {
      provider: fontProviders.fontsource(),
      name: 'Amiri Quran',
      cssVariable: '--font-amiri-quran',
      weights: [400],
      styles: ['normal'],
      subsets: ['arabic'],
      fallbacks: ['serif'],
    },
    // Optional "Simple Arabic font" in reading settings; loads only when chosen.
    {
      provider: fontProviders.fontsource(),
      name: 'Scheherazade New',
      cssVariable: '--font-scheherazade',
      weights: [400],
      styles: ['normal'],
      subsets: ['arabic'],
      fallbacks: ['serif'],
    },
    // Urdu translation in proper Nastaliq; loads only when Urdu is on screen.
    {
      provider: fontProviders.fontsource(),
      name: 'Noto Nastaliq Urdu',
      cssVariable: '--font-nastaliq',
      weights: ['400 700'],
      styles: ['normal'],
      subsets: ['arabic'],
      fallbacks: ['serif'],
    },
    // Hindi translation; loads only when Hindi is on screen.
    {
      provider: fontProviders.fontsource(),
      name: 'Noto Sans Devanagari',
      cssVariable: '--font-devanagari',
      weights: ['100 900'],
      styles: ['normal'],
      subsets: ['devanagari'],
      fallbacks: ['sans-serif'],
    },
  ],
});
