// Combo engine. Deterministic steps first (filter, build, score); an LLM may only RANK what we provide.
// FAIRNESS RULE: prices only ever come from the outlet menu (and outlet-defined combo discounts).
// No function here takes a student into a price calculation, so per-student pricing is impossible by construction.
import { menus, getStudent, ordersOf } from './store.js';
import { posConfig } from './config/pos.js';

// What the counter will charge for a pre-tax amount (same rounding as priceCart). Budgets are checked against this.
export const withTax = (amount) => amount + Math.round(amount * posConfig.illustrativeTaxRate);

const DIET_RANK = { veg: 0, eggetarian: 1, 'non-veg': 2 };
// Hard filter: veg sees only veg; eggetarian sees veg + egg; non-veg sees all. Diet is declared, never inferred.
export const dietAllows = (studentDiet, itemDiet) => DIET_RANK[itemDiet] <= DIET_RANK[studentDiet];

// Time-of-day windows (hour, 24h) for the menu tags in the seed data.
const WINDOWS = { breakfast: [[7, 11]], 'chai-snack': [[16, 18]], meal: [[12, 15], [19, 21]], dessert: [[15, 22]], 'late-night': [[22, 24], [0, 3]] };
const timeFit = (item, hour) => item.tags.some((t) => (WINDOWS[t] || []).some(([a, b]) => hour >= a && hour <= b));

const key = (ids) => [...ids].sort().join('|');

export function buildCombos({ student, menu, orders, budget, now = new Date() }) {
  if (!student.consent.personalisation) return []; // no consent -> no profile data used; POS shows plain menu
  const hour = now.getHours();
  const dontShow = new Set((student.dontShow || []).map((n) => n.toLowerCase()));
  const items = menu.items.filter((i) => i.available && dietAllows(student.diet, i.diet) && !dontShow.has(i.name.toLowerCase()));
  const byId = new Map(items.map((i) => [i.id, i]));

  // Order history signal (only if the student allows history use)
  const freq = new Map();
  const history = student.consent.history ? orders : [];
  for (const o of history) for (const it of o.items) freq.set(it.name, (freq.get(it.name) || 0) + it.qty);
  const maxFreq = Math.max(1, ...freq.values());
  const lastOrder = history.length ? history[history.length - 1] : null;
  const lastNames = new Set(lastOrder ? lastOrder.items.map((i) => i.name) : []);
  const favs = new Set(student.favourites.map((f) => f.toLowerCase()));

  // Outlet-defined combos carry a discount; ad hoc combos have none.
  const defined = new Map();
  for (const c of menu.combos) if (c.itemIds.every((id) => byId.has(id))) defined.set(key(c.itemIds), c.discount);

  const seen = new Set();
  const out = [];
  const consider = (picked) => {
    const k = key(picked.map((i) => i.id));
    if (seen.has(k)) return;
    seen.add(k);
    const gross = picked.reduce((s, i) => s + i.price, 0);
    const savings = defined.get(k) || 0;
    const total = gross - savings;
    const payable = withTax(total);
    if (payable > budget || total <= 0) return;
    let score = 0;
    let topLiked = null;
    for (const i of picked) {
      const f = (freq.get(i.name) || 0) / maxFreq;
      const fav = favs.has(i.name.toLowerCase());
      score += f * 2 + (fav ? 3 : 0);
      if ((fav || (freq.get(i.name) || 0) >= 3) && (!topLiked || f > topLiked.f)) topLiked = { name: i.name, f };
      if (timeFit(i, hour)) score += 1;
      if (lastNames.has(i.name)) score -= 0.5; // variety versus last order
    }
    if (picked.every((i) => !lastNames.has(i.name))) score += 1;
    score += savings * 0.5 + (savings > 0 ? 1.5 : 0) + (payable / budget) * 1.5 + (new Set(picked.map((i) => i.category)).size > 1 ? 1 : 0);
    out.push({ key: k, items: picked, total, payable, savings, score, topLiked: topLiked?.name || null });
  };
  for (let a = 0; a < items.length; a++) {
    consider([items[a]]);
    for (let b = a + 1; b < items.length; b++) {
      consider([items[a], items[b]]);
      for (let c = b + 1; c < items.length; c++) consider([items[a], items[b], items[c]]);
    }
  }
  // Prefer combos that use at least 70% of the budget, if that still leaves something to show.
  const strong = out.filter((c) => c.payable >= 0.7 * budget);
  const pool = (strong.length >= 3 ? strong : out).sort((x, y) => y.score - x.score || x.key.localeCompare(y.key));
  return diversify(pool, 5, out).map((c, n) => ({ ...c, id: `combo-${n + 1}-${c.key.length}`, now }));
}

// Pick combos that differ from each other: take the best one that shares no item with those already picked, and only when
// none is left, the best after a penalty for shared items. A discounted outlet combo shows in the first three when one
// is affordable, so the "saves Rs X" reason can appear.
function diversify(sorted, n, all) {
  const cand = [...sorted];
  const picked = [];
  const shared = (c, list) => c.items.filter((x) => list.some((p) => p.items.some((y) => y.id === x.id))).length;
  while (picked.length < n && cand.length) {
    let best = 0, bestVal = -Infinity;
    cand.forEach((c, i) => {
      const overlap = shared(c, picked);
      // Among combos with nothing in common, a pairing beats a lone item, so three picks show a real range.
      const val = overlap ? c.score - 1000 - overlap * 1.5 : c.score + (c.items.length > 1 ? 100 : 0);
      if (val > bestVal) { bestVal = val; best = i; }
    });
    picked.push(cand.splice(best, 1)[0]);
  }
  if (!picked.slice(0, 3).some((c) => c.savings > 0)) {
    // A discounted combo can fall under the 70% line once tax is counted, so look at every affordable one.
    // Choose the one that repeats the fewest items of the first two picks.
    const first = picked.slice(0, 2);
    const d = all.filter((c) => c.savings > 0).sort((a, b) => shared(a, first) - shared(b, first) || b.score - a.score)[0];
    if (d) { if (picked.length >= 3) picked[2] = d; else picked.push(d); }
  }
  return picked;
}

function reasonsFor(c, student, budget, now) {
  const r = [];
  if (c.topLiked) r.push(`You often order ${c.topLiked}.`);
  r.push(`Within your Rs ${budget} budget.`);
  r.push(`Matches your ${student.diet} preference.`);
  if (c.savings > 0) r.push(`Saves Rs ${c.savings} versus buying separately.`);
  r.push('Available now.');
  return r;
}

const shape = (c, student, budget, source, reasons) => ({
  id: c.id,
  items: c.items.map((i) => ({ itemId: i.id, name: i.name, price: i.price, qty: 1 })),
  total: c.total, payable: c.payable, savings: c.savings, reasons: reasons ?? reasonsFor(c, student, budget), source,
});

// Validate an LLM pick: it may only choose provided combos, within budget; anything else is discarded.
export function validateLlmPick(pick, candidates, budget) {
  if (!Array.isArray(pick)) return null;
  const byId = new Map(candidates.map((c) => [c.id, c]));
  const good = [];
  for (const p of pick) {
    const c = byId.get(p?.id);
    if (!c || (c.payable ?? c.total) > budget || typeof p.reason !== 'string' || !p.reason.trim()) continue;
    if (good.some((g) => g.id === c.id)) continue;
    good.push({ id: c.id, reason: p.reason.trim() });
  }
  return good.length ? good.slice(0, 3) : null;
}

// LLM ranking hook. The LLM may only RANK combos we provide and write one-sentence reasons; output is validated by
// validateLlmPick(), so it can never change prices, items or budget. Any failure returns null -> rule-based fallback,
// so the demo never breaks because an API is down. Only declared/opt-in data is sent (diet, favourites, budget), never the reg number.
// Providers: grok (xAI, OpenAI-compatible Chat Completions), none. anthropic/gemini are not wired yet.
const stripFences = (t) => t.replace(/^```(?:json)?\s*|\s*```$/g, '').trim();

async function llmRank(student, candidates, budget) {
  const provider = process.env.LLM_PROVIDER || 'none';
  if (provider !== 'grok') return null;
  const key = process.env.XAI_API_KEY;
  const model = process.env.GROK_MODEL; // set in .env; model names change, so no hard-coded default
  if (!key || !model || !candidates.length) return null;
  const payload = {
    declared: { diet: student.diet, favourites: student.favourites },
    budget,
    combos: candidates.map((c) => ({ id: c.id, items: c.items.map((i) => i.name), total: c.payable, savings: c.savings })),
  };
  const res = await fetch(`${process.env.XAI_BASE_URL || 'https://api.x.ai/v1'}/chat/completions`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${key}` },
    signal: AbortSignal.timeout(8000),
    body: JSON.stringify({
      model, temperature: 0.2,
      messages: [
        { role: 'system', content: 'You rank campus food combos. Choose the best 3 from the provided combos only. Reply with JSON only, no prose: {"picks":[{"id":"<combo id>","reason":"<one plain sentence>"}]}. Never invent combos, items or prices.' },
        { role: 'user', content: JSON.stringify(payload) },
      ],
    }),
  });
  if (!res.ok) return null;
  const text = (await res.json()).choices?.[0]?.message?.content;
  if (typeof text !== 'string') return null;
  const parsed = JSON.parse(stripFences(text));
  return Array.isArray(parsed) ? parsed : parsed.picks;
}

export async function getCombos({ regNo, outletId, budget, now = new Date() }, deps = {}) {
  const student = await (deps.getStudent || getStudent)(regNo);
  if (!student) return { error: 'student-not-found', combos: [] };
  const menu = (deps.menus || menus)[outletId];
  if (!menu) return { error: 'outlet-not-found', combos: [] };
  if (!student.consent.personalisation) return { combos: [], noConsent: true };
  const orders = await (deps.ordersOf || ordersOf)(student.regNo); // must be oldest first: the last entry counts as the last order
  const cands = buildCombos({ student, menu, orders, budget, now });
  let picks = null;
  try { picks = validateLlmPick(await llmRank(student, cands, budget), cands, budget); } catch { picks = null; }
  if (picks) {
    const byId = new Map(cands.map((c) => [c.id, c]));
    return { combos: picks.map((p) => shape(byId.get(p.id), student, budget, 'llm', [p.reason, `Within your Rs ${budget} budget.`])) };
  }
  return { combos: cands.slice(0, 3).map((c) => shape(c, student, budget, 'rules')) };
}