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

const SAFETY_RESERVE_CREDITS = 1500;
const MODEL_ID = 'eleven_multilingual_v2';
const FORCE_VOICE = process.argv.includes('--force-voice');

// Preset emosi sesuai GDD Warkop Chaos 3D (halaman 16-19)
const EMO = {
  santai: { stability: 0.45, similarity_boost: 0.75, style: 0.35, use_speaker_boost: true },
  semangat: { stability: 0.38, similarity_boost: 0.75, style: 0.45, use_speaker_boost: true },
  hangat: { stability: 0.50, similarity_boost: 0.75, style: 0.30, use_speaker_boost: true },
  panik: { stability: 0.28, similarity_boost: 0.75, style: 0.62, use_speaker_boost: true },
  heboh: { stability: 0.32, similarity_boost: 0.75, style: 0.58, use_speaker_boost: true },
  jahil: { stability: 0.35, similarity_boost: 0.75, style: 0.52, use_speaker_boost: true },
  megah: { stability: 0.35, similarity_boost: 0.75, style: 0.58, use_speaker_boost: true },
  bingung: { stability: 0.36, similarity_boost: 0.75, style: 0.48, use_speaker_boost: true },
};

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
  { id: 'v_kopi', voice: 'mas', preset: 'santai', text: 'Siap bos! Kopi hitam panas ngebul, meluncur ke meja!' },
  { id: 'v_indomie', voice: 'mas', preset: 'semangat', text: 'Siap bos! Indomie telor setengah matang, langsung meluncur!' },
  { id: 'v_gorengan', voice: 'mas', preset: 'semangat', text: 'Nih, bakwan sama tahu isi masih anget! Ambil aja, tapi ngaku yang jujur ya!' },
  { id: 'v_utang_kejar', voice: 'mas', preset: 'panik', text: 'Woi! Jangan kabur woi! Bayar dulu kopinya, sini kamu tak kejar pakai sapu!' },
  { id: 'v_ngaku_ketahuan', voice: 'mas', preset: 'panik', text: 'Heh! Aku lihat ya, tadi makan bakwan tiga kok jarinya cuma satu? Sini kamu!' },
  { id: 'v_ngaku_lolos', voice: 'hype', preset: 'heboh', text: 'Waduh... lolos nih trik gorengannya! Hoki banget!' },
  { id: 'v_wifi', voice: 'mas', preset: 'santai', text: 'Nanya Wi-Fi mulu... nih password-nya: beli dulu bos! Huruf kecil semua!' },
  { id: 'v_mabar', voice: 'hype', preset: 'panik', text: 'Lag woi! Sinyal warkop nih bikin emosi aja!' },
  { id: 'v_catur_flip', voice: 'netizen', preset: 'heboh', text: 'Skakmat! Aduh... papan caturnya malah kebalik!' },
  { id: 'v_curhat', voice: 'mas', preset: 'hangat', text: 'Sabar ya bro... nih ambil tisu dulu. Yang penting perut kenyang, soal jodoh urusan belakangan.' },
  { id: 'v_kucing_pus', voice: 'mas', preset: 'hangat', text: 'Oyen manja banget nih... minta dielus sambil tidur di pangkuan.' },
  { id: 'v_kucing_hus', voice: 'hype', preset: 'panik', text: 'Waduh, dibilangin jangan galak sama kucing oren... tuh kan dikejar balik!' },
  { id: 'v_parkir', voice: 'hype', preset: 'heboh', text: 'Priiit! Parkirnya dua ribu bos! Jangan lupa dibayar ya!' },
  { id: 'v_pengamen', voice: 'netizen', preset: 'bingung', text: 'Pengamen ukulele fals datang! Ayo kompak komen maaf!' },
  { id: 'v_byarpet', voice: 'mas', preset: 'bingung', text: 'Lho, kok mati lampu? Aduh byarpet lagi... pegangin gorengannya masing-masing ya!' },
  { id: 'v_cabai', voice: 'hype', preset: 'jahil', text: 'Hehehe... pesanan rahasia nih, cabai rawit sepuluh biji. Siap-siap nyembur api ya!' },
  { id: 'v_emak_razia', voice: 'emak', preset: 'panik', text: 'Gawat! Pak, pulang! Nongkrong mulu! Bubar, bubar, sembunyi di kolong meja!' },
  { id: 'v_borong_sultan', voice: 'netizen', preset: 'megah', text: 'Alhamdulillah! Warkop diborong Bos Besar! Gelar karpet merah, semua utang kasbon hari ini resmi lunas!' },
  { id: 'v_naik_kelas', voice: 'netizen', preset: 'megah', text: 'Alhamdulillah, omzet tembus target! Warkop kita resmi naik kelas bos!' },
  { id: 'v_pocong', voice: 'hype', preset: 'bingung', text: 'Waduh... Mas Pocong susah duduk di bangku plastik, malah loncat-loncat!' },
  { id: 'v_kunti', voice: 'mas', preset: 'hangat', text: 'Mbak Kunti ketawa, kirain lagi curhat galau sama Mas Warkop!' },
  { id: 'v_tahu_emas', voice: 'hype', preset: 'heboh', text: 'Mantap! Tahu isi emas terakhir berhasil disikat!' },
  { id: 'v_masak_sukses', voice: 'mas', preset: 'semangat', text: 'Sepuluh Indomie beres! Ayo semuanya, makan gratis!' },
  { id: 'v_jodoh', voice: 'netizen', preset: 'heboh', text: 'Cieeee... ada yang ketemu jodoh di warkop nih! Aku pasangin lilin biar romantis ya!' },
  { id: 'v_hansip', voice: 'hype', preset: 'santai', text: 'Aman mas? Ronda malam dulu... buronan kasbon pada ngumpet!' },
  { id: 'v_gacha', voice: 'mas', preset: 'jahil', text: 'Wah, minta menu rahasia nih? Siap, racikan spesial chef warkop... jangan kaget sama rasanya ya!' },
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
  const preset = EMO[spec.preset] || EMO.santai;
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
      voice_settings: preset,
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
    if (FORCE_VOICE || !fs.existsSync(outPath)) {
      if (estRemaining < SAFETY_RESERVE_CREDITS) {
        console.warn(`Stopping voice generation to preserve reserve (~${estRemaining} left).`);
        break;
      }
      await genVoice(apiKey, spec, outPath);
      estRemaining -= Math.ceil(spec.text.length);
      generatedCount += 1;
      console.log(`[VOICE:${spec.preset}] ${spec.id}.mp3 OK`);
      await new Promise((r) => setTimeout(r, 220));
    }
    manifest.voice[spec.id] = `/assets/audio/voice/${spec.id}.mp3`;
  }

  // Preserve existing WAV SFX entries merged from warkop-chaos-3d zip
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
  const after = await getRemainingCredits(apiKey);
  console.log(`Done! Generated ${generatedCount} new files. Credits after: ${after.remaining} / ${after.limit} remaining.`);
}

main().catch((err) => {
  console.error('Audio generation failed:', err?.message || err);
  process.exit(1);
});
