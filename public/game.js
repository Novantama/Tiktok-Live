// Feature-detect native Popover API per Modern Web Guidance
if (!Object.hasOwn(HTMLElement.prototype, 'popover')) {
  import('https://unpkg.com/@oddbird/popover-polyfill@latest/dist/popover.min.js').catch(() => {});
}

const params = new URLSearchParams(window.location.search);
const isLiveMode = params.get('live') === '1';
const isSafeZonePreview = params.get('safezone') === '1';
if (isLiveMode) {
  document.body.classList.add('live-mode');
}
if (isSafeZonePreview) {
  document.body.classList.add('safezone-preview');
}

const MAX_PLAYERS = 28;
const HILL_SUMMIT_Y = 4.25;
const HILL_BASE_RADIUS = 5.65;
const PARTICLE_POOL_SIZE = 112;
const METEOR_POOL_SIZE = 36;
const PROVOCATION_MILESTONES = [30, 60, 120, 180];
const PRESTIGE_TIERS = [
  { id: 'senopati', minSeconds: 0, minCoins: 0, title: '🗡️ SENOPATI MUDA', color: 0xffd24d, mythic: false },
  { id: 'tumenggung', minSeconds: 20, minCoins: 5, title: '🛡️ TUMENGGUNG SAKTI', color: 0x38bdf8, mythic: false },
  { id: 'adipati', minSeconds: 45, minCoins: 30, title: '👑 ADIPATI PENGUASA', color: 0xf59e0b, mythic: false },
  { id: 'maharaja', minSeconds: 75, minCoins: 100, title: '🔥 SRI MAHARAJA', color: 0xfb7185, mythic: false },
  { id: 'naga_surya', minSeconds: 120, minCoins: 250, title: '🐉 PRABU NAGA SURYA', color: 0xc084fc, mythic: false },
  { id: 'cakrawartin', minSeconds: 180, minCoins: 500, title: '⚡ PRABU CAKRAWARTIN', color: 0x34d399, mythic: true },
  { id: 'dewa_abadi', minSeconds: 240, minCoins: 1000, title: '🌟 DEWA MAHARAJA ABADI', color: 0xfff3b0, mythic: true },
];
const RANDOM_NAMES = [
  'sari.manis', 'budi_77', 'rina22', 'eko_boss', 'dewi.vip',
  'joko_king', 'lala_99', 'agus.pro', 'bimo_sultan', 'putri_zz',
  'nina_id', 'yogi.gg', 'tika_ok', 'doni_90',
];
const AVATAR_PALETTE = [
  0xff4d6d, 0x38bdf8, 0x34d399, 0xfb923c, 0xc084fc,
  0xfacc15, 0xf472b6, 0x2dd4bf, 0x60a5fa, 0xa3e635,
];

// DOM refs
const throneHeaderEl = document.getElementById('throne-header');
const rulerPortraitWrapEl = document.getElementById('ruler-portrait-wrap');
const rulerAvatarImgEl = document.getElementById('ruler-avatar-img');
const rulerAvatarInitialEl = document.getElementById('ruler-avatar-initial');
const rulerFrameImgEl = document.getElementById('ruler-frame-img');
const royalTitlePillEl = document.getElementById('royal-title-pill');
const rulerNameEl = document.getElementById('ruler-name');
const bountyPillEl = document.getElementById('bounty-pill');
const nextTierPillEl = document.getElementById('next-tier-pill');
const reignTimerEl = document.getElementById('reign-timer');
const shieldPillEl = document.getElementById('shield-pill');
const staminaFillEl = document.getElementById('stamina-fill');
const sabdaTickerEl = document.getElementById('sabda-ticker');
const sabdaBadgeEl = document.getElementById('sabda-badge');
const sabdaTextEl = document.getElementById('sabda-text');
const leaderboardEl = document.getElementById('leaderboard-strip');
const hofStripEl = document.getElementById('hof-strip');
const hofSpenderEl = document.getElementById('hof-spender');
const hofReignEl = document.getElementById('hof-reign');
const hofSlayerEl = document.getElementById('hof-slayer');
const duelBannerEl = document.getElementById('duel-war-banner');
const duelTimerEl = document.getElementById('duel-timer');
const duelLeftNameEl = document.getElementById('duel-left-name');
const duelRightNameEl = document.getElementById('duel-right-name');
const duelBarLeftEl = document.getElementById('duel-bar-left');
const duelBarRightEl = document.getElementById('duel-bar-right');
const duelLeftScoreEl = document.getElementById('duel-left-score');
const duelRightScoreEl = document.getElementById('duel-right-score');
const badgeSuddenDeathEl = document.getElementById('badge-sudden-death');
const badgeBountyRushEl = document.getElementById('badge-bounty-rush');
const comboPillEl = document.getElementById('combo-pill');
const challengerCountEl = document.getElementById('challenger-count');
const feedToastStackEl = document.getElementById('feed-toast-stack');
const alertBannerEl = document.getElementById('alert-banner');
const alertKickerEl = document.getElementById('alert-kicker');
const alertTitleEl = document.getElementById('alert-title');
const alertSubEl = document.getElementById('alert-sub');
const ttsPillEl = document.getElementById('tts-pill');
const ttsProviderEl = document.getElementById('tts-provider');
const ttsTextEl = document.getElementById('tts-text');
const audioUnlockBtn = document.getElementById('audio-unlock-btn');

// Settings state
let ttsVolume = 1.0;
let sfxVolume = 0.65;
let audioCtx = null;

// Game & Ego state
const players = new Map();
let kingId = null;
let kingStamina = 100;
let kingShields = 0;
let kingInvulnTimer = 0;
let kingReignSeconds = 0;
let kingCoupStreak = 0;
let kingMythicActive = false;
let currentDecree = '';
let lastDethronedId = null;
let lastDethronedAt = 0;
let lastDethronedBy = null;
let hitMilestones = new Set();
let alertTimeout = null;
let comboHideTimeout = null;
let sabdaHideTimeout = null;
let sabdaVisible = false;
let liveSimRunning = false;
let skyFlashTimer = 0;
let skyFlashColor = 0x3a1c14;
let shakeIntensity = 0;
let cinemaTimer = 0;
let auraMoteAccum = 0;
let lastRenderedAvatarUrl = '';

// Server-synced Ego Modes & Hall of Fame
let egoState = {
  suddenDeath: false,
  bountyRushActive: false,
  bountyRushRemainingSec: 0,
  topSpender: null,
  longestReign: null,
  topSlayer: null,
};

// Active Perang Sultan (Duel Takhta)
let activeDuel = null; // { leftId, rightId, leftPower, rightPower, timer }

// Three.js engine & assets
let THREE = null;
let usingFallback2D = false;
let scene, camera, renderer, skyMat, spotConeMat;
let arenaMixer = null;
let characterTemplate = null;
let propBombTemplate = null;
let propMeteorTemplate = null;
let propCoinTemplate = null;
let propShieldTemplate = null;
let contactShadowGeo = null;
let contactShadowMat = null;
let sharedParticleGeo = null;
let throneCrownMesh = null;
let throneAuraMesh = null;
let mandalaMesh = null;
let wahyuFlareTex = null;
const projectiles = [];
const particlePool = [];
const meteorPool = [];
const lightningBolts = [];
const shockwaves = [];
const fallbackCanvas = document.getElementById('fallback-canvas');
const fallbackCtx = fallbackCanvas.getContext('2d');

// ---------------------------------------------------------------------------
// Procedural Web Audio SFX (Gamelan Pelog, Gong Agung & Kendang Perang)
// ---------------------------------------------------------------------------
function ensureAudioContext() {
  if (!audioCtx) {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (AudioCtx) audioCtx = new AudioCtx();
  }
  if (audioCtx && audioCtx.state === 'suspended') {
    audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

function playTone(freqStart, freqEnd, duration, type = 'triangle', gainPeak = 0.16, delay = 0) {
  const ctx = ensureAudioContext();
  if (!ctx || sfxVolume <= 0.01) return;
  const now = ctx.currentTime + delay;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freqStart, now);
  if (freqEnd !== freqStart) {
    osc.frequency.exponentialRampToValueAtTime(Math.max(30, freqEnd), now + duration);
  }
  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.linearRampToValueAtTime(gainPeak * sfxVolume, now + 0.02);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(now);
  osc.stop(now + duration + 0.03);
}

function playGamelanNote(freq, duration = 0.45, gainPeak = 0.14, delay = 0) {
  const ctx = ensureAudioContext();
  if (!ctx || sfxVolume <= 0.01) return;
  const now = ctx.currentTime + delay;
  [
    { f: freq, g: gainPeak, type: 'triangle' },
    { f: freq * 2.012, g: gainPeak * 0.28, type: 'sine' },
  ].forEach((voice) => {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = voice.type;
    osc.frequency.setValueAtTime(voice.f, now);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(voice.g * sfxVolume, now + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.04);
  });
}

function playGongAgung(gainPeak = 0.26, delay = 0) {
  const ctx = ensureAudioContext();
  if (!ctx || sfxVolume <= 0.01) return;
  const now = ctx.currentTime + delay;
  [
    { f0: 65.4, f1: 58.0, g: gainPeak, dur: 1.55, type: 'sine' },
    { f0: 68.9, f1: 61.5, g: gainPeak * 0.72, dur: 1.45, type: 'sine' },
    { f0: 130.8, f1: 120.0, g: gainPeak * 0.34, dur: 0.95, type: 'triangle' },
  ].forEach((v) => {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = v.type;
    osc.frequency.setValueAtTime(v.f0, now);
    osc.frequency.exponentialRampToValueAtTime(v.f1, now + v.dur);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(v.g * sfxVolume, now + 0.035);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + v.dur);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + v.dur + 0.05);
  });
}

function playKendangPerang(delay = 0) {
  // Punchy traditional war drum cadence (dhung - tak - dhung - dhung)
  playTone(135, 52, 0.16, 'triangle', 0.22, delay);
  playTone(320, 180, 0.09, 'square', 0.09, delay + 0.14);
  playTone(145, 56, 0.16, 'triangle', 0.22, delay + 0.26);
  playTone(155, 58, 0.22, 'triangle', 0.26, delay + 0.4);
}

// ---------------------------------------------------------------------------
// ElevenLabs Adaptive BGM, Auto-Ducking & Zero-Latency SFX Buffer Engine
// ---------------------------------------------------------------------------
let bgmVolume = 0.32;
let bgmMode = 'auto'; // 'auto' | 'chill' | 'war' | 'mythic' | 'off'
let activeBgmKey = null;
let bgmDucked = false;
let sfxPreloadStarted = false;
const sfxBuffers = new Map();

const BGM_URLS = {
  chill: './assets/audio/bgm/bgm_keraton_chill.mp3',
  war: './assets/audio/bgm/bgm_perang_sultan.mp3',
  mythic: './assets/audio/bgm/bgm_gerhana_mythic.mp3',
};

const bgmTracks = {};
Object.entries(BGM_URLS).forEach(([key, url]) => {
  const el = new Audio(url);
  el.loop = true;
  el.preload = 'auto';
  el.volume = 0;
  bgmTracks[key] = el;
});

const SFX_MAP = {
  spawn: './assets/audio/sfx/sfx_prajurit_spawn.mp3',
  follow: './assets/audio/sfx/sfx_api_suci_follow.mp3',
  crown: './assets/audio/sfx/sfx_fanfare_penobatan.mp3',
  revenge: './assets/audio/sfx/sfx_kudeta_dendam.mp3',
  duel: './assets/audio/sfx/sfx_duel_clash.mp3',
  bomb: './assets/audio/sfx/sfx_meriam_cetbang.mp3',
  shield: './assets/audio/sfx/sfx_perisai_mandala.mp3',
  shield_crack: './assets/audio/sfx/sfx_perisai_retak.mp3',
  lightning: './assets/audio/sfx/sfx_petir_gatotkaca.mp3',
  meteor: './assets/audio/sfx/sfx_wahyu_meteor.mp3',
  mythic: './assets/audio/sfx/sfx_gerhana_cakrawartin.mp3',
  coin: './assets/audio/sfx/sfx_koin_gobog.mp3',
  war_drum: './assets/audio/sfx/sfx_genderang_perang.mp3',
  gong: './assets/audio/sfx/sfx_gong_agung.mp3',
};

function desiredBgmKey() {
  if (bgmMode === 'off') return null;
  if (bgmMode !== 'auto') return bgmMode;
  if (typeof mythicEclipseTimer !== 'undefined' && mythicEclipseTimer > 0) return 'mythic';
  if (typeof kingInvulnTimer !== 'undefined' && kingInvulnTimer > 12) return 'mythic';
  if (typeof egoState !== 'undefined' && (egoState.suddenDeath || egoState.bountyRushActive)) return 'war';
  if (typeof activeDuel !== 'undefined' && activeDuel) return 'war';
  return 'chill';
}

function syncBgmVolume() {
  const duckFactor = bgmDucked ? 0.28 : 1.0;
  Object.entries(bgmTracks).forEach(([key, el]) => {
    const target = key === activeBgmKey ? bgmVolume * duckFactor : 0;
    el.volume = Math.max(0, Math.min(1, target));
  });
}

function updateBgm() {
  const next = desiredBgmKey();
  if (next === activeBgmKey) {
    syncBgmVolume();
    return;
  }
  activeBgmKey = next;
  Object.entries(bgmTracks).forEach(([key, el]) => {
    if (key === activeBgmKey && bgmVolume > 0.01) {
      el.play().catch(() => {});
    } else if (key !== activeBgmKey && !el.paused) {
      el.pause();
    }
  });
  syncBgmVolume();
}

function setBgmDuck(ducked) {
  bgmDucked = Boolean(ducked);
  syncBgmVolume();
}

async function preloadElevenLabsSfx() {
  if (sfxPreloadStarted) return;
  const ctx = ensureAudioContext();
  if (!ctx) return;
  sfxPreloadStarted = true;
  await Promise.allSettled(
    Object.entries(SFX_MAP).map(async ([key, url]) => {
      try {
        const res = await fetch(url);
        if (!res.ok) return;
        const arr = await res.arrayBuffer();
        const decoded = await ctx.decodeAudioData(arr);
        sfxBuffers.set(key, decoded);
      } catch {
        // Fallback to procedural Gamelan synth seamlessly
      }
    })
  );
}

function playSfxBuffer(kind) {
  const ctx = ensureAudioContext();
  const buf = sfxBuffers.get(kind);
  if (!ctx || !buf || sfxVolume <= 0.01) return false;
  try {
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const gain = ctx.createGain();
    gain.gain.value = sfxVolume;
    src.connect(gain);
    gain.connect(ctx.destination);
    src.start(0);
    return true;
  } catch {
    return false;
  }
}

function playSfx(kind) {
  if (playSfxBuffer(kind)) return;
  switch (kind) {
    case 'spawn':
      playGamelanNote(392.0, 0.32, 0.11, 0);
      break;
    case 'like':
      playGamelanNote(587.33, 0.22, 0.08, 0);
      break;
    case 'follow':
      playGamelanNote(293.66, 0.32, 0.12, 0);
      playGamelanNote(392.0, 0.36, 0.12, 0.1);
      playGamelanNote(587.33, 0.55, 0.14, 0.2);
      break;
    case 'crown':
      playGongAgung(0.28, 0);
      playGamelanNote(293.66, 0.36, 0.14, 0.05);
      playGamelanNote(392.0, 0.36, 0.14, 0.18);
      playGamelanNote(440.0, 0.42, 0.15, 0.31);
      playGamelanNote(587.33, 0.85, 0.16, 0.44);
      break;
    case 'revenge':
      playKendangPerang(0);
      playGongAgung(0.32, 0.18);
      playGamelanNote(466.16, 0.36, 0.16, 0.1);
      playGamelanNote(587.33, 0.46, 0.16, 0.24);
      playGamelanNote(783.99, 0.9, 0.18, 0.38);
      break;
    case 'duel':
      playKendangPerang(0);
      playGamelanNote(311.13, 0.28, 0.14, 0.06);
      playGamelanNote(440.0, 0.35, 0.14, 0.22);
      break;
    case 'bomb':
      playTone(460, 140, 0.22, 'sine', 0.13, 0);
      playTone(120, 34, 0.45, 'sawtooth', 0.22, 0.18);
      break;
    case 'shield':
      playGamelanNote(440.0, 0.42, 0.13, 0);
      playGamelanNote(587.33, 0.48, 0.13, 0.11);
      playGamelanNote(783.99, 0.65, 0.14, 0.22);
      break;
    case 'lightning':
      playTone(1700, 82, 0.32, 'sawtooth', 0.18, 0);
      playGamelanNote(311.13, 0.24, 0.14, 0.05);
      playGamelanNote(466.16, 0.35, 0.15, 0.14);
      playGongAgung(0.22, 0.08);
      break;
    case 'meteor':
      playGongAgung(0.34, 0);
      playTone(230, 58, 0.6, 'sawtooth', 0.2, 0.02);
      playGamelanNote(293.66, 0.3, 0.15, 0.1);
      playGamelanNote(311.13, 0.3, 0.15, 0.22);
      playGamelanNote(440.0, 0.35, 0.15, 0.34);
      playGamelanNote(587.33, 0.45, 0.16, 0.46);
      playGamelanNote(783.99, 0.9, 0.17, 0.58);
      playGongAgung(0.3, 0.62);
      break;
    case 'mythic':
      playKendangPerang(0);
      playGongAgung(0.38, 0.05);
      playTone(190, 48, 0.85, 'sawtooth', 0.22, 0.08);
      playGamelanNote(293.66, 0.4, 0.16, 0.15);
      playGamelanNote(392.0, 0.4, 0.16, 0.28);
      playGamelanNote(466.16, 0.45, 0.17, 0.41);
      playGamelanNote(587.33, 0.55, 0.18, 0.54);
      playGamelanNote(783.99, 1.1, 0.2, 0.67);
      playGongAgung(0.36, 0.72);
      break;
    default:
      break;
  }
}

window.addEventListener('pointerdown', () => {
  ensureAudioContext();
  preloadElevenLabsSfx();
  updateBgm();
  audioUnlockBtn.classList.add('hidden');
});

audioUnlockBtn.addEventListener('click', () => {
  ensureAudioContext();
  preloadElevenLabsSfx();
  updateBgm();
  audioUnlockBtn.classList.add('hidden');
  drainTtsQueue();
});

// ---------------------------------------------------------------------------
// Sequential TTS Player Queue
// ---------------------------------------------------------------------------
const ttsQueue = [];
let ttsPlaying = false;

function showTtsPill(clip) {
  ttsProviderEl.textContent =
    clip.provider === 'elevenlabs'
      ? 'ElevenLabs'
      : clip.provider === 'elevenlabs-template'
        ? (clip.voiceRole || 'ElevenLabs')
        : clip.provider === 'browser-fallback'
          ? 'Suara Lokal'
          : 'TTS ID';
  ttsTextEl.textContent = clip.text || '';
  ttsPillEl.classList.toggle(
    'elevenlabs',
    clip.provider === 'elevenlabs' || clip.provider === 'elevenlabs-template'
  );
  ttsPillEl.classList.add('speaking');
}

function hideTtsPill() {
  ttsPillEl.classList.remove('speaking');
}

function enqueueTts(clip) {
  if (!clip || !clip.text) return;
  if (clip.priority === 'high') {
    ttsQueue.unshift(clip);
  } else {
    if (ttsQueue.length >= 4) return;
    ttsQueue.push(clip);
  }
  drainTtsQueue();
}

function playBrowserSpeech(text) {
  return new Promise((resolve) => {
    if (!('speechSynthesis' in window) || ttsVolume <= 0.01) {
      setTimeout(resolve, 600);
      return;
    }
    const utter = new SpeechSynthesisUtterance(text);
    utter.lang = 'id-ID';
    utter.rate = 1.05;
    utter.volume = ttsVolume;
    const finish = () => resolve();
    utter.onend = finish;
    utter.onerror = finish;
    try {
      window.speechSynthesis.cancel();
      window.speechSynthesis.speak(utter);
      setTimeout(resolve, Math.min(8000, Math.max(1500, text.length * 85)));
    } catch {
      resolve();
    }
  });
}

async function drainTtsQueue() {
  if (ttsPlaying || ttsQueue.length === 0) return;
  ttsPlaying = true;
  setBgmDuck(true);
  const clip = ttsQueue.shift();
  showTtsPill(clip);

  try {
    if (clip.clipUrl && ttsVolume > 0.01) {
      const audio = new Audio(clip.clipUrl);
      audio.volume = ttsVolume;
      await new Promise((resolve) => {
        const done = () => resolve();
        audio.addEventListener('ended', done, { once: true });
        audio.addEventListener('error', done, { once: true });
        audio.play().catch((err) => {
          if (err?.name === 'NotAllowedError' && !isLiveMode) {
            audioUnlockBtn.classList.remove('hidden');
          }
          resolve();
        });
        setTimeout(done, 12000);
      });
    } else if (clip.provider === 'browser-fallback') {
      await playBrowserSpeech(clip.text);
    } else {
      await new Promise((r) => setTimeout(r, 900));
    }
  } finally {
    ttsPlaying = false;
    if (ttsQueue.length === 0) {
      setBgmDuck(false);
      setTimeout(() => {
        if (!ttsPlaying && ttsQueue.length === 0) hideTtsPill();
      }, 350);
    } else {
      drainTtsQueue();
    }
  }
}

// ---------------------------------------------------------------------------
// HUD Helpers, Prestige 7-Tier, Bounty & Duel System
// ---------------------------------------------------------------------------
function formatTimer(sec) {
  const s = Math.max(0, Math.floor(sec));
  const mm = String(Math.floor(s / 60)).padStart(2, '0');
  const ss = String(s % 60).padStart(2, '0');
  return `${mm}:${ss}`;
}

function getPrestigeInfo(seconds, coinsSpent, hasKing) {
  if (!hasKing) {
    return { current: { title: 'TAHTA LOWONG', color: 0xffd24d, mythic: false }, next: null, secToNext: 0 };
  }
  let idx = 0;
  for (let i = 0; i < PRESTIGE_TIERS.length; i += 1) {
    if (seconds >= PRESTIGE_TIERS[i].minSeconds || coinsSpent >= PRESTIGE_TIERS[i].minCoins) {
      idx = i;
    }
  }
  const current = PRESTIGE_TIERS[idx];
  const next = PRESTIGE_TIERS[idx + 1] || null;
  const secToNext = next ? Math.max(0, Math.ceil(next.minSeconds - seconds)) : 0;
  return { current, next, secToNext };
}

function getCurrentBounty() {
  const base = 150;
  const timeBonus = Math.floor(Math.max(0, kingReignSeconds) * 3.5);
  const shieldBonus = Math.max(0, kingShields) * 45;
  const streakBonus = Math.max(0, kingCoupStreak) * 60;
  const raw = Math.min(2500, base + timeBonus + shieldBonus + streakBonus);
  return egoState.bountyRushActive ? raw * 2 : raw;
}

function showAlert(kicker, title, sub, tier = 2, duration = 2900, { isRevenge = false } = {}) {
  alertKickerEl.textContent = kicker;
  alertTitleEl.textContent = title;
  alertSubEl.textContent = sub;
  alertBannerEl.classList.toggle('tier-4', tier >= 4);
  alertBannerEl.classList.toggle('revenge', isRevenge);
  alertBannerEl.classList.add('visible');
  clearTimeout(alertTimeout);
  alertTimeout = setTimeout(() => {
    alertBannerEl.classList.remove('visible');
  }, duration);
}

function showComboPill(uniqueId, streak) {
  if (streak < 2) return;
  comboPillEl.textContent = streak >= 5 ? `🔥 AMUK SULTAN x${streak} • @${uniqueId}` : `🔥 COMBO x${streak} • @${uniqueId}`;
  comboPillEl.classList.remove('hidden');
  clearTimeout(comboHideTimeout);
  comboHideTimeout = setTimeout(() => {
    comboPillEl.classList.add('hidden');
  }, 5000);
}

function addFeedToast(text, kind = 'chat') {
  const div = document.createElement('div');
  div.className = `feed-toast ${kind}`;
  div.textContent = text;
  feedToastStackEl.appendChild(div);
  while (feedToastStackEl.children.length > 2) {
    feedToastStackEl.removeChild(feedToastStackEl.firstChild);
  }
  setTimeout(() => {
    if (div.parentNode) div.remove();
  }, 3200);
}

function reportServerEgo(action, payload = {}) {
  fetch('/api/ego/control', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ action, ...payload }),
  }).catch(() => {});
}

function updateRulerPortrait(king, isMythic) {
  rulerPortraitWrapEl.classList.toggle('mythic', Boolean(king && isMythic));
  const targetFrame = king && isMythic
    ? './assets/ui/frame_mythic_cakrawartin.png'
    : './assets/ui/frame_maharaja_gold.png';
  if (!rulerFrameImgEl.src.endsWith(targetFrame.slice(1))) {
    rulerFrameImgEl.src = targetFrame;
  }

  if (!king) {
    rulerAvatarImgEl.classList.add('hidden');
    rulerAvatarInitialEl.classList.remove('hidden');
    rulerAvatarInitialEl.textContent = '👑';
    lastRenderedAvatarUrl = '';
    return;
  }

  const initial = (king.uniqueId || 'S').slice(0, 2).toUpperCase();
  rulerAvatarInitialEl.textContent = initial;

  if (king.avatarUrl && king.avatarUrl !== lastRenderedAvatarUrl) {
    lastRenderedAvatarUrl = king.avatarUrl;
    rulerAvatarImgEl.onload = () => {
      rulerAvatarImgEl.classList.remove('hidden');
      rulerAvatarInitialEl.classList.add('hidden');
    };
    rulerAvatarImgEl.onerror = () => {
      rulerAvatarImgEl.classList.add('hidden');
      rulerAvatarInitialEl.classList.remove('hidden');
    };
    rulerAvatarImgEl.src = king.avatarUrl;
  } else if (!king.avatarUrl) {
    rulerAvatarImgEl.classList.add('hidden');
    rulerAvatarInitialEl.classList.remove('hidden');
  }
}

function renderDuelBanner() {
  if (!activeDuel || activeDuel.timer <= 0) {
    duelBannerEl.classList.remove('active');
    return;
  }
  duelBannerEl.classList.add('active');
  duelTimerEl.textContent = `${Math.ceil(activeDuel.timer)}s`;
  duelLeftNameEl.textContent = `@${activeDuel.leftId}`;
  duelRightNameEl.textContent = `@${activeDuel.rightId}`;
  const total = Math.max(1, activeDuel.leftPower + activeDuel.rightPower);
  const leftPct = Math.max(12, Math.min(88, Math.round((activeDuel.leftPower / total) * 100)));
  duelBarLeftEl.style.width = `${leftPct}%`;
  duelBarRightEl.style.width = `${100 - leftPct}%`;
  duelLeftScoreEl.textContent = `${Math.floor(activeDuel.leftPower)}⚡`;
  duelRightScoreEl.textContent = `${Math.floor(activeDuel.rightPower)}⚡`;
}

function renderHofStrip() {
  hofSpenderEl.textContent = egoState.topSpender
    ? `@${egoState.topSpender.uniqueId} (${egoState.topSpender.totalCoins})`
    : '—';
  hofReignEl.textContent = egoState.longestReign
    ? `@${egoState.longestReign.uniqueId} (${formatTimer(egoState.longestReign.bestReign)})`
    : '—';
  hofSlayerEl.textContent = egoState.topSlayer
    ? `@${egoState.topSlayer.uniqueId} (${egoState.topSlayer.coups}x)`
    : '—';

  badgeSuddenDeathEl.classList.toggle('hidden', !egoState.suddenDeath);
  badgeBountyRushEl.classList.toggle('hidden', !egoState.bountyRushActive);
  if (egoState.bountyRushActive) {
    badgeBountyRushEl.textContent = `💀 SAYEMBARA 2X (${egoState.bountyRushRemainingSec}s)`;
  }

  const sdBtn = document.getElementById('btn-sudden-death');
  if (sdBtn) {
    sdBtn.textContent = egoState.suddenDeath ? '⚡ Perang Cepat: ON' : '⚡ Perang Cepat: OFF';
  }
}

function updateHud() {
  const king = kingId ? players.get(kingId) : null;
  const prestige = getPrestigeInfo(kingReignSeconds, king?.totalCoins || 0, Boolean(king));
  const isMythic = Boolean(king && (kingMythicActive || prestige.current.mythic));

  if (king) {
    rulerNameEl.textContent = `@${king.uniqueId}`;
    rulerNameEl.classList.remove('empty');
    throneHeaderEl.classList.add('crowned');
    throneHeaderEl.classList.toggle('mythic', isMythic);
    const bounty = getCurrentBounty();
    bountyPillEl.textContent = `💀 +${bounty}`;
    bountyPillEl.classList.remove('hidden');
    bountyPillEl.classList.toggle('rush', egoState.bountyRushActive);
    if (prestige.next && prestige.secToNext > 0) {
      nextTierPillEl.textContent = `⏳ ${prestige.secToNext}s → ${prestige.next.title.replace(/^[^\s]+\s/, '')}`;
    } else {
      nextTierPillEl.textContent = '🌟 PUNCAK KEABADIAN!';
    }
    if (currentDecree && sabdaVisible) {
      sabdaBadgeEl.textContent = `📜 @${king.uniqueId.slice(0, 10)}`;
      sabdaTextEl.textContent = `"${currentDecree}"`;
      sabdaTickerEl?.classList.remove('idle');
    } else {
      sabdaTickerEl?.classList.add('idle');
    }
  } else {
    rulerNameEl.textContent = 'TAHTA LOWONG — KOMEN REBUT!';
    rulerNameEl.classList.add('empty');
    throneHeaderEl.classList.remove('crowned', 'mythic');
    bountyPillEl.classList.add('hidden');
    bountyPillEl.classList.remove('rush');
    nextTierPillEl.textContent = '💬 Komen untuk serbu Singgasana';
    sabdaVisible = false;
    sabdaTickerEl?.classList.add('idle');
  }

  updateRulerPortrait(king, isMythic);
  royalTitlePillEl.textContent = prestige.current.title;
  reignTimerEl.textContent = `⏱️ ${formatTimer(kingReignSeconds)}`;
  shieldPillEl.textContent = kingInvulnTimer > 0
    ? `✨ ${Math.ceil(kingInvulnTimer)}s`
    : `🛡️ ${kingShields}`;
  shieldPillEl.classList.toggle('invuln', kingInvulnTimer > 0);
  staminaFillEl.style.width = `${Math.max(0, Math.min(100, king ? kingStamina : 100))}%`;
  challengerCountEl.textContent = `${players.size}⚔️`;

  const top3 = [...players.values()]
    .sort((a, b) => b.score - a.score)
    .slice(0, 3);
  const chips = leaderboardEl.querySelectorAll('.lb-chip');
  chips.forEach((chip, idx) => {
    const p = top3[idx];
    chip.querySelector('.lb-name').textContent = p ? `@${p.uniqueId}` : '—';
    chip.querySelector('.lb-score').textContent = p ? Math.floor(p.score) : '0';
  });

  renderDuelBanner();
  renderHofStrip();
}

// ---------------------------------------------------------------------------
// Sprite Label & Avatar Creation (Blender GLB + Fallback)
// ---------------------------------------------------------------------------
function makeNameSprite(label, isKing = false, isMythic = false) {
  const canvas = document.createElement('canvas');
  canvas.width = 340;
  canvas.height = 76;
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, canvas.width, canvas.height);

  ctx.fillStyle = isMythic
    ? 'rgba(136, 19, 55, 0.76)'
    : isKing
      ? 'rgba(130, 74, 0, 0.76)'
      : 'rgba(12, 8, 26, 0.72)';
  ctx.strokeStyle = isMythic ? '#fff3b0' : isKing ? '#ffe066' : 'rgba(255,255,255,0.4)';
  ctx.lineWidth = isKing ? 5 : 2.5;
  ctx.beginPath();
  ctx.roundRect(10, 10, 320, 56, 28);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = isKing ? '#fff5be' : '#ffffff';
  ctx.font = 'bold 26px "Segoe UI", system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const prefix = isMythic ? '🌟 ' : isKing ? '👑 ' : '';
  const text = `${prefix}${label}`;
  const display = text.length > 18 ? `${text.slice(0, 17)}…` : text;
  ctx.fillText(display, 170, 39);

  const texture = new THREE.CanvasTexture(canvas);
  texture.needsUpdate = true;
  const mat = new THREE.SpriteMaterial({ map: texture, transparent: true, depthTest: false });
  const sprite = new THREE.Sprite(mat);
  sprite.scale.set(1.22, 0.27, 1);
  sprite.position.set(0, 2.08, 0);
  sprite.renderOrder = 10;
  return sprite;
}

function makeChatSprite(comment) {
  const canvas = document.createElement('canvas');
  canvas.width = 360;
  canvas.height = 84;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = 'rgba(255, 255, 255, 0.96)';
  ctx.strokeStyle = '#ff9d2e';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.roundRect(8, 8, 344, 60, 20);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#1b102f';
  ctx.font = 'bold 22px "Segoe UI", system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const short = comment.length > 24 ? `${comment.slice(0, 23)}…` : comment;
  ctx.fillText(short, 180, 39);

  const tex = new THREE.CanvasTexture(canvas);
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false }));
  sprite.scale.set(1.45, 0.34, 1);
  sprite.position.set(0, 2.48, 0);
  sprite.renderOrder = 12;
  return sprite;
}

function hillHeightAtRadius(r) {
  if (r <= 1.52) return HILL_SUMMIT_Y;
  if (r <= 2.75) return 2.88;
  if (r <= 4.25) return 1.45;
  if (r <= HILL_BASE_RADIUS) return 0.25;
  return 0;
}

function colorForUser(uniqueId) {
  let hash = 0;
  for (let i = 0; i < uniqueId.length; i += 1) {
    hash = (hash * 31 + uniqueId.charCodeAt(i)) >>> 0;
  }
  return AVATAR_PALETTE[hash % AVATAR_PALETTE.length];
}

function createPlayerMesh(player) {
  if (!THREE || usingFallback2D) return null;
  const group = new THREE.Group();

  let bodyMat = null;
  let kingCrown = null;
  let royalCape = null;
  let royalScepter = null;
  let armL = null;
  let armR = null;
  let legL = null;
  let legR = null;

  if (characterTemplate) {
    const model = characterTemplate.clone(true);
    model.traverse((obj) => {
      if (obj.isMesh && obj.material?.name === 'Mat_CharTunic') {
        const clonedMat = obj.material.clone();
        clonedMat.color.setHex(player.color);
        obj.material = clonedMat;
        if (!bodyMat) bodyMat = clonedMat;
      }
      if (obj.name === 'KingCrown') kingCrown = obj;
      if (obj.name === 'RoyalCape') royalCape = obj;
      if (obj.name === 'RoyalScepter') royalScepter = obj;
      if (obj.name === 'ArmL') armL = obj;
      if (obj.name === 'ArmR') armR = obj;
      if (obj.name === 'LegL') legL = obj;
      if (obj.name === 'LegR') legR = obj;
    });
    group.add(model);
  } else {
    bodyMat = new THREE.MeshStandardMaterial({ color: player.color, roughness: 0.32, metalness: 0.2 });
    const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.36, 0.72, 6, 12), bodyMat);
    body.position.y = 0.72;
    group.add(body);
    const head = new THREE.Mesh(
      new THREE.SphereGeometry(0.28, 12, 12),
      new THREE.MeshStandardMaterial({ color: 0xffe4c4, roughness: 0.55 })
    );
    head.position.y = 1.42;
    group.add(head);
    kingCrown = new THREE.Mesh(
      new THREE.ConeGeometry(0.24, 0.34, 5),
      new THREE.MeshStandardMaterial({ color: 0xffd24d, emissive: 0x996300, metalness: 0.85, roughness: 0.2 })
    );
    kingCrown.position.y = 1.82;
    group.add(kingCrown);
  }

  if (kingCrown) kingCrown.visible = false;
  if (royalCape) royalCape.visible = false;
  if (royalScepter) royalScepter.visible = false;

  if (contactShadowGeo && contactShadowMat) {
    const shadow = new THREE.Mesh(contactShadowGeo, contactShadowMat);
    shadow.rotation.x = -Math.PI / 2;
    shadow.position.y = 0.03;
    group.add(shadow);
  }

  const shieldSphere = propShieldTemplate
    ? propShieldTemplate.clone(true)
    : new THREE.Mesh(
        new THREE.IcosahedronGeometry(0.98, 1),
        new THREE.MeshBasicMaterial({ color: 0xffd24d, transparent: true, opacity: 0.28, wireframe: true })
      );
  shieldSphere.traverse((o) => {
    if (o.isMesh) {
      o.material = new THREE.MeshBasicMaterial({
        color: 0xffd24d,
        transparent: true,
        opacity: 0.3,
        wireframe: true,
      });
    }
  });
  shieldSphere.position.y = 0.95;
  shieldSphere.visible = false;
  group.add(shieldSphere);

  const nameSprite = makeNameSprite(`@${player.uniqueId}`, false, false);
  group.add(nameSprite);

  group.userData = {
    bodyMat,
    kingCrown,
    royalCape,
    royalScepter,
    armL,
    armR,
    legL,
    legR,
    shieldSphere,
    nameSprite,
    chatSprite: null,
  };
  scene.add(group);
  return group;
}

function updatePlayerRegalia(player, isKing, isMythic = false) {
  if (!player.mesh || usingFallback2D) return;
  const ud = player.mesh.userData;
  if (ud.nameSprite) {
    ud.nameSprite.material.map?.dispose();
    ud.nameSprite.material.dispose();
    player.mesh.remove(ud.nameSprite);
  }
  const fresh = makeNameSprite(`@${player.uniqueId}`, isKing, isMythic);
  player.mesh.add(fresh);
  ud.nameSprite = fresh;
  if (ud.kingCrown) ud.kingCrown.visible = isKing;
  if (ud.royalCape) ud.royalCape.visible = isKing;
  if (ud.royalScepter) ud.royalScepter.visible = isKing;
}

function showPlayerChatBubble(player, comment) {
  if (!player.mesh || usingFallback2D || !comment) return;
  if (player.mesh.userData.chatSprite) {
    player.mesh.userData.chatSprite.material.map?.dispose();
    player.mesh.userData.chatSprite.material.dispose();
    player.mesh.remove(player.mesh.userData.chatSprite);
  }
  const sprite = makeChatSprite(comment);
  player.mesh.add(sprite);
  player.mesh.userData.chatSprite = sprite;
  player.chatTimer = 2.8;
}

// ---------------------------------------------------------------------------
// Pre-Allocated Object Pools & Wahyu Shockwave VFX
// ---------------------------------------------------------------------------
function initObjectPools() {
  if (!THREE || usingFallback2D) return;

  sharedParticleGeo = new THREE.OctahedronGeometry(0.16, 0);
  for (let i = 0; i < PARTICLE_POOL_SIZE; i += 1) {
    const mat = new THREE.MeshBasicMaterial({ color: 0xffd24d });
    const mesh = new THREE.Mesh(sharedParticleGeo, mat);
    mesh.visible = false;
    scene.add(mesh);
    particlePool.push({ mesh, active: false, vx: 0, vy: 0, vz: 0, life: 0, maxLife: 1 });
  }

  for (let i = 0; i < METEOR_POOL_SIZE; i += 1) {
    const isCoin = i % 3 === 0;
    let mesh;
    if (isCoin && propCoinTemplate) {
      mesh = propCoinTemplate.clone(true);
    } else if (!isCoin && propMeteorTemplate) {
      mesh = propMeteorTemplate.clone(true);
    } else {
      mesh = isCoin
        ? new THREE.Mesh(
            new THREE.CylinderGeometry(0.36, 0.36, 0.1, 14),
            new THREE.MeshStandardMaterial({ color: 0xffd24d, emissive: 0xb87700, metalness: 0.9, roughness: 0.15 })
          )
        : new THREE.Mesh(
            new THREE.DodecahedronGeometry(0.38, 0),
            new THREE.MeshStandardMaterial({ color: 0xff6b2b, emissive: 0xffaa00, emissiveIntensity: 0.85 })
          );
    }
    mesh.visible = false;
    scene.add(mesh);
    meteorPool.push({ mesh, active: false, vx: 0, vy: 0, vz: 0, isCoin, delay: 0 });
  }
}

function spawnWahyuShockwave(colorHex = 0xffd24d, maxScale = 7.5, duration = 0.95) {
  if (!THREE || usingFallback2D) return;
  const mat = new THREE.MeshBasicMaterial({
    map: wahyuFlareTex || null,
    color: colorHex,
    transparent: true,
    opacity: 0.92,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 2.2), mat);
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.set(0, HILL_SUMMIT_Y + 0.14, 0);
  scene.add(mesh);
  shockwaves.push({ mesh, life: duration, maxLife: duration, maxScale });
}

function spawnBurst(x, y, z, color, count = 20, speed = 4.6) {
  if (!THREE || usingFallback2D) return;
  let spawned = 0;
  for (let i = 0; i < particlePool.length && spawned < count; i += 1) {
    const pt = particlePool[i];
    if (pt.active) continue;
    pt.active = true;
    pt.mesh.visible = true;
    pt.mesh.position.set(x, y, z);
    pt.mesh.scale.setScalar(1);
    pt.mesh.material.color.setHex(color);
    pt.vx = (Math.random() - 0.5) * speed * 2;
    pt.vy = 2.0 + Math.random() * speed;
    pt.vz = (Math.random() - 0.5) * speed * 2;
    pt.maxLife = 0.65 + Math.random() * 0.55;
    pt.life = pt.maxLife;
    spawned += 1;
  }
}

function spawnMeteorShower(count = 24) {
  if (!THREE || usingFallback2D) return;
  let spawned = 0;
  for (let i = 0; i < meteorPool.length && spawned < count; i += 1) {
    const m = meteorPool[i];
    if (m.active) continue;
    const angle = Math.random() * Math.PI * 2;
    const r = Math.random() * 5.8;
    m.active = true;
    m.delay = Math.random() * 1.25;
    m.mesh.visible = false;
    m.mesh.position.set(
      Math.cos(angle) * r + (Math.random() - 0.5) * 4,
      11.5 + Math.random() * 8.5 + spawned * 0.22,
      Math.sin(angle) * r
    );
    m.vx = -1.4 + Math.random() * 2.8;
    m.vy = -(9.5 + Math.random() * 5.2);
    m.vz = -1.2 + Math.random() * 2.4;
    spawned += 1;
  }
}

// ---------------------------------------------------------------------------
// Player, Duel War & King of the Hill Ego Mechanics
// ---------------------------------------------------------------------------
function ensurePlayer(user) {
  const uniqueId = String(user?.uniqueId || 'penonton').replace(/^@+/, '');
  let player = players.get(uniqueId);
  if (player) {
    player.lastActiveAt = Date.now();
    if (user?.avatarUrl) player.avatarUrl = user.avatarUrl;
    if (user?.nickname) player.nickname = user.nickname;
    return player;
  }

  if (players.size >= MAX_PLAYERS) {
    let oldest = null;
    for (const p of players.values()) {
      if (p.uniqueId === kingId) continue;
      if (!oldest || p.lastActiveAt < oldest.lastActiveAt) oldest = p;
    }
    if (oldest) {
      if (oldest.mesh && scene) scene.remove(oldest.mesh);
      players.delete(oldest.uniqueId);
    }
  }

  const angle = Math.random() * Math.PI * 2;
  player = {
    uniqueId,
    nickname: user?.nickname || uniqueId,
    avatarUrl: user?.avatarUrl || '',
    color: colorForUser(uniqueId),
    angle,
    radius: HILL_BASE_RADIUS + 0.6,
    y: 0,
    vy: 0,
    knockbackTimer: 0,
    boostTimer: 0,
    titanTimer: 0,
    personalShields: 0,
    attackCooldown: 0,
    score: 0,
    totalCoins: 0,
    comboStreak: 0,
    lastGiftAt: 0,
    chatTimer: 0,
    lastActiveAt: Date.now(),
    mesh: null,
  };
  player.mesh = createPlayerMesh(player);
  players.set(uniqueId, player);
  playSfx('spawn');
  return player;
}

function registerDuelPower(player, powerValue) {
  const king = kingId ? players.get(kingId) : null;
  if (!king) return;

  if (!activeDuel) {
    if (player.uniqueId !== king.uniqueId) {
      activeDuel = {
        leftId: king.uniqueId,
        rightId: player.uniqueId,
        leftPower: Math.max(40, king.totalCoins * 5 + kingShields * 25),
        rightPower: powerValue,
        timer: 18,
      };
      playSfx('duel');
      addFeedToast(`⚔️ PERANG SULTAN: @${king.uniqueId} VS @${player.uniqueId}!`, 'revenge');
    }
    return;
  }

  if (player.uniqueId === activeDuel.leftId) {
    activeDuel.leftPower += powerValue;
    activeDuel.timer = Math.min(22, activeDuel.timer + 4);
  } else if (player.uniqueId === activeDuel.rightId) {
    activeDuel.rightPower += powerValue;
    activeDuel.timer = Math.min(22, activeDuel.timer + 4);
  } else {
    // New challenger overtakes the right slot if stronger
    activeDuel.rightId = player.uniqueId;
    activeDuel.rightPower = powerValue;
    activeDuel.timer = 18;
  }
}

function crownKing(player, {
  shields = 0,
  invuln = 0,
  bonusPoints = 100,
  label = 'WAHYU KERATON!',
  isMythic = false,
} = {}) {
  const prevKing = kingId ? players.get(kingId) : null;
  const isNewKing = !prevKing || prevKing.uniqueId !== player.uniqueId;
  const now = Date.now();

  let bountyAwarded = 0;
  let isRevengeCoup = false;

  if (prevKing && isNewKing) {
    // Report previous king's reign to Hall of Fame
    if (kingReignSeconds >= 5) {
      reportServerEgo('record_reign', {
        user: { uniqueId: prevKing.uniqueId, nickname: prevKing.nickname, avatarUrl: prevKing.avatarUrl },
        reignSeconds: Math.floor(kingReignSeconds),
      });
    }

    bountyAwarded = getCurrentBounty();
    if (lastDethronedId === player.uniqueId && lastDethronedBy === prevKing.uniqueId && now - lastDethronedAt <= 25000) {
      isRevengeCoup = true;
    }

    lastDethronedId = prevKing.uniqueId;
    lastDethronedBy = player.uniqueId;
    lastDethronedAt = now;

    prevKing.knockbackTimer = 1.3;
    prevKing.radius = Math.max(prevKing.radius, 4.1);
    prevKing.vy = 5.0;
    updatePlayerRegalia(prevKing, false, false);

    reportServerEgo('record_coup', {
      user: { uniqueId: player.uniqueId, nickname: player.nickname, avatarUrl: player.avatarUrl },
    });
  }

  kingId = player.uniqueId;
  kingStamina = 100;
  kingShields = Math.max(isNewKing ? 0 : kingShields, shields);
  kingInvulnTimer = Math.max(invuln, isNewKing ? 0 : kingInvulnTimer);
  if (isMythic) kingMythicActive = true;

  if (isNewKing) {
    kingReignSeconds = 0;
    kingCoupStreak = 1;
    kingMythicActive = Boolean(isMythic);
    currentDecree = '';
    hitMilestones.clear();
    cinemaTimer = isMythic ? 2.8 : 2.0;
    spawnBurst(0, HILL_SUMMIT_Y + 1.4, 0, isRevengeCoup ? 0xff4d6d : 0xffd24d, 32, 6.2);
    spawnWahyuShockwave(isRevengeCoup ? 0xff4d6d : isMythic ? 0xfff3b0 : 0xffd24d, isMythic ? 9.5 : 6.8, 1.0);
  } else {
    kingCoupStreak += 1;
  }

  player.radius = 0.05;
  player.y = HILL_SUMMIT_Y + 0.2;
  const revengeBonus = isRevengeCoup ? 250 : 0;
  player.score += bonusPoints + bountyAwarded + revengeBonus;
  updatePlayerRegalia(player, true, kingMythicActive);

  if (isMythic) {
    playSfx('mythic');
    showAlert('🌟 GERHANA CAKRAWARTIN!', `@${player.uniqueId}`, 'Dewa Maharaja menguasai Singgasana Mutlak!', 5, 4200);
  } else if (isRevengeCoup) {
    playSfx('revenge');
    addFeedToast(`🔥 DENDAM TERBALAS! @${player.uniqueId} balas gulingkan @${prevKing.uniqueId} (+${bountyAwarded + revengeBonus})!`, 'revenge');
    showAlert('🔥 DENDAM KESUMAT TERBALAS!', `@${player.uniqueId}`, `Kudeta balik +${bountyAwarded + revengeBonus} Poin Sayembara!`, 4, 3800, { isRevenge: true });
  } else if (bountyAwarded > 0) {
    playSfx('crown');
    addFeedToast(`💀 SAYEMBARA TERKLAIM! @${player.uniqueId} +${bountyAwarded} Poin!`, 'gift');
    showAlert(label, `@${player.uniqueId}`, `Tumbangkan Maharaja & klaim Sayembara +${bountyAwarded} Poin!`, invuln > 0 ? 4 : 2, 3300);
  } else {
    playSfx('crown');
    showAlert(label, `@${player.uniqueId}`, 'Menduduki Singgasana Garuda Kencana!', invuln > 0 ? 4 : 2);
  }
}

function knockbackRivals(excludeId, forceRadius = 4.8) {
  for (const p of players.values()) {
    if (p.uniqueId === excludeId) continue;
    p.radius = Math.max(p.radius, forceRadius);
    p.vy = 5.4 + Math.random() * 1.8;
    p.knockbackTimer = 1.25;
  }
}

function launchBombVfx(fromPlayer) {
  if (!THREE || usingFallback2D) return;
  const bomb = propBombTemplate
    ? propBombTemplate.clone(true)
    : new THREE.Mesh(
        new THREE.SphereGeometry(0.32, 12, 12),
        new THREE.MeshStandardMaterial({ color: 0x1a1a1a, emissive: 0xff3b30, emissiveIntensity: 0.8 })
      );
  const start = new THREE.Vector3(
    Math.cos(fromPlayer.angle) * fromPlayer.radius,
    fromPlayer.y + 1.6,
    Math.sin(fromPlayer.angle) * fromPlayer.radius
  );
  bomb.position.copy(start);
  scene.add(bomb);
  projectiles.push({
    mesh: bomb,
    start,
    end: new THREE.Vector3(0, HILL_SUMMIT_Y + 1.0, -0.2),
    t: 0,
    duration: 0.62,
  });
}

function spawnLightningVfx(x, z) {
  if (!THREE || usingFallback2D) return;
  const bolt = new THREE.Mesh(
    new THREE.CylinderGeometry(0.18, 0.38, 16, 6),
    new THREE.MeshBasicMaterial({ color: 0xfff3a1, transparent: true, opacity: 0.95 })
  );
  bolt.position.set(x, 8, z);
  scene.add(bolt);
  lightningBolts.push({ mesh: bolt, life: 0.38 });
}

function applyGiftAction(player, gift) {
  const { actionId, giftDisplayName, totalCoins, isMythicSultan, powerValue } = gift;
  const now = Date.now();
  if (now - player.lastGiftAt <= 12000) {
    player.comboStreak += 1;
  } else {
    player.comboStreak = 1;
  }
  player.lastGiftAt = now;
  player.totalCoins += totalCoins;

  const comboMult = 1 + Math.min(1.0, (player.comboStreak - 1) * 0.25);
  const effectivePower = Math.round((powerValue || totalCoins * 8) * comboMult);
  player.score += Math.round(Math.max(15, totalCoins * 5) * comboMult);

  if (player.comboStreak >= 2) {
    showComboPill(player.uniqueId, player.comboStreak);
  }
  registerDuelPower(player, effectivePower);

  const damageMult = egoState.suddenDeath ? 1.5 : 1.0;

  if (actionId === 'bom_kudeta') {
    playSfx('bomb');
    launchBombVfx(player);
    shakeIntensity = Math.max(shakeIntensity, 0.34);
    player.radius = Math.max(0.95, player.radius * 0.52);
    player.boostTimer = Math.max(player.boostTimer, 4);
    addFeedToast(`💣 @${player.uniqueId} tembak Meriam Cetbang (${giftDisplayName})!`, 'gift');

    setTimeout(() => {
      spawnBurst(0, HILL_SUMMIT_Y + 1.0, 0, 0xff5a1f, 24, 5.4);
      const king = kingId ? players.get(kingId) : null;
      if (!king) {
        crownKing(player, { shields: 0, bonusPoints: 80, label: 'MERIAM CETBANG!' });
      } else if (king.uniqueId === player.uniqueId) {
        kingStamina = Math.min(100, kingStamina + 25);
        showAlert('BENTENG KOKOH!', `@${player.uniqueId}`, 'Daya tahan tahta +25%', 1, 2000);
      } else if (kingInvulnTimer > 0) {
        showAlert('WAHYU KEBAL!', `@${king.uniqueId}`, 'Peluru Cetbang terpental!', 1, 2000);
      } else if (kingShields > 0) {
        kingShields -= 1;
        showAlert('PERISAI RETAK!', `@${player.uniqueId}`, `Sisa Perisai Mandala: ${kingShields}`, 1, 2200);
      } else {
        kingStamina -= Math.round(60 * comboMult * damageMult);
        if (kingStamina <= 0) {
          crownKing(player, { shields: 0, bonusPoints: 120, label: 'KUDETA CETBANG!' });
        } else {
          showAlert('SINGGASANA DIGEMPUR!', `@${player.uniqueId}`, `Daya tahan Gusti tersisa ${Math.floor(kingStamina)}%`, 1, 2100);
        }
      }
      updateHud();
    }, 520);
    return;
  }

  if (actionId === 'tameng_jetpack') {
    playSfx('shield');
    player.personalShields = Math.max(player.personalShields, 3);
    player.boostTimer = 6.5;
    player.radius = Math.min(player.radius, 1.45);
    spawnBurst(
      Math.cos(player.angle) * player.radius,
      player.y + 1,
      Math.sin(player.angle) * player.radius,
      0xffd24d,
      20,
      4.2
    );
    addFeedToast(`🛡️ @${player.uniqueId} Perisai Mandala Surya!`, 'gift');

    if (kingId === player.uniqueId) {
      kingShields = Math.min(10, kingShields + 3);
      kingStamina = 100;
      showAlert('PERISAI MANDALA +3!', `@${player.uniqueId}`, 'Benteng keraton makin sakti!', 2, 2400);
    } else if (!kingId) {
      crownKing(player, { shields: 3, bonusPoints: 120, label: 'LOMPATAN SAKTI!' });
    } else {
      showAlert('PERISAI MANDALA!', `@${player.uniqueId}`, 'Melompat sakti bawa 3 Perisai Emas!', 2, 2400);
    }
    return;
  }

  if (actionId === 'titan_petir') {
    playSfx('lightning');
    shakeIntensity = Math.max(shakeIntensity, 0.58);
    skyFlashColor = 0x3a2414;
    skyFlashTimer = 0.7;
    player.titanTimer = 15;
    player.personalShields = Math.max(player.personalShields, 2);
    spawnLightningVfx(0, 0);
    spawnWahyuShockwave(0xffe066, 6.2, 0.75);
    spawnBurst(0, HILL_SUMMIT_Y + 1.3, 0, 0xffe066, 32, 6.5);
    knockbackRivals(player.uniqueId, 4.9);
    addFeedToast(`⚡ @${player.uniqueId} Ajian Raksasa Gatotkaca!`, 'gift');

    if (kingId && kingId !== player.uniqueId && kingInvulnTimer > 0) {
      showAlert('GATOTKACA MENGAMUK!', `@${player.uniqueId}`, 'Penguasa masih kebal Wahyu Meteor!', 3, 2800);
    } else {
      crownKing(player, { shields: 2, bonusPoints: 220, label: '⚡ AJIAN GATOTKACA!' });
    }
    return;
  }

  // Tier 4 Wahyu Meteor OR Tier 5 Mythic Cakrawartin Eclipse
  const mythic = Boolean(isMythicSultan || totalCoins >= 500);
  playSfx(mythic ? 'mythic' : 'meteor');
  shakeIntensity = Math.max(shakeIntensity, mythic ? 1.1 : 0.85);
  skyFlashColor = mythic ? 0x5c1428 : 0x3a1c14;
  skyFlashTimer = mythic ? 2.6 : 1.8;
  player.titanTimer = mythic ? 28 : 20;
  spawnMeteorShower(mythic ? 36 : 28);
  spawnBurst(0, HILL_SUMMIT_Y + 1.4, 0, 0xffd24d, mythic ? 54 : 44, 8.6);
  spawnWahyuShockwave(mythic ? 0xfff3b0 : 0xff9d2e, mythic ? 10.2 : 7.5, 1.2);
  knockbackRivals(player.uniqueId, 5.8);
  addFeedToast(
    mythic
      ? `🌟 DEWA MAHARAJA @${player.uniqueId}: GERHANA CAKRAWARTIN!`
      : `☄️ GUSTI PRABU @${player.uniqueId}: WAHYU METEOR!`,
    'gift'
  );
  crownKing(player, {
    shields: mythic ? 7 : 5,
    invuln: mythic ? 30 : 20,
    bonusPoints: mythic ? 900 : 500,
    label: mythic ? '🌟 GERHANA CAKRAWARTIN!' : '☄️ WAHYU METEOR & GOBOG EMAS!',
    isMythic: mythic,
  });
  kingShields = mythic ? 7 : 5;
  kingInvulnTimer = mythic ? 30 : 20;
}

function handleGameEvent(evt) {
  if (!evt || !evt.type) return;
  const player = ensurePlayer(evt.user);

  if (evt.type === 'chat') {
    player.score += 5;
    player.boostTimer = Math.max(player.boostTimer, 2.2);
    showPlayerChatBubble(player, evt.comment);
    if (player.uniqueId === kingId && evt.comment) {
      currentDecree = evt.comment.slice(0, 90);
      addFeedToast(`📜 SABDA @${player.uniqueId}: "${currentDecree}"`, 'gift');
    } else {
      addFeedToast(`@${player.uniqueId}: ${evt.comment || 'Ikut panjat!'}`, 'chat');
    }
  } else if (evt.type === 'like') {
    playSfx('like');
    player.boostTimer = Math.max(player.boostTimer, 3.0);
    player.score += Math.min(20, evt.likeCount || 1);
    spawnBurst(0, 2.2, 0, 0xff4d88, 6, 3.0);
  } else if (evt.type === 'follow') {
    playSfx('follow');
    player.boostTimer = Math.max(player.boostTimer, 5.0);
    player.score += 30;
    addFeedToast(`🔥 @${player.uniqueId} follow! Api Suci menyala!`, 'follow');
    spawnBurst(0, HILL_SUMMIT_Y, 0, 0xff9d2e, 14, 4.0);
  } else if (evt.type === 'gift' && evt.gift) {
    applyGiftAction(player, evt.gift);
  }
  updateHud();
}

function resetRound() {
  for (const p of players.values()) {
    if (p.mesh && scene) scene.remove(p.mesh);
  }
  players.clear();
  kingId = null;
  kingStamina = 100;
  kingShields = 0;
  kingInvulnTimer = 0;
  kingReignSeconds = 0;
  kingCoupStreak = 0;
  kingMythicActive = false;
  currentDecree = '';
  activeDuel = null;
  lastDethronedId = null;
  hitMilestones.clear();
  addFeedToast('🔄 Genderang perang ditabuh! Komen untuk serbu Candi!', 'follow');
  showAlert('RONDE BARU!', 'TAHTA LOWONG', 'Komen sekarang untuk merebut Wahyu Keraton!', 2, 2600);
  updateHud();
}

// ---------------------------------------------------------------------------
// Three.js + Blender 5.3 GLB + Custom Nusantara VFX Initialization
// ---------------------------------------------------------------------------
async function initThreeScene() {
  try {
    THREE = await import('three');
  } catch {
    usingFallback2D = true;
    document.getElementById('arena-canvas').style.display = 'none';
    fallbackCanvas.style.display = 'block';
    resizeCanvas();
    return;
  }

  const canvas = document.getElementById('arena-canvas');
  scene = new THREE.Scene();
  scene.fog = new THREE.FogExp2(0x130b24, 0.025);

  camera = new THREE.PerspectiveCamera(45, 9 / 16, 0.1, 120);
  camera.position.set(0, 8.8, 15.2);
  camera.lookAt(0, 2.5, 0);

  renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: true,
    alpha: false,
    powerPreference: 'high-performance',
  });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
  renderer.shadowMap.enabled = false;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.24;

  skyMat = new THREE.Color(0x120a26);
  scene.background = skyMat;

  try {
    const { RoomEnvironment } = await import('three/addons/environments/RoomEnvironment.js');
    const pmrem = new THREE.PMREMGenerator(renderer);
    scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();
  } catch {
    // Graceful lighting continues
  }

  const hemi = new THREE.HemisphereLight(0xffe6b3, 0x241247, 1.0);
  scene.add(hemi);
  const keyLight = new THREE.DirectionalLight(0xffdf99, 1.85);
  keyLight.position.set(6, 14, 10);
  scene.add(keyLight);
  const rimLight = new THREE.PointLight(0x9b5de5, 2.2, 26);
  rimLight.position.set(-7, 7, -6);
  scene.add(rimLight);

  contactShadowGeo = new THREE.CircleGeometry(0.46, 16);
  contactShadowMat = new THREE.MeshBasicMaterial({
    color: 0x000000,
    transparent: true,
    opacity: 0.34,
    depthWrite: false,
  });

  const texLoader = new THREE.TextureLoader();
  const loadTex = (url, repeat = 1) =>
    new Promise((resolve) => {
      texLoader.load(
        url,
        (tex) => {
          tex.colorSpace = THREE.SRGBColorSpace;
          if (repeat > 1) {
            tex.wrapS = THREE.RepeatWrapping;
            tex.wrapT = THREE.RepeatWrapping;
            tex.repeat.set(repeat, repeat);
          }
          resolve(tex);
        },
        undefined,
        () => resolve(null)
      );
    });

  const [skyTex, goldTex, marbleTex, mandalaTex, flareTex] = await Promise.all([
    loadTex('./assets/textures/nusantara_sky.png', 1),
    loadTex('./assets/textures/batik_parang_gold.png', 2),
    loadTex('./assets/textures/candi_andesite.png', 3),
    loadTex('./assets/textures/aura_mandala_surya.png', 1),
    loadTex('./assets/textures/wahyu_flare_vfx.png', 1),
  ]);
  wahyuFlareTex = flareTex;

  if (skyTex) {
    const backdrop = new THREE.Mesh(
      new THREE.PlaneGeometry(26, 42),
      new THREE.MeshBasicMaterial({ map: skyTex, depthWrite: false, fog: false })
    );
    backdrop.position.set(0, 9.5, -14);
    scene.add(backdrop);
  }

  spotConeMat = new THREE.MeshBasicMaterial({
    color: 0xffd24d,
    transparent: true,
    opacity: 0.085,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const spotCone = new THREE.Mesh(new THREE.ConeGeometry(2.8, 12.5, 24, 1, true), spotConeMat);
  spotCone.position.set(0, HILL_SUMMIT_Y + 5.8, -0.2);
  scene.add(spotCone);

  let arenaLoaded = false;
  try {
    const { GLTFLoader } = await import('three/addons/loaders/GLTFLoader.js');
    const loader = new GLTFLoader();
    const loadGlb = (url) =>
      new Promise((resolve) => loader.load(url, resolve, undefined, () => resolve(null)));

    const [arenaGltf, charGltf, propsGltf] = await Promise.all([
      loadGlb('./assets/models/royal_arena.glb'),
      loadGlb('./assets/models/royal_character.glb'),
      loadGlb('./assets/models/gift_props.glb'),
    ]);

    if (arenaGltf?.scene) {
      arenaGltf.scene.traverse((obj) => {
        if (!obj.isMesh || !obj.material) return;
        const m = obj.material;
        if ((m.name === 'Mat_BatikGold' || m.name === 'Mat_RoyalGold') && goldTex) {
          m.map = goldTex;
          m.needsUpdate = true;
        } else if (m.name === 'Mat_CandiAndesite' && marbleTex) {
          m.map = marbleTex;
          m.needsUpdate = true;
        }
      });
      scene.add(arenaGltf.scene);
      if (arenaGltf.animations?.length) {
        arenaMixer = new THREE.AnimationMixer(arenaGltf.scene);
        arenaGltf.animations.forEach((clip) => {
          arenaMixer.clipAction(clip).play();
        });
      }
      arenaLoaded = true;
    }

    if (charGltf?.scene) {
      characterTemplate = charGltf.scene;
    }

    if (propsGltf?.scene) {
      propBombTemplate = propsGltf.scene.getObjectByName('PropBomb') || null;
      propMeteorTemplate = propsGltf.scene.getObjectByName('PropMeteor') || null;
      propCoinTemplate = propsGltf.scene.getObjectByName('PropCoin') || null;
      propShieldTemplate = propsGltf.scene.getObjectByName('PropShield') || null;
    }
  } catch {
    // Graceful procedural fallback below
  }

  if (!arenaLoaded) {
    const floor = new THREE.Mesh(
      new THREE.CylinderGeometry(10.6, 10.6, 0.4, 36),
      new THREE.MeshStandardMaterial({ color: 0x150f29, map: marbleTex || null, roughness: 0.45, metalness: 0.25 })
    );
    floor.position.y = -0.2;
    scene.add(floor);
    [
      { rTop: 4.3, rBot: 5.7, h: 1.4, y: 0.7, c: 0x261a42 },
      { rTop: 2.8, rBot: 4.1, h: 1.45, y: 2.12, c: 0x322257 },
      { rTop: 1.55, rBot: 2.55, h: 1.35, y: 3.55, c: 0x452b73 },
    ].forEach((t) => {
      const m = new THREE.Mesh(
        new THREE.CylinderGeometry(t.rTop, t.rBot, t.h, 12),
        new THREE.MeshStandardMaterial({ color: t.c, map: marbleTex || null, roughness: 0.4, metalness: 0.3 })
      );
      m.position.y = t.y;
      scene.add(m);
    });
    throneCrownMesh = new THREE.Mesh(
      new THREE.TorusGeometry(0.48, 0.1, 8, 6),
      new THREE.MeshStandardMaterial({ color: 0xffe066, map: goldTex || null, metalness: 0.92, roughness: 0.18 })
    );
    throneCrownMesh.position.set(0, HILL_SUMMIT_Y + 2.6, 0);
    throneCrownMesh.rotation.x = Math.PI / 2;
    scene.add(throneCrownMesh);
  }

  // Summit Sacred Mandala Surya (AdditiveBlending for razor-sharp glowing floor geometry)
  if (mandalaTex) {
    mandalaMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(3.55, 3.55),
      new THREE.MeshBasicMaterial({
        map: mandalaTex,
        color: 0xffd24d,
        transparent: true,
        opacity: 0.85,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    mandalaMesh.rotation.x = -Math.PI / 2;
    mandalaMesh.position.y = HILL_SUMMIT_Y + 0.06;
    scene.add(mandalaMesh);
  }

  throneAuraMesh = new THREE.Mesh(
    new THREE.RingGeometry(1.18, 1.52, 36),
    new THREE.MeshBasicMaterial({
      color: 0xffd24d,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.45,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  throneAuraMesh.rotation.x = -Math.PI / 2;
  throneAuraMesh.position.y = HILL_SUMMIT_Y + 0.05;
  scene.add(throneAuraMesh);

  const starGeo = new THREE.BufferGeometry();
  const starCoords = new Float32Array(180 * 3);
  for (let i = 0; i < 180; i += 1) {
    starCoords[i * 3] = (Math.random() - 0.5) * 32;
    starCoords[i * 3 + 1] = 1 + Math.random() * 20;
    starCoords[i * 3 + 2] = -4 - Math.random() * 14;
  }
  starGeo.setAttribute('position', new THREE.BufferAttribute(starCoords, 3));
  scene.add(new THREE.Points(starGeo, new THREE.PointsMaterial({ color: 0xffe8a3, size: 0.14 })));

  initObjectPools();
  resizeCanvas();
}

function resizeCanvas() {
  const stage = document.querySelector('.stage');
  const w = stage.clientWidth || 540;
  const h = stage.clientHeight || 960;
  if (renderer && camera) {
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    renderer.setSize(w, h, false);
  }
  if (usingFallback2D) {
    fallbackCanvas.width = w;
    fallbackCanvas.height = h;
  }
}

window.addEventListener('resize', resizeCanvas);

// ---------------------------------------------------------------------------
// Game Loop (Ultra-lightweight 60 FPS)
// ---------------------------------------------------------------------------
let lastTime = performance.now();
let hudTickAccum = 0;

function stepSimulation(dt, elapsed) {
  if (skyFlashTimer > 0) skyFlashTimer = Math.max(0, skyFlashTimer - dt);
  if (shakeIntensity > 0) shakeIntensity = Math.max(0, shakeIntensity - dt * 1.4);
  if (cinemaTimer > 0) cinemaTimer = Math.max(0, cinemaTimer - dt);

  // Step active Perang Sultan duel timer
  if (activeDuel) {
    activeDuel.timer -= dt;
    if (activeDuel.timer <= 0) {
      const winnerId = activeDuel.leftPower >= activeDuel.rightPower ? activeDuel.leftId : activeDuel.rightId;
      const winner = players.get(winnerId);
      activeDuel = null;
      if (winner) {
        winner.score += 300;
        spawnWahyuShockwave(0xffd24d, 8.0, 1.0);
        playSfx('crown');
        showAlert('🏆 PEMENANG PERANG SULTAN!', `@${winner.uniqueId}`, 'Bonus Kemenangan Duel +300 Poin!', 4, 3400);
        if (winner.uniqueId !== kingId && kingInvulnTimer <= 0) {
          crownKing(winner, { shields: 2, bonusPoints: 150, label: '🏆 JUARA PERANG SULTAN!' });
        }
      }
    }
  }

  const king = kingId ? players.get(kingId) : null;
  if (king) {
    kingReignSeconds += dt;
    king.score += dt * (egoState.bountyRushActive ? 16 : 10);
    if (kingInvulnTimer > 0) kingInvulnTimer = Math.max(0, kingInvulnTimer - dt);

    // Passive slight stamina drain during Sudden Death to keep thrones volatile
    if (egoState.suddenDeath && kingInvulnTimer <= 0) {
      kingStamina = Math.max(8, kingStamina - dt * 2.2);
    }

    auraMoteAccum += dt;
    if (auraMoteAccum >= (kingMythicActive ? 0.18 : 0.34)) {
      auraMoteAccum = 0;
      spawnBurst(
        (Math.random() - 0.5) * 0.95,
        HILL_SUMMIT_Y + 0.5,
        -0.1 + (Math.random() - 0.5) * 0.65,
        kingMythicActive ? 0xff4d6d : 0xffe066,
        1,
        1.35
      );
    }

    for (const ms of PROVOCATION_MILESTONES) {
      if (kingReignSeconds >= ms && !hitMilestones.has(ms)) {
        hitMilestones.add(ms);
        reportServerEgo('record_reign', {
          user: { uniqueId: king.uniqueId, nickname: king.nickname, avatarUrl: king.avatarUrl },
          reignSeconds: ms,
        });
        const bounty = getCurrentBounty();
        showAlert(
          `🔥 ${ms} DETIK BERTAHTA!`,
          `@${king.uniqueId}`,
          `Sayembara +${bounty} Poin! Siapa berani kudeta?`,
          ms >= 60 ? 4 : 2,
          3600
        );
      }
    }
  }

  const attackDamageMult = egoState.suddenDeath ? 1.8 : 1.0;

  for (const p of players.values()) {
    if (p.boostTimer > 0) p.boostTimer = Math.max(0, p.boostTimer - dt);
    if (p.titanTimer > 0) p.titanTimer = Math.max(0, p.titanTimer - dt);
    if (p.attackCooldown > 0) p.attackCooldown = Math.max(0, p.attackCooldown - dt);
    if (p.chatTimer > 0) {
      p.chatTimer -= dt;
      if (p.chatTimer <= 0 && p.mesh?.userData.chatSprite) {
        p.mesh.userData.chatSprite.material.map?.dispose();
        p.mesh.userData.chatSprite.material.dispose();
        p.mesh.remove(p.mesh.userData.chatSprite);
        p.mesh.userData.chatSprite = null;
      }
    }

    const isKing = p.uniqueId === kingId;
    if (p.knockbackTimer > 0) {
      p.knockbackTimer -= dt;
      p.radius = Math.min(HILL_BASE_RADIUS + 0.8, p.radius + dt * 2.2);
    } else if (isKing) {
      p.radius += (0.08 - p.radius) * Math.min(1, dt * 6);
    } else {
      const climbSpeed = (p.boostTimer > 0 ? 1.55 : 0.72) * (egoState.suddenDeath ? 1.25 : 1.0);
      p.radius = Math.max(1.2, p.radius - climbSpeed * dt);
      p.angle += (p.boostTimer > 0 ? 0.95 : 0.45) * dt;

      if (p.radius <= 1.32) {
        if (!kingId) {
          crownKing(p, { shields: p.personalShields, bonusPoints: 100, label: 'RAJA PERTAMA!' });
          p.personalShields = 0;
        } else if (p.attackCooldown <= 0) {
          p.attackCooldown = egoState.suddenDeath ? 0.8 : 1.15;
          if (kingInvulnTimer <= 0) {
            if (kingShields > 0 && p.titanTimer > 0) {
              kingShields -= 1;
              spawnBurst(0, HILL_SUMMIT_Y + 0.9, 0, 0xffe066, 12, 3.6);
            } else if (kingShields <= 0) {
              kingStamina -= (p.titanTimer > 0 ? 35 : 14) * attackDamageMult;
              spawnBurst(0, HILL_SUMMIT_Y + 0.8, 0, 0xff4d6d, 10, 3.2);
              if (kingStamina <= 0) {
                crownKing(p, { shields: p.personalShields, bonusPoints: 100, label: 'KUDETA BERHASIL!' });
                p.personalShields = 0;
              }
            }
          }
        }
      }
    }

    const groundY = hillHeightAtRadius(p.radius) + (isKing ? 0.25 : 0);
    if (p.y > groundY || p.vy > 0) {
      p.vy -= 14.5 * dt;
      p.y += p.vy * dt;
      if (p.y <= groundY) {
        p.y = groundY;
        p.vy = 0;
      }
    } else {
      p.y = groundY;
    }

    if (p.mesh && !usingFallback2D) {
      const targetScale = p.titanTimer > 0 ? 1.82 : isKing ? (kingMythicActive ? 1.48 : 1.35) : 0.92;
      p.mesh.scale.lerp(new THREE.Vector3(targetScale, targetScale, targetScale), Math.min(1, dt * 6));

      if (isKing) {
        p.mesh.position.set(0, p.y, 0.12);
        p.mesh.lookAt(0, p.y, 12);
      } else {
        p.mesh.position.set(
          Math.cos(p.angle) * p.radius,
          p.y + Math.abs(Math.sin(elapsed * (p.boostTimer > 0 ? 11 : 6) + p.color)) * 0.14,
          Math.sin(p.angle) * p.radius
        );
        p.mesh.lookAt(0, p.y + 0.5, 0);
      }

      const ud = p.mesh.userData;
      // Keep 3D nameplates & chat bubbles visually consistent regardless of Titan/King/foreground scaling
      const invScale = 1 / Math.max(0.85, p.mesh.scale.x);
      const distClamp = p.mesh.position.z > 2.5
        ? Math.max(0.58, 1 - (p.mesh.position.z - 2.5) * 0.11)
        : 1;
      const spriteMul = invScale * distClamp;
      if (ud.nameSprite) {
        ud.nameSprite.scale.set(1.22 * spriteMul, 0.27 * spriteMul, 1);
      }
      if (ud.chatSprite) {
        ud.chatSprite.scale.set(1.45 * spriteMul, 0.34 * spriteMul, 1);
      }
      const runFreq = p.boostTimer > 0 ? 14 : 8;
      if (isKing) {
        if (ud.armR) ud.armR.rotation.x = -0.75 + Math.sin(elapsed * 3.2) * 0.28;
        if (ud.armL) ud.armL.rotation.x = -0.18 + Math.sin(elapsed * 2.1) * 0.08;
        if (ud.legL) ud.legL.rotation.x = 0.2;
        if (ud.legR) ud.legR.rotation.x = 0.2;
        if (ud.royalCape) ud.royalCape.rotation.x = 0.1 + Math.sin(elapsed * 4.2) * 0.14;
      } else {
        const swing = Math.sin(elapsed * runFreq + p.color) * 0.55;
        if (ud.legL) ud.legL.rotation.x = swing;
        if (ud.legR) ud.legR.rotation.x = -swing;
        if (ud.armL) ud.armL.rotation.x = -swing * 0.8;
        if (ud.armR) ud.armR.rotation.x = swing * 0.8;
      }

      ud.shieldSphere.visible =
        (isKing && (kingShields > 0 || kingInvulnTimer > 0)) || p.personalShields > 0;
      if (ud.shieldSphere.visible) {
        ud.shieldSphere.rotation.y = elapsed * 1.4;
      }
      if (ud.bodyMat) {
        if (p.titanTimer > 0 || (isKing && kingMythicActive)) {
          ud.bodyMat.emissive.setHex(kingMythicActive && isKing ? 0xd97706 : 0xc27c00);
          ud.bodyMat.emissiveIntensity = 0.72;
        } else {
          ud.bodyMat.emissive.setHex(0x000000);
          ud.bodyMat.emissiveIntensity = 0;
        }
      }
    }
  }

  hudTickAccum += dt;
  if (hudTickAccum >= 0.25) {
    hudTickAccum = 0;
    if (egoState.bountyRushActive && egoState.bountyRushRemainingSec > 0) {
      egoState.bountyRushRemainingSec = Math.max(0, egoState.bountyRushRemainingSec - 0.25);
      if (egoState.bountyRushRemainingSec <= 0) egoState.bountyRushActive = false;
    }
    updateHud();
  }
}

function updateVfx(dt, elapsed) {
  if (!THREE || usingFallback2D) return;
  if (arenaMixer) arenaMixer.update(dt);

  const king = kingId ? players.get(kingId) : null;
  const prestige = getPrestigeInfo(kingReignSeconds, king?.totalCoins || 0, Boolean(king));

  if (throneCrownMesh) {
    throneCrownMesh.rotation.z = elapsed * 1.4;
    throneCrownMesh.position.y = HILL_SUMMIT_Y + 2.6 + Math.sin(elapsed * 2.5) * 0.15;
  }
  if (mandalaMesh) {
    const spinSpeed = activeDuel ? 1.15 : kingMythicActive ? 0.8 : 0.35;
    mandalaMesh.rotation.z = elapsed * spinSpeed;
    const ms = (kingMythicActive ? 1.18 : 1.0) + Math.sin(elapsed * 2.6) * 0.06;
    mandalaMesh.scale.set(ms, ms, 1);
    mandalaMesh.material.color.setHex(
      egoState.suddenDeath ? 0xff4d6d : kingInvulnTimer > 0 ? 0x34d399 : prestige.current.color
    );
    mandalaMesh.material.opacity = kingId ? 0.92 : 0.48;
  }
  if (throneAuraMesh) {
    const s = 1 + Math.sin(elapsed * 3) * 0.08;
    throneAuraMesh.scale.set(s, s, 1);
    throneAuraMesh.material.color.setHex(
      activeDuel ? 0xff4d6d : kingInvulnTimer > 0 ? 0x34d399 : prestige.current.color
    );
  }
  if (spotConeMat) {
    spotConeMat.color.setHex(activeDuel ? 0xff6b6b : prestige.current.color);
    spotConeMat.opacity = kingId ? (kingMythicActive ? 0.16 : 0.115) + Math.sin(elapsed * 2.5) * 0.025 : 0.065;
  }

  if (skyMat) {
    skyMat.setHex(skyFlashTimer > 0 ? skyFlashColor : egoState.suddenDeath ? 0x1e091a : 0x120a26);
  }

  const liveOffsetY = (isLiveMode || isSafeZonePreview) ? 0.55 : 0;
  const targetZ = cinemaTimer > 0 ? 12.6 : 16.4;
  const targetY = cinemaTimer > 0 ? 7.6 : 8.5;
  const targetLookY = (cinemaTimer > 0 ? 5.65 : 5.35) + liveOffsetY;
  const camX = Math.sin(elapsed * 0.25) * (cinemaTimer > 0 ? 0.7 : 1.15) + (Math.random() - 0.5) * shakeIntensity;
  camera.position.x += (camX - camera.position.x) * Math.min(1, dt * 4);
  camera.position.y += (targetY + (Math.random() - 0.5) * shakeIntensity - camera.position.y) * Math.min(1, dt * 3.5);
  camera.position.z += (targetZ - camera.position.z) * Math.min(1, dt * 3.5);
  camera.lookAt(0, targetLookY, 0);

  for (let i = projectiles.length - 1; i >= 0; i -= 1) {
    const pr = projectiles[i];
    pr.t += dt / pr.duration;
    if (pr.t >= 1) {
      scene.remove(pr.mesh);
      projectiles.splice(i, 1);
      continue;
    }
    pr.mesh.position.lerpVectors(pr.start, pr.end, pr.t);
    pr.mesh.position.y += Math.sin(pr.t * Math.PI) * 3.2;
    pr.mesh.rotation.x += dt * 7;
  }

  for (let i = shockwaves.length - 1; i >= 0; i -= 1) {
    const sw = shockwaves[i];
    sw.life -= dt;
    if (sw.life <= 0) {
      scene.remove(sw.mesh);
      sw.mesh.geometry.dispose();
      sw.mesh.material.dispose();
      shockwaves.splice(i, 1);
      continue;
    }
    const prog = 1 - sw.life / sw.maxLife;
    const sc = 0.6 + prog * sw.maxScale;
    sw.mesh.scale.set(sc, sc, 1);
    sw.mesh.rotation.z += dt * 1.8;
    sw.mesh.material.opacity = Math.max(0, (1 - prog) * 0.92);
  }

  for (let i = 0; i < particlePool.length; i += 1) {
    const pt = particlePool[i];
    if (!pt.active) continue;
    pt.life -= dt;
    if (pt.life <= 0) {
      pt.active = false;
      pt.mesh.visible = false;
      continue;
    }
    pt.vy -= 9.5 * dt;
    pt.mesh.position.x += pt.vx * dt;
    pt.mesh.position.y += pt.vy * dt;
    pt.mesh.position.z += pt.vz * dt;
    pt.mesh.rotation.x += 4.5 * dt;
    pt.mesh.scale.setScalar(Math.max(0.1, pt.life / pt.maxLife));
  }

  for (let i = 0; i < meteorPool.length; i += 1) {
    const m = meteorPool[i];
    if (!m.active) continue;
    if (m.delay > 0) {
      m.delay -= dt;
      continue;
    }
    m.mesh.visible = true;
    m.mesh.position.x += m.vx * dt;
    m.mesh.position.y += m.vy * dt;
    m.mesh.position.z += m.vz * dt;
    m.mesh.rotation.x += 4 * dt;
    m.mesh.rotation.y += 5 * dt;
    if (m.mesh.position.y <= 0.6) {
      spawnBurst(m.mesh.position.x, 0.7, m.mesh.position.z, m.isCoin ? 0xffd24d : 0xff6b2b, 5, 3.2);
      m.active = false;
      m.mesh.visible = false;
    }
  }

  for (let i = lightningBolts.length - 1; i >= 0; i -= 1) {
    const b = lightningBolts[i];
    b.life -= dt;
    b.mesh.material.opacity = Math.max(0, b.life / 0.38);
    if (b.life <= 0) {
      scene.remove(b.mesh);
      lightningBolts.splice(i, 1);
    }
  }
}

function renderFallback2D() {
  const w = fallbackCanvas.width;
  const h = fallbackCanvas.height;
  fallbackCtx.clearRect(0, 0, w, h);
  const grad = fallbackCtx.createRadialGradient(w / 2, h * 0.42, 20, w / 2, h * 0.5, h * 0.6);
  grad.addColorStop(0, '#3a226a');
  grad.addColorStop(1, '#0b0618');
  fallbackCtx.fillStyle = grad;
  fallbackCtx.fillRect(0, 0, w, h);

  [3, 2, 1].forEach((tier) => {
    const rw = w * (0.2 + tier * 0.14);
    const rh = h * 0.08;
    const ry = h * (0.58 - (4 - tier) * 0.065);
    fallbackCtx.fillStyle = tier === 1 ? '#5b3993' : tier === 2 ? '#3b2463' : '#241640';
    fallbackCtx.strokeStyle = '#ffd24d';
    fallbackCtx.lineWidth = 2;
    fallbackCtx.beginPath();
    fallbackCtx.ellipse(w / 2, ry, rw, rh * 0.6, 0, 0, Math.PI * 2);
    fallbackCtx.fill();
    fallbackCtx.stroke();
  });

  for (const p of players.values()) {
    const px = w / 2 + Math.cos(p.angle) * (p.radius / 6.5) * (w * 0.42);
    const py = h * 0.52 - p.y * 28 + Math.sin(p.angle) * 28;
    fallbackCtx.fillStyle = `#${p.color.toString(16).padStart(6, '0')}`;
    fallbackCtx.beginPath();
    fallbackCtx.arc(px, py, p.titanTimer > 0 ? 19 : p.uniqueId === kingId ? 15 : 11, 0, Math.PI * 2);
    fallbackCtx.fill();
    fallbackCtx.fillStyle = '#ffffff';
    fallbackCtx.font = 'bold 12px system-ui';
    fallbackCtx.textAlign = 'center';
    fallbackCtx.fillText(`@${p.uniqueId}`, px, py - 18);
  }
}

function animate(now) {
  requestAnimationFrame(animate);
  const dt = Math.min(0.05, (now - lastTime) / 1000);
  lastTime = now;
  const elapsed = now / 1000;

  stepSimulation(dt, elapsed);
  if (usingFallback2D) {
    renderFallback2D();
  } else if (renderer && scene && camera) {
    updateVfx(dt, elapsed);
    renderer.render(scene, camera);
  }
}

// ---------------------------------------------------------------------------
// SSE Connection & Host Drawer Controls
// ---------------------------------------------------------------------------
function updateStatusBadges(status) {
  if (!status) return;
  if (status.ego) {
    egoState = { ...egoState, ...status.ego };
    renderHofStrip();
  }
  const tk = status.tiktok || {};
  const tkBadge = document.getElementById('status-tiktok');
  if (tk.connected) {
    tkBadge.textContent = `LIVE: @${tk.uniqueId} (${tk.viewerCount || 0})`;
    tkBadge.className = 'badge ok';
  } else if (tk.connecting) {
    tkBadge.textContent = 'LIVE: Menyambung...';
    tkBadge.className = 'badge warn';
  } else if (tk.waitingForLive) {
    tkBadge.textContent = `LIVE: Stanby @${tk.uniqueId}`;
    tkBadge.className = 'badge warn';
  } else {
    tkBadge.textContent = 'LIVE: Belum dihubungkan';
    tkBadge.className = 'badge warn';
  }

  const tkUserInput = document.getElementById('tk-username');
  if (tkUserInput && document.activeElement !== tkUserInput && !tkUserInput.value && tk.uniqueId) {
    tkUserInput.value = `@${tk.uniqueId}`;
  }
  const tkFb = document.getElementById('tk-feedback');
  if (tkFb && tk.statusText) {
    tkFb.textContent = tk.lastError ? `${tk.statusText} (${tk.lastError})` : tk.statusText;
    tkFb.className = `feedback-msg ${tk.connected ? 'ok' : (tk.lastError ? 'err' : '')}`.trim();
  }

  const tts = status.tts;
  const ttsBadge = document.getElementById('status-tts');
  const label = tts.mode === 'smart' ? 'Hemat Cerdas' : tts.mode === 'elevenlabs' ? 'Full ElevenLabs' : 'Gratis ID';
  ttsBadge.textContent = `TTS: ${label}${tts.hasApiKey ? ' ✓' : ' (Gratis)'}`;
  ttsBadge.className = `badge ${tts.hasApiKey || tts.mode === 'free' ? 'ok' : 'warn'}`;

  document.getElementById('cfg-mode').value = tts.mode;
  document.getElementById('cfg-model').value = tts.modelId;
  document.getElementById('cfg-voice-id').value = tts.voiceId;
  document.getElementById('cfg-read-chat').checked = Boolean(tts.readChatComments);
}

function connectEventStream() {
  const es = new EventSource('/api/stream');
  es.addEventListener('status', (e) => {
    try { updateStatusBadges(JSON.parse(e.data)); } catch {}
  });
  es.addEventListener('ego_state', (e) => {
    try {
      egoState = { ...egoState, ...JSON.parse(e.data) };
      updateHud();
    } catch {}
  });
  es.addEventListener('game_event', (e) => {
    try { handleGameEvent(JSON.parse(e.data)); } catch {}
  });
  es.addEventListener('tts_clip', (e) => {
    try { enqueueTts(JSON.parse(e.data)); } catch {}
  });
  es.addEventListener('audio_trigger', (e) => {
    try {
      const msg = JSON.parse(e.data);
      if (msg.type === 'bgm') {
        if (msg.mode) {
          bgmMode = msg.mode;
          const sel = document.getElementById('bgm-mode');
          if (sel) sel.value = bgmMode;
        }
        if (Number.isFinite(msg.volume)) {
          bgmVolume = Math.max(0, Math.min(1, msg.volume));
          const slider = document.getElementById('vol-bgm');
          const lbl = document.getElementById('vol-bgm-val');
          if (slider) slider.value = String(Math.round(bgmVolume * 100));
          if (lbl) lbl.textContent = String(Math.round(bgmVolume * 100));
        }
        updateBgm();
      } else if (msg.type === 'sfx') {
        const key = String(msg.id || '').replace(/^sfx_/, '');
        const aliasMap = {
          gong_agung: 'gong',
          fanfare_penobatan: 'crown',
          meriam_cetbang: 'bomb',
          perisai_mandala: 'shield',
          perisai_retak: 'shield_crack',
          petir_gatotkaca: 'lightning',
          wahyu_meteor: 'meteor',
          gerhana_cakrawartin: 'mythic',
          kudeta_dendam: 'revenge',
          duel_clash: 'duel',
          koin_gobog: 'coin',
          prajurit_spawn: 'spawn',
          api_suci_follow: 'follow',
          genderang_perang: 'war_drum',
        };
        const mapped = aliasMap[key] || key;
        if (!playSfxBuffer(mapped) && msg.url) {
          const a = new Audio(msg.url);
          a.volume = sfxVolume;
          a.play().catch(() => {});
        }
      } else if (msg.type === 'voice' && msg.url) {
        enqueueTts({
          clipUrl: msg.url,
          provider: 'elevenlabs-template',
          voiceRole: msg.voiceRole || 'ElevenLabs',
          text: msg.text || msg.title || 'Sabda Nusantara',
          priority: 'high',
        });
      }
    } catch {}
  });
  es.addEventListener('control', (e) => {
    try {
      const msg = JSON.parse(e.data);
      if (msg.action === 'reset_round') resetRound();
      if (msg.action === 'sudden_death') {
        egoState.suddenDeath = Boolean(msg.enabled);
        if (egoState.suddenDeath) {
          playSfx('duel');
          showAlert('⚡ MODE PERANG CEPAT!', 'SUDDEN DEATH 2X', 'Serangan & kerusakan tahta berlipat ganda!', 3, 3000);
        }
        updateHud();
      }
      if (msg.action === 'bounty_rush') {
        egoState.bountyRushActive = true;
        egoState.bountyRushRemainingSec = msg.durationSec || 30;
        playSfx('duel');
        showAlert('💀 SAYEMBARA 2X AKTIF!', `REBUT +${getCurrentBounty()} POIN`, 'Tumbangkan Maharaja sekarang sebelum waktu habis!', 4, 3400);
        updateHud();
      }
      if (msg.action === 'provoke_banner' && msg.text) {
        addFeedToast(`📢 ${msg.text}`, 'revenge');
      }
    } catch {}
  });
}

function buildSimPayload(kind) {
  const customUser = document.getElementById('sim-user')?.value.trim();
  const name = customUser || RANDOM_NAMES[Math.floor(Math.random() * RANDOM_NAMES.length)];
  const comment = document.getElementById('sim-comment')?.value.trim() || 'Serbu Candi, rebut Singgasana!';
  switch (kind) {
    case 'chat': return { event: 'chat', data: { uniqueId: name, nickname: name, comment } };
    case 'like': return { event: 'like', data: { uniqueId: name, nickname: name, likeCount: 10 } };
    case 'follow': return { event: 'follow', data: { uniqueId: name, nickname: name } };
    case 'rose': return { event: 'gift', data: { uniqueId: name, nickname: name, giftName: 'Mawar', diamondCount: 1, repeatCount: 1, giftType: 1, repeatEnd: true } };
    case 'heart': return { event: 'gift', data: { uniqueId: name, nickname: name, giftName: 'Jari Hati', diamondCount: 5, repeatCount: 1, giftType: 1, repeatEnd: true } };
    case 'donut': return { event: 'gift', data: { uniqueId: name, nickname: name, giftName: 'Donat', diamondCount: 30, repeatCount: 1, giftType: 1, repeatEnd: true } };
    case 'crown': return { event: 'gift', data: { uniqueId: name, nickname: name, giftName: 'Mahkota', diamondCount: 150, repeatCount: 1, giftType: 0, repeatEnd: true } };
    case 'sultan': return { event: 'gift', data: { uniqueId: name, nickname: name, giftName: 'Singa', diamondCount: 29999, repeatCount: 1, giftType: 0, repeatEnd: true } };
    case 'reset': return { event: 'reset_round', data: {} };
    default: return null;
  }
}

function bindHostControls() {
  document.getElementById('btn-tk-connect').addEventListener('click', async () => {
    const fb = document.getElementById('tk-feedback');
    const username = document.getElementById('tk-username').value.trim();
    if (!username) {
      fb.textContent = 'Masukkan @username TikTok dulu.';
      fb.className = 'feedback-msg err';
      return;
    }
    fb.textContent = `Menghubungkan ke ${username}...`;
    fb.className = 'feedback-msg';
    const res = await fetch('/api/tiktok/connect', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ uniqueId: username, autoReconnect: true }),
    });
    const data = await res.json();
    if (!res.ok || !data.ok) {
      fb.textContent = data.error || 'Gagal menghubungkan.';
      fb.className = 'feedback-msg err';
    } else {
      fb.textContent = data.tiktok.statusText;
      fb.className = `feedback-msg ${data.tiktok.connected ? 'ok' : (data.tiktok.lastError ? 'err' : '')}`.trim();
    }
  });

  document.getElementById('btn-tk-disconnect').addEventListener('click', async () => {
    await fetch('/api/tiktok/disconnect', { method: 'POST' });
    const fb = document.getElementById('tk-feedback');
    fb.textContent = 'Koneksi diputuskan.';
    fb.className = 'feedback-msg';
  });

  document.getElementById('btn-sudden-death').addEventListener('click', () => {
    ensureAudioContext();
    reportServerEgo('sudden_death', { enabled: !egoState.suddenDeath });
  });

  document.getElementById('btn-bounty-rush').addEventListener('click', () => {
    ensureAudioContext();
    reportServerEgo('bounty_rush', { durationSec: 30 });
  });

  document.getElementById('btn-provoke-tts').addEventListener('click', () => {
    ensureAudioContext();
    reportServerEgo('provoke_tts', { preset: kingId ? 'taunt_challengers' : 'taunt_empty' });
  });

  document.getElementById('btn-demo-war').addEventListener('click', () => {
    ensureAudioContext();
    reportServerEgo('demo_war');
  });

  const liveSimBtn = document.getElementById('btn-live-sim');
  if (liveSimBtn) {
    liveSimBtn.addEventListener('click', () => {
      ensureAudioContext();
      reportServerEgo(liveSimRunning ? 'live_sim_stop' : 'live_sim_start');
    });
  }

  const szBtn = document.getElementById('btn-safezone-toggle');
  if (szBtn) {
    szBtn.addEventListener('click', () => {
      document.body.classList.toggle('safezone-preview');
      const on = document.body.classList.contains('safezone-preview');
      szBtn.textContent = on ? '📐 Safe-Zone TikTok: ON' : '📐 Cek Safe-Zone TikTok';
    });
  }

  // Auto-rotate slim ticker deck between Top 3 & Prasasti Agung every 6.5s
  let tickerPaneIdx = 0;
  setInterval(() => {
    if (!leaderboardEl || !hofStripEl) return;
    tickerPaneIdx = (tickerPaneIdx + 1) % 2;
    leaderboardEl.classList.toggle('active-pane', tickerPaneIdx === 0);
    hofStripEl.classList.toggle('active-pane', tickerPaneIdx === 1);
  }, 6500);

  document.querySelectorAll('[data-sim]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      ensureAudioContext();
      const payload = buildSimPayload(btn.dataset.sim);
      if (!payload) return;
      await fetch('/api/simulate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
    });
  });

  document.getElementById('cfg-voice-preset').addEventListener('change', (e) => {
    document.getElementById('cfg-voice-id').value = e.target.value;
  });

  document.getElementById('btn-fetch-voices').addEventListener('click', async () => {
    const fb = document.getElementById('cfg-feedback');
    fb.textContent = 'Mengambil daftar voice...';
    fb.className = 'feedback-msg';
    const res = await fetch('/api/tts/voices');
    const data = await res.json();
    if (!res.ok || !data.ok) {
      fb.textContent = data.error || 'Gagal ambil voice.';
      fb.className = 'feedback-msg err';
      return;
    }
    const sel = document.getElementById('cfg-voice-preset');
    const curr = document.getElementById('cfg-voice-id').value;
    sel.innerHTML = '';
    data.voices.forEach((v) => {
      const opt = document.createElement('option');
      opt.value = v.voiceId;
      opt.textContent = `${v.name} (${v.category})`;
      if (v.voiceId === curr) opt.selected = true;
      sel.appendChild(opt);
    });
    fb.textContent = `${data.voices.length} voice dimuat!`;
    fb.className = 'feedback-msg ok';
  });

  document.getElementById('btn-save-tts').addEventListener('click', async () => {
    const fb = document.getElementById('cfg-feedback');
    const keyInput = document.getElementById('cfg-apikey');
    const patch = {
      mode: document.getElementById('cfg-mode').value,
      modelId: document.getElementById('cfg-model').value,
      voiceId: document.getElementById('cfg-voice-id').value.trim(),
      readChatComments: document.getElementById('cfg-read-chat').checked,
    };
    if (keyInput.value.trim()) {
      patch.elevenLabsApiKey = keyInput.value.trim();
    }
    const res = await fetch('/api/tts/config', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(patch),
    });
    const data = await res.json();
    if (res.ok && data.ok) {
      keyInput.value = '';
      fb.textContent = 'Pengaturan TTS disimpan!';
      fb.className = 'feedback-msg ok';
    } else {
      fb.textContent = data.error || 'Gagal menyimpan.';
      fb.className = 'feedback-msg err';
    }
  });

  document.getElementById('btn-test-tts').addEventListener('click', async () => {
    ensureAudioContext();
    const fb = document.getElementById('cfg-feedback');
    fb.textContent = 'Membuat suara tes...';
    const res = await fetch('/api/tts/test', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ priority: 'high', broadcast: true }),
    });
    const data = await res.json();
    if (res.ok && data.ok) {
      fb.textContent = `Suara aktif via ${data.provider}${data.cached ? ' (cache)' : ''}`;
      fb.className = 'feedback-msg ok';
    } else {
      fb.textContent = data.error || 'Gagal tes suara.';
      fb.className = 'feedback-msg err';
    }
  });

  document.getElementById('bgm-mode')?.addEventListener('change', (e) => {
    ensureAudioContext();
    bgmMode = e.target.value;
    updateBgm();
  });

  document.getElementById('vol-bgm')?.addEventListener('input', (e) => {
    bgmVolume = Number(e.target.value) / 100;
    document.getElementById('vol-bgm-val').textContent = e.target.value;
    updateBgm();
  });

  document.getElementById('vol-tts').addEventListener('input', (e) => {
    ttsVolume = Number(e.target.value) / 100;
    document.getElementById('vol-tts-val').textContent = e.target.value;
  });

  document.getElementById('vol-sfx').addEventListener('input', (e) => {
    sfxVolume = Number(e.target.value) / 100;
    document.getElementById('vol-sfx-val').textContent = e.target.value;
  });
}

(async function bootstrap() {
  bindHostControls();
  await initThreeScene();
  connectEventStream();
  updateHud();
  preloadElevenLabsSfx();
  setInterval(updateBgm, 1500);
  if (isLiveMode) updateBgm();
  requestAnimationFrame(animate);
})();
