// Merchant dashboard data. Merchants get aggregates, masked IDs and totals only.
// Never a student's food history, never a full registration number.
import * as store from './store.js';
import { requireAuth } from './auth.js';
import { economics } from './config/economics.js';
import { maskRegNo } from './util.js';

const TZ = 'Asia/Kolkata';
export const STATUSES = ['new', 'preparing', 'ready', 'collected'];
const dayKey = (iso) => new Date(iso).toLocaleDateString('en-CA', { timeZone: TZ });
const hourOf = (iso) => Number(new Intl.DateTimeFormat('en-GB', { timeZone: TZ, hour: '2-digit', hourCycle: 'h23' }).format(new Date(iso)));
const label = (h) => `${h % 12 || 12}${h < 12 ? 'am' : 'pm'}`;

const plusDays = (ymd, n) => { const d = new Date(`${ymd}T00:00:00Z`); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
const weekStart = (ymd) => plusDays(ymd, -((new Date(`${ymd}T00:00:00Z`).getUTCDay() + 6) % 7)); // Monday
const shortDay = (ymd) => new Date(`${ymd}T00:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' });

// Celebration requests for this outlet: the list (pending first), celebrations per week by event date, and accepted value.
function celebrationsSummary(state, outletId, today, eco) {
  const all = (state.bookings || []).filter((b) => !outletId || b.outletId === outletId);
  const open = all.filter((b) => b.status === 'pending' || b.status === 'accepted');
  const counts = new Map();
  for (const b of open) { const w = weekStart(dayKey(b.startsAt)); counts.set(w, (counts.get(w) || 0) + 1); }
  const thisWeek = weekStart(today);
  const weeks = [];
  for (let i = -2; i <= 4; i++) { const w = plusDays(thisWeek, i * 7); weeks.push({ week: shortDay(w), bookings: counts.get(w) || 0 }); }
  const rank = { pending: 0, accepted: 1, declined: 2, cancelled: 3 };
  const bookings = all.slice().sort((a, b) => rank[a.status] - rank[b.status] || a.startsAt.localeCompare(b.startsAt)).slice(0, 20).map((b) => ({
    id: b.id, status: b.status, occasion: b.occasion, guests: b.guests, startsAt: b.startsAt, diet: b.diet, total: b.total, deposit: b.deposit,
    student: b.regNo ? maskRegNo(b.regNo) : 'Anonymous', decoration: !!b.decoration, cake: !!b.cake, note: b.note,
    lines: b.package.lines.map((l) => ({ name: l.name, qty: l.qty, free: !!l.free })),
  }));
  const accepted = all.filter((b) => b.status === 'accepted');
  const value = accepted.reduce((s, b) => s + b.total, 0);
  return { pending: all.filter((b) => b.status === 'pending').length, weeks, bookings, accepted: { count: accepted.length, value, commission: Math.round(value * eco.commissionRate) } };
}

// Pure function so it can be tested without a server. outletId may be null (all outlets).
export function buildSummary(state, outletId, now = new Date(), eco = economics) {
  const mine = (x) => !outletId || x.outletId === outletId;
  const orders = state.orders.filter(mine);
  const today = dayKey(now.toISOString());
  const todays = orders.filter((o) => dayKey(o.ts) === today);

  const sales = todays.reduce((s, o) => s + o.total, 0);
  // Repeat student = ordered today AND had an earlier-day order here. Only a count leaves the server.
  const before = new Set(orders.filter((o) => o.regNo && dayKey(o.ts) < today).map((o) => o.regNo));
  const repeatStudents = new Set(todays.filter((o) => o.regNo && before.has(o.regNo)).map((o) => o.regNo)).size;

  const orderById = new Map(state.orders.map((o) => [o.id, o]));
  const todaysKots = state.kots.filter((k) => mine(k) && dayKey(k.time) === today);
  const collected = todaysKots.filter((k) => k.status === 'collected').length;
  const live = todaysKots
    .sort((a, b) => b.time.localeCompare(a.time))
    .map((k) => ({ orderId: k.orderId, kotNo: k.kotNo, time: k.time, student: k.student, items: k.items, status: k.status || 'new', total: orderById.get(k.orderId)?.total ?? 0 }));

  const hourCount = Array(24).fill(0);
  orders.forEach((o) => { hourCount[hourOf(o.ts)]++; });
  const hours = hourCount.map((n, h) => ({ hour: label(h), orders: n })).slice(7, 24); // 7am to midnight

  const items = new Map();
  orders.forEach((o) => o.items.forEach((i) => {
    const e = items.get(i.name) || { name: i.name, qty: 0, revenue: 0 };
    e.qty += i.qty; e.revenue += i.qty * i.price; items.set(i.name, e);
  }));
  const topItems = [...items.values()].sort((a, b) => b.qty - a.qty).slice(0, 6);

  const gmv = orders.reduce((s, o) => s + o.total, 0);
  const commission = Math.round(gmv * eco.commissionRate);
  const variableCost = orders.length * eco.variableCostPerOrder;
  const monthly = Math.round(eco.avgCelebrationBooking * eco.celebrationBookingsPerMonth * eco.commissionRate);
  return {
    today: { orders: todays.length, sales, avgBill: todays.length ? Math.round(sales / todays.length) : 0, repeatStudents, preparing: live.filter((l) => (l.status || 'new') === 'new' || l.status === 'preparing').length, collected },
    adjustments: { orders: orders.filter((o) => o.adjust).length, value: orders.reduce((n, o) => n + (o.compValue || 0) + (o.cashierDiscount || 0), 0) },
    live, hours, topItems, celebrations: celebrationsSummary(state, outletId, today, eco),
    impact: { orders: orders.length, gmv, commission, variableCost, contribution: commission - variableCost, commissionRate: eco.commissionRate, variableCostPerOrder: eco.variableCostPerOrder,
      celebration: { bookingsPerMonth: eco.celebrationBookingsPerMonth, avgBooking: eco.avgCelebrationBooking, monthlyCommission: monthly } },
    source: 'simulated',
  };
}

export function registerMerchantRoutes(app) {
  const scope = (req) => req.auth.outletId || null;
  app.get('/api/merchant/summary', requireAuth('merchant'), (req, res) => {
    const o = store.outlets.find((x) => x.id === scope(req));
    res.json({ outletName: o?.name ?? 'All outlets', ...buildSummary(store.getState(), scope(req)) });
  });
  app.post('/api/merchant/orders/:orderId/status', requireAuth('merchant'), (req, res) => {
    const status = req.body?.status;
    if (!STATUSES.includes(status)) return res.status(400).json({ error: 'status-invalid' });
    const st = store.getState();
    const kot = st.kots.find((k) => k.orderId === req.params.orderId);
    // Outlet scoping: a merchant can only touch their own outlet's orders.
    if (!kot || (scope(req) && kot.outletId !== scope(req))) return res.status(404).json({ error: 'order-not-found' });
    // Only move forward one step (new -> preparing -> ready -> collected); re-sending the same status is harmless.
    const cur = kot.status || 'new';
    if (status !== cur && STATUSES.indexOf(status) !== STATUSES.indexOf(cur) + 1) return res.status(409).json({ error: 'status-transition-invalid' });
    kot.status = status;
    const order = st.orders.find((o) => o.id === kot.orderId); if (order) order.status = status;
    store.addAudit({ actor: req.auth.sub, action: 'kot-status', orderId: kot.orderId, status });
    res.json({ ok: true, status });
  });
}
