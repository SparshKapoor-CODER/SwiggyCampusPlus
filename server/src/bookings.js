// Celebration booking rules, as pure functions (no store, no Express), so they can be tested alone.
// The AI proposes, the restaurant confirms: a booking starts as `pending`; the merchant accepts or declines.
// The student never sends prices. The server rebuilds the package from the menu and compares totals (409 package-changed).
import { celebrations as C } from './config/celebrations.js';
import { parseRequest, buildPackage } from './planner.js';

const DIETS = ['veg', 'eggetarian', 'non-veg'];
export const OPEN = ['pending', 'accepted'];
const fail = (status, error, extra = {}) => ({ fail: { status, body: { error, ...extra } } });

// An outlet takes celebrations unless its seed data says no. (Field name is a guess: acceptsCelebrations or celebrations.)
export const acceptsCelebrations = (o) => (o.acceptsCelebrations ?? o.celebrations ?? true) !== false;
export const celebrationOutlets = (outlets) => outlets.filter(acceptsCelebrations);

// Explicit fields beat the typed text, which beats the defaults. Returns { req, assumed, source } or { fail }.
export async function resolveRequest(body, { student, outlets, now = new Date(), llm } = {}) {
  const b = body && typeof body === 'object' ? body : {};
  const list = celebrationOutlets(outlets);
  const text = typeof b.text === 'string' ? b.text.slice(0, 500) : '';
  const parsed = text ? await parseRequest(text, { outlets: list, now, ...(llm ? { llm } : {}) }) : { values: {}, assumed: [], source: 'rules' };
  const pick = (k) => (b[k] !== undefined && b[k] !== null && b[k] !== '' ? b[k] : parsed.values[k]);
  const assumed = [...parsed.assumed];
  const personal = !!student?.consent?.personalisation;

  let outletId = pick('outletId');
  if (outletId === undefined) outletId = (personal && list.some((o) => o.id === student.primaryOutlet) ? student.primaryOutlet : list[0]?.id);
  const outlet = outlets.find((o) => o.id === outletId);
  if (!outlet) return fail(404, 'outlet-not-found');
  if (!acceptsCelebrations(outlet)) return fail(409, 'outlet-no-celebrations');

  const occasion = pick('occasion') ?? 'small-party';
  if (!C.occasions.some((o) => o.id === occasion)) return fail(400, 'occasion-invalid');

  const guests = pick('guests');
  if (guests === undefined) return fail(422, 'guests-required');
  if (!Number.isInteger(guests) || guests < C.guests.min || guests > C.guests.max) return fail(400, 'guests-invalid', { min: C.guests.min, max: C.guests.max });

  let budget = pick('budget');
  if (budget === undefined) { budget = guests * C.defaultPerPerson; assumed.push(`No budget given: assumed Rs ${budget} (Rs ${C.defaultPerPerson} a head).`); }
  if (!Number.isFinite(budget) || budget <= 0 || budget > C.maxBudget) return fail(400, 'party-budget-invalid');
  budget = Math.round(budget);

  let diet = pick('diet');
  if (diet === undefined) { diet = personal && DIETS.includes(student.diet) ? student.diet : 'veg'; assumed.push(`Diet not stated: planned for ${diet}.`); }
  if (!DIETS.includes(diet)) return fail(400, 'diet-invalid');

  let startsAt = pick('startsAt') ?? null;
  if (startsAt !== null) {
    const t = typeof startsAt === 'string' ? new Date(startsAt) : null;
    if (!t || Number.isNaN(t.getTime())) return fail(400, 'time-invalid');
    if (t - now < C.minLeadHours * 3600_000) return fail(422, 'too-soon', { minLeadHours: C.minLeadHours });
    if (t - now > C.maxAdvanceDays * 86400_000) return fail(422, 'too-far', { maxAdvanceDays: C.maxAdvanceDays });
    startsAt = t.toISOString();
  }
  return { req: { outletId, occasion, guests, budget, diet, startsAt, decoration: pick('decoration') === true, cake: pick('cake') === true }, assumed, source: parsed.source };
}

// Package from the real menu file of the outlet (today's out-of-stock marks are ignored: the booking is for later and the cafe confirms).
export function packageFor(req, menus, now = new Date()) {
  const menu = menus[req.outletId];
  if (!menu) return fail(404, 'outlet-not-found');
  const pkg = buildPackage({ menu, ...req, now });
  return pkg.error ? fail(422, pkg.error) : { pkg };
}

export const openCount = (bookings, regNo, now = new Date()) =>
  bookings.filter((b) => b.regNo === regNo && OPEN.includes(b.status) && new Date(b.startsAt) > now).length;

export function makeBooking({ student, req, pkg, now = new Date(), id }) {
  return {
    id, regNo: student.regNo, outletId: req.outletId, status: 'pending', occasion: req.occasion, guests: req.guests, budget: req.budget,
    diet: req.diet, startsAt: req.startsAt, decoration: req.decoration, cake: req.cake, package: pkg, total: pkg.total,
    deposit: { amount: pkg.deposit, status: 'paid-simulated' }, createdAt: now.toISOString(), decidedAt: null, decidedBy: null, note: null,
  };
}

// Merchant decision. Only a pending booking can be decided; accepting a booking whose start time has passed is refused.
export function decide(b, decision, { by, note, now = new Date() } = {}) {
  if (!['accept', 'decline'].includes(decision)) return fail(400, 'decision-invalid');
  if (b.status !== 'pending') return fail(409, 'booking-not-pending');
  if (decision === 'accept' && new Date(b.startsAt) < now) return fail(409, 'booking-expired');
  b.status = decision === 'accept' ? 'accepted' : 'declined';
  if (b.status === 'declined') b.deposit.status = 'refunded-simulated';
  b.decidedAt = now.toISOString(); b.decidedBy = by;
  b.note = typeof note === 'string' && note.trim() ? note.trim().slice(0, 140) : null;
  return { ok: true };
}

// Student cancel: pending only (an accepted booking is changed with the cafe). The deposit is refunded (simulated).
export function cancel(b, now = new Date()) {
  if (b.status !== 'pending') return fail(409, 'booking-closed');
  b.status = 'cancelled'; b.deposit.status = 'refunded-simulated'; b.decidedAt = now.toISOString(); b.decidedBy = 'student';
  return { ok: true };
}

export const studentView = (b, outletName) => ({
  id: b.id, status: b.status, outletName, occasion: b.occasion, guests: b.guests, startsAt: b.startsAt, diet: b.diet,
  total: b.total, deposit: b.deposit, lines: b.package.lines, addons: b.package.addons, offers: b.package.offers, note: b.note, createdAt: b.createdAt,
});
