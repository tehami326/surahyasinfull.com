// Every audio URL on the site is built here. To move to self-hosted files
// (e.g. Cloudflare R2), change the host `base` values below; nothing else.
//
// Hosts and terms (checked 2026-12-13):
// - Islamic Network CDN (alquran.cloud): "You may stream, embed and download the
//   recitations for personal and educational use." "If you put them in a
//   commercial product, the reciters may ask you to remove them." Ask before ads.
// - EveryAyah.com: no published terms. Ask before ads.

type Host = {
  name: string;
  base: string;
  /** Builds the file path for one verse. */
  path: (folder: string, surah: number, verse: number, globalAyah: number) => string;
};

export const AUDIO_HOSTS = {
  islamicNetwork: {
    name: 'Islamic Network CDN',
    base: 'https://cdn.islamic.network/quran/audio',
    // Files are numbered by position in the whole Quran (1–6236).
    path: (folder, _s, _v, globalAyah) => `${folder}/${globalAyah}.mp3`,
  },
  everyAyah: {
    name: 'EveryAyah.com',
    base: 'https://everyayah.com/data',
    // Files are named SSSVVV.mp3, e.g. 036001.mp3.
    path: (folder, s, v) => `${folder}/${String(s).padStart(3, '0')}${String(v).padStart(3, '0')}.mp3`,
  },
} satisfies Record<string, Host>;

export type Reciter = {
  id: string;
  name: string;
  /** Shorter names for buttons: label (desktop) and short (mobile). */
  label: string;
  short: string;
  style: 'Murattal' | 'Mujawwad';
  host: keyof typeof AUDIO_HOSTS;
  /** Folder or edition on the host, including the bitrate. */
  folder: string;
  kbps: number;
};

// Highest real bitrate available verse by verse (never below 128 here).
// Checked on 2026-12-13 by decoding the MP3 frame headers, not by folder name:
// Islamic Network's "128/ar.mahermuaiqly" files are really 64 kbps, so Maher
// comes from EveryAyah. Run `node scripts/check-audio.mjs` to re-check.
export const RECITERS: Reciter[] = [
  { id: 'alafasy', name: 'Mishary Rashid Alafasy', label: 'Mishary Alafasy', short: 'Alafasy', style: 'Murattal', host: 'islamicNetwork', folder: '128/ar.alafasy', kbps: 128 },
  { id: 'abdulbasit-mujawwad', name: 'Abdul Basit Abdus Samad', label: 'Abdul Basit', short: 'Abdul Basit', style: 'Mujawwad', host: 'everyAyah', folder: 'Abdul_Basit_Mujawwad_128kbps', kbps: 128 },
  { id: 'maher', name: 'Maher Al-Muaiqly', label: 'Maher Al-Muaiqly', short: 'Al-Muaiqly', style: 'Murattal', host: 'everyAyah', folder: 'MaherAlMuaiqly128kbps', kbps: 128 },
  { id: 'yasser-dosari', name: 'Yasser Al-Dosari', label: 'Yasser Al-Dosari', short: 'Al-Dosari', style: 'Murattal', host: 'everyAyah', folder: 'Yasser_Ad-Dussary_128kbps', kbps: 128 },
];

export const DEFAULT_RECITER = 'alafasy';

export function audioUrl(reciter: Reciter, surah: number, verse: number, globalAyahStart: number): string {
  const host = AUDIO_HOSTS[reciter.host];
  return `${host.base}/${host.path(reciter.folder, surah, verse, globalAyahStart + verse - 1)}`;
}

/**
 * No reciter's verse-1 file includes the Bismillah (checked by duration), so
 * the player plays the same reciter's recitation of it (Al-Fatihah 1:1) first.
 * Not used for Surah At-Tawbah (9), which has no Bismillah.
 */
export function bismillahUrl(reciter: Reciter): string {
  const host = AUDIO_HOSTS[reciter.host];
  return `${host.base}/${host.path(reciter.folder, 1, 1, 1)}`;
}
