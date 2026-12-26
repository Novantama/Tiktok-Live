const RANDOM_NAMES = [
  'Budi', 'Siti', 'Joko', 'Ayu', 'Rizky', 'Dina', 'Agus', 'Putri',
  'Eko', 'Nadia', 'Hendra', 'Rani', 'Dimas', 'Tari', 'Wahyu', 'Lina',
];

const CMD_PRESETS = [
  ['kopi', '☕ Kopi'],
  ['indomie telor', '🍜 Indomie'],
  ['es teh', '🧋 Es Teh'],
  ['gorengan', '🥟 Gorengan'],
  ['nambah', '➕ Nambah'],
  ['racik', '🎲 Gacha Racik'],
  ['jodoh', '💘 Biro Jodoh'],
  ['utang', '🏃 Utang/Kabur'],
  ['ngaku', '🤞 Ngaku (Bakwan)'],
  ['wifi', '📶 WiFi Lemot'],
  ['mabar', '📱 Mabar Lag'],
  ['catur', '♟️ Catur'],
  ['pus', '🐱 Pus (Manja)'],
  ['hus', '😾 Hus (Kejar)'],
  ['curhat', '🌧️ Curhat'],
  ['nyanyi', '🕺 Joget'],
  ['bayar', '🦺 Bayar Parkir'],
  ['maaf', '🎸 Maaf Mas'],
  ['ambil', '🥟 Ambil Tahu'],
  ['aduk', '🥄 Aduk Mie'],
];

const GIFT_PRESETS = [
  { id: 'vip_order', name: 'Mawar', diamonds: 1, label: '🌹 VIP' },
  { id: 'tambah_piring', name: 'TikTok', diamonds: 2, label: '🍽️ +3 Piring' },
  { id: 'tebus_cuci_piring', name: 'Jari Hati', diamonds: 5, label: '🤝 Tebus' },
  { id: 'traktir_meja', name: 'Es Krim', diamonds: 20, label: '🍜 Traktir Meja' },
  { id: 'cabai_rawit', name: 'Donat', diamonds: 30, label: '🌶️ Cabai Rawit' },
  { id: 'kucing_oren_attack', name: 'Corgi', diamonds: 60, label: '🐱 Kucing Attack' },
  { id: 'emak_razia', name: 'Sandal', diamonds: 150, label: '🩴 Emak Razia' },
  { id: 'sound_horeg', name: 'Tahu Bulat', diamonds: 299, label: '🔊 Sound Horeg' },
  { id: 'kompor_meledak', name: 'Cincin', diamonds: 300, label: '💥 Kompor Meledak' },
  { id: 'tumpeng', name: 'Tumpeng', diamonds: 400, label: '🍚 Tumpeng' },
  { id: 'borong_sultan', name: 'Singa', diamonds: 1500, label: '🦁 Borong Sultan!' },
];

const $ = (id) => document.getElementById(id);

async function postJson(url, body = {}) {
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  return res.json();
}

function getSimUser() {
  const custom = $('sim-name').value.trim();
  const nickname = custom || RANDOM_NAMES[Math.floor(Math.random() * RANDOM_NAMES.length)];
  const userId = nickname.toLowerCase().replace(/[^a-z0-9]/g, '') || 'warga';
  return { userId, nickname };
}

function renderTikTokStatus(s) {
  if (!s) return;
  const el = $('tt-status');
  el.textContent = `${s.statusText || 'Belum terhubung'}${s.viewerCount ? ` • ${s.viewerCount} penonton` : ''}${s.lastError ? ` • Err: ${s.lastError}` : ''}`;
  if (s.uniqueId && !$('tt-username').value) {
    $('tt-username').value = s.uniqueId;
  }
}

function renderTtsStatus(t) {
  if (!t) return;
  $('tts-mode').value = t.mode || 'smart';
  $('tts-status').textContent = `Mode: ${t.mode} • Key: ${t.hasApiKey ? t.maskedApiKey : 'Belum ada'} • Hits EL: ${t.stats?.elevenLabsHits || 0} / Gratis: ${t.stats?.freeHits || 0}${t.lastError ? ` • Err: ${t.lastError}` : ''}`;
}

async function loadState() {
  const res = await fetch('/api/state');
  const data = await res.json();
  if (data.config) {
    $('wk-title').value = data.config.bannerTitle || '';
    $('wk-subtitle').value = data.config.bannerSubtitle || '';
    $('wk-random').checked = Boolean(data.config.randomEventsEnabled);
  }
  renderTikTokStatus(data.tiktok);
  renderTtsStatus(data.tts);
}

// Render command buttons
const cmdBox = $('sim-cmd-buttons');
for (const [cmd, label] of CMD_PRESETS) {
  const btn = document.createElement('button');
  btn.className = 'btn btn-sm';
  btn.textContent = label;
  btn.addEventListener('click', () => {
    const pickRandom = Math.random() < 0.7;
    const u = pickRandom
      ? { nickname: RANDOM_NAMES[Math.floor(Math.random() * RANDOM_NAMES.length)] }
      : getSimUser();
    u.userId = u.nickname.toLowerCase().replace(/[^a-z0-9]/g, '');
    postJson('/api/sim/comment', { ...u, comment: cmd });
  });
  cmdBox.appendChild(btn);
}

// Render gift buttons
const giftBox = $('sim-gift-buttons');
for (const g of GIFT_PRESETS) {
  const btn = document.createElement('button');
  btn.className = g.id === 'borong_sultan' ? 'btn btn-primary btn-sm' : 'btn btn-sm';
  btn.textContent = `${g.label} (${g.diamonds})`;
  btn.addEventListener('click', () => {
    const u = getSimUser();
    postJson('/api/sim/gift', {
      ...u,
      giftName: g.name,
      diamondCount: g.diamonds,
      repeatCount: 1,
      actionOverride: g.id,
    });
  });
  giftBox.appendChild(btn);
}

// Event buttons
$('sim-event-buttons').addEventListener('click', (e) => {
  const btn = e.target.closest('[data-ev]');
  if (!btn) return;
  postJson('/api/sim/event', { type: btn.dataset.ev });
});

$('sim-send-comment').addEventListener('click', () => {
  const text = $('sim-comment').value.trim();
  if (!text) return;
  postJson('/api/sim/comment', { ...getSimUser(), comment: text });
  $('sim-comment').value = '';
});

$('sim-comment').addEventListener('keydown', (e) => {
  if (e.key === 'Enter' && !e.isComposing) $('sim-send-comment').click();
});

$('sim-like-btn').addEventListener('click', () => postJson('/api/sim/like', { likeCount: 100 }));
$('sim-follow-btn').addEventListener('click', () => postJson('/api/sim/follow', getSimUser()));

// v2 Progression, Shift, Mini-Game, Cameo & Streak controls
document.querySelectorAll('[data-level]').forEach((btn) => {
  btn.addEventListener('click', () => postJson('/api/sim/level', { level: Number(btn.dataset.level) }));
});
document.querySelectorAll('[data-shift]').forEach((btn) => {
  btn.addEventListener('click', () => postJson('/api/sim/shift', { shift: btn.dataset.shift }));
});
document.querySelectorAll('[data-mg]').forEach((btn) => {
  btn.addEventListener('click', () => postJson('/api/sim/minigame', { type: btn.dataset.mg }));
});
document.querySelectorAll('[data-cameo]').forEach((btn) => {
  btn.addEventListener('click', () => postJson('/api/sim/cameo', { type: btn.dataset.cameo }));
});
document.querySelectorAll('[data-streak]').forEach((btn) => {
  btn.addEventListener('click', () => postJson('/api/sim/streak', { ...getSimUser(), sessions: Number(btn.dataset.streak) }));
});
$('sim-racik-btn')?.addEventListener('click', () => postJson('/api/sim/comment', { ...getSimUser(), comment: 'racik' }));
$('sim-jodoh-btn')?.addEventListener('click', async () => {
  await postJson('/api/sim/comment', { userId: 'dina', nickname: 'Dina', comment: 'jodoh' });
  await postJson('/api/sim/comment', { userId: 'rizky', nickname: 'Rizky', comment: 'jodoh' });
});

$('tt-connect').addEventListener('click', async () => {
  const s = await postJson('/api/tiktok/connect', { uniqueId: $('tt-username').value });
  renderTikTokStatus(s);
});
$('tt-disconnect').addEventListener('click', async () => {
  const s = await postJson('/api/tiktok/disconnect', {});
  renderTikTokStatus(s);
});

$('wk-save').addEventListener('click', () => {
  postJson('/api/warkop/config', {
    bannerTitle: $('wk-title').value,
    bannerSubtitle: $('wk-subtitle').value,
    randomEventsEnabled: $('wk-random').checked,
  });
});
$('wk-reset').addEventListener('click', () => postJson('/api/sim/reset', {}));

$('tts-save').addEventListener('click', async () => {
  const payload = { mode: $('tts-mode').value };
  const key = $('tts-key').value.trim();
  if (key) payload.elevenLabsApiKey = key;
  const t = await postJson('/api/tts/config', payload);
  $('tts-key').value = '';
  renderTtsStatus(t);
});

$('tts-test').addEventListener('click', async () => {
  const res = await postJson('/api/tts/speak', {
    text: 'Siap bos, kopi hitam ngebul di Warkop Chaos!',
    force: true,
  });
  if (res?.audioUrl) {
    const a = new Audio(res.audioUrl);
    a.play().catch(() => {});
  }
});

// Auto-demo crowd generator
let demoTimer = null;
$('sim-demo-btn').addEventListener('click', () => {
  if (demoTimer) {
    clearInterval(demoTimer);
    demoTimer = null;
    $('sim-demo-btn').textContent = '▶️ Auto-Demo Ramai';
    return;
  }
  $('sim-demo-btn').textContent = '⏹ Stop Auto-Demo';
  const pool = ['kopi', 'indomie telor', 'gorengan', 'es teh', 'wifi', 'mabar', 'catur', 'pus', 'curhat galau banget nih', 'ngaku', 'utang', 'nyanyi'];
  const tick = () => {
    const name = RANDOM_NAMES[Math.floor(Math.random() * RANDOM_NAMES.length)];
    const comment = pool[Math.floor(Math.random() * pool.length)];
    postJson('/api/sim/comment', {
      userId: name.toLowerCase(),
      nickname: name,
      comment,
    });
  };
  tick();
  demoTimer = setInterval(tick, 1800);
});

// Live SSE status updates
const es = new EventSource('/events');
es.addEventListener('tiktok_status', (e) => {
  try { renderTikTokStatus(JSON.parse(e.data)); } catch { /* ignore */ }
});

loadState().catch(() => {});
