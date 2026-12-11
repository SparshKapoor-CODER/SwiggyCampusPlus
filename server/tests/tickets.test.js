// Phase C: tickets, counter flow, payment, out-of-stock. Run with the other tests: npm test
import test, { before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import * as store from '../src/store.js';
import { sweep, testHooks } from '../src/tickets.js';

process.env.USE_LIMIT = '100000'; // these tests make many cashier calls; keep them away from the 60/min limit
const { default: app } = await import('../src/index.js');

const OWNER = '24BAI10017';   // eggetarian, history consent
const VEG = '24BCE10101';
const DEV = '24BEC10103';     // no personalisation, no history consent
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
const cashierTok = async () => (await login('cashier-bistro', '2468')).token;
const student = async (regNo) => (await call('POST', '/api/auth/student', { body: { regNo, otp: '123456' } })).json.token;
const shareCode = async (st) => (await call('POST', '/api/student/share-code', { token: st })).json.code;

const mk = (st, items, outletId = OUTLET) => call('POST', '/api/student/tickets', { token: st, body: { outletId, items } });
const view = (st, id) => call('GET', `/api/student/tickets/${id}`, { token: st });
const scan = async (cashier, st, regNo) => call('POST', '/api/pos/lookup', { token: cashier, body: { regNo, code: await shareCode(st) } });
const pos = (cashier, action, sessionId, body = {}) => call('POST', `/api/pos/ticket/${action}`, { token: cashier, body: { sessionId, ...body } });
const stPost = (st, id, action) => call('POST', `/api/student/tickets/${id}/${action}`, { token: st });
const SAMOSA = { itemId: 'bistro-samosa', qty: 1 };
const CHAI = { itemId: 'bistro-masala-chai', qty: 1 };

// student saves, cashier scans and confirms: returns everything needed for the payment step
async function toAwaitingPayment(regNo, items = [SAMOSA, CHAI]) {
  const cashier = await cashierTok(); const st = await student(regNo);
  const t = (await mk(st, items)).json.ticket;
  const l = await scan(cashier, st, regNo);
  const c = await pos(cashier, 'confirm', l.json.sessionId, { revision: t.revision });
  assert.equal(c.json.ticket.status, 'awaiting_payment');
  return { cashier, st, sid: l.json.sessionId, id: t.id, revision: c.json.ticket.revision, total: c.json.ticket.pricing.total };
}

test('student saves an order: the server prices it, nothing reaches the kitchen', async () => {
  const st = await student(OWNER);
  const kots = store.getState().kots.length, orders = store.getState().orders.length;
  const r = await mk(st, [{ itemId: 'bistro-samosa', qty: 2, price: 1 }]);
  assert.equal(r.status, 201);
  assert.equal(r.json.ticket.status, 'open');
  assert.equal(r.json.ticket.pricing.subtotal, 30); // client price ignored
  assert.equal(r.json.ticket.token, null);
  assert.equal(store.getState().kots.length, kots);
  assert.equal(store.getState().orders.length, orders);
  assert.equal((await call('POST', '/api/student/tickets', { body: { outletId: OUTLET, items: [SAMOSA] } })).status, 401);
});

test('diet filter, unavailable items and unknown outlet are refused when saving', async () => {
  const veg = await student(VEG);
  assert.equal((await mk(veg, [{ itemId: 'bistro-egg-sandwich', qty: 1 }])).status, 422);
  const owner = await student(OWNER);
  assert.equal((await mk(owner, [{ itemId: 'bistro-chicken-sandwich', qty: 1 }])).status, 422);
  assert.equal((await mk(owner, [{ itemId: 'bistro-lemon-iced-tea', qty: 1 }])).status, 422);
  assert.equal((await mk(owner, [SAMOSA], 'no-such-outlet')).status, 404);
  assert.equal((await mk(owner, [])).status, 422);
});

test('cash flow: save, scan, cashier edits, confirm, cash, then KOT, token and bill', async () => {
  const cashier = await cashierTok(); const st = await student(OWNER);
  const t = (await mk(st, [SAMOSA])).json.ticket;
  const l = await scan(cashier, st, OWNER);
  assert.equal(l.json.ticket.status, 'at_counter');
  assert.equal((await view(st, t.id)).json.ticket.status, 'at_counter');
  const e = await pos(cashier, 'items', l.json.sessionId, { items: [SAMOSA, CHAI] });
  assert.equal(e.status, 200);
  assert.equal(e.json.ticket.items.length, 2);
  assert.equal(e.json.ticket.revision, 2);
  const kots = store.getState().kots.length;
  assert.equal((await pos(cashier, 'payment', l.json.sessionId, { method: 'cash', revision: 2 })).status, 409); // not confirmed yet
  assert.equal((await pos(cashier, 'confirm', l.json.sessionId, { revision: 2 })).json.ticket.status, 'awaiting_payment');
  assert.equal(store.getState().kots.length, kots); // still no KOT
  const p = await pos(cashier, 'payment', l.json.sessionId, { method: 'cash', revision: 2 });
  assert.equal(p.status, 200);
  assert.equal(p.json.ticket.status, 'paid');
  assert.ok(p.json.ticket.token >= 1);
  assert.equal(store.getState().kots.length, kots + 1);
  assert.equal(p.json.ticket.kot.student, '24BAI*****');
  assert.equal('total' in p.json.ticket.kot || 'payment' in p.json.ticket.kot, false);
  const sv = (await view(st, t.id)).json.ticket;
  assert.equal(sv.status, 'paid');
  assert.equal(sv.token, p.json.ticket.token);
  assert.equal(sv.bill.payment.method, 'cash');
  assert.equal(sv.orderStatus, 'new');
  assert.ok(!JSON.stringify(p.json).includes(OWNER));
});

test('UPI flow: request appears in the app, student pays, then the order exists', async () => {
  const { cashier, st, sid, id, revision, total } = await toAwaitingPayment(OWNER);
  const kots = store.getState().kots.length;
  const r = await pos(cashier, 'payment', sid, { method: 'upi', revision });
  assert.equal(r.json.ticket.status, 'awaiting_payment');
  assert.equal(r.json.ticket.upi.status, 'pending');
  assert.equal(store.getState().kots.length, kots); // no KOT before payment
  const sv = (await view(st, id)).json.ticket;
  assert.deepEqual(sv.upi, { status: 'pending', amount: total });
  const paid = await stPost(st, id, 'pay');
  assert.equal(paid.status, 200);
  assert.equal(paid.json.ticket.status, 'paid');
  assert.equal(paid.json.ticket.bill.payment.method, 'upi');
  assert.equal(store.getState().kots.length, kots + 1);
  assert.equal((await call('GET', `/api/pos/ticket?sessionId=${sid}`, { token: cashier })).json.ticket.status, 'paid');
});

test('a ticket can be paid only once', async () => {
  const { cashier, st, sid, id, revision } = await toAwaitingPayment(OWNER);
  await pos(cashier, 'payment', sid, { method: 'upi', revision });
  const kots = store.getState().kots.length, orders = store.getState().orders.length;
  assert.equal((await stPost(st, id, 'pay')).status, 200);
  assert.equal((await stPost(st, id, 'pay')).json.error, 'already-paid');
  const again = await pos(cashier, 'payment', sid, { method: 'cash', revision });
  assert.equal(again.status, 409);
  assert.equal(again.json.error, 'already-paid');
  assert.equal(store.getState().kots.length, kots + 1);
  assert.equal(store.getState().orders.length, orders + 1);
  assert.equal((await stPost(st, id, 'cancel')).status, 409); // cannot cancel after paying
});

test('editing after confirm voids the UPI request and needs a new confirm', async () => {
  const { cashier, st, sid, id, revision } = await toAwaitingPayment(OWNER);
  await pos(cashier, 'payment', sid, { method: 'upi', revision });
  const kots = store.getState().kots.length;
  const e = await pos(cashier, 'items', sid, { items: [SAMOSA] });
  assert.equal(e.json.ticket.status, 'at_counter');
  assert.equal(e.json.ticket.upi, null);
  assert.equal(e.json.ticket.revision, revision + 1);
  assert.equal((await stPost(st, id, 'pay')).status, 409);
  assert.equal((await pos(cashier, 'payment', sid, { method: 'cash', revision: e.json.ticket.revision })).status, 409);
  assert.equal((await pos(cashier, 'confirm', sid, { revision })).json.error, 'revision-changed'); // stale screen
  assert.equal((await pos(cashier, 'confirm', sid, { revision: e.json.ticket.revision })).status, 200);
  assert.equal(store.getState().kots.length, kots);
});

test('student declines the UPI request, cashier takes cash instead', async () => {
  const { cashier, st, sid, id, revision } = await toAwaitingPayment(OWNER);
  await pos(cashier, 'payment', sid, { method: 'upi', revision });
  const d = await stPost(st, id, 'decline-upi');
  assert.equal(d.json.ticket.upi.status, 'declined');
  assert.equal((await stPost(st, id, 'pay')).status, 409);
  const p = await pos(cashier, 'payment', sid, { method: 'cash', revision });
  assert.equal(p.json.ticket.status, 'paid');
  assert.equal(p.json.ticket.upi, null);
});

test('a student sees only their own tickets', async () => {
  const a = await student(OWNER), b = await student(VEG);
  const t = (await mk(a, [SAMOSA])).json.ticket;
  assert.equal((await view(b, t.id)).status, 404);
  assert.equal((await call('GET', '/api/student/tickets', { token: b })).json.tickets.length, 0);
  assert.equal((await stPost(b, t.id, 'cancel')).status, 404);
  assert.equal((await stPost(b, t.id, 'pay')).status, 404);
  assert.equal((await call('GET', '/api/student/tickets', { token: a })).json.tickets.length, 1);
  assert.equal((await call('GET', `/api/student/tickets/${t.id}`)).status, 401);
});

test('unpaid tickets expire after 30 minutes', async () => {
  const { cashier, st, sid, id, revision } = await toAwaitingPayment(OWNER);
  const kots = store.getState().kots.length;
  sweep(Date.now() + 31 * 60_000);
  assert.equal((await view(st, id)).json.ticket.status, 'expired');
  assert.equal((await stPost(st, id, 'pay')).status, 409);
  assert.equal((await pos(cashier, 'payment', sid, { method: 'cash', revision })).json.error, 'ticket-closed');
  assert.equal(store.getState().kots.length, kots);
  // a new order can be saved again
  assert.equal((await mk(st, [SAMOSA])).status, 201);
});

test('student can cancel before paying; the cashier then cannot continue', async () => {
  const cashier = await cashierTok(); const st = await student(OWNER);
  const t = (await mk(st, [SAMOSA])).json.ticket;
  const l = await scan(cashier, st, OWNER);
  assert.equal((await stPost(st, t.id, 'cancel')).json.ticket.status, 'cancelled');
  assert.equal((await pos(cashier, 'items', l.json.sessionId, { items: [CHAI] })).json.error, 'ticket-closed');
  assert.equal((await pos(cashier, 'confirm', l.json.sessionId, { revision: 1 })).status, 409);
});

test('one live order at a time: an unused saved order is replaced, one at the counter is not', async () => {
  const cashier = await cashierTok(); const st = await student(OWNER);
  const a = (await mk(st, [SAMOSA])).json.ticket;
  const b = (await mk(st, [CHAI])).json.ticket;
  assert.equal((await view(st, a.id)).json.ticket.status, 'cancelled');
  assert.equal(b.status, 'open');
  await scan(cashier, st, OWNER);
  const c = await mk(st, [SAMOSA]);
  assert.equal(c.status, 409);
  assert.equal(c.json.error, 'ticket-in-progress');
});

test('out of stock: removed from the ticket, off for this outlet only, merchant can switch it back on', async () => {
  const cashier = await cashierTok(); const st = await student(OWNER);
  await mk(st, [SAMOSA, CHAI]);
  const l = await scan(cashier, st, OWNER);
  const o = await pos(cashier, 'out-of-stock', l.json.sessionId, { itemId: 'bistro-samosa' });
  assert.equal(o.status, 200);
  assert.deepEqual(o.json.ticket.items.map((i) => i.itemId), ['bistro-masala-chai']);
  assert.equal(o.json.ticket.status, 'at_counter');
  const menu = (await call('GET', `/api/menu/${OUTLET}`)).json.data;
  assert.equal(menu.items.find((i) => i.id === 'bistro-samosa').available, false);
  assert.ok(store.getState().overrides.some((x) => x.itemId === 'bistro-samosa')); // stored, so it survives a restart
  const veg = await student(VEG);
  assert.equal((await mk(veg, [SAMOSA])).status, 422);
  const other = await login('cashier-underbelly', '8642');
  const list = await call('GET', '/api/availability', { token: other.token });
  assert.ok(list.json.items.every((i) => !i.outOfStock)); // other outlet untouched
  const merchant = await login('merchant-bistro', '1357');
  const back = await call('POST', '/api/availability', { token: merchant.token, body: { itemId: 'bistro-samosa', available: true } });
  assert.equal(back.status, 200);
  assert.equal((await mk(veg, [SAMOSA])).status, 201);
  assert.equal((await call('POST', '/api/availability', { token: merchant.token, body: { itemId: 'underbelly-masala-chai', available: false } })).status, 404); // other outlet's item
  assert.equal((await call('POST', '/api/availability', { token: await student(OWNER), body: { itemId: 'bistro-samosa', available: false } })).status, 403);
});

test('removing the last item leaves an empty ticket that cannot be confirmed', async () => {
  const cashier = await cashierTok(); const st = await student(OWNER);
  await mk(st, [SAMOSA]);
  const l = await scan(cashier, st, OWNER);
  const o = await pos(cashier, 'out-of-stock', l.json.sessionId, { itemId: 'bistro-samosa' });
  assert.equal(o.json.ticket.items.length, 0);
  assert.equal((await pos(cashier, 'confirm', l.json.sessionId, { revision: o.json.ticket.revision })).json.error, 'ticket-empty');
});

test('an item marked out of stock after confirm reopens the ticket instead of being sold', async () => {
  const { cashier, sid, revision } = await toAwaitingPayment(OWNER);
  const merchant = await login('merchant-bistro', '1357');
  await call('POST', '/api/availability', { token: merchant.token, body: { itemId: 'bistro-samosa', available: false } });
  const kots = store.getState().kots.length;
  const p = await pos(cashier, 'payment', sid, { method: 'cash', revision });
  assert.equal(p.status, 409);
  assert.equal(p.json.error, 'ticket-changed');
  assert.equal(p.json.ticket.status, 'at_counter');
  assert.equal(store.getState().kots.length, kots);
});

test('a session with a ticket cannot also place a walk-in order', async () => {
  const cashier = await cashierTok(); const st = await student(OWNER);
  await mk(st, [SAMOSA]);
  const l = await scan(cashier, st, OWNER);
  const r = await call('POST', '/api/pos/orders', { token: cashier, body: { sessionId: l.json.sessionId, items: [SAMOSA], payment: 'cash' } });
  assert.equal(r.status, 409);
  // without a ticket the walk-in flow still works
  const l2 = await scan(cashier, await student(VEG), VEG);
  assert.equal(l2.json.ticket, null);
  assert.equal((await call('POST', '/api/pos/orders', { token: cashier, body: { sessionId: l2.json.sessionId, items: [SAMOSA], payment: 'cash' } })).status, 201);
});

test('outlet and session scoping for ticket routes', async () => {
  const bistro = await cashierTok(); const underbelly = (await login('cashier-underbelly', '8642')).token;
  const st = await student(OWNER);
  await mk(st, [SAMOSA]);
  const l = await scan(underbelly, st, OWNER); // ticket is for the Bistro, not Underbelly
  assert.equal(l.json.ticket, null);
  const lb = await scan(bistro, st, OWNER);
  assert.equal(lb.json.ticket.status, 'at_counter');
  assert.equal((await pos(underbelly, 'items', lb.json.sessionId, { items: [CHAI] })).status, 403); // another cashier's session
  assert.equal((await pos(underbelly, 'items', l.json.sessionId, { items: [CHAI] })).status, 404); // own session, no ticket
  assert.equal((await pos(bistro, 'items', 'nope', { items: [CHAI] })).status, 403);
  assert.equal((await call('POST', '/api/pos/ticket/items', { token: st, body: {} })).status, 403);
});

test('without history consent the ticket is unlinked from the student at the end of the day', async () => {
  const dev = await student(DEV), owner = await student(OWNER);
  const ids = {};
  for (const [name, tok, reg] of [['dev', dev, DEV], ['owner', owner, OWNER]]) {
    const cashier = await cashierTok();
    const t = (await mk(tok, [SAMOSA])).json.ticket; ids[name] = t.id;
    const l = await scan(cashier, tok, reg);
    await pos(cashier, 'confirm', l.json.sessionId, { revision: t.revision });
    assert.equal((await pos(cashier, 'payment', l.json.sessionId, { method: 'cash', revision: t.revision })).json.ticket.status, 'paid');
  }
  assert.equal(store.getState().orders.at(-1).regNo, OWNER); // owner order is in their history
  assert.equal((await view(dev, ids.dev)).json.ticket.status, 'paid'); // still visible today (token and bill)
  sweep(Date.now() + 36 * 3600_000);
  assert.equal(store.getTicket(ids.dev).regNo, null);
  assert.equal((await view(dev, ids.dev)).status, 404);
  assert.equal((await call('GET', '/api/student/tickets', { token: dev })).json.tickets.length, 0);
  assert.equal(store.getTicket(ids.owner).regNo, OWNER);
  assert.equal((await view(owner, ids.owner)).status, 200);
});

test('token numbers count per outlet and go up with each paid order', async () => {
  const a = await toAwaitingPayment(OWNER);
  const pa = await pos(a.cashier, 'payment', a.sid, { method: 'cash', revision: a.revision });
  const b = await toAwaitingPayment(VEG, [SAMOSA]);
  const pb = await pos(b.cashier, 'payment', b.sid, { method: 'cash', revision: b.revision });
  assert.equal(pb.json.ticket.token, pa.json.ticket.token + 1);
});
