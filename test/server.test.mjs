import test from 'node:test';
import assert from 'node:assert/strict';
import os from 'node:os';
import path from 'node:path';
import fs from 'node:fs';
import { parseCommentCommand, classifyGift, sanitizeSpeechText, resetGiftRotation } from '../lib/warkop-rules.mjs';
import { createWarkopEngine } from '../lib/warkop-engine.mjs';
import { createAppServer } from '../server.mjs';

function tempRecordsPath(name) {
  return path.join(os.tmpdir(), `warkop-test-${name}-${Date.now()}.json`);
}

test('parseCommentCommand detects menu, comedy, and counter commands accurately', () => {
  assert.equal(parseCommentCommand('bang kopi hitam satu').command, 'kopi');
  assert.equal(parseCommentCommand('indomie telor pedas').command, 'indomie');
  assert.equal(parseCommentCommand('es teh manis').command, 'esteh');
  assert.equal(parseCommentCommand('gorengan bakwan').command, 'gorengan');
  assert.equal(parseCommentCommand('utang dulu bang').command, 'utang');
  assert.equal(parseCommentCommand('ngaku makan 1').command, 'ngaku');
  assert.equal(parseCommentCommand('wifi lemot banget').command, 'wifi');
  assert.equal(parseCommentCommand('mabar lag woy').command, 'mabar');
  assert.equal(parseCommentCommand('ayo catur skak').command, 'catur');
  assert.equal(parseCommentCommand('pus sini gemoy').command, 'pus');
  assert.equal(parseCommentCommand('hus sana kucing').command, 'hus');
  assert.equal(parseCommentCommand('curhat aku galau').command, 'curhat');
  assert.equal(parseCommentCommand('bayar parkir').command, 'bayar');
  assert.equal(parseCommentCommand('maaf mas belum ada').command, 'maaf');
  assert.equal(parseCommentCommand('halo semuanya salam kenal').command, 'chat');
});

test('sanitizeSpeechText strips URLs and control chars', () => {
  const out = sanitizeSpeechText('Halo https://spam.example.com bosku \u0007 mantap');
  assert.equal(out.includes('https://'), false);
  assert.ok(out.includes('Halo'));
  assert.ok(out.includes('bosku'));
});

test('classifyGift routes interactive dishwasher, mischievous, and sultan tiers', () => {
  resetGiftRotation();
  assert.equal(classifyGift('Rose', 1, 1, { hasDishwasher: false }).action, 'vip_order');
  assert.equal(classifyGift('Rose', 1, 1, { hasDishwasher: true }).action, 'tambah_piring');
  assert.equal(classifyGift('Finger Heart', 5, 1, { hasDishwasher: true }).action, 'tebus_cuci_piring');
  assert.equal(classifyGift('Donat', 30, 1).action, 'cabai_rawit');
  assert.equal(classifyGift('Corgi', 60, 1).action, 'kucing_oren_attack');
  assert.equal(classifyGift('Sandal', 150, 1).action, 'emak_razia');
  assert.equal(classifyGift('Tahu Bulat', 299, 1).action, 'sound_horeg');
  assert.equal(classifyGift('Singa', 1500, 1).action, 'borong_sultan');
});

test('engine handles utang chase -> Kucing Oren cashier -> dishwasher -> tambah/tebus piring', () => {
  const recPath = tempRecordsPath('utang');
  const engine = createWarkopEngine({ recordsPath: recPath, timersEnabled: false });

  const res = engine.handleComment({ userId: 'budi', nickname: 'Budi', comment: 'utang bang!' });
  assert.equal(res.command, 'utang');

  let snap = engine.getSnapshot();
  assert.equal(snap.kucingOren.mode, 'cashier');
  assert.equal(snap.masWarkop.mode, 'chase');
  assert.equal(snap.records.topBuronan.userId, 'budi');
  assert.equal(snap.records.topBuronan.kasbonCount, 1);

  // Capture Budi and send to dishwasher
  res._chaseHandle.finalizeCapture();
  snap = engine.getSnapshot();
  const budi = snap.customers.find((c) => c.userId === 'budi');
  assert.equal(budi.state, 'dishwasher');
  assert.equal(budi.dishesCount, 5);
  assert.equal(snap.kucingOren.mode, 'roam');

  // Another viewer sends 1-coin Rose -> adds +3 dirty plates!
  engine.handleGift({ userId: 'siti', nickname: 'Siti', giftName: 'Rose', diamondCount: 1 });
  snap = engine.getSnapshot();
  assert.equal(snap.customers.find((c) => c.userId === 'budi').dishesCount, 8);

  // Rescue gift frees Budi
  engine.handleGift({ userId: 'joko', nickname: 'Joko', giftName: 'Finger Heart', diamondCount: 5 });
  snap = engine.getSnapshot();
  assert.equal(snap.customers.find((c) => c.userId === 'budi').state, 'seated');
  assert.equal(snap.records.topSultan.userId, 'joko');

  fs.rmSync(recPath, { force: true });
});

test('engine handles ngaku 50/50 deterministically', () => {
  const recA = tempRecordsPath('ngaku-a');
  const eCaught = createWarkopEngine({ recordsPath: recA, timersEnabled: false, rng: () => 0.1 });
  const r1 = eCaught.handleComment({ userId: 'a', nickname: 'A', comment: 'ngaku' });
  assert.equal(r1.caught, true);

  const recB = tempRecordsPath('ngaku-b');
  const eEscaped = createWarkopEngine({ recordsPath: recB, timersEnabled: false, rng: () => 0.9 });
  const r2 = eEscaped.handleComment({ userId: 'b', nickname: 'B', comment: 'ngaku' });
  assert.equal(r2.caught, false);

  fs.rmSync(recA, { force: true });
  fs.rmSync(recB, { force: true });
});

test('engine counters tukang_parkir and pengamen via comments', () => {
  const recPath = tempRecordsPath('events');
  const engine = createWarkopEngine({ recordsPath: recPath, timersEnabled: false });

  engine.triggerRandomEvent('tukang_parkir');
  assert.equal(engine.getSnapshot().activeRandomEvent.type, 'tukang_parkir');
  engine.handleComment({ userId: 'agus', nickname: 'Agus', comment: 'bayar' });
  assert.equal(engine.getSnapshot().activeRandomEvent, null);

  engine.triggerRandomEvent('pengamen');
  assert.equal(engine.getSnapshot().activeRandomEvent.type, 'pengamen');
  engine.handleComment({ userId: 'u1', nickname: 'U1', comment: 'maaf' });
  assert.equal(engine.getSnapshot().activeRandomEvent.maafCount, 1);
  engine.handleComment({ userId: 'u2', nickname: 'U2', comment: 'maaf mas' });
  assert.equal(engine.getSnapshot().activeRandomEvent, null);

  fs.rmSync(recPath, { force: true });
});

test('HTTP server serves state, static HTML, and simulation endpoints', async () => {
  const recPath = tempRecordsPath('http');
  const app = createAppServer({
    recordsPath: recPath,
    autoStartTikTok: false,
    timersEnabled: false,
  });

  await new Promise((resolve) => app.server.listen(0, resolve));
  const { port } = app.server.address();
  const base = `http://127.0.0.1:${port}`;

  try {
    const htmlRes = await fetch(`${base}/game.html`);
    assert.equal(htmlRes.status, 200);
    const html = await htmlRes.text();
    assert.ok(html.includes('Warkop Chaos 3D'));

    const commentRes = await fetch(`${base}/api/sim/comment`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ userId: 'dina', nickname: 'Dina', comment: 'indomie telor' }),
    });
    assert.equal(commentRes.status, 200);
    const commentData = await commentRes.json();
    assert.equal(commentData.command, 'indomie');

    const stateRes = await fetch(`${base}/api/state`);
    const state = await stateRes.json();
    assert.ok(state.stats.omzet >= 12000);
    assert.equal(state.customers.length, 1);
  } finally {
    await app.close();
    fs.rmSync(recPath, { force: true });
  }
});
