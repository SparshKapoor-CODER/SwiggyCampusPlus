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
    <main className="mx-auto max-w-[420px] px-6 py-8">
      <div className="flex items-center gap-3"><h1>{me ? `Hi, ${me.name}` : 'Student'}</h1><Badge /></div>
      {err && <p role="alert" className="mt-2 text-sm text-bad">{err}</p>}
      <section className="card mt-6 p-5">
        <h2>Show at the counter</h2>
        <p className="mt-1 text-sm text-subtle">The cashier needs this one-time code to load your profile. It works once and expires in 2 minutes.</p>
        {code ? (
          <div className="mt-4 text-center"><div className="font-mono text-4xl font-medium tracking-[0.2em]">{code.code}</div><div className="label mt-1 tabular-nums">expires in {code.left}s</div></div>
        ) : (
          <button className="btn btn-primary mt-4 w-full" onClick={() => api.shareCode().then((r) => setCode({ code: r.code, left: r.expiresIn })).catch((e) => setErr(e.message))}>Show my code</button>
        )}
      </section>
      {me && (
        <section className="card mt-4 divide-y divide-line text-sm">
          <div className="flex justify-between p-4"><span className="text-muted">ID</span><span className="font-mono">{me.regNoMasked}</span></div>
          <div className="flex justify-between p-4"><span className="text-muted">Diet (declared)</span><span>{me.diet}</span></div>
          <div className="flex justify-between p-4"><span className="text-muted">Budget</span><span className="tabular-nums">{rupees(me.budget.min)} to {rupees(me.budget.max)}</span></div>
          <p className="p-4 text-xs text-muted">No device profiling. Prices are the same for everyone.</p>
        </section>
      )}
      <section className="mt-8">
        <h2>Your orders</h2>
        {orders.length === 0 && <p className="mt-2 text-sm text-muted">No orders yet.</p>}
        <ul className="mt-3 space-y-2">
          {orders.slice(0, 8).map((o) => (
            <li key={o.id} className="card p-4 text-sm">
              <div className="flex justify-between"><span className="font-medium">{o.outlet}</span><span className="num">{rupees(o.total)}</span></div>
              <div className="mt-1 text-subtle">{o.items.map((i) => `${i.name} \u00D7 ${i.qty}`).join(', ')}</div>
              <div className="mt-1 text-xs text-muted">{new Date(o.ts).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })}</div>
            </li>
          ))}
        </ul>
      </section>
    </main>
  );
}
