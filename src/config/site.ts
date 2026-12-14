// Site-wide settings. One place to change names, links and feature flags.


// Google AdSense. Keep ADS_ENABLED false until the AdSense client ID is added.
// Ads render only when enabled AND a client ID is set; with either missing,
// AdSlot outputs nothing at all (no empty gaps, no Google script).
// Before enabling: Tanzil's answer on Urdu (see FEATURES), the reciters'
// audio terms, and a consent banner (CMP) for EEA/UK visitors.
export const ADS = {
  enabled: false,
  client: '', // e.g. 'ca-pub-XXXXXXXXXXXXXXXX'
  // Ad unit IDs from AdSense › Ads › By ad unit. Leave '' to skip a position.
  slots: {
    underTitle: '',
    afterVerse20: '',
    afterVerse50: '',
    afterLastVerse: '',
    sidebar: '',
  },
} as const;

export type AdPosition = keyof typeof ADS.slots;
export const adsOn = () => ADS.enabled && /^ca-pub-\d{10,}$/.test(ADS.client);

// Content switches. When false, that translation is hidden everywhere and its
// landing page is not built, linked or listed in the sitemap.
export const FEATURES = {
  // Urdu (Fateh Muhammad Jalandhry, via Tanzil.net). Tanzil marks its translation
  // files "for non-commercial purposes only"; permission has been requested.
  // Set to false if Tanzil declines, BEFORE switching ADS.enabled on.
  urduTranslation: true,
  // Hindi (Azizul Haq Al-Omari, via QuranEnc.com; re-publishing allowed).
  hindiTranslation: true,
  // Bangla (Bengali): QuranEnc's only Bengali edition is bengali_rwwad
  // (Rowwad Translation Center). Off until the owner approves it and its data
  // has been added and validated like the other translations.
  banglaTranslation: false,
  // No transliteration with a clear licence yet.
  transliteration: false,
  // Benefits page: religious content, published only after the owner has
  // checked every hadith reference and grading. Links stay hidden until then.
  benefitsPage: false,
} as const;

// The home page description from the brief. "transliteration" is only claimed
// while that feature is switched on, so the description never promises
// something the page does not have.
const DESCRIPTION_FULL =
  'Read Surah Yasin full in Arabic with Urdu, English and Hindi translation, transliteration and verse-by-verse audio by famous Qaris. Free PDF download.';

export const SITE = {
  name: 'Surah Yasin Full',
  url: 'https://surahyasinfull.com',
  locale: 'en',
  // Set up this address (e.g. Cloudflare Email Routing) before launch.
  contactEmail: 'contact@surahyasinfull.com',
  description: FEATURES.transliteration
    ? DESCRIPTION_FULL
    : DESCRIPTION_FULL.replace(' translation, transliteration and', ' translation and'),
} as const;

// Google Analytics 4. Loaded only on the live hosts below (never on localhost,
// previews or workers.dev), after the page has loaded, with Google Consent Mode
// v2. See src/components/layout/Analytics.astro and the privacy policy.
export const ANALYTICS = {
  ga4: 'G-4V65FYBQ1C',
  hosts: ['surahyasinfull.com', 'www.surahyasinfull.com'],
} as const;

export type NavItem = { label: string; href: string };

export const NAV: NavItem[] = [
  { label: 'Read', href: '/' },
  { label: 'Listen', href: '/surah-yasin-audio/' },
  ...(FEATURES.benefitsPage ? [{ label: 'Benefits', href: '/surah-yasin-benefits/' }] : []),
  { label: 'PDF', href: '/surah-yasin-pdf/' },
  { label: 'Images', href: '/surah-yasin-image/' },
];

export const FOOTER_GROUPS: { title: string; items: NavItem[] }[] = [
  {
    title: 'Read',
    items: [
      { label: 'Surah Yasin (Arabic)', href: '/' },
      { label: 'Surah Yasin in English', href: '/surah-yasin-english/' },
      ...(FEATURES.urduTranslation ? [{ label: 'Surah Yasin in Urdu', href: '/surah-yasin-urdu/' }] : []),
      ...(FEATURES.hindiTranslation
        ? [{ label: 'Surah Yasin in Hindi', href: '/surah-yasin-hindi/' }]
        : []),
      ...(FEATURES.banglaTranslation ? [{ label: 'Surah Yasin in Bangla', href: '/surah-yasin-bangla/' }] : []),
      { label: 'Verse by verse (ayat 1–83)', href: '/ayat/1/' },
      ...(FEATURES.transliteration
        ? [{ label: 'Transliteration', href: '/surah-yasin-transliteration/' }]
        : []),
    ],
  },
  {
    title: 'Learn & listen',
    items: [
      { label: 'Audio by famous Qaris', href: '/surah-yasin-audio/' },
      ...(FEATURES.benefitsPage ? [{ label: 'Benefits with references', href: '/surah-yasin-benefits/' }] : []),
      { label: 'Free PDF download', href: '/surah-yasin-pdf/' },
      { label: 'Images and calligraphy', href: '/surah-yasin-image/' },
    ],
  },
  {
    title: 'Site',
    items: [
      { label: 'About', href: '/about/' },
      { label: 'Contact', href: '/contact/' },
      { label: 'Privacy policy', href: '/privacy-policy/' },
      { label: 'Terms & conditions', href: '/terms/' },
      { label: 'Disclaimer', href: '/disclaimer/' },
    ],
  },
];
