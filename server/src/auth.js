// SIMULATED authentication for the prototype: HMAC-signed short-lived tokens (Node crypto, no extra dependency).
// The server, not the UI, enforces who can call what. A real version would use college SSO / OTP and real consent records.
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const RUNTIME_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', 'data', 'runtime');

function loadSecret() {
  if (process.env.AUTH_SECRET) return process.env.AUTH_SECRET;
  if (process.env.CAMPUS_NO_PERSIST) return crypto.randomBytes(32).toString('hex');
  const f = path.join(RUNTIME_DIR, 'secret.txt');
  try { return fs.readFileSync(f, 'utf8').trim(); } catch { /* create below */ }
  const s = crypto.randomBytes(32).toString('hex');
  fs.mkdirSync(RUNTIME_DIR, { recursive: true });
  fs.writeFileSync(f, s, { mode: 0o600 });
  return s;
}
const SECRET = loadSecret();
const mac = (body) => crypto.createHmac('sha256', SECRET).update(body).digest();

export function sign(payload, ttlSec) {
  const body = Buffer.from(JSON.stringify({ ...payload, exp: Math.floor(Date.now() / 1000) + ttlSec })).toString('base64url');
  return `${body}.${mac(body).toString('base64url')}`;
}

export function verify(token) {
  if (typeof token !== 'string') return null;
  const [body, sig] = token.split('.');
  if (!body || !sig) return null;
  const a = mac(body), b = Buffer.from(sig, 'base64url');
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  try { const p = JSON.parse(Buffer.from(body, 'base64url').toString()); return p.exp > Date.now() / 1000 ? p : null; } catch { return null; }
}

// Route guard: 401 with no/invalid token, 403 when the role is not allowed.
export const requireAuth = (...roles) => (req, res, next) => {
  const m = /^Bearer (.+)$/.exec(req.headers.authorization || '');
  const p = m && verify(m[1]);
  if (!p) return res.status(401).json({ error: 'not-signed-in' });
  if (!roles.includes(p.role)) return res.status(403).json({ error: 'not-allowed' });
  req.auth = p;
  next();
};

export function pinMatches(pin, staff) {
  if (typeof pin !== 'string' || pin.length > 32) return false;
  const h = crypto.scryptSync(pin, staff.salt, 32), want = Buffer.from(staff.hash, 'hex');
  return h.length === want.length && crypto.timingSafeEqual(h, want);
}

// Tiny in-memory limiter. blocked() before checking credentials, hit() on failure, clear() on success.
export function makeLimiter(max, windowMs) {
  const m = new Map();
  const live = (k) => { const e = m.get(k); if (e && e.reset > Date.now()) return e; m.delete(k); return null; };
  return {
    blocked: (k) => (live(k)?.n || 0) >= max,
    hit: (k) => { const e = live(k) || { n: 0, reset: Date.now() + windowMs }; e.n++; m.set(k, e); },
    clear: (k) => m.delete(k),
  };
}
