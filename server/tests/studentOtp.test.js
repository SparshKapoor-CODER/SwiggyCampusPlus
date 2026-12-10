import { test, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import app from '../src/index.js';
import * as store from '../src/store.js';
import { testHooks } from '../src/emailOtp.js';

const EMAIL = 'owner@example.test'; // OWNER_EMAIL is set in tests/setup.js
let server, base, sent;

before(() => new Promise((resolve) => {
  server = app.listen(0, '127.0.0.1', () => { base = `http://127.0.0.1:${server.address().port}`; resolve(); });
}));
after(() => { server.closeAllConnections?.(); server.close(); });
beforeEach(() => {
  testHooks.reset();
  sent = [];
  testHooks.setMailer(async (m) => { sent.push(m); });
});

const tick = () => new Promise((r) => setImmediate(r));
const call = async (method, path, body, token) => {
  const r = await fetch(base + path, { method, headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) }, body: body ? JSON.stringify(body) : undefined });
  return { status: r.status, body: await r.json().catch(() => ({})) };
};
const post = (p, b, t) => call('POST', p, b, t);
const requestCode = async (email = EMAIL) => { const r = await post('/api/auth/student/request-code', { email }); await tick(); return r; };
const login = async () => {
  await requestCode();
  const code = sent.at(-1).code;
  return post('/api/auth/student/verify-code', { email: EMAIL, code });
};

test('unknown and known emails get the same reply; only the known one gets mail', async () => {
  const a = await requestCode('nobody@example.test');
  const sentToUnknown = sent.length;
  const b = await requestCode(EMAIL);
  assert.equal(a.status, 200);
  assert.deepEqual(a.body, b.body);
  assert.equal(sentToUnknown, 0);
  assert.equal(sent.length, 1);
  assert.match(sent[0].code, /^\d{6}$/);
});

test('correct code signs in, token works, code is single use', async () => {
  await requestCode();
  const code = sent[0].code;
  const ok = await post('/api/auth/student/verify-code', { email: EMAIL, code });
  assert.equal(ok.status, 200);
  assert.equal(ok.body.role, 'student');
  const me = await call('GET', '/api/student/me', null, ok.body.token);
  assert.equal(me.status, 200);
  assert.equal(me.body.name, 'Sparsh');
  const again = await post('/api/auth/student/verify-code', { email: EMAIL, code });
  assert.equal(again.status, 401);
  assert.equal(store.getState().devices.length >= 1, true);
});

test('five wrong codes kill the code, even the right one afterwards', async () => {
  await requestCode();
  const real = sent[0].code;
  const wrong = real === '000000' ? '111111' : '000000';
  for (let i = 0; i < 5; i++) assert.equal((await post('/api/auth/student/verify-code', { email: EMAIL, code: wrong })).status, 401);
  assert.equal(testHooks.peek(EMAIL), undefined);
  const late = await post('/api/auth/student/verify-code', { email: EMAIL, code: real });
  assert.notEqual(late.status, 200);
});

test('expired code is rejected', async () => {
  await requestCode();
  testHooks.expire(EMAIL);
  const r = await post('/api/auth/student/verify-code', { email: EMAIL, code: sent[0].code });
  assert.equal(r.status, 401);
});

test('logout ends the device session at once', async () => {
  const l = await login();
  assert.equal(l.status, 200);
  assert.equal((await call('GET', '/api/student/me', null, l.body.token)).status, 200);
  assert.equal((await post('/api/auth/logout', null, l.body.token)).status, 200);
  assert.equal((await call('GET', '/api/student/me', null, l.body.token)).status, 401);
});

test('asking for a second code within a minute is limited', async () => {
  assert.equal((await requestCode()).status, 200);
  assert.equal((await requestCode()).status, 429);
});

test('the code is stored hashed, not in clear', async () => {
  await requestCode();
  assert.equal(JSON.stringify(testHooks.peek(EMAIL)).includes(sent[0].code), false);
});

test('email is trimmed and case-insensitive; bad format is rejected', async () => {
  const r = await post('/api/auth/student/request-code', { email: '  OWNER@Example.Test ' });
  await tick();
  assert.equal(r.status, 200);
  assert.equal(sent.length, 1);
  assert.equal((await post('/api/auth/student/request-code', { email: 'not-an-email' })).status, 400);
});

test('old demo login still works until it is removed', async () => {
  const r = await post('/api/auth/student', { regNo: '24BAI10017', otp: '123456' });
  assert.equal(r.status, 200);
  assert.equal((await call('GET', '/api/student/me', null, r.body.token)).status, 200);
});
