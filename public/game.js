// Feature-detect native Popover API per Modern Web Guidance
if (!Object.hasOwn(HTMLElement.prototype, 'popover')) {
  import('https://unpkg.com/@oddbird/popover-polyfill@latest/dist/popover.min.js').catch(() => {});
}

const params = new URLSearchParams(window.location.search);
const isLiveMode = params.get('live') === '1';
if (isLiveMode) {
  document.body.classList.add('live-mode');
}

const MAX_PLAYERS = 28;
const HILL_SUMMIT_Y = 4.25;
const HILL_BASE_RADIUS = 5.65;
const PARTICLE_POOL_SIZE = 96;
const METEOR_POOL_SIZE = 32;
const PROVOCATION_MILESTONES = [30, 60, 120];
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
const royalTitlePillEl = document.getElementById('royal-title-pill');
const rulerNameEl = document.getElementById('ruler-name');
const reignTimerEl = document.getElementById('reign-timer');
const shieldPillEl = document.getElementById('shield-pill');
const staminaFillEl = document.getElementById('stamina-fill');
const leaderboardEl = document.getElementById('leaderboard-strip');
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

// Game state
const players = new Map();
let kingId = null;
let kingStamina = 100;
let kingShields = 0;
let kingInvulnTimer = 0;
let kingReignSeconds = 0;
let hitMilestones = new Set();
let alertTimeout = null;
let skyFlashTimer = 0;
let shakeIntensity = 0;
let cinemaTimer = 0;
let auraMoteAccum = 0;

// Three.js engine & Blender GLB assets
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
const projectiles = [];
const particlePool = [];
const meteorPool = [];
const lightningBolts = [];
const fallbackCanvas = document.getElementById('fallback-canvas');
const fallbackCtx = fallbackCanvas.getContext('2d');

// ---------------------------------------------------------------------------
// Procedural Web Audio SFX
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

// ---------------------------------------------------------------------------
// Procedural Gamelan Pelog & Gong Agung Audio (Zero External Files)
// ---------------------------------------------------------------------------
function playGamelanNote(freq, duration = 0.45, gainPeak = 0.14, delay = 0) {
  const ctx = ensureAudioContext();
  if (!ctx || sfxVolume <= 0.01) return;
  const now = ctx.currentTime + delay;
  // Fundamental + slightly detuned bronze overtone (ombak)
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
  // Deep beating Indonesian gong fundamental (65.4 Hz & 68.9 Hz ombak shimmer + octave)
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

function playSfx(kind) {
  // Pentatonik Pelog notes: 293.66, 311.13, 392.00, 440.00, 466.16, 587.33, 783.99 Hz
  switch (kind) {
    case 'spawn':
      playGamelanNote(392.0, 0.32, 0.11, 0); // Kenong
      break;
    case 'like':
      playGamelanNote(587.33, 0.22, 0.08, 0); // Bonang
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
    default:
      break;
  }
}

window.addEventListener('pointerdown', () => {
  ensureAudioContext();
  audioUnlockBtn.classList.add('hidden');
});

audioUnlockBtn.addEventListener('click', () => {
  ensureAudioContext();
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
      : clip.provider === 'browser-fallback'
        ? 'Suara Lokal'
        : 'TTS ID';
  ttsTextEl.textContent = clip.text || '';
  ttsPillEl.classList.toggle('elevenlabs', clip.provider === 'elevenlabs');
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
      setTimeout(() => {
        if (!ttsPlaying && ttsQueue.length === 0) hideTtsPill();
      }, 350);
    } else {
      drainTtsQueue();
    }
  }
}

// ---------------------------------------------------------------------------
// HUD Helpers & Prestige Titles
// ---------------------------------------------------------------------------
function formatTimer(sec) {
  const s = Math.max(0, Math.floor(sec));
  const mm = String(Math.floor(s / 60)).padStart(2, '0');
  const ss = String(s % 60).padStart(2, '0');
  return `${mm}:${ss}`;
}

function getRoyalTitle(seconds, hasKing) {
  if (!hasKing) return 'TAHTA LOWONG';
  if (seconds >= 120) return '⚡ PRABU CAKRAWARTIN';
  if (seconds >= 60) return '🔥 SRI MAHARAJA';
  if (seconds >= 25) return '👑 ADIPATI PENGUASA';
  return '🗡️ SENOPATI MUDA';
}

function showAlert(kicker, title, sub, tier = 2, duration = 2900) {
  alertKickerEl.textContent = kicker;
  alertTitleEl.textContent = title;
  alertSubEl.textContent = sub;
  alertBannerEl.classList.toggle('tier-4', tier >= 4);
  alertBannerEl.classList.add('visible');
  clearTimeout(alertTimeout);
  alertTimeout = setTimeout(() => {
    alertBannerEl.classList.remove('visible');
  }, duration);
}

function addFeedToast(text, kind = 'chat') {
  const div = document.createElement('div');
  div.className = `feed-toast ${kind}`;
  div.textContent = text;
  feedToastStackEl.appendChild(div);
  while (feedToastStackEl.children.length > 4) {
    feedToastStackEl.removeChild(feedToastStackEl.firstChild);
  }
  setTimeout(() => {
    if (div.parentNode) div.remove();
  }, 6500);
}

function updateHud() {
  const king = kingId ? players.get(kingId) : null;
  if (king) {
    rulerNameEl.textContent = `@${king.uniqueId}`;
    rulerNameEl.classList.remove('empty');
    throneHeaderEl.classList.add('crowned');
  } else {
    rulerNameEl.textContent = 'TAHTA LOWONG — KOMEN REBUT WAHYU!';
    rulerNameEl.classList.add('empty');
    throneHeaderEl.classList.remove('crowned');
  }

  royalTitlePillEl.textContent = getRoyalTitle(kingReignSeconds, Boolean(king));
  reignTimerEl.textContent = `⏱️ ${formatTimer(kingReignSeconds)}`;
  shieldPillEl.textContent = kingInvulnTimer > 0
    ? `✨ ${Math.ceil(kingInvulnTimer)}s`
    : `🛡️ ${kingShields}`;
  shieldPillEl.classList.toggle('invuln', kingInvulnTimer > 0);
  staminaFillEl.style.width = `${Math.max(0, Math.min(100, king ? kingStamina : 100))}%`;
  challengerCountEl.textContent = `${players.size} prajurit`;

  const top3 = [...players.values()]
    .sort((a, b) => b.score - a.score)
    .slice(0, 3);
  const chips = leaderboardEl.querySelectorAll('.lb-chip');
  chips.forEach((chip, idx) => {
    const p = top3[idx];
    chip.querySelector('.lb-name').textContent = p ? `@${p.uniqueId}` : '—';
    chip.querySelector('.lb-score').textContent = p ? Math.floor(p.score) : '0';
  });
}

// ---------------------------------------------------------------------------
// Sprite Label & Avatar Creation (Blender GLB + Fallback)
// ---------------------------------------------------------------------------
function makeNameSprite(label, isKing = false) {
  const canvas = document.createElement('canvas');
  canvas.width = 320;
  canvas.height = 72;
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, canvas.width, canvas.height);

  ctx.fillStyle = isKing ? 'rgba(130, 74, 0, 0.94)' : 'rgba(12, 8, 26, 0.84)';
  ctx.strokeStyle = isKing ? '#ffe066' : 'rgba(255,255,255,0.45)';
  ctx.lineWidth = isKing ? 6 : 3;
  ctx.beginPath();
  ctx.roundRect(10, 10, 300, 52, 26);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = isKing ? '#fff5be' : '#ffffff';
  ctx.font = 'bold 28px "Segoe UI", system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const display = label.length > 16 ? `${label.slice(0, 15)}…` : label;
  ctx.fillText(display, 160, 37);

  const texture = new THREE.CanvasTexture(canvas);
  texture.needsUpdate = true;
  const mat = new THREE.SpriteMaterial({ map: texture, transparent: true, depthTest: false });
  const sprite = new THREE.Sprite(mat);
  sprite.scale.set(2.35, 0.53, 1);
  sprite.position.set(0, 2.32, 0);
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
  sprite.scale.set(2.6, 0.62, 1);
  sprite.position.set(0, 2.95, 0);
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
    // Clone tunic material per player so each viewer gets their unique color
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

  // Lightweight fake contact shadow disc (zero GPU shadow-map cost)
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

  const nameSprite = makeNameSprite(`@${player.uniqueId}`, false);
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

function updatePlayerRegalia(player, isKing) {
  if (!player.mesh || usingFallback2D) return;
  const ud = player.mesh.userData;
  if (ud.nameSprite) {
    ud.nameSprite.material.map?.dispose();
    ud.nameSprite.material.dispose();
    player.mesh.remove(ud.nameSprite);
  }
  const fresh = makeNameSprite(`@${player.uniqueId}`, isKing);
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
  player.chatTimer = 4.2;
}

// ---------------------------------------------------------------------------
// Pre-Allocated Object Pools (Zero Runtime GC Spikes)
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
// Player & King of the Hill Mechanics
// ---------------------------------------------------------------------------
function ensurePlayer(user) {
  const uniqueId = String(user?.uniqueId || 'penonton').replace(/^@+/, '');
  let player = players.get(uniqueId);
  if (player) {
    player.lastActiveAt = Date.now();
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
    chatTimer: 0,
    lastActiveAt: Date.now(),
    mesh: null,
  };
  player.mesh = createPlayerMesh(player);
  players.set(uniqueId, player);
  playSfx('spawn');
  return player;
}

function crownKing(player, { shields = 0, invuln = 0, bonusPoints = 100, label = 'WAHYU KERATON!' } = {}) {
  const prevKing = kingId ? players.get(kingId) : null;
  const isNewKing = !prevKing || prevKing.uniqueId !== player.uniqueId;

  if (prevKing && isNewKing) {
    prevKing.knockbackTimer = 1.25;
    prevKing.radius = Math.max(prevKing.radius, 3.9);
    prevKing.vy = 4.8;
    updatePlayerRegalia(prevKing, false);
  }

  kingId = player.uniqueId;
  kingStamina = 100;
  kingShields = Math.max(isNewKing ? 0 : kingShields, shields);
  kingInvulnTimer = Math.max(invuln, isNewKing ? 0 : kingInvulnTimer);
  if (isNewKing) {
    kingReignSeconds = 0;
    hitMilestones.clear();
    cinemaTimer = 1.9;
    spawnBurst(0, HILL_SUMMIT_Y + 1.4, 0, 0xffd24d, 28, 5.8);
  }

  player.radius = 0.05;
  player.y = HILL_SUMMIT_Y + 0.2;
  player.score += bonusPoints;
  updatePlayerRegalia(player, true);
  playSfx('crown');
  showAlert(label, `@${player.uniqueId}`, 'Menduduki Singgasana Garuda Kencana!', invuln > 0 ? 4 : 2);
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
  const { actionId, giftDisplayName, totalCoins } = gift;
  player.score += Math.max(15, totalCoins * 5);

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
        kingStamina -= 60;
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
      kingShields = Math.min(8, kingShields + 3);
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
    shakeIntensity = Math.max(shakeIntensity, 0.55);
    skyFlashTimer = 0.65;
    player.titanTimer = 15;
    player.personalShields = Math.max(player.personalShields, 2);
    spawnLightningVfx(0, 0);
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

  // meteor_sultan (Tier 4 Ultimate!)
  playSfx('meteor');
  shakeIntensity = Math.max(shakeIntensity, 0.85);
  skyFlashTimer = 1.8;
  player.titanTimer = 20;
  spawnMeteorShower(28);
  spawnBurst(0, HILL_SUMMIT_Y + 1.4, 0, 0xffd24d, 44, 8.2);
  knockbackRivals(player.uniqueId, 5.6);
  addFeedToast(`☄️ GUSTI PRABU @${player.uniqueId}: WAHYU METEOR!`, 'gift');
  crownKing(player, { shields: 5, invuln: 20, bonusPoints: 500, label: '☄️ WAHYU METEOR & GOBOG EMAS!' });
  kingShields = 5;
  kingInvulnTimer = 20;
}

function handleGameEvent(evt) {
  if (!evt || !evt.type) return;
  const player = ensurePlayer(evt.user);

  if (evt.type === 'chat') {
    player.score += 5;
    player.boostTimer = Math.max(player.boostTimer, 2.2);
    showPlayerChatBubble(player, evt.comment);
    addFeedToast(`@${player.uniqueId}: ${evt.comment || 'Ikut panjat!'}`, 'chat');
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
  hitMilestones.clear();
  addFeedToast('🔄 Genderang perang ditabuh! Komen untuk serbu Candi!', 'follow');
  showAlert('RONDE BARU!', 'TAHTA LOWONG', 'Komen sekarang untuk merebut Wahyu Keraton!', 2, 2600);
  updateHud();
}

// ---------------------------------------------------------------------------
// Three.js + Blender 5.3 GLB + Nano Banana Scene Initialization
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
  // Cap DPR at 1.5 for silky-smooth frame rate during TikTok LIVE encoding
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
  renderer.shadowMap.enabled = false; // Zero shadow-map GPU overhead (IBL + contact discs instead)
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.22;

  skyMat = new THREE.Color(0x120a26);
  scene.background = skyMat;

  // One-time precomputed RoomEnvironment IBL so 24K gold gleams without runtime cost
  try {
    const { RoomEnvironment } = await import('three/addons/environments/RoomEnvironment.js');
    const pmrem = new THREE.PMREMGenerator(renderer);
    scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();
  } catch {
    // Graceful lighting continues if addon unavailable
  }

  // Balanced 3-point royal lighting
  const hemi = new THREE.HemisphereLight(0xffe6b3, 0x241247, 1.0);
  scene.add(hemi);
  const keyLight = new THREE.DirectionalLight(0xffdf99, 1.85);
  keyLight.position.set(6, 14, 10);
  scene.add(keyLight);
  const rimLight = new THREE.PointLight(0x9b5de5, 2.2, 26);
  rimLight.position.set(-7, 7, -6);
  scene.add(rimLight);

  // Shared fake contact shadow geometry/material
  contactShadowGeo = new THREE.CircleGeometry(0.46, 16);
  contactShadowMat = new THREE.MeshBasicMaterial({
    color: 0x000000,
    transparent: true,
    opacity: 0.34,
    depthWrite: false,
  });

  // Load Nano Banana textures (fail-safe)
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

  const [skyTex, goldTex, marbleTex] = await Promise.all([
    loadTex('./assets/textures/nusantara_sky.png', 1),
    loadTex('./assets/textures/batik_parang_gold.png', 2),
    loadTex('./assets/textures/candi_andesite.png', 3),
  ]);

  if (skyTex) {
    const backdrop = new THREE.Mesh(
      new THREE.PlaneGeometry(26, 42),
      new THREE.MeshBasicMaterial({ map: skyTex, depthWrite: false, fog: false })
    );
    backdrop.position.set(0, 7.5, -14);
    scene.add(backdrop);
  }

  // Dramatic volumetric-style golden throne spotlight cone (additive, super cheap)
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

  // Load Blender 5.3 GLB assets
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
    // Minimal procedural fallback pyramid + throne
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

  // Summit pulsing aura ring
  throneAuraMesh = new THREE.Mesh(
    new THREE.RingGeometry(1.12, 1.48, 36),
    new THREE.MeshBasicMaterial({ color: 0xffd24d, side: THREE.DoubleSide, transparent: true, opacity: 0.52 })
  );
  throneAuraMesh.rotation.x = -Math.PI / 2;
  throneAuraMesh.position.y = HILL_SUMMIT_Y + 0.05;
  scene.add(throneAuraMesh);

  // Subtle floating golden dust motes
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

  const king = kingId ? players.get(kingId) : null;
  if (king) {
    kingReignSeconds += dt;
    king.score += dt * 10;
    if (kingInvulnTimer > 0) kingInvulnTimer = Math.max(0, kingInvulnTimer - dt);

    // Rising golden prestige aura motes around the King
    auraMoteAccum += dt;
    if (auraMoteAccum >= 0.35) {
      auraMoteAccum = 0;
      spawnBurst(
        (Math.random() - 0.5) * 0.9,
        HILL_SUMMIT_Y + 0.5,
        -0.1 + (Math.random() - 0.5) * 0.6,
        0xffe066,
        1,
        1.2
      );
    }

    // Automatic provocation banners at 30s / 60s / 120s
    for (const ms of PROVOCATION_MILESTONES) {
      if (kingReignSeconds >= ms && !hitMilestones.has(ms)) {
        hitMilestones.add(ms);
        showAlert(
          `🔥 ${ms} DETIK BERTAHTA!`,
          `@${king.uniqueId}`,
          'Tak ada yang berani kudeta pakai Mawar / Donat?',
          ms >= 60 ? 4 : 2,
          3600
        );
      }
    }
  }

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
      const climbSpeed = p.boostTimer > 0 ? 1.55 : 0.72;
      p.radius = Math.max(1.2, p.radius - climbSpeed * dt);
      p.angle += (p.boostTimer > 0 ? 0.95 : 0.45) * dt;

      if (p.radius <= 1.32) {
        if (!kingId) {
          crownKing(p, { shields: p.personalShields, bonusPoints: 100, label: 'RAJA PERTAMA!' });
          p.personalShields = 0;
        } else if (p.attackCooldown <= 0) {
          p.attackCooldown = 1.15;
          if (kingInvulnTimer <= 0) {
            if (kingShields > 0 && p.titanTimer > 0) {
              kingShields -= 1;
              spawnBurst(0, HILL_SUMMIT_Y + 0.9, 0, 0xffe066, 12, 3.6);
            } else if (kingShields <= 0) {
              kingStamina -= p.titanTimer > 0 ? 35 : 14;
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
      const targetScale = p.titanTimer > 0 ? 1.82 : isKing ? 1.24 : 0.92;
      p.mesh.scale.lerp(new THREE.Vector3(targetScale, targetScale, targetScale), Math.min(1, dt * 6));

      if (isKing) {
        p.mesh.position.set(0, p.y, 0.12);
        p.mesh.lookAt(0, p.y, 12); // King faces the audience proudly!
      } else {
        p.mesh.position.set(
          Math.cos(p.angle) * p.radius,
          p.y + Math.abs(Math.sin(elapsed * (p.boostTimer > 0 ? 11 : 6) + p.color)) * 0.14,
          Math.sin(p.angle) * p.radius
        );
        p.mesh.lookAt(0, p.y + 0.5, 0);
      }

      // Lightweight procedural limb & cape animation on Blender GLB nodes
      const ud = p.mesh.userData;
      const runFreq = p.boostTimer > 0 ? 14 : 8;
      if (isKing) {
        if (ud.armR) ud.armR.rotation.x = -0.75 + Math.sin(elapsed * 3.2) * 0.28; // Proud scepter wave!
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
        if (p.titanTimer > 0) {
          ud.bodyMat.emissive.setHex(0xc27c00);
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
    updateHud();
  }
}

function updateVfx(dt, elapsed) {
  if (!THREE || usingFallback2D) return;
  if (arenaMixer) arenaMixer.update(dt);

  if (throneCrownMesh) {
    throneCrownMesh.rotation.z = elapsed * 1.4;
    throneCrownMesh.position.y = HILL_SUMMIT_Y + 2.6 + Math.sin(elapsed * 2.5) * 0.15;
  }
  if (throneAuraMesh) {
    const s = 1 + Math.sin(elapsed * 3) * 0.08;
    throneAuraMesh.scale.set(s, s, 1);
    throneAuraMesh.material.color.setHex(kingInvulnTimer > 0 ? 0x34d399 : 0xffd24d);
  }
  if (spotConeMat) {
    spotConeMat.opacity = kingId ? 0.115 + Math.sin(elapsed * 2.5) * 0.025 : 0.065;
  }

  if (skyMat) {
    skyMat.setHex(skyFlashTimer > 0 ? 0x3a1c14 : 0x120a26);
  }

  // Coronation Camera Cinema smoothly zooms closer to Throne on new King!
  const targetZ = cinemaTimer > 0 ? 11.4 : 15.2;
  const targetY = cinemaTimer > 0 ? 7.6 : 8.85;
  const targetLookY = cinemaTimer > 0 ? 4.3 : 2.55;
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

  // Update pooled particles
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

  // Update pooled meteors & coins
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
  es.addEventListener('game_event', (e) => {
    try { handleGameEvent(JSON.parse(e.data)); } catch {}
  });
  es.addEventListener('tts_clip', (e) => {
    try { enqueueTts(JSON.parse(e.data)); } catch {}
  });
  es.addEventListener('control', (e) => {
    try {
      const msg = JSON.parse(e.data);
      if (msg.action === 'reset_round') resetRound();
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
  requestAnimationFrame(animate);
})();
