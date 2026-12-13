#!/usr/bin/env node
// Checks that every audio file the player can request exists and is really at
// least 128 kbps (read from the MP3 frame header, not trusted from folder names).
// Needs the network, so it is run by hand: `node scripts/check-audio.mjs`.

import { readFile } from 'node:fs/promises';
import { RECITERS, audioUrl, bismillahUrl } from '../src/config/audio.ts';

const MIN_KBPS = 128;
const data = JSON.parse(await readFile(new URL('../src/data/surahs/yasin.json', import.meta.url), 'utf8'));

const BITRATES = {
  1: [0, 32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320], // MPEG-1 Layer III
  2: [0, 8, 16, 24, 32, 40, 48, 56, 64, 80, 96, 112, 128, 144, 160], // MPEG-2/2.5 Layer III
};

function firstFrameKbps(buf) {
  let i = 0;
  if (buf.subarray(0, 3).toString('latin1') === 'ID3') {
    i = 10 + (((buf[6] & 127) << 21) | ((buf[7] & 127) << 14) | ((buf[8] & 127) << 7) | (buf[9] & 127));
  }
  for (; i + 4 <= buf.length; i++) {
    const h = buf.readUInt32BE(i);
    if (((h >>> 21) & 0x7ff) !== 0x7ff) continue;
    const ver = (h >>> 19) & 3, layer = (h >>> 17) & 3, bri = (h >>> 12) & 15, sri = (h >>> 10) & 3;
    if (layer !== 1 || bri === 0 || bri === 15 || sri === 3 || ver === 1) continue;
    return BITRATES[ver === 3 ? 1 : 2][bri];
  }
  return null;
}

async function check(url) {
  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      // ID3 tags can be large; 64 KB is enough to reach the first frame.
      const res = await fetch(url, { headers: { Range: 'bytes=0-65535', 'User-Agent': 'Mozilla/5.0 (compatible; site-build)' } });
      if (!res.ok) return { url, error: `HTTP ${res.status}` };
      const kbps = firstFrameKbps(Buffer.from(await res.arrayBuffer()));
      return kbps ? { url, kbps } : { url, error: 'no MP3 frame found' };
    } catch (e) {
      if (attempt === 3) return { url, error: String(e) };
    }
  }
}

let failed = 0;
for (const r of RECITERS) {
  const urls = [bismillahUrl(r), ...data.verses.map((v) => audioUrl(r, data.surah, v.n, data.globalAyahStart))];
  const results = [];
  for (let i = 0; i < urls.length; i += 8) results.push(...(await Promise.all(urls.slice(i, i + 8).map(check))));
  const bad = results.filter((x) => x.error || x.kbps < MIN_KBPS);
  const rates = [...new Set(results.filter((x) => x.kbps).map((x) => x.kbps))].sort((a, b) => a - b);
  console.log(`${bad.length ? '✗' : '✓'} ${r.name} (${r.style}): ${results.length - bad.length}/${results.length} files OK, kbps seen: ${rates.join(', ')}`);
  for (const b of bad) console.log(`    ${b.url} -> ${b.error ?? b.kbps + ' kbps'}`);
  failed += bad.length;
}
process.exit(failed ? 1 : 0);
