// Builders for JSON-LD objects (schema.org). WebSite and BreadcrumbList are
// added to every page by BaseLayout; pages add the rest.
import { SITE } from '../config/site';
import { CONTENT_PUBLISHED, CONTENT_UPDATED, fullTitle, ogImagePath, type PageSeo } from '../config/seo';

export const abs = (path: string) => new URL(path, SITE.url).href;
const org = { '@type': 'Organization', name: SITE.name, url: `${SITE.url}/`, logo: { '@type': 'ImageObject', url: abs('/icon-512.png') } };

export const websiteSchema = () => ({
  '@type': 'WebSite',
  '@id': `${SITE.url}/#website`,
  name: SITE.name,
  url: `${SITE.url}/`,
  inLanguage: 'en',
});

export const breadcrumbSchema = (items: { name: string; path: string }[]) => ({
  '@type': 'BreadcrumbList',
  itemListElement: items.map((it, i) => ({ '@type': 'ListItem', position: i + 1, name: it.name, item: abs(it.path) })),
});

export const webPageSchema = (seo: PageSeo, extra: Record<string, unknown> = {}) => ({
  '@type': 'WebPage',
  '@id': `${abs(seo.path)}#webpage`,
  url: abs(seo.path),
  name: fullTitle(seo.title),
  description: seo.description,
  inLanguage: 'en',
  isPartOf: { '@id': `${SITE.url}/#website` },
  primaryImageOfPage: { '@type': 'ImageObject', url: abs(ogImagePath(seo.og)), width: 1200, height: 630 },
  datePublished: CONTENT_PUBLISHED,
  dateModified: CONTENT_UPDATED,
  ...extra,
});

export const articleSchema = (seo: PageSeo, extra: Record<string, unknown> = {}) => ({
  '@type': 'Article',
  headline: seo.h1,
  description: seo.description,
  url: abs(seo.path),
  mainEntityOfPage: { '@id': `${abs(seo.path)}#webpage` },
  datePublished: CONTENT_PUBLISHED,
  dateModified: CONTENT_UPDATED,
  inLanguage: 'en',
  image: { '@type': 'ImageObject', url: abs(ogImagePath(seo.og)), width: 1200, height: 630 },
  author: org,
  publisher: org,
  isPartOf: { '@id': `${SITE.url}/#website` },
  ...extra,
});

/** FAQPage from the same items the visible accordion renders; links made absolute. */
export const faqSchema = (faqs: { q: string; html: string }[]) => ({
  '@type': 'FAQPage',
  mainEntity: faqs.map((f) => ({
    '@type': 'Question',
    name: f.q,
    acceptedAnswer: { '@type': 'Answer', text: f.html.replace(/href="\//g, `href="${abs('/')}`) },
  })),
});

/** A downloadable file (PDF). */
export const fileSchema = (o: { name: string; description: string; url: string; bytes: number; pages?: number; inLanguage: string[] }) => ({
  '@type': ['MediaObject', 'DigitalDocument'],
  name: o.name,
  description: o.description,
  contentUrl: abs(o.url),
  encodingFormat: 'application/pdf',
  contentSize: `${Math.round(o.bytes / 1024)} KB`,
  ...(o.pages ? { numberOfPages: o.pages } : {}),
  inLanguage: o.inLanguage,
  isAccessibleForFree: true,
  publisher: org,
  dateModified: CONTENT_UPDATED,
});

export const imageSchema = (o: { name: string; caption: string; url: string; width: number; height: number; thumbnail?: string }) => ({
  '@type': 'ImageObject',
  name: o.name,
  caption: o.caption,
  description: o.caption,
  contentUrl: abs(o.url),
  url: abs(o.url),
  width: o.width,
  height: o.height,
  encodingFormat: o.url.endsWith('.jpg') ? 'image/jpeg' : 'image/png',
  ...(o.thumbnail ? { thumbnailUrl: abs(o.thumbnail) } : {}),
  creator: org,
  creditText: `${SITE.name}; Arabic text: Tanzil Project (tanzil.net)`,
  copyrightNotice: 'Arabic text: Tanzil Quran Text (Uthmani), CC BY 3.0, reproduced verbatim. Image design: Surah Yasin Full.',
  license: abs('/surah-yasin-image/#using-the-images'),
  acquireLicensePage: abs('/surah-yasin-image/#using-the-images'),
  isAccessibleForFree: true,
  inLanguage: 'ar',
});

export const audioSchema = (o: { name: string; description: string; reciter: string; url: string; firstFile: string }) => ({
  '@type': 'AudioObject',
  name: o.name,
  description: o.description,
  url: abs(o.url),
  contentUrl: o.firstFile,
  encodingFormat: 'audio/mpeg',
  inLanguage: 'ar',
  isAccessibleForFree: true,
  byArtist: { '@type': 'Person', name: o.reciter },
});
