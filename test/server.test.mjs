import test from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { UserOfflineError } from 'tiktok-live-connector';
import {
  classifyGift,
  normalizeIncomingEvent,
  sanitizeSpeechText,
} from '../lib/gift-rules.mjs';
import { normalizeTikTokUsername } from '../lib/tiktok-live-client.mjs';
import { maskApiKey } from '../lib/tts-service.mjs';
import { createAppServer } from '../server.mjs';

test('sanitizeSpeechText removes URLs, repeated chars, and truncates cleanly', () => {
  const dirty = 'Halo https://example.com aaaaaaaa!!!!!! 😂😂 cek ombak';
  const cleaned = sanitizeSpeechText(dirty, 80);
  assert.equal(cleaned.includes('http'), false);
  assert.equal(cleaned.includes('aaaa'), false);
  assert.equal(cleaned.includes('!!!'), false);
  assert.ok(cleaned.includes('Halo'));
});

test('classifyGift matches specific named gifts and coin fallbacks', () => {
  assert.equal(classifyGift({ giftName: 'Mawar', diamondCount: 1 }).actionId, 'bom_kudeta');
  assert.equal(classifyGift({ giftName: 'Rose', diamondCount: 1 }).actionId, 'bom_kudeta');
  assert.equal(classifyGift({ giftName: 'Jari Hati', diamondCount: 5 }).actionId, 'tameng_jetpack');
  assert.equal(classifyGift({ giftName: 'Kopi', diamondCount: 1 }).actionId, 'tameng_jetpack');
  assert.equal(classifyGift({ giftName: 'Donat', diamondCount: 30 }).actionId, 'titan_petir');
  assert.equal(classifyGift({ giftName: 'Singa', diamondCount: 29999 }).actionId, 'meteor_sultan');

  // Fallbacks by coin total when gift name is unknown
  assert.equal(classifyGift({ giftName: 'Stiker Misteri', diamondCount: 1 }).actionId, 'bom_kudeta');
  assert.equal(classifyGift({ giftName: 'Stiker Misteri', diamondCount: 10 }).actionId, 'tameng_jetpack');
  assert.equal(classifyGift({ giftName: 'Stiker Misteri', diamondCount: 50 }).actionId, 'titan_petir');
  assert.equal(classifyGift({ giftName: 'Stiker Misteri', diamondCount: 250 }).actionId, 'meteor_sultan');
  assert.equal(classifyGift({ giftName: 'Stiker Misteri', diamondCount: 25, repeatCount: 2 }).actionId, 'titan_petir');
});

test('normalizeIncomingEvent suppresses interim TikFinity gift streaks', () => {
  const interim = normalizeIncomingEvent({
    event: 'gift',
    data: {
      uniqueId: 'rina22',
      nickname: 'Rina',
      giftName: 'Mawar',
      diamondCount: 1,
      repeatCount: 3,
      giftType: 1,
      repeatEnd: false,
    },
  });
  assert.equal(interim.isStreakInterim, true);
  assert.equal(interim.tts, null);

  const finalEvt = normalizeIncomingEvent({
    event: 'gift',
    data: {
      uniqueId: 'rina22',
      nickname: 'Rina',
      giftName: 'Mawar',
      diamondCount: 1,
      repeatCount: 5,
      giftType: 1,
      repeatEnd: true,
    },
  });
  assert.equal(finalEvt.isStreakInterim, false);
  assert.equal(finalEvt.gift.totalCoins, 5);
  assert.equal(finalEvt.gift.actionId, 'tameng_jetpack');
  assert.equal(finalEvt.tts.priority, 'high');
});

test('normalizeIncomingEvent handles tiktok-live-connector v2.6 nested payloads', () => {
  const interim = normalizeIncomingEvent({
    event: 'gift',
    data: {
      user: {
        uniqueId: 'sultan_v2',
        nickname: 'Sultan V2',
        profilePicture: { url: ['https://cdn.example/avatar.jpg'] },
      },
      giftId: 5655,
      repeatCount: 2,
      repeatEnd: 0, // protobuf numeric false
      giftDetails: {
        giftName: 'Mawar',
        diamondCount: 1,
        giftType: 1,
      },
    },
  });
  assert.equal(interim.isStreakInterim, true);
  assert.equal(interim.user.avatarUrl, 'https://cdn.example/avatar.jpg');
  assert.equal(interim.tts, null);

  const finalEvt = normalizeIncomingEvent({
    event: 'gift',
    data: {
      user: { uniqueId: 'sultan_v2', nickname: 'Sultan V2' },
      giftId: 5655,
      repeatCount: 1,
      repeatEnd: 1,
      giftDetails: {
        giftName: 'Donat',
        diamondCount: 30,
        giftType: 1,
      },
    },
  });
  assert.equal(finalEvt.isStreakInterim, false);
  assert.equal(finalEvt.gift.giftName, 'Donat');
  assert.equal(finalEvt.gift.diamondCount, 30);
  assert.equal(finalEvt.gift.actionId, 'titan_petir');
  assert.equal(finalEvt.tts.priority, 'high');
});

test('normalizeTikTokUsername strips @ prefix and full TikTok LIVE URLs', () => {
  assert.equal(normalizeTikTokUsername('@warungbakso.live'), 'warungbakso.live');
  assert.equal(normalizeTikTokUsername('https://www.tiktok.com/@warungbakso.live/live?ref=1'), 'warungbakso.live');
  assert.equal(normalizeTikTokUsername('  budi_77  '), 'budi_77');
  assert.equal(normalizeTikTokUsername(''), '');
});

test('maskApiKey never exposes raw secret key', () => {
  const fakeKey = 'sk_test_998877665544332211abcd';
  const masked = maskApiKey(fakeKey);
  assert.equal(masked, 'sk_...abcd');
  assert.equal(masked.includes('998877665544'), false);
  assert.equal(maskApiKey(''), '');
});

test('HTTP server serves pages, connects direct TikTok LIVE client, masks keys, and handles offline standby', async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'tahta-test-'));
  const tmpConfig = path.join(tmpDir, 'tts-config.json');
  const tmpTikTokConfig = path.join(tmpDir, 'tiktok-config.json');
  const fakeAudioBytes = Buffer.from([0x49, 0x44, 0x33, 0x03, 0x00, 0x00, 0x00, 0x00]);
  const mockFetch = async () => ({
    ok: true,
    status: 200,
    arrayBuffer: async () => fakeAudioBytes,
    json: async () => ({ voices: [] }),
  });

  let mockOfflineMode = false;
  let lastMockInstance = null;
  class MockTikTokConnection extends EventEmitter {
    constructor(uniqueId, options) {
      super();
      this.uniqueId = uniqueId;
      this.options = options;
      this.roomId = '777888999';
      lastMockInstance = this;
    }
    async connect() {
      if (mockOfflineMode) {
        throw new UserOfflineError('User is offline');
      }
      this.emit('connected', { roomId: this.roomId });
      return { roomId: this.roomId };
    }
    async disconnect() {
      this.emit('disconnected');
    }
  }

  const app = createAppServer({
    port: 0,
    autoConnectTikTok: false,
    configPath: tmpConfig,
    tiktokConfigPath: tmpTikTokConfig,
    TikTokConnectionClass: MockTikTokConnection,
    fetchImpl: mockFetch,
  });

  try {
    const status = await app.start();
    const base = `http://127.0.0.1:${status.port}`;

    const gameRes = await fetch(`${base}/game.html`);
    assert.equal(gameRes.status, 200);
    const panelRes = await fetch(`${base}/panel.html`);
    assert.equal(panelRes.status, 200);

    // Verify Blender GLB assets and Nano Banana texture are served with proper MIME types
    for (const model of ['royal_arena.glb', 'royal_character.glb', 'gift_props.glb']) {
      const mRes = await fetch(`${base}/assets/models/${model}`);
      assert.equal(mRes.status, 200);
      assert.equal(mRes.headers.get('content-type'), 'model/gltf-binary');
      const buf = Buffer.from(await mRes.arrayBuffer());
      assert.ok(buf.length > 1024, `${model} must be non-empty`);
    }
    const emblemRes = await fetch(`${base}/assets/textures/garuda_surya_crest.png`);
    assert.equal(emblemRes.status, 200);
    assert.ok((await emblemRes.arrayBuffer()).byteLength > 1024);

    // Connect direct TikTok LIVE via URL + optional Euler key (must stay masked)
    const fakeEuler = 'euler_secret_key_sample_ab12';
    const connRes = await fetch(`${base}/api/tiktok/connect`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        uniqueId: 'https://www.tiktok.com/@warungbakso.live/live',
        autoReconnect: true,
        eulerApiKey: fakeEuler,
      }),
    });
    assert.equal(connRes.status, 200);
    const connText = await connRes.text();
    assert.equal(connText.includes(fakeEuler), false);
    const connBody = JSON.parse(connText);
    assert.equal(connBody.tiktok.connected, true);
    assert.equal(connBody.tiktok.uniqueId, 'warungbakso.live');
    assert.equal(connBody.tiktok.roomId, '777888999');
    assert.equal(connBody.tiktok.hasEulerApiKey, true);
    assert.equal(connBody.tiktok.maskedEulerApiKey, 'sk_...ab12');
    assert.equal(lastMockInstance.options.processInitialData, false);
    assert.equal(lastMockInstance.options.apiKey, fakeEuler);

    // Emit roomUser + chat + gift events from mock connector
    lastMockInstance.emit('roomUser', { viewerCount: 142 });
    lastMockInstance.emit('chat', { user: { uniqueId: 'dewi' }, comment: 'halo live' });
    lastMockInstance.emit('gift', {
      user: { uniqueId: 'budi' },
      repeatEnd: 1,
      repeatCount: 1,
      giftDetails: { giftName: 'Mawar', diamondCount: 1, giftType: 1 },
    });

    const tkStatus = await (await fetch(`${base}/api/tiktok/status`)).json();
    assert.equal(tkStatus.tiktok.viewerCount, 142);

    const stAfterEvents = await (await fetch(`${base}/api/status`)).json();
    assert.equal(stAfterEvents.stats.chats, 1);
    assert.equal(stAfterEvents.stats.gifts, 1);

    // Test UserOfflineError switches cleanly into standby mode (HTTP 200, waitingForLive: true)
    mockOfflineMode = true;
    const offRes = await fetch(`${base}/api/tiktok/connect`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ uniqueId: '@akun_offline', autoReconnect: true }),
    });
    assert.equal(offRes.status, 200);
    const offBody = await offRes.json();
    assert.equal(offBody.tiktok.connected, false);
    assert.equal(offBody.tiktok.waitingForLive, true);
    assert.equal(offBody.tiktok.lastError, null);

    // Disconnect cleanly
    const discRes = await fetch(`${base}/api/tiktok/disconnect`, { method: 'POST' });
    assert.equal(discRes.status, 200);
    const discBody = await discRes.json();
    assert.equal(discBody.tiktok.connected, false);
    assert.equal(discBody.tiktok.waitingForLive, false);

    // Verify ElevenLabs API key masking still intact
    const fakeKey = 'sk_unit_test_secret_value_z9x8';
    const saveRes = await fetch(`${base}/api/tts/config`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ mode: 'smart', elevenLabsApiKey: fakeKey }),
    });
    assert.equal(saveRes.status, 200);
    const saveBody = await saveRes.json();
    assert.equal(JSON.stringify(saveBody).includes(fakeKey), false);
    assert.equal(saveBody.config.maskedApiKey, 'sk_...z9x8');

    const getCfgRes = await fetch(`${base}/api/tts/config`);
    const getCfgText = await getCfgRes.text();
    assert.equal(getCfgText.includes(fakeKey), false);

    const statusRes = await fetch(`${base}/api/status`);
    const statusText = await statusRes.text();
    assert.equal(statusRes.status, 200);
    assert.equal(statusText.includes(fakeKey), false);
    assert.equal(statusText.includes(fakeEuler), false);

    // Verify TTS test endpoint returns real clip served via /api/tts/clip/:id
    const ttsTestRes = await fetch(`${base}/api/tts/test`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text: 'Tes suara unit test', priority: 'high', broadcast: false }),
    });
    assert.equal(ttsTestRes.status, 200);
    const ttsTestJson = await ttsTestRes.json();
    assert.equal(ttsTestJson.provider, 'elevenlabs');
    const clipRes = await fetch(`${base}${ttsTestJson.clipUrl}`);
    assert.equal(clipRes.status, 200);
    const clipBuf = Buffer.from(await clipRes.arrayBuffer());
    assert.equal(clipBuf.length, fakeAudioBytes.length);
  } finally {
    await app.stop();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});
