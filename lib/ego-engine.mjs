import fs from 'node:fs';
import path from 'node:path';

export const PRESTIGE_TIERS = [
  { id: 'senopati', minSeconds: 0, minCoins: 0, title: '🗡️ SENOPATI MUDA', color: '#ffd24d', mythic: false },
  { id: 'tumenggung', minSeconds: 20, minCoins: 5, title: '🛡️ TUMENGGUNG SAKTI', color: '#38bdf8', mythic: false },
  { id: 'adipati', minSeconds: 45, minCoins: 30, title: '👑 ADIPATI PENGUASA', color: '#f59e0b', mythic: false },
  { id: 'maharaja', minSeconds: 75, minCoins: 100, title: '🔥 SRI MAHARAJA', color: '#fb7185', mythic: false },
  { id: 'naga_surya', minSeconds: 120, minCoins: 250, title: '🐉 PRABU NAGA SURYA', color: '#c084fc', mythic: false },
  { id: 'cakrawartin', minSeconds: 180, minCoins: 500, title: '⚡ PRABU CAKRAWARTIN', color: '#34d399', mythic: true },
  { id: 'dewa_abadi', minSeconds: 240, minCoins: 1000, title: '🌟 DEWA MAHARAJA ABADI', color: '#fff3b0', mythic: true },
];

export const PROVOCATION_LINES = {
  taunt_empty: 'Singgasana Garuda Kencana masih kosong! Siapa berani komentar pertama dan merebut Wahyu Keraton?',
  taunt_challengers: 'Wah, Maharaja masih santai di puncak! Masa tidak ada Sultan yang berani menggoyang tahta dengan Mawar atau Donat?',
  taunt_bounty: 'Sayembara terbuka lebar! Tumbangkan Maharaja sekarang dan rebut poin hadiah serta gelar Penakluk Nusantara!',
  taunt_war: 'Genderang Perang Sultan ditabuh! Siapa yang lebih kuat, Maharaja atau Penantang? Buktikan sekarang!',
};

export function resolvePrestigeTier(reignSeconds = 0, totalCoins = 0) {
  let matched = PRESTIGE_TIERS[0];
  for (const tier of PRESTIGE_TIERS) {
    if (reignSeconds >= tier.minSeconds || totalCoins >= tier.minCoins) {
      matched = tier;
    }
  }
  return matched;
}

export function computeBountyPoints({ reignSeconds = 0, kingShields = 0, coupStreak = 0, bountyRush = false } = {}) {
  const base = 150;
  const timeBonus = Math.floor(Math.max(0, reignSeconds) * 3.5);
  const shieldBonus = Math.max(0, kingShields) * 45;
  const streakBonus = Math.max(0, coupStreak) * 60;
  const raw = Math.min(2500, base + timeBonus + shieldBonus + streakBonus);
  return bountyRush ? raw * 2 : raw;
}

export function createEgoEngine({ storagePath = null } = {}) {
  let state = {
    suddenDeath: false,
    bountyRushUntil: 0,
    topSpender: null,
    longestReign: null,
    topSlayer: null,
    supporters: {}, // uniqueId -> { uniqueId, nickname, avatarUrl, totalCoins, coups, bestReign, gifts }
  };

  function load() {
    if (!storagePath) return;
    try {
      if (fs.existsSync(storagePath)) {
        const parsed = JSON.parse(fs.readFileSync(storagePath, 'utf8'));
        if (parsed && typeof parsed === 'object') {
          state.topSpender = parsed.topSpender || null;
          state.longestReign = parsed.longestReign || null;
          state.topSlayer = parsed.topSlayer || null;
          state.supporters = parsed.supporters && typeof parsed.supporters === 'object' ? parsed.supporters : {};
        }
      }
    } catch {
      // Ignore corrupt hall-of-fame file and keep clean defaults
    }
  }

  function persist() {
    if (!storagePath) return;
    try {
      fs.mkdirSync(path.dirname(storagePath), { recursive: true });
      fs.writeFileSync(
        storagePath,
        JSON.stringify(
          {
            topSpender: state.topSpender,
            longestReign: state.longestReign,
            topSlayer: state.topSlayer,
            supporters: state.supporters,
          },
          null,
          2
        ),
        'utf8'
      );
    } catch {
      // Non-fatal persistence failure
    }
  }

  function ensureSupporter(user = {}) {
    const uniqueId = String(user.uniqueId || 'penonton').trim().replace(/^@+/, '') || 'penonton';
    if (!state.supporters[uniqueId]) {
      state.supporters[uniqueId] = {
        uniqueId,
        nickname: user.nickname || uniqueId,
        avatarUrl: user.avatarUrl || '',
        totalCoins: 0,
        coups: 0,
        bestReign: 0,
        gifts: 0,
      };
    } else {
      if (user.nickname) state.supporters[uniqueId].nickname = user.nickname;
      if (user.avatarUrl) state.supporters[uniqueId].avatarUrl = user.avatarUrl;
    }
    return state.supporters[uniqueId];
  }

  function recomputeLeaders() {
    const list = Object.values(state.supporters);
    let topSpender = null;
    let longestReign = null;
    let topSlayer = null;

    for (const s of list) {
      if (s.totalCoins > 0 && (!topSpender || s.totalCoins > topSpender.totalCoins)) {
        topSpender = { uniqueId: s.uniqueId, nickname: s.nickname, avatarUrl: s.avatarUrl, totalCoins: s.totalCoins };
      }
      if (s.bestReign > 0 && (!longestReign || s.bestReign > longestReign.bestReign)) {
        longestReign = { uniqueId: s.uniqueId, nickname: s.nickname, avatarUrl: s.avatarUrl, bestReign: s.bestReign };
      }
      if (s.coups > 0 && (!topSlayer || s.coups > topSlayer.coups)) {
        topSlayer = { uniqueId: s.uniqueId, nickname: s.nickname, avatarUrl: s.avatarUrl, coups: s.coups };
      }
    }

    state.topSpender = topSpender;
    state.longestReign = longestReign;
    state.topSlayer = topSlayer;
  }

  function recordGift(user, totalCoins = 1) {
    const sup = ensureSupporter(user);
    sup.totalCoins += Math.max(1, Math.floor(Number(totalCoins) || 1));
    sup.gifts += 1;
    recomputeLeaders();
    persist();
    return getPublicState();
  }

  function recordCoup(user) {
    const sup = ensureSupporter(user);
    sup.coups += 1;
    recomputeLeaders();
    persist();
    return getPublicState();
  }

  function recordReign(user, reignSeconds = 0) {
    const sec = Math.max(0, Math.floor(Number(reignSeconds) || 0));
    if (sec <= 0) return getPublicState();
    const sup = ensureSupporter(user);
    if (sec > sup.bestReign) {
      sup.bestReign = sec;
      recomputeLeaders();
      persist();
    }
    return getPublicState();
  }

  function setSuddenDeath(enabled) {
    state.suddenDeath = Boolean(enabled);
    return getPublicState();
  }

  function triggerBountyRush(durationSec = 30) {
    const ms = Math.max(5, Math.min(180, Number(durationSec) || 30)) * 1000;
    state.bountyRushUntil = Date.now() + ms;
    return getPublicState();
  }

  function resetHallOfFame() {
    state.topSpender = null;
    state.longestReign = null;
    state.topSlayer = null;
    state.supporters = {};
    persist();
    return getPublicState();
  }

  function getPublicState() {
    const now = Date.now();
    const bountyRushRemainingSec = Math.max(0, Math.ceil((state.bountyRushUntil - now) / 1000));
    const topSupporters = Object.values(state.supporters)
      .sort((a, b) => b.totalCoins - a.totalCoins || b.coups - a.coups || b.bestReign - a.bestReign)
      .slice(0, 5)
      .map((s) => ({ ...s }));

    return {
      suddenDeath: state.suddenDeath,
      bountyRushActive: bountyRushRemainingSec > 0,
      bountyRushRemainingSec,
      topSpender: state.topSpender,
      longestReign: state.longestReign,
      topSlayer: state.topSlayer,
      topSupporters,
    };
  }

  load();

  return {
    recordGift,
    recordCoup,
    recordReign,
    setSuddenDeath,
    triggerBountyRush,
    resetHallOfFame,
    getPublicState,
  };
}
