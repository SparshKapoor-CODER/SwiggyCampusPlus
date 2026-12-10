import { NavLink, useNavigate } from 'react-router-dom';
import { useAuth, HOME } from '../lib/auth.jsx';

const LABEL = { cashier: 'Cashier POS', student: 'Student', merchant: 'Merchant' };
export default function TopBar() {
  const { session, logout } = useAuth();
  const nav = useNavigate();
  return (
    <header className="no-print bg-charcoal px-6 py-3 flex items-center gap-4">
      <span className="font-semibold text-white">Swiggy <span className="text-swiggy">Campus+</span></span>
      {session && (
        <>
          <NavLink to={HOME[session.role]} className="ml-4 px-3 py-1.5 rounded-full text-sm bg-swiggy text-white">{LABEL[session.role]}</NavLink>
          <div className="ml-auto flex items-center gap-3 text-sm text-white/80">
            <span>{session.name}{session.outletName ? ` \u00B7 ${session.outletName}` : ''}</span>
            <button className="rounded-full border border-white/30 px-3 py-1 hover:bg-white/10" onClick={() => { logout(); nav('/login'); }}>Log out</button>
          </div>
        </>
      )}
    </header>
  );
}
