import './env.js';
import crypto from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import cors from 'cors';
import * as store from './store.js';
import { getCombos } from './combos.js';
import { priceCart } from './pos.js';
import { searchRestaurants, getMenu } from './swiggyMcp.js';
import { sign, requireAuth, pinMatches, makeLimiter } from './auth.js';
import { maskRegNo } from './util.js';
import { posConfig } from './config/pos.js';
import { registerMerchantRoutes } from './merchant.js';
import { registerStudentAuthRoutes, requireStudent } from './emailOtp.js';

const DEMO_MODE = process.env.DEMO_MODE !== 'false'; // simulated QR scan and demo logins; set DEMO_MODE=false to disable
const DEMO_OTP = process.env.DEMO_OTP || '123456';   // simulated OTP, labelled Simulated in the UI
const DEMO_STUDENT = '24BAI10017';

const app = express();
app.disable('x-powered-by');
app.use(cors({ origin: ['http://localhost:5173', 'http://127.0.0.1:5173'] }));
app.use(express.json({ limit: '50kb' }));
app.use((_req, res, next) => { res.set('X-Content-Type-Options', 'nosniff'); next(); });

const ah = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);
const loginLimit = makeLimiter(5, 60_000);   // failed logins per IP+account per minute
const useLimit = makeLimiter(60, 60_000);    // lookups/orders per staff member per minute
const limitUse = (req, res, next) => { const k = req.auth.sub; if (useLimit.blocked(k)) return res.status(429).json({ error: 'too-many-requests' }); useLimit.hit(k); next(); };

const codes = new Map();    // one-time student share codes: code -> { regNo, exp }
const sessions = new Map(); // POS sessions created by a verified lookup: id -> { regNo, outletId, staffId, exp }
const outletName = (id) => store.outlets.find((o) => o.id === id)?.name ?? id;

// ---------- public ----------
app.get('/api/health', (_req, res) => res.json({ ok: true, llm: process.env.LLM_PROVIDER || 'none', demoMode: DEMO_MODE }));
app.get('/api/outlets', ah(async (_req, res) => res.json(await searchRestaurants(''))));
app.get('/api/menu/:outletId', ah(async (req, res) => {
  const r = await getMenu(req.params.outletId);
  r.data ? res.json(r) : res.status(404).json({ error: 'outlet-not-found' });
}));

// ---------- auth (simulated) ----------
app.post('/api/auth/staff', (req, res) => {
  const { staffId, pin } = req.body || {};
  const key = `${req.ip}|${String(staffId)}`;
  if (loginLimit.blocked(key)) return res.status(429).json({ error: 'too-many-attempts' });
  const st = store.staff.find((s) => s.staffId === staffId);
  if (!st || !pinMatches(String(pin ?? ''), st)) { loginLimit.hit(key); return res.status(401).json({ error: 'invalid-credentials' }); }
  loginLimit.clear(key);
  store.addAudit({ actor: st.staffId, action: 'staff-login' });
  res.json({ token: sign({ role: st.role, sub: st.staffId, outletId: st.outletId }, 8 * 3600), role: st.role, name: st.name, outletId: st.outletId, outletName: outletName(st.outletId) });
});

app.post('/api/auth/student', (req, res) => {
  const { regNo, otp } = req.body || {};
  const key = `${req.ip}|${String(regNo)}`;
  if (loginLimit.blocked(key)) return res.status(429).json({ error: 'too-many-attempts' });
  const s = store.getStudent(String(regNo ?? ''));
  if (!DEMO_MODE || !s || otp !== DEMO_OTP) { loginLimit.hit(key); return res.status(401).json({ error: 'invalid-credentials' }); }
  loginLimit.clear(key);
  store.addAudit({ actor: maskRegNo(s.regNo), action: 'student-login' });
  res.json({ token: sign({ role: 'student', sub: s.regNo }, 2 * 3600), role: 'student', name: s.name });
});

// ---------- student (own data only: the token decides whose, never a request parameter) ----------
app.get('/api/student/me', requireStudent, (req, res) => {
  const s = store.getStudent(req.auth.sub);
  res.json({ ...s, regNoMasked: maskRegNo(s.regNo), source: 'simulated' });
});
app.get('/api/student/orders', requireStudent, (req, res) => {
  const list = store.ordersOf(req.auth.sub).slice().reverse().map((o) => ({ id: o.id, ts: o.ts, outlet: outletName(o.outletId), items: o.items, total: o.total }));
  res.json({ orders: list, source: 'simulated' });
});
// The student shows this one-time code (the simulated QR) so a cashier can load their profile. 2 minutes, single use.
app.post('/api/student/share-code', requireStudent, (req, res) => {
  for (const [c, v] of codes) if (v.regNo === req.auth.sub) codes.delete(c);
  const code = String(crypto.randomInt(100000, 1000000));
  codes.set(code, { regNo: req.auth.sub, exp: Date.now() + 120_000 });
  res.json({ code, expiresIn: 120 });
});

// ---------- cashier POS (outlet comes from the token, never from the request) ----------
const getSession = (req, res) => {
  const s = sessions.get(String(req.body?.sessionId ?? ''));
  if (!s || s.exp < Date.now() || s.staffId !== req.auth.sub) { res.status(403).json({ error: 'session-invalid' }); return null; }
  return s;
};

app.get('/api/pos/menu', requireAuth('cashier'), ah(async (req, res) => res.json(await getMenu(req.auth.outletId))));

// Simulated QR scan for demo mode only: issues a code for the demo student, as if the student had shown their QR.
app.post('/api/demo/scan', requireAuth('cashier'), (req, res) => {
  if (!DEMO_MODE) return res.status(404).json({ error: 'not-available' });
  const code = String(crypto.randomInt(100000, 1000000));
  codes.set(code, { regNo: DEMO_STUDENT, exp: Date.now() + 120_000 });
  res.json({ regNo: DEMO_STUDENT, code, simulated: true });
});

app.post('/api/pos/lookup', requireAuth('cashier'), limitUse, (req, res) => {
  const { regNo, code } = req.body || {};
  const c = codes.get(String(code ?? ''));
  const ok = c && c.exp > Date.now() && c.regNo.toLowerCase() === String(regNo ?? '').toLowerCase();
  if (!ok) { store.addAudit({ actor: req.auth.sub, action: 'lookup-failed' }); return res.status(403).json({ error: 'invalid-or-expired-code' }); }
  codes.delete(code);
  const s = store.getStudent(c.regNo);
  const id = crypto.randomBytes(16).toString('hex');
  sessions.set(id, { regNo: s.regNo, outletId: req.auth.outletId, staffId: req.auth.sub, exp: Date.now() + 15 * 60_000 });
  store.addAudit({ actor: req.auth.sub, action: 'lookup', student: maskRegNo(s.regNo) });
  // The cashier sees declared preferences only, and only with consent. Never order history, never dontShow.
  const student = s.consent.personalisation
    ? { name: s.name, regNo: maskRegNo(s.regNo), diet: s.diet, budget: s.budget, favourites: s.favourites, birthday: s.consent.birthday ? s.birthday : null, consent: s.consent }
    : { name: s.name, regNo: maskRegNo(s.regNo), consent: s.consent, plain: true };
  res.json({ sessionId: id, student, source: 'simulated' });
});

app.post('/api/pos/combos', requireAuth('cashier'), limitUse, ah(async (req, res) => {
  const s = getSession(req, res); if (!s) return;
  const budget = Number(req.body?.budget);
  if (!(budget > 0 && budget <= 5000)) return res.status(400).json({ error: 'budget-invalid' });
  const r = await getCombos({ regNo: s.regNo, outletId: s.outletId, budget });
  res.status(r.error ? 404 : 200).json(r);
}));

app.post('/api/pos/quote', requireAuth('cashier'), limitUse, ah(async (req, res) => {
  const s = getSession(req, res); if (!s) return;
  const menu = (await getMenu(s.outletId)).data;
  const p = priceCart({ menu, items: req.body?.items, student: store.getStudent(s.regNo) });
  p.error ? res.status(422).json(p) : res.json(p);
}));

app.post('/api/pos/orders', requireAuth('cashier'), limitUse, ah(async (req, res) => {
  const s = getSession(req, res); if (!s) return;
  const method = ['cash', 'upi'].includes(req.body?.payment) ? req.body.payment : null;
  if (!method) return res.status(400).json({ error: 'payment-invalid' });
  const student = store.getStudent(s.regNo);
  const menu = (await getMenu(s.outletId)).data;
  const p = priceCart({ menu, items: req.body?.items, student });
  if (p.error) return res.status(422).json(p);
  const now = new Date();
  const orderId = `ord-${now.getTime().toString(36)}-${crypto.randomBytes(2).toString('hex')}`;
  const istDay = (t) => new Date(new Date(t).getTime() + 330 * 60000).toISOString().slice(0, 10); // KOT numbers restart at IST midnight
  const day = istDay(now);
  const kotNo = 'K-' + String(store.getState().kots.filter((k) => k.outletId === s.outletId && istDay(k.time) === day).length + 1).padStart(3, '0');
  const billNo = 'B-' + orderId.slice(4).toUpperCase();
  const masked = maskRegNo(s.regNo);
  const payment = { method, status: 'paid (simulated)' };
  // History is stored against the student only if they consented to history; otherwise the order is a guest order.
  const order = { id: orderId, regNo: student.consent.history ? s.regNo : null, outletId: s.outletId, ts: now.toISOString(), items: p.lines.map(({ itemId, name, price, qty }) => ({ itemId, name, price, qty })), subtotal: p.subtotal, discount: p.discount, tax: p.tax, total: p.total, payment, status: 'new', kotNo, billNo };
  // KOT: items and quantities only. No prices, no payment, masked ID. The bill is a separate document.
  const kot = { kotNo, outletId: s.outletId, outletName: outletName(s.outletId), orderType: posConfig.orderType, time: order.ts, student: masked, items: p.lines.map((l) => ({ name: l.name, qty: l.qty })), note: 'PLEASE PREPARE ORDER' };
  const bill = { billNo, outletName: outletName(s.outletId), time: order.ts, student: masked, items: p.lines, subtotal: p.subtotal, discount: p.discount, appliedCombos: p.appliedCombos, taxLabel: p.taxLabel, tax: p.tax, total: p.total, payment };
  store.addOrder({ ...order, orderId });
  store.addKot({ ...kot, orderId, status: 'new' });
  store.addAudit({ actor: req.auth.sub, action: 'order', student: masked, orderId });
  sessions.delete(String(req.body.sessionId));
  res.status(201).json({ order: { id: orderId, total: p.total }, kot, bill });
}));

// ---------- merchant ----------
app.post('/api/merchant/reset', requireAuth('merchant'), (req, res) => {
  store.reset(); codes.clear(); sessions.clear();
  res.json({ ok: true });
});

registerMerchantRoutes(app);
registerStudentAuthRoutes(app);

app.use((err, _req, res, _next) => { console.error('server error:', err.message); res.status(500).json({ error: 'server-error' }); });

const port = process.env.PORT || 4000;
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) app.listen(port, () => console.log(`Campus+ server on :${port}`));
export default app;