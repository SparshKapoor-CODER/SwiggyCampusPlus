const KEY = 'campus_session';
export const getSession = () => { try { return JSON.parse(sessionStorage.getItem(KEY)); } catch { return null; } };
export const setSession = (s) => (s ? sessionStorage.setItem(KEY, JSON.stringify(s)) : sessionStorage.removeItem(KEY));

const FRIENDLY = {
  'invalid-credentials': 'Wrong ID, PIN or OTP.',
  'too-many-attempts': 'Too many attempts. Wait a minute and try again.',
  'too-many-requests': 'Slow down for a moment and try again.',
  'invalid-or-expired-code': 'Code is wrong or expired. Ask the student for a new code.',
  'session-invalid': 'This student session expired. Verify the student again.',
  'diet-mismatch': 'That item does not match the student\'s declared diet.',
  'item-unavailable': 'That item is not available right now.',
  'item-not-on-this-menu': 'That item is not on this outlet\'s menu.',
  'not-allowed': 'Your role cannot do that.',
};

async function req(path, { method = 'GET', body } = {}) {
  const s = getSession();
  const r = await fetch(path, { method, headers: { 'Content-Type': 'application/json', ...(s ? { Authorization: `Bearer ${s.token}` } : {}) }, body: body ? JSON.stringify(body) : undefined });
  const data = await r.json().catch(() => ({}));
  if (r.status === 401 && s) { setSession(null); window.dispatchEvent(new Event('campus-logout')); }
  if (!r.ok) throw new Error(FRIENDLY[data.error] || data.error || r.statusText);
  return data;
}
const post = (path, body) => req(path, { method: 'POST', body });

export const api = {
  health: () => req('/api/health'),
  loginStaff: (b) => post('/api/auth/staff', b),
  loginStudent: (b) => post('/api/auth/student', b),
  studentMe: () => req('/api/student/me'),
  studentOrders: () => req('/api/student/orders'),
  shareCode: () => post('/api/student/share-code'),
  posMenu: () => req('/api/pos/menu'),
  demoScan: () => post('/api/demo/scan'),
  posLookup: (b) => post('/api/pos/lookup', b),
  posCombos: (b) => post('/api/pos/combos', b),
  posQuote: (b) => post('/api/pos/quote', b),
  posOrder: (b) => post('/api/pos/orders', b),
  merchantSummary: () => req('/api/merchant/summary'),
  merchantSetStatus: (orderId, status) => post(`/api/merchant/orders/${encodeURIComponent(orderId)}/status`, { status }),
  merchantReset: () => post('/api/merchant/reset'),
};
export const rupees = (n) => '\u20B9' + new Intl.NumberFormat('en-IN').format(n);
