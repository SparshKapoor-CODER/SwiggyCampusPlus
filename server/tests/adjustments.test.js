// Cashier adjustments: complimentary birthday item and capped percentage discount (pos.js priceCart).
process.env.CAMPUS_NO_PERSIST = '1';
import test from 'node:test';
import assert from 'node:assert/strict';
const { priceCart, birthdayNear } = await import('../src/pos.js');
const { posConfig } = await import('../src/config/pos.js');

const NOW = new Date('2026-12-12T06:30:00Z'); // 12 Dec 2026, IST noon
const menu = {
  items: [
    { id: 'a', name: 'Samosa', price: 20, diet: 'veg', available: true },
    { id: 'b', name: 'Masala Chai', price: 15, diet: 'veg', available: true },
    { id: 'c', name: 'Big Platter', price: 450, diet: 'veg', available: true },
  ],
  combos: [{ name: 'Chai + Samosa', itemIds: ['a', 'b'], discount: 5 }],
};
const student = (over = {}) => ({ regNo: 'X', diet: 'veg', birthday: '2005-12-12', consent: { personalisation: true, birthday: true, history: false }, ...over });
const cart = (...ids) => ids.map((itemId) => ({ itemId, qty: 1 }));
const tax = (n) => Math.round(n * posConfig.illustrativeTaxRate);

test('no adjust: result is unchanged and has no adjustment fields', () => {
  const p = priceCart({ menu, items: cart('a', 'b'), student: student(), now: NOW });
  assert.equal(p.subtotal, 35); assert.equal(p.discount, 5); assert.equal(p.total, 30 + tax(30));
  assert.ok(!('adjust' in p) && !('cashierDiscount' in p));
});
test('birthdayNear: needs both consents and a date within the window (year wrap included)', () => {
  assert.ok(birthdayNear(student(), NOW));
  assert.ok(birthdayNear(student({ birthday: '2005-12-09' }), NOW));      // 3 days ago
  assert.ok(!birthdayNear(student({ birthday: '2005-12-08' }), NOW));     // 4 days ago
  assert.ok(birthdayNear(student({ birthday: '2005-01-01' }), new Date('2026-12-30T06:30:00Z'))); // wraps into next year
  assert.ok(!birthdayNear(student({ consent: { personalisation: true, birthday: false } }), NOW));
  assert.ok(!birthdayNear(student({ consent: { personalisation: false, birthday: true } }), NOW));
  assert.ok(!birthdayNear(student({ birthday: null }), NOW));
});
test('complimentary item: one unit is free, tax is on the reduced amount', () => {
  const p = priceCart({ menu, items: [{ itemId: 'a', qty: 2 }, { itemId: 'b', qty: 1 }], student: student(), adjust: { comp: 'a' }, strictAdjust: true, now: NOW });
  assert.equal(p.compValue, 20); assert.deepEqual(p.comp, { itemId: 'a', name: 'Samosa', price: 20 });
  assert.equal(p.subtotal, 55); // 2 x 20 + 15
  assert.equal(p.total, 55 - 5 - 20 + tax(55 - 5 - 20));
  assert.deepEqual(p.adjust, { comp: 'a' });
});
test('complimentary item is refused when not allowed (strict) and dropped with a note when re-pricing', () => {
  const noBday = student({ birthday: '2005-06-01' });
  assert.equal(priceCart({ menu, items: cart('a'), student: noBday, adjust: { comp: 'a' }, strictAdjust: true, now: NOW }).error, 'comp-not-eligible');
  assert.equal(priceCart({ menu, items: cart('a'), student: student(), adjust: { comp: 'b' }, strictAdjust: true, now: NOW }).error, 'comp-item-not-in-cart');
  assert.equal(priceCart({ menu, items: cart('c'), student: student(), adjust: { comp: 'c' }, strictAdjust: true, now: NOW }).error, 'comp-too-expensive');
  const lenient = priceCart({ menu, items: cart('a'), student: noBday, adjust: { comp: 'a' }, now: NOW });
  assert.ok(!lenient.error); assert.equal(lenient.compValue, 0); assert.equal(lenient.total, 20 + tax(20)); assert.equal(lenient.notes.length, 1);
});
test('percent discount: on the cart after combo offers, rounded, with a reason', () => {
  const p = priceCart({ menu, items: cart('a', 'b'), student: student({ birthday: null }), adjust: { percent: 10, reason: 'small-order' }, now: NOW });
  assert.equal(p.cashierDiscount, Math.round(30 * 0.1)); // 35 - 5 combo = 30
  assert.equal(p.total, 30 - 3 + tax(27));
  assert.deepEqual(p.adjust, { percent: 10, reason: 'small-order' });
});
test('percent discount: cap, whole numbers and a known reason are enforced', () => {
  const run = (adjust) => priceCart({ menu, items: cart('a'), student: student(), adjust, now: NOW }).error;
  assert.equal(run({ percent: 21, reason: 'other' }), 'discount-invalid');
  assert.equal(run({ percent: 5.5, reason: 'other' }), 'discount-invalid');
  assert.equal(run({ percent: -5, reason: 'other' }), 'discount-invalid');
  assert.equal(run({ percent: 10 }), 'discount-reason-invalid');
  assert.equal(run({ percent: 10, reason: 'because' }), 'discount-reason-invalid');
  assert.equal(run({ percent: 20, reason: 'other' }), undefined);
});
test('complimentary item and percent stack: free item first, then the percent', () => {
  const p = priceCart({ menu, items: [{ itemId: 'a', qty: 2 }], student: student(), adjust: { comp: 'a', percent: 20, reason: 'small-order' }, strictAdjust: true, now: NOW });
  assert.equal(p.subtotal, 40); assert.equal(p.compValue, 20); assert.equal(p.cashierDiscount, 4);
  assert.equal(p.total, 16 + tax(16));
});
test('the discount can never push the total below zero', () => {
  const p = priceCart({ menu, items: cart('a'), student: student(), adjust: { comp: 'a', percent: 20, reason: 'other' }, strictAdjust: true, now: NOW });
  assert.equal(p.total, 0);
});
