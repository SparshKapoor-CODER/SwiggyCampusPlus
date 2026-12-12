// Phase G tests: planner (parse + package) and booking rules. Pure functions only, no server or database.
import test from 'node:test';
import assert from 'node:assert/strict';
import { parseRules, parseWhen, buildPackage, courseOf } from '../src/planner.js';
import { resolveRequest, packageFor, decide, cancel, makeBooking, openCount } from '../src/bookings.js';

const NOW = new Date('2026-12-12T06:30:00Z'); // 12:00 pm IST, Saturday
const it = (id, name, category, price, diet = 'veg', tags = []) => ({ id, name, category, price, diet, available: true, tags });
const menu = { items: [
  it('s1', 'Samosa', 'Snacks', 20), it('s2', 'Veg Sandwich', 'Snacks', 60), it('s3', 'Egg Roll', 'Snacks', 70, 'eggetarian'), it('s4', 'Chicken Momos', 'Snacks', 120, 'non-veg'),
  it('m1', 'Veg Fried Rice', 'Meals', 110, 'veg', ['meal']), it('m2', 'Paneer Thali', 'Meals', 160, 'veg', ['meal']), it('m3', 'Chicken Biryani', 'Meals', 190, 'non-veg', ['meal']),
  it('d1', 'Masala Chai', 'Beverages', 15), it('d2', 'Cold Coffee', 'Beverages', 80),
  it('t1', 'Brownie', 'Desserts', 90, 'eggetarian', ['dessert']), it('t2', 'Gulab Jamun', 'Desserts', 50, 'veg', ['dessert']),
], combos: [] };
const outlets = [{ id: 'bistro', name: 'Bistro' }, { id: 'ab', name: "AB's Dakshin" }, { id: 'closed', name: 'Closed Cafe', acceptsCelebrations: false }];
const student = { regNo: '24BAI10017', diet: 'eggetarian', primaryOutlet: 'bistro', consent: { personalisation: true } };
const base = { menu, guests: 10, budget: 5000, diet: 'veg', now: NOW };

test('rules parser reads the example prompt', () => {
  const { values } = parseRules('Birthday for 10 friends at Bistro, budget Rs 3000, vegetarian, basic decoration', { outlets, now: NOW });
  assert.deepEqual(values, { guests: 10, budget: 3000, diet: 'veg', occasion: 'birthday', decoration: true, outletId: 'bistro' });
});
test('parser: non-veg, 3k, negations, apostrophe in outlet name', () => {
  const r = parseRules("farewell for 12 people at ABs Dakshin 3k non veg no cake without decoration", { outlets, now: NOW }).values;
  assert.equal(r.diet, 'non-veg'); assert.equal(r.budget, 3000); assert.equal(r.cake, false); assert.equal(r.decoration, false);
  assert.equal(r.occasion, 'farewell'); assert.equal(r.guests, 12); assert.equal(r.outletId, 'ab');
});
test('parseWhen: tomorrow 7 pm, weekday, date, default time', () => {
  assert.equal(parseWhen('tomorrow at 7 pm', NOW).startsAt, '2026-12-13T19:00:00+05:30');
  assert.equal(parseWhen('on friday 8:30pm', NOW).startsAt, '2026-12-18T20:30:00+05:30');
  assert.equal(parseWhen('on 20 dec', NOW).startsAt, '2026-12-20T19:00:00+05:30');
  assert.equal(parseWhen('on 20 dec', NOW).assumed.length, 1);
  assert.equal(parseWhen('on 12 am tomorrow', NOW).startsAt, '2026-12-13T00:00:00+05:30');
  assert.equal(parseWhen('no date here', NOW).startsAt, null);
});

test('package: veg group never gets egg or non-veg items; eggetarian never non-veg', () => {
  const veg = buildPackage({ ...base, diet: 'veg' });
  assert.ok(veg.lines.every((l) => menu.items.find((i) => i.id === l.itemId).diet === 'veg'));
  const egg = buildPackage({ ...base, diet: 'eggetarian' });
  assert.ok(egg.lines.every((l) => menu.items.find((i) => i.id === l.itemId).diet !== 'non-veg'));
});
test('package: prices come from the menu and the maths adds up', () => {
  const p = buildPackage(base);
  for (const l of p.lines) assert.equal(l.unitPrice, menu.items.find((i) => i.id === l.itemId).price);
  assert.equal(p.foodSubtotal, p.lines.reduce((s, l) => s + l.amount, 0));
  assert.equal(p.total, p.foodSubtotal - p.discount + p.addons.reduce((s, a) => s + a.amount, 0));
  assert.equal(p.perPerson, Math.ceil(p.total / 10));
  assert.ok(p.deposit >= p.total * 0.2 && p.deposit % 10 === 0);
  assert.ok(p.fits);
});
test('package: a tighter budget drops courses and still fits when it can', () => {
  const rich = buildPackage({ ...base, budget: 5000 });
  const tight = buildPackage({ ...base, budget: 1800 });
  assert.ok(tight.fits && tight.total <= 1800 && tight.total < rich.total);
  assert.ok(tight.notes.length > 0);
});
test('package: impossible budget returns the closest option, labelled', () => {
  const p = buildPackage({ ...base, budget: 100 });
  assert.equal(p.fits, false);
  assert.ok(p.shortfall > 0 && p.total === 100 + p.shortfall);
  assert.ok(p.notes.some((n) => n.includes('closest option')));
});
test('package: same input gives the same output (deterministic)', () => {
  assert.deepEqual(buildPackage(base), buildPackage(base));
});
test('offers: advance 5%, group 3%, weekday 2%, capped at 10%; birthday dessert is free', () => {
  const p = buildPackage({ ...base, occasion: 'birthday', startsAt: '2026-12-16T19:00:00+05:30' }); // Wednesday, 4 days ahead
  assert.equal(p.discountPercent, 10);
  assert.equal(p.discount, Math.round(p.foodSubtotal * 0.1));
  const free = p.lines.filter((l) => l.free);
  assert.equal(free.length, 1); assert.equal(free[0].amount, 0);
  const soon = buildPackage({ ...base, startsAt: '2026-12-13T19:00:00+05:30', guests: 6 }); // Sunday, 31 h ahead, 6 guests
  assert.equal(soon.discountPercent, 0);
});
test('decoration is free at Rs 3000 of food, otherwise priced; cake is priced', () => {
  const big = buildPackage({ ...base, guests: 15, diet: 'non-veg', budget: 20000, decoration: true, cake: true });
  assert.ok(big.foodSubtotal >= 3000);
  assert.equal(big.addons.find((a) => a.id === 'decoration').amount, 0);
  assert.equal(big.addons.find((a) => a.id === 'cake').amount, 600);
  const small = buildPackage({ ...base, guests: 4, budget: 20000, decoration: true });
  assert.ok(small.foodSubtotal < 3000);
  assert.equal(small.addons[0].amount, 500);
});
test('courseOf sorts the menu into courses', () => {
  assert.deepEqual(menu.items.map(courseOf), ['starter', 'starter', 'starter', 'starter', 'main', 'main', 'main', 'drink', 'drink', 'dessert', 'dessert']);
});

test('resolveRequest: explicit fields beat text, defaults are labelled, rules enforced', async () => {
  const noLlm = async () => null;
  const r = await resolveRequest({ text: 'birthday for 8 friends at Bistro tomorrow 7pm vegetarian', guests: 10 }, { student, outlets, now: NOW, llm: noLlm });
  assert.equal(r.req.guests, 10); assert.equal(r.req.occasion, 'birthday'); assert.equal(r.req.diet, 'veg');
  assert.equal(r.req.budget, 2500); assert.ok(r.assumed.some((a) => a.includes('No budget')));
  const bad = async (b) => (await resolveRequest(b, { student, outlets, now: NOW, llm: noLlm })).fail?.body.error;
  assert.equal(await bad({ occasion: 'wedding', guests: 6 }), 'occasion-invalid');
  assert.equal(await bad({}), 'guests-required');
  assert.equal(await bad({ guests: 3 }), 'guests-invalid');
  assert.equal(await bad({ guests: 16 }), 'guests-invalid');
  assert.equal(await bad({ guests: 6, budget: -5 }), 'party-budget-invalid');
  assert.equal(await bad({ guests: 6, diet: 'vegan' }), 'diet-invalid');
  assert.equal(await bad({ guests: 6, outletId: 'closed' }), 'outlet-no-celebrations');
  assert.equal(await bad({ guests: 6, outletId: 'nope' }), 'outlet-not-found');
  assert.equal(await bad({ guests: 6, startsAt: 'soon' }), 'time-invalid');
  assert.equal(await bad({ guests: 6, startsAt: '2026-12-12T16:00:00+05:30' }), 'too-soon');
  assert.equal(await bad({ guests: 6, startsAt: '2027-03-01T19:00:00+05:30' }), 'too-far');
});
test('resolveRequest: without personalisation consent the profile is not used', async () => {
  const r = await resolveRequest({ guests: 6 }, { student: { ...student, consent: { personalisation: false } }, outlets, now: NOW });
  assert.equal(r.req.diet, 'veg');
});
test('packageFor refuses an unknown outlet menu', () => {
  assert.equal(packageFor({ outletId: 'x' }, { bistro: menu }, NOW).fail.status, 404);
});

test('booking lifecycle: pending -> accept; decline refunds; cancel only while pending; no decision twice', () => {
  const pkg = buildPackage({ ...base, startsAt: '2026-12-20T19:00:00+05:30' });
  const mk = (id) => makeBooking({ student, req: { outletId: 'bistro', occasion: 'small-party', guests: 10, budget: 5000, diet: 'veg', startsAt: '2026-12-20T13:30:00.000Z', decoration: false, cake: false }, pkg, now: NOW, id });
  const a = mk('a');
  assert.equal(a.status, 'pending'); assert.equal(a.deposit.status, 'paid-simulated');
  assert.equal(decide(a, 'maybe').fail.body.error, 'decision-invalid');
  assert.ok(decide(a, 'accept', { by: 'merchant-bistro', now: NOW }).ok);
  assert.equal(a.status, 'accepted');
  assert.equal(decide(a, 'decline').fail.body.error, 'booking-not-pending');
  assert.equal(cancel(a).fail.body.error, 'booking-closed');
  const d = mk('d'); decide(d, 'decline', { by: 'm', note: ' sorry, closed that day ', now: NOW });
  assert.equal(d.status, 'declined'); assert.equal(d.deposit.status, 'refunded-simulated'); assert.equal(d.note, 'sorry, closed that day');
  const c = mk('c'); assert.ok(cancel(c, NOW).ok); assert.equal(c.deposit.status, 'refunded-simulated');
  const past = mk('p'); past.startsAt = '2026-12-01T10:00:00.000Z';
  assert.equal(decide(past, 'accept', { now: NOW }).fail.body.error, 'booking-expired');
  assert.equal(openCount([a, d, c, past], student.regNo, NOW), 1);
});
