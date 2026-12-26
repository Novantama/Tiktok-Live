const URL_REGEX = /https?:\/\/\S+|www\.\S+/gi;
const REPEATED_CHARS_REGEX = /(.)\1{2,}/gi;
const MULTI_PUNCT_REGEX = /([!?.,;:])\1+/g;
const ALLOWED_SPEECH_CHARS_REGEX = /[^\p{L}\p{N}\s.,!?'"-]/gu;

const MYTHIC_SULTAN_REGEX =
  /\b(singa|lion|universe|galaxy|paus|whale|istana|castle|falcon|dragon|naga|yacht|ferrari|sports car|planet)\b/i;
const METEOR_SULTAN_REGEX =
  /\b(mahkota|crown|corgi|paus|whale|singa|lion|galaxy|universe|planet|sports car|ferrari|yacht|falcon|dragon|naga|istana|castle)\b/i;
const TITAN_PETIR_REGEX =
  /\b(donat|donut|doughnut|topi|cap|hat|crane|bangau|confetti|mirror|hand heart)\b/i;
const TAMENG_JETPACK_REGEX =
  /\b(jari hati|finger heart|kopi|coffee|rosa|perfume|parfum|love|hati|tea|teh|mic|sunglasses)\b/i;
const BOM_KUDETA_REGEX =
  /\b(mawar|rose|tiktok|gg|ice cream|es krim|weights|barbel|lightning|petir)\b/i;

export function sanitizeSpeechText(rawText, maxLen = 80) {
  if (rawText == null) return '';
  let text = String(rawText);
  text = text.replace(URL_REGEX, ' ');
  text = text.replace(ALLOWED_SPEECH_CHARS_REGEX, ' ');
  text = text.replace(REPEATED_CHARS_REGEX, '$1$1');
  text = text.replace(MULTI_PUNCT_REGEX, '$1');
  text = text.replace(/\s+/g, ' ').trim();
  if (!text) return '';
  if (text.length > maxLen) {
    const sliced = text.slice(0, maxLen);
    const lastSpace = sliced.lastIndexOf(' ');
    text = (lastSpace > maxLen * 0.6 ? sliced.slice(0, lastSpace) : sliced).trim();
  }
  return text;
}

export function cleanDisplayName(user = {}) {
  const candidate =
    user.nickname ||
    user.uniqueId ||
    user.username ||
    'Penonton';
  const cleaned = String(candidate).replace(/\s+/g, ' ').trim();
  return cleaned || 'Penonton';
}

export function classifyGift({ giftName = '', diamondCount = 1, repeatCount = 1 } = {}) {
  const safeName = String(giftName || '').trim();
  const unitCoins = Number.isFinite(Number(diamondCount)) && Number(diamondCount) > 0
    ? Number(diamondCount)
    : 1;
  const count = Number.isFinite(Number(repeatCount)) && Number(repeatCount) > 0
    ? Math.floor(Number(repeatCount))
    : 1;
  const totalCoins = Math.max(1, Math.round(unitCoins * count));
  const giftDisplayName = safeName
    ? count > 1 ? `${safeName} x${count}` : safeName
    : count > 1 ? `Gift ${totalCoins} Koin` : 'Gift';

  let actionId = 'bom_kudeta';
  let actionLabel = 'Meriam Cetbang';
  let tier = 1;
  let egoTier = 1;
  let spectacleId = 'cetbang';
  let isMythicSultan = false;
  let powerValue = Math.max(10, totalCoins * 8);
  let ttsTemplate = (who) => `Awas Gusti! ${who} menembakkan Meriam Cetbang lewat ${giftDisplayName}!`;

  if (MYTHIC_SULTAN_REGEX.test(safeName) || totalCoins >= 500) {
    actionId = 'meteor_sultan';
    actionLabel = 'Gerhana Cakrawartin';
    tier = 4;
    egoTier = 5;
    spectacleId = 'cakrawartin_eclipse';
    isMythicSultan = true;
    powerValue = Math.max(500, totalCoins * 12);
    ttsTemplate = (who) =>
      `Langit Nusantara terbelah! Dewa Maharaja ${who} menurunkan Gerhana Cakrawartin lewat ${giftDisplayName}! Semua tunduk di bawah Singgasana!`;
  } else if (METEOR_SULTAN_REGEX.test(safeName) || totalCoins >= 100) {
    actionId = 'meteor_sultan';
    actionLabel = 'Wahyu Meteor & Gobog Emas';
    tier = 4;
    egoTier = 4;
    spectacleId = 'wahyu_meteor';
    powerValue = Math.max(200, totalCoins * 10);
    ttsTemplate = (who) =>
      `Geger seantero Nusantara! Gusti Prabu ${who} menurunkan Wahyu Hujan Meteor lewat ${giftDisplayName} dan bertahta mutlak!`;
  } else if (TITAN_PETIR_REGEX.test(safeName) || totalCoins >= 30) {
    actionId = 'titan_petir';
    actionLabel = 'Ajian Raksasa Gatotkaca';
    tier = 3;
    egoTier = 3;
    spectacleId = 'gatotkaca';
    powerValue = Math.max(90, totalCoins * 9);
    ttsTemplate = (who) =>
      `Bumi Nusantara bergetar! ${who} membangkitkan Ajian Raksasa Gatotkaca lewat ${giftDisplayName} untuk merebut Tahta!`;
  } else if (TAMENG_JETPACK_REGEX.test(safeName) || totalCoins >= 5) {
    actionId = 'tameng_jetpack';
    actionLabel = 'Perisai Mandala Surya';
    tier = 2;
    egoTier = 2;
    spectacleId = 'mandala';
    powerValue = Math.max(30, totalCoins * 8);
    ttsTemplate = (who) =>
      `Sakti mandraguna! ${who} mengaktifkan Perisai Mandala Surya lewat ${giftDisplayName}!`;
  } else if (BOM_KUDETA_REGEX.test(safeName) || totalCoins >= 1) {
    actionId = 'bom_kudeta';
    actionLabel = 'Meriam Cetbang';
    tier = 1;
    egoTier = 1;
    spectacleId = 'cetbang';
    powerValue = Math.max(12, totalCoins * 8);
    ttsTemplate = (who) => `Awas Gusti! ${who} menembakkan Meriam Cetbang lewat ${giftDisplayName}!`;
  }

  return {
    actionId,
    actionLabel,
    tier,
    egoTier,
    spectacleId,
    isMythicSultan,
    powerValue,
    totalCoins,
    diamondCount: unitCoins,
    repeatCount: count,
    giftName: safeName || 'Gift',
    giftDisplayName,
    ttsAnnouncement: (nickname) => sanitizeSpeechText(ttsTemplate(nickname || 'Penonton'), 140),
  };
}

function extractUser(data = {}) {
  const src = data.user && typeof data.user === 'object' ? data.user : data;
  const uniqueId = String(
    src.uniqueId || src.username || data.uniqueId || data.username || 'penonton'
  ).trim().replace(/^@+/, '') || 'penonton';
  const nickname = String(
    src.nickname || data.nickname || uniqueId
  ).trim() || uniqueId;
  const avatarUrl = String(
    src.profilePicture?.url?.[0] ||
    src.profilePicture?.urls?.[0] ||
    src.profilePictureUrl ||
    src.avatarUrl ||
    data.profilePictureUrl ||
    data.avatarUrl ||
    ''
  ).trim();
  return { uniqueId, nickname, avatarUrl };
}

export function normalizeIncomingEvent(packet) {
  if (!packet || typeof packet !== 'object') return null;
  const rawEvent = String(packet.event || packet.type || '').trim().toLowerCase();
  const data = packet.data && typeof packet.data === 'object' ? packet.data : packet;

  if (!rawEvent) return null;

  const user = extractUser(data);
  const spokenName = sanitizeSpeechText(cleanDisplayName(user), 24) || 'Penonton';
  const base = {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    timestamp: Date.now(),
    user,
  };

  if (rawEvent === 'chat' || rawEvent === 'comment') {
    const rawComment = String(data.comment || data.text || data.message || '').trim();
    const cleanedComment = sanitizeSpeechText(rawComment, 80);
    return {
      ...base,
      type: 'chat',
      comment: rawComment.slice(0, 140),
      tts: cleanedComment
        ? { text: `${spokenName}: ${cleanedComment}`, priority: 'normal' }
        : null,
    };
  }

  if (rawEvent === 'like') {
    const likeCount = Math.max(1, Math.min(500, Math.floor(Number(data.likeCount || data.count || 1)) || 1));
    const totalLikeCount = Math.max(0, Math.floor(Number(data.totalLikeCount || 0)) || 0);
    return {
      ...base,
      type: 'like',
      likeCount,
      totalLikeCount,
      tts: null,
    };
  }

  if (rawEvent === 'follow' || rawEvent === 'social') {
    if (rawEvent === 'social' && data.displayType && !/follow/i.test(String(data.displayType))) {
      return null;
    }
    return {
      ...base,
      type: 'follow',
      tts: {
        text: sanitizeSpeechText(`Selamat datang prajurit ${spokenName}! Api Suci Candi berkobar!`, 110),
        priority: 'normal',
      },
    };
  }

  if (rawEvent === 'gift') {
    const giftType = Number(
      data.giftDetails?.giftType ??
      data.extendedGiftInfo?.type ??
      data.gift?.giftType ??
      data.giftType ??
      0
    );
    const hasRepeatEnd = data.repeatEnd !== undefined && data.repeatEnd !== null;
    const isStreakInterim = giftType === 1 && hasRepeatEnd && !Boolean(data.repeatEnd);
    const giftName =
      data.giftDetails?.giftName ||
      data.extendedGiftInfo?.name ||
      data.gift?.giftName ||
      data.gift?.name ||
      data.giftName ||
      'Mawar';
    const diamondCount =
      data.giftDetails?.diamondCount ??
      data.extendedGiftInfo?.diamond_count ??
      data.extendedGiftInfo?.diamondCount ??
      data.gift?.diamondCount ??
      data.diamondCount ??
      data.coins ??
      1;
    const repeatCount = data.repeatCount ?? data.comboCount ?? data.count ?? 1;
    const classified = classifyGift({ giftName, diamondCount, repeatCount });

    return {
      ...base,
      type: 'gift',
      isStreakInterim,
      gift: {
        giftId: data.giftId ?? data.giftDetails?.giftId ?? data.gift?.id ?? null,
        giftName: classified.giftName,
        giftDisplayName: classified.giftDisplayName,
        diamondCount: classified.diamondCount,
        repeatCount: classified.repeatCount,
        totalCoins: classified.totalCoins,
        actionId: classified.actionId,
        actionLabel: classified.actionLabel,
        tier: classified.tier,
        egoTier: classified.egoTier,
        spectacleId: classified.spectacleId,
        isMythicSultan: classified.isMythicSultan,
        powerValue: classified.powerValue,
      },
      tts: isStreakInterim
        ? null
        : {
            text: classified.ttsAnnouncement(spokenName),
            priority: 'high',
          },
    };
  }

  if (rawEvent === 'reset_round') {
    return {
      ...base,
      type: 'reset_round',
      tts: {
        text: 'Genderang perang ditabuh! Singgasana Nusantara lowong, siapa berani merebut Wahyu?',
        priority: 'high',
      },
    };
  }

  return null;
}
