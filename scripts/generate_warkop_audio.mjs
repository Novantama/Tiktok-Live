import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');
const AUDIO_DIR = path.join(ROOT, 'public', 'assets', 'audio');
const BGM_DIR = path.join(AUDIO_DIR, 'bgm');
const SFX_DIR = path.join(AUDIO_DIR, 'sfx');
const VOICE_DIR = path.join(AUDIO_DIR, 'voice');
const MANIFEST_PATH = path.join(AUDIO_DIR, 'manifest.json');
const TTS_CONFIG_PATH = path.join(ROOT, '.tts-config.json');

const PRIMARY_MODEL_ID = 'eleven_v3';
const FALLBACK_MODEL_ID = 'eleven_multilingual_v2';
const FORCE_VOICE = process.argv.includes('--force-voice');
const SAMPLE_ONLY = process.argv.includes('--sample');
const SAMPLE_IDS = new Set(['v_kopi', 'v_utang_kejar', 'v_emak_razia']);

// Minimum safety floor so we never hard-fail mid-sample
const SAFETY_RESERVE_CREDITS = SAMPLE_ONLY ? 500 : 100;

// Stability kept cleanly in 0.45-0.65 so Indonesian articulation stays crisp
const ROLE_SETTINGS = {
  mas: { stability: 0.50, similarity_boost: 0.78, style: 0.35, use_speaker_boost: true },
  hype: { stability: 0.50, similarity_boost: 0.78, style: 0.42, use_speaker_boost: true },
  emak: { stability: 0.52, similarity_boost: 0.78, style: 0.45, use_speaker_boost: true },
};

const BGM_SPECS = [
  {
    id: 'bgm_warkop_chill',
    title: 'Warkop Malam Santai',
    duration_seconds: 12,
    prompt_influence: 0.45,
    prompt: 'Cozy warm Indonesian street night cafe warkop background music, gentle acoustic guitar strumming, soft lo-fi percussion, friendly relaxed comedic vibe, seamless loop, no vocals',
  },
];

const SFX_SPECS = [
  { id: 'sfx_wajan_sreng', duration_seconds: 1.8, prompt: 'Hot wok sizzling instant noodles frying sound effect, crisp kitchen cooking sizzle, clean game SFX' },
  { id: 'sfx_gelas_aduk', duration_seconds: 1.5, prompt: 'Spoon clinking and stirring inside a glass coffee cup, bright ceramic glass chime sound effect' },
  { id: 'sfx_peluit_parkir', duration_seconds: 1.5, prompt: 'Short sharp street parking attendant referee whistle blow twice, comedic Indonesian street SFX' },
  { id: 'sfx_sapu_plak', duration_seconds: 1.2, prompt: 'Funny cartoon broom slap whack bonk impact sound effect, playful slapstick comedy' },
  { id: 'sfx_meong_oren', duration_seconds: 1.4, prompt: 'Cheeky playful orange tabby cat meow sound effect, crisp cute animal SFX' },
  { id: 'sfx_ukulele_fals', duration_seconds: 2.2, prompt: 'Comedic slightly out-of-tune amateur ukulele strumming chord progression, funny street busker SFX' },
  { id: 'sfx_kompor_duar', duration_seconds: 2.0, prompt: 'Funny cartoon kitchen stove pop explosion poof with sizzling smoke whoosh, playful game SFX' },
  { id: 'sfx_sound_horeg', duration_seconds: 2.5, prompt: 'Heavy booming Indonesian street sound system bass drop jedag jedug beat loop snippet, energetic comedic party SFX' },
  { id: 'sfx_kentongan', duration_seconds: 1.5, prompt: 'Indonesian bamboo night watchman kentongan woodblock knocking tok tok tok alert sound effect' },
  { id: 'sfx_ojol_ting', duration_seconds: 1.2, prompt: 'Bright cheerful delivery app order incoming phone notification ding chime sound effect' },
];

export const VOICE_SPECS = [
  // === 1. KOMENTAR PESANAN (6 klip) ===
  {
    id: 'v_kopi',
    voice: 'mas',
    text: '[cheerfully] Siap bos! Kopi hitam panas ngebul, langsung meluncur ke meja...',
  },
  {
    id: 'v_indomie',
    voice: 'mas',
    text: '[excited] Siap bos! Indomie telor setengah matang... bau kuahnya udah bikin laper nih!',
  },
  {
    id: 'v_es_teh',
    voice: 'mas',
    text: '[cheerfully] Es teh manis jumbo meluncur! Awas keselek es batunya ya...',
  },
  {
    id: 'v_gorengan',
    voice: 'mas',
    text: '[warmly] Nih, bakwan sama tahu isi masih anget... [chuckles] ambil aja, tapi ngaku yang jujur ya!',
  },
  {
    id: 'v_nambah',
    voice: 'mas',
    text: '[laughs] Wah, porsi kuli nih! Siap bos, nambah lagi langsung tak buatin...',
  },
  {
    id: 'v_gacha',
    voice: 'mas',
    text: '[mischievously] Minta menu rahasia ya? Hehe... racikan spesial chef warmindo, jangan kaget sama rasanya!',
  },

  // === 2. KOMENTAR KOMEDI & SOSIAL (12 klip) ===
  {
    id: 'v_utang_kejar',
    voice: 'mas',
    text: '[shouting] Woi! Jangan kabur woi! [panicked] Bayar dulu kopinya, sini kamu tak kejar pakai sapu!',
  },
  {
    id: 'v_kasbon_kena',
    voice: 'mas',
    text: '[laughs] Nah, kena kan! Gara-gara kasbon, sana cuci piring di pojok dulu...',
  },
  {
    id: 'v_ngaku_ketahuan',
    voice: 'mas',
    text: '[gasps] Heh! Aku lihat ya, tadi makan bakwan tiga kok jarinya cuma satu? [shouting] Sini kamu!',
  },
  {
    id: 'v_ngaku_lolos',
    voice: 'hype',
    text: '[chuckles] Waduh... lolos nih trik gorengannya! Hoki banget sih hari ini...',
  },
  {
    id: 'v_wifi',
    voice: 'mas',
    text: '[sarcastically] Nanya wai-fai mulu... nih password-nya, beli dulu bos! Huruf kecil semua...',
  },
  {
    id: 'v_mabar',
    voice: 'hype',
    text: '[panicked] Lag woi, lag! Aduh sinyal warmindo nih bikin emosi aja...',
  },
  {
    id: 'v_catur_flip',
    voice: 'hype',
    text: '[excited] Skakmat! [gasps] Lah... papan caturnya malah dibalik semua woi!',
  },
  {
    id: 'v_curhat',
    voice: 'mas',
    text: '[sighs] [softly] Sabar ya bro... nih ambil tisu dulu. Yang penting perut kenyang, soal jodoh urusan belakangan...',
  },
  {
    id: 'v_nyanyi',
    voice: 'hype',
    text: '[cheerfully] Asyik! Panggung mini udah nyala... ayo goyang santai dulu bos!',
  },
  {
    id: 'v_jodoh',
    voice: 'mas',
    text: '[excited] Cieee... ada yang ketemu jodoh di warmindo nih! [chuckles] Aku pasangin lilin biar romantis ya...',
  },
  {
    id: 'v_kucing_pus',
    voice: 'mas',
    text: '[warmly] Oyen manja banget nih... langsung tidur di pangkuan, awas nggak boleh bangun ya!',
  },
  {
    id: 'v_kucing_hus',
    voice: 'hype',
    text: '[laughs] Waduh, dibilangin jangan galak sama kucing oren... tuh kan dikejar balik!',
  },

  // === 3. INTERAKSI TIKTOK: FOLLOW & TAP BOOST (2 klip) ===
  {
    id: 'v_follow',
    voice: 'mas',
    text: '[warmly] Makasih udah follow ya! Selamat datang, sekarang resmi jadi pelanggan tetap warmindo...',
  },
  {
    id: 'v_tap_boost',
    voice: 'mas',
    text: '[excited] Mantap! Semangat membara... mode masak ngebut dua kali lipat aktif!',
  },

  // === 4. GIFT TIER 1-5 & MEKANIK ISENG (11 klip) ===
  {
    id: 'v_vip_kilat',
    voice: 'mas',
    text: '[cheerfully] Pesanan vi-ai-pi kilat datang! Langsung didahulukan pakai piring berkilau ya bos...',
  },
  {
    id: 'v_tebus_piring',
    voice: 'mas',
    text: '[warmly] Alhamdulillah, ada yang baik hati nebus buronan kasbon! Udah sana, bebas duduk lagi...',
  },
  {
    id: 'v_tambah_piring',
    voice: 'hype',
    text: '[mischievously] Hehehe... ada yang iseng nambahin piring kotor nih! Semangat nyucinya ya bro!',
  },
  {
    id: 'v_traktir_meja',
    voice: 'mas',
    text: '[excited] Asyik! Ada orang baik traktir satu meja! Ayo semuanya, makan gratis...',
  },
  {
    id: 'v_cabai',
    voice: 'hype',
    text: '[mischievously] Hehe... pesanan jahil nih, cabai rawit sepuluh biji! Siap-siap nyembur api ya...',
  },
  {
    id: 'v_kucing_nyolong',
    voice: 'mas',
    text: '[panicked] Aduh! Kucing oren, turun nggak kamu! [shouting] Jangan nyolong bakwan pelanggan woi!',
  },
  {
    id: 'v_emak_razia',
    voice: 'emak',
    text: '[shouting] Paaak! Pulang sekarang! Nongkrong mulu dari tadi! [angry] Bubar, pulang semua!',
  },
  {
    id: 'v_kompor_meledak',
    voice: 'mas',
    text: '[gasps] Waduh, kebanyakan gas nih... awas meledak! [laughs] Astaga, rambutnya pada kribo semua!',
  },
  {
    id: 'v_tumpeng',
    voice: 'hype',
    text: '[excited] Wah gila! Nasi tumpeng raksasa turun di tengah warmindo! Pesta besar malam ini...',
  },
  {
    id: 'v_sound_horeg',
    voice: 'hype',
    text: '[excited] Awas minggir! Truk tahu bulat pakai sound horeg lewat... [laughs] gelasnya pada getar semua woi!',
  },
  {
    id: 'v_borong_sultan',
    voice: 'mas',
    text: '[excited] Alhamdulillah! Warmindo diborong Bos Besar! Gelar karpet merah, semua utang kasbon hari ini resmi lunas!',
  },

  // === 5. EVENT RANDOM, CAMEO, MINI-GAME, SHIFT & LEVEL (11 klip) ===
  {
    id: 'v_parkir',
    voice: 'hype',
    text: '[cheerfully] Priiit! Terus, terus... parkirnya dua ribu bos! Jangan kabur ya...',
  },
  {
    id: 'v_pengamen',
    voice: 'hype',
    text: '[sighs] Aduh... pengamen ukulele fals datang lagi. Ayo kompak komen maaf biar dia jalan!',
  },
  {
    id: 'v_hujan_bocor',
    voice: 'mas',
    text: '[panicked] Lho, hujan deras! Eh tendanya bocor tuh... bentar bos, tak ambilin ember dulu!',
  },
  {
    id: 'v_byarpet',
    voice: 'mas',
    text: '[gasps] Lho, kok mati lampu? Aduh byarpet lagi... [chuckles] pegangin gorengannya masing-masing ya!',
  },
  {
    id: 'v_ojol',
    voice: 'hype',
    text: '[cheerfully] Ting! Alhamdulillah orderan masuk... duluan ya mas, gaskeun!',
  },
  {
    id: 'v_hansip',
    voice: 'mas',
    text: '[warmly] Eh Pak Hansip ronda malam... aman pak! [chuckles] Tuh buronan kasbon langsung pada ngumpet.',
  },
  {
    id: 'v_tahu_emas',
    voice: 'hype',
    text: '[excited] Mantap! Tahu isi emas terakhir berhasil disikat! Yang lain sabar ya...',
  },
  {
    id: 'v_masak_sukses',
    voice: 'mas',
    text: '[excited] Sepuluh Indomie beres tepat waktu! Hebat banget kalian, ayo makan gratis...',
  },
  {
    id: 'v_pocong',
    voice: 'hype',
    text: '[whispering] Eh, eh... itu Mas Pocong mau beli Indomie, [chuckles] tapi susah duduk di bangku plastik!',
  },
  {
    id: 'v_kunti',
    voice: 'mas',
    text: '[warmly] Aduh Mbak Kunti ketawa terus... kirain lagi curhat galau, mau pesan teh hangat mbak?',
  },
  {
    id: 'v_naik_kelas',
    voice: 'mas',
    text: '[excited] Alhamdulillah, omzet tembus target! Warmindo kita resmi naik kelas bos!',
  },
];

function loadTtsConfig() {
  try {
    if (fs.existsSync(TTS_CONFIG_PATH)) {
      return JSON.parse(fs.readFileSync(TTS_CONFIG_PATH, 'utf8'));
    }
  } catch { /* ignore */ }
  return {};
}

function saveTtsConfig(cfg) {
  try {
    fs.writeFileSync(TTS_CONFIG_PATH, JSON.stringify(cfg, null, 2), 'utf8');
  } catch (err) {
    console.warn('[TTS] Gagal menyimpan .tts-config.json:', err?.message || 'write error');
  }
}

function loadApiKey(cfg) {
  if (process.env.ELEVENLABS_API_KEY) return process.env.ELEVENLABS_API_KEY.trim();
  if (cfg?.elevenLabsApiKey) return String(cfg.elevenLabsApiKey).trim();
  return '';
}

function stripAudioTags(text) {
  return String(text || '').replace(/\[[^\]]+\]\s*/g, '').replace(/\s+/g, ' ').trim();
}

async function getRemainingCredits(apiKey) {
  const res = await fetch('https://api.elevenlabs.io/v1/user/subscription', {
    headers: { 'xi-api-key': apiKey },
  });
  if (!res.ok) throw new Error(`Subscription check HTTP ${res.status}`);
  const data = await res.json();
  const limit = Number(data.character_limit || 0);
  const used = Number(data.character_count || 0);
  return { limit, used, remaining: Math.max(0, limit - used) };
}

/**
 * Query ElevenLabs Shared Voice Library for native Indonesian voices,
 * pick best mas / hype / emak roles, auto-add them to account if missing,
 * and persist selected voice IDs in .tts-config.json.
 */
async function resolveNativeIndonesianVoices(apiKey, cfg) {
  const existingMap = cfg?.nativeVoices || {};
  const accRes = await fetch('https://api.elevenlabs.io/v1/voices', {
    headers: { 'xi-api-key': apiKey },
  });
  const accData = accRes.ok ? await accRes.json() : { voices: [] };
  const accountIds = new Set((accData.voices || []).map((v) => v.voice_id));

  // If all 3 saved native voices are already in the account, reuse them!
  if (
    existingMap.mas && accountIds.has(existingMap.mas) &&
    existingMap.hype && accountIds.has(existingMap.hype) &&
    existingMap.emak && accountIds.has(existingMap.emak)
  ) {
    return existingMap;
  }

  const libRes = await fetch(
    'https://api.elevenlabs.io/v1/shared-voices?language=id&sort=usage_character_count_1y&page_size=20',
    { headers: { 'xi-api-key': apiKey } },
  );
  if (!libRes.ok) {
    throw new Error(`Shared Voice Library HTTP ${libRes.status}`);
  }
  const libData = await libRes.json();
  const voices = Array.isArray(libData?.voices) ? libData.voices : [];
  if (!voices.length) {
    throw new Error('Tidak ada voice Bahasa Indonesia ditemukan di ElevenLabs Shared Library');
  }

  const pickBest = (candidates, usedIds) =>
    candidates.find((v) => v.voice_id && !usedIds.has(v.voice_id)) || null;

  const used = new Set();
  const males = voices.filter((v) => v.gender === 'male');
  const females = voices.filter((v) => v.gender === 'female');

  // mas: conversational / friendly Indonesian male (25-35 vibe)
  const masChoice =
    pickBest(males.filter((v) => /conversational/i.test(v.use_case || '') || /zan|friendly|warm/i.test(v.name || '')), used) ||
    pickBest(males.filter((v) => v.age === 'middle_aged'), used) ||
    pickBest(males, used);
  if (masChoice) used.add(masChoice.voice_id);

  // hype: energetic / expressive young Indonesian male
  const hypeChoice =
    pickBest(males.filter((v) => /expressive|cheerful|social_media/i.test(`${v.name} ${v.use_case}`)), used) ||
    pickBest(males.filter((v) => v.age === 'young'), used) ||
    pickBest(males, used);
  if (hypeChoice) used.add(hypeChoice.voice_id);

  // emak: expressive Indonesian female (middle_aged preferred for emak-emak vibe)
  const emakChoice =
    pickBest(females.filter((v) => v.age === 'middle_aged' && /social_media|witty|expressive|clear/i.test(`${v.name} ${v.use_case}`)), used) ||
    pickBest(females.filter((v) => v.age === 'middle_aged'), used) ||
    pickBest(females, used);
  if (emakChoice) used.add(emakChoice.voice_id);

  const chosen = { mas: masChoice, hype: hypeChoice, emak: emakChoice };
  const resultIds = {};
  const resultMeta = {};

  for (const [role, entry] of Object.entries(chosen)) {
    if (!entry) continue;
    const vid = entry.voice_id;
    const pubId = entry.public_owner_id;
    if (!accountIds.has(vid) && pubId) {
      const addRes = await fetch(`https://api.elevenlabs.io/v1/voices/add/${encodeURIComponent(pubId)}/${encodeURIComponent(vid)}`, {
        method: 'POST',
        headers: {
          'xi-api-key': apiKey,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ new_name: `Warkop ${role.toUpperCase()} - ${entry.name.split('-')[0].trim()}` }),
      });
      if (!addRes.ok) {
        const body = await addRes.text().catch(() => '');
        console.warn(`[VOICE LIB] Gagal menambahkan ${role} (${vid}) HTTP ${addRes.status}: ${body.slice(0, 120)}`);
      } else {
        accountIds.add(vid);
        console.log(`[VOICE LIB] Ditambahkan ke akun: ${role} -> ${entry.name} (${vid})`);
      }
    }
    resultIds[role] = vid;
    resultMeta[role] = { voiceId: vid, name: entry.name, gender: entry.gender, age: entry.age };
  }

  // Persist native Indonesian voice IDs to .tts-config.json
  const nextCfg = {
    ...cfg,
    modelId: PRIMARY_MODEL_ID,
    voiceId: resultIds.mas || cfg.voiceId,
    nativeVoices: resultIds,
    nativeVoiceMeta: resultMeta,
  };
  saveTtsConfig(nextCfg);
  console.log('[VOICE LIB] Disimpan ke .tts-config.json:', JSON.stringify(resultMeta));
  return resultIds;
}

async function genSfx(apiKey, spec, outPath) {
  const res = await fetch('https://api.elevenlabs.io/v1/sound-generation', {
    method: 'POST',
    headers: {
      'xi-api-key': apiKey,
      'Content-Type': 'application/json',
      Accept: 'audio/mpeg',
    },
    body: JSON.stringify({
      text: spec.prompt,
      duration_seconds: spec.duration_seconds,
      prompt_influence: spec.prompt_influence ?? 0.45,
    }),
  });
  if (!res.ok) throw new Error(`SFX ${spec.id} HTTP ${res.status}`);
  const buf = Buffer.from(await res.arrayBuffer());
  fs.writeFileSync(outPath, buf);
  return buf.length;
}

async function callTtsOnce(apiKey, voiceId, text, modelId, settings) {
  return fetch(`https://api.elevenlabs.io/v1/text-to-speech/${encodeURIComponent(voiceId)}?output_format=mp3_44100_128`, {
    method: 'POST',
    headers: {
      'xi-api-key': apiKey,
      'Content-Type': 'application/json',
      Accept: 'audio/mpeg',
    },
    body: JSON.stringify({
      text,
      model_id: modelId,
      voice_settings: settings,
    }),
  });
}

// Fallback premade voices used ONLY when ElevenLabs returns HTTP 402
// ("Free users cannot use library voices via the API").
// On paid plans, native Indonesian Shared Library voices are used automatically.
const FREE_TIER_FALLBACK_VOICES = {
  mas: 'pNInz6obpgDQGcFmaJgB',   // energetic playful male
  hype: 'IKne3meq5aSn9XLyUdCD',  // hype expressive male
  emak: 'EXAVITQu4vr4xnSDxMaL',  // expressive female
};

async function genVoice(apiKey, voiceIds, spec, outPath, activeModelRef, apiPlanRef) {
  let voiceId = apiPlanRef.freeFallback
    ? (FREE_TIER_FALLBACK_VOICES[spec.voice] || FREE_TIER_FALLBACK_VOICES.mas)
    : (voiceIds[spec.voice] || FREE_TIER_FALLBACK_VOICES[spec.voice]);
  const settings = ROLE_SETTINGS[spec.voice] || ROLE_SETTINGS.mas;

  // Try primary model (eleven_v3 with inline audio tags)
  let modelUsed = activeModelRef.current;
  let textToSend = modelUsed === 'eleven_v3' ? spec.text : stripAudioTags(spec.text);
  let res = await callTtsOnce(apiKey, voiceId, textToSend, modelUsed, settings);

  // If free tier blocks library voices via API (HTTP 402), auto-fallback to premade voices while keeping eleven_v3!
  if (!res.ok && res.status === 402 && !apiPlanRef.freeFallback) {
    const errText = await res.text().catch(() => '');
    console.warn(`[FREE TIER FALLBACK] Library voice diblokir API (HTTP 402). Beralih ke fallback voice (tetap ${modelUsed} + Audio Tags)...`);
    apiPlanRef.freeFallback = true;
    voiceId = FREE_TIER_FALLBACK_VOICES[spec.voice] || FREE_TIER_FALLBACK_VOICES.mas;
    res = await callTtsOnce(apiKey, voiceId, textToSend, modelUsed, settings);
    if (!res.ok && errText) {
      console.warn('Original 402:', errText.slice(0, 120));
    }
  }

  // Automatic fallback to eleven_multilingual_v2 if account rejects eleven_v3
  if (!res.ok && modelUsed === PRIMARY_MODEL_ID && [400, 403, 404, 422].includes(res.status)) {
    const errText = await res.text().catch(() => '');
    console.warn(`[MODEL FALLBACK] ${PRIMARY_MODEL_ID} HTTP ${res.status} (${errText.slice(0, 100)}). Beralih ke ${FALLBACK_MODEL_ID}...`);
    activeModelRef.current = FALLBACK_MODEL_ID;
    modelUsed = FALLBACK_MODEL_ID;
    textToSend = stripAudioTags(spec.text);
    res = await callTtsOnce(apiKey, voiceId, textToSend, modelUsed, settings);
  }

  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new Error(`Voice ${spec.id} (${modelUsed}) HTTP ${res.status}: ${errText.slice(0, 140)}`);
  }

  const buf = Buffer.from(await res.arrayBuffer());
  fs.writeFileSync(outPath, buf);
  return { bytes: buf.length, modelUsed };
}

async function main() {
  fs.mkdirSync(BGM_DIR, { recursive: true });
  fs.mkdirSync(SFX_DIR, { recursive: true });
  fs.mkdirSync(VOICE_DIR, { recursive: true });

  const cfg = loadTtsConfig();
  const apiKey = loadApiKey(cfg);
  if (!apiKey) {
    console.error('Missing ElevenLabs API key in .tts-config.json or ELEVENLABS_API_KEY.');
    process.exit(1);
  }

  const voiceIds = await resolveNativeIndonesianVoices(apiKey, cfg);
  const before = await getRemainingCredits(apiKey);
  console.log(`ElevenLabs credits before: ${before.remaining} / ${before.limit} remaining`);
  let estRemaining = before.remaining;

  const manifest = {
    model: PRIMARY_MODEL_ID,
    nativeVoices: voiceIds,
    bgm: {},
    sfx: {},
    voice: {},
    generatedAt: new Date().toISOString(),
  };
  let generatedCount = 0;

  // Keep existing BGM/SFX references intact when running --sample
  for (const spec of BGM_SPECS) {
    const outPath = path.join(BGM_DIR, `${spec.id}.mp3`);
    if (!SAMPLE_ONLY && !fs.existsSync(outPath) && estRemaining >= SAFETY_RESERVE_CREDITS) {
      await genSfx(apiKey, spec, outPath);
      estRemaining -= Math.ceil(spec.duration_seconds * 40);
      generatedCount += 1;
      console.log(`[BGM] ${spec.id}.mp3 OK`);
    }
    if (fs.existsSync(outPath)) manifest.bgm[spec.id] = `/assets/audio/bgm/${spec.id}.mp3`;
  }

  for (const spec of SFX_SPECS) {
    const outPath = path.join(SFX_DIR, `${spec.id}.mp3`);
    if (!SAMPLE_ONLY && !fs.existsSync(outPath) && estRemaining >= SAFETY_RESERVE_CREDITS) {
      await genSfx(apiKey, spec, outPath);
      estRemaining -= Math.ceil(spec.duration_seconds * 40);
      generatedCount += 1;
      console.log(`[SFX] ${spec.id}.mp3 OK`);
    }
    if (fs.existsSync(outPath)) manifest.sfx[spec.id] = `/assets/audio/sfx/${spec.id}.mp3`;
  }

  // Generate voice clips (all 42, or just 3 sample clips when --sample is passed)
  const activeModelRef = { current: PRIMARY_MODEL_ID };
  const apiPlanRef = { freeFallback: false };
  const targetVoices = SAMPLE_ONLY
    ? VOICE_SPECS.filter((s) => SAMPLE_IDS.has(s.id))
    : VOICE_SPECS;

  if (SAMPLE_ONLY) {
    console.log(`[SAMPLE MODE] Men-generate ${targetVoices.length} klip uji coba: ${targetVoices.map((s) => s.id).join(', ')}`);
  }

  let budgetExhausted = false;
  for (const spec of VOICE_SPECS) {
    const outPath = path.join(VOICE_DIR, `${spec.id}.mp3`);
    const shouldGenerate = !budgetExhausted && (SAMPLE_ONLY
      ? SAMPLE_IDS.has(spec.id)
      : (FORCE_VOICE || !fs.existsSync(outPath)));

    if (shouldGenerate) {
      if (estRemaining < SAFETY_RESERVE_CREDITS) {
        console.warn(`Stopping voice generation to preserve reserve (~${estRemaining} left).`);
        budgetExhausted = true;
      } else {
        const { bytes, modelUsed } = await genVoice(apiKey, voiceIds, spec, outPath, activeModelRef, apiPlanRef);
        estRemaining -= stripAudioTags(spec.text).length;
        generatedCount += 1;
        console.log(`[VOICE:${spec.voice}:${modelUsed}] ${spec.id}.mp3 OK (${Math.round(bytes / 1024)} KB)`);
        await new Promise((r) => setTimeout(r, 240));
      }
    }
    if (fs.existsSync(outPath)) {
      manifest.voice[spec.id] = `/assets/audio/voice/${spec.id}.mp3`;
    }
  }

  manifest.model = activeModelRef.current;

  // Preserve WAV SFX merged from warkop-chaos-3d zip
  const sfxWavFiles = fs.readdirSync(SFX_DIR).filter((f) => f.endsWith('.wav'));
  if (sfxWavFiles.length > 0) {
    manifest.sfx_wav = {};
    for (const f of sfxWavFiles) {
      const id = f.replace(/\.wav$/, '');
      manifest.sfx_wav[id] = `/assets/audio/sfx/${f}`;
      if (!manifest.sfx[id]) manifest.sfx[id] = `/assets/audio/sfx/${f}`;
    }
  }

  fs.writeFileSync(MANIFEST_PATH, JSON.stringify(manifest, null, 2), 'utf8');
  console.log(`Done! Generated ${generatedCount} files (model: ${activeModelRef.current}). Est. remaining: ~${Math.max(0, estRemaining)} / ${before.limit}.`);
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === path.resolve(__filename);
if (isMain) {
  main().catch((err) => {
    console.error('Audio generation failed:', err?.message || err);
    process.exit(1);
  });
}
