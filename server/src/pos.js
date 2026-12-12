// Cart pricing. FAIRNESS RULE: price comes only from the outlet menu and outlet-defined combo discounts.
// The client never sends prices, and nothing here depends on who the student is except the diet hard filter
// and the birthday check for a complimentary item.
// CASHIER ADJUSTMENTS (optional `adjust`): one complimentary item for a birthday, and a capped percentage discount with a reason.
// They are chosen by staff, never computed from a student's profile, and are returned in the result so the ticket, app and bill show them.
import { dietAllows } from './combos.js';
import { posConfig } from './config/pos.js';
import { adjustments as A } from './config/adjustments.js';

const IST = 'Asia/Kolkata';
const istDate = (d) => new Intl.DateTimeFormat('en-CA', { timeZone: IST }).format(d);

// A complimentary item needs: personalisation on, birthday sharing on, and today within the window around the birthday (IST).
export function birthdayNear(student, now = new Date(), windowDays = A.birthdayWindowDays) {
  if (!student?.consent?.personalisation || !student.consent.birthday || typeof student.birthday !== 'string') return false;
  const today = istDate(now);
  const year = Number(today.slice(0, 4));
  const md = student.birthday.slice(5);
  const t0 = Date.parse(`${today}T00:00:00Z`);
  for (const y of [year - 1, year, year + 1]) {
    const d = Date.parse(`${y}-${md}T00:00:00Z`);
    if (!Number.isNaN(d) && Math.abs(d - t0) <= windowDays * 86400_000) return true;
  }
  return false;
}

// adjust = { comp: itemId | null, percent: whole number | null, reason: id }.
// strictAdjust true (cashier asked for it just now): a complimentary item that is not allowed is an error.
// strictAdjust false (re-pricing a stored ticket): a complimentary item that no longer applies is dropped and noted. A bad percent is always an error.
export function priceCart({ menu, items, student, adjust = null, strictAdjust = false, now = new Date() }) {
  if (!Array.isArray(items) || items.length === 0 || items.length > 30) return { error: 'cart-invalid' };
  const qty = new Map();
  for (const it of items) {
    const q = Number(it?.qty);
    if (typeof it?.itemId !== 'string' || !Number.isInteger(q) || q < 1 || q > 20) return { error: 'cart-invalid' };
    qty.set(it.itemId, (qty.get(it.itemId) || 0) + q);
  }
  const byId = new Map(menu.items.map((i) => [i.id, i]));
  const lines = [];
  for (const [itemId, q] of qty) {
    const m = byId.get(itemId);
    if (!m) return { error: 'item-not-on-this-menu', itemId };
    if (!m.available) return { error: 'item-unavailable', itemId };
    // Diet is declared, never inferred, and is a hard filter when the student consented to personalisation.
    if (student?.consent.personalisation && !dietAllows(student.diet, m.diet)) return { error: 'diet-mismatch', itemId };
    lines.push({ itemId, name: m.name, price: m.price, qty: q, amount: m.price * q });
  }
  // Outlet-defined combo discounts, applied greedily (largest first), each item unit used once.
  const left = new Map(qty);
  let discount = 0;
  const appliedCombos = [];
  for (const c of [...menu.combos].sort((a, b) => b.discount - a.discount)) {
    while (c.itemIds.every((id) => (left.get(id) || 0) >= 1)) {
      c.itemIds.forEach((id) => left.set(id, left.get(id) - 1));
      discount += c.discount;
      appliedCombos.push({ name: c.name, discount: c.discount });
    }
  }
  const subtotal = lines.reduce((s, l) => s + l.amount, 0);

  // ----- cashier adjustments -----
  const eff = {};
  const notes = [];
  let comp = null, compValue = 0;
  if (adjust?.comp) {
    const line = lines.find((l) => l.itemId === adjust.comp);
    const why = !birthdayNear(student, now) ? 'comp-not-eligible' : !line ? 'comp-item-not-in-cart' : line.price > A.maxComplimentaryValue ? 'comp-too-expensive' : null;
    if (why && strictAdjust) return { error: why, itemId: adjust.comp, max: A.maxComplimentaryValue };
    if (why) notes.push('The complimentary item was removed because it no longer applies.');
    else { comp = { itemId: line.itemId, name: line.name, price: line.price }; compValue = line.price; eff.comp = line.itemId; }
  }
  let percent = 0;
  if (adjust?.percent) {
    if (!Number.isInteger(adjust.percent) || adjust.percent < 1 || adjust.percent > A.maxPercent) return { error: 'discount-invalid', max: A.maxPercent };
    if (!A.reasons.some((r) => r.id === adjust.reason)) return { error: 'discount-reason-invalid' };
    percent = adjust.percent; eff.percent = percent; eff.reason = adjust.reason;
  }
  const base = Math.max(0, subtotal - discount - compValue);
  const cashierDiscount = Math.round((base * percent) / 100);
  const taxable = base - cashierDiscount;
  const tax = Math.round(taxable * posConfig.illustrativeTaxRate);
  const extra = Object.keys(eff).length || notes.length ? { comp, compValue, cashierDiscount, adjust: Object.keys(eff).length ? eff : null, notes } : {};
  return { lines, subtotal, discount, appliedCombos, tax, total: taxable + tax, taxLabel: 'Taxes (illustrative)', ...extra };
}
