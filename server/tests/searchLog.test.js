// Phase 0: anonymous search log and cafe cards.
import './setup.js';
import test, { before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';

const { default: app } = await import('../src/index.js');
const store = await import('../src/store.js');
const { testHooks, isOpen } = await import('../src/studentApi.js');

let server, base, token;
before(async () => {
  server = app.listen(0); await new Promise((r) => server.once('listening', r));
  base = `http://127.0.0.1:${server.address().port}`;
  token = (await call('POST', '/api/auth/student', { regNo: '24BAI10017', otp: process.env.DEMO_OTP }, null)).body.token;
});
after(() => { server.closeAllConnections?.(); server.close(); });
beforeEach(() => { store.getState().searches.length = 0; testHooks.reset(); });

async function call(method, url, body, t = token) {
  const r = await fetch(base + url, { method, headers: { 'Content-Type': 'application/json', ...(t ? { Authorization: `Bearer ${t}` } : {}) }, body: body ? JSON.stringify(body) : undefined });
  return { status: r.status, body: await r.json() };
}
const log = (text) => call('POST', '/api/student/search-log', { text });

test('search log needs a signed-in student', async () => {
  assert.equal((await call('POST', '/api/student/search-log', { text: 'chai' }, null)).status, 401);
});

test('search log stores only text and time', async () => {
  assert.equal((await log('  2 samosa   aur ek chai ')).status, 201);
  const [row] = store.getState().searches;
  assert.deepEqual(Object.keys(row).sort(), ['id', 'text', 'ts']);
  assert.equal(row.text, '2 samosa aur ek chai');
});

test('search log refuses empty or long text and skips identifying text', async () => {
  assert.equal((await log('')).status, 400);
  assert.equal((await log('a'.repeat(201))).status, 400);
  for (const t of ['24BAI10017 chai', 'me@x.com', 'call 9876543210']) assert.equal((await log(t)).body.saved, false);
  assert.equal(store.getState().searches.length, 0);
});

test('search log is rate limited and survives reset', async () => {
  for (let i = 0; i < 20; i++) assert.equal((await log(`chai ${i}`)).status, 201);
  assert.equal((await log('chai')).status, 429);
  store.reset();
  assert.equal(store.getState().searches.length, 20);
});

test('opening state is IST and handles closing at midnight', () => {
  const at = (hhmm) => new Date(`2026-12-30T${hhmm}:00+05:30`);
  assert.equal(isOpen({ open: '11:00', close: '00:00' }, at('23:30')), true);
  assert.equal(isOpen({ open: '11:00', close: '00:00' }, at('09:00')), false);
  assert.equal(isOpen({ open: '08:00', close: '21:00' }, at('21:00')), false);
});
