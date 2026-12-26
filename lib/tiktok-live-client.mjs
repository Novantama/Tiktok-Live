import fs from 'node:fs';
import path from 'node:path';
import {
  TikTokLiveConnection,
  WebcastEvent,
  ControlEvent,
  UserOfflineError,
} from 'tiktok-live-connector';
import { maskApiKey } from './tts-service.mjs';

export function normalizeTikTokUsername(raw = '') {
  let str = String(raw || '').trim();
  if (!str) return '';
  // Support full TikTok URLs like https://www.tiktok.com/@username/live
  const urlMatch = str.match(/tiktok\.com\/@?([a-zA-Z0-9._-]+)/i);
  if (urlMatch) {
    str = urlMatch[1];
  }
  str = str.replace(/^@+/, '').split(/[/?#]/)[0].trim();
  return str;
}

function redactSecret(msg, secret) {
  let out = String(msg || 'Terjadi kesalahan koneksi');
  if (secret && secret.length >= 6) {
    out = out.split(secret).join('<REDACTED>');
  }
  return out;
}

function isOfflineError(err) {
  if (!err) return false;
  if (err instanceof UserOfflineError) return true;
  const name = String(err.name || '');
  const msg = String(err.message || '');
  return (
    name === 'UserOfflineError' ||
    /offline|not live|room_id|isn't live|live has ended/i.test(msg)
  );
}

export function createTikTokLiveClient({
  configPath = path.resolve(process.cwd(), '.tiktok-config.json'),
  onEvent = () => {},
  onStatusChange = () => {},
  ConnectionClass = TikTokLiveConnection,
  pollIntervalMs = 15000,
} = {}) {
  let config = {
    uniqueId: '',
    autoReconnect: true,
    eulerApiKey: '',
  };

  let connection = null;
  let retryTimer = null;
  let manualStop = false;
  let connectSeq = 0;

  const state = {
    connected: false,
    connecting: false,
    waitingForLive: false,
    roomId: null,
    viewerCount: 0,
    statusText: 'Belum dihubungkan',
    lastError: null,
    lastEventAt: null,
  };

  function loadConfig() {
    try {
      if (fs.existsSync(configPath)) {
        const parsed = JSON.parse(fs.readFileSync(configPath, 'utf8'));
        if (parsed && typeof parsed === 'object') {
          if (typeof parsed.uniqueId === 'string') {
            config.uniqueId = normalizeTikTokUsername(parsed.uniqueId);
          }
          if (typeof parsed.autoReconnect === 'boolean') {
            config.autoReconnect = parsed.autoReconnect;
          }
          if (typeof parsed.eulerApiKey === 'string') {
            config.eulerApiKey = parsed.eulerApiKey.trim();
          }
        }
      }
    } catch {
      // Keep defaults on unreadable config
    }
  }

  function persistConfig() {
    try {
      fs.mkdirSync(path.dirname(configPath), { recursive: true });
      fs.writeFileSync(configPath, JSON.stringify(config, null, 2), 'utf8');
    } catch (err) {
      console.warn('[TikTok LIVE] Gagal menyimpan .tiktok-config.json:', err?.message || 'write error');
    }
  }

  function getStatus() {
    return {
      connected: state.connected,
      connecting: state.connecting,
      waitingForLive: state.waitingForLive,
      uniqueId: config.uniqueId,
      roomId: state.roomId,
      viewerCount: state.viewerCount,
      autoReconnect: config.autoReconnect,
      hasEulerApiKey: Boolean(config.eulerApiKey),
      maskedEulerApiKey: maskApiKey(config.eulerApiKey),
      statusText: state.statusText,
      lastError: state.lastError,
      lastEventAt: state.lastEventAt,
    };
  }

  function emitStatus() {
    onStatusChange(getStatus());
  }

  function clearRetryTimer() {
    if (retryTimer) {
      clearTimeout(retryTimer);
      retryTimer = null;
    }
  }

  function scheduleRetry(seq) {
    if (manualStop || !config.autoReconnect || !config.uniqueId) return;
    clearRetryTimer();
    retryTimer = setTimeout(() => {
      retryTimer = null;
      if (manualStop || seq !== connectSeq) return;
      void connect({ internalRetry: true });
    }, pollIntervalMs);
    retryTimer.unref?.();
  }

  async function teardownConnection() {
    const prev = connection;
    connection = null;
    if (prev) {
      try {
        prev.removeAllListeners?.();
      } catch {
        // ignore
      }
      try {
        await prev.disconnect?.();
      } catch {
        // ignore
      }
    }
  }

  function forwardEvent(event, data) {
    state.lastEventAt = Date.now();
    onEvent({ event, data });
  }

  async function connect({
    uniqueId,
    autoReconnect,
    eulerApiKey,
    clearEulerApiKey,
    internalRetry = false,
  } = {}) {
    if (!internalRetry) {
      if (uniqueId !== undefined) {
        const cleaned = normalizeTikTokUsername(uniqueId);
        if (!cleaned) {
          throw new Error('Username TikTok tidak boleh kosong.');
        }
        config.uniqueId = cleaned;
      }
      if (typeof autoReconnect === 'boolean') {
        config.autoReconnect = autoReconnect;
      }
      if (clearEulerApiKey === true) {
        config.eulerApiKey = '';
      } else if (typeof eulerApiKey === 'string') {
        const trimmed = eulerApiKey.trim();
        const currentMasked = maskApiKey(config.eulerApiKey);
        if (trimmed && trimmed !== currentMasked && !trimmed.includes('...')) {
          config.eulerApiKey = trimmed;
        }
      }
      persistConfig();
    }

    if (!config.uniqueId) {
      throw new Error('Username TikTok belum diisi.');
    }

    clearRetryTimer();
    manualStop = false;
    const seq = ++connectSeq;

    await teardownConnection();

    state.connected = false;
    state.connecting = true;
    state.waitingForLive = false;
    state.roomId = null;
    state.viewerCount = 0;
    state.lastError = null;
    state.statusText = `Menghubungkan ke @${config.uniqueId}...`;
    emitStatus();

    const options = {
      processInitialData: false,
      enableExtendedGiftInfo: true,
    };
    if (config.eulerApiKey) {
      options.apiKey = config.eulerApiKey;
    }

    let conn;
    try {
      conn = new ConnectionClass(config.uniqueId, options);
    } catch (err) {
      if (seq !== connectSeq) return getStatus();
      state.connecting = false;
      state.lastError = redactSecret(err?.message || 'Gagal membuat koneksi TikTok LIVE', config.eulerApiKey);
      state.statusText = `Gagal menghubungkan ke @${config.uniqueId}`;
      emitStatus();
      return getStatus();
    }

    connection = conn;

    const onConnected = (connState) => {
      if (seq !== connectSeq) return;
      state.connected = true;
      state.connecting = false;
      state.waitingForLive = false;
      state.roomId = connState?.roomId ? String(connState.roomId) : (conn.roomId ? String(conn.roomId) : null);
      state.lastError = null;
      state.statusText = `Terhubung ke LIVE @${config.uniqueId}`;
      console.log(`[TikTok LIVE] Terhubung ke @${config.uniqueId}${state.roomId ? ` (Room ${state.roomId})` : ''}`);
      emitStatus();
    };

    const onDisconnected = (reason) => {
      if (seq !== connectSeq) return;
      const wasConnected = state.connected;
      state.connected = false;
      state.connecting = false;
      state.viewerCount = 0;
      if (manualStop) {
        state.waitingForLive = false;
        state.statusText = 'Terputus';
      } else if (config.autoReconnect) {
        state.waitingForLive = true;
        state.statusText = `Stanby: Menunggu @${config.uniqueId} mulai siaran LIVE...`;
        if (wasConnected) {
          console.log(`[TikTok LIVE] Siaran @${config.uniqueId} berakhir/terputus${reason ? ` (${reason})` : ''}. Mode stanby aktif...`);
        }
        scheduleRetry(seq);
      } else {
        state.waitingForLive = false;
        state.statusText = `Terputus dari @${config.uniqueId}`;
      }
      emitStatus();
    };

    const onError = (err) => {
      if (seq !== connectSeq) return;
      const msg = redactSecret(err?.info || err?.message || err, config.eulerApiKey);
      state.lastError = msg;
      console.warn(`[TikTok LIVE] Info/Error @${config.uniqueId}: ${msg}`);
      emitStatus();
    };

    conn.on(ControlEvent?.CONNECTED || 'connected', onConnected);
    conn.on(ControlEvent?.DISCONNECTED || 'disconnected', () => onDisconnected('disconnected'));
    conn.on(WebcastEvent?.STREAM_END || 'streamEnd', () => onDisconnected('streamEnd'));
    conn.on(ControlEvent?.ERROR || 'error', onError);

    conn.on(WebcastEvent?.CHAT || 'chat', (data) => forwardEvent('chat', data));
    conn.on(WebcastEvent?.GIFT || 'gift', (data) => forwardEvent('gift', data));
    conn.on(WebcastEvent?.LIKE || 'like', (data) => forwardEvent('like', data));
    conn.on(WebcastEvent?.FOLLOW || 'follow', (data) => forwardEvent('follow', data));
    conn.on(WebcastEvent?.ROOM_USER || 'roomUser', (data) => {
      if (seq !== connectSeq) return;
      const count = Number(data?.viewerCount ?? data?.viewer_count ?? 0);
      if (Number.isFinite(count) && count >= 0) {
        state.viewerCount = Math.floor(count);
        emitStatus();
      }
    });

    try {
      const connState = await conn.connect();
      if (seq !== connectSeq) {
        await conn.disconnect?.().catch(() => {});
        return getStatus();
      }
      if (!state.connected) {
        onConnected(connState);
      }
    } catch (err) {
      if (seq !== connectSeq) return getStatus();
      connection = null;
      state.connected = false;
      state.connecting = false;

      if (isOfflineError(err)) {
        state.lastError = null;
        if (config.autoReconnect) {
          state.waitingForLive = true;
          state.statusText = `Stanby: Menunggu @${config.uniqueId} mulai siaran LIVE...`;
          console.log(`[TikTok LIVE] @${config.uniqueId} sedang offline. Stanby otomatis memeriksa ulang...`);
          scheduleRetry(seq);
        } else {
          state.waitingForLive = false;
          state.statusText = `@${config.uniqueId} sedang tidak LIVE`;
        }
      } else {
        const cleanMsg = redactSecret(err?.message || 'Gagal terhubung ke TikTok LIVE', config.eulerApiKey);
        state.lastError = cleanMsg;
        state.waitingForLive = config.autoReconnect;
        state.statusText = config.autoReconnect
          ? `Gagal sementara (@${config.uniqueId}), mencoba ulang...`
          : `Gagal terhubung ke @${config.uniqueId}`;
        console.warn(`[TikTok LIVE] Gagal terhubung ke @${config.uniqueId}: ${cleanMsg}`);
        scheduleRetry(seq);
      }
      emitStatus();
    }

    return getStatus();
  }

  async function disconnect() {
    manualStop = true;
    connectSeq += 1;
    clearRetryTimer();
    await teardownConnection();
    state.connected = false;
    state.connecting = false;
    state.waitingForLive = false;
    state.roomId = null;
    state.viewerCount = 0;
    state.lastError = null;
    state.statusText = 'Terputus';
    emitStatus();
    return getStatus();
  }

  function autoStartIfConfigured() {
    if (config.uniqueId) {
      console.log(`[TikTok LIVE] Menghubungkan otomatis ke @${config.uniqueId}...`);
      void connect({ internalRetry: true });
    }
  }

  loadConfig();

  return {
    connect,
    disconnect,
    autoStartIfConfigured,
    getStatus,
  };
}
