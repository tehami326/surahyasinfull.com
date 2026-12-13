// Verse-by-verse audio player.
// - Two <audio> elements: while one plays, the next verse preloads in the other,
//   so there is no gap between verses ("double buffering").
// - Playing from verse 1 plays the reciter's Bismillah first (step 0).
// - Highlights and (optionally) scrolls to the verse being recited.
// - Media Session API for lock-screen / headset controls.

import { DEFAULT_RECITER, RECITERS, audioUrl, bismillahUrl, type Reciter } from '../config/audio';

const root = document.querySelector<HTMLElement>('[data-player]');

type Prefs = { reciter: string; rate: number; follow: boolean };
const PREFS_KEY = 'sy:audio';

function loadPrefs(): Prefs {
  const d: Prefs = { reciter: DEFAULT_RECITER, rate: 1, follow: true };
  try {
    const s = JSON.parse(localStorage.getItem(PREFS_KEY) || '{}');
    if (RECITERS.some((r) => r.id === s.reciter)) d.reciter = s.reciter;
    if ([0.75, 1, 1.25, 1.5].includes(s.rate)) d.rate = s.rate;
    if (typeof s.follow === 'boolean') d.follow = s.follow;
  } catch {}
  return d;
}

function savePrefs(p: Prefs) {
  try {
    localStorage.setItem(PREFS_KEY, JSON.stringify(p));
  } catch {}
}

if (root) {
  const surah = Number(root.dataset.surah);
  const surahName = root.dataset.surahName ?? '';
  const total = Number(root.dataset.verses);
  const globalStart = Number(root.dataset.globalStart);
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  const $ = <T extends Element>(sel: string) => root.querySelector<T>(sel)!;
  const btnToggle = $<HTMLButtonElement>('[data-p="toggle"]');
  const btnRepeat = $<HTMLButtonElement>('[data-p="repeat"]');
  const btnFollow = $<HTMLButtonElement>('[data-p="follow"]');
  const selReciter = $<HTMLSelectElement>('[data-p="reciter"]');
  const selRate = $<HTMLSelectElement>('[data-p="rate"]');
  const nowText = $<HTMLElement>('[data-now]');
  const nowReciter = $<HTMLElement>('[data-now-reciter]');
  const progress = $<HTMLElement>('[data-progress]');

  let cur = $<HTMLAudioElement>('audio[data-a]');
  let nxt = $<HTMLAudioElement>('audio[data-b]');

  const prefs = loadPrefs();
  let reciter: Reciter = RECITERS.find((r) => r.id === prefs.reciter)!;
  let step = 1; // 0 = Bismillah, 1..total = verses
  let repeat = false;
  let started = false;

  const urlFor = (s: number) => (s === 0 ? bismillahUrl(reciter) : audioUrl(reciter, surah, s, globalStart));
  const label = (s: number) => (s === 0 ? `Surah ${surahName}: Bismillah` : `Surah ${surahName}, verse ${s}`);
  const view = () => document.documentElement.dataset.view || 'verses';
  // The verse's element in each view (Mushaf text and Verse-by-verse list).
  const elsFor = (s: number) =>
    (s === 0 ? ['bismillah'] : [`verse-${s}`, `m-${s}`]).map((id) => document.getElementById(id)).filter(Boolean) as HTMLElement[];
  const visibleEl = (s: number) =>
    s === 0 ? document.getElementById('bismillah') : document.getElementById(view() === 'mushaf' ? `m-${s}` : `verse-${s}`);

  // --- UI state -----------------------------------------------------------
  selReciter.value = reciter.id;
  // Keep the control bar's reciter menu and label in step with the player.
  const syncReciterUi = () => {
    document.documentElement.dataset.reciter = reciter.id;
    document.querySelectorAll<HTMLElement>('[data-set-reciter]').forEach((b) =>
      b.setAttribute('aria-checked', String(b.dataset.setReciter === reciter.id)),
    );
  };
  syncReciterUi();
  selRate.value = String(prefs.rate);
  btnFollow.setAttribute('aria-pressed', String(prefs.follow));
  nowReciter.textContent = `${reciter.name}${reciter.style === 'Mujawwad' ? ' (Mujawwad)' : ''}`;

  // Options sit inline on wide screens and in a popover on narrow ones.
  const options = $<HTMLElement>('[data-options]');
  const inline = $<HTMLElement>('[data-options-inline]');
  const popover = root.querySelector<HTMLElement>('#player-options')!;
  const wide = window.matchMedia('(min-width: 1024px)');
  const placeOptions = () => (wide.matches ? inline : popover).appendChild(options);
  placeOptions();
  wide.addEventListener('change', placeOptions);

  function setPlayingUi(playing: boolean) {
    btnToggle.setAttribute('aria-label', playing ? 'Pause' : 'Play');
    $('[data-icon="play"]').classList.toggle('hidden', playing);
    $('[data-icon="pause"]').classList.toggle('hidden', !playing);
    if ('mediaSession' in navigator) navigator.mediaSession.playbackState = playing ? 'playing' : 'paused';
  }

  function highlight(s: number) {
    document.querySelectorAll('[data-playing]').forEach((el) => el.removeAttribute('data-playing'));
    elsFor(s).forEach((e) => e.setAttribute('data-playing', ''));
    const el = visibleEl(s);
    if (!el) return;
    nowText.textContent = s === 0 ? `${surahName}: Bismillah` : `${surahName} ${surah}:${s}`;
    progress.style.width = `${(s / total) * 100}%`;
    if (prefs.follow && view() !== 'virtues') {
      const r = el.getBoundingClientRect();
      const barTop = root.getBoundingClientRect().top;
      const top = document.querySelector('[data-view-tabs]')?.getBoundingClientRect().bottom ?? 72;
      // Mushaf lines are short: move on once the verse reaches the lower third.
      const low = view() === 'mushaf' ? barTop - (barTop - top) / 3 : barTop - 8;
      if (r.top < top || r.bottom > low) {
        document.documentElement.setAttribute('data-cv-off', ''); // exact positions (see reading.ts)
        el.scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth', block: 'start' });
      }
    }
  }

  function updateMediaSession(s: number) {
    if (!('mediaSession' in navigator)) return;
    navigator.mediaSession.metadata = new MediaMetadata({
      title: label(s),
      artist: reciter.name,
      album: 'Surah Yasin Full',
      artwork: [{ src: '/icon-512.png', sizes: '512x512', type: 'image/png' }],
    });
  }

  // --- Playback -----------------------------------------------------------
  function preloadNext() {
    const n = step + 1;
    if (n > total || repeat) {
      nxt.removeAttribute('src');
      nxt.dataset.step = '';
      return;
    }
    if (nxt.dataset.step === String(n) && nxt.dataset.reciter === reciter.id) return;
    nxt.preload = 'auto';
    nxt.src = urlFor(n);
    nxt.dataset.step = String(n);
    nxt.dataset.reciter = reciter.id;
    nxt.load();
  }

  async function startCurrent() {
    cur.playbackRate = prefs.rate;
    highlight(step);
    updateMediaSession(step);
    try {
      await cur.play();
    } catch (e) {
      if ((e as DOMException).name !== 'AbortError') showError();
      return;
    }
    preloadNext();
  }

  function playStep(s: number) {
    started = true;
    step = Math.max(0, Math.min(total, s));
    // Use the preloaded element if it already holds this step.
    if (nxt.dataset.step === String(step) && nxt.dataset.reciter === reciter.id) {
      cur.pause();
      [cur, nxt] = [nxt, cur];
    } else {
      cur.pause();
      cur.src = urlFor(step);
      cur.dataset.step = String(step);
      cur.dataset.reciter = reciter.id;
    }
    void startCurrent();
  }

  /** Play from a verse; starting at verse 1 includes the Bismillah. */
  function playFrom(v: number) {
    playStep(v <= 1 ? 0 : v);
  }

  function onEnded(e: Event) {
    if (e.target !== cur) return;
    if (repeat) {
      cur.currentTime = 0;
      void cur.play();
      return;
    }
    if (step >= total) {
      setPlayingUi(false);
      document.querySelectorAll('[data-playing]').forEach((el) => el.removeAttribute('data-playing'));
      step = 1;
      started = false;
      return;
    }
    playStep(step + 1);
  }

  function showError() {
    setPlayingUi(false);
    const t = document.getElementById('sy-toast');
    if (t) {
      t.textContent = 'Could not load the recitation. Check your connection and try again.';
      t.dataset.show = '';
      setTimeout(() => delete t.dataset.show, 3500);
    }
  }

  for (const a of [cur, nxt]) {
    a.addEventListener('ended', onEnded);
    a.addEventListener('play', (e) => e.target === cur && setPlayingUi(true));
    a.addEventListener('pause', (e) => e.target === cur && !cur.ended && setPlayingUi(false));
    a.addEventListener('error', (e) => e.target === cur && cur.getAttribute('src') && showError());
  }

  // --- Controls -------------------------------------------------------------
  btnToggle.addEventListener('click', () => {
    if (!started) return playFrom(1);
    if (cur.paused) void cur.play();
    else cur.pause();
  });
  $('[data-p="prev"]').addEventListener('click', () => playStep(step <= 1 ? 0 : step - 1));
  $('[data-p="next"]').addEventListener('click', () => step < total && playStep(step + 1));

  btnRepeat.addEventListener('click', () => {
    repeat = !repeat;
    btnRepeat.setAttribute('aria-pressed', String(repeat));
    cur.loop = false;
    preloadNext();
  });
  btnFollow.addEventListener('click', () => {
    prefs.follow = !prefs.follow;
    btnFollow.setAttribute('aria-pressed', String(prefs.follow));
    savePrefs(prefs);
  });
  selRate.addEventListener('change', () => {
    prefs.rate = Number(selRate.value);
    cur.playbackRate = prefs.rate;
    savePrefs(prefs);
  });
  selReciter.addEventListener('change', () => {
    reciter = RECITERS.find((r) => r.id === selReciter.value)!;
    prefs.reciter = reciter.id;
    savePrefs(prefs);
    nowReciter.textContent = `${reciter.name}${reciter.style === 'Mujawwad' ? ' (Mujawwad)' : ''}`;
    syncReciterUi();
    nxt.removeAttribute('src');
    nxt.dataset.step = '';
    // Continue the same verse with the new reciter if something was playing.
    if (started && !cur.paused) playStep(step);
    else if (started) {
      cur.src = urlFor(step);
      cur.dataset.step = String(step);
      cur.dataset.reciter = reciter.id;
    }
  });

  // Per-verse "play" buttons and the "Play full surah" button.
  document.querySelectorAll<HTMLButtonElement>('[data-action="play"]').forEach((b) => (b.hidden = false));
  // Reciter menu in the control bar: change reciter (keeps playing if playing).
  document.querySelectorAll<HTMLElement>('[data-set-reciter]').forEach((b) =>
    b.addEventListener('click', () => {
      selReciter.value = b.dataset.setReciter!;
      selReciter.dispatchEvent(new Event('change'));
      document.getElementById('menu-reciter')?.hidePopover();
    }),
  );

  document.addEventListener('click', (e) => {
    const t = (e.target as Element).closest<HTMLElement>('[data-action="play"], [data-play-surah], [data-pick-reciter]');
    if (!t) return;
    if (t.dataset.pickReciter) {
      selReciter.value = t.dataset.pickReciter;
      selReciter.dispatchEvent(new Event('change'));
    }
    if (t.hasAttribute('data-play-surah') || t.dataset.pickReciter) {
      repeat = false;
      btnRepeat.setAttribute('aria-pressed', 'false');
      playFrom(1);
    } else {
      playFrom(Number(t.dataset.v));
    }
  });

  // Lock screen / headset controls.
  if ('mediaSession' in navigator) {
    const ms = navigator.mediaSession;
    ms.setActionHandler('play', () => (started ? void cur.play() : playFrom(1)));
    ms.setActionHandler('pause', () => cur.pause());
    ms.setActionHandler('previoustrack', () => playStep(step <= 1 ? 0 : step - 1));
    ms.setActionHandler('nexttrack', () => step < total && playStep(step + 1));
    try {
      ms.setActionHandler('stop', () => {
        cur.pause();
        cur.currentTime = 0;
      });
    } catch {}
  }

  setPlayingUi(false);
}
