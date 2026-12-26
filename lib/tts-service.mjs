import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { sanitizeSpeechText } from './warkop-rules.mjs';

export const DEFAULT_VOICE_ID = 'zmqLb9Ysr8fUvDD7hXK8'; // Zan - Conversational (Native Indonesian)
export const DEFAULT_MODEL_ID = 'eleven_v3';
const FALLBACK_MODEL_ID = 'eleven_multilingual_v2';
const ALLOWED_MODES = new Set(['smart', 'elevenlabs', 'free']);
const ALLOWED_MODELS = new Set(['eleven_v3', 'eleven_multilingual_v2', 'eleven_flash_v2_5']);
const PHRASE_CACHE_LIMIT = 100;
const CLIP_STORE_LIMIT = 40;

export function maskApiKey(key) {
  const trimmed = String(key || '').trim();
  if (!trimmed) return '';
  if (trimmed.length <= 8) return 'sk_...****';
  const suffix = trimmed.slice(-4);
  return `sk_...${suffix}`;
}

export function createTtsService({
  configPath = path.resolve(process.cwd(), '.tts-config.json'),
  fetchImpl = globalThis.fetch,
} = {}) {
  let config = {
    mode: 'smart',
    elevenLabsApiKey: '',
    voiceId: DEFAULT_VOICE_ID,
    modelId: DEFAULT_MODEL_ID,
    readChatComments: true,
    chatCooldownMs: 3500,
  };

  let lastChatAt = 0;
  let lastError = null;
  let stats = {
    elevenLabsHits: 0,
    freeHits: 0,
    cacheHits: 0,
    fallbacks: 0,
  };

  const phraseCache = new Map();
  const clipStore = new Map();

  function loadConfig() {
    try {
      if (fs.existsSync(configPath)) {
        const raw = fs.readFileSync(configPath, 'utf8');
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object') {
          if (ALLOWED_MODES.has(parsed.mode)) config.mode = parsed.mode;
          if (typeof parsed.elevenLabsApiKey === 'string') {
            config.elevenLabsApiKey = parsed.elevenLabsApiKey.trim();
          }
          if (typeof parsed.voiceId === 'string' && parsed.voiceId.trim()) {
            config.voiceId = parsed.voiceId.trim();
          }
          if (ALLOWED_MODELS.has(parsed.modelId)) config.modelId = parsed.modelId;
          if (typeof parsed.readChatComments === 'boolean') {
            config.readChatComments = parsed.readChatComments;
          }
          const cd = Number(parsed.chatCooldownMs);
          if (Number.isFinite(cd) && cd >= 0 && cd <= 30000) {
            config.chatCooldownMs = Math.floor(cd);
          }
        }
      }
    } catch {
      // Ignore corrupt config and keep defaults
    }

    if (!config.elevenLabsApiKey && process.env.ELEVENLABS_API_KEY) {
      config.elevenLabsApiKey = process.env.ELEVENLABS_API_KEY.trim();
    }
  }

  function persistConfig() {
    try {
      const dir = path.dirname(configPath);
      fs.mkdirSync(dir, { recursive: true });
      fs.writeFileSync(configPath, JSON.stringify(config, null, 2), 'utf8');
    } catch (err) {
      console.warn('[TTS] Gagal menyimpan .tts-config.json:', err?.message || 'write error');
    }
  }

  function getPublicConfig() {
    return {
      mode: config.mode,
      hasApiKey: Boolean(config.elevenLabsApiKey),
      maskedApiKey: maskApiKey(config.elevenLabsApiKey),
      voiceId: config.voiceId,
      modelId: config.modelId,
      readChatComments: config.readChatComments,
      chatCooldownMs: config.chatCooldownMs,
      lastError,
      stats: { ...stats },
    };
  }

  function updateConfig(patch = {}) {
    if (!patch || typeof patch !== 'object') return getPublicConfig();

    if (ALLOWED_MODES.has(patch.mode)) config.mode = patch.mode;
    if (ALLOWED_MODELS.has(patch.modelId)) config.modelId = patch.modelId;

    if (typeof patch.voiceId === 'string' && patch.voiceId.trim()) {
      config.voiceId = patch.voiceId.trim();
    }
    if (typeof patch.readChatComments === 'boolean') {
      config.readChatComments = patch.readChatComments;
    }
    if (patch.chatCooldownMs !== undefined) {
      const cd = Number(patch.chatCooldownMs);
      if (Number.isFinite(cd) && cd >= 0 && cd <= 30000) {
        config.chatCooldownMs = Math.floor(cd);
      }
    }

    if (patch.clearApiKey === true) {
      config.elevenLabsApiKey = '';
      lastError = null;
    } else if (typeof patch.elevenLabsApiKey === 'string') {
      const candidate = patch.elevenLabsApiKey.trim();
      const currentMasked = maskApiKey(config.elevenLabsApiKey);
      // Only overwrite when user gives a real new key (not blank and not the masked placeholder)
      if (candidate && candidate !== currentMasked && !candidate.includes('...')) {
        config.elevenLabsApiKey = candidate;
        lastError = null;
      }
    }

    persistConfig();
    return getPublicConfig();
  }

  function rememberPhrase(cacheKey, entry) {
    if (phraseCache.has(cacheKey)) phraseCache.delete(cacheKey);
    phraseCache.set(cacheKey, entry);
    if (phraseCache.size > PHRASE_CACHE_LIMIT) {
      const oldestKey = phraseCache.keys().next().value;
      phraseCache.delete(oldestKey);
    }
  }

  function storeClip(buffer, mimeType, provider) {
    const clipId = crypto.randomBytes(10).toString('hex');
    clipStore.set(clipId, {
      buffer,
      mimeType,
      provider,
      createdAt: Date.now(),
    });
    if (clipStore.size > CLIP_STORE_LIMIT) {
      const oldestId = clipStore.keys().next().value;
      clipStore.delete(oldestId);
    }
    return clipId;
  }

  function getClip(clipId) {
    if (!clipId) return null;
    return clipStore.get(String(clipId)) || null;
  }

  function shouldSkipChat() {
    if (!config.readChatComments) return true;
    const now = Date.now();
    if (now - lastChatAt < config.chatCooldownMs) return true;
    return false;
  }

  function resolveTargetProvider(priority, forceProvider) {
    if (forceProvider === 'elevenlabs') {
      return config.elevenLabsApiKey ? 'elevenlabs' : 'free-id';
    }
    if (forceProvider === 'free-id' || forceProvider === 'free') {
      return 'free-id';
    }
    if (config.mode === 'free') return 'free-id';
    if (config.mode === 'elevenlabs') {
      return config.elevenLabsApiKey ? 'elevenlabs' : 'free-id';
    }
    // mode === 'smart'
    if (priority === 'high' && config.elevenLabsApiKey) {
      return 'elevenlabs';
    }
    return 'free-id';
  }

  async function callElevenLabs(text) {
    const url =
      `https://api.elevenlabs.io/v1/text-to-speech/${encodeURIComponent(config.voiceId)}` +
      '?output_format=mp3_44100_128';
    const voiceSettings = {
      stability: 0.50,
      similarity_boost: 0.78,
      style: 0.38,
      use_speaker_boost: true,
    };
    const send = (modelId, bodyText) =>
      fetchImpl(url, {
        method: 'POST',
        headers: {
          'xi-api-key': config.elevenLabsApiKey,
          'Content-Type': 'application/json',
          Accept: 'audio/mpeg',
        },
        body: JSON.stringify({
          text: bodyText,
          model_id: modelId,
          voice_settings: voiceSettings,
        }),
        signal: AbortSignal.timeout(8000),
      });

    let res = await send(config.modelId, text);
    if (!res.ok && config.modelId === 'eleven_v3' && [400, 403, 404, 422].includes(res.status)) {
      const cleanText = String(text || '').replace(/\[[^\]]+\]\s*/g, '').trim();
      res = await send(FALLBACK_MODEL_ID, cleanText);
    }

    if (!res.ok) {
      let detail = '';
      try {
        const body = await res.json();
        detail = body?.detail?.status || body?.detail?.message || body?.message || '';
        if (typeof detail !== 'string') detail = JSON.stringify(detail).slice(0, 80);
      } catch {
        detail = '';
      }
      const errMsg = `ElevenLabs HTTP ${res.status}${detail ? ` (${detail.slice(0, 80)})` : ''}`;
      throw new Error(errMsg);
    }

    const arrayBuf = await res.arrayBuffer();
    const buffer = Buffer.from(arrayBuf);
    if (!buffer.length) {
      throw new Error('ElevenLabs mengembalikan audio kosong');
    }
    return { buffer, mimeType: 'audio/mpeg', provider: 'elevenlabs' };
  }

  async function callFreeIndonesianTts(text) {
    const url =
      'https://translate.google.com/translate_tts?ie=UTF-8&client=tw-ob&tl=id&q=' +
      encodeURIComponent(text);
    const res = await fetchImpl(url, {
      method: 'GET',
      headers: {
        'User-Agent': 'Mozilla/5.0',
        Accept: 'audio/mpeg, audio/*;q=0.9',
      },
      signal: AbortSignal.timeout(6000),
    });

    if (!res.ok) {
      throw new Error(`Free TTS HTTP ${res.status}`);
    }

    const arrayBuf = await res.arrayBuffer();
    const buffer = Buffer.from(arrayBuf);
    if (!buffer.length) {
      throw new Error('Free TTS mengembalikan audio kosong');
    }
    return { buffer, mimeType: 'audio/mpeg', provider: 'free-id' };
  }

  async function synthesize({
    text,
    priority = 'normal',
    forceProvider = null,
    bypassCooldown = false,
  } = {}) {
    const cleanedText = sanitizeSpeechText(text, priority === 'high' ? 140 : 80);
    if (!cleanedText) return null;

    if (priority === 'normal' && !bypassCooldown && shouldSkipChat()) {
      return null;
    }

    if (priority === 'normal' && !bypassCooldown) {
      lastChatAt = Date.now();
    }

    const targetProvider = resolveTargetProvider(priority, forceProvider);
    const makeKey = (prov) =>
      crypto
        .createHash('sha256')
        .update(`${prov}|${prov === 'elevenlabs' ? config.voiceId : 'id'}|${prov === 'elevenlabs' ? config.modelId : 'g'}|${cleanedText.toLowerCase()}`)
        .digest('hex');

    const primaryKey = makeKey(targetProvider);
    const cached = phraseCache.get(primaryKey);
    if (cached) {
      stats.cacheHits += 1;
      const clipId = storeClip(cached.buffer, cached.mimeType, cached.provider);
      return {
        clipId,
        clipUrl: `/api/tts/clip/${clipId}`,
        provider: cached.provider,
        text: cleanedText,
        cached: true,
        priority,
      };
    }

    if (targetProvider === 'elevenlabs') {
      try {
        const audio = await callElevenLabs(cleanedText);
        lastError = null;
        stats.elevenLabsHits += 1;
        rememberPhrase(primaryKey, audio);
        const clipId = storeClip(audio.buffer, audio.mimeType, audio.provider);
        return {
          clipId,
          clipUrl: `/api/tts/clip/${clipId}`,
          provider: audio.provider,
          text: cleanedText,
          cached: false,
          priority,
        };
      } catch (err) {
        const msg = String(err?.message || 'Unknown error');
        lastError = msg;
        stats.fallbacks += 1;
        console.warn(`[TTS] ElevenLabs gagal (${msg}), beralih ke TTS Gratis Indonesia.`);
      }
    }

    const fallbackKey = makeKey('free-id');
    const cachedFallback = phraseCache.get(fallbackKey);
    if (cachedFallback) {
      stats.cacheHits += 1;
      const clipId = storeClip(cachedFallback.buffer, cachedFallback.mimeType, cachedFallback.provider);
      return {
        clipId,
        clipUrl: `/api/tts/clip/${clipId}`,
        provider: cachedFallback.provider,
        text: cleanedText,
        cached: true,
        priority,
      };
    }

    try {
      const audio = await callFreeIndonesianTts(cleanedText);
      stats.freeHits += 1;
      rememberPhrase(fallbackKey, audio);
      const clipId = storeClip(audio.buffer, audio.mimeType, audio.provider);
      return {
        clipId,
        clipUrl: `/api/tts/clip/${clipId}`,
        provider: audio.provider,
        text: cleanedText,
        cached: false,
        priority,
      };
    } catch (err) {
      console.warn(`[TTS] Fallback gratis gagal (${err?.message || 'network'}), pakai suara browser.`);
      return {
        clipId: null,
        clipUrl: null,
        provider: 'browser-fallback',
        text: cleanedText,
        cached: false,
        priority,
      };
    }
  }

  async function listElevenLabsVoices() {
    if (!config.elevenLabsApiKey) {
      throw new Error('API Key ElevenLabs belum diisi.');
    }

    const res = await fetchImpl('https://api.elevenlabs.io/v1/voices', {
      method: 'GET',
      headers: {
        'xi-api-key': config.elevenLabsApiKey,
        Accept: 'application/json',
      },
      signal: AbortSignal.timeout(7000),
    });

    if (!res.ok) {
      let detail = '';
      try {
        const body = await res.json();
        detail = body?.detail?.status || body?.detail?.message || '';
      } catch {
        detail = '';
      }
      const msg = `Gagal ambil daftar voice ElevenLabs (HTTP ${res.status}${detail ? `: ${detail}` : ''})`;
      lastError = msg;
      throw new Error(msg);
    }

    const data = await res.json();
    const voices = Array.isArray(data?.voices) ? data.voices : [];
    lastError = null;
    return voices.map((v) => ({
      voiceId: String(v.voice_id || ''),
      name: String(v.name || 'Unnamed'),
      category: String(v.category || 'premade'),
      labels: v.labels && typeof v.labels === 'object' ? v.labels : {},
    }));
  }

  loadConfig();

  return {
    getPublicConfig,
    updateConfig,
    synthesize,
    getClip,
    listElevenLabsVoices,
  };
}
