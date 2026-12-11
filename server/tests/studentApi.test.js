// Phase E tests: student profile, consent, "Not for me", history delete, Data Centre, combos.
import './setup.js';
import test, { before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';

const { default: app } = await import('../src/index.js');
const store = await import('../src/store.js');
const { testHooks } = await import('../src/studentApi.js');

const OWNER = '24BAI10017', ANANYA = '24BCE10101', DEV = '24BEC10103'; // Dev has no personalisation consent
let server, base;
before(async () => { server = app.listen(0); await new Promise((r) => server.once('listening', r)); base = `http://127.0.0.1:${server.address().port}`; });
after(() => { server.closeAllConnections?.(); server.close(); });
beforeEach(() => { store.reset(); testHooks.reset(); });

const call = async (method, url, token, body) => {
  const r = await fetch(base + url, { method, headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) }, body: body === undefined ? undefined : JSON.stringify(body) });
  let json = null; try { json = await r.json(); } catch { /* empty body */ }
  return { status: r.status, body: json };
};
const login = async (regNo) => (await call('POST', '/api/auth/student', null, { regNo, otp: process.env.DEMO_OTP || '123456' })).body.token;
const names = (r) => r.body.combos.flatMap((c) => c.items.map((i) => i.name.toLowerCase()));

test('every student route needs a signed-in student', async () => {
  for (const [m, u] of [['GET', '/api/student/profile'], ['PATCH', '/api/student/profile'], ['PATCH', '/api/student/consent'], ['POST', '/api/student/dont-show'], ['POST', '/api/student/history/delete'], ['GET', '/api/student/data-centre'], ['POST', '/api/student/combos']]) {
    assert.equal((await call(m, u, null, m === 'GET' ? undefined : {})).status, 401, `${m} ${u}`);
  }
});

test('profile: valid update is saved, favourites are stored with the real item name', async () => {
  const t = await login(OWNER);
  const r = await call('PATCH', '/api/student/profile', t, { diet: 'veg', budget: { min: 50, max: 120 }, favourites: ['masala chai'], birthday: '2006-12-15' });
  assert.equal(r.status, 200);
  assert.equal(r.body.diet, 'veg');
  assert.deepEqual(r.body.budget, { min: 50, max: 120 });
  assert.deepEqual(r.body.favourites, ['Masala Chai']);
  assert.equal(store.getStudent(OWNER).diet, 'veg');
});

test('profile: bad input is refused and nothing is changed', async () => {
  const t = await login(OWNER);
  const before = JSON.stringify(store.getStudent(OWNER));
  const bad = [
    [{ diet: 'vegan' }, 400, 'diet-invalid'],
    [{ budget: { min: 0, max: 100 } }, 400, 'budget-invalid'],
    [{ budget: { min: 200, max: 100 } }, 400, 'budget-invalid'],
    [{ budget: { min: 10, max: 99999 } }, 400, 'budget-invalid'],
    [{ birthday: '2006-02-31' }, 400, 'birthday-invalid'],
    [{ birthday: '2999-01-01' }, 400, 'birthday-invalid'],
    [{ favourites: ['Unicorn Burger'] }, 422, 'item-unknown'],
    [{ primaryOutlet: 'nowhere' }, 400, 'outlet-invalid'],
    [{ diet: 'veg', budget: { min: 0, max: 1 } }, 400, 'budget-invalid'], // one bad field blocks the whole update
    [{}, 400, 'nothing-to-update'],
  ];
  for (const [body, status, error] of bad) {
    const r = await call('PATCH', '/api/student/profile', t, body);
    assert.equal(r.status, status, JSON.stringify(body));
    assert.equal(r.body.error, error);
  }
  assert.equal(JSON.stringify(store.getStudent(OWNER)), before);
});

test('profile route cannot change identity, consent or the Not-for-me list', async () => {
  const t = await login(OWNER);
  for (const field of ['regNo', 'name', 'consent', 'dontShow', 'demo']) {
    const r = await call('PATCH', '/api/student/profile', t, { [field]: field === 'consent' ? { history: false } : 'x' });
    assert.equal(r.status, 400);
    assert.equal(r.body.error, 'field-not-allowed');
  }
  assert.equal(store.getStudent(OWNER).consent.history, true);
});

test('students only ever change their own record', async () => {
  const t = await login(ANANYA);
  await call('PATCH', '/api/student/profile', t, { diet: 'non-veg' });
  assert.equal(store.getStudent(ANANYA).diet, 'non-veg');
  assert.equal(store.getStudent(OWNER).diet, 'eggetarian');
});

test('consent: booleans only, known keys only, live ticket follows the history choice', async () => {
  const t = await login(OWNER);
  assert.equal((await call('PATCH', '/api/student/consent', t, { history: 'yes' })).status, 400);
  assert.equal((await call('PATCH', '/api/student/consent', t, { admin: true })).status, 400);
  store.addTicket({ id: 'tkt-live', regNo: OWNER, historyConsent: true, outletId: 'bistro', status: 'open' });
  const r = await call('PATCH', '/api/student/consent', t, { history: false });
  assert.equal(r.status, 200);
  assert.equal(r.body.consent.history, false);
  assert.equal(r.body.consent.personalisation, true); // untouched
  assert.equal(store.getTicket('tkt-live').historyConsent, false);
});

test('combos: within budget, diet respected, outlet and budget checked', async () => {
  const t = await login(ANANYA); // veg
  const r = await call('POST', '/api/student/combos', t, { outletId: 'abs-dakshin', budget: 100 });
  assert.equal(r.status, 200);
  assert.ok(r.body.combos.length > 0);
  const diet = new Map(store.menus['abs-dakshin'].items.map((i) => [i.id, i.diet]));
  for (const c of r.body.combos) {
    assert.ok(c.total <= 100);
    for (const i of c.items) assert.equal(diet.get(i.itemId), 'veg');
  }
  assert.equal((await call('POST', '/api/student/combos', t, { outletId: 'abs-dakshin', budget: 0 })).status, 400);
  assert.equal((await call('POST', '/api/student/combos', t, { outletId: 'abs-dakshin', budget: 99999 })).status, 400);
  assert.equal((await call('POST', '/api/student/combos', t, { outletId: 'nowhere', budget: 100 })).status, 404);
});

test('combos: no personalisation consent means no combos and no profile use', async () => {
  const t = await login(DEV);
  const r = await call('POST', '/api/student/combos', t, { outletId: 'mayuri-cafe', budget: 80 });
  assert.equal(r.status, 200);
  assert.deepEqual(r.body.combos, []);
  assert.equal(r.body.noConsent, true);
});

test('combos: "cheaper" re-runs with a lower budget', async () => {
  const t = await login(OWNER);
  const r = await call('POST', '/api/student/combos', t, { outletId: 'bistro', budget: 100, cheaper: true });
  assert.equal(r.status, 200);
  assert.equal(r.body.budget, 75);
  for (const c of r.body.combos) assert.ok(c.total <= 75);
  assert.equal((await call('POST', '/api/student/combos', t, { outletId: 'bistro', budget: 20, cheaper: true })).status, 409);
});

test('combos: an item the outlet marked out of stock never appears', async () => {
  const t = await login(OWNER);
  const first = await call('POST', '/api/student/combos', t, { outletId: 'bistro', budget: 150 });
  assert.ok(first.body.combos.length > 0);
  const gone = first.body.combos[0].items[0].itemId;
  store.setOutOfStock('bistro', gone, 'test');
  const again = await call('POST', '/api/student/combos', t, { outletId: 'bistro', budget: 150 });
  for (const c of again.body.combos) assert.ok(!c.items.some((i) => i.itemId === gone));
});

test('Not for me: item disappears from combos, can be removed again, unknown items refused', async () => {
  const t = await login(OWNER);
  const first = await call('POST', '/api/student/combos', t, { outletId: 'bistro', budget: 150 });
  const name = first.body.combos[0].items[0].name;
  assert.equal((await call('POST', '/api/student/dont-show', t, { itemName: 'Unicorn Burger' })).status, 422);
  const add = await call('POST', '/api/student/dont-show', t, { itemName: name.toUpperCase() });
  assert.deepEqual(add.body.dontShow, [name]); // stored with the real name
  assert.deepEqual((await call('POST', '/api/student/dont-show', t, { itemName: name })).body.dontShow, [name]); // no duplicates
  const after = await call('POST', '/api/student/combos', t, { outletId: 'bistro', budget: 150 });
  assert.ok(!names(after).includes(name.toLowerCase()));
  const rm = await call('POST', '/api/student/dont-show/remove', t, { itemName: name });
  assert.deepEqual(rm.body.dontShow, []);
  assert.deepEqual(store.getStudent(OWNER).dontShow, []);
});

test('delete history: needs confirm, detaches own orders and closed tickets, keeps live tickets and other students', async () => {
  const t = await login(OWNER);
  const mineBefore = store.ordersOf(OWNER).length;
  const otherBefore = store.ordersOf(ANANYA).length;
  assert.ok(mineBefore > 0 && otherBefore > 0);
  store.addTicket({ id: 'tkt-old', regNo: OWNER, outletId: 'bistro', status: 'paid' });
  store.addTicket({ id: 'tkt-live2', regNo: OWNER, outletId: 'bistro', status: 'at_counter' });

  assert.equal((await call('POST', '/api/student/history/delete', t, {})).status, 400);
  assert.equal(store.ordersOf(OWNER).length, mineBefore); // refused, nothing deleted

  const r = await call('POST', '/api/student/history/delete', t, { confirm: true });
  assert.equal(r.status, 200);
  assert.equal(r.body.deleted.orders, mineBefore);
  assert.equal(r.body.deleted.tickets, 1);
  assert.equal(store.ordersOf(OWNER).length, 0);
  assert.equal(store.ordersOf(ANANYA).length, otherBefore);
  assert.equal(store.getTicket('tkt-old').regNo, null);
  assert.equal(store.getTicket('tkt-live2').regNo, OWNER);
  assert.deepEqual((await call('GET', '/api/student/orders', t)).body.orders, []);
});

test('Data Centre: masked ID, honest banner, counts match, no other student appears', async () => {
  const t = await login(OWNER);
  const r = await call('GET', '/api/student/data-centre', t);
  assert.equal(r.status, 200);
  const text = JSON.stringify(r.body);
  assert.ok(!text.includes(OWNER), 'full registration number must not appear');
  assert.ok(!text.includes(ANANYA) && !text.includes('Ananya'));
  assert.match(r.body.banner, /No device profiling/);
  const history = r.body.rows.find((x) => x.key === 'history');
  assert.equal(history.value.orders, store.ordersOf(OWNER).length);
  assert.equal(history.on, true);
  assert.deepEqual(r.body.rows.map((x) => x.key), ['regNo', 'birthday', 'diet', 'favourites', 'budget', 'history', 'notForMe', 'personalisation']);
});
