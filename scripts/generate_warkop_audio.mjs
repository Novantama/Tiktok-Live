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

const SAFETY_RESERVE_CREDITS = 3000;
const MODEL_ID = 'eleven_flash_v2_5';

// Existing ElevenLabs premade voices verified in Indonesian
const VOICES = {
  mas: 'pNInz6obpgDQGcFmaJgB',     // Mas Warkop (warm playful male)
  hype: 'IKne3meq5aSn9XLyUdCD',    // Energetic male hype / tukang parkir
  emak: 'EXAVITQu4vr4xnSDxMaL',    // Emak Razia female voice
  netizen: 'JBFqnCBsd6RMkjVDRZzb', // Narrator / announcer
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

const VOICE_SPECS = [
  { id: 'v_kopi', voice: 'mas', text: 'Siap bos, kopi hitam ngebul meluncur!' },
  { id: 'v_indomie', voice: 'mas', text: 'Indomie telor spesial langsung dari wajan!' },
  { id: 'v_gorengan', voice: 'mas', text: 'Gorengan panas nih, jangan diambil semua!' },
  { id: 'v_utang_kejar', voice: 'mas', text: 'Woi jangan kabur woi! Bayar dulu kopinya!' },
  { id: 'v_ngaku_ketahuan', voice: 'mas', text: 'Heh! Makan tiga ngaku satu! Sini kamu!' },
  { id: 'v_ngaku_lolos', voice: 'hype', text: 'Waduh, lolos nih trik gorengannya!' },
  { id: 'v_wifi', voice: 'mas', text: 'Password WiFi-nya: beli dulu bos!' },
  { id: 'v_mabar', voice: 'hype', text: 'Lag woi! Sinyal warkop nih bikin emosi!' },
  { id: 'v_catur_flip', voice: 'netizen', text: 'Skakmat! Papan caturnya kebalik!' },
  { id: 'v_curhat', voice: 'mas', text: 'Sabar ya bos, sini ngopi dulu biar tenang.' },
  { id: 'v_kucing_pus', voice: 'mas', text: 'Oyen manja banget nih minta dielus.' },
  { id: 'v_kucing_hus', voice: 'hype', text: 'Aduh Oyen marah! Kabur!' },
  { id: 'v_parkir', voice: 'hype', text: 'Priiit! Parkirnya dua ribu bos!' },
  { id: 'v_pengamen', voice: 'netizen', text: 'Pengamen ukulele fals datang! Komen maaf!' },
  { id: 'v_byarpet', voice: 'mas', text: 'Waduh mati lampu! Awas gorengan ilang!' },
  { id: 'v_cabai', voice: 'hype', text: 'Huh hah! Kebanyakan cabai rawit nih!' },
  { id: 'v_emak_razia', voice: 'emak', text: 'Pak! Pulang! Nongkrong mulu!' },
  { id: 'v_borong_sultan', voice: 'netizen', text: 'Alhamdulillah! Satu warkop diborong Bos Besar!' },
  { id: 'v_naik_kelas', voice: 'netizen', text: 'Mantap! Warkop kita naik kelas!' },
  { id: 'v_pocong', voice: 'hype', text: 'Waduh, Mas Pocong susah duduk di bangku plastik!' },
  { id: 'v_kunti', voice: 'mas', text: 'Mbak Kunti ketawa, kirain lagi curhat!' },
  { id: 'v_tahu_emas', voice: 'hype', text: 'Tahu isi emas terakhir berhasil disikat!' },
  { id: 'v_masak_sukses', voice: 'mas', text: 'Sepuluh Indomie beres! Makan gratis semua!' },
  { id: 'v_jodoh', voice: 'netizen', text: 'Cie! Candlelight dinner gorengan nih!' },
  { id: 'v_hansip', voice: 'hype', text: 'Aman mas? Ronda malam dulu!' },
  { id: 'v_gacha', voice: 'mas', text: 'Racikan spesial anti mainstream meluncur!' },
];

function loadApiKey() {
  if (process.env.ELEVENLABS_API_KEY) return process.env.ELEVENLABS_API_KEY.trim();
  if (fs.existsSync(TTS_CONFIG_PATH)) {
    const parsed = JSON.parse(fs.readFileSync(TTS_CONFIG_PATH, 'utf8'));
    if (parsed?.elevenLabsApiKey) return String(parsed.elevenLabsApiKey).trim();
  }
  return '';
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
  if (!res.ok) {
    throw new Error(`SFX ${spec.id} HTTP ${res.status}`);
  }
  const buf = Buffer.from(await res.arrayBuffer());
  fs.writeFileSync(outPath, buf);
  return buf.length;
}

async function genVoice(apiKey, spec, outPath) {
  const voiceId = VOICES[spec.voice] || VOICES.mas;
  const res = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${voiceId}?output_format=mp3_44100_128`, {
    method: 'POST',
    headers: {
      'xi-api-key': apiKey,
      'Content-Type': 'application/json',
      Accept: 'audio/mpeg',
    },
    body: JSON.stringify({
      text: spec.text,
      model_id: MODEL_ID,
      voice_settings: {
        stability: 0.42,
        similarity_boost: 0.78,
        style: 0.35,
      },
    }),
  });
  if (!res.ok) {
    throw new Error(`Voice ${spec.id} HTTP ${res.status}`);
  }
  const buf = Buffer.from(await res.arrayBuffer());
  fs.writeFileSync(outPath, buf);
  return buf.length;
}

async function main() {
  fs.mkdirSync(BGM_DIR, { recursive: true });
  fs.mkdirSync(SFX_DIR, { recursive: true });
  fs.mkdirSync(VOICE_DIR, { recursive: true });

  const apiKey = loadApiKey();
  if (!apiKey) {
    console.error('Missing ElevenLabs API key in .tts-config.json or ELEVENLABS_API_KEY.');
    process.exit(1);
  }

  const before = await getRemainingCredits(apiKey);
  console.log(`ElevenLabs credits before: ${before.remaining} / ${before.limit} remaining`);
  let estRemaining = before.remaining;

  const manifest = { bgm: {}, sfx: {}, voice: {}, generatedAt: new Date().toISOString() };
  let generatedCount = 0;

  // BGM
  for (const spec of BGM_SPECS) {
    const outPath = path.join(BGM_DIR, `${spec.id}.mp3`);
    if (!fs.existsSync(outPath)) {
      if (estRemaining < SAFETY_RESERVE_CREDITS) {
        console.warn(`Stopping BGM generation to preserve reserve (~${estRemaining} left).`);
        break;
      }
      await genSfx(apiKey, spec, outPath);
      estRemaining -= Math.ceil(spec.duration_seconds * 40);
      generatedCount += 1;
      console.log(`[BGM] ${spec.id}.mp3 OK`);
    }
    manifest.bgm[spec.id] = `/assets/audio/bgm/${spec.id}.mp3`;
  }

  // SFX
  for (const spec of SFX_SPECS) {
    const outPath = path.join(SFX_DIR, `${spec.id}.mp3`);
    if (!fs.existsSync(outPath)) {
      if (estRemaining < SAFETY_RESERVE_CREDITS) {
        console.warn(`Stopping SFX generation to preserve reserve (~${estRemaining} left).`);
        break;
      }
      await genSfx(apiKey, spec, outPath);
      estRemaining -= Math.ceil(spec.duration_seconds * 40);
      generatedCount += 1;
      console.log(`[SFX] ${spec.id}.mp3 OK`);
    }
    manifest.sfx[spec.id] = `/assets/audio/sfx/${spec.id}.mp3`;
  }

  // Voice
  for (const spec of VOICE_SPECS) {
    const outPath = path.join(VOICE_DIR, `${spec.id}.mp3`);
    if (!fs.existsSync(outPath)) {
      if (estRemaining < SAFETY_RESERVE_CREDITS) {
        console.warn(`Stopping voice generation to preserve reserve (~${estRemaining} left).`);
        break;
      }
      await genVoice(apiKey, spec, outPath);
      estRemaining -= Math.ceil(spec.text.length * 0.6);
      generatedCount += 1;
      console.log(`[VOICE] ${spec.id}.mp3 OK`);
      await new Promise((r) => setTimeout(r, 180));
    }
    manifest.voice[spec.id] = `/assets/audio/voice/${spec.id}.mp3`;
  }

  fs.writeFileSync(MANIFEST_PATH, JSON.stringify(manifest, null, 2), 'utf8');
  const after = await getRemainingCredits(apiKey);
  console.log(`Done! Generated ${generatedCount} new files. Credits after: ${after.remaining} / ${after.limit} remaining.`);
}

main().catch((err) => {
  console.error('Audio generation failed:', err?.message || err);
  process.exit(1);
});
