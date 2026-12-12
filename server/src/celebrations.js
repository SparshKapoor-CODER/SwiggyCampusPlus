// Phase G routes: student Celebrations (plan, book, list, cancel) and the merchant decision.
// Student routes work on the student in the token. Merchant routes are scoped to the outlet in the token.
import crypto from 'node:crypto';
import * as store from './store.js';
import { requireAuth, makeLimiter } from './auth.js';
import { requireStudent } from './emailOtp.js';
import { maskRegNo } from './util.js';
import { celebrations as C } from './config/celebrations.js';
import { resolveRequest, packageFor, openCount, makeBooking, decide, cancel, studentView, celebrationOutlets } from './bookings.js';

const ah = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);
const limit = makeLimiter(30, 60_000); // per student per minute
const limited = (req, res, next) => { const k = `cel|${req.auth.sub}`; if (limit.blocked(k)) return res.status(429).json({ error: 'too-many-requests' }); limit.hit(k); next(); };
const outletName = (id) => store.outlets.find((o) => o.id === id)?.name ?? id;
const send = (res, f) => res.status(f.fail.status).json(f.fail.body);

const meOf = (req, res) => {
  const s = store.getStudent(req.auth.sub);
  if (!s) { res.status(401).json({ error: 'not-signed-in' }); return null; }
  s.consent ??= { personalisation: false, birthday: false, history: false };
  return s;
};

export function registerCelebrationRoutes(app) {
  app.get('/api/student/celebrations/options', requireStudent, (req, res) => {
    res.json({
      occasions: C.occasions, guests: C.guests, minLeadHours: C.minLeadHours, maxAdvanceDays: C.maxAdvanceDays, depositRate: C.depositRate,
      outlets: celebrationOutlets(store.outlets).map((o) => ({ id: o.id, name: o.name })),
      addons: { decoration: C.addons.decoration, cake: C.addons.cake },
      proposedOffers: [C.offers.advance.label, C.offers.group.label, C.offers.weekday.label, C.offers.birthdayDessert.label, C.offers.freeDecoration.label],
      source: 'simulated',
    });
  });

  // Plan: free text and/or fields -> resolved request + package with the maths. Nothing is saved.
  app.post('/api/student/celebrations/plan', requireStudent, limited, ah(async (req, res) => {
    const s = meOf(req, res); if (!s) return;
    const now = new Date();
    const r = await resolveRequest(req.body, { student: s, outlets: store.outlets, now });
    if (r.fail) return send(res, r);
    const p = packageFor(r.req, store.menus, now);
    if (p.fail) return send(res, p);
    res.json({ request: r.req, package: p.pkg, assumed: r.assumed, source: r.source, simulated: true });
  }));

  // Book: structured fields only (the text is ignored, so the result is the same every time). Needs confirm: true and the total the student saw.
  app.post('/api/student/celebrations/bookings', requireStudent, limited, ah(async (req, res) => {
    const s = meOf(req, res); if (!s) return;
    if (req.body?.confirm !== true) return res.status(400).json({ error: 'confirm-required' });
    const now = new Date();
    const r = await resolveRequest({ ...req.body, text: undefined }, { student: s, outlets: store.outlets, now });
    if (r.fail) return send(res, r);
    if (!r.req.startsAt) return res.status(422).json({ error: 'time-required' });
    const p = packageFor(r.req, store.menus, now);
    if (p.fail) return send(res, p);
    if (!p.pkg.fits) return res.status(409).json({ error: 'over-budget', package: p.pkg });
    if (req.body.expectedTotal !== p.pkg.total) return res.status(409).json({ error: 'package-changed', package: p.pkg });
    const st = store.getState();
    if (openCount(st.bookings, s.regNo, now) >= C.maxOpenBookings) return res.status(409).json({ error: 'too-many-bookings', max: C.maxOpenBookings });
    if (st.bookings.some((b) => b.regNo === s.regNo && b.outletId === r.req.outletId && b.startsAt === r.req.startsAt && ['pending', 'accepted'].includes(b.status))) return res.status(409).json({ error: 'duplicate-booking' });
    const b = makeBooking({ student: s, req: r.req, pkg: p.pkg, now, id: `bk-${crypto.randomBytes(6).toString('hex')}` });
    st.bookings.push(b);
    store.addAudit({ actor: maskRegNo(s.regNo), action: 'booking-requested', bookingId: b.id });
    store.save();
    res.status(201).json({ booking: studentView(b, outletName(b.outletId)) });
  }));

  app.get('/api/student/celebrations/bookings', requireStudent, (req, res) => {
    const s = meOf(req, res); if (!s) return;
    const list = store.getState().bookings.filter((b) => b.regNo === s.regNo).sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, 20);
    res.json({ bookings: list.map((b) => studentView(b, outletName(b.outletId))), source: 'simulated' });
  });

  app.post('/api/student/celebrations/bookings/:id/cancel', requireStudent, limited, (req, res) => {
    const s = meOf(req, res); if (!s) return;
    const b = store.getState().bookings.find((x) => x.id === req.params.id && x.regNo === s.regNo);
    if (!b) return res.status(404).json({ error: 'booking-not-found' });
    const r = cancel(b);
    if (r.fail) return send(res, r);
    store.addAudit({ actor: maskRegNo(s.regNo), action: 'booking-cancelled', bookingId: b.id });
    store.save();
    res.json({ booking: studentView(b, outletName(b.outletId)) });
  });

  // Merchant Accept / Decline. A merchant can only decide bookings of their own outlet.
  app.post('/api/merchant/bookings/:id/decision', requireAuth('merchant'), (req, res) => {
    const scope = req.auth.outletId || null;
    const b = store.getState().bookings.find((x) => x.id === req.params.id);
    if (!b || (scope && b.outletId !== scope)) return res.status(404).json({ error: 'booking-not-found' });
    const r = decide(b, req.body?.decision, { by: req.auth.sub, note: req.body?.note });
    if (r.fail) return send(res, r);
    store.addAudit({ actor: req.auth.sub, action: 'booking-decision', bookingId: b.id, status: b.status });
    store.save();
    res.json({ ok: true, status: b.status });
  });
}
