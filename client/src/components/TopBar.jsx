import { NavLink, useNavigate } from 'react-router-dom';
import { useAuth, HOME } from '../lib/auth.jsx';

const LABEL = { cashier: 'Cashier POS', student: 'Student', merchant: 'Merchant' };
export default function TopBar() {
  const { session, logout } = useAuth();
  const nav = useNavigate();
  return (
    <header className="no-print border-b border-line bg-white">
      <div className="mx-auto flex h-14 max-w-[1280px] items-center gap-3 px-6">
        <img src="/assets/swiggy-1.svg" alt="Swiggy" className="h-6 w-auto" />
        <span className="text-base font-medium">Campus+</span>
        {session && (
          <>
            <NavLink to={HOME[session.role]} className="ml-3 text-sm text-muted transition-colors duration-150 ease-ui hover:text-charcoal">{LABEL[session.role]}</NavLink>
            <div className="ml-auto flex items-center gap-4 text-sm">
              <span className="text-subtle">{session.name}{session.outletName ? ` \u00B7 ${session.outletName}` : ''}</span>
              <button className="btn btn-secondary h-8" onClick={() => { logout(); nav('/login'); }}>Log out</button>
            </div>
          </>
        )}
      </div>
    </header>
  );
}
