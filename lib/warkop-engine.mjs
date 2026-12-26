import fs from 'node:fs';
import path from 'node:path';
import {
  GACHA_MENUS,
  MENU_PRICES,
  SHIFT_DEFS,
  WARKOP_LEVELS,
  classifyGift,
  computeWarkopLevel,
  parseCommentCommand,
  sanitizeSpeechText,
} from './warkop-rules.mjs';

const MAIN_SEAT_COUNT = 12;
const CHESS_SEAT_COUNT = 2;
const MAX_WAIT_QUEUE = 8;
const LIKE_BOOST_TARGET = 300;
const DISHWASHER_BASE_MS = 30000;
const DISHWASHER_EXTRA_MS = 8000;
const CHASE_DURATION_MS = 2800;
const CHESS_MATCH_MS = 5500;
const BYARPET_MS = 5000;
const HUJAN_BOCOR_MS = 12000;
const PARKIR_WINDOW_MS = 8000;
const SULTAN_DURATION_MS = 60000;
const SPEED_BOOST_MS = 10000;
const TAHU_EMAS_MS = 10000;
const MASAK_ROMBONGAN_MS = 15000;
const MASAK_ROMBONGAN_TARGET = 10;
const JODOH_MATCH_MS = 14000;
const CAMEO_DURATION_MS = 10500;
const SHIFT_ROTATE_MS = 35 * 60 * 1000;
const SHIFT_ORDER = ['sore', 'galau', 'keramat'];

const SHIRT_PALETTE = [
  '#3b82f6', '#ef4444', '#10b981', '#f59e0b',
  '#8b5cf6', '#ec4899', '#06b6d4', '#f97316',
  '#84cc16', '#14b8a6', '#e11d48', '#6366f1',
];

const SKIN_PALETTE = ['#f4c9a3', '#e8b48a', '#d99e73', '#f7d5b5'];

const RANDOM_EVENT_POOL = ['tukang_parkir', 'pengamen', 'byarpet', 'hujan_bocor'];

function cleanUser(raw = {}) {
  const userId = String(raw.userId || raw.uniqueId || raw.nickname || 'warga')
    .toLowerCase()
    .replace(/[^a-z0-9._-]/g, '')
    .slice(0, 32) || 'warga';
  const nickname = String(raw.nickname || raw.uniqueId || 'Warga')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 18) || 'Warga';
  const avatarUrl = typeof raw.avatarUrl === 'string' && /^https?:\/\//i.test(raw.avatarUrl)
    ? raw.avatarUrl
    : '';
  return { userId, nickname, avatarUrl };
}

function hashColor(str, palette) {
  let h = 0;
  for (let i = 0; i < str.length; i += 1) {
    h = ((h << 5) - h + str.charCodeAt(i)) | 0;
  }
  return palette[Math.abs(h) % palette.length];
}

export function createWarkopEngine({
  recordsPath = path.resolve(process.cwd(), '.warkop-records.json'),
  onEmit = () => {},
  rng = Math.random,
  nowFn = Date.now,
  timersEnabled = true,
} = {}) {
  const config = {
    bannerTitle: 'WARKOP CHAOS 24 JAM',
    bannerSubtitle: 'UTANG DIKEJAR SAPU • KOPI & INDOMIE',
    randomEventsEnabled: true,
    demoCrowdEnabled: false,
  };

  let records = {
    omzet: 0,
    totalServed: 0,
    kasbonLeaderboard: {}, // userId -> { userId, nickname, avatarUrl, kasbonCount }
    sultanLeaderboard: {}, // userId -> { userId, nickname, avatarUrl, totalCoins }
    loyalty: {}, // userId -> { sessions, lastSessionId, accessory }
    topBuronan: null,
    topSultan: null,
  };

  const sessionId = `s_${nowFn()}_${Math.floor(rng() * 100000)}`;
  let sessionOmzet = 0;
  let warkopLevel = 1;
  let shift = 'sore';
  let chaosMeter = 10;
  let activeMiniGame = null; // { type: 'tahu_emas'|'masak_rombongan', startedAt, endsAt, contenders?, progress?, target? }
  let activeCameo = null; // { type: 'ojol'|'hansip'|'pocong'|'kunti', startedAt, endsAt }
  let jodohMatch = null; // { seatA, seatB, nameA, nameB, startedAt, endsAt }
  let shiftTimer = null;
  let cameoLoopTimer = null;
  let cameoIdx = 0;
  let likeMiniGameBuffer = 0;

  const customers = new Map(); // userId -> customer object
  const timers = new Set();
  let likeCounter = 0;
  let speedBoostUntil = 0;
  let sultan = null; // { userId, nickname, avatarUrl, endsAt }
  let activeChase = null; // { targetUserId, reason, startedAt, endsAt }
  let activeRandomEvent = null; // { type, startedAt, endsAt, targetUserId?, maafCount?, paid? }
  let chessMatch = null; // { seatA, seatB, startedAt, endsAt }
  let kucingOren = {
    mode: 'roam', // roam | cashier | lap | chase | attack | burp
    targetUserId: null,
    until: 0,
  };
  let masWarkop = {
    mode: 'cook', // cook | deliver | chase | comfort | bucket | salute | hide
    targetUserId: null,
    until: 0,
  };
  let randomEventLoopTimer = null;
  let randomEventIdx = 0;
  let totalComments = 0;
  let totalGifts = 0;
  let totalLikes = 0;

  function safeTimeout(fn, ms) {
    if (!timersEnabled) return null;
    const t = setTimeout(() => {
      timers.delete(t);
      fn();
    }, ms);
    t.unref?.();
    timers.add(t);
    return t;
  }

  function clearAllTimers() {
    for (const t of timers) clearTimeout(t);
    timers.clear();
    if (randomEventLoopTimer) {
      clearTimeout(randomEventLoopTimer);
      randomEventLoopTimer = null;
    }
    if (shiftTimer) {
      clearTimeout(shiftTimer);
      shiftTimer = null;
    }
    if (cameoLoopTimer) {
      clearTimeout(cameoLoopTimer);
      cameoLoopTimer = null;
    }
  }

  function loadRecords() {
    try {
      if (fs.existsSync(recordsPath)) {
        const parsed = JSON.parse(fs.readFileSync(recordsPath, 'utf8'));
        if (parsed && typeof parsed === 'object') {
          records = {
            omzet: Number(parsed.omzet) || 0,
            totalServed: Number(parsed.totalServed) || 0,
            kasbonLeaderboard: parsed.kasbonLeaderboard && typeof parsed.kasbonLeaderboard === 'object'
              ? parsed.kasbonLeaderboard
              : {},
            sultanLeaderboard: parsed.sultanLeaderboard && typeof parsed.sultanLeaderboard === 'object'
              ? parsed.sultanLeaderboard
              : {},
            loyalty: parsed.loyalty && typeof parsed.loyalty === 'object'
              ? parsed.loyalty
              : {},
            topBuronan: parsed.topBuronan || null,
            topSultan: parsed.topSultan || null,
          };
        }
      }
    } catch {
      // Keep defaults on unreadable file
    }
  }

  function accessoryForSessions(sessions) {
    if (sessions >= 4) return 'gitar';
    if (sessions === 3) return 'kacamata';
    if (sessions === 2) return 'peci';
    return null;
  }

  function touchLoyalty(userId) {
    const prev = records.loyalty[userId] || { sessions: 0, lastSessionId: null, accessory: null };
    if (prev.lastSessionId !== sessionId) {
      prev.sessions += 1;
      prev.lastSessionId = sessionId;
      prev.accessory = accessoryForSessions(prev.sessions);
      records.loyalty[userId] = prev;
      persistRecords();
    }
    return prev;
  }

  function boostLoyalty(rawUser = {}, targetSessions = 3) {
    const cust = ensureCustomer(rawUser);
    const sessions = Math.max(1, Math.min(20, Math.floor(Number(targetSessions) || 1)));
    const accessory = accessoryForSessions(sessions);
    records.loyalty[cust.userId] = { sessions, lastSessionId: sessionId, accessory };
    cust.visitStreak = sessions;
    cust.accessory = accessory;
    persistRecords();
    emitToast(`🎫 Kupon ${cust.nickname}: ${sessions}x kunjungan (${accessory || 'Standar'})!`, 'success');
    emitSnapshot();
    return { userId: cust.userId, sessions, accessory };
  }

  function addSessionOmzet(amount) {
    const delta = Math.max(0, Math.floor(Number(amount) || 0));
    records.omzet += delta;
    sessionOmzet += delta;
    const nextLv = computeWarkopLevel(sessionOmzet);
    if (nextLv.level > warkopLevel) {
      warkopLevel = nextLv.level;
      emit('action', { type: 'level_up', level: warkopLevel, name: nextLv.name });
      emitVoice('v_naik_kelas', `Mantap! Warkop naik kelas jadi ${nextLv.name}!`);
      emitToast(`🏆 NAIK KELAS Lv.${warkopLevel}: ${nextLv.name}!`, 'sultan');
    }
    persistRecords();
  }

  function setLevel(level = 1) {
    const target = WARKOP_LEVELS.find((l) => l.level === Number(level)) || WARKOP_LEVELS[0];
    warkopLevel = target.level;
    sessionOmzet = Math.max(target.minOmzet, sessionOmzet);
    if (target.level === 1) sessionOmzet = 0;
    else sessionOmzet = target.minOmzet;
    emit('action', { type: 'level_up', level: warkopLevel, name: target.name });
    emitToast(`🏆 Level set ke Lv.${warkopLevel}: ${target.name}`, 'sultan');
    emitSnapshot();
    return { level: warkopLevel, name: target.name, sessionOmzet };
  }

  function setShift(nextShift = 'sore') {
    if (!SHIFT_DEFS[nextShift]) return null;
    shift = nextShift;
    const def = SHIFT_DEFS[shift];
    emit('action', { type: 'shift_change', shift, label: def.label, icon: def.icon });
    emitToast(`${def.icon} Shift berubah: ${def.label}`, 'info');
    emitSnapshot();
    return def;
  }

  function bumpChaos(amount) {
    chaosMeter = Math.max(0, Math.min(100, chaosMeter + amount));
  }

  function persistRecords() {
    try {
      fs.mkdirSync(path.dirname(recordsPath), { recursive: true });
      fs.writeFileSync(recordsPath, JSON.stringify(records, null, 2), 'utf8');
    } catch {
      // Non-fatal in read-only environments
    }
  }

  function recalcLeaders() {
    const buronanList = Object.values(records.kasbonLeaderboard);
    buronanList.sort((a, b) => b.kasbonCount - a.kasbonCount);
    records.topBuronan = buronanList[0] || null;

    const sultanList = Object.values(records.sultanLeaderboard);
    sultanList.sort((a, b) => b.totalCoins - a.totalCoins);
    records.topSultan = sultanList[0] || null;
  }

  function recordKasbon(user, delta = 1) {
    const prev = records.kasbonLeaderboard[user.userId] || {
      userId: user.userId,
      nickname: user.nickname,
      avatarUrl: user.avatarUrl,
      kasbonCount: 0,
    };
    prev.nickname = user.nickname;
    if (user.avatarUrl) prev.avatarUrl = user.avatarUrl;
    prev.kasbonCount += delta;
    records.kasbonLeaderboard[user.userId] = prev;
    recalcLeaders();
    persistRecords();
    emit('records_update', {
      topBuronan: records.topBuronan,
      topSultan: records.topSultan,
      omzet: records.omzet,
    });
  }

  function recordSultanCoins(user, coins) {
    const prev = records.sultanLeaderboard[user.userId] || {
      userId: user.userId,
      nickname: user.nickname,
      avatarUrl: user.avatarUrl,
      totalCoins: 0,
    };
    prev.nickname = user.nickname;
    if (user.avatarUrl) prev.avatarUrl = user.avatarUrl;
    prev.totalCoins += coins;
    records.sultanLeaderboard[user.userId] = prev;
    recalcLeaders();
    persistRecords();
    emit('records_update', {
      topBuronan: records.topBuronan,
      topSultan: records.topSultan,
      omzet: records.omzet,
    });
  }

  function emit(type, payload) {
    onEmit(type, payload);
  }

  function emitVoice(cueId, dynamicText = '') {
    emit('voice_cue', { cueId, dynamicText: sanitizeSpeechText(dynamicText, 120), at: nowFn() });
  }

  function emitToast(text, tone = 'info') {
    emit('toast', { text, tone, at: nowFn() });
  }

  function emitBubble(userId, nickname, text, style = 'chat') {
    const cleanText = String(text || '').trim().slice(0, 64);
    if (!cleanText) return;
    emit('bubble', { userId, nickname, text: cleanText, style, ttlMs: 2600, at: nowFn() });
  }

  function getActiveDishwashers() {
    const now = nowFn();
    return [...customers.values()].filter((c) => c.state === 'dishwasher' && c.dishEndAt > now);
  }

  function getSeatedCustomers() {
    return [...customers.values()].filter((c) => c.seatType === 'main' && c.state !== 'dishwasher' && c.state !== 'fleeing');
  }

  function findFreeMainSeat() {
    const used = new Set();
    for (const c of customers.values()) {
      if (c.seatType === 'main' && c.seatIndex !== null) used.add(c.seatIndex);
    }
    for (let i = 0; i < MAIN_SEAT_COUNT; i += 1) {
      if (!used.has(i)) return i;
    }
    return -1;
  }

  function findFreeChessSeat() {
    const used = new Set();
    for (const c of customers.values()) {
      if ((c.seatType === 'chess' || c.seatType === 'jodoh') && c.seatIndex !== null) {
        used.add(c.seatIndex);
      }
    }
    for (let i = 0; i < CHESS_SEAT_COUNT; i += 1) {
      if (!used.has(i)) return i;
    }
    return -1;
  }

  function ensureCustomer(rawUser, { preferSeatType = 'main' } = {}) {
    const user = cleanUser(rawUser);
    let cust = customers.get(user.userId);
    const now = nowFn();

    if (cust) {
      cust.nickname = user.nickname;
      if (user.avatarUrl) cust.avatarUrl = user.avatarUrl;
      cust.lastActiveAt = now;
      if (preferSeatType === 'main' && cust.seatType === 'queue') {
        const free = findFreeMainSeat();
        if (free >= 0) {
          cust.seatType = 'main';
          cust.seatIndex = free;
        }
      }
      return cust;
    }

    let seatType = 'main';
    let seatIndex = findFreeMainSeat();

    if (preferSeatType === 'chess' || preferSeatType === 'jodoh') {
      const freeChess = findFreeChessSeat();
      if (freeChess >= 0) {
        seatType = preferSeatType;
        seatIndex = freeChess;
      }
    }

    if (seatType === 'main' && seatIndex < 0) {
      // Rotate out the oldest idle main-table customer
      const candidates = [...customers.values()]
        .filter((c) => c.seatType === 'main' && c.state === 'seated' && c.userId !== sultan?.userId)
        .sort((a, b) => a.lastActiveAt - b.lastActiveAt);
      if (candidates.length > 0) {
        const evicted = candidates[0];
        seatIndex = evicted.seatIndex;
        customers.delete(evicted.userId);
      } else {
        // Put in standing queue outside (reuse evicted slot or pick first free queue index)
        const queued = [...customers.values()].filter((c) => c.seatType === 'queue');
        let qSlot = 0;
        if (queued.length >= MAX_WAIT_QUEUE) {
          const oldestQ = queued.sort((a, b) => a.lastActiveAt - b.lastActiveAt)[0];
          qSlot = oldestQ ? oldestQ.seatIndex : 0;
          if (oldestQ) customers.delete(oldestQ.userId);
        } else {
          const usedQ = new Set(queued.map((c) => c.seatIndex));
          for (let i = 0; i < MAX_WAIT_QUEUE; i += 1) {
            if (!usedQ.has(i)) { qSlot = i; break; }
          }
        }
        seatType = 'queue';
        seatIndex = qSlot;
      }
    }

    const loyalty = touchLoyalty(user.userId);

    cust = {
      userId: user.userId,
      nickname: user.nickname,
      avatarUrl: user.avatarUrl,
      seatType,
      seatIndex,
      state: 'seated', // seated | fleeing | dishwasher | hiding | dance | wifi | mabar | curhat | spicy | afro | melayang | melotot | pingsan | crying
      shirtColor: hashColor(user.userId, SHIRT_PALETTE),
      skinColor: hashColor(user.userId + '_s', SKIN_PALETTE),
      orders: [],
      plateCount: 0,
      hasKopi: false,
      hasIndomie: false,
      hasEsTeh: false,
      isRegular: false,
      isAfroUntil: 0,
      spicyUntil: 0,
      dishesCount: 0,
      dishEndAt: 0,
      visitStreak: loyalty.sessions,
      accessory: loyalty.accessory,
      lastActiveAt: now,
    };

    customers.set(user.userId, cust);
    return cust;
  }

  function startChaseAndDishwasher(cust, reason = 'utang') {
    const now = nowFn();
    cust.state = 'fleeing';
    cust.lastActiveAt = now;

    activeChase = {
      targetUserId: cust.userId,
      reason,
      startedAt: now,
      endsAt: now + CHASE_DURATION_MS,
    };

    // Mas Warkop chases with broom!
    masWarkop = { mode: 'chase', targetUserId: cust.userId, until: now + CHASE_DURATION_MS };

    // Kucing Oren immediately jumps to the cash register with sunglasses!
    kucingOren = { mode: 'cashier', targetUserId: null, until: now + CHASE_DURATION_MS + 1000 };

    recordKasbon({ userId: cust.userId, nickname: cust.nickname, avatarUrl: cust.avatarUrl }, 1);

    emit('action', {
      type: reason === 'ngaku' ? 'ngaku_caught' : 'utang_chase',
      userId: cust.userId,
      nickname: cust.nickname,
      durationMs: CHASE_DURATION_MS,
      kucingCashier: true,
    });
    emitBubble(
      cust.userId,
      cust.nickname,
      reason === 'ngaku' ? 'Aduh ketahuan makan 3!' : 'KABUUR! Kasbon dulu!',
      'alert',
    );
    emitVoice(reason === 'ngaku' ? 'v_ngaku_ketahuan' : 'v_utang_kejar', `${cust.nickname} jangan kabur!`);
    emitToast(
      reason === 'ngaku'
        ? `🚨 ${cust.nickname} ketahuan ngaku 1 bakwan! Dikejar sapu!`
        : `🧹 ${cust.nickname} kabur utang! Kucing Oren jaga kasir!`,
      'warn',
    );

    const finalizeCapture = () => {
      const target = customers.get(cust.userId);
      if (!target) return;
      const tNow = nowFn();
      target.state = 'dishwasher';
      target.seatType = 'sink';
      target.seatIndex = 0;
      target.dishesCount = Math.max(target.dishesCount, 5);
      target.dishEndAt = tNow + DISHWASHER_BASE_MS;

      if (activeChase?.targetUserId === cust.userId) activeChase = null;
      if (masWarkop.targetUserId === cust.userId) {
        masWarkop = { mode: 'cook', targetUserId: null, until: 0 };
      }
      if (kucingOren.mode === 'cashier') {
        kucingOren = { mode: 'roam', targetUserId: null, until: 0 };
      }

      emit('action', {
        type: 'sent_to_dishwasher',
        userId: target.userId,
        nickname: target.nickname,
        dishesCount: target.dishesCount,
        dishEndAt: target.dishEndAt,
      });
      emitVoice('v_kasbon_kena', `${target.nickname} kena! Sana cuci piring dulu!`);
      emitToast(`🧽 ${target.nickname} dihukum cuci piring 30 dtk!`, 'info');
      emitSnapshot();

      safeTimeout(() => finishDishwasherIfExpired(target.userId), DISHWASHER_BASE_MS + 100);
    };

    if (timersEnabled) {
      safeTimeout(finalizeCapture, CHASE_DURATION_MS);
    }
    return { finalizeCapture };
  }

  function finishDishwasherIfExpired(userId) {
    const target = customers.get(userId);
    if (!target || target.state !== 'dishwasher') return;
    if (nowFn() >= target.dishEndAt) {
      freeDishwasher(target, 'selesai');
    }
  }

  function freeDishwasher(target, reason = 'selesai', helperName = '') {
    target.state = 'seated';
    target.dishesCount = 0;
    target.dishEndAt = 0;
    const free = findFreeMainSeat();
    if (free >= 0) {
      target.seatType = 'main';
      target.seatIndex = free;
    } else {
      target.seatType = 'queue';
      target.seatIndex = 0;
    }
    emit('action', {
      type: 'dishwasher_freed',
      userId: target.userId,
      nickname: target.nickname,
      reason,
      helperName,
    });
    if (reason === 'tebus') {
      emitToast(`🤝 ${helperName} menebus ${target.nickname} dari cuci piring!`, 'success');
      emitBubble(target.userId, target.nickname, `Makasih ${helperName}!`, 'happy');
    } else if (reason === 'borong') {
      emitBubble(target.userId, target.nickname, 'MERDEKA! Terima kasih Bos!', 'happy');
    } else {
      emitBubble(target.userId, target.nickname, 'Piring bersih, kapok dah!', 'chat');
    }
    emitSnapshot();
  }

  function clearAllGorenganByarpet() {
    for (const c of customers.values()) {
      c.plateCount = 0;
    }
    kucingOren = { mode: 'burp', targetUserId: null, until: nowFn() + 2600 };
    activeRandomEvent = null;
    emit('random_event', { type: 'byarpet_end', gorenganStolen: true });
    emitToast('💡 Lampu nyala! Waduh gorengan ludes dimakan Kucing Oren!', 'warn');
    emitSnapshot();
  }

  function triggerRandomEvent(type, { targetUserId = null } = {}) {
    const now = nowFn();
    if (type === 'tukang_parkir') {
      activeRandomEvent = {
        type: 'tukang_parkir',
        startedAt: now,
        endsAt: now + PARKIR_WINDOW_MS,
        paid: false,
      };
      emit('random_event', { type: 'tukang_parkir', durationMs: PARKIR_WINDOW_MS });
      emitVoice('v_parkir', 'Priiit! Parkirnya dua ribu bos!');
      emitToast("🦺 Tukang Parkir Gaib muncul! Komen 'bayar' (8 dtk)!", 'warn');
      emitSnapshot();
      safeTimeout(() => {
        if (activeRandomEvent?.type === 'tukang_parkir' && !activeRandomEvent.paid) {
          activeRandomEvent = null;
          const victim = getSeatedCustomers()[0];
          emit('random_event', { type: 'tukang_parkir_timeout', targetUserId: victim?.userId || null });
          emitToast('🦺 Gak ada yang bayar! Tukang Parkir ikut ngejar!', 'warn');
          if (victim) {
            startChaseAndDishwasher(victim, 'utang');
          }
          emitSnapshot();
        }
      }, PARKIR_WINDOW_MS);
      return activeRandomEvent;
    }

    if (type === 'pengamen') {
      activeRandomEvent = {
        type: 'pengamen',
        startedAt: now,
        endsAt: now + 22000,
        maafCount: 0,
      };
      emit('random_event', { type: 'pengamen', durationMs: 22000, maafCount: 0, needed: 2 });
      emitVoice('v_pengamen', 'Pengamen ukulele fals datang!');
      emitToast("🎸 Pengamen fals datang! Komen 'maaf' (2x) atau gift!", 'warn');
      emitSnapshot();
      safeTimeout(() => {
        if (activeRandomEvent?.type === 'pengamen') {
          activeRandomEvent = null;
          emit('random_event', { type: 'pengamen_end', reason: 'timeout' });
          emitSnapshot();
        }
      }, 22000);
      return activeRandomEvent;
    }

    if (type === 'byarpet') {
      activeRandomEvent = {
        type: 'byarpet',
        startedAt: now,
        endsAt: now + BYARPET_MS,
      };
      emit('random_event', { type: 'byarpet', durationMs: BYARPET_MS });
      emitVoice('v_byarpet', 'Waduh mati lampu! Hati-hati gorengan!');
      emitToast('⚡ BYARPET! Mati lampu 5 detik...', 'warn');
      emitSnapshot();
      safeTimeout(() => {
        if (activeRandomEvent?.type === 'byarpet') {
          clearAllGorenganByarpet();
        }
      }, BYARPET_MS);
      return activeRandomEvent;
    }

    if (type === 'hujan_bocor') {
      const seated = getSeatedCustomers();
      const victim = (targetUserId && customers.get(targetUserId))
        || (seated.length > 0 ? seated[Math.floor(rng() * seated.length)] : null);
      activeRandomEvent = {
        type: 'hujan_bocor',
        startedAt: now,
        endsAt: now + HUJAN_BOCOR_MS,
        targetUserId: victim?.userId || null,
        targetNickname: victim?.nickname || null,
      };
      masWarkop = { mode: 'bucket', targetUserId: victim?.userId || null, until: now + HUJAN_BOCOR_MS };
      emit('random_event', {
        type: 'hujan_bocor',
        durationMs: HUJAN_BOCOR_MS,
        targetUserId: victim?.userId || null,
        targetNickname: victim?.nickname || null,
      });
      emitVoice('v_hujan_bocor', 'Lho, tendanya bocor! Bentar bos tak ambilin ember!');
      if (victim) {
        emitBubble(victim.userId, victim.nickname, 'Lah kok bocor pas di kepala gue?!', 'rain');
      }
      emitToast(
        victim
          ? `🌧️ Hujan! Tenda bocor tepat di kepala ${victim.nickname}!`
          : '🌧️ Hujan deras turun di depan warkop!',
        'info',
      );
      emitSnapshot();
      safeTimeout(() => {
        if (activeRandomEvent?.type === 'hujan_bocor') {
          activeRandomEvent = null;
          if (masWarkop.mode === 'bucket') masWarkop = { mode: 'cook', targetUserId: null, until: 0 };
          emit('random_event', { type: 'hujan_bocor_end' });
          emitSnapshot();
        }
      }, HUJAN_BOCOR_MS);
      return activeRandomEvent;
    }

    return null;
  }

  function resolveMiniGame() {
    if (!activeMiniGame) return null;
    const mg = activeMiniGame;
    activeMiniGame = null;
    if (mg.type === 'tahu_emas') {
      const contenders = mg.contenders || [];
      if (contenders.length === 0) {
        emitToast('🥟 Tahu Isi Emas keburu dingin! Gak ada yang rebut!', 'info');
        emitSnapshot();
        return { resolved: true, winner: null };
      }
      const winner = contenders[Math.floor(rng() * contenders.length)];
      const winnerCust = customers.get(winner.userId);
      if (winnerCust) winnerCust.plateCount = Math.min(10, winnerCust.plateCount + 2);
      for (const c of getSeatedCustomers()) {
        if (c.userId !== winner.userId) c.state = 'crying';
      }
      safeTimeout(() => {
        for (const c of customers.values()) {
          if (c.state === 'crying') c.state = 'seated';
        }
        emitSnapshot();
      }, 3200);
      emit('action', { type: 'tahu_emas_win', userId: winner.userId, nickname: winner.nickname, durationMs: 3200 });
      emitVoice('v_tahu_emas', `${winner.nickname} menang rebutan Tahu Isi Emas!`);
      emitToast(`🥟🏆 ${winner.nickname} MENYIKAT TAHU ISI EMAS!`, 'sultan');
      emitSnapshot();
      return { resolved: true, winner };
    }
    if (mg.type === 'masak_rombongan') {
      if ((mg.progress || 0) >= (mg.target || MASAK_ROMBONGAN_TARGET)) {
        for (const s of getSeatedCustomers()) {
          s.hasIndomie = true;
          s.plateCount = Math.min(10, s.plateCount + 1);
        }
        addSessionOmzet(50000);
        emit('action', { type: 'masak_rombongan_win', durationMs: 4000 });
        emitVoice('v_masak_sukses', 'Pesanan sepuluh Indomie beres! Makan gratis!');
        emitToast('🍜✅ Pesanan 10 Indomie SUKSES! Semua dapat traktiran!', 'success');
      } else {
        emit('action', { type: 'masak_rombongan_fail', durationMs: 3500 });
        emitToast('💨 Wajan gosong! Tantangan 10 Indomie gagal!', 'warn');
      }
      emitSnapshot();
      return { resolved: true, progress: mg.progress };
    }
    return null;
  }

  function startMiniGame(type) {
    const now = nowFn();
    if (type === 'tahu_emas') {
      activeMiniGame = {
        type: 'tahu_emas',
        startedAt: now,
        endsAt: now + TAHU_EMAS_MS,
        contenders: [],
      };
      emit('action', { type: 'tahu_emas_start', durationMs: TAHU_EMAS_MS });
      emitToast("🥟 TAHU ISI EMAS! Spam komen 'tahu' / 'ambil' (10 dtk)!", 'sultan');
      emitSnapshot();
      safeTimeout(() => {
        if (activeMiniGame?.type === 'tahu_emas') resolveMiniGame();
      }, TAHU_EMAS_MS);
      return activeMiniGame;
    }
    if (type === 'masak_rombongan') {
      activeMiniGame = {
        type: 'masak_rombongan',
        startedAt: now,
        endsAt: now + MASAK_ROMBONGAN_MS,
        progress: 0,
        target: MASAK_ROMBONGAN_TARGET,
      };
      likeMiniGameBuffer = 0;
      emit('action', { type: 'masak_rombongan_start', durationMs: MASAK_ROMBONGAN_MS, target: MASAK_ROMBONGAN_TARGET });
      emitToast("🍜 Pesanan 10 Indomie! Spam 'aduk' / 'telor'!", 'warn');
      emitSnapshot();
      safeTimeout(() => {
        if (activeMiniGame?.type === 'masak_rombongan') resolveMiniGame();
      }, MASAK_ROMBONGAN_MS);
      return activeMiniGame;
    }
    return null;
  }

  function triggerCameo(type) {
    const now = nowFn();
    if (type === 'geng_kucing') {
      bumpChaos(75 - chaosMeter);
      emit('action', { type: 'geng_kucing', chaosMeter });
      emitVoice('v_kucing_pus', 'Oyen bawa pasukannya nih!');
      emitToast('🐱 Geng Kucing Oren baris rapi di depan etalase!', 'success');
      emitSnapshot();
      return { type: 'geng_kucing', chaosMeter };
    }
    if (!['ojol', 'hansip', 'pocong', 'kunti'].includes(type)) return null;
    activeCameo = {
      type,
      startedAt: now,
      endsAt: now + CAMEO_DURATION_MS,
    };
    if (type === 'hansip') {
      // Every customer who has kasbon history hides under the table!
      for (const c of customers.values()) {
        const rec = records.kasbonLeaderboard[c.userId];
        if (rec && rec.kasbonCount > 0 && c.state !== 'dishwasher') {
          c.state = 'hiding';
        }
      }
      emitVoice('v_hansip', 'Aman mas? Ronda malam dulu.');
      emitToast('🔦 Hansip Ronda lewat! Buronan kasbon sembunyi!', 'warn');
    } else if (type === 'ojol') {
      emitVoice('v_ojol', 'Ting! Orderan masuk, duluan ya mas!');
      emitToast('🛵 Abang Ojol mampir ngopi nunggu orderan...', 'info');
    } else if (type === 'pocong') {
      emitVoice('v_pocong', 'Mas, pesen Indomie satu, tapi susah duduk.');
      emitToast('👻 Mas Pocong ikut ngantre beli Indomie!', 'info');
    } else if (type === 'kunti') {
      emitVoice('v_kunti', 'Mas Warkop kira Mbak Kunti lagi curhat galau!');
      emitToast('👻 Mbak Kunti ketawa, Mas Warkop malah kasih tisu!', 'info');
    }
    emit('action', { type: `cameo_${type}`, durationMs: CAMEO_DURATION_MS });
    emitSnapshot();
    safeTimeout(() => {
      if (activeCameo?.type === type && nowFn() >= activeCameo.endsAt - 50) {
        activeCameo = null;
        if (type === 'hansip') {
          for (const c of customers.values()) {
            if (c.state === 'hiding') c.state = 'seated';
          }
        }
        emitSnapshot();
      }
    }, CAMEO_DURATION_MS);
    return activeCameo;
  }

  function handleComment(payload = {}) {
    const rawComment = String(payload.comment || payload.text || '').trim();
    const parsed = parseCommentCommand(rawComment);
    const now = nowFn();
    totalComments += 1;
    bumpChaos(4);

    // Special preference for catur / jodoh seating
    const preferSeatType = (parsed.command === 'catur' || parsed.command === 'jodoh')
      ? parsed.command
      : 'main';
    const cust = ensureCustomer(payload, { preferSeatType });

    // If mini-game Tahu Isi Emas is active, 'ambil' or 'tahu' enters contenders!
    if (activeMiniGame?.type === 'tahu_emas' && (parsed.command === 'ambil' || /\btahu\b/i.test(rawComment))) {
      const exists = activeMiniGame.contenders.some((x) => x.userId === cust.userId);
      if (!exists) activeMiniGame.contenders.push({ userId: cust.userId, nickname: cust.nickname });
      emitBubble(cust.userId, cust.nickname, 'AMBIL TAHU EMAS!!', 'alert');
      emitSnapshot();
      return { command: 'ambil', customer: cust, miniGame: 'tahu_emas' };
    }

    // If mini-game Masak Rombongan is active, 'aduk'/'indomie'/'telor' advances progress!
    if (activeMiniGame?.type === 'masak_rombongan' && (parsed.command === 'aduk' || parsed.command === 'indomie')) {
      activeMiniGame.progress = Math.min(activeMiniGame.target, activeMiniGame.progress + 1);
      const nextProgress = activeMiniGame.progress;
      emitBubble(cust.userId, cust.nickname, `Aduk (${nextProgress}/${activeMiniGame.target})!`, 'order');
      if (nextProgress >= activeMiniGame.target) {
        resolveMiniGame();
      } else {
        emitSnapshot();
      }
      return { command: 'aduk', customer: cust, progress: nextProgress };
    }

    // If customer is washing dishes, they can still talk via comic bubble!
    if (cust.state === 'dishwasher' && cust.dishEndAt > now) {
      if (parsed.command === 'maaf' && activeRandomEvent?.type === 'pengamen') {
        activeRandomEvent.maafCount = (activeRandomEvent.maafCount || 0) + 1;
        if (activeRandomEvent.maafCount >= 2) {
          activeRandomEvent = null;
          emit('random_event', { type: 'pengamen_end', reason: 'maaf' });
          emitToast('🎸 Pengamen pamit! "Oke deh bang, makasih ya!"', 'info');
        }
      }
      emitBubble(cust.userId, cust.nickname, parsed.displayComment, 'chat');
      emitSnapshot();
      return { command: parsed.command, customer: cust, busyDishwasher: true };
    }

    const cmd = parsed.command;

    // Handle random event counter commands
    if (cmd === 'bayar') {
      if (activeRandomEvent?.type === 'tukang_parkir') {
        activeRandomEvent.paid = true;
        activeRandomEvent = null;
        records.omzet += 2000;
        persistRecords();
        emit('random_event', { type: 'tukang_parkir_paid', userId: cust.userId, nickname: cust.nickname });
        emitBubble(cust.userId, cust.nickname, 'Nih dua ribu bang parkir!', 'happy');
        emitToast(`🦺 ${cust.nickname} bayar parkir! Aman terkendali!`, 'success');
      } else {
        emitBubble(cust.userId, cust.nickname, parsed.displayComment, 'chat');
      }
      emitSnapshot();
      return { command: cmd, customer: cust };
    }

    if (cmd === 'maaf') {
      if (activeRandomEvent?.type === 'pengamen') {
        activeRandomEvent.maafCount = (activeRandomEvent.maafCount || 0) + 1;
        emitBubble(cust.userId, cust.nickname, 'Maaf mas, belum ada...', 'chat');
        if (activeRandomEvent.maafCount >= 2) {
          activeRandomEvent = null;
          emit('random_event', { type: 'pengamen_end', reason: 'maaf' });
          emitToast('🎸 Penonton kompak bilang maaf! Pengamen pergi.', 'success');
        } else {
          emit('random_event', { type: 'pengamen_progress', maafCount: activeRandomEvent.maafCount, needed: 2 });
        }
      } else {
        emitBubble(cust.userId, cust.nickname, parsed.displayComment, 'chat');
      }
      emitSnapshot();
      return { command: cmd, customer: cust };
    }

    // Menu orders
    if (['kopi', 'indomie', 'esteh', 'gorengan', 'nambah'].includes(cmd)) {
      const price = MENU_PRICES[cmd] || 3000;
      addSessionOmzet(price);
      records.totalServed += 1;
      persistRecords();

      if (cmd === 'kopi') cust.hasKopi = true;
      if (cmd === 'indomie') cust.hasIndomie = true;
      if (cmd === 'esteh') cust.hasEsTeh = true;
      if (cmd === 'gorengan' || cmd === 'nambah') {
        cust.plateCount = Math.min(10, cust.plateCount + 1);
      }
      cust.orders = [...cust.orders.slice(-4), cmd];
      cust.state = 'seated';
      masWarkop = { mode: 'deliver', targetUserId: cust.userId, until: now + (now < speedBoostUntil ? 900 : 1800) };

      emit('action', {
        type: 'order',
        menu: cmd,
        userId: cust.userId,
        nickname: cust.nickname,
        plateCount: cust.plateCount,
        fastMode: now < speedBoostUntil,
      });
      emitBubble(cust.userId, cust.nickname, parsed.displayComment, 'order');
      if (cmd === 'kopi') emitVoice('v_kopi');
      if (cmd === 'indomie') emitVoice('v_indomie');
      if (cmd === 'esteh') emitVoice('v_es_teh');
      if (cmd === 'gorengan') emitVoice('v_gorengan');
      if (cmd === 'nambah') emitVoice('v_nambah');
      emitSnapshot();
      return { command: cmd, customer: cust };
    }

    // Signature comedy commands
    if (cmd === 'racik') {
      const pick = GACHA_MENUS[Math.floor(rng() * GACHA_MENUS.length)];
      cust.state = pick.reaction;
      addSessionOmzet(8000);
      emit('action', {
        type: 'racik_gacha',
        userId: cust.userId,
        nickname: cust.nickname,
        menuName: pick.name,
        reaction: pick.reaction,
        durationMs: 4200,
      });
      emitBubble(cust.userId, cust.nickname, pick.bubble, pick.reaction === 'melayang' ? 'happy' : 'alert');
      emitVoice('v_gacha');
      emitToast(`🎲 ${cust.nickname} dapat racikan: ${pick.name}!`, 'info');
      safeTimeout(() => {
        const c = customers.get(cust.userId);
        if (c && c.state === pick.reaction) c.state = 'seated';
        emitSnapshot();
      }, 4200);
      emitSnapshot();
      return { command: cmd, customer: cust, menu: pick };
    }

    if (cmd === 'jodoh') {
      // Clear idle chess players if needed so Biro Jodoh corner seats are free
      const cornerWaiting = [...customers.values()].filter((c) => c.seatType === 'jodoh');
      if (cust.seatType !== 'jodoh') {
        const occupied = new Set(cornerWaiting.map((c) => c.seatIndex));
        if (!occupied.has(0)) { cust.seatType = 'jodoh'; cust.seatIndex = 0; }
        else if (!occupied.has(1)) { cust.seatType = 'jodoh'; cust.seatIndex = 1; }
      }
      const jodohPlayers = [...customers.values()].filter((c) => c.seatType === 'jodoh');
      emitBubble(cust.userId, cust.nickname, 'Cari jodoh di warkop nih~', 'happy');
      if (jodohPlayers.length >= 2 && !jodohMatch) {
        const [a, b] = jodohPlayers;
        jodohMatch = {
          seatA: a.userId,
          seatB: b.userId,
          nameA: a.nickname,
          nameB: b.nickname,
          startedAt: now,
          endsAt: now + JODOH_MATCH_MS,
        };
        emit('action', { type: 'jodoh_match', ...jodohMatch, durationMs: JODOH_MATCH_MS });
        emitVoice('v_jodoh', `Cie! ${a.nickname} dan ${b.nickname} candlelight dinner gorengan!`);
        emitToast(`💘 Biro Jodoh: ${a.nickname} & ${b.nickname} makan gorengan romantis!`, 'sultan');
        safeTimeout(() => {
          if (jodohMatch && nowFn() >= jodohMatch.endsAt - 50) {
            jodohMatch = null;
            emitSnapshot();
          }
        }, JODOH_MATCH_MS);
      } else {
        emit('action', { type: 'jodoh_wait', userId: cust.userId, nickname: cust.nickname });
      }
      emitSnapshot();
      return { command: cmd, customer: cust, matched: Boolean(jodohMatch) };
    }

    if (cmd === 'utang') {
      bumpChaos(14);
      const chaseHandle = startChaseAndDishwasher(cust, 'utang');
      emitSnapshot();
      return { command: cmd, customer: cust, _chaseHandle: chaseHandle };
    }

    if (cmd === 'ngaku') {
      const caught = rng() < 0.5;
      if (caught) {
        const chaseHandle = startChaseAndDishwasher(cust, 'ngaku');
        emitSnapshot();
        return { command: cmd, customer: cust, caught: true, _chaseHandle: chaseHandle };
      }
      cust.plateCount = Math.min(10, cust.plateCount + 3);
      emit('action', { type: 'ngaku_escaped', userId: cust.userId, nickname: cust.nickname });
      emitBubble(cust.userId, cust.nickname, 'Makan 3 ngaku 1... hehe lolos!', 'happy');
      emitVoice('v_ngaku_lolos');
      emitToast(`😏 ${cust.nickname} makan 3 ngaku 1... LOLOS!`, 'info');
      emitSnapshot();
      return { command: cmd, customer: cust, caught: false };
    }

    if (cmd === 'wifi') {
      cust.state = 'wifi';
      emit('action', { type: 'wifi', userId: cust.userId, nickname: cust.nickname });
      emitBubble(cust.userId, cust.nickname, 'Bang, WiFi lemot nih password-nya?', 'chat');
      emitVoice('v_wifi');
      emitToast(`📶 Mas Warkop: "Password-nya: belidulubos!"`, 'info');
      safeTimeout(() => {
        const c = customers.get(cust.userId);
        if (c && c.state === 'wifi') c.state = 'seated';
        emitSnapshot();
      }, 3600);
      emitSnapshot();
      return { command: cmd, customer: cust };
    }

    if (cmd === 'mabar') {
      cust.state = 'mabar';
      emit('action', { type: 'mabar', userId: cust.userId, nickname: cust.nickname });
      emitBubble(cust.userId, cust.nickname, 'LAG WOY! Tim beban!', 'alert');
      emitVoice('v_mabar');
      safeTimeout(() => {
        const c = customers.get(cust.userId);
        if (c && c.state === 'mabar') c.state = 'seated';
        emitSnapshot();
      }, 3000);
      emitSnapshot();
      return { command: cmd, customer: cust };
    }

    if (cmd === 'catur') {
      const chessPlayers = [...customers.values()].filter((c) => c.seatType === 'chess');
      emitBubble(cust.userId, cust.nickname, 'Ayo catur! Skak!', 'chat');
      if (chessPlayers.length >= 2 && !chessMatch) {
        const [a, b] = chessPlayers;
        chessMatch = { seatA: a.userId, seatB: b.userId, startedAt: now, endsAt: now + CHESS_MATCH_MS };
        emit('action', { type: 'catur_start', playerA: a.userId, playerB: b.userId, durationMs: CHESS_MATCH_MS });
        emitToast(`♟️ Duel Catur: ${a.nickname} vs ${b.nickname}!`, 'info');
        safeTimeout(() => {
          if (!chessMatch) return;
          const loserId = rng() < 0.5 ? chessMatch.seatA : chessMatch.seatB;
          const winnerId = loserId === chessMatch.seatA ? chessMatch.seatB : chessMatch.seatA;
          const loser = customers.get(loserId);
          const winner = customers.get(winnerId);
          chessMatch = null;
          emit('action', {
            type: 'catur_flip',
            loserId,
            loserName: loser?.nickname || 'Warga',
            winnerId,
            winnerName: winner?.nickname || 'Warga',
          });
          if (loser) emitBubble(loser.userId, loser.nickname, 'AH CURANG! *BRAK!*', 'alert');
          emitVoice('v_catur_flip');
          emitToast(`♟️ SKAKMAT! ${loser?.nickname || 'Kalah'} banting papan catur!`, 'warn');
          emitSnapshot();
        }, CHESS_MATCH_MS);
      } else {
        emit('action', { type: 'catur_wait', userId: cust.userId, nickname: cust.nickname });
      }
      emitSnapshot();
      return { command: cmd, customer: cust };
    }

    if (cmd === 'pus') {
      if (kucingOren.mode !== 'cashier') {
        kucingOren = { mode: 'lap', targetUserId: cust.userId, until: now + 5000 };
        emit('action', { type: 'kucing_pus', userId: cust.userId, nickname: cust.nickname });
        emitBubble(cust.userId, cust.nickname, 'Pusss siniii~ gemoy!', 'happy');
        emitVoice('v_kucing_pus');
        safeTimeout(() => {
          if (kucingOren.mode === 'lap' && kucingOren.targetUserId === cust.userId) {
            kucingOren = { mode: 'roam', targetUserId: null, until: 0 };
            emitSnapshot();
          }
        }, 5000);
      } else {
        emitBubble(cust.userId, cust.nickname, 'Kucingnya lagi sibuk jaga kasir!', 'chat');
      }
      emitSnapshot();
      return { command: cmd, customer: cust };
    }

    if (cmd === 'hus') {
      if (kucingOren.mode !== 'cashier') {
        kucingOren = { mode: 'chase', targetUserId: cust.userId, until: now + 4200 };
        emit('action', { type: 'kucing_hus', userId: cust.userId, nickname: cust.nickname, durationMs: 4200 });
        emitBubble(cust.userId, cust.nickname, 'AMPUN OYEN! Jangan cakar!', 'alert');
        emitVoice('v_kucing_hus');
        emitToast(`😼 Kucing Oren tersinggung! Ngejar ${cust.nickname}!`, 'warn');
        safeTimeout(() => {
          if (kucingOren.mode === 'chase' && kucingOren.targetUserId === cust.userId) {
            kucingOren = { mode: 'roam', targetUserId: null, until: 0 };
            emitSnapshot();
          }
        }, 4200);
      }
      emitSnapshot();
      return { command: cmd, customer: cust };
    }

    if (cmd === 'curhat') {
      cust.state = 'curhat';
      masWarkop = { mode: 'comfort', targetUserId: cust.userId, until: now + 4200 };
      emit('action', { type: 'curhat', userId: cust.userId, nickname: cust.nickname, durationMs: 4500 });
      emitBubble(cust.userId, cust.nickname, parsed.displayComment, 'rain');
      emitVoice('v_curhat');
      safeTimeout(() => {
        const c = customers.get(cust.userId);
        if (c && c.state === 'curhat') c.state = 'seated';
        if (masWarkop.mode === 'comfort' && masWarkop.targetUserId === cust.userId) {
          masWarkop = { mode: 'cook', targetUserId: null, until: 0 };
        }
        emitSnapshot();
      }, 4500);
      emitSnapshot();
      return { command: cmd, customer: cust };
    }

    if (cmd === 'nyanyi') {
      cust.state = 'dance';
      emit('action', { type: 'nyanyi', userId: cust.userId, nickname: cust.nickname, durationMs: 4200 });
      emitBubble(cust.userId, cust.nickname, parsed.displayComment, 'happy');
      emitVoice('v_nyanyi');
      safeTimeout(() => {
        const c = customers.get(cust.userId);
        if (c && c.state === 'dance') c.state = 'seated';
        emitSnapshot();
      }, 4200);
      emitSnapshot();
      return { command: cmd, customer: cust };
    }

    // Default free comment: show mini comic bubble!
    emitBubble(cust.userId, cust.nickname, parsed.displayComment, 'chat');
    emit('action', { type: 'chat', userId: cust.userId, nickname: cust.nickname });
    emitSnapshot();
    return { command: 'chat', customer: cust };
  }

  function handleGift(payload = {}) {
    const user = cleanUser(payload);
    const cust = ensureCustomer(user);
    const dishwashers = getActiveDishwashers();
    const classified = classifyGift(
      payload.giftName || 'Gift',
      payload.diamondCount || 1,
      payload.repeatCount || 1,
      {
        hasDishwasher: dishwashers.length > 0,
        actionOverride: payload.actionOverride || null,
      },
    );

    const now = nowFn();
    totalGifts += 1;
    bumpChaos(18);
    addSessionOmzet(classified.totalCoins * 1000);
    recordSultanCoins(user, classified.totalCoins);

    // Any gift >= 1 coin pacifies active Pengamen!
    if (activeRandomEvent?.type === 'pengamen') {
      activeRandomEvent = null;
      emit('random_event', { type: 'pengamen_end', reason: 'gift' });
      emitToast(`🎸 ${user.nickname} ngasih receh! Pengamen langsung ceria!`, 'success');
    }

    emit('gift_event', {
      userId: user.userId,
      nickname: user.nickname,
      avatarUrl: user.avatarUrl,
      action: classified.action,
      tier: classified.tier,
      totalCoins: classified.totalCoins,
      giftName: classified.giftName,
    });

    switch (classified.action) {
      case 'tambah_piring': {
        const target = dishwashers[0];
        if (target) {
          target.dishesCount += 3;
          target.dishEndAt += DISHWASHER_EXTRA_MS;
          emitVoice('v_tambah_piring');
          emitToast(`😈 ${user.nickname} nambah +3 piring kotor buat ${target.nickname}!`, 'warn');
          emitBubble(target.userId, target.nickname, 'JANGAN DITAMBAH WOY!', 'alert');
        }
        break;
      }

      case 'tebus_cuci_piring': {
        const target = dishwashers[0];
        if (target) {
          emitVoice('v_tebus_piring');
          freeDishwasher(target, 'tebus', user.nickname);
        } else {
          cust.plateCount = Math.min(10, cust.plateCount + 1);
          emitVoice('v_vip_kilat');
          emitToast(`✨ ${user.nickname} pesan VIP kilat!`, 'info');
        }
        break;
      }

      case 'vip_order': {
        cust.hasKopi = true;
        cust.plateCount = Math.min(10, cust.plateCount + 1);
        emit('action', { type: 'vip_order', userId: cust.userId, nickname: cust.nickname });
        emitBubble(cust.userId, cust.nickname, 'VIP nih bos!', 'happy');
        emitVoice('v_vip_kilat');
        emitToast(`🌹 ${user.nickname} kirim ${classified.giftName} — VIP!`, 'info');
        break;
      }

      case 'traktir_meja': {
        for (const s of getSeatedCustomers()) {
          s.hasIndomie = true;
          s.plateCount = Math.min(10, s.plateCount + 1);
        }
        emit('action', { type: 'traktir_meja', userId: cust.userId, nickname: cust.nickname });
        emitToast(`🍜 ${user.nickname} TRAKTIR SATU WARKOP!`, 'success');
        emitVoice('v_traktir_meja', `${user.nickname} traktir satu meja!`);
        break;
      }

      case 'cabai_rawit': {
        const pool = getSeatedCustomers().filter((c) => c.userId !== user.userId);
        const target = pool.length > 0 ? pool[Math.floor(rng() * pool.length)] : cust;
        target.spicyUntil = now + 5200;
        target.state = 'spicy';
        emit('action', {
          type: 'cabai_rawit',
          userId: target.userId,
          nickname: target.nickname,
          by: user.nickname,
          durationMs: 5200,
        });
        emitBubble(target.userId, target.nickname, 'HUH HAH!! PEDES BANGET!!', 'alert');
        emitVoice('v_cabai');
        emitToast(`🌶️ ${user.nickname} jebak ${target.nickname} pake Cabai Rawit 10!`, 'warn');
        safeTimeout(() => {
          const c = customers.get(target.userId);
          if (c && c.state === 'spicy') c.state = 'seated';
          emitSnapshot();
        }, 5200);
        break;
      }

      case 'kucing_oren_attack': {
        kucingOren = { mode: 'attack', targetUserId: null, until: now + 5000 };
        for (const s of getSeatedCustomers()) {
          s.plateCount = Math.max(0, s.plateCount - 1);
        }
        emit('action', { type: 'kucing_oren_attack', by: user.nickname, durationMs: 5000 });
        emitToast(`🐱 ${user.nickname} memanggil SERANGAN KUCING OREN!`, 'warn');
        emitVoice('v_kucing_nyolong');
        safeTimeout(() => {
          if (kucingOren.mode === 'attack') kucingOren = { mode: 'roam', targetUserId: null, until: 0 };
          emitSnapshot();
        }, 5000);
        break;
      }

      case 'emak_razia': {
        for (const s of getSeatedCustomers()) {
          s.state = 'hiding';
        }
        emit('action', { type: 'emak_razia', by: user.nickname, durationMs: 6500 });
        emitVoice('v_emak_razia');
        emitToast(`🩴 EMAK-EMAK RAZIA! "PAAAK PULANG!" (${user.nickname})`, 'warn');
        safeTimeout(() => {
          for (const s of customers.values()) {
            if (s.state === 'hiding') s.state = 'seated';
          }
          emitSnapshot();
        }, 6500);
        break;
      }

      case 'sound_horeg': {
        for (const s of getSeatedCustomers()) {
          s.state = 'dance';
        }
        emit('action', { type: 'sound_horeg', by: user.nickname, durationMs: 7500 });
        emitVoice('v_sound_horeg');
        emitToast(`🔊 TAHU BULAT / SOUND HOREG LEWAT! (${user.nickname})`, 'success');
        safeTimeout(() => {
          for (const s of customers.values()) {
            if (s.state === 'dance') s.state = 'seated';
          }
          emitSnapshot();
        }, 7500);
        break;
      }

      case 'kompor_meledak': {
        for (const s of getSeatedCustomers()) {
          s.isAfroUntil = now + 6500;
        }
        emit('action', { type: 'kompor_meledak', by: user.nickname, durationMs: 6500 });
        emitVoice('v_kompor_meledak');
        emitToast(`💥 KOMPOR MELEDAK! Semua jadi kribo gosong! (${user.nickname})`, 'warn');
        safeTimeout(() => {
          emitSnapshot();
        }, 6600);
        break;
      }

      case 'tumpeng': {
        emit('action', { type: 'tumpeng', by: user.nickname, durationMs: 9000 });
        emitVoice('v_tumpeng');
        emitToast(`🍚 TUMPENG RAKSASA turun dari langit! (${user.nickname})`, 'success');
        break;
      }

      case 'borong_sultan': {
        sultan = {
          userId: user.userId,
          nickname: user.nickname,
          avatarUrl: user.avatarUrl,
          endsAt: now + SULTAN_DURATION_MS,
        };
        for (const d of dishwashers) {
          freeDishwasher(d, 'borong', user.nickname);
        }
        emit('action', {
          type: 'borong_sultan',
          userId: user.userId,
          nickname: user.nickname,
          durationMs: SULTAN_DURATION_MS,
        });
        emitVoice('v_borong_sultan', `Alhamdulillah! Warkop diborong Bos Besar ${user.nickname}!`);
        emitToast(`👑 BOS BESAR ${user.nickname} BORONG SATU WARKOP!`, 'sultan');
        safeTimeout(() => {
          if (sultan && nowFn() >= sultan.endsAt) {
            sultan = null;
            emitSnapshot();
          }
        }, SULTAN_DURATION_MS + 100);
        break;
      }

      default:
        break;
    }

    emitSnapshot();
    return { classified, customer: cust };
  }

  function handleLike(payload = {}) {
    const count = Math.max(1, Math.min(200, Number(payload.likeCount) || 1));
    totalLikes += count;
    likeCounter += count;
    if (activeMiniGame?.type === 'masak_rombongan') {
      likeMiniGameBuffer += count;
      const gain = Math.floor(likeMiniGameBuffer / 20);
      if (gain > 0) {
        likeMiniGameBuffer %= 20;
        activeMiniGame.progress = Math.min(activeMiniGame.target, activeMiniGame.progress + gain);
        if (activeMiniGame.progress >= activeMiniGame.target) {
          resolveMiniGame();
        }
      }
    }
    let triggered = false;
    if (likeCounter >= LIKE_BOOST_TARGET) {
      likeCounter %= LIKE_BOOST_TARGET;
      speedBoostUntil = nowFn() + SPEED_BOOST_MS;
      triggered = true;
      emit('action', { type: 'speed_boost', durationMs: SPEED_BOOST_MS });
      emitVoice('v_tap_boost');
      emitToast('⚡ MASAK NGEBUT 2x AKTIF (10 dtk)!', 'success');
    }
    emitSnapshot();
    return { likeCounter, target: LIKE_BOOST_TARGET, triggered };
  }

  function handleFollow(payload = {}) {
    const cust = ensureCustomer(payload);
    cust.isRegular = true;
    emit('action', { type: 'follow', userId: cust.userId, nickname: cust.nickname });
    emitBubble(cust.userId, cust.nickname, 'Resmi jadi Pelanggan Tetap!', 'happy');
    emitVoice('v_follow');
    emitToast(`🔔 ${cust.nickname} follow — Pelanggan Tetap!`, 'success');
    emitSnapshot();
    return { customer: cust };
  }

  function updateConfig(patch = {}) {
    if (typeof patch.bannerTitle === 'string' && patch.bannerTitle.trim()) {
      config.bannerTitle = patch.bannerTitle.trim().slice(0, 32).toUpperCase();
    }
    if (typeof patch.bannerSubtitle === 'string') {
      config.bannerSubtitle = patch.bannerSubtitle.trim().slice(0, 48).toUpperCase();
    }
    if (typeof patch.randomEventsEnabled === 'boolean') {
      config.randomEventsEnabled = patch.randomEventsEnabled;
    }
    if (typeof patch.demoCrowdEnabled === 'boolean') {
      config.demoCrowdEnabled = patch.demoCrowdEnabled;
    }
    emitSnapshot();
    return { ...config };
  }

  function resetRound() {
    clearAllTimers();
    customers.clear();
    likeCounter = 0;
    speedBoostUntil = 0;
    sessionOmzet = 0;
    warkopLevel = 1;
    chaosMeter = 10;
    activeMiniGame = null;
    activeCameo = null;
    jodohMatch = null;
    sultan = null;
    activeChase = null;
    activeRandomEvent = null;
    chessMatch = null;
    kucingOren = { mode: 'roam', targetUserId: null, until: 0 };
    masWarkop = { mode: 'cook', targetUserId: null, until: 0 };
    emit('reset', {});
    emitToast('🔄 Meja warkop dirapikan ulang!', 'info');
    emitSnapshot();
    if (timersEnabled) {
      scheduleNextRandomEvent();
      scheduleNextCameo();
      scheduleNextShift();
    }
  }

  function scheduleNextShift() {
    if (!timersEnabled) return;
    if (shiftTimer) clearTimeout(shiftTimer);
    shiftTimer = setTimeout(() => {
      shiftTimer = null;
      const idx = SHIFT_ORDER.indexOf(shift);
      setShift(SHIFT_ORDER[(idx + 1) % SHIFT_ORDER.length]);
      scheduleNextShift();
    }, SHIFT_ROTATE_MS);
    shiftTimer.unref?.();
  }

  function scheduleNextCameo() {
    if (!timersEnabled) return;
    if (cameoLoopTimer) clearTimeout(cameoLoopTimer);
    const delay = 34000 + Math.floor(rng() * 14000);
    cameoLoopTimer = setTimeout(() => {
      cameoLoopTimer = null;
      if (config.randomEventsEnabled && !activeCameo && customers.size > 0) {
        const pool = shift === 'keramat' ? ['pocong', 'kunti', 'hansip', 'ojol'] : ['ojol', 'hansip'];
        const pick = pool[cameoIdx % pool.length];
        cameoIdx += 1;
        triggerCameo(pick);
      }
      scheduleNextCameo();
    }, delay);
    cameoLoopTimer.unref?.();
  }

  function scheduleNextRandomEvent() {
    if (!timersEnabled) return;
    if (randomEventLoopTimer) clearTimeout(randomEventLoopTimer);
    const delay = 52000 + Math.floor(rng() * 23000);
    randomEventLoopTimer = setTimeout(() => {
      randomEventLoopTimer = null;
      if (config.randomEventsEnabled && !activeRandomEvent && customers.size > 0) {
        const nextType = RANDOM_EVENT_POOL[randomEventIdx % RANDOM_EVENT_POOL.length];
        randomEventIdx += 1;
        triggerRandomEvent(nextType);
      }
      scheduleNextRandomEvent();
    }, delay);
    randomEventLoopTimer.unref?.();
  }

  function getSnapshot() {
    const now = nowFn();
    return {
      config: { ...config },
      stats: {
        omzet: records.omzet,
        sessionOmzet,
        warkopLevel,
        warkopLevelName: (WARKOP_LEVELS.find((l) => l.level === warkopLevel) || WARKOP_LEVELS[0]).name,
        shift,
        shiftIcon: SHIFT_DEFS[shift]?.icon || '🌆',
        shiftLabel: SHIFT_DEFS[shift]?.label || 'Sore Nongkrong',
        chaosMeter,
        kittensActive: chaosMeter >= 40,
        totalServed: records.totalServed,
        totalComments,
        totalGifts,
        totalLikes,
        likeProgress: likeCounter,
        likeTarget: LIKE_BOOST_TARGET,
        speedBoostActive: now < speedBoostUntil,
        speedBoostRemainingMs: Math.max(0, speedBoostUntil - now),
        seatedCount: customers.size,
        maxCapacity: MAIN_SEAT_COUNT + CHESS_SEAT_COUNT,
      },
      records: {
        topBuronan: records.topBuronan,
        topSultan: records.topSultan,
      },
      sultan: sultan && now < sultan.endsAt ? sultan : null,
      activeChase,
      activeRandomEvent,
      activeMiniGame,
      activeCameo,
      jodohMatch,
      chessMatch,
      kucingOren: { ...kucingOren },
      masWarkop: { ...masWarkop },
      customers: [...customers.values()].map((c) => ({
        userId: c.userId,
        nickname: c.nickname,
        avatarUrl: c.avatarUrl,
        seatType: c.seatType,
        seatIndex: c.seatIndex,
        state: c.state,
        shirtColor: c.shirtColor,
        skinColor: c.skinColor,
        plateCount: c.plateCount,
        hasKopi: c.hasKopi,
        hasIndomie: c.hasIndomie,
        hasEsTeh: c.hasEsTeh,
        isRegular: c.isRegular,
        isAfro: now < c.isAfroUntil,
        isSpicy: now < c.spicyUntil,
        dishesCount: c.dishesCount,
        dishRemainingMs: Math.max(0, c.dishEndAt - now),
        visitStreak: c.visitStreak || 1,
        accessory: c.accessory || null,
      })),
    };
  }

  function emitSnapshot() {
    emit('snapshot', getSnapshot());
  }

  loadRecords();
  if (timersEnabled) {
    scheduleNextRandomEvent();
    scheduleNextCameo();
    scheduleNextShift();
  }

  return {
    handleComment,
    handleGift,
    handleLike,
    handleFollow,
    triggerRandomEvent,
    startMiniGame,
    resolveMiniGame,
    triggerCameo,
    setShift,
    setLevel,
    boostLoyalty,
    updateConfig,
    resetRound,
    getSnapshot,
    destroy: clearAllTimers,
  };
}
