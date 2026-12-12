// Party planner. Two steps:
//  1. parseRequest(): free text -> structured request. Rules always work; an LLM may help but is validated (it never touches prices).
//  2. buildPackage(): deterministic package from the outlet's real menu. Prices come only from the menu and config/celebrations.js.
// FAIRNESS RULE: nothing here takes a student, so a package cannot be priced per student.
import { celebrations as C } from './config/celebrations.js';

const IST = 'Asia/Kolkata';
const DIET_RANK = { veg: 0, eggetarian: 1, 'non-veg': 2 };
const dietOk = (want, itemDiet) => DIET_RANK[itemDiet] !== undefined && DIET_RANK[itemDiet] <= DIET_RANK[want];
const pad = (n) => String(n).padStart(2, '0');

// ---------- IST date helpers ----------
export const ymd = (d) => new Intl.DateTimeFormat('en-CA', { timeZone: IST }).format(d);
const addDays = (s, n) => { const d = new Date(`${s}T00:00:00Z`); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
const dow = (s) => new Date(`${s}T00:00:00Z`).getUTCDay(); // 0 = Sunday
export const istDow = (iso) => dow(ymd(new Date(iso)));

const DAYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
const MON = 'jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?';
const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];

export function parseWhen(text, now = new Date()) {
  const t = text.toLowerCase();
  const today = ymd(now);
  let date = null;
  if (/\bday after tomorrow\b/.test(t)) date = addDays(today, 2);
  else if (/\btomorrow\b/.test(t)) date = addDays(today, 1);
  else if (/\btoday\b|\btonight\b/.test(t)) date = today;
  if (!date) {
    const w = t.match(new RegExp(`\\b(${DAYS.join('|')})\\b`));
    if (w) { let diff = (DAYS.indexOf(w[1]) - dow(today) + 7) % 7; if (diff === 0) diff = 7; date = addDays(today, diff); }
  }
  if (!date) {
    const a = t.match(new RegExp(`\\b(\\d{1,2})(?:st|nd|rd|th)?\\s+(${MON})\\b`));
    const b = t.match(new RegExp(`\\b(${MON})\\s+(\\d{1,2})(?:st|nd|rd|th)?\\b`));
    const [day, mon] = a ? [Number(a[1]), a[2]] : b ? [Number(b[2]), b[1]] : [null, null];
    if (day) {
      const mo = MONTHS.indexOf(mon.slice(0, 3)) + 1;
      let y = Number(today.slice(0, 4));
      let s = `${y}-${pad(mo)}-${pad(day)}`;
      if (s < today) s = `${y + 1}-${pad(mo)}-${pad(day)}`;
      if (new Date(`${s}T00:00:00Z`).toISOString().slice(0, 10) === s) date = s; // rejects 31 Feb
    }
  }
  let hh = null, mm = 0;
  let m = t.match(/\b(\d{1,2})(?::(\d{2}))?\s*(am|pm)\b/);
  if (m && Number(m[1]) >= 1 && Number(m[1]) <= 12) { hh = (Number(m[1]) % 12) + (m[3] === 'pm' ? 12 : 0); mm = Number(m[2] || 0); }
  else if ((m = t.match(/\bat\s+(\d{1,2}):(\d{2})\b/))) { hh = Number(m[1]); mm = Number(m[2]); }
  if (hh !== null && (hh > 23 || mm > 59)) hh = null;
  const assumed = [];
  if (!date) return { startsAt: null, assumed };
  if (hh === null) { hh = 19; mm = 0; assumed.push('No time given: assumed 7:00 pm.'); }
  return { startsAt: `${date}T${pad(hh)}:${pad(mm)}:00+05:30`, assumed };
}

const norm = (s) => String(s).toLowerCase().replace(/[’']/g, '');

// Rule-based parser (always available).
export function parseRules(text, { outlets = [], now = new Date() } = {}) {
  const t = norm(text);
  const v = {};
  const g = t.match(/\b(\d{1,2})\s*(?:friends?|people|persons?|guests?|pax|of us|members)\b/) || t.match(/\bfor\s+(\d{1,2})\b/);
  if (g) v.guests = Number(g[1]);
  const b = t.match(/(?:\brs\.?|\binr|₹)\s*(\d[\d,]*(?:\.\d+)?)\s*(k\b)?/) || t.match(/\bbudget\s*(?:is|of|:)?\s*(\d[\d,]*(?:\.\d+)?)\s*(k\b)?/)
    || t.match(/(\d[\d,]*(?:\.\d+)?)\s*(k\b)?\s*(?:rupees|rs\b)/) || t.match(/\b(\d+(?:\.\d+)?)\s*(k)\b/);
  if (b) v.budget = Math.round(parseFloat(b[1].replace(/,/g, '')) * (b[2] ? 1000 : 1));
  if (/\bnon[\s-]?veg(?:etarian)?\b/.test(t)) v.diet = 'non-veg';
  else if (/\begg(?:etarian|s)?\b/.test(t)) v.diet = 'eggetarian';
  else if (/\bveg(?:etarian)?\b/.test(t)) v.diet = 'veg';
  if (/\bbirthday\b|\bb'?day\b|\bbday\b/.test(t)) v.occasion = 'birthday';
  else if (/\bfarewell\b|\bsend[\s-]?off\b/.test(t)) v.occasion = 'farewell';
  else if (/\btreat\b/.test(t)) v.occasion = 'friends-treat';
  else if (/\bparty\b|\bcelebrat/.test(t)) v.occasion = 'small-party';
  if (/\b(?:no|without|skip)\s+(?:the\s+)?(?:decorations?|decor)\b/.test(t)) v.decoration = false;
  else if (/\b(?:decorations?|decor|balloons?|banner)\b/.test(t)) v.decoration = true;
  if (/\b(?:no|without|skip)\s+(?:the\s+)?cake\b/.test(t)) v.cake = false;
  else if (/\bcake\b/.test(t)) v.cake = true;
  const o = outlets.find((x) => t.includes(norm(x.name)));
  if (o) v.outletId = o.id;
  const when = parseWhen(text, now);
  if (when.startsAt) v.startsAt = when.startsAt;
  return { values: v, assumed: when.assumed };
}

// Keep only well-formed fields from an LLM reply.
export function sanitiseParsed(o, outlets = []) {
  const out = {};
  if (!o || typeof o !== 'object') return out;
  if (Number.isInteger(o.guests)) out.guests = o.guests;
  if (Number.isFinite(o.budget) && o.budget > 0) out.budget = Math.round(o.budget);
  if (typeof o.diet === 'string' && Object.hasOwn(DIET_RANK, o.diet)) out.diet = o.diet;
  if (C.occasions.some((x) => x.id === o.occasion)) out.occasion = o.occasion;
  if (outlets.some((x) => x.id === o.outletId)) out.outletId = o.outletId;
  if (typeof o.decoration === 'boolean') out.decoration = o.decoration;
  if (typeof o.cake === 'boolean') out.cake = o.cake;
  return out;
}

// Optional LLM parse (xAI Grok, same env vars as combos.js). Sends ONLY the typed request text, never profile data or the reg number.
// Any failure returns null and the rules are used. The LLM never sees or sets a price.
async function llmParse(text, outlets) {
  if ((process.env.LLM_PROVIDER || 'none') !== 'grok') return null;
  const key = process.env.XAI_API_KEY, model = process.env.GROK_MODEL;
  if (!key || !model) return null;
  const res = await fetch(`${process.env.XAI_BASE_URL || 'https://api.x.ai/v1'}/chat/completions`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${key}` },
    signal: AbortSignal.timeout(8000),
    body: JSON.stringify({
      model, temperature: 0,
      messages: [
        { role: 'system', content: `Extract a campus party request. Reply with JSON only: {"guests":int|null,"budget":int rupees|null,"diet":"veg"|"eggetarian"|"non-veg"|null,"occasion":"birthday"|"small-party"|"friends-treat"|"farewell"|null,"outletId":string|null,"decoration":bool|null,"cake":bool|null}. Use null when not stated. Outlets: ${JSON.stringify(outlets.map((o) => ({ id: o.id, name: o.name })))}. Never invent values.` },
        { role: 'user', content: text },
      ],
    }),
  });
  if (!res.ok) return null;
  const raw = (await res.json()).choices?.[0]?.message?.content;
  return typeof raw === 'string' ? JSON.parse(raw.replace(/^```(?:json)?\s*|\s*```$/g, '').trim()) : null;
}

export async function parseRequest(text, { outlets = [], now = new Date(), llm = llmParse } = {}) {
  const rules = parseRules(text, { outlets, now });
  let extra = {};
  try { extra = sanitiseParsed(await llm(text, outlets), outlets); } catch { extra = {}; }
  const values = { ...extra, ...rules.values }; // rules win where both found something
  const source = Object.keys(extra).some((k) => !(k in rules.values)) ? 'llm' : 'rules';
  return { values, assumed: rules.assumed, source };
}

// ---------- package ----------
const DRINK = /\b(chai|tea|coffee|lassi|shake|milkshake|juice|soda|cola|lemonade|mojito|drink|beverage)s?\b/i;
const DESSERT = /dessert|brownie|ice ?cream|sundae|gulab|pastry|halwa|kheer|waffle/i;
const MAIN = /\b(main|meal|rice|thali|biryani|curry|south|dosa|pasta|pizza|noodle|burger)s?\b/i;
// Menu categories are free text, so the course is guessed from tags, category and name. Anything unknown counts as a starter/snack.
export function courseOf(i) {
  const tags = i.tags || [];
  const cat = i.category || '';
  if (tags.includes('dessert') || DESSERT.test(cat) || DESSERT.test(i.name)) return 'dessert';
  if (DRINK.test(cat) || DRINK.test(i.name)) return 'drink';
  if (tags.includes('meal') || MAIN.test(cat)) return 'main';
  return 'starter';
}

const split = (total, k) => { const base = Math.floor(total / k), extra = total % k; return Array.from({ length: k }, (_, n) => base + (n < extra ? 1 : 0)); };
const pick = (list, k, level) => {
  if (list.length <= k) return list;
  if (level === 'lean') return list.slice(0, k);
  if (level === 'rich') return list.slice(-k);
  const s = Math.floor((list.length - k) / 2);
  return list.slice(s, s + k);
};
const COURSE_SETS = [['starter', 'main', 'drink', 'dessert'], ['starter', 'main', 'drink'], ['main', 'drink'], ['starter', 'drink'], ['main'], ['starter']];
const LEVELS = ['rich', 'mid', 'lean'];
const roundUp = (n, step) => Math.ceil(n / step) * step;

export function buildPackage({ menu, guests, budget, diet, occasion = 'small-party', startsAt = null, decoration = false, cake = false, now = new Date() }) {
  const pool = menu.items.filter((i) => i.available !== false && dietOk(diet, i.diet));
  const by = { starter: [], main: [], drink: [], dessert: [] };
  for (const i of pool) by[courseOf(i)].push(i);
  for (const c of Object.keys(by)) by[c].sort((a, b) => a.price - b.price || a.name.localeCompare(b.name));
  const portions = { starter: Math.ceil(guests / 2), main: guests, drink: guests, dessert: guests };
  const kOf = { starter: 2, main: guests >= 8 ? 3 : 2, drink: 2, dessert: 1 };
  const O = C.offers;

  const linesFor = (courses, level) => {
    const lines = [];
    for (const c of courses) {
      if (!by[c].length) continue;
      const items = pick(by[c], kOf[c], level);
      const qtys = split(portions[c], items.length);
      items.forEach((it, n) => { if (qtys[n] > 0) lines.push({ itemId: it.id, name: it.name, course: c, qty: qtys[n], unitPrice: it.price, amount: qtys[n] * it.price }); });
    }
    return lines;
  };

  const assemble = (base) => {
    const lines = [...base];
    const food = lines.reduce((s, l) => s + l.amount, 0);
    const offers = [];
    if (startsAt && new Date(startsAt) - now >= O.advance.hoursAhead * 3600_000) offers.push({ id: 'advance', label: O.advance.label, percent: O.advance.percent });
    if (guests >= O.group.minGuests) offers.push({ id: 'group', label: O.group.label, percent: O.group.percent });
    if (startsAt && O.weekday.days.includes(istDow(startsAt))) offers.push({ id: 'weekday', label: O.weekday.label, percent: O.weekday.percent });
    const percent = Math.min(C.maxPercent, offers.reduce((s, o) => s + o.percent, 0));
    const discount = Math.round((food * percent) / 100);
    if (occasion === 'birthday' && by.dessert.length) {
      const d = by.dessert[0];
      lines.push({ itemId: d.id, name: d.name, course: 'dessert', qty: 1, unitPrice: d.price, amount: 0, free: true });
      offers.push({ id: 'birthday-dessert', label: O.birthdayDessert.label, percent: 0 });
    }
    const addons = [];
    if (decoration) {
      const free = food >= O.freeDecoration.minFood;
      addons.push({ id: 'decoration', label: C.addons.decoration.label, amount: free ? 0 : C.addons.decoration.price, free });
      if (free) offers.push({ id: 'free-decoration', label: O.freeDecoration.label, percent: 0 });
    }
    if (cake) addons.push({ id: 'cake', label: C.addons.cake.label, amount: C.addons.cake.price, free: false });
    const total = food - discount + addons.reduce((s, a) => s + a.amount, 0);
    return { lines, foodSubtotal: food, offers, discountPercent: percent, discount, addons, total };
  };

  const seen = new Set();
  const cands = [];
  for (const set of COURSE_SETS) {
    for (const level of LEVELS) {
      const base = linesFor(set, level);
      if (!base.length) continue;
      const k = base.map((l) => `${l.itemId}:${l.qty}`).join('|');
      if (seen.has(k)) continue;
      seen.add(k);
      cands.push({ level, ...assemble(base) });
    }
  }
  if (!cands.length) return { error: 'menu-too-small' };
  const best = cands.find((c) => c.total <= budget) || cands.reduce((a, c) => (c.total < a.total ? c : a));
  const fits = best.total <= budget;

  const chosen = new Set(best.lines.filter((l) => !l.free).map((l) => l.course));
  const available = Object.keys(by).filter((c) => by[c].length);
  const left = available.filter((c) => !chosen.has(c));
  const notes = [];
  if (left.length) notes.push(`Left out to fit your budget: ${left.join(', ')}.`);
  if (best.level === 'lean' && fits) notes.push('Lower-priced items were chosen to fit your budget.');
  if (!fits) notes.push(`This is the closest option, Rs ${best.total - budget} over your budget of Rs ${budget}.`);
  for (const c of Object.keys(by)) if (!by[c].length) notes.push(`This menu has no ${c} items for a ${diet} group.`);
  if (best.discountPercent >= C.maxPercent) notes.push(`Percentage offers are capped at ${C.maxPercent}%.`);

  const deposit = roundUp(best.total * C.depositRate, C.depositRoundTo);
  const perPerson = Math.ceil(best.total / guests);
  const maths = [
    ...best.lines.map((l) => (l.free ? `${l.name}: 1 complimentary` : `${l.name}: ${l.qty} x Rs ${l.unitPrice} = Rs ${l.amount}`)),
    `Food subtotal: Rs ${best.foodSubtotal}`,
    ...(best.discount ? [`Offers (${best.discountPercent}%): -Rs ${best.discount}`] : []),
    ...best.addons.map((a) => `${a.label}: ${a.free ? 'free' : `Rs ${a.amount}`}`),
    `Total: Rs ${best.total}`,
    `Per person: Rs ${perPerson} (total / ${guests} guests, rounded up)`,
    `Deposit: ${Math.round(C.depositRate * 100)}% = Rs ${deposit} (simulated payment)`,
  ];
  const { level, ...rest } = best;
  return { ...rest, guests, diet, occasion, budget, fits, shortfall: fits ? 0 : best.total - budget, perPerson, deposit, notes, maths };
}
