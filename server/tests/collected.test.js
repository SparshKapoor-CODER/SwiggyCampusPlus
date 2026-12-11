// The "collected" step: the student confirms they have the food, the merchant sees it. Run with the other tests: npm test
import test, { before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import * as store from '../src/store.js';
import { testHooks } from '../src/tickets.js';

process.env.USE_LIMIT = '100000';
const { default: app } = await import('../src/index.js');

const OWNER = '24BAI10017';
const VEG = '24BCE10101';
let server, base, OUTLET;
before(async () => {
  server = app.listen(0); await once(server, 'listening'); base = `http://127.0.0.1:${server.address().port}`;
  OUTLET = (await login('cashier-bistro', '2468')).outletId;
});
after(() => server.close());
beforeEach(() => { store.reset(); testHooks.reset(); });

const call = async (method, p, { token, body } = {}) => {
  const r = await fetch(base + p, { method, headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) }, body: body ? JSON.stringify(body) : undefined });
  return { status: r.status, json: await r.json().catch(() => null) };
};
const login = async (id, pin) => (await call('POST', '/api/auth/staff', { body: { staffId: id, pin } })).json;
const student = async (regNo) => (await call('POST', '/api/auth/student', { body: { regNo, otp: '123456' } })).json.token;
const shareCode = async (st) => (await call('POST', '/api/student/share-code', { token: st })).json.code;
const pos = (cashier, action, sessionId, body = {}) => call('POST', `/api/pos/ticket/${action}`, { token: cashier, body: { sessionId, ...body } });
const stPost = (st, id, action) => call('POST', `/api/student/tickets/${id}/${action}`, { token: st });
const view = (st, id) => call('GET', `/api/student/tickets/${id}`, { token: st });
const SAMOSA = { itemId: 'bistro-samosa', qty: 1 };

// A paid ticket (cash). Returns what the tests need.
async function paidTicket(regNo = OWNER) {
  const cashier = (await login('cashier-bistro', '2468')).token; const st = await student(regNo);
  const t = (await call('POST', '/api/student/tickets', { token: st, body: { outletId: OUTLET, items: [SAMOSA] } })).json.ticket;
  const code = await shareCode(st);
  const l = await call('POST', '/api/pos/lookup', { token: cashier, body: { regNo, code } });
  const c = await pos(cashier, 'confirm', l.json.sessionId, { revision: t.revision });
  const p = await pos(cashier, 'payment', l.json.sessionId, { method: 'cash', revision: c.json.ticket.revision });
  assert.equal(p.json.ticket.status, 'paid');
  const orderId = store.getState().tickets.find((x) => x.id === t.id).orderId;
  return { st, id: t.id, orderId };
}
const setStatus = (merchant, orderId, status) => call('POST', `/api/merchant/orders/${orderId}/status`, { token: merchant.token, body: { status } });

test('collected needs a login, a paid ticket and a ready order', async () => {
  const { st, id } = await paidTicket();
  assert.equal((await call('POST', `/api/student/tickets/${id}/collected`)).status, 401);
  const early = await stPost(st, id, 'collected'); // kitchen has not marked it ready
  assert.equal(early.status, 409);
  assert.equal(early.json.error, 'not-ready');
  assert.equal((await view(st, id)).json.ticket.orderStatus, 'new');

  const open = (await call('POST', '/api/student/tickets', { token: await student(VEG), body: { outletId: OUTLET, items: [SAMOSA] } })).json.ticket;
  assert.equal((await stPost(await student(VEG), open.id, 'collected')).status, 409); // not paid
});

test('after the kitchen marks it ready, the student can collect; twice is harmless', async () => {
  const merchant = await login('merchant-bistro', '1357');
  const { st, id, orderId } = await paidTicket();
  assert.equal((await setStatus(merchant, orderId, 'preparing')).status, 200);
  assert.equal((await stPost(st, id, 'collected')).json.error, 'not-ready'); // preparing is not ready
  assert.equal((await setStatus(merchant, orderId, 'ready')).status, 200);
  const r = await stPost(st, id, 'collected');
  assert.equal(r.status, 200);
  assert.equal(r.json.ticket.orderStatus, 'collected');
  assert.equal(store.getState().orders.find((o) => o.id === orderId).status, 'collected');
  const again = await stPost(st, id, 'collected');
  assert.equal(again.status, 200);
  assert.equal(again.json.ticket.orderStatus, 'collected');
  const sum = await call('GET', '/api/merchant/summary', { token: merchant.token });
  assert.equal(sum.json.today.collected, 1);
  assert.equal(sum.json.live.find((l) => l.orderId === orderId).status, 'collected');
});

test('a student cannot collect another student\'s order', async () => {
  const merchant = await login('merchant-bistro', '1357');
  const { id, orderId } = await paidTicket(OWNER);
  await setStatus(merchant, orderId, 'preparing'); await setStatus(merchant, orderId, 'ready');
  const other = await stPost(await student(VEG), id, 'collected');
  assert.ok([403, 404].includes(other.status));
  assert.equal(store.getState().kots.find((k) => k.orderId === orderId).status, 'ready'); // unchanged
});

test('merchant moves one step at a time, can mark collected, and cannot go back', async () => {
  const merchant = await login('merchant-bistro', '1357');
  const { st, id, orderId } = await paidTicket();
  assert.equal((await setStatus(merchant, orderId, 'ready')).status, 409);      // skipping preparing
  assert.equal((await setStatus(merchant, orderId, 'collected')).status, 409);  // skipping two steps
  await setStatus(merchant, orderId, 'preparing'); await setStatus(merchant, orderId, 'ready');
  assert.equal((await setStatus(merchant, orderId, 'collected')).status, 200);
  assert.equal((await view(st, id)).json.ticket.orderStatus, 'collected');
  assert.equal((await setStatus(merchant, orderId, 'ready')).status, 409);      // no going back
  assert.equal((await stPost(st, id, 'collected')).status, 200);                // student press after merchant is fine
});
