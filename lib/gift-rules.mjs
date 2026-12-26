const URL_REGEX = /https?:\/\/\S+|www\.\S+/gi;
const REPEATED_CHARS_REGEX = /(.)\1{2,}/gi;
const MULTI_PUNCT_REGEX = /([!?.,;:])\1+/g;
const ALLOWED_SPEECH_CHARS_REGEX = /[^\p{L}\p{N}\s.,!?'"-]/gu;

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
  let actionLabel = 'Bom Kudeta';
  let tier = 1;
  let ttsTemplate = (who) => `${who} melempar Bom Kudeta dari ${giftDisplayName}!`;

  if (METEOR_SULTAN_REGEX.test(safeName) || totalCoins >= 100) {
    actionId = 'meteor_sultan';
    actionLabel = 'Kiamat Meteor Sultan';
    tier = 4;
    ttsTemplate = (who) =>
      `Perhatian seluruh penonton! Sultan ${who} memanggil Kiamat Meteor dengan ${giftDisplayName}!`;
  } else if (TITAN_PETIR_REGEX.test(safeName) || totalCoins >= 30) {
    actionId = 'titan_petir';
    actionLabel = 'Titan Petir Raksasa';
    tier = 3;
    ttsTemplate = (who) =>
      `Awas! ${who} berubah jadi Titan Petir Raksasa lewat ${giftDisplayName}!`;
  } else if (TAMENG_JETPACK_REGEX.test(safeName) || totalCoins >= 5) {
    actionId = 'tameng_jetpack';
    actionLabel = 'Tameng Emas + Jetpack';
    tier = 2;
    ttsTemplate = (who) =>
      `${who} mengaktifkan Tameng Emas dan Jetpack dengan ${giftDisplayName}!`;
  } else if (BOM_KUDETA_REGEX.test(safeName) || totalCoins >= 1) {
    actionId = 'bom_kudeta';
    actionLabel = 'Bom Kudeta';
    tier = 1;
    ttsTemplate = (who) => `${who} melempar Bom Kudeta dengan ${giftDisplayName}!`;
  }

  return {
    actionId,
    actionLabel,
    tier,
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
    // TikFinity sometimes sends follow events with displayType or event='follow'
    if (rawEvent === 'social' && data.displayType && !/follow/i.test(String(data.displayType))) {
      return null;
    }
    return {
      ...base,
      type: 'follow',
      tts: {
        text: sanitizeSpeechText(`Terima kasih ${spokenName} sudah follow! Obor kerajaan menyala!`, 110),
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
        text: 'Ronde baru dimulai! Siapa yang bakal merebut Singgasana Emas?',
        priority: 'high',
      },
    };
  }

  return null;
}
