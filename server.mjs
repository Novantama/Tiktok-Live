import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createWarkopEngine } from './lib/warkop-engine.mjs';
import { createTikTokLiveClient } from './lib/tiktok-live-client.mjs';
import { createTtsService } from './lib/tts-service.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
  '.glb': 'model/gltf-binary',
  '.mp3': 'audio/mpeg',
  '.wav': 'audio/wav',
  '.ico': 'image/x-icon',
};

const ALLOWED_AVATAR_HOST_RE = /(?:^|\.)(?:tiktokcdn\.com|tiktokcdn-us\.com|tiktokcdn-eu\.com|ibytedtos\.com|muscdn\.com)$/i;

function isLoopbackAddress(addr = '') {
  return addr === '127.0.0.1' || addr === '::1' || addr === '::ffff:127.0.0.1';
}

function sendJson(res, status, data) {
  const body = JSON.stringify(data);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
  });
  res.end(body);
}

function readJsonBody(req, maxBytes = 64 * 1024) {
  return new Promise((resolve, reject) => {
    let raw = '';
    let size = 0;
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > maxBytes) {
        req.destroy();
        reject(new Error('Body too large'));
        return;
      }
      raw += chunk.toString('utf8');
    });
    req.on('end', () => {
      if (!raw.trim()) return resolve({});
      try {
        resolve(JSON.parse(raw));
      } catch {
        reject(new Error('Invalid JSON'));
      }
    });
    req.on('error', reject);
  });
}

function extractTikTokUser(data = {}) {
  const userObj = data.user || data;
  return {
    userId: String(userObj.uniqueId || userObj.userId || data.uniqueId || 'warga'),
    nickname: String(userObj.nickname || userObj.uniqueId || data.nickname || 'Warga'),
    avatarUrl: String(
      userObj.profilePictureUrl
      || userObj.avatarThumb?.urlList?.[0]
      || data.profilePictureUrl
      || '',
    ),
  };
}

export function createAppServer({
  publicDir = path.join(__dirname, 'public'),
  recordsPath = path.join(__dirname, '.warkop-records.json'),
  ttsConfigPath = path.join(__dirname, '.tts-config.json'),
  tiktokConfigPath = path.join(__dirname, '.tiktok-config.json'),
  autoStartTikTok = true,
  timersEnabled = true,
  rng = Math.random,
} = {}) {
  const sseClients = new Set();

  function broadcast(event, data) {
    const payload = `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`;
    for (const res of sseClients) {
      try {
        res.write(payload);
      } catch {
        sseClients.delete(res);
      }
    }
  }

  const engine = createWarkopEngine({
    recordsPath,
    timersEnabled,
    rng,
    onEmit: (type, payload) => broadcast(type, payload),
  });

  const tts = createTtsService({ configPath: ttsConfigPath });

  const tiktok = createTikTokLiveClient({
    configPath: tiktokConfigPath,
    onStatusChange: (status) => broadcast('tiktok_status', status),
    onEvent: ({ event, data }) => {
      const user = extractTikTokUser(data);
      if (event === 'chat') {
        engine.handleComment({
          ...user,
          comment: data?.comment || data?.text || '',
        });
      } else if (event === 'gift') {
        // Skip intermediate streak events for streakable gifts
        const giftType = Number(data?.giftType ?? data?.gift?.giftType ?? 0);
        const repeatEnd = data?.repeatEnd;
        if (giftType === 1 && repeatEnd === false) return;
        engine.handleGift({
          ...user,
          giftName: data?.giftName || data?.gift?.name || 'Gift',
          diamondCount: Number(data?.diamondCount ?? data?.gift?.diamondCount ?? 1),
          repeatCount: Number(data?.repeatCount ?? 1),
        });
      } else if (event === 'like') {
        engine.handleLike({
          ...user,
          likeCount: Number(data?.likeCount ?? 1),
        });
      } else if (event === 'follow') {
        engine.handleFollow(user);
      }
    },
  });

  const heartbeat = setInterval(() => {
    for (const res of sseClients) {
      try {
        res.write(': ping\n\n');
      } catch {
        sseClients.delete(res);
      }
    }
  }, 20000);
  heartbeat.unref?.();

  async function handleAvatarProxy(reqUrl, res) {
    const target = reqUrl.searchParams.get('url') || '';
    let parsed;
    try {
      parsed = new URL(target);
    } catch {
      res.writeHead(204);
      return res.end();
    }
    if (parsed.protocol !== 'https:' || !ALLOWED_AVATAR_HOST_RE.test(parsed.hostname)) {
      res.writeHead(204);
      return res.end();
    }
    try {
      const upstream = await fetch(parsed.href, {
        signal: AbortSignal.timeout(4000),
      });
      if (!upstream.ok) {
        res.writeHead(204);
        return res.end();
      }
      const ctype = upstream.headers.get('content-type') || 'image/jpeg';
      if (!ctype.startsWith('image/')) {
        res.writeHead(204);
        return res.end();
      }
      const buf = Buffer.from(await upstream.arrayBuffer());
      if (buf.length > 256 * 1024) {
        res.writeHead(204);
        return res.end();
      }
      res.writeHead(200, {
        'Content-Type': ctype,
        'Cache-Control': 'public, max-age=3600',
        'Access-Control-Allow-Origin': '*',
      });
      res.end(buf);
    } catch {
      res.writeHead(204);
      res.end();
    }
  }

  function serveStatic(pathname, res) {
    const rel = pathname === '/'
      ? 'game.html'
      : pathname === '/panel'
        ? 'panel.html'
        : pathname.replace(/^\/+/, '');
    const safePath = path.normalize(path.join(publicDir, rel));
    if (!safePath.startsWith(path.resolve(publicDir))) {
      res.writeHead(403);
      return res.end('Forbidden');
    }
    fs.stat(safePath, (err, stat) => {
      if (err || !stat.isFile()) {
        res.writeHead(404);
        return res.end('Not found');
      }
      const ext = path.extname(safePath).toLowerCase();
      res.writeHead(200, {
        'Content-Type': MIME_TYPES[ext] || 'application/octet-stream',
        'Cache-Control': ext === '.html' ? 'no-cache' : 'public, max-age=60',
      });
      fs.createReadStream(safePath).pipe(res);
    });
  }

  const server = http.createServer(async (req, res) => {
    const remote = req.socket?.remoteAddress || '';
    if (!isLoopbackAddress(remote)) {
      res.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' });
      return res.end('Loopback access only');
    }

    const reqUrl = new URL(req.url || '/', 'http://localhost');
    const pathname = reqUrl.pathname;
    const method = (req.method || 'GET').toUpperCase();

    try {
      // SSE stream
      if (method === 'GET' && pathname === '/events') {
        res.writeHead(200, {
          'Content-Type': 'text/event-stream; charset=utf-8',
          'Cache-Control': 'no-cache, no-transform',
          Connection: 'keep-alive',
        });
        res.write(`event: snapshot\ndata: ${JSON.stringify(engine.getSnapshot())}\n\n`);
        res.write(`event: tiktok_status\ndata: ${JSON.stringify(tiktok.getStatus())}\n\n`);
        sseClients.add(res);
        req.on('close', () => sseClients.delete(res));
        return;
      }

      if (method === 'GET' && pathname === '/api/state') {
        return sendJson(res, 200, {
          ...engine.getSnapshot(),
          tiktok: tiktok.getStatus(),
          tts: tts.getPublicConfig(),
        });
      }

      if (method === 'GET' && pathname === '/api/avatar-proxy') {
        return await handleAvatarProxy(reqUrl, res);
      }

      // Warkop config
      if (method === 'POST' && pathname === '/api/warkop/config') {
        const body = await readJsonBody(req);
        return sendJson(res, 200, { ok: true, config: engine.updateConfig(body) });
      }

      // Simulation endpoints
      if (method === 'POST' && pathname === '/api/sim/comment') {
        const body = await readJsonBody(req);
        const result = engine.handleComment(body);
        return sendJson(res, 200, { ok: true, command: result.command, caught: result.caught });
      }
      if (method === 'POST' && pathname === '/api/sim/gift') {
        const body = await readJsonBody(req);
        const result = engine.handleGift(body);
        return sendJson(res, 200, { ok: true, action: result.classified.action, tier: result.classified.tier });
      }
      if (method === 'POST' && pathname === '/api/sim/like') {
        const body = await readJsonBody(req);
        return sendJson(res, 200, { ok: true, ...engine.handleLike(body) });
      }
      if (method === 'POST' && pathname === '/api/sim/follow') {
        const body = await readJsonBody(req);
        engine.handleFollow(body);
        return sendJson(res, 200, { ok: true });
      }
      if (method === 'POST' && pathname === '/api/sim/event') {
        const body = await readJsonBody(req);
        const ev = engine.triggerRandomEvent(String(body.type || ''), { targetUserId: body.targetUserId || null });
        return sendJson(res, 200, { ok: Boolean(ev), event: ev });
      }
      if (method === 'POST' && pathname === '/api/sim/reset') {
        engine.resetRound();
        return sendJson(res, 200, { ok: true });
      }
      if (method === 'POST' && pathname === '/api/sim/shift') {
        const body = await readJsonBody(req);
        const shift = engine.setShift(String(body.shift || 'sore'));
        return sendJson(res, 200, { ok: Boolean(shift), shift });
      }
      if (method === 'POST' && pathname === '/api/sim/level') {
        const body = await readJsonBody(req);
        const lv = engine.setLevel(Number(body.level) || 1);
        return sendJson(res, 200, { ok: true, ...lv });
      }
      if (method === 'POST' && pathname === '/api/sim/minigame') {
        const body = await readJsonBody(req);
        const mg = engine.startMiniGame(String(body.type || ''));
        return sendJson(res, 200, { ok: Boolean(mg), miniGame: mg });
      }
      if (method === 'POST' && pathname === '/api/sim/cameo') {
        const body = await readJsonBody(req);
        const cameo = engine.triggerCameo(String(body.type || ''));
        return sendJson(res, 200, { ok: Boolean(cameo), cameo });
      }
      if (method === 'POST' && pathname === '/api/sim/streak') {
        const body = await readJsonBody(req);
        const loyalty = engine.boostLoyalty(body, Number(body.sessions) || 3);
        return sendJson(res, 200, { ok: true, loyalty });
      }

      // Direct TikTok LIVE endpoints
      if (method === 'GET' && pathname === '/api/tiktok/status') {
        return sendJson(res, 200, tiktok.getStatus());
      }
      if (method === 'POST' && pathname === '/api/tiktok/connect') {
        const body = await readJsonBody(req);
        const status = await tiktok.connect(body);
        return sendJson(res, 200, status);
      }
      if (method === 'POST' && pathname === '/api/tiktok/disconnect') {
        const status = await tiktok.disconnect();
        return sendJson(res, 200, status);
      }

      // TTS endpoints
      if (method === 'GET' && pathname === '/api/tts/config') {
        return sendJson(res, 200, tts.getPublicConfig());
      }
      if (method === 'POST' && pathname === '/api/tts/config') {
        const body = await readJsonBody(req);
        return sendJson(res, 200, tts.updateConfig(body));
      }
      if (method === 'GET' && pathname === '/api/tts/voices') {
        const voices = await tts.listElevenLabsVoices();
        return sendJson(res, 200, { voices });
      }
      if (method === 'POST' && pathname === '/api/tts/speak') {
        const body = await readJsonBody(req);
        const result = await tts.synthesize(body.text || '', {
          kind: body.kind || 'event',
          force: Boolean(body.force),
        });
        return sendJson(res, 200, result);
      }
      if (method === 'GET' && pathname.startsWith('/api/tts/clip/')) {
        const clipId = pathname.slice('/api/tts/clip/'.length);
        const clip = tts.getClip(clipId);
        if (!clip) {
          res.writeHead(404);
          return res.end('Clip not found');
        }
        res.writeHead(200, {
          'Content-Type': clip.mimeType || 'audio/mpeg',
          'Cache-Control': 'no-store',
        });
        return res.end(clip.buffer);
      }

      // Static files
      if (method === 'GET' || method === 'HEAD') {
        return serveStatic(pathname, res);
      }

      sendJson(res, 404, { error: 'Not found' });
    } catch (err) {
      sendJson(res, 400, { error: String(err?.message || 'Bad request') });
    }
  });

  if (autoStartTikTok) {
    tiktok.autoStartIfConfigured();
  }

  return {
    server,
    engine,
    tiktok,
    tts,
    close: async () => {
      clearInterval(heartbeat);
      engine.destroy();
      await tiktok.disconnect().catch(() => {});
      for (const res of sseClients) {
        try { res.end(); } catch { /* ignore */ }
      }
      sseClients.clear();
      await new Promise((resolve) => server.close(() => resolve()));
    },
  };
}

// CLI entrypoint
const isMain = process.argv[1] && path.resolve(process.argv[1]) === path.resolve(__filename);
if (isMain) {
  const PORT = Number(process.env.PORT) || 3430;
  const app = createAppServer();
  // Bind dual-stack (no '127.0.0.1' host string) so both IPv4 & IPv6 loopback work cleanly
  app.server.listen(PORT, () => {
    console.log(`☕ Warkop Chaos 3D berjalan di http://localhost:${PORT}/game.html`);
    console.log(`🎛️  Panel Host tersedia di http://localhost:${PORT}/panel`);
  });

  const shutdown = async () => {
    await app.close();
    process.exit(0);
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}
