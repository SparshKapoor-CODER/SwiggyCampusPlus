import { test, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import app from '../src/index.js';
import * as store from '../src/store.js';
import { testHooks } from '../src/emailOtp.js';

// Create account (self sign-up). Uses fictional registration numbers; the owner's demo account is never touched.
const TAKEN = '24BAI30003'; // a registration number that already belongs to another record
let server, base, sent;

before(() => new Promise((resolve) => {
  server = app.listen(0, '127.0.0.1', () => { base = `http://127.0.0.1:${server.address().port}`; resolve(); });
}));
after(() => { server.closeAllConnections?.(); server.close(); });

const cleanStudents = () => { const st = store.getState(); st.students = st.students.filter((s) => !s.selfSignup && s.regNo !== TAKEN); };
const freshLimits = () => { testHooks.reset(); testHooks.setMailer(async (m) => { sent.push(m); }); };
beforeEach(() => { sent = []; cleanStudents(); freshLimits(); });

const tick = () => new Promise((r) => setImmediate(r));
const call = async (method, path, body, token) => {
  const r = await fetch(base + path, { method, headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) }, body: body ? JSON.stringify(body) : undefined });
  return { status: r.status, body: await r.json().catch(() => ({})) };
};
const post = (p, b, t) => call('POST', p, b, t);
const emailFor = (reg, who = 'test.user') => `${who}.${reg.toLowerCase()}@vitbhopal.ac.in`;
const signupBody = (reg, extra = {}) => ({ name: 'Test User', email: emailFor(reg), diet: 'veg', ...extra });
const requestSignup = async (body) => { const r = await post('/api/auth/student/signup/request-code', body); await tick(); return r; };
const verify = (email, code) => post('/api/auth/student/verify-code', { email, code });
const find = (reg) => store.getState().students.find((s) => s.regNo === reg);

test('the account is created only after the emailed code is verified', async () => {
  const body = signupBody('24BAI20001');
  const r = await requestSignup(body);
  assert.equal(r.status, 200);
  assert.equal(sent.length, 1);
  assert.equal(sent[0].to, body.email);
  assert.match(sent[0].code, /^\d{6}$/);
  assert.equal(find('24BAI20001'), undefined, 'no account before the code is verified');

  const ok = await verify(body.email, sent[0].code);
  assert.equal(ok.status, 200);
  assert.equal(ok.body.role, 'student');
  assert.equal(ok.body.name, 'Test User');

  const s = find('24BAI20001');
  assert.ok(s);
  assert.equal(s.email, body.email);
  assert.equal(s.diet, 'veg');
  assert.equal(s.selfSignup, true);
  assert.deepEqual(s.consent, { personalisation: false, birthday: false, history: false });
  assert.deepEqual(s.favourites, []);
  assert.deepEqual(s.dontShow, []);

  const me = await call('GET', '/api/student/me', null, ok.body.token);
  assert.equal(me.status, 200);
  assert.equal(me.body.name, 'Test User');
  const profile = await call('GET', '/api/student/profile', null, ok.body.token);
  assert.equal(profile.status, 200);
  assert.equal(profile.body.consent.personalisation, false);
});

test('registration number comes from the email, in capitals; name and email are tidied', async () => {
  const body = { name: '  Test   User ', email: '  Test.User.24bai20002@VITBHOPAL.AC.IN ', diet: 'veg' };
  assert.equal((await requestSignup(body)).status, 200);
  assert.equal(sent.length, 1);
  assert.equal((await verify('test.user.24bai20002@vitbhopal.ac.in', sent[0].code)).status, 200);
  const s = find('24BAI20002');
  assert.equal(s.name, 'Test User');
  assert.equal(s.email, 'test.user.24bai20002@vitbhopal.ac.in');
});

test('diet and the personalisation box are stored as the student chose them', async () => {
  const body = signupBody('24BAI20003', { diet: 'eggetarian', personalised: true });
  await requestSignup(body);
  assert.equal((await verify(body.email, sent[0].code)).status, 200);
  const s = find('24BAI20003');
  assert.equal(s.diet, 'eggetarian');
  assert.deepEqual(s.consent, { personalisation: true, birthday: false, history: true });
});

test('wrong domain, non-student address, alias, bad name and bad diet are refused and send nothing', async () => {
  const bad = [
    [{ ...signupBody('24BAI20004'), email: 'test.user.24bai20004@gmail.com' }, 'email-domain'],
    [{ ...signupBody('24BAI20004'), email: 'someone@vitbhopal.ac.in' }, 'email-not-college'],
    [{ ...signupBody('24BAI20004'), email: 'test.user+x.24bai20004@vitbhopal.ac.in' }, 'email-not-college'],
    [{ ...signupBody('24BAI20004'), email: 'not-an-email' }, 'email-invalid'],
    [signupBody('24BAI20004', { name: 'R2D2' }), 'name-invalid'],
    [signupBody('24BAI20004', { name: '' }), 'name-invalid'],
    [signupBody('24BAI20004', { diet: 'vegan' }), 'diet-invalid'],
  ];
  for (const [body, code] of bad) {
    const r = await post('/api/auth/student/signup/request-code', body);
    assert.equal(r.status, 400, code);
    assert.equal(r.body.error, code);
  }
  await tick();
  assert.equal(sent.length, 0);
  assert.equal(find('24BAI20004'), undefined);
});

test('a wrong code creates no account', async () => {
  const body = signupBody('24BAI20005');
  await requestSignup(body);
  const wrong = sent[0].code === '000000' ? '111111' : '000000';
  assert.equal((await verify(body.email, wrong)).status, 401);
  assert.equal(find('24BAI20005'), undefined);
});

test('an email that already has an account gets the same reply and a normal login code; nothing is duplicated or renamed', async () => {
  const body = signupBody('24BAI20006');
  const first = await requestSignup(body);
  assert.equal((await verify(body.email, sent[0].code)).status, 200);
  const count = store.getState().students.length;

  freshLimits();
  sent = [];
  const again = await requestSignup({ ...body, name: 'Somebody Else' });
  assert.deepEqual(again.body, first.body);
  assert.equal(sent.length, 1);
  assert.equal((await verify(body.email, sent[0].code)).status, 200);
  assert.equal(store.getState().students.length, count);
  assert.equal(find('24BAI20006').name, 'Test User');
});

test('a registration number that belongs to a different email gets the same reply but no mail and no account', async () => {
  store.addStudent({ regNo: TAKEN, name: 'Already Here', diet: 'veg', budget: { min: 20, max: 100 }, favourites: [], dontShow: [], consent: { personalisation: false, birthday: false, history: false }, primaryOutlet: 'bistro' });
  const fresh = await requestSignup(signupBody('24BAI20007'));
  const clash = await requestSignup(signupBody(TAKEN));
  assert.equal(clash.status, 200);
  assert.deepEqual(clash.body, fresh.body);
  assert.equal(sent.length, 1, 'only the first request got mail');
  assert.equal((await verify(emailFor(TAKEN), '123456')).status, 401);
  assert.equal(find(TAKEN).name, 'Already Here');
});

test('a signed-up student can sign in again later with the normal login', async () => {
  const body = signupBody('24BAI20008');
  await requestSignup(body);
  assert.equal((await verify(body.email, sent[0].code)).status, 200);

  freshLimits();
  sent = [];
  assert.equal((await post('/api/auth/student/request-code', { email: body.email })).status, 200);
  await tick();
  assert.equal(sent.length, 1);
  assert.equal((await verify(body.email, sent[0].code)).status, 200);
});

test('Reset keeps accounts students created themselves', async () => {
  const body = signupBody('24BAI20009');
  await requestSignup(body);
  await verify(body.email, sent[0].code);
  store.reset();
  assert.ok(find('24BAI20009'));
});

test('sign-up requests are limited per IP', async () => {
  for (let i = 0; i < 5; i++) assert.equal((await requestSignup(signupBody(`24BAI4000${i}`))).status, 200);
  assert.equal((await requestSignup(signupBody('24BAI40009'))).status, 429);
});

test('a second sign-up code for the same email within a minute is limited', async () => {
  const body = signupBody('24BAI20010');
  assert.equal((await requestSignup(body)).status, 200);
  assert.equal((await requestSignup(body)).status, 429);
});
