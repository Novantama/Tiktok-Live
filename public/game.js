import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

// ============================================================
// Warkop Chaos 3D — Lightweight Three.js + Blender GLB Renderer
// ============================================================

const $ = (id) => document.getElementById(id);
const canvas = $('game-canvas');
const overlay = $('world-overlay');

const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.08;

const scene = new THREE.Scene();
scene.background = new THREE.Color('#0e172a');
scene.fog = new THREE.Fog('#0e172a', 14, 34);

// Elevated 3/4 isometric camera framing FULL Warkop width (incl. Catur, Sink, Tiang Listrik) cleanly in 9:16
const camera = new THREE.PerspectiveCamera(44, 9 / 16, 0.1, 80);
const BASE_CAM_POS = new THREE.Vector3(0, 8.2, 18.8);
const BASE_CAM_LOOK = new THREE.Vector3(0, 1.35, 0.25);
camera.position.copy(BASE_CAM_POS);
camera.lookAt(BASE_CAM_LOOK);

function resizeRenderer() {
  const rect = canvas.parentElement.getBoundingClientRect();
  const w = Math.max(1, Math.floor(rect.width));
  const h = Math.max(1, Math.floor(rect.height));
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
}
window.addEventListener('resize', resizeRenderer);
resizeRenderer();

// Lights (warm cozy night warkop)
const hemiLight = new THREE.HemisphereLight('#88a8e8', '#3c2b1e', 0.85);
scene.add(hemiLight);

const keyLight = new THREE.DirectionalLight('#ffdfb0', 1.55);
keyLight.position.set(4.5, 11.5, 7.0);
keyLight.castShadow = true;
keyLight.shadow.mapSize.set(1024, 1024);
keyLight.shadow.camera.near = 2;
keyLight.shadow.camera.far = 28;
const d = 8.5;
keyLight.shadow.camera.left = -d;
keyLight.shadow.camera.right = d;
keyLight.shadow.camera.top = d;
keyLight.shadow.camera.bottom = -d;
scene.add(keyLight);

const warmLampPositions = [
  [-3.0, 2.4, 1.4],
  [0.0, 2.4, 1.4],
  [3.0, 2.4, 1.4],
];
const warmPointLights = warmLampPositions.map(([x, y, z]) => {
  const pl = new THREE.PointLight('#ffbd63', 1.9, 10, 1.6);
  pl.position.set(x, y, z);
  scene.add(pl);
  return pl;
});

// ============================================================
// Seat & World Slot Coordinates (Three.js Y-up, front street +Z, back wall -Z)
// Remember glTF exported Blender (X, Y, Z) -> Three (X, Z, -Y)
// ============================================================
const MAIN_SEATS = [
  // Left table (x=-1.65, z=-0.05) back row (z=-0.78) & front row (z=+0.68)
  { x: -2.35, y: 0.34, z: -0.78, rotY: 0 },
  { x: -1.65, y: 0.34, z: -0.78, rotY: 0 },
  { x: -0.95, y: 0.34, z: -0.78, rotY: 0 },
  { x: -2.35, y: 0.34, z: 0.68, rotY: Math.PI },
  { x: -1.65, y: 0.34, z: 0.68, rotY: Math.PI },
  { x: -0.95, y: 0.34, z: 0.68, rotY: Math.PI },
  // Right table (x=+1.65, z=-0.05)
  { x: 0.95, y: 0.34, z: -0.78, rotY: 0 },
  { x: 1.65, y: 0.34, z: -0.78, rotY: 0 },
  { x: 2.35, y: 0.34, z: -0.78, rotY: 0 },
  { x: 0.95, y: 0.34, z: 0.68, rotY: Math.PI },
  { x: 1.65, y: 0.34, z: 0.68, rotY: Math.PI },
  { x: 2.35, y: 0.34, z: 0.68, rotY: Math.PI },
];

const CHESS_SEATS = [
  { x: -3.55, y: 0.32, z: 0.05, rotY: 0 },
  { x: -3.55, y: 0.32, z: 1.45, rotY: Math.PI },
];

const SINK_POS = new THREE.Vector3(-3.65, 0.0, -1.05);
const GEROBAK_COOK_POS = new THREE.Vector3(0.35, 0.0, -1.55);
const CASHIER_POS = new THREE.Vector3(1.85, 1.38, -2.35);
const GOLD_CHAIR_POS = new THREE.Vector3(0.0, 0.0, 2.15);

// ============================================================
// Audio Engine (ElevenLabs Pack + Web Audio fallback)
// ============================================================
let audioCtx = null;
let audioUnlocked = false;
let audioManifest = { bgm: {}, sfx: {}, voice: {} };
let bgmEl = null;
let currentVoiceEl = null;
const voiceQueue = [];
const BGM_NORMAL_VOL = 0.28;
const BGM_DUCK_VOL = 0.10;

function duckBgm(active) {
  if (!bgmEl) return;
  bgmEl.volume = active ? BGM_DUCK_VOL : BGM_NORMAL_VOL;
}

function playNextVoice() {
  if (currentVoiceEl && !currentVoiceEl.paused) return;
  const nextId = voiceQueue.shift();
  if (!nextId) {
    duckBgm(false);
    return;
  }
  const url = audioManifest.voice?.[nextId];
  if (!url) {
    playNextVoice();
    return;
  }
  duckBgm(true);
  const el = new Audio(url);
  el.volume = 0.88;
  el.onended = () => {
    currentVoiceEl = null;
    playNextVoice();
  };
  el.onerror = () => {
    currentVoiceEl = null;
    playNextVoice();
  };
  currentVoiceEl = el;
  el.play().catch(() => {
    currentVoiceEl = null;
    playNextVoice();
  });
}

async function loadAudioManifest() {
  try {
    const res = await fetch('/assets/audio/manifest.json');
    if (res.ok) audioManifest = await res.json();
  } catch { /* ignore */ }
}
loadAudioManifest();

function unlockAudio() {
  if (audioUnlocked) return;
  audioUnlocked = true;
  $('audio-unlock')?.classList.add('hidden');
  try {
    audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    if (audioCtx.state === 'suspended') audioCtx.resume();
  } catch { /* ignore */ }
  const bgmUrl = audioManifest.bgm?.bgm_warkop_chill;
  if (bgmUrl) {
    bgmEl = new Audio(bgmUrl);
    bgmEl.loop = true;
    bgmEl.volume = BGM_NORMAL_VOL;
    bgmEl.play().catch(() => {});
  }
}

$('audio-unlock')?.addEventListener('click', unlockAudio);
window.addEventListener('pointerdown', unlockAudio, { once: true });

function playSfx(id, vol = 0.55) {
  if (!audioUnlocked) return;
  const url = audioManifest.sfx?.[id];
  if (url) {
    const a = new Audio(url);
    a.volume = vol;
    a.play().catch(() => {});
  } else if (audioCtx) {
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.type = 'triangle';
    osc.frequency.value = id.includes('peluit') ? 1680 : id.includes('sapu') ? 180 : 440;
    gain.gain.setValueAtTime(0.06, audioCtx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + 0.14);
    osc.connect(gain);
    gain.connect(audioCtx.destination);
    osc.start();
    osc.stop(audioCtx.currentTime + 0.15);
  }
}

function playVoiceCue(cueId) {
  if (!audioUnlocked || !audioManifest.voice?.[cueId]) return;
  if (voiceQueue.length >= 2) return; // GDD: max 2 queued voices to prevent stacking
  voiceQueue.push(cueId);
  playNextVoice();
}

// ============================================================
// Dynamic Diegetic Canvas Textures (Spanduk, Poster Buronan, Sultan Gold Frame)
// ============================================================
let bannerBaseImg = null;
let spandukMesh = null;
let goldFrameMesh = null;
let buronanMesh = null;
let calendarMesh = null;
let latestConfig = { bannerTitle: 'WARKOP CHAOS 24 JAM', bannerSubtitle: 'UTANG DIKEJAR SAPU • KOPI & INDOMIE' };
let activeSultan = null;
let lastBuronanKey = '';
let lastSultanKey = '';
let lastBannerKey = '';

function makeBannerTexture(title, subtitle, isSultan = false) {
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 256;
  const ctx = c.getContext('2d');
  if (bannerBaseImg) {
    ctx.drawImage(bannerBaseImg, 0, 0, c.width, c.height);
  } else {
    ctx.fillStyle = isSultan ? '#f59e0b' : '#fef08a';
    ctx.fillRect(0, 0, c.width, c.height);
    ctx.strokeStyle = isSultan ? '#78350f' : '#dc2626';
    ctx.lineWidth = 18;
    ctx.strokeRect(10, 10, c.width - 20, c.height - 20);
  }
  // Clean center plaque
  ctx.fillStyle = isSultan ? 'rgba(254, 240, 138, 0.94)' : 'rgba(255, 251, 235, 0.92)';
  ctx.fillRect(195, 36, c.width - 390, c.height - 72);
  ctx.textAlign = 'center';
  ctx.fillStyle = isSultan ? '#78350f' : '#b91c1c';
  ctx.font = 'bold 46px "Segoe UI", sans-serif';
  ctx.fillText(title.slice(0, 26), c.width / 2, 118);
  ctx.fillStyle = '#065f46';
  ctx.font = 'bold 23px "Segoe UI", sans-serif';
  ctx.fillText(subtitle.slice(0, 42), c.width / 2, 168);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function updateSpanduk() {
  if (!spandukMesh) return;
  const title = activeSultan ? `DIBORONG BOS ${activeSultan.nickname.toUpperCase()}` : latestConfig.bannerTitle;
  const subtitle = activeSultan ? 'SELAMAT MENIKMATI! GRATIS SATU WARKOP!' : latestConfig.bannerSubtitle;
  const key = `${title}|${subtitle}|${Boolean(activeSultan)}`;
  if (key === lastBannerKey) return;
  lastBannerKey = key;
  const tex = makeBannerTexture(title, subtitle, Boolean(activeSultan));
  if (spandukMesh.material.map) spandukMesh.material.map.dispose();
  spandukMesh.material = new THREE.MeshBasicMaterial({ map: tex });
}

function loadSafeImage(url) {
  return new Promise((resolve) => {
    if (!url) return resolve(null);
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = `/api/avatar-proxy?url=${encodeURIComponent(url)}`;
  });
}

async function updatePosterBuronan(buronan) {
  if (!buronanMesh) return;
  const key = buronan ? `${buronan.userId}:${buronan.kasbonCount}:${buronan.nickname}` : 'empty';
  if (key === lastBuronanKey) return;
  lastBuronanKey = key;

  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 336;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#fef3c7';
  ctx.fillRect(0, 0, c.width, c.height);
  ctx.strokeStyle = '#991b1b';
  ctx.lineWidth = 10;
  ctx.strokeRect(8, 8, c.width - 16, c.height - 16);
  ctx.fillStyle = '#991b1b';
  ctx.font = 'bold 34px "Segoe UI", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('DICARI!', c.width / 2, 52);

  // Portrait circle
  ctx.save();
  ctx.beginPath();
  ctx.arc(c.width / 2, 148, 62, 0, Math.PI * 2);
  ctx.closePath();
  ctx.fillStyle = '#e5e7eb';
  ctx.fill();
  ctx.clip();
  const img = await loadSafeImage(buronan?.avatarUrl);
  if (img) {
    ctx.drawImage(img, c.width / 2 - 62, 86, 124, 124);
  } else {
    ctx.fillStyle = '#dc2626';
    ctx.font = 'bold 56px "Segoe UI", sans-serif';
    ctx.fillText((buronan?.nickname || '?')[0].toUpperCase(), c.width / 2, 168);
  }
  ctx.restore();

  ctx.fillStyle = '#111827';
  ctx.font = 'bold 26px "Segoe UI", sans-serif';
  ctx.fillText(buronan ? buronan.nickname.slice(0, 12) : 'BELUM ADA', c.width / 2, 248);
  ctx.fillStyle = '#b91c1c';
  ctx.font = 'bold 20px "Segoe UI", sans-serif';
  ctx.fillText(buronan ? `KASBON ${buronan.kasbonCount}x` : 'AMAN SENTOSA', c.width / 2, 286);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  if (buronanMesh.material.map) buronanMesh.material.map.dispose();
  buronanMesh.material = new THREE.MeshBasicMaterial({ map: tex });
}

async function updateSultanFrame(topSultan) {
  if (!goldFrameMesh) return;
  const key = topSultan ? `${topSultan.userId}:${topSultan.totalCoins}:${topSultan.nickname}` : 'empty';
  if (key === lastSultanKey) return;
  lastSultanKey = key;

  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  const grad = ctx.createRadialGradient(128, 120, 20, 128, 128, 140);
  grad.addColorStop(0, '#fef08a');
  grad.addColorStop(1, '#92400e');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);

  ctx.save();
  ctx.beginPath();
  ctx.arc(128, 108, 66, 0, Math.PI * 2);
  ctx.closePath();
  ctx.fillStyle = '#1f2937';
  ctx.fill();
  ctx.clip();
  const img = await loadSafeImage(topSultan?.avatarUrl);
  if (img) {
    ctx.drawImage(img, 62, 42, 132, 132);
  } else {
    ctx.fillStyle = '#fbbf24';
    ctx.font = 'bold 64px "Segoe UI", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(topSultan ? topSultan.nickname[0].toUpperCase() : '👑', 128, 130);
  }
  ctx.restore();

  ctx.textAlign = 'center';
  ctx.fillStyle = '#fef3c7';
  ctx.font = 'bold 20px "Segoe UI", sans-serif';
  ctx.fillText('SULTAN HARI INI', 128, 204);
  ctx.font = 'bold 24px "Segoe UI", sans-serif';
  ctx.fillText(topSultan ? topSultan.nickname.slice(0, 12) : 'KOSONG', 128, 234);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  if (goldFrameMesh.material.map) goldFrameMesh.material.map.dispose();
  goldFrameMesh.material = new THREE.MeshBasicMaterial({ map: tex });
}

// ============================================================
// Asset Loading (Blender GLBs + Nano Banana Textures)
// ============================================================
const gltfLoader = new GLTFLoader();
const texLoader = new THREE.TextureLoader();

const charTemplates = {};
const propTemplates = {};
let masObj = null;
let catObj = null;
let parkirObj = null;
let pengamenObj = null;
let emakObj = null;
let caturBoardObj = null;
let tumpengObj = null;
let truckObj = null;
let goldChairObj = null;
let rainGroup = null;
// v2 objects
let standingFanObj = null;
let retroTvObj = null;
let discoBallObj = null;
let tahuEmasObj = null;
let candleDinnerObj = null;
let pocongObj = null;
let kuntiObj = null;
let ojolObj = null;
let motorObj = null;
let hansipObj = null;
const kittenObjs = [];
const cushionObjs = [];
const ledBulbObjs = [];
let discoLight = null;
let jodohLight = null;
let heartEls = [];
let currentLevel = 1;
let currentShift = 'sore';
let tahuWinUntil = 0;
let tahuWinnerId = null;

function enableShadows(root) {
  root.traverse((obj) => {
    if (obj.isMesh) {
      obj.castShadow = true;
      obj.receiveShadow = true;
    }
  });
}

async function initAssets() {
  // Load sky backdrop as a properly-proportioned wide billboard behind the warkop (prevents 9:16 vertical stretching!)
  texLoader.load('/assets/textures/night_street_sky.png', (tex) => {
    tex.colorSpace = THREE.SRGBColorSpace;
    const skyPlane = new THREE.Mesh(
      new THREE.PlaneGeometry(24, 12),
      new THREE.MeshBasicMaterial({ map: tex, depthWrite: false, fog: false }),
    );
    skyPlane.position.set(0, 6.2, -10.5);
    scene.add(skyPlane);
  });

  const bannerPromise = new Promise((resolve) => {
    const img = new Image();
    img.onload = () => { bannerBaseImg = img; resolve(); };
    img.onerror = () => resolve();
    img.src = '/assets/textures/spanduk_warkop.png';
  });

  const [sceneGltf, charsGltf, propsGltf] = await Promise.all([
    gltfLoader.loadAsync('/assets/models/warkop_scene.glb'),
    gltfLoader.loadAsync('/assets/models/warkop_chars.glb'),
    gltfLoader.loadAsync('/assets/models/warkop_props.glb'),
    bannerPromise,
  ]);

  const warkopRoot = sceneGltf.scene;
  enableShadows(warkopRoot);
  warkopRoot.traverse((obj) => {
    // Hide the low/inverted Blender placeholder planes & front beam so camera has unobstructed sightline
    if (
      obj.name === 'Spanduk_Plane' ||
      obj.name === 'Spanduk_Frame' ||
      obj.name === 'Gold_Frame_Canvas' ||
      obj.name === 'Poster_Buronan_Plane' ||
      obj.name === 'Poster_Buronan_Back' ||
      obj.name === 'Calendar_Plane' ||
      obj.name === 'Front_Beam' ||
      obj.name === 'Roof_Trim'
    ) {
      obj.visible = false;
    }
    if (obj.name === 'Asphalt_Road') {
      texLoader.load('/assets/textures/asphalt_tile.png', (tex) => {
        tex.colorSpace = THREE.SRGBColorSpace;
        tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
        tex.repeat.set(4, 2);
        obj.material = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.9 });
      });
    }
  });
  scene.add(warkopRoot);

  // Create guaranteed upright, sharp Three.js planes facing camera (+Z)
  // 1. Spanduk Warkop mounted high above the roofline so it NEVER occludes Mas Warkop or back wall
  spandukMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(7.2, 1.55),
    new THREE.MeshBasicMaterial({ color: '#fef08a' }),
  );
  spandukMesh.position.set(0, 4.45, -3.35);
  scene.add(spandukMesh);

  // 2. Bingkai Emas Sultan on back wall behind gerobak (facing +Z, clearly visible above counter)
  goldFrameMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(1.38, 1.38),
    new THREE.MeshBasicMaterial({ color: '#fbbf24' }),
  );
  goldFrameMesh.position.set(0, 2.38, -3.44);
  scene.add(goldFrameMesh);

  // 3. Retro Warkop Calendar next to Sultan Gold Frame
  calendarMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(0.92, 1.18),
    new THREE.MeshBasicMaterial({ color: '#fef3c7' }),
  );
  calendarMesh.position.set(2.05, 2.35, -3.44);
  texLoader.load('/assets/textures/calendar_warkop.png', (tex) => {
    tex.colorSpace = THREE.SRGBColorSpace;
    calendarMesh.material = new THREE.MeshBasicMaterial({ map: tex });
  });
  scene.add(calendarMesh);

  // 4. Poster Buronan mounted cleanly on front-right Tiang Listrik facing camera (+Z)
  buronanMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(1.06, 1.38),
    new THREE.MeshBasicMaterial({ color: '#fef3c7' }),
  );
  buronanMesh.position.set(3.55, 1.85, 2.86);
  scene.add(buronanMesh);

  // 5. Authentic Warmindo props merged from warkop-chaos-3d-github.zip
  // Rak Rentengan Kopi Sachet (back-left wall beside gerobak)
  const rakSachetMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(1.32, 1.25),
    new THREE.MeshBasicMaterial({ color: '#fff' }),
  );
  rakSachetMesh.position.set(-2.35, 2.38, -3.44);
  texLoader.load('/assets/textures/rak_sachet.png', (tex) => {
    tex.colorSpace = THREE.SRGBColorSpace;
    rakSachetMesh.material = new THREE.MeshBasicMaterial({ map: tex });
  });
  scene.add(rakSachetMesh);

  // Papan Menu Warmindo (back-right wall beside calendar)
  const menuPapanMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(1.22, 0.96),
    new THREE.MeshBasicMaterial({ color: '#14532d' }),
  );
  menuPapanMesh.position.set(3.45, 2.38, -3.44);
  texLoader.load('/assets/textures/menu_papan.png', (tex) => {
    tex.colorSpace = THREE.SRGBColorSpace;
    menuPapanMesh.material = new THREE.MeshBasicMaterial({ map: tex });
  });
  scene.add(menuPapanMesh);

  // Spanduk Samping Warmindo Chaos (front edge skirt of gerobak facing camera)
  const spandukSampingMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(2.6, 0.68),
    new THREE.MeshBasicMaterial({ color: '#1c1917' }),
  );
  spandukSampingMesh.position.set(-0.2, 0.62, -1.92);
  texLoader.load('/assets/textures/spanduk_samping.png', (tex) => {
    tex.colorSpace = THREE.SRGBColorSpace;
    spandukSampingMesh.material = new THREE.MeshBasicMaterial({ map: tex });
  });
  scene.add(spandukSampingMesh);

  updateSpanduk();
  updatePosterBuronan(null);
  updateSultanFrame(null);

  // Extract character templates
  for (const child of charsGltf.scene.children[0]?.children || charsGltf.scene.children) {
    charTemplates[child.name] = child;
  }

  masObj = charTemplates.Char_MasWarkop?.clone(true);
  if (masObj) {
    enableShadows(masObj);
    masObj.position.copy(GEROBAK_COOK_POS);
    setNamedVis(masObj, 'Sapu_Lidi', false);
    setNamedVis(masObj, 'Ember_Mesh', false);
    setNamedVis(masObj, 'Char_MasWarkop_Hair_Afro', false);
    setNamedVis(masObj, 'Char_MasWarkop_Phone_Mesh', false);
    scene.add(masObj);
  }

  catObj = charTemplates.Char_KucingOren?.clone(true);
  if (catObj) {
    enableShadows(catObj);
    catObj.position.set(1.2, 0.0, 1.8);
    setNamedVis(catObj, 'Kacamata_Hitam', false);
    setNamedVis(catObj, 'EyeGlow_L', false);
    setNamedVis(catObj, 'EyeGlow_R', false);
    scene.add(catObj);
  }

  parkirObj = charTemplates.Char_TukangParkir?.clone(true);
  if (parkirObj) {
    enableShadows(parkirObj);
    parkirObj.visible = false;
    parkirObj.position.set(-4.2, 0, 3.6);
    setNamedVis(parkirObj, 'Char_TukangParkir_Hair_Afro', false);
    setNamedVis(parkirObj, 'Char_TukangParkir_Phone_Mesh', false);
    scene.add(parkirObj);
  }

  pengamenObj = charTemplates.Char_Pengamen?.clone(true);
  if (pengamenObj) {
    enableShadows(pengamenObj);
    pengamenObj.visible = false;
    pengamenObj.position.set(0.0, 0, 3.2);
    setNamedVis(pengamenObj, 'Char_Pengamen_Hair_Afro', false);
    setNamedVis(pengamenObj, 'Char_Pengamen_Phone_Mesh', false);
    scene.add(pengamenObj);
  }

  emakObj = charTemplates.Char_EmakRazia?.clone(true);
  if (emakObj) {
    enableShadows(emakObj);
    emakObj.visible = false;
    emakObj.position.set(-5.8, 0, 2.2);
    setNamedVis(emakObj, 'Char_EmakRazia_Hair_Afro', false);
    setNamedVis(emakObj, 'Char_EmakRazia_Phone_Mesh', false);
    scene.add(emakObj);
  }

  // Extract props
  for (const child of propsGltf.scene.children[0]?.children || propsGltf.scene.children) {
    propTemplates[child.name] = child;
  }

  caturBoardObj = propTemplates.Prop_CaturBoard?.clone(true);
  if (caturBoardObj) {
    caturBoardObj.position.set(-3.55, 0.73, 0.75);
    scene.add(caturBoardObj);
  }

  tumpengObj = propTemplates.Prop_Tumpeng?.clone(true);
  if (tumpengObj) {
    tumpengObj.visible = false;
    tumpengObj.position.set(0, 0.02, 0.25);
    scene.add(tumpengObj);
  }

  goldChairObj = propTemplates.Prop_GoldChair?.clone(true);
  if (goldChairObj) {
    goldChairObj.visible = false;
    goldChairObj.position.copy(GOLD_CHAIR_POS);
    goldChairObj.rotation.y = 0;
    scene.add(goldChairObj);
  }

  truckObj = propTemplates.Prop_PickupTruck?.clone(true);
  if (truckObj) {
    truckObj.visible = false;
    truckObj.position.set(-10, 0.0, 4.9);
    scene.add(truckObj);
  }

  // v2 Level 2 & 3 Props
  standingFanObj = propTemplates.Prop_StandingFan?.clone(true);
  if (standingFanObj) {
    enableShadows(standingFanObj);
    standingFanObj.visible = false;
    standingFanObj.position.set(3.25, 0.0, -1.65);
    scene.add(standingFanObj);
  }

  retroTvObj = propTemplates.Prop_RetroTV?.clone(true);
  if (retroTvObj) {
    enableShadows(retroTvObj);
    retroTvObj.visible = false;
    retroTvObj.position.set(-2.35, 1.38, -2.55);
    scene.add(retroTvObj);
  }

  discoBallObj = propTemplates.Prop_DiscoBall?.clone(true);
  if (discoBallObj) {
    discoBallObj.visible = false;
    discoBallObj.position.set(0.0, 3.15, -0.5);
    scene.add(discoBallObj);
  }
  discoLight = new THREE.PointLight('#f472b6', 0.0, 12, 1.5);
  discoLight.position.set(0, 2.9, -0.3);
  scene.add(discoLight);

  tahuEmasObj = propTemplates.Prop_TahuEmas?.clone(true);
  if (tahuEmasObj) {
    tahuEmasObj.visible = false;
    tahuEmasObj.position.set(-1.3, 1.95, -2.15);
    scene.add(tahuEmasObj);
  }

  candleDinnerObj = propTemplates.Prop_CandleDinner?.clone(true);
  if (candleDinnerObj) {
    candleDinnerObj.visible = false;
    candleDinnerObj.position.set(-3.55, 0.73, 0.75);
    scene.add(candleDinnerObj);
  }
  jodohLight = new THREE.PointLight('#fb7185', 0.0, 4.5, 1.5);
  jodohLight.position.set(-3.55, 1.35, 0.75);
  scene.add(jodohLight);

  // Lv3 cushions on the 12 plastic stools
  if (propTemplates.Prop_Cushion) {
    for (const s of MAIN_SEATS) {
      const c = propTemplates.Prop_Cushion.clone(true);
      c.visible = false;
      c.position.set(s.x, 0.43, s.z);
      scene.add(c);
      cushionObjs.push(c);
    }
  }

  // Lv2 blinking LED bulbs along Spanduk top/bottom
  const ledGeo = new THREE.SphereGeometry(0.075, 8, 6);
  const ledColors = ['#facc15', '#f43f5e', '#34d399', '#38bdf8', '#fb923c'];
  for (let i = 0; i < 9; i += 1) {
    const m = new THREE.Mesh(
      ledGeo,
      new THREE.MeshBasicMaterial({ color: ledColors[i % ledColors.length] }),
    );
    m.visible = false;
    m.position.set(-3.2 + i * 0.8, 3.68, -3.26);
    scene.add(m);
    ledBulbObjs.push(m);
  }

  // v2 Cameo NPCs & Baby Kittens
  pocongObj = charTemplates.Char_Pocong?.clone(true);
  if (pocongObj) {
    enableShadows(pocongObj);
    pocongObj.visible = false;
    pocongObj.position.set(3.2, 0.0, 1.8);
    scene.add(pocongObj);
  }
  kuntiObj = charTemplates.Char_Kunti?.clone(true);
  if (kuntiObj) {
    enableShadows(kuntiObj);
    kuntiObj.visible = false;
    kuntiObj.position.set(3.2, 0.45, 0.6);
    scene.add(kuntiObj);
  }
  ojolObj = charTemplates.Char_Ojol?.clone(true);
  if (ojolObj) {
    enableShadows(ojolObj);
    ojolObj.visible = false;
    setNamedVis(ojolObj, 'Char_Ojol_Hair_Afro', false);
    setNamedVis(ojolObj, 'Char_Ojol_Phone_Mesh', false);
    scene.add(ojolObj);
  }
  motorObj = propTemplates.Prop_MotorMatic?.clone(true);
  if (motorObj) {
    enableShadows(motorObj);
    motorObj.visible = false;
    motorObj.position.set(-6.5, 0.0, 3.9);
    scene.add(motorObj);
  }
  hansipObj = charTemplates.Char_Hansip?.clone(true);
  if (hansipObj) {
    enableShadows(hansipObj);
    hansipObj.visible = false;
    setNamedVis(hansipObj, 'Char_Hansip_Hair_Afro', false);
    setNamedVis(hansipObj, 'Char_Hansip_Phone_Mesh', false);
    scene.add(hansipObj);
  }
  if (charTemplates.Char_Kitten) {
    for (let i = 0; i < 2; i += 1) {
      const k = charTemplates.Char_Kitten.clone(true);
      enableShadows(k);
      k.visible = false;
      k.position.set(-1.75 + i * 0.5, 0.0, -1.65);
      scene.add(k);
      kittenObjs.push(k);
    }
  }

  // Rain particles
  rainGroup = new THREE.Group();
  const rainGeo = new THREE.BufferGeometry();
  const pts = new Float32Array(180 * 3);
  for (let i = 0; i < 180; i += 1) {
    pts[i * 3] = (Math.random() - 0.5) * 10;
    pts[i * 3 + 1] = Math.random() * 6;
    pts[i * 3 + 2] = (Math.random() - 0.5) * 8 + 0.5;
  }
  rainGeo.setAttribute('position', new THREE.BufferAttribute(pts, 3));
  const rainPts = new THREE.Points(rainGeo, new THREE.PointsMaterial({ color: '#93c5fd', size: 0.08, transparent: true, opacity: 0.75 }));
  rainGroup.add(rainPts);
  rainGroup.visible = false;
  scene.add(rainGroup);

  connectSSE();
}

function setNamedVis(root, targetName, vis) {
  root.traverse((o) => {
    if (o.name === targetName) o.visible = vis;
  });
}

// ============================================================
// Customer 3D Entities & World-Space Labels / Comic Bubbles
// ============================================================
const customerNodes = new Map(); // userId -> { root, foodGroup, labelEl, cloudMesh, ... }
const activeBubbles = []; // max 3 bubbles shown simultaneously!
let latestSnapshot = null;

// Transient FX states
let emakRaziaUntil = 0;
let soundHoregUntil = 0;
let tumpengUntil = 0;
let caturFlipUntil = 0;
let komporSmokeUntil = 0;
let shakeIntensity = 0;
let byarpetActive = false;

function buildCustomerNode(c) {
  const root = new THREE.Group();
  const mesh = charTemplates.Char_Customer ? charTemplates.Char_Customer.clone(true) : new THREE.Group();
  enableShadows(mesh);
  mesh.traverse((o) => {
    if (o.name === 'Char_Customer_Body' && o.isMesh) {
      o.material = o.material.clone();
      o.material.color.set(c.shirtColor || '#3b82f6');
    }
    if (o.name === 'Char_Customer_Head' && o.isMesh) {
      o.material = o.material.clone();
      o.material.color.set(c.skinColor || '#f4c9a3');
    }
    if (o.name === 'Char_Customer_Hair_Afro') o.visible = false;
    if (o.name === 'Char_Customer_Phone_Mesh') o.visible = false;
    if (o.name === 'Acc_Peci' || o.name === 'Acc_Kacamata' || o.name === 'Acc_Gitar') o.visible = false;
  });
  root.add(mesh);

  // Order / food group positioned slightly in front on table
  const foodGroup = new THREE.Group();
  foodGroup.position.set(0, 0.45, 0.56);
  root.add(foodGroup);

  // Mini rain cloud for curhat
  const cloudMesh = propTemplates.Prop_RainCloud ? propTemplates.Prop_RainCloud.clone(true) : new THREE.Group();
  cloudMesh.position.set(0, 1.85, 0);
  cloudMesh.visible = false;
  root.add(cloudMesh);

  scene.add(root);

  // Micro name pill
  const labelEl = document.createElement('div');
  labelEl.className = 'name-pill';
  if (c.avatarUrl) {
    const img = document.createElement('img');
    img.className = 'name-avatar';
    img.src = `/api/avatar-proxy?url=${encodeURIComponent(c.avatarUrl)}`;
    img.alt = '';
    img.onerror = () => img.remove();
    labelEl.appendChild(img);
  }
  const span = document.createElement('span');
  span.textContent = c.nickname;
  labelEl.appendChild(span);
  overlay.appendChild(labelEl);

  return { root, mesh, foodGroup, cloudMesh, labelEl, lastPlateCount: -1, lastFlags: '', data: c };
}

function refreshFoodProps(node, c) {
  const flags = `${c.hasKopi}|${c.hasIndomie}|${c.hasEsTeh}|${c.plateCount}`;
  if (flags === node.lastFlags) return;
  node.lastFlags = flags;
  while (node.foodGroup.children.length > 0) node.foodGroup.remove(node.foodGroup.children[0]);
  if (c.hasKopi && propTemplates.Prop_Kopi) {
    const k = propTemplates.Prop_Kopi.clone(true);
    k.position.set(-0.18, 0, 0);
    node.foodGroup.add(k);
  }
  if (c.hasIndomie && propTemplates.Prop_Indomie) {
    const m = propTemplates.Prop_Indomie.clone(true);
    m.position.set(0.0, 0, 0);
    node.foodGroup.add(m);
  }
  if (c.hasEsTeh && propTemplates.Prop_EsTeh) {
    const t = propTemplates.Prop_EsTeh.clone(true);
    t.position.set(0.18, 0, 0);
    node.foodGroup.add(t);
  }
  const stack = Math.min(6, c.plateCount || 0);
  if (stack > 0 && propTemplates.Prop_Gorengan) {
    for (let i = 0; i < stack; i += 1) {
      const p = propTemplates.Prop_Gorengan.clone(true);
      p.position.set(0.28, i * 0.055, -0.04);
      node.foodGroup.add(p);
    }
  }
}

function syncSnapshot(snap) {
  latestSnapshot = snap;
  if (snap.config) {
    latestConfig = snap.config;
  }
  activeSultan = snap.sultan || null;
  updateSpanduk();
  if (snap.records) {
    updatePosterBuronan(snap.records.topBuronan);
    updateSultanFrame(snap.records.topSultan);
  }

  // Update minimal HUD
  currentLevel = Number(snap.stats?.warkopLevel || 1);
  currentShift = snap.stats?.shift || 'sore';
  if ($('hud-level')) $('hud-level').textContent = `Lv.${currentLevel}`;
  if ($('hud-shift')) $('hud-shift').textContent = snap.stats?.shiftIcon || '🌆';
  $('hud-omzet').textContent = Number(snap.stats?.omzet || 0).toLocaleString('id-ID');
  $('hud-seated').textContent = String(snap.stats?.seatedCount || 0);
  $('hud-cap').textContent = String(snap.stats?.maxCapacity || 14);
  const likePct = Math.min(100, Math.round(((snap.stats?.likeProgress || 0) / (snap.stats?.likeTarget || 300)) * 100));
  $('like-fill').style.width = `${likePct}%`;

  // Apply Level 2 / Level 3 upgrades visually
  if (standingFanObj) standingFanObj.visible = currentLevel >= 2;
  if (retroTvObj) retroTvObj.visible = currentLevel >= 2;
  for (const lb of ledBulbObjs) lb.visible = currentLevel >= 2;
  if (discoBallObj) discoBallObj.visible = currentLevel >= 3;
  for (const cu of cushionObjs) cu.visible = currentLevel >= 3;
  if (catObj) setNamedVis(catObj, 'Cat_GoldChain', currentLevel >= 3);
  for (const kit of kittenObjs) kit.visible = Boolean(snap.stats?.kittensActive);

  // Mini-game & Biro Jodoh props
  if (tahuEmasObj) tahuEmasObj.visible = snap.activeMiniGame?.type === 'tahu_emas';
  const hasJodoh = Boolean(snap.jodohMatch);
  if (caturBoardObj) caturBoardObj.visible = !hasJodoh;
  if (candleDinnerObj) candleDinnerObj.visible = hasJodoh;
  if (jodohLight) jodohLight.intensity = hasJodoh ? 2.2 : 0.0;
  if (hasJodoh && heartEls.length === 0) {
    for (let i = 0; i < 3; i += 1) {
      const h = document.createElement('div');
      h.className = 'heart-float';
      h.textContent = '💖';
      h.style.animationDelay = `${i * 0.45}s`;
      overlay.appendChild(h);
      heartEls.push(h);
    }
  } else if (!hasJodoh && heartEls.length > 0) {
    for (const h of heartEls) h.remove();
    heartEls = [];
  }

  // Contextual random event / mini-game prompt
  const ev = snap.activeRandomEvent;
  const mg = snap.activeMiniGame;
  const promptEl = $('event-prompt');
  if (mg?.type === 'tahu_emas') {
    promptEl.textContent = "🥟 Tahu Emas! Spam 'tahu' / 'ambil'";
    promptEl.classList.remove('hidden');
  } else if (mg?.type === 'masak_rombongan') {
    promptEl.textContent = `🍜 Masak Indomie: ${mg.progress || 0}/${mg.target || 10} ('aduk')`;
    promptEl.classList.remove('hidden');
  } else if (ev?.type === 'tukang_parkir') {
    promptEl.textContent = "🦺 Parkir! Komen 'bayar'";
    promptEl.classList.remove('hidden');
  } else if (ev?.type === 'pengamen') {
    promptEl.textContent = `🎸 Pengamen! Komen 'maaf' (${ev.maafCount || 0}/2)`;
    promptEl.classList.remove('hidden');
  } else {
    promptEl.classList.add('hidden');
  }

  byarpetActive = ev?.type === 'byarpet';
  if (parkirObj) parkirObj.visible = ev?.type === 'tukang_parkir';
  if (pengamenObj) pengamenObj.visible = ev?.type === 'pengamen';
  if (rainGroup) rainGroup.visible = ev?.type === 'hujan_bocor' || currentShift === 'galau';
  if (goldChairObj) goldChairObj.visible = Boolean(activeSultan);

  // Street & Shift Cameos
  const cameoType = snap.activeCameo?.type || null;
  if (pocongObj) pocongObj.visible = cameoType === 'pocong';
  if (kuntiObj) kuntiObj.visible = cameoType === 'kunti';
  if (ojolObj) ojolObj.visible = cameoType === 'ojol';
  if (motorObj) motorObj.visible = cameoType === 'ojol';
  if (hansipObj) hansipObj.visible = cameoType === 'hansip';

  // Sync customers
  const activeIds = new Set();
  for (const c of snap.customers || []) {
    activeIds.add(c.userId);
    let node = customerNodes.get(c.userId);
    if (!node) {
      node = buildCustomerNode(c);
      customerNodes.set(c.userId, node);
    }
    node.data = c;
    node.labelEl.classList.toggle('regular', Boolean(c.isRegular));
    node.labelEl.classList.toggle('sink', c.state === 'dishwasher');
    const nameSpan = node.labelEl.querySelector('span');
    if (nameSpan) {
      const accIcon = c.accessory === 'gitar' ? '🎸' : c.accessory === 'kacamata' ? '🕶️' : c.accessory === 'peci' ? '🎫' : '';
      nameSpan.textContent = c.state === 'dishwasher'
        ? `🧽 ${c.nickname} (${c.dishesCount})`
        : c.isRegular ? `⭐ ${c.nickname}` : accIcon ? `${accIcon} ${c.nickname}` : c.nickname;
    }
    setNamedVis(node.mesh, 'Acc_Peci', c.accessory === 'peci');
    setNamedVis(node.mesh, 'Acc_Kacamata', c.accessory === 'kacamata');
    setNamedVis(node.mesh, 'Acc_Gitar', c.accessory === 'gitar');
    setNamedVis(node.mesh, 'Char_Customer_Hair_Afro', Boolean(c.isAfro));
    setNamedVis(node.mesh, 'Char_Customer_Hair', !c.isAfro);
    setNamedVis(node.mesh, 'Char_Customer_Phone_Mesh', c.state === 'wifi' || c.state === 'mabar' || byarpetActive);
    node.cloudMesh.visible = c.state === 'curhat';
    refreshFoodProps(node, c);
  }

  for (const [id, node] of customerNodes.entries()) {
    if (!activeIds.has(id)) {
      scene.remove(node.root);
      node.labelEl.remove();
      customerNodes.delete(id);
    }
  }
}

// Speech bubbles (strictly max 3 crisp white mini comic bubbles)
function pushBubble(b) {
  while (activeBubbles.length >= 3) {
    const oldest = activeBubbles.shift();
    oldest.el.remove();
  }
  const el = document.createElement('div');
  el.className = `comic-bubble ${b.style || 'chat'}`;
  el.textContent = b.text; // safe textContent
  overlay.appendChild(el);
  activeBubbles.push({
    userId: b.userId,
    el,
    expiresAt: performance.now() + (b.ttlMs || 2600),
  });
}

let toastTimer = null;
function showToast(text, tone = 'info') {
  const el = $('toast');
  el.textContent = text;
  el.className = `toast ${tone}`;
  if (toastTimer) clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.add('hidden'), 3200);
}

// ============================================================
// SSE Connection
// ============================================================
function connectSSE() {
  const es = new EventSource('/events');
  es.addEventListener('snapshot', (e) => {
    try { syncSnapshot(JSON.parse(e.data)); } catch { /* ignore */ }
  });
  es.addEventListener('bubble', (e) => {
    try { pushBubble(JSON.parse(e.data)); } catch { /* ignore */ }
  });
  es.addEventListener('toast', (e) => {
    try {
      const d = JSON.parse(e.data);
      showToast(d.text, d.tone);
    } catch { /* ignore */ }
  });
  es.addEventListener('voice_cue', (e) => {
    try {
      const d = JSON.parse(e.data);
      if (d.cueId) playVoiceCue(d.cueId);
    } catch { /* ignore */ }
  });
  es.addEventListener('tiktok_status', (e) => {
    try {
      const s = JSON.parse(e.data);
      const dot = $('status-dot');
      const label = $('status-label');
      dot.className = 'dot ' + (s.connected ? 'live' : s.waitingForLive ? 'wait' : 'offline');
      label.textContent = s.connected ? `LIVE ${s.viewerCount || ''}` : s.waitingForLive ? 'Standby' : 'Offline';
    } catch { /* ignore */ }
  });
  es.addEventListener('action', (e) => {
    try {
      const a = JSON.parse(e.data);
      const now = performance.now();
      if (a.type === 'order') {
        playSfx(a.menu === 'indomie' ? 'sfx_wajan_sreng' : 'sfx_gelas_aduk', 0.5);
      } else if (a.type === 'utang_chase' || a.type === 'ngaku_caught') {
        playSfx('lari_kartun', 0.55);
        playSfx('sfx_sapu_plak', 0.65);
      } else if (a.type === 'follow') {
        playSfx('lonceng_follow', 0.55);
      } else if (a.type === 'kucing_pus' || a.type === 'kucing_hus' || a.type === 'kucing_oren_attack') {
        playSfx('sfx_meong_oren', 0.6);
      } else if (a.type === 'catur_flip') {
        caturFlipUntil = now + 2200;
        shakeIntensity = Math.max(shakeIntensity, 0.14);
      } else if (a.type === 'emak_razia') {
        emakRaziaUntil = now + (a.durationMs || 6500);
        if (emakObj) { emakObj.visible = true; emakObj.position.set(-5.8, 0, 2.2); }
      } else if (a.type === 'sound_horeg') {
        soundHoregUntil = now + (a.durationMs || 7500);
        if (truckObj) { truckObj.visible = true; truckObj.position.set(-9.5, 0, 4.9); }
        playSfx('sfx_sound_horeg', 0.75);
      } else if (a.type === 'kompor_meledak') {
        komporSmokeUntil = now + 2400;
        shakeIntensity = Math.max(shakeIntensity, 0.25);
        playSfx('sfx_kompor_duar', 0.75);
      } else if (a.type === 'tumpeng') {
        tumpengUntil = now + (a.durationMs || 9000);
      } else if (a.type === 'borong_sultan') {
        shakeIntensity = Math.max(shakeIntensity, 0.18);
        playSfx('kembang_api', 0.7);
      } else if (a.type === 'tahu_emas_win') {
        tahuWinUntil = now + (a.durationMs || 3200);
        tahuWinnerId = a.userId;
      } else if (a.type === 'cameo_hansip') {
        playSfx('sfx_kentongan', 0.65);
      } else if (a.type === 'cameo_ojol') {
        playSfx('sfx_ojol_ting', 0.55);
      } else if (a.type === 'level_up') {
        shakeIntensity = Math.max(shakeIntensity, 0.16);
        playSfx('kembang_api', 0.65);
      }
    } catch { /* ignore */ }
  });
  es.addEventListener('random_event', (e) => {
    try {
      const ev = JSON.parse(e.data);
      if (ev.type === 'tukang_parkir') playSfx('sfx_peluit_parkir', 0.65);
      if (ev.type === 'pengamen') playSfx('sfx_ukulele_fals', 0.55);
      if (ev.type === 'byarpet') playSfx('byarpet_off', 0.7);
    } catch { /* ignore */ }
  });
  es.addEventListener('reset', () => {
    emakRaziaUntil = 0;
    soundHoregUntil = 0;
    tumpengUntil = 0;
    caturFlipUntil = 0;
    if (emakObj) emakObj.visible = false;
    if (truckObj) truckObj.visible = false;
    if (tumpengObj) tumpengObj.visible = false;
  });
}

// ============================================================
// Render Loop & Procedural Comedy Animations
// ============================================================
const tmpV = new THREE.Vector3();

function projectToOverlay(worldVec) {
  tmpV.copy(worldVec).project(camera);
  const w = canvas.clientWidth;
  const h = canvas.clientHeight;
  return {
    x: (tmpV.x * 0.5 + 0.5) * w,
    y: (-tmpV.y * 0.5 + 0.5) * h,
    visible: tmpV.z > -1 && tmpV.z < 1,
  };
}

let lastT = performance.now();
function animate(now) {
  requestAnimationFrame(animate);
  const dt = Math.min(0.05, (now - lastT) / 1000);
  lastT = now;
  const t = now * 0.001;

  // Lighting mood (Byarpet 5s blackout + Shift Waktu atmosphere!)
  const shiftAmbient = currentShift === 'keramat' ? 0.58 : currentShift === 'galau' ? 0.64 : 0.85;
  const targetAmbient = byarpetActive ? 0.08 : shiftAmbient;
  hemiLight.intensity += (targetAmbient - hemiLight.intensity) * 0.12;
  hemiLight.color.set(currentShift === 'keramat' ? '#a78bfa' : currentShift === 'galau' ? '#60a5fa' : '#88a8e8');
  keyLight.intensity += ((byarpetActive ? 0.04 : (currentShift === 'keramat' ? 1.05 : 1.55)) - keyLight.intensity) * 0.12;
  for (const pl of warmPointLights) {
    pl.intensity += ((byarpetActive ? 0.0 : 1.9) - pl.intensity) * 0.15;
  }

  // Level 2 LED blinking & Standing Fan oscillation
  if (currentLevel >= 2) {
    for (let i = 0; i < ledBulbObjs.length; i += 1) {
      ledBulbObjs[i].scale.setScalar(Math.sin(t * 7 + i * 0.9) > 0 ? 1.25 : 0.72);
    }
    if (standingFanObj) {
      standingFanObj.traverse((o) => {
        if (o.name === 'Fan_Head') o.rotation.y = Math.sin(t * 2.2) * 0.65;
      });
    }
  }
  // Level 3 Disco Ball rotation + sweeping light
  if (currentLevel >= 3 && discoBallObj) {
    discoBallObj.rotation.y += dt * 1.4;
    if (discoLight) {
      discoLight.intensity = 2.4;
      discoLight.color.setHSL((t * 0.25) % 1, 0.9, 0.65);
    }
  } else if (discoLight) {
    discoLight.intensity = 0;
  }
  if (tahuEmasObj && tahuEmasObj.visible) {
    tahuEmasObj.rotation.y += dt * 2.5;
    tahuEmasObj.position.y = 1.95 + Math.sin(t * 4.5) * 0.1;
  }
  // Biro Jodoh floating hearts projection
  if (heartEls.length > 0) {
    const hp = projectToOverlay(new THREE.Vector3(-3.55, 1.85, 0.75));
    heartEls.forEach((h, idx) => {
      h.style.left = `${hp.x + (idx - 1) * 14}px`;
      h.style.top = `${hp.y}px`;
    });
  }

  // Camera shake (Sound Horeg / Kompor Meledak / Catur Flip)
  let bassShake = now < soundHoregUntil ? Math.sin(t * 28) * 0.09 : 0;
  if (shakeIntensity > 0.005) shakeIntensity *= 0.91;
  else shakeIntensity = 0;
  const s = shakeIntensity + Math.abs(bassShake);
  camera.position.set(
    BASE_CAM_POS.x + (Math.random() - 0.5) * s,
    BASE_CAM_POS.y + (Math.random() - 0.5) * s,
    BASE_CAM_POS.z,
  );
  camera.lookAt(BASE_CAM_LOOK);

  // Customers positioning & comedy poses
  for (const node of customerNodes.values()) {
    const c = node.data;
    let tx = 0;
    let ty = 0.34;
    let tz = 2.6;
    let rotY = Math.PI;

    if (activeSultan && c.userId === activeSultan.userId) {
      tx = GOLD_CHAIR_POS.x; ty = 0.42; tz = GOLD_CHAIR_POS.z; rotY = 0;
    } else if (c.state === 'dishwasher') {
      tx = SINK_POS.x; ty = 0.0; tz = SINK_POS.z; rotY = Math.PI;
    } else if (c.state === 'fleeing') {
      tx = Math.sin(t * 3.8) * 3.4; ty = 0.0; tz = 2.6 + Math.cos(t * 3.8) * 0.9;
      rotY = Math.atan2(Math.cos(t * 3.8) * 3.4, -Math.sin(t * 3.8) * 0.9);
    } else if ((c.seatType === 'chess' || c.seatType === 'jodoh') && CHESS_SEATS[c.seatIndex]) {
      const seat = CHESS_SEATS[c.seatIndex];
      tx = seat.x; ty = seat.y; tz = seat.z; rotY = seat.rotY;
    } else if (c.seatType === 'main' && MAIN_SEATS[c.seatIndex]) {
      const seat = MAIN_SEATS[c.seatIndex];
      tx = seat.x; ty = seat.y; tz = seat.z; rotY = seat.rotY;
    } else {
      tx = -2.8 + (c.seatIndex || 0) * 0.8; ty = 0.0; tz = 2.9; rotY = Math.PI;
    }

    if (c.state === 'hiding') ty -= 0.48;
    if (c.state === 'dance') ty += Math.abs(Math.sin(t * 9 + c.seatIndex)) * 0.18;
    if (c.state === 'wifi') ty += 0.35 + Math.sin(t * 5) * 0.05;
    if (c.state === 'mabar') rotY += Math.sin(t * 14) * 0.12;
    if (c.state === 'spicy') ty += Math.abs(Math.sin(t * 16)) * 0.14;
    if (c.state === 'melayang') { ty += 0.65 + Math.sin(t * 3.5) * 0.16; rotY += t * 2.2; }
    if (c.state === 'melotot') { node.mesh.scale.setScalar(1.0 + Math.abs(Math.sin(t * 18)) * 0.08); }
    else { node.mesh.scale.setScalar(1.0); }
    if (now < tahuWinUntil && c.userId === tahuWinnerId) ty += 0.48 + Math.sin(t * 4) * 0.08;

    node.root.position.lerp(tmpV.set(tx, ty, tz), 0.14);
    node.root.rotation.y = rotY;
    if (c.state === 'dishwasher') {
      node.mesh.rotation.x = Math.sin(t * 10) * 0.12;
      node.mesh.rotation.z = 0;
    } else if (c.state === 'pingsan') {
      node.mesh.rotation.x = 0;
      node.mesh.rotation.z = 1.15;
    } else if (c.state === 'crying') {
      node.mesh.rotation.x = 0.35 + Math.sin(t * 10) * 0.06;
      node.mesh.rotation.z = 0;
    } else {
      node.mesh.rotation.x = 0;
      node.mesh.rotation.z = 0;
    }

    // Update name pill screen position (raise dishwasher badge slightly so it clears chess player)
    const labelY = c.state === 'dishwasher' ? 2.02 : (c.seatIndex % 2 === 1 ? 1.66 : 1.48);
    const headPos = new THREE.Vector3(node.root.position.x, node.root.position.y + labelY, node.root.position.z);
    const p = projectToOverlay(headPos);
    node.labelEl.style.left = `${p.x}px`;
    node.labelEl.style.top = `${p.y}px`;
    node.labelEl.style.opacity = p.visible ? '1' : '0';
  }

  // Update comic bubbles position & expiry
  for (let i = activeBubbles.length - 1; i >= 0; i -= 1) {
    const b = activeBubbles[i];
    if (now >= b.expiresAt) {
      b.el.remove();
      activeBubbles.splice(i, 1);
      continue;
    }
    const node = customerNodes.get(b.userId);
    if (node) {
      const bp = projectToOverlay(new THREE.Vector3(node.root.position.x, node.root.position.y + 1.98, node.root.position.z));
      b.el.style.left = `${bp.x}px`;
      b.el.style.top = `${bp.y}px`;
    }
  }

  // Mas Warkop AI pose
  if (masObj && latestSnapshot) {
    const mw = latestSnapshot.masWarkop || { mode: 'cook' };
    setNamedVis(masObj, 'Sapu_Lidi', mw.mode === 'chase');
    setNamedVis(masObj, 'Ember_Mesh', mw.mode === 'bucket');
    let mx = GEROBAK_COOK_POS.x;
    let mz = GEROBAK_COOK_POS.z;
    if (mw.mode === 'chase' && mw.targetUserId) {
      const victim = customerNodes.get(mw.targetUserId);
      if (victim) { mx = victim.root.position.x - 0.85; mz = victim.root.position.z + 0.2; }
    } else if (mw.targetUserId && (mw.mode === 'deliver' || mw.mode === 'comfort' || mw.mode === 'bucket')) {
      const target = customerNodes.get(mw.targetUserId);
      if (target) { mx = target.root.position.x; mz = target.root.position.z - 0.65; }
    } else {
      mx = Math.sin(t * 0.7) * 0.65;
    }
    masObj.position.lerp(tmpV.set(mx, 0, mz), 0.14);
    masObj.rotation.y = Math.sin(t * 2) * 0.15;
  }

  // Kucing Oren AI (Cashier with sunglasses when Mas Warkop chases!)
  if (catObj && latestSnapshot) {
    const k = latestSnapshot.kucingOren || { mode: 'roam' };
    const isCashier = k.mode === 'cashier';
    setNamedVis(catObj, 'Kacamata_Hitam', isCashier);
    setNamedVis(catObj, 'EyeGlow_L', byarpetActive);
    setNamedVis(catObj, 'EyeGlow_R', byarpetActive);
    let cx = Math.sin(t * 0.65) * 2.6;
    let cy = 0.0;
    let cz = 1.9 + Math.cos(t * 0.9) * 0.6;
    if (isCashier) {
      cx = CASHIER_POS.x; cy = CASHIER_POS.y; cz = CASHIER_POS.z;
    } else if (k.mode === 'lap' && k.targetUserId) {
      const target = customerNodes.get(k.targetUserId);
      if (target) { cx = target.root.position.x; cy = target.root.position.y + 0.52; cz = target.root.position.z + 0.18; }
    } else if (k.mode === 'chase' && k.targetUserId) {
      const target = customerNodes.get(k.targetUserId);
      if (target) { cx = target.root.position.x + Math.sin(t * 6) * 0.65; cy = 0.1; cz = target.root.position.z + Math.cos(t * 6) * 0.65; }
    } else if (k.mode === 'attack') {
      cx = Math.sin(t * 5.2) * 2.2; cy = 0.85 + Math.abs(Math.sin(t * 8)) * 0.45; cz = 0.0;
    }
    catObj.position.lerp(tmpV.set(cx, cy, cz), 0.16);
    catObj.rotation.y = isCashier ? 0 : Math.sin(t * 3) * 0.5;
  }

  // Emak Razia march
  if (emakObj) {
    if (now < emakRaziaUntil) {
      emakObj.visible = true;
      emakObj.position.x = Math.sin(t * 2.1) * 3.8;
      emakObj.position.y = Math.abs(Math.sin(t * 8)) * 0.12;
      emakObj.rotation.y = Math.cos(t * 2.1) > 0 ? Math.PI / 2 : -Math.PI / 2;
    } else {
      emakObj.visible = false;
    }
  }

  // Sound Horeg / Tahu Bulat pickup drive-by
  if (truckObj) {
    if (now < soundHoregUntil) {
      truckObj.visible = true;
      const p = 1 - (soundHoregUntil - now) / 7500;
      truckObj.position.x = -9.5 + p * 19.0;
      truckObj.position.y = Math.abs(Math.sin(t * 22)) * 0.05;
    } else {
      truckObj.visible = false;
    }
  }

  // Catur table flip!
  if (caturBoardObj) {
    if (now < caturFlipUntil) {
      caturBoardObj.position.y = 0.73 + Math.sin(((caturFlipUntil - now) / 2200) * Math.PI) * 1.4;
      caturBoardObj.rotation.x += dt * 7;
      caturBoardObj.rotation.z += dt * 5;
    } else {
      caturBoardObj.position.set(-3.55, 0.73, 0.75);
      caturBoardObj.rotation.set(0, 0, 0);
    }
  }

  // Tumpeng giant drop
  if (tumpengObj) {
    tumpengObj.visible = now < tumpengUntil;
    if (tumpengObj.visible) tumpengObj.rotation.y += dt * 0.8;
  }

  // Rain drop fall
  if (rainGroup && rainGroup.visible) {
    const pos = rainGroup.children[0].geometry.attributes.position;
    for (let i = 0; i < pos.count; i += 1) {
      let y = pos.getY(i) - dt * 6.8;
      if (y < 0) y = 5.8;
      pos.setY(i, y);
    }
    pos.needsUpdate = true;
  }

  // Pengamen wobble
  if (pengamenObj && pengamenObj.visible) {
    pengamenObj.rotation.z = Math.sin(t * 6) * 0.1;
  }

  // v2 Street & Shift Cameos animations
  if (pocongObj && pocongObj.visible) {
    pocongObj.position.y = Math.abs(Math.sin(t * 5.2)) * 0.58;
    pocongObj.position.x = 2.8 + Math.sin(t * 0.8) * 0.55;
  }
  if (kuntiObj && kuntiObj.visible) {
    kuntiObj.position.y = 0.55 + Math.sin(t * 2.4) * 0.25;
    kuntiObj.rotation.y = Math.sin(t * 1.1) * 0.35;
  }
  if (ojolObj && ojolObj.visible && motorObj) {
    const x = Math.sin(t * 0.7) * 3.8;
    motorObj.position.set(x, 0, 3.9);
    ojolObj.position.set(x - 0.15, 0.35, 3.85);
    motorObj.rotation.y = Math.cos(t * 0.7) > 0 ? 0 : Math.PI;
  }
  if (hansipObj && hansipObj.visible) {
    const x = Math.sin(t * 0.95) * 4.2;
    hansipObj.position.set(x, 0, 3.65);
    hansipObj.rotation.y = Math.cos(t * 0.95) > 0 ? Math.PI / 2 : -Math.PI / 2;
  }

  renderer.render(scene, camera);
}

initAssets().catch((err) => {
  console.error('Failed to init Warkop Chaos 3D:', err);
  showToast('Gagal memuat aset 3D: ' + err.message, 'warn');
});
requestAnimationFrame(animate);
