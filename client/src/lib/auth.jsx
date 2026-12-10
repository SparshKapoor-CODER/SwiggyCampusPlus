import { createContext, useContext, useEffect, useState } from 'react';
import { api, getSession, setSession } from './api.js';

const Ctx = createContext(null);
export const useAuth = () => useContext(Ctx);
export const HOME = { cashier: '/pos', student: '/student', merchant: '/merchant' };

export function AuthProvider({ children }) {
  const [session, setS] = useState(getSession());
  useEffect(() => { const f = () => setS(null); window.addEventListener('campus-logout', f); return () => window.removeEventListener('campus-logout', f); }, []);
  const save = (s) => { setSession(s); setS(s); return s; };
  return (
    <Ctx.Provider value={{
      session,
      loginStaff: async (staffId, pin) => save(await api.loginStaff({ staffId, pin })),
      loginStudent: async (regNo, otp) => save(await api.loginStudent({ regNo, otp })),
      logout: () => save(null),
    }}>{children}</Ctx.Provider>
  );
}
