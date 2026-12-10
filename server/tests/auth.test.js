import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import app from '../src/index.js';

let server, base;
before(async () => { server = app.listen(0); await once(server, 'listening'); base = `http://127.0.0.1:${server.address().port}`; });
after(() => server.close());

const call = async (method, p, { token, body } = {}) => {
  const r = await fetch(base + p, { method, headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) }, body: body ? JSON.stringify(body) : undefined });
  return { status: r.status, json: await r.json().catch(() => null) };
};
const staff = async (staffId, pin) => (await call('POST', '/api/auth/staff', { body: { staffId, pin } })).json.token;
const student = async (regNo) => (await call('POST', '/api/auth/student', { body: { regNo, otp: '123456' } })).json.token;
const shareCode = async (st) => (await call('POST', '/api/student/share-code', { token: st })).json.code;
// Full path: student shows code, cashier verifies it, POS session is created.
async function lookup(cashier, regNo) {
  const code = await shareCode(await student(regNo));
  return call('POST', '/api/pos/lookup', { token: cashier, body: { regNo, code } });
}
const order = (cashier, sessionId, items, payment = 'cash') => call('POST', '/api/pos/orders', { token: cashier, body: { sessionId, items, payment } });

test('no token -> 401; wrong role -> 403', async () => {
  assert.equal((await call('GET', '/api/pos/menu')).status, 401);
  const merchant = await staff('merchant-bistro', '1357');
  assert.equal((await call('GET', '/api/pos/menu', { token: merchant })).status, 403);
  assert.equal((await call('POST', '/api/pos/lookup', { token: merchant, body: {} })).status, 403);
  const st = await student('24BAI10017');
  assert.equal((await call('POST', '/api/pos/lookup', { token: st, body: {} })).status, 403);
  assert.equal((await call('POST', '/api/merchant/reset', { token: st })).status, 403);
  assert.equal((await call('GET', '/api/pos/menu', { token: 'garbage.token' })).status, 401);
});

test('old unauthenticated student lookup route is gone', async () => {
  assert.equal((await call('GET', '/api/students/24BAI10017')).status, 404);
});

test('cashier lookup needs the student\'s one-time code (registration number alone is not enough)', async () => {
  const cashier = await staff('cashier-bistro', '2468');
  assert.equal((await call('POST', '/api/pos/lookup', { token: cashier, body: { regNo: '24BAI10017' } })).status, 403);
  assert.equal((await call('POST', '/api/pos/lookup', { token: cashier, body: { regNo: '24BAI10017', code: '000000' } })).status, 403);
  const r = await lookup(cashier, '24BAI10017');
  assert.equal(r.status, 200);
  assert.equal(r.json.student.regNo, '24BAI*****');
  assert.equal(r.json.student.diet, 'eggetarian');
  assert.equal('orders' in r.json.student || 'dontShow' in r.json.student, false); // no history, no private lists
  // codes are single-use
  const st = await student('24BAI10017');
  const code = await shareCode(st);
  assert.equal((await call('POST', '/api/pos/lookup', { token: cashier, body: { regNo: '24BAI10017', code } })).status, 200);
  assert.equal((await call('POST', '/api/pos/lookup', { token: cashier, body: { regNo: '24BAI10017', code } })).status, 403);
  // a code issued for one student cannot unlock another
  const code2 = await shareCode(await student('24BCE10101'));
  assert.equal((await call('POST', '/api/pos/lookup', { token: cashier, body: { regNo: '24BAI10017', code: code2 } })).status, 403);
});

test('student without personalisation consent: cashier gets name and masked ID only', async () => {
  const cashier = await staff('cashier-bistro', '2468');
  const r = await lookup(cashier, '24BEC10103');
  assert.equal(r.status, 200);
  assert.equal(r.json.student.plain, true);
  assert.equal(r.json.student.diet, undefined);
  assert.equal(r.json.student.favourites, undefined);
});

test('POS prices come from the server menu; client-sent prices are ignored', async () => {
  const cashier = await staff('cashier-bistro', '2468');
  const { json } = await lookup(cashier, '24BAI10017');
  const q = await call('POST', '/api/pos/quote', { token: cashier, body: { sessionId: json.sessionId, items: [{ itemId: 'bistro-samosa', qty: 1, price: 1 }] } });
  assert.equal(q.status, 200);
  assert.equal(q.json.subtotal, 15);
  assert.equal(q.json.lines[0].price, 15);
});

test('same cart costs the same for every student (Campus Fair Price Promise)', async () => {
  const cashier = await staff('cashier-bistro', '2468');
  const cart = [{ itemId: 'bistro-masala-chai', qty: 1 }, { itemId: 'bistro-samosa', qty: 2 }];
  const a = await order(cashier, (await lookup(cashier, '24BAI10017')).json.sessionId, cart);
  const b = await order(cashier, (await lookup(cashier, '24BCE10101')).json.sessionId, cart);
  const c = await order(cashier, (await lookup(cashier, '24BCS10102')).json.sessionId, cart);
  assert.equal(a.status, 201);
  assert.equal(a.json.bill.total, b.json.bill.total);
  assert.equal(a.json.bill.total, c.json.bill.total);
});

test('diet hard filter and availability are enforced by the server', async () => {
  const cashier = await staff('cashier-bistro', '2468');
  const veg = (await lookup(cashier, '24BCE10101')).json.sessionId;
  assert.equal((await order(cashier, veg, [{ itemId: 'bistro-egg-sandwich', qty: 1 }])).status, 422);
  const egg = (await lookup(cashier, '24BAI10017')).json.sessionId;
  assert.equal((await order(cashier, egg, [{ itemId: 'bistro-chicken-sandwich', qty: 1 }])).status, 422);
  const any = (await lookup(cashier, '24BAI10017')).json.sessionId;
  assert.equal((await order(cashier, any, [{ itemId: 'bistro-lemon-iced-tea', qty: 1 }])).status, 422); // unavailable
});

test('outlet scoping: a cashier can only sell their own outlet\'s menu, and cannot use another cashier\'s session', async () => {
  const underbelly = await staff('cashier-underbelly', '8642');
  const bistro = await staff('cashier-bistro', '2468');
  const s = (await lookup(underbelly, '24BAI10017')).json.sessionId;
  assert.equal((await order(underbelly, s, [{ itemId: 'bistro-samosa', qty: 1 }])).status, 422);
  assert.equal((await order(bistro, s, [{ itemId: 'underbelly-masala-chai', qty: 1 }])).status, 403);
});

test('KOT has items only and a masked ID; bill is separate; neither shows the full registration number', async () => {
  const cashier = await staff('cashier-bistro', '2468');
  const s = (await lookup(cashier, '24BAI10017')).json.sessionId;
  const r = await order(cashier, s, [{ itemId: 'bistro-veg-sandwich', qty: 1 }, { itemId: 'bistro-cold-coffee', qty: 1 }], 'upi');
  assert.equal(r.status, 201);
  const { kot, bill } = r.json;
  assert.equal(kot.student, '24BAI*****');
  assert.deepEqual(Object.keys(kot.items[0]).sort(), ['name', 'qty']);
  assert.equal('payment' in kot || 'total' in kot || 'subtotal' in kot, false);
  assert.equal(bill.student, '24BAI*****');
  assert.equal(bill.discount, 10); // outlet-defined Sandwich + Cold Coffee combo
  assert.equal(bill.payment.method, 'upi');
  assert.ok(!JSON.stringify(r.json).includes('24BAI10017'));
});

test('order shows in the student\'s own history only with history consent', async () => {
  const cashier = await staff('cashier-bistro', '2468');
  const st = await student('24BAI10017');
  const before = (await call('GET', '/api/student/orders', { token: st })).json.orders.length;
  await order(cashier, (await lookup(cashier, '24BAI10017')).json.sessionId, [{ itemId: 'bistro-samosa', qty: 1 }]);
  const after = (await call('GET', '/api/student/orders', { token: st })).json.orders.length;
  assert.equal(after, before + 1);
  // Dev has no history consent: the order is a guest order and is not linked to them
  const dev = await student('24BEC10103');
  const dBefore = (await call('GET', '/api/student/orders', { token: dev })).json.orders.length;
  await order(cashier, (await lookup(cashier, '24BEC10103')).json.sessionId, [{ itemId: 'bistro-samosa', qty: 1 }]);
  assert.equal((await call('GET', '/api/student/orders', { token: dev })).json.orders.length, dBefore);
});

test('POS combos need a verified session and stay within budget', async () => {
  const cashier = await staff('cashier-bistro', '2468');
  assert.equal((await call('POST', '/api/pos/combos', { token: cashier, body: { sessionId: 'nope', budget: 100 } })).status, 403);
  const s = (await lookup(cashier, '24BAI10017')).json.sessionId;
  const r = await call('POST', '/api/pos/combos', { token: cashier, body: { sessionId: s, budget: 100 } });
  assert.equal(r.status, 200);
  assert.ok(r.json.combos.length > 0);
  for (const c of r.json.combos) assert.ok(c.total <= 100);
});

test('login is rate-limited after repeated failures', async () => {
  let last;
  for (let i = 0; i < 6; i++) last = await call('POST', '/api/auth/staff', { body: { staffId: 'merchant-bistro', pin: '0000' } });
  assert.equal(last.status, 429);
  assert.equal((await call('POST', '/api/auth/staff', { body: { staffId: 'merchant-bistro', pin: '1357' } })).status, 429);
});
