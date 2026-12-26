import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { normalizeIncomingEvent, sanitizeSpeechText } from './lib/gift-rules.mjs';
import { createTtsService } from './lib/tts-service.mjs';
import { createTikTokLiveClient } from './lib/tiktok-live-client.mjs';
import { createEgoEngine, PROVOCATION_LINES } from './lib/ego-engine.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PUBLIC_DIR = path.join(__dirname, 'public');
const DEFAULT_CONFIG_PATH = path.join(__dirname, '.tts-config.json');
const DEFAULT_TIKTOK_CONFIG_PATH = path.join(__dirname, '.tiktok-config.json');
const DEFAULT_HOF_PATH = path.join(__dirname, '.hall-of-fame.json');
const AUDIO_MANIFEST_PATH = path.join(PUBLIC_DIR, 'assets', 'audio', 'manifest.json');

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.mp3': 'audio/mpeg',
  '.wav': 'audio/wav',
  '.glb': 'model/gltf-binary',
  '.gltf': 'model/gltf+json',
};

function isLoopbackAddress(remoteAddress = '') {
  const addr = String(remoteAddress || '').trim().toLowerCase();
  if (!addr) return false;
  if (addr === '127.0.0.1' || addr === '::1' || addr === '::ffff:127.0.0.1') {
    return true;
  }
  return addr.startsWith('127.') || addr.startsWith('::ffff:127.');
}

function sendJson(res, statusCode, payload) {
  const body = JSON.stringify(payload);
  res.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
  });
  res.end(body);
}

async function readJsonBody(req, maxBytes = 64 * 1024) {
  const chunks = [];
  let total = 0;
  for await (const chunk of req) {
    total += chunk.length;
    if (total > maxBytes) {
      throw new Error('Payload terlalu besar');
    }
    chunks.push(chunk);
  }
  const raw = Buffer.concat(chunks).toString('utf8').trim();
  if (!raw) return {};
  return JSON.parse(raw);
}

function serveStaticFile(reqPath, res) {
  let cleanPath = decodeURIComponent(reqPath.split('?')[0]);
  if (cleanPath === '/') {
    res.writeHead(302, { Location: '/game.html' });
    res.end();
    return;
  }

  const normalized = path.normalize(cleanPath).replace(/^(\.\.(\/|\\|$))+/, '');
  const fullPath = path.join(PUBLIC_DIR, normalized);
  if (!fullPath.startsWith(PUBLIC_DIR)) {
    sendJson(res, 403, { ok: false, error: 'Akses ditolak' });
    return;
  }

  fs.stat(fullPath, (err, stats) => {
    if (err || !stats.isFile()) {
      sendJson(res, 404, { ok: false, error: 'File tidak ditemukan' });
      return;
    }
    const ext = path.extname(fullPath).toLowerCase();
    const contentType = MIME_TYPES[ext] || 'application/octet-stream';
    res.writeHead(200, {
      'Content-Type': contentType,
      'Cache-Control': ext === '.html' ? 'no-cache' : 'public, max-age=60',
    });
    fs.createReadStream(fullPath).pipe(res);
  });
}

export function createAppServer({
  port = 3430,
  autoConnectTikTok = true,
  configPath = DEFAULT_CONFIG_PATH,
  tiktokConfigPath = DEFAULT_TIKTOK_CONFIG_PATH,
  hallOfFamePath = DEFAULT_HOF_PATH,
  TikTokConnectionClass,
  fetchImpl = globalThis.fetch,
} = {}) {
  const ttsService = createTtsService({ configPath, fetchImpl });
  const egoEngine = createEgoEngine({ storagePath: hallOfFamePath });
  const sseClients = new Set();
  const demoTimers = new Set();
  let liveSimInterval = null;
  let liveSimTick = 0;
  const recentStats = {
    totalEvents: 0,
    chats: 0,
    likes: 0,
    follows: 0,
    gifts: 0,
    totalCoins: 0,
  };

  let boundPort = port;

  function broadcast(eventName, payload) {
    const data = `event: ${eventName}\ndata: ${JSON.stringify(payload)}\n\n`;
    for (const clientRes of sseClients) {
      try {
        clientRes.write(data);
      } catch {
        sseClients.delete(clientRes);
      }
    }
  }

  function getStatusPayload() {
    const base = `http://localtest.me:${boundPort}`;
    return {
      ok: true,
      port: boundPort,
      tiktok: tiktokClient.getStatus(),
      tts: ttsService.getPublicConfig(),
      ego: egoEngine.getPublicState(),
      liveSimRunning: Boolean(liveSimInterval),
      stats: { ...recentStats },
      clients: sseClients.size,
      links: {
        liveGame: `${base}/game.html?live=1`,
        testGame: `${base}/game.html`,
        panel: `${base}/panel.html`,
      },
    };
  }

  async function triggerTtsAsync(ttsRequest) {
    if (!ttsRequest?.text) return null;
    try {
      const clip = await ttsService.synthesize({
        text: ttsRequest.text,
        priority: ttsRequest.priority || 'normal',
        forceProvider: ttsRequest.forceProvider || null,
        bypassCooldown: Boolean(ttsRequest.bypassCooldown),
      });
      if (clip) {
        broadcast('tts_clip', clip);
        broadcast('status', getStatusPayload());
      }
      return clip;
    } catch (err) {
      console.warn('[TTS] Gagal memproses antrean TTS:', err?.message || 'error');
      return null;
    }
  }

  function processIncomingPacket(packet) {
    const event = normalizeIncomingEvent(packet);
    if (!event) return { ok: false, ignored: true, reason: 'Event tidak dikenali' };

    if (event.type === 'gift' && event.isStreakInterim) {
      return { ok: true, ignored: true, reason: 'Menunggu akhir kombo gift', event };
    }

    recentStats.totalEvents += 1;
    if (event.type === 'chat') recentStats.chats += 1;
    if (event.type === 'like') recentStats.likes += event.likeCount;
    if (event.type === 'follow') recentStats.follows += 1;
    if (event.type === 'gift') {
      recentStats.gifts += 1;
      recentStats.totalCoins += event.gift.totalCoins;
      const egoState = egoEngine.recordGift(event.user, event.gift.totalCoins);
      broadcast('ego_state', egoState);
    }

    if (event.type === 'reset_round') {
      broadcast('control', { action: 'reset_round', timestamp: event.timestamp });
    } else {
      broadcast('game_event', event);
    }

    if (event.tts) {
      void triggerTtsAsync(event.tts);
    }

    return { ok: true, ignored: false, event };
  }

  function clearDemoTimers() {
    for (const t of demoTimers) clearTimeout(t);
    demoTimers.clear();
  }

  function runDemoSultanWar() {
    clearDemoTimers();
      stopLiveSimulation();
    const script = [
      { delay: 0, packet: { event: 'chat', data: { uniqueId: 'raden_bima', nickname: 'Raden Bima', comment: 'Singgasana Nusantara milikku!' } } },
      { delay: 900, packet: { event: 'gift', data: { uniqueId: 'raden_bima', nickname: 'Raden Bima', giftName: 'Jari Hati', diamondCount: 5, repeatCount: 1, giftType: 1, repeatEnd: true } } },
      { delay: 2500, packet: { event: 'chat', data: { uniqueId: 'ratu_kencana', nickname: 'Ratu Kencana', comment: 'Minggir! Aku ambil alih tahta!' } } },
      { delay: 3400, packet: { event: 'gift', data: { uniqueId: 'ratu_kencana', nickname: 'Ratu Kencana', giftName: 'Donat', diamondCount: 30, repeatCount: 1, giftType: 1, repeatEnd: true } } },
      { delay: 5600, packet: { event: 'gift', data: { uniqueId: 'raden_bima', nickname: 'Raden Bima', giftName: 'Donat', diamondCount: 30, repeatCount: 2, giftType: 1, repeatEnd: true } } },
      { delay: 8000, packet: { event: 'chat', data: { uniqueId: 'prabu_sultan99', nickname: 'Prabu Sultan', comment: 'Tunduk semua di hadapan Maharaja!' } } },
      { delay: 9200, packet: { event: 'gift', data: { uniqueId: 'prabu_sultan99', nickname: 'Prabu Sultan', giftName: 'Singa', diamondCount: 29999, repeatCount: 1, giftType: 0, repeatEnd: true } } },
    ];
    for (const step of script) {
      const timer = setTimeout(() => {
        demoTimers.delete(timer);
        processIncomingPacket(step.packet);
      }, step.delay);
      timer.unref?.();
      demoTimers.add(timer);
    }
  }

  function stopLiveSimulation() {
    if (liveSimInterval) {
      clearInterval(liveSimInterval);
      liveSimInterval = null;
      broadcast('status', getStatusPayload());
    }
  }

  function startLiveSimulation() {
    clearDemoTimers();
      stopLiveSimulation();
    stopLiveSimulation();
    liveSimTick = 0;

    const roster = [
      { uniqueId: 'raden_bima', nickname: 'Raden Bima' },
      { uniqueId: 'ratu_kencana', nickname: 'Ratu Kencana' },
      { uniqueId: 'sultan_kalimantan', nickname: 'Sultan Kaltim' },
      { uniqueId: 'putri_majapahit', nickname: 'Putri Majapahit' },
      { uniqueId: 'arya_wijaya88', nickname: 'Arya Wijaya' },
      { uniqueId: 'prabu_sultan99', nickname: 'Prabu Sultan' },
      { uniqueId: 'dewi_surya', nickname: 'Dewi Surya' },
      { uniqueId: 'gajah_mada_id', nickname: 'Gajah Mada' },
    ];
    const chats = [
      'Serbu Candi, rebut Singgasana!',
      'Minggir semua, tahta ini milikku!',
      'Ada yang berani kudeta aku?',
      'Wah keren banget arena 3D-nya!',
      'Gas perang sultan malam ini!',
      'Tunduk di hadapan Maharaja!',
    ];

    const runStep = () => {
      const step = liveSimTick++;
      const actor = roster[step % roster.length];
      const rival = roster[(step + 2) % roster.length];

      if (step === 0) {
        processIncomingPacket({ event: 'chat', data: { ...actor, comment: 'Singgasana Nusantara milikku!' } });
        return;
      }
      if (step % 11 === 10) {
        processIncomingPacket({
          event: 'gift',
          data: { ...rival, giftName: 'Singa', diamondCount: 29999, repeatCount: 1, giftType: 0, repeatEnd: true },
        });
        return;
      }
      if (step % 7 === 5) {
        processIncomingPacket({
          event: 'gift',
          data: { ...rival, giftName: 'Mahkota', diamondCount: 150, repeatCount: 1, giftType: 0, repeatEnd: true },
        });
        return;
      }
      if (step % 4 === 2) {
        processIncomingPacket({
          event: 'gift',
          data: { ...actor, giftName: 'Donat', diamondCount: 30, repeatCount: 1, giftType: 1, repeatEnd: true },
        });
        return;
      }
      if (step % 3 === 1) {
        const g = step % 6 === 1
          ? { giftName: 'Jari Hati', diamondCount: 5 }
          : { giftName: 'Mawar', diamondCount: 1 };
        processIncomingPacket({
          event: 'gift',
          data: { ...actor, ...g, repeatCount: 1, giftType: 1, repeatEnd: true },
        });
        return;
      }
      if (step % 5 === 3) {
        processIncomingPacket({ event: 'follow', data: { ...actor } });
        return;
      }
      processIncomingPacket({
        event: 'chat',
        data: { ...actor, comment: chats[step % chats.length] },
      });
    };

    runStep();
    liveSimInterval = setInterval(runStep, 2200);
    liveSimInterval.unref?.();
    broadcast('status', getStatusPayload());
  }

  const tiktokClient = createTikTokLiveClient({
    configPath: tiktokConfigPath,
    ...(TikTokConnectionClass ? { ConnectionClass: TikTokConnectionClass } : {}),
    onEvent: (packet) => processIncomingPacket(packet),
    onStatusChange: () => broadcast('status', getStatusPayload()),
  });

  const server = http.createServer(async (req, res) => {
    if (!isLoopbackAddress(req.socket.remoteAddress)) {
      sendJson(res, 403, { ok: false, error: 'Akses hanya diizinkan dari perangkat lokal (loopback).' });
      return;
    }

    const reqUrl = new URL(req.url || '/', `http://localtest.me:${boundPort}`);
    const pathname = reqUrl.pathname;
    const method = (req.method || 'GET').toUpperCase();

    try {
      if (method === 'GET' && pathname === '/api/stream') {
        res.writeHead(200, {
          'Content-Type': 'text/event-stream; charset=utf-8',
          'Cache-Control': 'no-cache, no-transform',
          Connection: 'keep-alive',
          'X-Accel-Buffering': 'no',
        });
        res.write(`event: status\ndata: ${JSON.stringify(getStatusPayload())}\n\n`);
        res.write(`event: ego_state\ndata: ${JSON.stringify(egoEngine.getPublicState())}\n\n`);
        sseClients.add(res);

        req.on('close', () => {
          sseClients.delete(res);
        });
        return;
      }

      if (method === 'GET' && pathname === '/api/status') {
        sendJson(res, 200, getStatusPayload());
        return;
      }

      if (method === 'GET' && pathname === '/api/hall-of-fame') {
        sendJson(res, 200, { ok: true, ego: egoEngine.getPublicState() });
        return;
      }

      if (method === 'GET' && pathname === '/api/audio/manifest') {
        try {
          if (!fs.existsSync(AUDIO_MANIFEST_PATH)) {
            sendJson(res, 200, {
              ok: true,
              manifest: { bgm: [], sfx: [], voice: [], counts: { bgm: 0, sfx: 0, voice: 0, total: 0 } },
            });
            return;
          }
          const manifest = JSON.parse(fs.readFileSync(AUDIO_MANIFEST_PATH, 'utf8'));
          sendJson(res, 200, { ok: true, manifest });
        } catch (err) {
          sendJson(res, 500, { ok: false, error: err?.message || 'Gagal membaca manifest audio.' });
        }
        return;
      }

      if (method === 'POST' && pathname === '/api/audio/play') {
        const body = await readJsonBody(req);
        const type = String(body.type || '').trim().toLowerCase();
        if (!['voice', 'sfx', 'bgm'].includes(type)) {
          sendJson(res, 400, { ok: false, error: 'Tipe audio harus voice, sfx, atau bgm.' });
          return;
        }
        const payload = {
          type,
          id: String(body.id || ''),
          url: String(body.url || ''),
          text: String(body.text || ''),
          title: String(body.title || ''),
          voiceRole: String(body.voiceRole || ''),
          mode: String(body.mode || ''),
          volume: body.volume !== undefined ? Number(body.volume) : undefined,
          timestamp: Date.now(),
        };
        broadcast('audio_trigger', payload);
        sendJson(res, 200, { ok: true, trigger: payload });
        return;
      }

      if (method === 'POST' && pathname === '/api/ego/control') {
        const body = await readJsonBody(req);
        const action = String(body.action || '').trim().toLowerCase();

        if (action === 'sudden_death') {
          const egoState = egoEngine.setSuddenDeath(Boolean(body.enabled));
          broadcast('ego_state', egoState);
          broadcast('control', { action: 'sudden_death', enabled: egoState.suddenDeath, timestamp: Date.now() });
          broadcast('status', getStatusPayload());
          if (egoState.suddenDeath) {
            void triggerTtsAsync({
              text: 'Mode Perang Cepat aktif! Ketahanan tahta turun dua kali lipat! Serbu Singgasana sekarang!',
              priority: 'high',
              bypassCooldown: true,
            });
          }
          sendJson(res, 200, { ok: true, ego: egoState });
          return;
        }

        if (action === 'bounty_rush') {
          const durationSec = Number(body.durationSec || 30);
          const egoState = egoEngine.triggerBountyRush(durationSec);
          broadcast('ego_state', egoState);
          broadcast('control', {
            action: 'bounty_rush',
            durationSec: egoState.bountyRushRemainingSec,
            timestamp: Date.now(),
          });
          broadcast('status', getStatusPayload());
          void triggerTtsAsync({
            text: PROVOCATION_LINES.taunt_bounty,
            priority: 'high',
            bypassCooldown: true,
          });
          sendJson(res, 200, { ok: true, ego: egoState });
          return;
        }

        if (action === 'provoke_tts') {
          const presetKey = String(body.preset || '').trim();
          const rawText = body.text || PROVOCATION_LINES[presetKey] || PROVOCATION_LINES.taunt_challengers;
          const text = sanitizeSpeechText(rawText, 140);
          if (!text) {
            sendJson(res, 400, { ok: false, error: 'Teks provokasi kosong.' });
            return;
          }
          const clip = await triggerTtsAsync({ text, priority: 'high', bypassCooldown: true });
          broadcast('control', { action: 'provoke_banner', text, timestamp: Date.now() });
          sendJson(res, 200, { ok: true, text, clip });
          return;
        }

        if (action === 'record_coup') {
          const egoState = egoEngine.recordCoup(body.user || {});
          broadcast('ego_state', egoState);
          broadcast('status', getStatusPayload());
          sendJson(res, 200, { ok: true, ego: egoState });
          return;
        }

        if (action === 'record_reign') {
          const egoState = egoEngine.recordReign(body.user || {}, body.reignSeconds || 0);
          broadcast('ego_state', egoState);
          broadcast('status', getStatusPayload());
          sendJson(res, 200, { ok: true, ego: egoState });
          return;
        }

        if (action === 'reset_hof') {
          const egoState = egoEngine.resetHallOfFame();
          broadcast('ego_state', egoState);
          broadcast('status', getStatusPayload());
          sendJson(res, 200, { ok: true, ego: egoState });
          return;
        }

        if (action === 'demo_war') {
          stopLiveSimulation();
          runDemoSultanWar();
          sendJson(res, 200, { ok: true, message: 'Demo Perang Sultan dimulai!' });
          return;
        }

        if (action === 'live_sim_start') {
          startLiveSimulation();
          sendJson(res, 200, { ok: true, liveSimRunning: true, message: 'Simulasi LIVE penuh aktif!' });
          return;
        }

        if (action === 'live_sim_stop') {
          stopLiveSimulation();
          sendJson(res, 200, { ok: true, liveSimRunning: false, message: 'Simulasi LIVE dihentikan.' });
          return;
        }

        sendJson(res, 400, { ok: false, error: 'Aksi ego tidak dikenali.' });
        return;
      }

      if (method === 'GET' && pathname === '/api/tiktok/status') {
        sendJson(res, 200, { ok: true, tiktok: tiktokClient.getStatus() });
        return;
      }

      if (method === 'POST' && pathname === '/api/tiktok/connect') {
        const body = await readJsonBody(req);
        try {
          const tiktok = await tiktokClient.connect(body);
          broadcast('status', getStatusPayload());
          sendJson(res, 200, { ok: true, tiktok });
        } catch (err) {
          sendJson(res, 400, { ok: false, error: err?.message || 'Username TikTok tidak valid.' });
        }
        return;
      }

      if (method === 'POST' && pathname === '/api/tiktok/disconnect') {
        const tiktok = await tiktokClient.disconnect();
        broadcast('status', getStatusPayload());
        sendJson(res, 200, { ok: true, tiktok });
        return;
      }

      if (method === 'POST' && (pathname === '/api/simulate' || pathname === '/api/webhook')) {
        const body = await readJsonBody(req);
        const result = processIncomingPacket(body);
        sendJson(res, result.ok ? 200 : 400, result);
        return;
      }

      if (method === 'GET' && pathname === '/api/tts/config') {
        sendJson(res, 200, { ok: true, config: ttsService.getPublicConfig() });
        return;
      }

      if (method === 'POST' && pathname === '/api/tts/config') {
        const body = await readJsonBody(req);
        const updated = ttsService.updateConfig(body);
        broadcast('status', getStatusPayload());
        sendJson(res, 200, { ok: true, config: updated });
        return;
      }

      if (method === 'GET' && pathname === '/api/tts/voices') {
        try {
          const voices = await ttsService.listElevenLabsVoices();
          sendJson(res, 200, { ok: true, voices });
        } catch (err) {
          sendJson(res, 400, { ok: false, error: err?.message || 'Gagal memuat daftar suara' });
        }
        return;
      }

      if (method === 'POST' && pathname === '/api/tts/test') {
        const body = await readJsonBody(req);
        const text =
          body.text ||
          'Geger seantero Nusantara! Gusti Prabu baru telah menduduki Singgasana Garuda Kencana!';
        const priority = body.priority === 'normal' ? 'normal' : 'high';
        const clip = await ttsService.synthesize({
          text,
          priority,
          forceProvider: body.forceProvider || null,
          bypassCooldown: true,
        });
        if (!clip) {
          sendJson(res, 400, { ok: false, error: 'Teks kosong atau tidak valid.' });
          return;
        }
        if (body.broadcast !== false) {
          broadcast('tts_clip', clip);
        }
        broadcast('status', getStatusPayload());
        sendJson(res, 200, { ok: true, ...clip });
        return;
      }

      if (method === 'GET' && pathname.startsWith('/api/tts/clip/')) {
        const clipId = pathname.slice('/api/tts/clip/'.length);
        const clip = ttsService.getClip(clipId);
        if (!clip) {
          sendJson(res, 404, { ok: false, error: 'Klip audio tidak ditemukan atau kedaluwarsa.' });
          return;
        }
        res.writeHead(200, {
          'Content-Type': clip.mimeType || 'audio/mpeg',
          'Content-Length': String(clip.buffer.length),
          'Cache-Control': 'no-store',
        });
        res.end(clip.buffer);
        return;
      }

      if (method === 'GET' || method === 'HEAD') {
        serveStaticFile(pathname, res);
        return;
      }

      sendJson(res, 404, { ok: false, error: 'Endpoint tidak ditemukan' });
    } catch (err) {
      sendJson(res, 400, { ok: false, error: err?.message || 'Permintaan tidak valid' });
    }
  });

  const heartbeat = setInterval(() => {
    for (const clientRes of sseClients) {
      try {
        clientRes.write(': ping\n\n');
      } catch {
        sseClients.delete(clientRes);
      }
    }
  }, 15000);
  heartbeat.unref?.();

  async function start() {
    await new Promise((resolve, reject) => {
      server.once('error', reject);
      server.listen(port, () => {
        server.off('error', reject);
        const addr = server.address();
        if (addr && typeof addr === 'object') {
          boundPort = addr.port;
        }
        resolve();
      });
    });

    if (autoConnectTikTok) {
      tiktokClient.autoStartIfConfigured();
    }
    return getStatusPayload();
  }

  async function stop() {
    clearInterval(heartbeat);
    clearDemoTimers();
      stopLiveSimulation();
    await tiktokClient.disconnect();
    for (const clientRes of sseClients) {
      try {
        clientRes.end();
      } catch {
        // ignore
      }
    }
    sseClients.clear();
    await new Promise((resolve) => server.close(() => resolve()));
  }

  return {
    server,
    start,
    stop,
    getStatusPayload,
    ttsService,
    egoEngine,
  };
}

const isDirectRun =
  process.argv[1] && path.resolve(process.argv[1]) === path.resolve(__filename);

if (isDirectRun) {
  const PORT = Number(process.env.PORT || 3430);
  const app = createAppServer({ port: PORT, autoConnectTikTok: true });

  app
    .start()
    .then((status) => {
      console.log('');
      console.log('====================================================');
      console.log('  SINGGASANA NUSANTARA 3D v2 — Perang Sultan LIVE! ');
      console.log('====================================================');
      console.log(`  Link LIVE Studio (bersih) : ${status.links.liveGame}`);
      console.log(`  Link Tes + Kontrol Host   : ${status.links.testGame}`);
      console.log(`  Panel Kontrol & ElevenLabs: ${status.links.panel}`);
      console.log(`  Konektor TikTok LIVE      : Built-in (tanpa TikFinity!)`);
      console.log(`  Mode TTS aktif            : ${status.tts.mode} (ElevenLabs: ${status.tts.hasApiKey ? status.tts.maskedApiKey : 'belum disetel'})`);
      console.log('  Jangan tutup jendela ini selama LIVE berlangsung.');
      console.log('====================================================');
      console.log('');
    })
    .catch((err) => {
      if (err && err.code === 'EADDRINUSE') {
        console.error(
          `[ERROR] Port ${PORT} sudah dipakai aplikasi/server lain. Tutup server sebelumnya lalu jalankan mulai.bat lagi.`
        );
      } else {
        console.error('[ERROR] Gagal menyalakan server:', err?.message || err);
      }
      process.exit(1);
    });

  for (const sig of ['SIGINT', 'SIGTERM']) {
    process.on(sig, async () => {
      console.log('\nMematikan server Tahta Sultan 3D...');
      await app.stop();
      process.exit(0);
    });
  }
}
