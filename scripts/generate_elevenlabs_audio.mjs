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
const MODEL_ID = 'eleven_flash_v2_5';

const VOICES = {
  dalang: { id: 'JBFqnCBsd6RMkjVDRZzb', role: 'Dalang Agung' },
  panglima: { id: 'pNInz6obpgDQGcFmaJgB', role: 'Panglima Perang' },
  hype: { id: 'IKne3meq5aSn9XLyUdCD', role: 'Juru Hype' },
  srikandi: { id: 'EXAVITQu4vr4xnSDxMaL', role: 'Ratu Srikandi' },
  dayang: { id: 'FGY2WhTYpPnrIDTdsKH5', role: 'Dayang Usil' },
};

const BGM_SPECS = [
  {
    id: 'bgm_keraton_chill',
    title: 'Keraton Malam (Chill Loop)',
    icon: '🌙',
    duration_seconds: 20,
    prompt_influence: 0.45,
    prompt: 'Mystical royal Javanese and Balinese gamelan pelog night palace background music, gentle bamboo suling flute, warm soft bronze saron melody, calm kendang rhythm, seamless loop, cinematic game ambiance, no vocals',
  },
  {
    id: 'bgm_perang_sultan',
    title: 'Perang Sultan (Battle Loop)',
    icon: '⚔️',
    duration_seconds: 20,
    prompt_influence: 0.5,
    prompt: 'Intense heroic Indonesian Nusantara war battle background music, fast energetic Balinese gamelan gangsaran percussion, pounding kendang war drums, bronze gong hits, high adrenaline game loop, no vocals',
  },
  {
    id: 'bgm_gerhana_mythic',
    title: 'Gerhana Cakrawartin (Mythic Loop)',
    icon: '🌟',
    duration_seconds: 16,
    prompt_influence: 0.48,
    prompt: 'Awe-inspiring celestial Nusantara temple radiance music, shimmering golden bronze chimes, deep majestic Javanese gong swells, mystical ethereal suling flute harmonics, seamless loop, no vocals',
  },
];

const SFX_SPECS = [
  { id: 'sfx_gong_agung', title: 'Gong Agung', icon: '🥁', duration_seconds: 4.0, prompt: 'Deep majestic resonant Indonesian bronze Gong Agung strike with slow shimmering ombak acoustic waves, clean studio game SFX' },
  { id: 'sfx_fanfare_penobatan', title: 'Fanfare Penobatan', icon: '👑', duration_seconds: 3.5, prompt: 'Triumphant Indonesian royal palace gamelan pelog coronation fanfare with bright bronze saron chimes and deep gong swell, clean game SFX' },
  { id: 'sfx_meriam_cetbang', title: 'Meriam Cetbang', icon: '💣', duration_seconds: 2.8, prompt: 'Ancient bronze cannon blast firing followed by a punchy fiery explosive impact on stone temple wall, cinematic game SFX' },
  { id: 'sfx_perisai_mandala', title: 'Perisai Mandala', icon: '🛡️', duration_seconds: 2.2, prompt: 'Mystical golden energy shield activation with shimmering bronze temple bells and magical ascending whoosh, clean game SFX' },
  { id: 'sfx_perisai_retak', title: 'Perisai Retak', icon: '💔', duration_seconds: 1.8, prompt: 'Crystalline golden energy barrier cracking and shattering with bright metallic chime resonance, clean game SFX' },
  { id: 'sfx_petir_gatotkaca', title: 'Petir Gatotkaca', icon: '⚡', duration_seconds: 3.2, prompt: 'Thunderous supernatural lightning strike splitting the sky with booming shockwave and metallic heroic surge, cinematic game SFX' },
  { id: 'sfx_wahyu_meteor', title: 'Wahyu Meteor', icon: '☄️', duration_seconds: 4.5, prompt: 'Apocalyptic fiery meteor shower roaring down with volcanic stone impacts, deep rumbling earth, and cascading golden coins, game SFX' },
  { id: 'sfx_gerhana_cakrawartin', title: 'Gerhana Cakrawartin', icon: '🌑', duration_seconds: 5.5, prompt: 'Cosmic solar eclipse bass drop, heavenly golden celestial shimmer, massive resonant Indonesian gong, and sweeping divine wind, epic game SFX' },
  { id: 'sfx_kudeta_dendam', title: 'Kudeta Dendam', icon: '🗡️', duration_seconds: 2.8, prompt: 'Dramatic metallic blade unsheathing keris slash followed by intense Indonesian kendang war drum impact, sharp game SFX' },
  { id: 'sfx_duel_clash', title: 'Duel Clash', icon: '⚔️', duration_seconds: 2.0, prompt: 'Intense colliding metallic swords and energetic Indonesian kendang war drum roll, punchy action game SFX' },
  { id: 'sfx_koin_gobog', title: 'Koin Gobog Emas', icon: '🪙', duration_seconds: 1.8, prompt: 'Sparkling cascade of heavy ancient golden coins spilling and clinking brightly, rewarding game SFX' },
  { id: 'sfx_prajurit_spawn', title: 'Prajurit Masuk', icon: '✨', duration_seconds: 1.0, prompt: 'Crisp bright Indonesian kenong bronze chime pop with quick playful swoosh, snappy game UI SFX' },
  { id: 'sfx_api_suci_follow', title: 'Api Suci Follow', icon: '🔥', duration_seconds: 2.2, prompt: 'Sacred temple torch igniting with warm roaring fire whoosh and bright shimmering gamelan chime, game SFX' },
  { id: 'sfx_genderang_perang', title: 'Genderang Perang', icon: '📯', duration_seconds: 3.2, prompt: 'Urgent dramatic Indonesian kendang and bedug war drums accelerating into an epic battle call, cinematic game SFX' },
];

const VOICE_SPECS = [
  // opening (4)
  { id: 'open_welcome', category: 'opening', icon: '🏯', title: 'Sambutan Gerbang', voice: 'dalang', text: 'Selamat datang di Singgasana Nusantara! Siap rebut Wahyu Keraton malam ini?' },
  { id: 'open_comment', category: 'opening', icon: '💬', title: 'Ajak Komen Masuk', voice: 'hype', text: 'Langsung ketik komentar sekarang! Prajuritmu bakal lari masuk lewat Candi Bentar!' },
  { id: 'open_like', category: 'opening', icon: '❤️', title: 'Ajak Tap-Tap Like', voice: 'srikandi', text: 'Tap-tap layar biar Ajian Langkah Angin nyala dan prajuritmu makin ngebut!' },
  { id: 'open_follow', category: 'opening', icon: '🔥', title: 'Ajak Follow Api Suci', voice: 'hype', text: 'Follow sekarang biar Api Suci Candi berkobar dan kamu dapat boost awal!' },

  // provoke (7)
  { id: 'provoke_empty', category: 'provoke', icon: '👑', title: 'Tahta Lowong', voice: 'dalang', text: 'Singgasana Garuda masih kosong! Masa nggak ada yang berani jadi Maharaja pertama?' },
  { id: 'provoke_chill', category: 'provoke', icon: '😏', title: 'Sindir Penguasa Santai', voice: 'dayang', text: 'Enak banget ya Maharaja santai di puncak! Nggak ada yang berani goyang tahtanya nih?' },
  { id: 'provoke_rose', category: 'provoke', icon: '🌹', title: 'Tantang Mawar Cetbang', voice: 'panglima', text: 'Lempar satu Mawar saja! Meriam Cetbang langsung menghantam Singgasana!' },
  { id: 'provoke_donut', category: 'provoke', icon: '🍩', title: 'Tantang Donat Gatotkaca', voice: 'hype', text: 'Butuh tenaga ekstra? Keluarkan Donat untuk bangkitkan Raksasa Gatotkaca sekarang!' },
  { id: 'provoke_sultan', category: 'provoke', icon: '☄️', title: 'Pancing Sultan Meteor', voice: 'dalang', text: 'Di mana para Sultan Nusantara? Turunkan Wahyu Hujan Meteor dan bungkam seluruh arena!' },
  { id: 'provoke_bounty', category: 'provoke', icon: '💰', title: 'Pancing Sayembara 2x', voice: 'panglima', text: 'Sayembara dua kali lipat dibuka! Siapa berhasil kudeta, poinnya langsung meledak!' },
  { id: 'provoke_revenge', category: 'provoke', icon: '😡', title: 'Komporin Balas Dendam', voice: 'dayang', text: 'Waduh, mantan raja masa diam aja digulingin? Ayo balas dendam sekarang!' },

  // coup (6)
  { id: 'coup_success', category: 'coup', icon: '⚔️', title: 'Kudeta Sukses!', voice: 'panglima', text: 'Kudeta berhasil! Penguasa lama terpental dari puncak Candi!' },
  { id: 'coup_fallen', category: 'coup', icon: '💥', title: 'Raja Terguling', voice: 'hype', text: 'Takhta berguncang! Maharaja resmi terguling! Giliran penguasa baru naik panggung!' },
  { id: 'coup_coronation', category: 'coup', icon: '👑', title: 'Penobatan Maharaja', voice: 'dalang', text: 'Wahyu Keraton telah memilih! Sambutlah Maharaja baru Nusantara!' },
  { id: 'coup_revenge', category: 'coup', icon: '🩸', title: 'Dendam Kesumat!', voice: 'panglima', text: 'Dendam Kesumat terbalas! Mantan raja kembali merebut Singgasana dengan bonus poin!' },
  { id: 'coup_intense', category: 'coup', icon: '🔥', title: 'Rebutan Super Sengit', voice: 'hype', text: 'Panas banget! Kursi Singgasana nggak sempat dingin langsung direbut lagi!' },
  { id: 'coup_shield_crack', category: 'coup', icon: '💔', title: 'Tameng Mulai Retak', voice: 'srikandi', text: 'Perisai Mandala retak! Satu gempuran lagi tahta bakal tumbang!' },

  // gift (6)
  { id: 'gift_cetbang', category: 'gift', icon: '💣', title: 'Meriam Cetbang!', voice: 'panglima', text: 'Duarr! Meriam Cetbang Majapahit melesat menghantam Singgasana!' },
  { id: 'gift_mandala', category: 'gift', icon: '🛡️', title: 'Perisai Mandala!', voice: 'srikandi', text: 'Sakti mandraguna! Perisai Mandala Surya aktif melindungi pahlawan!' },
  { id: 'gift_gatotkaca', category: 'gift', icon: '⚡', title: 'Gatotkaca Mengamuk!', voice: 'panglima', text: 'Bumi Nusantara bergetar! Otot kawat tulang besi turun membantai lawan!' },
  { id: 'gift_meteor', category: 'gift', icon: '☄️', title: 'Wahyu Meteor Turun!', voice: 'dalang', text: 'Geger seantero Nusantara! Hujan Meteor dan Koin Gobog Emas menghujani Candi!' },
  { id: 'gift_mythic', category: 'gift', icon: '🌑', title: 'Gerhana Cakrawartin!', voice: 'dalang', text: 'Langit terbelah! Gerhana Cakrawartin bangkit! Tunduklah di hadapan Sultan Mythic!' },
  { id: 'gift_combo', category: 'gift', icon: '⚡', title: 'Kombo Beruntun!', voice: 'hype', text: 'Kombo gila! Serangan beruntun tanpa ampun! Arena meledak!' },

  // duel (4)
  { id: 'duel_start', category: 'duel', icon: '🥁', title: 'Duel Dimulai!', voice: 'panglima', text: 'Genderang perang ditabuh! Duel Perang Sultan resmi dimulai!' },
  { id: 'duel_heat', category: 'duel', icon: '🔥', title: 'Duel Makin Panas', voice: 'hype', text: 'Bar kekuatan saling dorong! Siapa paling berani kirim amunisi sekarang?' },
  { id: 'duel_climax', category: 'duel', icon: '⏳', title: 'Detik Penentuan', voice: 'dayang', text: 'Dikit lagi! Satu gift saja bisa membalikkan keadaan detik ini!' },
  { id: 'duel_win', category: 'duel', icon: '🏆', title: 'Pemenang Duel!', voice: 'dalang', text: 'Duel berakhir mutlak! Nama sang penakluk tercatat di Prasasti Agung!' },

  // mode (5)
  { id: 'mode_sudden_death', category: 'mode', icon: '⚡', title: 'Perang Cepat 2x', voice: 'panglima', text: 'Mode Perang Cepat aktif! Kerusakan tahta dua kali lipat! Serbu sekarang!' },
  { id: 'mode_bounty', category: 'mode', icon: '💀', title: 'Sayembara 2x Aktif', voice: 'srikandi', text: 'Sayembara dua kali lipat dimulai! Buru Maharaja sebelum waktu habis!' },
  { id: 'mode_rank_adipati', category: 'mode', icon: '👑', title: 'Naik Gelar Adipati', voice: 'dalang', text: 'Tahta makin kokoh! Gelar kebangsawanan naik menjadi Adipati Penguasa!' },
  { id: 'mode_rank_cakrawartin', category: 'mode', icon: '🌟', title: 'Naik Cakrawartin', voice: 'dalang', text: 'Luar biasa! Sang penguasa menembus kasta Mythic Prabu Cakrawartin!' },
  { id: 'mode_rank_dewa', category: 'mode', icon: '✨', title: 'Dewa Maharaja Abadi', voice: 'dalang', text: 'Legenda hidup! Dewa Maharaja Abadi menguasai langit Nusantara!' },

  // fun (5)
  { id: 'fun_fall', category: 'fun', icon: '🤣', title: 'Prajurit Nyungsep', voice: 'dayang', text: 'Yah, prajuritnya nyungsep ke kaki candi! Coba komen lagi biar semangat!' },
  { id: 'fun_shield_troll', category: 'fun', icon: '😜', title: 'Kebal Butuh Donat', voice: 'dayang', text: 'Eits, mental bos! Tamengnya tebal banget, kayaknya butuh Donat Gatotkaca nih!' },
  { id: 'fun_silent_reader', category: 'fun', icon: '👀', title: 'Panggil Silent Reader', voice: 'hype', text: 'Yang cuma nonton diam-diam, ayo ketik satu kata biar namamu muncul di arena!' },
  { id: 'fun_ex_king', category: 'fun', icon: '👀', title: 'Awas Mantan Raja', voice: 'srikandi', text: 'Hati-hati Maharaja, mantan raja biasanya paling cepat menyimpan dendam!' },
  { id: 'fun_sultan_coming', category: 'fun', icon: '🚨', title: 'Minggir Sultan Lewat', voice: 'hype', text: 'Minggir semua! Aura Sultan terdeteksi mendekati tangga Candi!' },

  // closing (3)
  { id: 'close_reminder', category: 'closing', icon: 'ℹ️', title: 'Pengingat Ramah', voice: 'srikandi', text: 'Ingat ya, ini murni game hiburan interaktif untuk seru-seruan bareng, tanpa hadiah uang.' },
  { id: 'close_next_round', category: 'closing', icon: '🔄', title: 'Ronde Baru Dimulai', voice: 'hype', text: 'Ronde baru segera dimulai! Siapkan jarimu untuk serangan pertama!' },
  { id: 'close_thanks', category: 'closing', icon: '🙏', title: 'Terima Kasih LIVE', voice: 'dalang', text: 'Terima kasih seluruh prajurit dan Sultan Nusantara! Sampai jumpa di pertempuran berikutnya!' },
];

function loadApiKey() {
  try {
    if (fs.existsSync(TTS_CONFIG_PATH)) {
      const cfg = JSON.parse(fs.readFileSync(TTS_CONFIG_PATH, 'utf8'));
      if (cfg?.elevenLabsApiKey) return String(cfg.elevenLabsApiKey).trim();
    }
  } catch {
    // ignore
  }
  return String(process.env.ELEVENLABS_API_KEY || '').trim();
}

async function getSubscription(apiKey) {
  const res = await fetch('https://api.elevenlabs.io/v1/user/subscription', {
    headers: { 'xi-api-key': apiKey, Accept: 'application/json' },
    signal: AbortSignal.timeout(10000),
  });
  if (!res.ok) throw new Error(`HTTP ${res.status} saat cek kredit`);
  const data = await res.json();
  return {
    tier: data.tier,
    used: Number(data.character_count || 0),
    limit: Number(data.character_limit || 0),
    remaining: Number(data.character_limit || 0) - Number(data.character_count || 0),
  };
}

async function generateSound(apiKey, spec, outPath, allowLoop) {
  const body = {
    text: spec.prompt,
    duration_seconds: spec.duration_seconds,
    prompt_influence: spec.prompt_influence ?? 0.45,
  };
  if (allowLoop) body.loop = true;

  let res = await fetch('https://api.elevenlabs.io/v1/sound-generation?output_format=mp3_44100_128', {
    method: 'POST',
    headers: {
      'xi-api-key': apiKey,
      'Content-Type': 'application/json',
      Accept: 'audio/mpeg',
    },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(45000),
  });

  // Fallback without loop flag if server rejects loop parameter
  if (!res.ok && allowLoop && (res.status === 400 || res.status === 422)) {
    delete body.loop;
    res = await fetch('https://api.elevenlabs.io/v1/sound-generation?output_format=mp3_44100_128', {
      method: 'POST',
      headers: {
        'xi-api-key': apiKey,
        'Content-Type': 'application/json',
        Accept: 'audio/mpeg',
      },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(45000),
    });
  }

  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new Error(`SoundGen HTTP ${res.status} (${errText.slice(0, 120)})`);
  }
  const buf = Buffer.from(await res.arrayBuffer());
  if (buf.length < 1024) throw new Error('Audio output terlalu kecil');
  fs.writeFileSync(outPath, buf);
  return buf.length;
}

async function generateVoice(apiKey, spec, outPath) {
  const voice = VOICES[spec.voice] || VOICES.dalang;
  const res = await fetch(
    `https://api.elevenlabs.io/v1/text-to-speech/${encodeURIComponent(voice.id)}?output_format=mp3_44100_128`,
    {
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
          stability: spec.voice === 'dalang' ? 0.48 : 0.42,
          similarity_boost: 0.78,
        },
      }),
      signal: AbortSignal.timeout(25000),
    }
  );
  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new Error(`TTS HTTP ${res.status} (${errText.slice(0, 120)})`);
  }
  const buf = Buffer.from(await res.arrayBuffer());
  if (buf.length < 1024) throw new Error('Audio output terlalu kecil');
  fs.writeFileSync(outPath, buf);
  return buf.length;
}

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

async function main() {
  const apiKey = loadApiKey();
  if (!apiKey) {
    console.error('[ERROR] API Key ElevenLabs tidak ditemukan di .tts-config.json atau ELEVENLABS_API_KEY.');
    process.exit(1);
  }

  for (const d of [BGM_DIR, SFX_DIR, VOICE_DIR]) {
    fs.mkdirSync(d, { recursive: true });
  }

  const before = await getSubscription(apiKey);
  console.log(`[ElevenLabs] Kredit awal: ${before.remaining} / ${before.limit} (tier: ${before.tier})`);
  let estRemaining = before.remaining;

  const manifest = {
    generatedAt: new Date().toISOString(),
    model: MODEL_ID,
    bgm: [],
    sfx: [],
    voice: [],
  };

  // 1. BGM loops
  console.log(`\n=== Generating ${BGM_SPECS.length} Seamless Looping BGMs ===`);
  for (const spec of BGM_SPECS) {
    const outPath = path.join(BGM_DIR, `${spec.id}.mp3`);
    const estCost = Math.ceil(spec.duration_seconds * 40);
    if (fs.existsSync(outPath) && fs.statSync(outPath).size > 1024) {
      const bytes = fs.statSync(outPath).size;
      console.log(`  [SKIP] ${spec.id}.mp3 (${bytes}B)`);
      manifest.bgm.push({ ...spec, url: `/assets/audio/bgm/${spec.id}.mp3`, bytes });
      continue;
    }
    if (estRemaining - estCost < SAFETY_RESERVE_CREDITS) {
      console.warn(`  [RESERVE STOP] Melewati ${spec.id} agar cadangan kredit aman.`);
      break;
    }
    const bytes = await generateSound(apiKey, spec, outPath, true);
    estRemaining -= estCost;
    console.log(`  [OK] ${spec.id}.mp3 (${bytes}B, ~${estCost} cr)`);
    manifest.bgm.push({ ...spec, url: `/assets/audio/bgm/${spec.id}.mp3`, bytes });
    await sleep(300);
  }

  // 2. SFX
  console.log(`\n=== Generating ${SFX_SPECS.length} Nusantara SFX ===`);
  for (const spec of SFX_SPECS) {
    const outPath = path.join(SFX_DIR, `${spec.id}.mp3`);
    const estCost = Math.ceil(spec.duration_seconds * 40);
    if (fs.existsSync(outPath) && fs.statSync(outPath).size > 1024) {
      const bytes = fs.statSync(outPath).size;
      console.log(`  [SKIP] ${spec.id}.mp3 (${bytes}B)`);
      manifest.sfx.push({ ...spec, url: `/assets/audio/sfx/${spec.id}.mp3`, bytes });
      continue;
    }
    if (estRemaining - estCost < SAFETY_RESERVE_CREDITS) {
      console.warn(`  [RESERVE STOP] Melewati ${spec.id} agar cadangan kredit aman.`);
      break;
    }
    const bytes = await generateSound(apiKey, spec, outPath, false);
    estRemaining -= estCost;
    console.log(`  [OK] ${spec.id}.mp3 (${bytes}B, ~${estCost} cr)`);
    manifest.sfx.push({ ...spec, url: `/assets/audio/sfx/${spec.id}.mp3`, bytes });
    await sleep(250);
  }

  // 3. Multi-Voice Templates
  console.log(`\n=== Generating ${VOICE_SPECS.length} Multi-Voice Indonesian Templates ===`);
  for (const spec of VOICE_SPECS) {
    const outPath = path.join(VOICE_DIR, `${spec.id}.mp3`);
    const voiceMeta = VOICES[spec.voice] || VOICES.dalang;
    const estCost = Math.ceil(spec.text.length * 0.55);
    if (fs.existsSync(outPath) && fs.statSync(outPath).size > 1024) {
      const bytes = fs.statSync(outPath).size;
      console.log(`  [SKIP] ${spec.id}.mp3 (${bytes}B)`);
      manifest.voice.push({
        id: spec.id,
        category: spec.category,
        icon: spec.icon,
        title: spec.title,
        text: spec.text,
        voiceRole: voiceMeta.role,
        voiceId: voiceMeta.id,
        url: `/assets/audio/voice/${spec.id}.mp3`,
        bytes,
      });
      continue;
    }
    if (estRemaining - estCost < SAFETY_RESERVE_CREDITS) {
      console.warn(`  [RESERVE STOP] Melewati ${spec.id} agar cadangan kredit aman.`);
      break;
    }
    const bytes = await generateVoice(apiKey, spec, outPath);
    estRemaining -= estCost;
    console.log(`  [OK] ${spec.id}.mp3 [${voiceMeta.role}] (${bytes}B, ~${estCost} cr)`);
    manifest.voice.push({
      id: spec.id,
      category: spec.category,
      icon: spec.icon,
      title: spec.title,
      text: spec.text,
      voiceRole: voiceMeta.role,
      voiceId: voiceMeta.id,
      url: `/assets/audio/voice/${spec.id}.mp3`,
      bytes,
    });
    await sleep(180);
  }

  manifest.counts = {
    bgm: manifest.bgm.length,
    sfx: manifest.sfx.length,
    voice: manifest.voice.length,
    total: manifest.bgm.length + manifest.sfx.length + manifest.voice.length,
  };

  fs.writeFileSync(MANIFEST_PATH, JSON.stringify(manifest, null, 2), 'utf8');
  const after = await getSubscription(apiKey);
  console.log(`\n=== SELESAI ===`);
  console.log(`Total file: ${manifest.counts.total} (BGM: ${manifest.counts.bgm}, SFX: ${manifest.counts.sfx}, Voice: ${manifest.counts.voice})`);
  console.log(`Manifest: ${MANIFEST_PATH}`);
  console.log(`[ElevenLabs] Kredit tersisa: ${after.remaining} / ${after.limit} (terpakai sesi ini: ${before.remaining - after.remaining})`);
}

main().catch((err) => {
  console.error('[ERROR]', err?.message || err);
  process.exit(1);
});
