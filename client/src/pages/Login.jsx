import { useEffect, useState } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import { api } from '../lib/api.js';
import { useAuth, HOME } from '../lib/auth.jsx';
import Badge from '../components/Badge.jsx';

// Demo shortcuts (shown only when the server is in demo mode). Demo PINs are fictional and also listed in the README.
const DEMO = [
  { label: 'Demo cashier (Bistro)', run: (a) => a.loginStaff('cashier-bistro', '2468') },
  { label: 'Demo student (Sparsh)', run: (a) => a.loginStudent('24BAI10017', '123456') },
  { label: 'Demo merchant (Bistro)', run: (a) => a.loginStaff('merchant-bistro', '1357') },
];
const input = 'w-full rounded-xl border border-gray-300 px-3 py-2 focus:outline-none focus:border-swiggy';

export default function Login() {
  const auth = useAuth();
  const nav = useNavigate();
  const [tab, setTab] = useState('staff');
  const [id, setId] = useState('');
  const [secret, setSecret] = useState('');
  const [err, setErr] = useState('');
  const [demo, setDemo] = useState(false);
  useEffect(() => { api.health().then((h) => setDemo(h.demoMode)).catch(() => {}); }, []);
  if (auth.session) return <Navigate to={HOME[auth.session.role]} replace />;

  const go = async (fn) => { setErr(''); try { const s = await fn(); nav(HOME[s.role]); } catch (e) { setErr(e.message); } };
  return (
    <main className="mx-auto max-w-md p-6">
      <div className="flex items-center gap-3"><h1 className="text-2xl font-semibold">Sign in</h1><Badge /></div>
      <p className="mt-1 text-sm text-muted">Simulated sign-in for the prototype. A real version would use college login or a Swiggy account OTP.</p>
      <div className="mt-4 flex gap-2">
        {['staff', 'student'].map((t) => (
          <button key={t} onClick={() => { setTab(t); setErr(''); setId(''); setSecret(''); }} className={`rounded-full px-4 py-1.5 text-sm ${tab === t ? 'bg-swiggy text-white' : 'bg-tint text-charcoal'}`}>{t === 'staff' ? 'Cafe staff' : 'Student'}</button>
        ))}
      </div>
      <form className="mt-4 space-y-3" onSubmit={(e) => { e.preventDefault(); go(() => (tab === 'staff' ? auth.loginStaff(id.trim(), secret) : auth.loginStudent(id.trim(), secret))); }}>
        <input className={input} placeholder={tab === 'staff' ? 'Staff ID' : 'Registration number'} value={id} onChange={(e) => setId(e.target.value)} />
        <input className={input} type="password" placeholder={tab === 'staff' ? 'PIN' : 'OTP'} value={secret} onChange={(e) => setSecret(e.target.value)} />
        <button className="w-full rounded-full bg-swiggy py-2 font-medium text-white">Sign in</button>
      </form>
      {err && <p className="mt-3 text-sm text-red-600">{err}</p>}
      {demo && (
        <div className="mt-6 rounded-2xl bg-tint p-4">
          <div className="mb-2 flex items-center gap-2 text-sm font-medium">Demo mode <Badge /></div>
          <div className="flex flex-wrap gap-2">
            {DEMO.map((d) => <button key={d.label} className="rounded-full border border-swiggy px-3 py-1 text-sm text-swiggy hover:bg-white" onClick={() => go(() => d.run(auth))}>{d.label}</button>)}
          </div>
        </div>
      )}
    </main>
  );
}
