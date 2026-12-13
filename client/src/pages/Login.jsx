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
    <main className="mx-auto flex min-h-[calc(100vh-56px)] max-w-sm flex-col justify-center px-6 py-12">
      <div className="flex items-center gap-3"><h1>Sign in</h1><Badge /></div>
      <p className="mt-2 text-sm text-subtle">Simulated sign-in for the prototype. A real version would use college login or a Swiggy account OTP.</p>
      <div role="tablist" className="mt-6 flex gap-6 border-b border-line">
        {['staff', 'student'].map((t) => (
          <button key={t} role="tab" aria-selected={tab === t} onClick={() => { setTab(t); setErr(''); setId(''); setSecret(''); }}
            className={`-mb-px border-b-2 pb-2 text-sm transition-colors duration-150 ease-ui ${tab === t ? 'border-swiggy font-medium text-charcoal' : 'border-transparent text-muted hover:text-charcoal'}`}>
            {t === 'staff' ? 'Cafe staff' : 'Student'}
          </button>
        ))}
      </div>
      <form className="mt-6 space-y-4" onSubmit={(e) => { e.preventDefault(); go(() => (tab === 'staff' ? auth.loginStaff(id.trim(), secret) : auth.loginStudent(id.trim(), secret))); }}>
        <label className="block"><span className="label">{tab === 'staff' ? 'Staff ID' : 'Registration number'}</span>
          <input className="field mt-1 w-full" autoComplete="username" value={id} onChange={(e) => setId(e.target.value)} /></label>
        <label className="block"><span className="label">{tab === 'staff' ? 'PIN' : 'OTP'}</span>
          <input className="field mt-1 w-full" type="password" autoComplete="one-time-code" value={secret} onChange={(e) => setSecret(e.target.value)} /></label>
        <button className="btn btn-primary w-full">Sign in</button>
      </form>
      {err && <p role="alert" className="mt-4 text-sm text-bad">{err}</p>}
      {demo && (
        <div className="card mt-8 p-4">
          <div className="mb-3 flex items-center gap-2 text-sm font-medium">Demo mode <Badge /></div>
          <div className="flex flex-wrap gap-2">
            {DEMO.map((d) => <button key={d.label} className="btn btn-secondary h-8 px-3" onClick={() => go(() => d.run(auth))}>{d.label}</button>)}
          </div>
        </div>
      )}
    </main>
  );
}
