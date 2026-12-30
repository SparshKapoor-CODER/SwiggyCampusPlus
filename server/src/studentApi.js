// Phase E: the student's own profile, consent, "Not for me", history delete, Data Centre and combos.
// Every route works on the student named in the token (never a request parameter), so a student can only ever
// read or change their own data.
//
// Rules enforced here (all server side):
//  - Diet is declared by the student: only veg / eggetarian / non-veg, never inferred.
//  - Favourites and "Not for me" items must be real menu item names (no free-text junk in the profile).
//  - Consent flags change only through the consent route; the profile route cannot touch them.
//  - "Delete my history" detaches every past order and closed ticket from the student (regNo becomes null, the same
//    shape as a guest order). The outlet's sales numbers stay, the link to the student is gone. Live tickets are kept.
//  - Combos use menuFor(), so outlet "out of stock" marks apply. Prices still come only from menus and outlet discounts.
import * as store from './store.js';
import { getCombos } from './combos.js';
import { menuFor } from './tickets.js';
import { requireStudent } from './emailOtp.js';
import { makeLimiter } from './auth.js';
import { maskRegNo } from './util.js';

const DIETS = ['veg', 'eggetarian', 'non-veg'];
const CONSENT_KEYS = ['personalisation', 'birthday', 'history'];
const PROFILE_KEYS = ['diet', 'budget', 'birthday', 'favourites', 'primaryOutlet'];
const LIVE = ['open', 'at_counter', 'awaiting_payment'];
const MAX_FAVOURITES = 10;
const MAX_NOT_FOR_ME = 50;
const ah = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

// Item names across all outlets (lower case -> real name). Favourites and "Not for me" are matched by name.
const NAMES = new Map();
for (const m of Object.values(store.menus)) for (const i of m.items) if (!NAMES.has(i.name.toLowerCase())) NAMES.set(i.name.toLowerCase(), i.name);

const makeLimits = () => ({ write: makeLimiter(30, 60_000), combos: makeLimiter(30, 60_000), search: makeLimiter(20, 60_000) }); // per student per minute
let limits = makeLimits();
const limited = (kind) => (req, res, next) => {
  const k = req.auth.sub;
  if (limits[kind].blocked(k)) return res.status(429).json({ error: 'too-many-requests' });
  limits[kind].hit(k);
  next();
};

const me = (req, res) => {
  const s = store.getStudent(req.auth.sub);
  if (!s) { res.status(401).json({ error: 'not-signed-in' }); return null; }
  s.consent ??= { personalisation: false, birthday: false, history: false };
  s.dontShow ??= [];
  s.favourites ??= [];
  return s;
};
const actor = (s) => maskRegNo(s.regNo);
const fail = (status, error, extra = {}) => ({ fail: { status, body: { error, ...extra } } });

// Text that looks like it identifies someone (registration number, email, phone) is not stored.
const IDENTIFYING = /\d{2}\s?[a-z]{3}\s?\d{4,5}|@|\d{10}/i;

// Cafe cards: opening state in IST. A closing time at or before the opening time means it runs past midnight.
export function isOpen(hours, now = new Date()) {
  if (!hours?.open || !hours?.close) return null;
  const t = new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Kolkata', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(now);
  const { open, close } = hours;
  return close > open ? t >= open && t < close : t >= open || t < close;
}

const profileView = (s) => ({
  name: s.name, regNoMasked: maskRegNo(s.regNo), diet: s.diet, budget: s.budget, birthday: s.birthday ?? null,
  favourites: s.favourites, primaryOutlet: s.primaryOutlet, consent: s.consent, dontShow: s.dontShow, source: 'simulated',
});

// ---------- validation ----------
function validBirthday(v) {
  if (typeof v !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(v)) return false;
  const d = new Date(v + 'T00:00:00Z');
  if (Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== v) return false; // rejects 2006-02-31
  return v >= '1980-01-01' && v <= new Date().toISOString().slice(0, 10);
}
function canonicalNames(list, max) {
  if (!Array.isArray(list) || list.length > max) return null;
  const out = [], unknown = [];
  for (const n of list) {
    const real = typeof n === 'string' ? NAMES.get(n.trim().toLowerCase()) : undefined;
    if (!real) unknown.push(String(n).slice(0, 40));
    else if (!out.includes(real)) out.push(real);
  }
  return { out, unknown };
}
function readProfile(b) {
  if (!b || typeof b !== 'object' || Array.isArray(b)) return fail(400, 'body-invalid');
  const keys = Object.keys(b);
  if (!keys.length) return fail(400, 'nothing-to-update');
  const bad = keys.filter((k) => !PROFILE_KEYS.includes(k));
  if (bad.length) return fail(400, 'field-not-allowed', { fields: bad });
  const out = {};
  if ('diet' in b) { if (!DIETS.includes(b.diet)) return fail(400, 'diet-invalid'); out.diet = b.diet; }
  if ('budget' in b) {
    const { min, max } = b.budget ?? {};
    if (![min, max].every(Number.isInteger) || min < 1 || max < min || max > 5000) return fail(400, 'budget-invalid');
    out.budget = { min, max };
  }
  if ('birthday' in b) {
    if (b.birthday !== null && !validBirthday(b.birthday)) return fail(400, 'birthday-invalid');
    out.birthday = b.birthday;
  }
  if ('favourites' in b) {
    const r = canonicalNames(b.favourites, MAX_FAVOURITES);
    if (!r) return fail(400, 'favourites-invalid', { max: MAX_FAVOURITES });
    if (r.unknown.length) return fail(422, 'item-unknown', { items: r.unknown });
    out.favourites = r.out;
  }
  if ('primaryOutlet' in b) {
    if (!store.outlets.some((o) => o.id === b.primaryOutlet)) return fail(400, 'outlet-invalid');
    out.primaryOutlet = b.primaryOutlet;
  }
  return { out };
}

// ---------- Data Centre ----------
function dataCentre(s) {
  const orders = store.ordersOf(s.regNo);
  const last = orders.reduce((m, o) => (o.ts > m ? o.ts : m), '');
  const c = s.consent;
  return {
    banner: 'No device profiling. Prices are the same for everyone.',
    consent: c,
    rows: [
      { key: 'regNo', label: 'Registration ID', value: maskRegNo(s.regNo), why: 'Identifies you at the counter. Staff see it masked.', control: 'fixed' },
      { key: 'birthday', label: 'Birthday', value: s.birthday ?? null, why: 'Only used for a birthday offer. The cashier sees it only if birthday sharing is on.', control: 'editable', consent: 'birthday', on: !!c.birthday },
      { key: 'diet', label: 'Diet', value: s.diet, why: 'You declared it. It filters what you are shown. It is never guessed from orders.', control: 'editable' },
      { key: 'favourites', label: 'Favourites', value: s.favourites, why: 'Used to rank combos for you.', control: 'editable' },
      { key: 'budget', label: 'Budget band', value: s.budget, why: 'Used to size combos. Prices never change per student.', control: 'editable' },
      { key: 'history', label: 'Order history', value: { orders: orders.length, lastOrderAt: last || null }, why: 'Your past orders help rank combos. Staff never see them.', control: 'pause-delete', consent: 'history', on: !!c.history },
      { key: 'notForMe', label: 'Not for me', value: s.dontShow, why: 'Items you asked not to see in suggestions.', control: 'removable' },
      { key: 'personalisation', label: 'Personalised suggestions', value: null, why: 'If off, no profile data is used and the counter shows a plain menu.', control: 'toggle', consent: 'personalisation', on: !!c.personalisation },
    ],
    source: 'simulated',
  };
}

// ---------- routes ----------
export function registerStudentApi(app) {
  app.get('/api/student/profile', requireStudent, (req, res) => {
    const s = me(req, res); if (!s) return;
    res.json(profileView(s));
  });

  app.patch('/api/student/profile', requireStudent, limited('write'), (req, res) => {
    const s = me(req, res); if (!s) return;
    const r = readProfile(req.body);
    if (r.fail) return res.status(r.fail.status).json(r.fail.body);
    Object.assign(s, r.out); // all fields were validated first, so the update is all or nothing
    store.addAudit({ actor: actor(s), action: 'profile-updated', fields: Object.keys(r.out) });
    store.save();
    res.json(profileView(s));
  });

  app.patch('/api/student/consent', requireStudent, limited('write'), (req, res) => {
    const s = me(req, res); if (!s) return;
    const b = req.body;
    if (!b || typeof b !== 'object' || Array.isArray(b) || !Object.keys(b).length) return res.status(400).json({ error: 'body-invalid' });
    const bad = Object.keys(b).filter((k) => !CONSENT_KEYS.includes(k));
    if (bad.length) return res.status(400).json({ error: 'field-not-allowed', fields: bad });
    if (Object.values(b).some((v) => typeof v !== 'boolean')) return res.status(400).json({ error: 'consent-invalid' });
    Object.assign(s.consent, b);
    // A live ticket follows the student's current history choice (tickets.js unlinks closed ones at day end if it is off).
    if ('history' in b) for (const t of store.getState().tickets) if (t.regNo === s.regNo && LIVE.includes(t.status)) t.historyConsent = b.history;
    store.addAudit({ actor: actor(s), action: 'consent-updated', fields: Object.keys(b) });
    store.save();
    res.json(profileView(s));
  });

  // "Not for me": remember an item the student never wants in suggestions. Matched by item name, so it works across outlets.
  app.post('/api/student/dont-show', requireStudent, limited('write'), (req, res) => {
    const s = me(req, res); if (!s) return;
    const real = typeof req.body?.itemName === 'string' ? NAMES.get(req.body.itemName.trim().toLowerCase()) : undefined;
    if (!real) return res.status(422).json({ error: 'item-unknown' });
    if (!s.dontShow.includes(real)) {
      if (s.dontShow.length >= MAX_NOT_FOR_ME) return res.status(409).json({ error: 'list-full', max: MAX_NOT_FOR_ME });
      s.dontShow.push(real);
      store.addAudit({ actor: actor(s), action: 'not-for-me-added' });
      store.save();
    }
    res.json({ dontShow: s.dontShow });
  });

  app.post('/api/student/dont-show/remove', requireStudent, limited('write'), (req, res) => {
    const s = me(req, res); if (!s) return;
    const name = typeof req.body?.itemName === 'string' ? req.body.itemName.trim().toLowerCase() : '';
    const before = s.dontShow.length;
    s.dontShow = s.dontShow.filter((n) => n.toLowerCase() !== name);
    if (s.dontShow.length !== before) { store.addAudit({ actor: actor(s), action: 'not-for-me-removed' }); store.save(); }
    res.json({ dontShow: s.dontShow });
  });

  // POST (not DELETE) so every client can send the confirmation in a body. It must say confirm: true.
  app.post('/api/student/history/delete', requireStudent, limited('write'), (req, res) => {
    const s = me(req, res); if (!s) return;
    if (req.body?.confirm !== true) return res.status(400).json({ error: 'confirm-required' });
    const st = store.getState();
    let orders = 0, tickets = 0;
    for (const o of st.orders) if (o.regNo === s.regNo) { o.regNo = null; orders++; }
    for (const t of st.tickets) if (t.regNo === s.regNo && !LIVE.includes(t.status)) { t.regNo = null; tickets++; }
    store.addAudit({ actor: actor(s), action: 'history-deleted', orders, tickets });
    store.save();
    res.json({ deleted: { orders, tickets } });
  });

  app.get('/api/student/data-centre', requireStudent, (req, res) => {
    const s = me(req, res); if (!s) return;
    res.json(dataCentre(s));
  });

  app.get('/api/student/outlets', requireStudent, (_req, res) => {
    res.json({ outlets: store.outlets.map((o) => ({ id: o.id, name: o.name, type: o.type, hours: o.hours, open: isOpen(o.hours) })), source: 'simulated' });
  });

  // Anonymous query collection: only the text and time are stored. The student is used for the rate limit, in memory only.
  // No audit entry on purpose, because its masked ID and time could be matched to the query.
  app.post('/api/student/search-log', requireStudent, limited('search'), (req, res) => {
    const text = typeof req.body?.text === 'string' ? req.body.text.replace(/\s+/g, ' ').trim() : '';
    if (!text || text.length > 200) return res.status(400).json({ error: 'search-invalid' });
    if (IDENTIFYING.test(text)) return res.json({ saved: false });
    store.addSearch(text);
    res.status(201).json({ saved: true });
  });

  // Combos for the signed-in student. The budget is the student's own input; "cheaper" re-runs with a lower one.
  app.post('/api/student/combos', requireStudent, limited('combos'), ah(async (req, res) => {
    const s = me(req, res); if (!s) return;
    const outletId = String(req.body?.outletId ?? s.primaryOutlet ?? '');
    let budget = Number(req.body?.budget ?? s.budget?.max);
    if (!(budget > 0 && budget <= 5000)) return res.status(400).json({ error: 'budget-invalid' });
    if (req.body?.cheaper === true) {
      if (budget <= 20) return res.status(409).json({ error: 'cannot-go-cheaper' });
      budget = Math.max(20, Math.floor((budget * 0.75) / 5) * 5);
    }
    const menu = await menuFor(outletId); // out-of-stock marks included
    if (!menu) return res.status(404).json({ error: 'outlet-not-found' });
    const r = await getCombos({ regNo: s.regNo, outletId, budget }, { menus: { [outletId]: menu } });
    if (r.error) return res.status(404).json(r);
    res.json({ ...r, outletId, budget, source: 'simulated' });
  }));
}

// For tests only.
export const testHooks = { reset: () => { limits = makeLimits(); } };
