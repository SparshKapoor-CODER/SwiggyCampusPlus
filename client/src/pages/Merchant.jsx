import { useEffect, useState, useCallback } from 'react';
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid, Cell } from 'recharts';
import Badge from '../components/Badge.jsx';
import { Status } from '../components/ui.jsx';
import { api, rupees } from '../lib/api.js';

const NEXT = { new: ['preparing', 'Start preparing'], preparing: ['ready', 'Mark ready'], ready: ['collected', 'Mark collected'] };
const OCCASION = { birthday: 'Birthday', 'small-party': 'Small party', 'friends-treat': 'Friends\u2019 treat', farewell: 'Farewell' };
const DEPOSIT = { 'paid-simulated': 'paid, simulated', 'refunded-simulated': 'refunded, simulated' };
const when = (iso) => new Date(iso).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Kolkata' });
const time = (iso) => new Date(iso).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Kolkata' });

// Charts: neutral bars, one accent on the bar that matters. Axis and grid stay out of the way.
const NEUTRAL = '#C9CBD3';
const ACCENT = '#FC8019';
const AXIS = { fontSize: 12, fill: '#686B78' };
const GRID = 'rgba(40,44,63,0.08)';
const TIP = { contentStyle: { borderRadius: 10, border: '1px solid rgba(40,44,63,0.1)', boxShadow: 'none', fontSize: 12 }, cursor: { fill: 'rgba(40,44,63,0.04)' } };
const BarsWithPeak = ({ data, dataKey, name }) => {
  const peak = Math.max(0, ...data.map((d) => d[dataKey]));
  return (
    <Bar dataKey={dataKey} name={name} radius={[4, 4, 0, 0]}>
      {data.map((d, i) => <Cell key={i} fill={peak > 0 && d[dataKey] === peak ? ACCENT : NEUTRAL} />)}
    </Bar>
  );
};

const Stat = ({ title, value, big }) => (
  <div className={`card col-span-2 p-4 ${big ? 'md:col-span-2' : 'md:col-span-1'}`}>
    <div className="label">{title}</div>
    <div className={`num mt-1 font-medium ${big ? 'text-[32px] leading-tight' : 'text-[22px] leading-tight'}`}>{value}</div>
  </div>
);

export default function Merchant() {
  const [d, setD] = useState(null);
  const [msg, setMsg] = useState('');
  const load = useCallback(() => api.merchantSummary().then(setD).catch((e) => setMsg(e.message)), []);
  useEffect(() => { load(); const t = setInterval(load, 3000); return () => clearInterval(t); }, [load]);

  const setStatus = (id, status) => api.merchantSetStatus(id, status).then(load).catch((e) => setMsg(e.message));
  const decide = (id, decision) => api.merchantDecideBooking(id, decision).then(load).catch((e) => setMsg(e.message));
  const reset = () => api.merchantReset().then(() => { setMsg('Demo data reset.'); load(); }).catch((e) => setMsg(e.message));
  if (!d) return <main className="mx-auto max-w-[1280px] px-6 py-8 text-muted">{msg || 'Loading dashboard'}</main>;
  const { today, live, hours, topItems, impact } = d;
  const cel = d.celebrations || { pending: 0, weeks: [], bookings: [], accepted: { count: 0, value: 0, commission: 0 } };
  const topMax = Math.max(1, ...topItems.map((i) => i.qty));

  return (
    <main className="mx-auto max-w-[1280px] space-y-6 px-6 py-8">
      <div className="flex items-center gap-3">
        <h1>Merchant dashboard</h1><Badge /><span className="text-muted">{d.outletName}</span>
        <button className="btn btn-secondary ml-auto" onClick={reset}>Reset demo data</button>
      </div>
      {msg && <p className="text-sm text-muted">{msg}</p>}

      <section className="grid grid-cols-4 gap-4 md:grid-cols-6">
        <Stat big title={'Today\u2019s sales'} value={rupees(today.sales)} />
        <Stat title="Orders today" value={today.orders} />
        <Stat title="Average bill" value={rupees(today.avgBill)} />
        <Stat title="Repeat students today" value={today.repeatStudents} />
        <Stat title="Collected today" value={today.collected ?? 0} />
      </section>

      <section className="card p-5">
        <h2>Today&rsquo;s orders <span className="ml-1 text-sm font-normal text-muted">updates every 3 seconds, {today.preparing} open</span></h2>
        {live.length === 0 && <p className="mt-3 text-sm text-muted">No orders yet today. Confirm one from the cashier POS and it appears here.</p>}
        <ul className="mt-2 divide-y divide-line">
          {live.map((o) => (
            <li key={o.orderId} className={`flex flex-wrap items-center gap-x-4 gap-y-2 py-3 ${o.status === 'collected' ? 'opacity-60' : ''}`}>
              <span className="w-14 font-mono font-medium">{o.kotNo}</span>
              <span className="w-40 text-sm text-muted">{time(o.time)} &middot; {o.student}</span>
              <span className="min-w-[12rem] flex-1 text-sm">{o.items.map((i) => `${i.qty} \u00D7 ${i.name}`).join(', ')}</span>
              <span className="num w-20 text-right font-medium">{rupees(o.total)}</span>
              <span className="w-28"><Status s={o.status} /></span>
              <span className="w-36 text-right">{NEXT[o.status] && <button className="btn btn-secondary h-8 px-3" onClick={() => setStatus(o.orderId, NEXT[o.status][0])}>{NEXT[o.status][1]}</button>}</span>
            </li>
          ))}
        </ul>
      </section>

      <section className="grid gap-6 lg:grid-cols-3">
        <div className="card p-5 lg:col-span-2">
          <h2>Celebration requests <span className="ml-1 text-sm font-normal text-muted">{cel.pending} waiting for you</span></h2>
          {cel.bookings.length === 0 && <p className="mt-3 text-sm text-muted">No celebration requests yet. A student can request one from the Celebrate tab of the app.</p>}
          <ul className="mt-2 divide-y divide-line">
            {cel.bookings.map((b) => (
              <li key={b.id} className={`space-y-1 py-3 ${b.status === 'declined' || b.status === 'cancelled' ? 'opacity-60' : ''}`}>
                <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
                  <span className="font-medium">{OCCASION[b.occasion] || b.occasion}</span>
                  <Status s={b.status} />
                  <span className="flex-1" />
                  <span className="num font-medium">{rupees(b.total)}</span>
                  {b.status === 'pending' && <>
                    <button className="btn btn-primary h-8 px-3" onClick={() => decide(b.id, 'accept')}>Accept</button>
                    <button className="btn btn-secondary h-8 px-3" onClick={() => decide(b.id, 'decline')}>Decline</button>
                  </>}
                </div>
                <p className="text-sm text-muted">{when(b.startsAt)} &middot; {b.guests} guests &middot; {b.diet} &middot; {b.student} &middot; deposit {rupees(b.deposit.amount)} ({DEPOSIT[b.deposit.status] || b.deposit.status})</p>
                <p className="text-sm text-subtle">{b.lines.map((l) => `${l.free ? '1 free' : l.qty} \u00D7 ${l.name}`).join(', ')}{b.decoration ? ' \u00B7 decoration' : ''}{b.cake ? ' \u00B7 cake' : ''}</p>
              </li>
            ))}
          </ul>
        </div>
        <div className="card p-5">
          <h2>Celebrations per week</h2>
          <p className="text-sm text-muted">By event date, pending and accepted</p>
          <div className="mt-3 h-44"><ResponsiveContainer><BarChart data={cel.weeks}><CartesianGrid stroke={GRID} vertical={false} /><XAxis dataKey="week" tick={AXIS} axisLine={false} tickLine={false} /><YAxis allowDecimals={false} tick={AXIS} axisLine={false} tickLine={false} width={24} /><Tooltip {...TIP} /><BarsWithPeak data={cel.weeks} dataKey="bookings" name="Celebrations" /></BarChart></ResponsiveContainer></div>
        </div>
      </section>

      <section className="grid gap-6 lg:grid-cols-3">
        <div className="card p-5 lg:col-span-2">
          <h2>Busiest hours</h2>
          <div className="mt-3 h-64"><ResponsiveContainer><BarChart data={hours}><CartesianGrid stroke={GRID} vertical={false} /><XAxis dataKey="hour" tick={AXIS} axisLine={false} tickLine={false} interval={1} /><YAxis allowDecimals={false} tick={AXIS} axisLine={false} tickLine={false} width={24} /><Tooltip {...TIP} /><BarsWithPeak data={hours} dataKey="orders" name="Orders" /></BarChart></ResponsiveContainer></div>
        </div>
        <div className="card p-5">
          <h2>Top items <span className="ml-1 text-sm font-normal text-muted">units sold</span></h2>
          {topItems.length === 0 && <p className="mt-3 text-sm text-muted">Nothing sold yet.</p>}
          <ol className="mt-2">
            {topItems.map((i) => (
              <li key={i.name} className="py-2">
                <div className="flex justify-between gap-3 text-sm"><span>{i.name}</span><span className="num text-subtle">{i.qty}</span></div>
                <div className="mt-1.5 h-1 rounded-full bg-raised"><div className="h-1 rounded-full bg-charcoal" style={{ width: `${(i.qty / topMax) * 100}%` }} /></div>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <section className="card p-5">
        <h2>Business impact</h2>
        <div className="mt-4 grid grid-cols-2 gap-6 md:grid-cols-4">
          {[['GMV', rupees(impact.gmv)], [`Swiggy commission (${impact.commissionRate * 100}%)`, rupees(impact.commission)], [`Variable cost (${rupees(impact.variableCostPerOrder)}/order)`, rupees(impact.variableCost)], ['Contribution', rupees(impact.contribution), true]].map(([t, v, key]) => (
            <div key={t}><div className="label">{t}</div><div className={`num mt-1 text-[22px] font-medium leading-tight ${key ? 'text-ink' : ''}`}>{v}</div></div>
          ))}
        </div>
        <p className="mt-5 text-sm text-subtle">Celebrations: {impact.celebration.bookingsPerMonth} bookings per month × {rupees(impact.celebration.avgBooking)} × {impact.commissionRate * 100}% commission = <b className="num font-medium text-charcoal">{rupees(impact.celebration.monthlyCommission)}</b> per month.</p>
        <p className="mt-2 text-sm text-subtle">Accepted bookings so far: {cel.accepted.count} worth {rupees(cel.accepted.value)}, commission at the same rate <b className="num font-medium text-charcoal">{rupees(cel.accepted.commission)}</b>.</p>
        {d.adjustments && d.adjustments.orders > 0 && <p className="mt-2 text-sm text-subtle">Cashier adjustments (free birthday items and discounts): {d.adjustments.orders} orders, {rupees(d.adjustments.value)} given in total.</p>}
        <p className="mt-4 text-xs text-muted">Illustrative assumptions, not actual Swiggy rates. Based on {impact.orders} stored demo orders. Merchants see masked IDs and totals, never a student&rsquo;s food history.</p>
      </section>
    </main>
  );
}
