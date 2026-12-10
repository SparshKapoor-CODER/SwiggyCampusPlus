import { useEffect, useState } from 'react';
import { api, rupees } from '../lib/api.js';
import Badge from '../components/Badge.jsx';

export default function Student() {
  const [me, setMe] = useState(null);
  const [orders, setOrders] = useState([]);
  const [code, setCode] = useState(null); // { code, left }
  const [err, setErr] = useState('');
  useEffect(() => { api.studentMe().then(setMe).catch((e) => setErr(e.message)); api.studentOrders().then((r) => setOrders(r.orders)).catch(() => {}); }, []);
  useEffect(() => {
    if (!code) return;
    const t = setInterval(() => setCode((c) => (c && c.left > 1 ? { ...c, left: c.left - 1 } : null)), 1000);
    return () => clearInterval(t);
  }, [code?.code]);

  return (
    <main className="mx-auto max-w-[420px] p-6">
      <div className="flex items-center gap-3"><h1 className="text-2xl font-semibold">{me ? `Hi, ${me.name}` : 'Student'}</h1><Badge /></div>
      {err && <p className="mt-2 text-sm text-red-600">{err}</p>}
      <section className="mt-4 rounded-2xl bg-tint p-4">
        <h2 className="font-medium">Show at the counter</h2>
        <p className="text-sm text-muted">The cashier needs this one-time code to load your profile. It works once and expires in 2 minutes.</p>
        {code ? (
          <div className="mt-3 text-center"><div className="text-4xl font-bold tracking-widest">{code.code}</div><div className="text-xs text-muted">expires in {code.left}s</div></div>
        ) : (
          <button className="mt-3 w-full rounded-full bg-swiggy py-2 font-medium text-white" onClick={() => api.shareCode().then((r) => setCode({ code: r.code, left: r.expiresIn })).catch((e) => setErr(e.message))}>Show my code</button>
        )}
      </section>
      {me && (
        <section className="mt-4 rounded-2xl border border-gray-200 p-4 text-sm">
          <div className="flex justify-between"><span className="text-muted">ID</span><span>{me.regNoMasked}</span></div>
          <div className="flex justify-between"><span className="text-muted">Diet (declared)</span><span>{me.diet}</span></div>
          <div className="flex justify-between"><span className="text-muted">Budget</span><span>{rupees(me.budget.min)} to {rupees(me.budget.max)}</span></div>
          <p className="mt-3 rounded-lg bg-tint p-2 text-xs text-muted">No device profiling. Prices are the same for everyone.</p>
        </section>
      )}
      <section className="mt-4">
        <h2 className="font-medium">Your orders</h2>
        {orders.length === 0 && <p className="text-sm text-muted">No orders yet.</p>}
        <ul className="mt-2 space-y-2">
          {orders.slice(0, 8).map((o) => (
            <li key={o.id} className="rounded-xl border border-gray-200 p-3 text-sm">
              <div className="flex justify-between"><span className="font-medium">{o.outlet}</span><span>{rupees(o.total)}</span></div>
              <div className="text-muted">{o.items.map((i) => `${i.name} x${i.qty}`).join(', ')}</div>
              <div className="text-xs text-muted">{new Date(o.ts).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })}</div>
            </li>
          ))}
        </ul>
      </section>
    </main>
  );
}
