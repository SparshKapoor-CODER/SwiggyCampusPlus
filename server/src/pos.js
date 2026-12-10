// Cart pricing. FAIRNESS RULE: price comes only from the outlet menu and outlet-defined combo discounts.
// The client never sends prices, and nothing here depends on who the student is except the diet hard filter.
import { dietAllows } from './combos.js';
import { posConfig } from './config/pos.js';

export function priceCart({ menu, items, student }) {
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
  const taxable = subtotal - discount;
  const tax = Math.round(taxable * posConfig.illustrativeTaxRate);
  return { lines, subtotal, discount, appliedCombos, tax, total: taxable + tax, taxLabel: 'Taxes (illustrative)' };
}
