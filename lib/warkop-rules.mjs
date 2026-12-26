/**
 * Warkop Chaos 3D — Domain Rules
 * Comment command parser, gift classifier, and speech sanitizer.
 */

export function sanitizeSpeechText(text = '', maxLen = 140) {
  let out = String(text || '');
  // Strip URLs
  out = out.replace(/https?:\/\/\S+/gi, '');
  // Strip control characters and most emoji/pictograph ranges
  out = out.replace(/[\u0000-\u001F\u007F]/g, ' ');
  out = out.replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE0F}]/gu, '');
  out = out.replace(/\s+/g, ' ').trim();
  if (out.length > maxLen) {
    out = out.slice(0, maxLen).trim();
  }
  return out;
}

export function normalizeCommentText(text = '') {
  return String(text || '')
    .toLowerCase()
    .replace(/[\u0000-\u001F\u007F]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export const MENU_PRICES = {
  kopi: 5000,
  indomie: 12000,
  esteh: 4000,
  gorengan: 3000,
  nambah: 3000,
};

const COMMAND_PATTERNS = [
  // Counter commands for random events & mini-games first so they feel ultra-responsive
  { command: 'bayar', regex: /\b(bayar|lunas|nih\s*2000|parkir|dua\s*ribu|2000)\b/i },
  { command: 'maaf', regex: /\b(maaf|maap|belum\s*ada|ga\s*ada|gak\s*ada|skip|mohon\s*maaf)\b/i },
  { command: 'ambil', regex: /\b(ambil|rebut|sikat|gorengan\s*emas)\b/i },
  { command: 'aduk', regex: /\b(aduk|cepet|masak\s*cepat)\b/i },
  { command: 'racik', regex: /\b(racik|random|gacha|terserah|aneh|eksperimen)\b/i },
  { command: 'jodoh', regex: /\b(jodoh|cari\s*jodoh|cari\s*pacar|kencan|candlelight)\b/i },

  // Signature Warkop Chaos comedy commands
  { command: 'utang', regex: /\b(utang|hutang|kasbon|ngutang|kabur|bon)\b/i },
  { command: 'ngaku', regex: /\b(ngaku|jujur|makan\s*3|bayar\s*1|bakwan\s*1)\b/i },
  { command: 'wifi', regex: /\b(wifi|wi-fi|lemot|password|pw|sinyal|hotspot)\b/i },
  { command: 'mabar', regex: /\b(mabar|pushrank|push\s*rank|lag|epic|mythic|ml|ff|rank)\b/i },
  { command: 'catur', regex: /\b(catur|skak|skakmat|chess|papan)\b/i },
  { command: 'hus', regex: /\b(hus|huss|shoo|usir|pergi\s*kucing)\b/i },
  { command: 'pus', regex: /\b(pus|puss|mpus|meong|kucing|oyen|oren|psps)\b/i },
  { command: 'curhat', regex: /\b(curhat|galau|jomblo|sedih|patah\s*hati|nangis|capek|rindu)\b/i },
  { command: 'nyanyi', regex: /\b(nyanyi|joget|goyang|gitar|dangdut|koplo)\b/i },

  // Menu orders
  { command: 'indomie', regex: /\b(indomie|mie|mi\s*goreng|mi\s*kuah|telor|telur|rebus)\b/i },
  { command: 'esteh', regex: /\b(es\s*teh|esteh|teh\s*manis|teh\s*tawar|teh|susu|stmj|jahe|wedang|nutrisari)\b/i },
  { command: 'gorengan', regex: /\b(gorengan|bakwan|tahu|tempe|pisang\s*goreng|risol|bala-bala|cireng)\b/i },
  { command: 'kopi', regex: /\b(kopi|ngopi|espresso|americano|kapal\s*api|hitam|sachet)\b/i },
  { command: 'nambah', regex: /\b(nambah|lagi|tambah|double|dobel)\b/i },
];

export function parseCommentCommand(rawComment = '') {
  const normalized = normalizeCommentText(rawComment);
  const displayComment = String(rawComment || '').replace(/\s+/g, ' ').trim().slice(0, 72);

  if (!normalized) {
    return { command: 'chat', label: 'Nongkrong', displayComment: '...' };
  }

  for (const rule of COMMAND_PATTERNS) {
    if (rule.regex.test(normalized)) {
      return {
        command: rule.command,
        label: COMMAND_LABELS[rule.command] || rule.command,
        displayComment: displayComment || rule.command,
      };
    }
  }

  return {
    command: 'chat',
    label: 'Nongkrong',
    displayComment,
  };
}

export const COMMAND_LABELS = {
  kopi: 'Kopi Hitam',
  indomie: 'Indomie Telor',
  esteh: 'Es Teh / Susu',
  gorengan: 'Gorengan',
  nambah: 'Nambah Lagi',
  utang: 'Kabur Utang!',
  ngaku: 'Trik Gorengan',
  wifi: 'Tanya WiFi',
  mabar: 'Mabar Emosi',
  catur: 'Main Catur',
  pus: 'Elus Kucing',
  hus: 'Usir Kucing',
  curhat: 'Curhat Galau',
  nyanyi: 'Joget Warkop',
  bayar: 'Bayar Parkir',
  maaf: 'Maaf Mas',
  ambil: 'Rebut Tahu Emas',
  aduk: 'Aduk Indomie!',
  racik: 'Menu Gacha',
  jodoh: 'Biro Jodoh',
  chat: 'Nongkrong',
};

export const WARKOP_LEVELS = [
  { level: 1, minOmzet: 0, name: 'Warkop Merintis' },
  { level: 2, minOmzet: 100000, name: 'Warkop Ramai' },
  { level: 3, minOmzet: 300000, name: 'Warkop Sultan' },
];

export const SHIFT_DEFS = {
  sore: { id: 'sore', label: 'Sore Nongkrong', icon: '🌆' },
  galau: { id: 'galau', label: 'Galau Gerimis', icon: '🌧️' },
  keramat: { id: 'keramat', label: 'Jam Keramat', icon: '👻' },
};

export const GACHA_MENUS = [
  { name: 'Indomie Kuah Matcha', reaction: 'melayang', bubble: 'Aneh tapi kok enak?! Melayang!' },
  { name: 'Kopi Susu Sambal Terasi', reaction: 'melotot', bubble: 'PEDES PAHIT! Mata melek 3 hari!' },
  { name: 'Es Teh Panas Tanpa Es', reaction: 'melotot', bubble: 'Lah ini mah teh anget doang!' },
  { name: 'Gorengan Isi Coklat Pete', reaction: 'pingsan', bubble: 'Waduh... *pingsan kartun*' },
  { name: 'Mie Rebus Kuah Sprite', reaction: 'melayang', bubble: 'Seger bersoda! Surga dunia!' },
  { name: 'Kopi Sachet Mentah', reaction: 'pingsan', bubble: 'Kriuk... *batuk-batuk*' },
];

export function computeWarkopLevel(sessionOmzet = 0) {
  let current = WARKOP_LEVELS[0];
  for (const lv of WARKOP_LEVELS) {
    if (sessionOmzet >= lv.minOmzet) current = lv;
  }
  return current;
}

const TIER4_ROTATION = ['sound_horeg', 'emak_razia', 'kompor_meledak', 'tumpeng'];
let tier4Idx = 0;

export function resetGiftRotation() {
  tier4Idx = 0;
}

export function classifyGift(
  giftName = 'Gift',
  diamondCount = 1,
  repeatCount = 1,
  options = {},
) {
  const { hasDishwasher = false, actionOverride = null } = options;
  const diamonds = Math.max(1, Number(diamondCount) || 1);
  const repeat = Math.max(1, Number(repeatCount) || 1);
  const totalCoins = Math.floor(diamonds * repeat);
  const name = String(giftName || 'Gift').trim();
  const lower = name.toLowerCase();

  if (actionOverride) {
    return {
      action: String(actionOverride),
      tier: tierForAction(String(actionOverride), totalCoins),
      totalCoins,
      giftName: name,
    };
  }

  // Tier 5: Sultan Borong Satu Warkop
  if (totalCoins >= 1000 || /\b(lion|singa|whale|paus|universe|rocket|roket)\b/i.test(lower)) {
    return { action: 'borong_sultan', tier: 5, totalCoins, giftName: name };
  }

  // Tier 4: Big chaotic spectacle
  if (totalCoins >= 200) {
    if (/\b(tahu\s*bulat|horeg|speaker|truck|money\s*gun|galaxy|car|mobil)\b/i.test(lower)) {
      return { action: 'sound_horeg', tier: 4, totalCoins, giftName: name };
    }
    if (/\b(emak|sandal|swan|confetti|daster)\b/i.test(lower)) {
      return { action: 'emak_razia', tier: 4, totalCoins, giftName: name };
    }
    if (/\b(fire|bomb|kompor|ring|cincin|crown)\b/i.test(lower)) {
      return { action: 'kompor_meledak', tier: 4, totalCoins, giftName: name };
    }
    if (/\b(tumpeng|cake|feast|castle|mahkota)\b/i.test(lower)) {
      return { action: 'tumpeng', tier: 4, totalCoins, giftName: name };
    }
    const action = TIER4_ROTATION[tier4Idx % TIER4_ROTATION.length];
    tier4Idx += 1;
    return { action, tier: 4, totalCoins, giftName: name };
  }

  // Tier 3: Kucing Oren attack or Emak Razia
  if (totalCoins >= 50) {
    if (/\b(emak|sandal|daster)\b/i.test(lower) || totalCoins >= 100) {
      return { action: 'emak_razia', tier: 3, totalCoins, giftName: name };
    }
    return { action: 'kucing_oren_attack', tier: 3, totalCoins, giftName: name };
  }

  // Tier 2: Cabai rawit, tebus cuci piring, or traktir satu meja
  if (totalCoins >= 10) {
    if (hasDishwasher && /\b(heart|love|kopi|coffee|finger|tebus)\b/i.test(lower)) {
      return { action: 'tebus_cuci_piring', tier: 2, totalCoins, giftName: name };
    }
    if (/\b(chili|cabai|pedas|donut|doughnut|donat|rawit)\b/i.test(lower)) {
      return { action: 'cabai_rawit', tier: 2, totalCoins, giftName: name };
    }
    return { action: 'traktir_meja', tier: 2, totalCoins, giftName: name };
  }

  // Tier 1 (1–9 coins): Interactive dishwasher troll / rescue, or VIP order
  if (hasDishwasher) {
    if (totalCoins >= 5 || /\b(tebus|bebas|heart|love)\b/i.test(lower)) {
      return { action: 'tebus_cuci_piring', tier: 1, totalCoins, giftName: name };
    }
    return { action: 'tambah_piring', tier: 1, totalCoins, giftName: name };
  }

  return { action: 'vip_order', tier: 1, totalCoins, giftName: name };
}

function tierForAction(action, totalCoins) {
  if (action === 'borong_sultan') return 5;
  if (['sound_horeg', 'emak_razia', 'kompor_meledak', 'tumpeng'].includes(action)) return 4;
  if (action === 'kucing_oren_attack') return 3;
  if (['cabai_rawit', 'traktir_meja'].includes(action)) return 2;
  if (['tambah_piring', 'tebus_cuci_piring', 'vip_order'].includes(action)) return 1;
  return totalCoins >= 1000 ? 5 : totalCoins >= 200 ? 4 : totalCoins >= 50 ? 3 : totalCoins >= 10 ? 2 : 1;
}

export const GIFT_PRESETS = [
  { id: 'vip_order', name: 'Mawar', icon: '🌹', diamonds: 1, tier: 1, label: 'VIP / +Piring' },
  { id: 'tambah_piring', name: 'TikTok', icon: '🍽️', diamonds: 2, tier: 1, label: '+3 Piring Kotor' },
  { id: 'tebus_cuci_piring', name: 'Jari Hati', icon: '🤝', diamonds: 5, tier: 1, label: 'Tebus Kasbon' },
  { id: 'cabai_rawit', name: 'Donat', icon: '🌶️', diamonds: 30, tier: 2, label: 'Cabai Rawit 10' },
  { id: 'traktir_meja', name: 'Es Krim', icon: '🍜', diamonds: 20, tier: 2, label: 'Traktir Meja' },
  { id: 'kucing_oren_attack', name: 'Corgi', icon: '🐱', diamonds: 60, tier: 3, label: 'Kucing Nyolong' },
  { id: 'emak_razia', name: 'Sandal', icon: '🩴', diamonds: 150, tier: 3, label: 'Emak Razia!' },
  { id: 'sound_horeg', name: 'Tahu Bulat', icon: '🔊', diamonds: 299, tier: 4, label: 'Sound Horeg!' },
  { id: 'kompor_meledak', name: 'Cincin', icon: '💥', diamonds: 300, tier: 4, label: 'Kompor Meledak' },
  { id: 'tumpeng', name: 'Tumpeng', icon: '🍚', diamonds: 400, tier: 4, label: 'Tumpeng Raksasa' },
  { id: 'borong_sultan', name: 'Singa', icon: '🦁', diamonds: 1500, tier: 5, label: 'Borong Warkop!' },
];
