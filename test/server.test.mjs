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
import {
  computeBountyPoints,
  createEgoEngine,
  resolvePrestigeTier,
} from '../lib/ego-engine.mjs';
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

test('classifyGift matches specific named gifts, coin fallbacks, and Mythic Tier 5', () => {
  assert.equal(classifyGift({ giftName: 'Mawar', diamondCount: 1 }).actionId, 'bom_kudeta');
  assert.equal(classifyGift({ giftName: 'Rose', diamondCount: 1 }).actionId, 'bom_kudeta');
  assert.equal(classifyGift({ giftName: 'Jari Hati', diamondCount: 5 }).actionId, 'tameng_jetpack');
  assert.equal(classifyGift({ giftName: 'Kopi', diamondCount: 1 }).actionId, 'tameng_jetpack');
  assert.equal(classifyGift({ giftName: 'Donat', diamondCount: 30 }).actionId, 'titan_petir');

  const singa = classifyGift({ giftName: 'Singa', diamondCount: 29999 });
  assert.equal(singa.actionId, 'meteor_sultan');
  assert.equal(singa.egoTier, 5);
  assert.equal(singa.isMythicSultan, true);
  assert.equal(singa.spectacleId, 'cakrawartin_eclipse');

  const mahkota = classifyGift({ giftName: 'Mahkota', diamondCount: 150 });
  assert.equal(mahkota.actionId, 'meteor_sultan');
  assert.equal(mahkota.egoTier, 4);
  assert.equal(mahkota.isMythicSultan, false);

  // Fallbacks by coin total when gift name is unknown
  assert.equal(classifyGift({ giftName: 'Stiker Misteri', diamondCount: 1 }).actionId, 'bom_kudeta');
  assert.equal(classifyGift({ giftName: 'Stiker Misteri', diamondCount: 10 }).actionId, 'tameng_jetpack');
  assert.equal(classifyGift({ giftName: 'Stiker Misteri', diamondCount: 50 }).actionId, 'titan_petir');
  assert.equal(classifyGift({ giftName: 'Stiker Misteri', diamondCount: 250 }).actionId, 'meteor_sultan');
  assert.equal(classifyGift({ giftName: 'Stiker Misteri', diamondCount: 25, repeatCount: 2 }).actionId, 'titan_petir');
  assert.equal(classifyGift({ giftName: 'Stiker Misteri', diamondCount: 600 }).isMythicSultan, true);
});

test('ego-engine resolves 7 prestige tiers, calculates bounty, and persists Hall of Fame', () => {
  assert.equal(resolvePrestigeTier(0, 0).id, 'senopati');
  assert.equal(resolvePrestigeTier(50, 0).id, 'adipati');
  assert.equal(resolvePrestigeTier(0, 500).id, 'cakrawartin');
  assert.equal(resolvePrestigeTier(250, 0).id, 'dewa_abadi');

  const normalBounty = computeBountyPoints({ reignSeconds: 60, kingShields: 2, coupStreak: 1, bountyRush: false });
  const rushBounty = computeBountyPoints({ reignSeconds: 60, kingShields: 2, coupStreak: 1, bountyRush: true });
  assert.equal(rushBounty, normalBounty * 2);

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ego-test-'));
  const hofFile = path.join(tmpDir, 'hof.json');
  try {
    const engine = createEgoEngine({ storagePath: hofFile });
    engine.recordGift({ uniqueId: 'sultan_a', nickname: 'Sultan A' }, 120);
    engine.recordCoup({ uniqueId: 'algojo_b', nickname: 'Algojo B' });
    engine.recordCoup({ uniqueId: 'algojo_b', nickname: 'Algojo B' });
    engine.recordReign({ uniqueId: 'raja_c', nickname: 'Raja C' }, 95);

    const st = engine.getPublicState();
    assert.equal(st.topSpender.uniqueId, 'sultan_a');
    assert.equal(st.topSpender.totalCoins, 120);
    assert.equal(st.topSlayer.uniqueId, 'algojo_b');
    assert.equal(st.topSlayer.coups, 2);
    assert.equal(st.longestReign.uniqueId, 'raja_c');
    assert.equal(st.longestReign.bestReign, 95);

    // Reload from disk to confirm persistence
    const reloaded = createEgoEngine({ storagePath: hofFile }).getPublicState();
    assert.equal(reloaded.topSpender.uniqueId, 'sultan_a');
    assert.equal(reloaded.longestReign.bestReign, 95);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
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
      repeatEnd: 0,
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

test('HTTP server serves pages, new UI/VFX assets, ego controls, direct TikTok LIVE client, and masks keys', async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'tahta-test-'));
  const tmpConfig = path.join(tmpDir, 'tts-config.json');
  const tmpTikTokConfig = path.join(tmpDir, 'tiktok-config.json');
  const tmpHof = path.join(tmpDir, 'hall-of-fame.json');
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
    hallOfFamePath: tmpHof,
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

    // Verify Blender GLB assets + Nano Banana + New v2 Ego UI & VFX assets
    for (const model of ['royal_arena.glb', 'royal_character.glb', 'gift_props.glb']) {
      const mRes = await fetch(`${base}/assets/models/${model}`);
      assert.equal(mRes.status, 200);
      assert.equal(mRes.headers.get('content-type'), 'model/gltf-binary');
      const buf = Buffer.from(await mRes.arrayBuffer());
      assert.ok(buf.length > 1024, `${model} must be non-empty`);
    }
    for (const assetPath of [
      '/assets/textures/garuda_surya_crest.png',
      '/assets/textures/aura_mandala_surya.png',
      '/assets/textures/wahyu_flare_vfx.png',
      '/assets/ui/frame_maharaja_gold.png',
      '/assets/ui/frame_mythic_cakrawartin.png',
      '/assets/ui/badge_bounty_keris.png',
      '/assets/ui/icon_pusaka_petir.png',
      '/assets/ui/icon_pusaka_meteor.png',
      '/assets/ui/banner_coronation_scroll.png',
    ]) {
      const aRes = await fetch(`${base}${assetPath}`);
      assert.equal(aRes.status, 200, `${assetPath} must return 200`);
      assert.equal(aRes.headers.get('content-type'), 'image/png');
      assert.ok((await aRes.arrayBuffer()).byteLength > 1024, `${assetPath} must be non-empty`);
    }

    // Verify Ego Control API (Sudden Death, Bounty Rush, Hall of Fame)
    const sdRes = await fetch(`${base}/api/ego/control`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'sudden_death', enabled: true }),
    });
    assert.equal(sdRes.status, 200);
    assert.equal((await sdRes.json()).ego.suddenDeath, true);

    const brRes = await fetch(`${base}/api/ego/control`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'bounty_rush', durationSec: 25 }),
    });
    assert.equal(brRes.status, 200);
    assert.equal((await brRes.json()).ego.bountyRushActive, true);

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
    assert.equal(stAfterEvents.ego.topSpender.uniqueId, 'budi');

    // Test UserOfflineError switches cleanly into standby mode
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

    // Verify ElevenLabs audio manifest and soundboard trigger endpoints
    const manifestRes = await fetch(`${base}/api/audio/manifest`);
    assert.equal(manifestRes.status, 200);
    const manifestJson = await manifestRes.json();
    assert.equal(manifestJson.ok, true);
    assert.ok(manifestJson.manifest && Array.isArray(manifestJson.manifest.bgm));
    assert.ok(Array.isArray(manifestJson.manifest.sfx));
    assert.ok(Array.isArray(manifestJson.manifest.voice));

    const playRes = await fetch(`${base}/api/audio/play`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ type: 'bgm', mode: 'war', volume: 0.35 }),
    });
    assert.equal(playRes.status, 200);
    const playJson = await playRes.json();
    assert.equal(playJson.ok, true);
    assert.equal(playJson.trigger.mode, 'war');
  } finally {
    await app.stop();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('Pre-LIVE continuous room simulator starts and stops cleanly', async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'tahta-sim-'));
  const app = createAppServer({
    port: 0,
    autoConnectTikTok: false,
    configPath: path.join(tmpDir, 'tts.json'),
    tiktokConfigPath: path.join(tmpDir, 'tiktok.json'),
    hallOfFamePath: path.join(tmpDir, 'hof.json'),
  });

  try {
    const { port } = await app.start();
    const base = `http://127.0.0.1:${port}`;

    const startRes = await fetch(`${base}/api/ego/control`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'live_sim_start' }),
    });
    assert.equal(startRes.status, 200);
    const startJson = await startRes.json();
    assert.equal(startJson.ok, true);
    assert.equal(startJson.liveSimRunning, true);

    const statusRes = await fetch(`${base}/api/status`);
    const statusJson = await statusRes.json();
    assert.equal(statusJson.liveSimRunning, true);

    const stopRes = await fetch(`${base}/api/ego/control`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'live_sim_stop' }),
    });
    assert.equal(stopRes.status, 200);
    const stopJson = await stopRes.json();
    assert.equal(stopJson.liveSimRunning, false);
  } finally {
    await app.stop();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});
