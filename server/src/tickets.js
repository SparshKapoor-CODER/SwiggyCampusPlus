// Phase C: tickets (an app order finished at the counter), payment, and per-outlet "out of stock" marks.
//
// Ticket states:  open -> at_counter -> awaiting_payment -> paid     (or cancelled / expired from any unpaid state)
//   open              student saved the order in the app; nothing goes to the kitchen
//   at_counter        the cashier scanned the student's one-time code and loaded the ticket; the cashier may edit it
//   awaiting_payment  the cashier confirmed the final items; the cart is locked; cash or a (simulated) UPI request follows
//   paid              the order, KOT and bill are created at this moment and not before
//
// Rules enforced here (all server side):
//  - Prices come only from priceCart (menu + outlet combo discounts). The client never sends a price.
//  - Any edit after confirm voids the UPI request and sends the ticket back to at_counter (needs a new confirm).
//  - A ticket can be paid once. The KOT exists only after payment.
//  - Unpaid tickets expire 30 minutes after they were created.
//  - Without history consent, the link between ticket and student is removed at the end of the IST day.
//  - A student sees only their own tickets. A cashier works only on the ticket loaded into their own POS session.
import crypto from 'node:crypto';
import * as store from './store.js';
import { getMenu } from './swiggyMcp.js';
import { priceCart } from './pos.js';
import { requireAuth, makeLimiter } from './auth.js';
import { requireStudent } from './emailOtp.js';
import { maskRegNo } from './util.js';
import { posConfig } from './config/pos.js';

const TICKET_TTL_MS = 30 * 60_000;
const ACTIVE = ['open', 'at_counter', 'awaiting_payment'];
const EDITABLE = ['at_counter', 'awaiting_payment'];

export const istDay = (t) => new Date(new Date(t).getTime() + 330 * 60000).toISOString().slice(0, 10); // IST calendar day
const outletName = (id) => store.outlets.find((o) => o.id === id)?.name ?? id;
const ah = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

const makeLimits = () => ({ create: makeLimiter(20, 60_000) }); // new tickets per student per minute
let limits = makeLimits();

// ---------- menus with out-of-stock marks ----------
// Staff marks apply to their own outlet only: off (out of stock), or on for an item the menu file lists as unavailable.
export function applyOverrides(outletId, menu) {
  const off = new Set(store.outOfStock(outletId).map((o) => o.itemId));
  const on = new Set(store.switchedOn(outletId).map((o) => o.itemId));
  if (!off.size && !on.size) return menu;
  return { ...menu, items: menu.items.map((i) => (off.has(i.id) ? { ...i, available: false } : on.has(i.id) ? { ...i, available: true } : i)) };
}
export async function menuFor(outletId) {
  const r = await getMenu(outletId);
  return r?.data ? applyOverrides(outletId, r.data) : null;
}
export async function menuResponse(outletId) {
  const r = await getMenu(outletId);
  return r?.data ? { ...r, data: applyOverrides(outletId, r.data) } : r;
}

// ---------- order, KOT and bill (shared by walk-in orders and paid tickets) ----------
// KOT: items and quantities only, masked ID, no prices, no payment. The bill is a separate document.
// The token number is the KOT counter: per outlet, restarting at IST midnight.
export function issueOrder({ student, outletId, pricing: p, method, actor, via = 'pos' }) {
  const now = new Date();
  const orderId = `ord-${now.getTime().toString(36)}-${crypto.randomBytes(2).toString('hex')}`;
  const day = istDay(now);
  const token = store.getState().kots.filter((k) => k.outletId === outletId && istDay(k.time) === day).length + 1;
  const kotNo = 'K-' + String(token).padStart(3, '0');
  const billNo = 'B-' + orderId.slice(4).toUpperCase();
  const masked = maskRegNo(student.regNo);
  const payment = { method, status: 'paid (simulated)' };
  // History is stored against the student only if they consented to history; otherwise the order is a guest order.
  const order = { id: orderId, regNo: student.consent.history ? student.regNo : null, outletId, ts: now.toISOString(), items: p.lines.map(({ itemId, name, price, qty }) => ({ itemId, name, price, qty })), subtotal: p.subtotal, discount: p.discount, tax: p.tax, total: p.total, ...(p.adjust ? { compValue: p.compValue ?? 0, cashierDiscount: p.cashierDiscount ?? 0, adjust: p.adjust } : {}), payment, status: 'new', kotNo, billNo, token };
  const kot = { kotNo, outletId, outletName: outletName(outletId), orderType: posConfig.orderType, time: order.ts, student: masked, items: p.lines.map((l) => ({ name: l.name, qty: l.qty })), note: 'PLEASE PREPARE ORDER' };
  const bill = { billNo, outletName: outletName(outletId), time: order.ts, student: masked, items: p.lines, subtotal: p.subtotal, discount: p.discount, appliedCombos: p.appliedCombos, ...(p.adjust ? { comp: p.comp ?? null, compValue: p.compValue ?? 0, cashierDiscount: p.cashierDiscount ?? 0, cashierPercent: p.adjust.percent ?? 0, cashierReason: p.adjust.reason ?? null } : {}), taxLabel: p.taxLabel, tax: p.tax, total: p.total, payment };
  store.addOrder({ ...order, orderId });
  store.addKot({ ...kot, orderId, status: 'new' });
  store.addAudit({ actor, action: 'order', student: masked, orderId, via, ...(p.adjust ? { adjust: p.adjust } : {}) });
  return { order, kot, bill };
}

// ---------- housekeeping ----------
// Run at the start of every ticket route (no timers). `now` can be passed in tests.
export function sweep(now = Date.now()) {
  let changed = false;
  for (const t of store.getState().tickets) {
    if (ACTIVE.includes(t.status) && Date.parse(t.expiresAt) <= now) { t.status = 'expired'; t.upi = null; changed = true; }
    // No history consent: cut the link to the student once the IST day is over (never while the ticket is still live).
    if (t.regNo && !t.historyConsent && !ACTIVE.includes(t.status) && istDay(t.createdAt) < istDay(now)) { t.regNo = null; changed = true; }
  }
  if (changed) store.save();
}

const commit = (t, actor, action) => { store.addAudit({ actor, action, ticket: t.id }); store.save(); };

// Any change to the items or price: new revision, UPI request voided, back to the counter step.
function reopen(t) {
  t.revision++;
  t.confirmedAt = null;
  t.upi = null;
  if (t.status === 'awaiting_payment') t.status = 'at_counter';
}
function applyEdit(t, pricing, actor, action) {
  t.items = pricing ? pricing.lines.map(({ itemId, qty }) => ({ itemId, qty })) : [];
  t.pricing = pricing;
  t.adjust = pricing?.adjust ?? null; // cashier adjustments follow the ticket; an edit that removes the free item drops it
  reopen(t);
  commit(t, actor, action);
}

// ---------- views ----------
const pricingView = (p) => p && {
  subtotal: p.subtotal, discount: p.discount, appliedCombos: p.appliedCombos, tax: p.tax, taxLabel: p.taxLabel, total: p.total,
  // Cashier adjustments (staff decisions): a complimentary item and a capped percentage discount, with the reason.
  comp: p.comp ?? null, compValue: p.compValue ?? 0, cashierDiscount: p.cashierDiscount ?? 0, cashierPercent: p.adjust?.percent ?? 0, cashierReason: p.adjust?.reason ?? null, notes: p.notes ?? [],
};
function baseView(t) {
  const kot = t.orderId ? store.getState().kots.find((k) => k.orderId === t.orderId) : null;
  return {
    id: t.id, outletId: t.outletId, outletName: outletName(t.outletId), status: t.status, revision: t.revision,
    items: t.pricing?.lines ?? [], pricing: pricingView(t.pricing),
    createdAt: t.createdAt, expiresAt: t.expiresAt, confirmedAt: t.confirmedAt,
    upi: t.upi ? { status: t.upi.status, amount: t.upi.amount } : null, // pending | declined
    token: t.token, orderStatus: kot?.status ?? null, bill: t.bill ?? null, source: 'simulated',
  };
}
export const studentView = baseView;
export function cashierView(t) {
  const v = baseView(t);
  if (t.status === 'paid') {
    const k = store.getState().kots.find((x) => x.orderId === t.orderId);
    if (k) { const { orderId, status, ...kot } = k; v.kot = kot; }
  }
  return v;
}

const wrongState = (t) => ({ error: t.status === 'paid' ? 'already-paid' : ['cancelled', 'expired'].includes(t.status) ? 'ticket-closed' : 'wrong-state', status: t.status });

// The only place a ticket becomes paid. Re-prices first, so stock or price changes since the confirm cannot slip through.
function settle(t, menu, method, actor) {
  if (t.status !== 'awaiting_payment') return wrongState(t);
  const student = store.getStudent(t.regNo);
  if (!student) return { error: 'student-not-found' };
  const p = priceCart({ menu, items: t.items, student, adjust: t.adjust });
  if (p.error || p.total !== t.pricing.total) {
    if (!p.error) { t.pricing = p; t.adjust = p.adjust ?? null; }
    reopen(t);
    commit(t, actor, 'ticket-reopened');
    return { error: 'ticket-changed', detail: p.error ?? 'price-changed' };
  }
  const { order, bill } = issueOrder({ student, outletId: t.outletId, pricing: t.pricing, method, actor, via: 'ticket' });
  t.status = 'paid';
  t.paidAt = order.ts;
  t.payment = order.payment;
  t.orderId = order.id;
  t.token = order.token;
  t.bill = bill;
  t.upi = method === 'upi' && t.upi ? { ...t.upi, status: 'paid' } : null;
  commit(t, actor, 'ticket-paid');
  return { ok: true };
}

// Called by the POS lookup after a verified one-time code: loads the student's live ticket for this outlet, if any.
export function attachTicket({ regNo, outletId, staffId }) {
  sweep();
  const t = store.getState().tickets
    .filter((x) => x.regNo === regNo && x.outletId === outletId && ACTIVE.includes(x.status))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0];
  if (!t) return null;
  if (t.status === 'open') t.status = 'at_counter';
  t.loadedBy = staffId;
  t.loadedAt = new Date().toISOString();
  commit(t, staffId, 'ticket-loaded');
  return t;
}

// ---------- routes ----------
export function registerTicketRoutes(app, { sessions, limitUse }) {
  const cashier = requireAuth('cashier');
  const outletStaff = requireAuth('cashier', 'merchant');

  // --- student side ---
  const mine = (req, res) => {
    sweep();
    const t = store.getTicket(String(req.params.id));
    if (!t || !t.regNo || t.regNo !== req.auth.sub) { res.status(404).json({ error: 'ticket-not-found' }); return null; } // never reveals other students' tickets
    return t;
  };
  const studentActor = (req) => maskRegNo(req.auth.sub);

  app.post('/api/student/tickets', requireStudent, ah(async (req, res) => {
    const regNo = req.auth.sub;
    if (limits.create.blocked(regNo)) return res.status(429).json({ error: 'too-many-requests' });
    limits.create.hit(regNo);
    const outletId = String(req.body?.outletId ?? '');
    const menu = await menuFor(outletId);
    if (!menu) return res.status(404).json({ error: 'outlet-not-found' });
    // From here on no await: the checks and the insert happen together.
    sweep();
    const student = store.getStudent(regNo);
    if (!student) return res.status(401).json({ error: 'not-signed-in' });
    const live = store.getState().tickets.filter((t) => t.regNo === student.regNo && ACTIVE.includes(t.status));
    const busy = live.find((t) => t.status !== 'open');
    if (busy) return res.status(409).json({ error: 'ticket-in-progress', ticketId: busy.id });
    const p = priceCart({ menu, items: req.body?.items, student });
    if (p.error) return res.status(422).json(p);
    for (const o of live) { o.status = 'cancelled'; o.cancelledBy = 'superseded'; } // a newer saved order replaces an unused one
    const now = Date.now();
    const t = {
      id: 'tkt-' + crypto.randomBytes(8).toString('hex'), regNo: student.regNo, historyConsent: !!student.consent.history,
      outletId, status: 'open', revision: 1, items: p.lines.map(({ itemId, qty }) => ({ itemId, qty })), pricing: p,
      createdAt: new Date(now).toISOString(), expiresAt: new Date(now + TICKET_TTL_MS).toISOString(),
      loadedBy: null, confirmedAt: null, upi: null, payment: null, orderId: null, token: null, bill: null,
    };
    store.addTicket(t);
    store.addAudit({ actor: studentActor(req), action: 'ticket-created', ticket: t.id });
    res.status(201).json({ ticket: studentView(t) });
  }));

  app.get('/api/student/tickets', requireStudent, (req, res) => {
    sweep();
    const list = store.getState().tickets.filter((t) => t.regNo && t.regNo === req.auth.sub)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, 20).map(studentView);
    res.json({ tickets: list });
  });

  app.get('/api/student/tickets/:id', requireStudent, (req, res) => {
    const t = mine(req, res); if (!t) return;
    res.json({ ticket: studentView(t) });
  });

  app.post('/api/student/tickets/:id/cancel', requireStudent, (req, res) => {
    const t = mine(req, res); if (!t) return;
    if (!ACTIVE.includes(t.status)) return res.status(409).json(wrongState(t));
    t.status = 'cancelled'; t.cancelledBy = 'student'; t.upi = null;
    commit(t, studentActor(req), 'ticket-cancelled');
    res.json({ ticket: studentView(t) });
  });

  // The student confirms they have the food. Only after the kitchen marked it ready; the merchant dashboard then shows it as collected.
  app.post('/api/student/tickets/:id/collected', requireStudent, (req, res) => {
    const t = mine(req, res); if (!t) return;
    if (t.status !== 'paid') return res.status(409).json(wrongState(t));
    const st = store.getState();
    const kot = st.kots.find((k) => k.orderId === t.orderId);
    if (!kot) return res.status(409).json({ error: 'wrong-state' });
    if (kot.status !== 'collected') {
      if (kot.status !== 'ready') return res.status(409).json({ error: 'not-ready' });
      kot.status = 'collected';
      const order = st.orders.find((o) => o.id === t.orderId); if (order) order.status = 'collected';
      commit(t, studentActor(req), 'order-collected');
    }
    res.json({ ticket: studentView(t) });
  });

  // Simulated UPI: the student taps Pay on the request the cashier sent. No real money moves.
  app.post('/api/student/tickets/:id/pay', requireStudent, ah(async (req, res) => {
    const first = mine(req, res); if (!first) return;
    const menu = await menuFor(first.outletId);
    const t = mine(req, res); if (!t) return;             // look again after the await
    if (t.status !== 'awaiting_payment') return res.status(409).json(wrongState(t));
    if (t.upi?.status !== 'pending') return res.status(409).json({ error: 'no-pending-request' });
    const r = settle(t, menu, 'upi', studentActor(req));
    if (r.error) return res.status(409).json({ ...r, ticket: studentView(t) });
    res.json({ ticket: studentView(t) });
  }));

  app.post('/api/student/tickets/:id/decline-upi', requireStudent, (req, res) => {
    const t = mine(req, res); if (!t) return;
    if (t.status !== 'awaiting_payment') return res.status(409).json(wrongState(t));
    if (t.upi?.status !== 'pending') return res.status(409).json({ error: 'no-pending-request' });
    t.upi = { ...t.upi, status: 'declined' };
    commit(t, studentActor(req), 'ticket-upi-declined');
    res.json({ ticket: studentView(t) });
  });

  // --- cashier side: always through the POS session created by a verified lookup ---
  const session = (req, res) => {
    const s = sessions.get(String(req.body?.sessionId ?? req.query?.sessionId ?? ''));
    if (!s || s.exp < Date.now() || s.staffId !== req.auth.sub) { res.status(403).json({ error: 'session-invalid' }); return null; }
    return s;
  };
  const ticketOf = (s, res) => {
    sweep();
    const t = s.ticketId ? store.getTicket(s.ticketId) : null;
    if (!t || t.outletId !== s.outletId) { res.status(404).json({ error: 'no-ticket' }); return null; }
    return t;
  };

  app.get('/api/pos/ticket', cashier, (req, res) => { // the POS polls this while it waits for the student
    const s = session(req, res); if (!s) return;
    const t = ticketOf(s, res); if (!t) return;
    res.json({ ticket: cashierView(t) });
  });

  app.post('/api/pos/ticket/items', cashier, limitUse, ah(async (req, res) => {
    const s = session(req, res); if (!s) return;
    const menu = await menuFor(s.outletId);
    const t = ticketOf(s, res); if (!t) return;
    if (!EDITABLE.includes(t.status)) return res.status(409).json(wrongState(t));
    const p = priceCart({ menu, items: req.body?.items, student: store.getStudent(t.regNo), adjust: t.adjust });
    if (p.error) return res.status(422).json(p);
    applyEdit(t, p, req.auth.sub, 'ticket-edited');
    res.json({ ticket: cashierView(t) });
  }));

  // Out of stock / machine broke: removes the item from this ticket and marks it unavailable for this outlet.
  app.post('/api/pos/ticket/out-of-stock', cashier, limitUse, ah(async (req, res) => {
    const s = session(req, res); if (!s) return;
    const itemId = String(req.body?.itemId ?? '');
    const base = (await getMenu(s.outletId))?.data;
    if (!base || !base.items.some((i) => i.id === itemId)) return res.status(404).json({ error: 'item-not-found' });
    const t = ticketOf(s, res); if (!t) return;
    if (!EDITABLE.includes(t.status)) return res.status(409).json(wrongState(t));
    store.setOutOfStock(s.outletId, itemId, req.auth.sub);
    store.addAudit({ actor: req.auth.sub, action: 'out-of-stock', item: itemId });
    const remaining = t.items.filter((i) => i.itemId !== itemId);
    if (remaining.length === t.items.length) return res.json({ ticket: cashierView(t), removed: false });
    let p = null;
    if (remaining.length) {
      p = priceCart({ menu: applyOverrides(s.outletId, base), items: remaining, student: store.getStudent(t.regNo), adjust: t.adjust });
      if (p.error) return res.status(422).json({ ...p, outOfStockSet: true });
    }
    applyEdit(t, p, req.auth.sub, 'ticket-out-of-stock'); // p is null when nothing is left; the cashier adds items or cancels
    res.json({ ticket: cashierView(t), removed: true });
  }));

  // Cashier adjustments on the loaded ticket: one complimentary item (birthday only) and/or a capped percentage discount with a reason.
  // Body: { sessionId, comp?: itemId | null, percent?: whole number | null, reason?: id }. A field left out keeps its current value; null or 0 removes it.
  // Like any edit, this voids a UPI request and needs a new confirm.
  app.post('/api/pos/ticket/adjust', cashier, limitUse, ah(async (req, res) => {
    const s = session(req, res); if (!s) return;
    const b = req.body || {};
    if ((b.comp != null && typeof b.comp !== 'string') || (b.percent != null && typeof b.percent !== 'number') || (b.reason != null && typeof b.reason !== 'string')) return res.status(400).json({ error: 'adjust-invalid' });
    const menu = await menuFor(s.outletId);
    const t = ticketOf(s, res); if (!t) return;
    if (!EDITABLE.includes(t.status)) return res.status(409).json(wrongState(t));
    if (!t.items.length) return res.status(409).json({ error: 'ticket-empty' });
    const cur = t.adjust || {};
    const next = {
      comp: 'comp' in b ? b.comp || null : cur.comp ?? null,
      percent: 'percent' in b ? b.percent || null : cur.percent ?? null,
      reason: 'reason' in b ? b.reason : cur.reason,
    };
    if (!next.percent) next.reason = undefined;
    const p = priceCart({ menu, items: t.items, student: store.getStudent(t.regNo), adjust: next, strictAdjust: true });
    if (p.error) return res.status(422).json(p);
    store.addAudit({ actor: req.auth.sub, action: 'ticket-adjust', ticket: t.id, adjust: p.adjust ?? null });
    applyEdit(t, p, req.auth.sub, 'ticket-adjusted');
    res.json({ ticket: cashierView(t) });
  }));

  app.post('/api/pos/ticket/confirm', cashier, limitUse, ah(async (req, res) => {
    const s = session(req, res); if (!s) return;
    const menu = await menuFor(s.outletId);
    const t = ticketOf(s, res); if (!t) return;
    if (t.status !== 'at_counter') return res.status(409).json(wrongState(t));
    if (!t.items.length) return res.status(409).json({ error: 'ticket-empty' });
    if (Number(req.body?.revision) !== t.revision) return res.status(409).json({ error: 'revision-changed', ticket: cashierView(t) });
    const p = priceCart({ menu, items: t.items, student: store.getStudent(t.regNo), adjust: t.adjust });
    if (p.error) return res.status(422).json(p);
    if (p.total !== t.pricing.total) { applyEdit(t, p, req.auth.sub, 'ticket-repriced'); return res.status(409).json({ error: 'price-changed', ticket: cashierView(t) }); }
    t.status = 'awaiting_payment';
    t.confirmedAt = new Date().toISOString();
    t.upi = null;
    commit(t, req.auth.sub, 'ticket-confirmed');
    res.json({ ticket: cashierView(t) });
  }));

  app.post('/api/pos/ticket/payment', cashier, limitUse, ah(async (req, res) => {
    const method = ['cash', 'upi'].includes(req.body?.method) ? req.body.method : null;
    if (!method) return res.status(400).json({ error: 'payment-invalid' });
    const s = session(req, res); if (!s) return;
    const menu = await menuFor(s.outletId);
    const t = ticketOf(s, res); if (!t) return;
    if (t.status !== 'awaiting_payment') return res.status(409).json(wrongState(t));
    if (Number(req.body?.revision) !== t.revision) return res.status(409).json({ error: 'revision-changed', ticket: cashierView(t) });
    if (method === 'upi') { // send (or resend) the payment request to the student's app
      if (t.upi?.status !== 'pending') {
        t.upi = { status: 'pending', amount: t.pricing.total, revision: t.revision, requestedAt: new Date().toISOString() };
        commit(t, req.auth.sub, 'ticket-upi-requested');
      }
      return res.json({ ticket: cashierView(t) });
    }
    const r = settle(t, menu, 'cash', req.auth.sub); // cash also cancels any open UPI request
    if (r.error) return res.status(409).json({ ...r, ticket: cashierView(t) });
    res.json({ ticket: cashierView(t) });
  }));

  app.post('/api/pos/ticket/cancel', cashier, limitUse, (req, res) => {
    const s = session(req, res); if (!s) return;
    const t = ticketOf(s, res); if (!t) return;
    if (!ACTIVE.includes(t.status)) return res.status(409).json(wrongState(t));
    t.status = 'cancelled'; t.cancelledBy = 'cashier'; t.upi = null;
    commit(t, req.auth.sub, 'ticket-cancelled');
    res.json({ ticket: cashierView(t) });
  });

  // --- out-of-stock marks for the staff member's own outlet (outlet comes from the token) ---
  app.get('/api/availability', outletStaff, ah(async (req, res) => {
    const base = (await getMenu(req.auth.outletId))?.data;
    if (!base) return res.status(404).json({ error: 'outlet-not-found' });
    const off = new Set(store.outOfStock(req.auth.outletId).map((o) => o.itemId));
    const items = applyOverrides(req.auth.outletId, base).items;
    res.json({ outletId: req.auth.outletId, items: items.map((i) => ({ itemId: i.id, name: i.name, category: i.category, available: i.available, outOfStock: off.has(i.id) })) });
  }));

  app.post('/api/availability', outletStaff, limitUse, ah(async (req, res) => {
    const itemId = String(req.body?.itemId ?? '');
    const available = req.body?.available;
    if (typeof available !== 'boolean') return res.status(400).json({ error: 'available-invalid' });
    const base = (await getMenu(req.auth.outletId))?.data;
    const item = base?.items.find((i) => i.id === itemId);
    if (!item) return res.status(404).json({ error: 'item-not-found' });
    if (!available) store.setOutOfStock(req.auth.outletId, itemId, req.auth.sub);
    else if (item.available) store.clearOutOfStock(req.auth.outletId, itemId);
    else store.setSwitchedOn(req.auth.outletId, itemId, req.auth.sub);
    store.addAudit({ actor: req.auth.sub, action: available ? 'back-in-stock' : 'out-of-stock', item: itemId });
    res.json({ itemId, outOfStock: !available, available });
  }));
}

// For tests only.
export const testHooks = { reset: () => { limits = makeLimits(); } };