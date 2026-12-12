import { useEffect, useState, useCallback } from 'react';
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid } from 'recharts';
import Badge from '../components/Badge.jsx';
import { api, rupees } from '../lib/api.js';

const NEXT = { new: ['preparing', 'Start preparing'], preparing: ['ready', 'Mark ready'], ready: ['collected', 'Mark collected'] };
const PILL = { new: 'bg-tint text-swiggy', preparing: 'bg-yellow-100 text-yellow-800', ready: 'bg-green-100 text-green-800', collected: 'bg-gray-100 text-gray-600' };
const OCCASION = { birthday: 'Birthday', 'small-party': 'Small party', 'friends-treat': "Friends' treat", farewell: 'Farewell' };
const BK_PILL = { pending: 'bg-yellow-100 text-yellow-800', accepted: 'bg-green-100 text-green-800', declined: 'bg-gray-100 text-gray-600', cancelled: 'bg-gray-100 text-gray-600' };
const DEPOSIT = { 'paid-simulated': 'paid, simulated', 'refunded-simulated': 'refunded, simulated' };
const when = (iso) => new Date(iso).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Kolkata' });
const time = (iso) => new Date(iso).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Kolkata' });

const Stat = ({ title, value }) => (
  <div className="rounded-2xl bg-tint p-4"><div className="text-sm text-muted">{title}</div><div className="mt-1 text-2xl font-semibold text-charcoal">{value}</div></div>
);

export default function Merchant() {
  const [d, setD] = useState(null);
  const [msg, setMsg] = useState('');
  const load = useCallback(() => api.merchantSummary().then(setD).catch((e) => setMsg(e.message)), []);
  useEffect(() => { load(); const t = setInterval(load, 3000); return () => clearInterval(t); }, [load]);

  const setStatus = (id, status) => api.merchantSetStatus(id, status).then(load).catch((e) => setMsg(e.message));
  const decide = (id, decision) => api.merchantDecideBooking(id, decision).then(load).catch((e) => setMsg(e.message));
  const reset = () => api.merchantReset().then(() => { setMsg('Demo data reset.'); load(); }).catch((e) => setMsg(e.message));
  if (!d) return <main className="mx-auto max-w-6xl p-6 text-muted">{msg || 'Loading dashboard...'}</main>;
  const { today, live, hours, topItems, impact } = d;
  const cel = d.celebrations || { pending: 0, weeks: [], bookings: [], accepted: { count: 0, value: 0, commission: 0 } };

  return (
    <main className="mx-auto max-w-6xl space-y-6 p-6">
      <div className="flex items-center gap-3">
        <h1 className="text-2xl font-semibold text-charcoal">Merchant dashboard</h1><Badge /><span className="text-muted">{d.outletName}</span>
        <button className="ml-auto rounded-full border border-charcoal px-4 py-1.5 text-sm hover:bg-tint" onClick={reset}>Reset demo data</button>
      </div>
      {msg && <p className="text-sm text-muted">{msg}</p>}

      <section className="grid grid-cols-2 gap-4 md:grid-cols-5">
        <Stat title="Today's sales" value={rupees(today.sales)} />
        <Stat title="Orders today" value={today.orders} />
        <Stat title="Average bill" value={rupees(today.avgBill)} />
        <Stat title="Repeat students today" value={today.repeatStudents} />
        <Stat title="Collected today" value={today.collected ?? 0} />
      </section>

      <section className="rounded-2xl border border-black/10 p-4">
        <h2 className="font-semibold text-charcoal">Today's orders <span className="text-sm font-normal text-muted">(updates every 3 seconds, {today.preparing} open)</span></h2>
        {live.length === 0 && <p className="mt-3 text-sm text-muted">No orders yet today. Confirm one from the cashier POS and it appears here.</p>}
        <ul className="mt-3 divide-y divide-black/5">
          {live.map((o) => (
            <li key={o.orderId} className={`flex flex-wrap items-center gap-3 py-3 ${o.status === 'collected' ? 'opacity-60' : ''}`}>
              <span className="font-mono font-semibold">{o.kotNo}</span>
              <span className="text-sm text-muted">{time(o.time)} · {o.student}</span>
              <span className="flex-1 text-sm">{o.items.map((i) => `${i.qty} x ${i.name}`).join(', ')}</span>
              <span className="font-medium">{rupees(o.total)}</span>
              <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${PILL[o.status]}`}>{o.status}</span>
              {NEXT[o.status] && <button className="rounded-full bg-swiggy px-3 py-1 text-sm text-white" onClick={() => setStatus(o.orderId, NEXT[o.status][0])}>{NEXT[o.status][1]}</button>}
            </li>
          ))}
        </ul>
      </section>

      <section className="rounded-2xl border border-black/10 p-4">
        <h2 className="font-semibold text-charcoal">Celebration requests <span className="text-sm font-normal text-muted">({cel.pending} waiting for you)</span></h2>
        {cel.bookings.length === 0 && <p className="mt-3 text-sm text-muted">No celebration requests yet. A student can request one from the Celebrate tab of the app.</p>}
        <ul className="mt-3 divide-y divide-black/5">
          {cel.bookings.map((b) => (
            <li key={b.id} className={`space-y-1 py-3 ${b.status === 'declined' || b.status === 'cancelled' ? 'opacity-60' : ''}`}>
              <div className="flex flex-wrap items-center gap-3">
                <span className="font-semibold">{OCCASION[b.occasion] || b.occasion}</span>
                <span className="text-sm text-muted">{when(b.startsAt)} · {b.guests} guests · {b.diet} · {b.student}</span>
                <span className="flex-1" />
                <span className="font-medium">{rupees(b.total)}</span>
                <span className="text-sm text-muted">deposit {rupees(b.deposit.amount)} ({DEPOSIT[b.deposit.status] || b.deposit.status})</span>
                <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${BK_PILL[b.status]}`}>{b.status}</span>
                {b.status === 'pending' && <>
                  <button className="rounded-full bg-swiggy px-3 py-1 text-sm text-white" onClick={() => decide(b.id, 'accept')}>Accept</button>
                  <button className="rounded-full border border-charcoal px-3 py-1 text-sm hover:bg-tint" onClick={() => decide(b.id, 'decline')}>Decline</button>
                </>}
              </div>
              <p className="text-sm text-muted">{b.lines.map((l) => `${l.free ? '1 free' : l.qty} x ${l.name}`).join(', ')}{b.decoration ? ' · decoration' : ''}{b.cake ? ' · cake' : ''}</p>
            </li>
          ))}
        </ul>
      </section>

      <section className="grid gap-6 md:grid-cols-2">
        <div className="rounded-2xl border border-black/10 p-4">
          <h2 className="font-semibold text-charcoal">Busiest hours</h2>
          <div className="mt-3 h-56"><ResponsiveContainer><BarChart data={hours}><CartesianGrid strokeDasharray="3 3" vertical={false} /><XAxis dataKey="hour" fontSize={11} interval={1} /><YAxis allowDecimals={false} fontSize={11} width={28} /><Tooltip /><Bar dataKey="orders" fill="#FC8019" radius={[4, 4, 0, 0]} /></BarChart></ResponsiveContainer></div>
        </div>
        <div className="rounded-2xl border border-black/10 p-4">
          <h2 className="font-semibold text-charcoal">Top items</h2>
          <div className="mt-3 h-56"><ResponsiveContainer><BarChart data={topItems} layout="vertical"><XAxis type="number" allowDecimals={false} fontSize={11} /><YAxis type="category" dataKey="name" width={110} fontSize={11} /><Tooltip /><Bar dataKey="qty" name="Units sold" fill="#282C3F" radius={[0, 4, 4, 0]} /></BarChart></ResponsiveContainer></div>
        </div>
        <div className="rounded-2xl border border-black/10 p-4 md:col-span-2">
          <h2 className="font-semibold text-charcoal">Celebrations per week <span className="text-sm font-normal text-muted">(by event date, pending and accepted)</span></h2>
          <div className="mt-3 h-48"><ResponsiveContainer><BarChart data={cel.weeks}><CartesianGrid strokeDasharray="3 3" vertical={false} /><XAxis dataKey="week" fontSize={11} /><YAxis allowDecimals={false} fontSize={11} width={28} /><Tooltip /><Bar dataKey="bookings" name="Celebrations" fill="#FC8019" radius={[4, 4, 0, 0]} /></BarChart></ResponsiveContainer></div>
        </div>
      </section>

      <section className="rounded-2xl bg-charcoal p-5 text-white">
        <h2 className="font-semibold">Business impact</h2>
        <div className="mt-3 grid grid-cols-2 gap-4 md:grid-cols-4">
          {[['GMV', rupees(impact.gmv)], [`Swiggy commission (${impact.commissionRate * 100}%)`, rupees(impact.commission)], [`Variable cost (${rupees(impact.variableCostPerOrder)}/order)`, rupees(impact.variableCost)], ['Contribution', rupees(impact.contribution)]].map(([t, v]) => (
            <div key={t}><div className="text-sm text-white/70">{t}</div><div className="text-xl font-semibold text-swiggy">{v}</div></div>
          ))}
        </div>
        <p className="mt-4 text-sm text-white/80">Celebrations: {impact.celebration.bookingsPerMonth} bookings per month x {rupees(impact.celebration.avgBooking)} x {impact.commissionRate * 100}% commission = <b className="text-swiggy">{rupees(impact.celebration.monthlyCommission)}</b> per month.</p>
        <p className="mt-2 text-sm text-white/80">Accepted bookings so far: {cel.accepted.count} worth {rupees(cel.accepted.value)}, commission at the same rate <b className="text-swiggy">{rupees(cel.accepted.commission)}</b>.</p>
        {d.adjustments && d.adjustments.orders > 0 && <p className="mt-2 text-sm text-white/80">Cashier adjustments (free birthday items and discounts): {d.adjustments.orders} orders, {rupees(d.adjustments.value)} given in total.</p>}
        <p className="mt-2 text-xs text-white/60">Illustrative assumptions, not actual Swiggy rates. Based on {impact.orders} stored demo orders. Merchants see masked IDs and totals, never a student's food history.</p>
      </section>
    </main>
  );
}
