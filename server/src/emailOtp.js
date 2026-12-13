// Student login by emailed one-time code (Phase B).
// Flow: request-code (email) -> 6-digit code by email -> verify-code -> 90-day device session.
// Rules: code stored hashed, 10 minutes, single use, 5 wrong attempts kill it, same reply for unknown emails,
// the email is sent in the background so response time does not reveal whether the email is registered.
// Create account (self sign-up): POST /api/auth/student/signup/request-code sends the same kind of code. The account is only
// created by verify-code, after the code proves the person owns the college email. Registration number comes from the email.
import crypto from 'node:crypto';
import * as store from './store.js';
import { sign, requireAuth, makeLimiter } from './auth.js';
import { maskRegNo } from './util.js';

const CODE_TTL_MS = 10 * 60_000;
const MAX_ATTEMPTS = 5;
const SESSION_TTL_SEC = 90 * 86400; // device stays signed in for about 90 days

const challenges = new Map(); // email -> { salt, hash, exp, attempts } (in memory; a restart just means "ask for a new code")

const makeLimits = () => ({
  reqIp: makeLimiter(10, 10 * 60_000),      // code requests per IP
  reqEmail: makeLimiter(3, 10 * 60_000),    // code requests per email
  reqCooldown: makeLimiter(1, 60_000),      // one request per email per minute
  verIp: makeLimiter(20, 10 * 60_000),      // verify attempts per IP
  verPair: makeLimiter(5, 10 * 60_000),     // verify attempts per IP + email
  signupIp: makeLimiter(5, 60 * 60_000),    // sign-up code requests per IP per hour
});
let limits = makeLimits();

const normEmail = (e) => (typeof e === 'string' ? e.trim().toLowerCase() : '');
const validEmail = (e) => e.length > 3 && e.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e);
const hashCode = (salt, code) => crypto.createHash('sha256').update(`${salt}:${code}`).digest();

// The owner's email comes from OWNER_EMAIL (never committed). Other students can carry an `email` field in their record.
function findStudent(email) {
  const students = store.getState().students;
  const owner = (process.env.OWNER_EMAIL || '').trim().toLowerCase();
  if (owner && email === owner) return students.find((s) => s.demo === 'owner');
  return students.find((s) => s.email && String(s.email).toLowerCase() === email);
}

// ---------- create account ----------
const DIETS = ['veg', 'eggetarian', 'non-veg'];
const NAME_RE = /^\p{L}[\p{L} .'-]{1,59}$/u;
const COLLEGE_LOCAL = /^[a-z0-9_-]+(?:\.[a-z0-9_-]+)*\.(\d{2}[a-z]{3}\d{5})$/; // name.24bai10017 (no + aliases)
const signupDomain = () => (process.env.SIGNUP_DOMAIN || 'vitbhopal.ac.in').trim().toLowerCase();

// Everything here depends only on what the person typed, so its errors reveal nothing about who has an account.
function readSignup(b) {
  const email = normEmail(b?.email);
  if (!validEmail(email)) return { error: 'email-invalid' };
  const [local, domain] = email.split('@');
  if (domain !== signupDomain()) return { error: 'email-domain' };
  const m = COLLEGE_LOCAL.exec(local);
  if (!m) return { error: 'email-not-college' };
  const name = String(b?.name ?? '').trim().replace(/\s+/g, ' ');
  if (!NAME_RE.test(name)) return { error: 'name-invalid' };
  const diet = b?.diet ?? 'veg';
  if (!DIETS.includes(diet)) return { error: 'diet-invalid' };
  return { email, name, diet, regNo: m[1].toUpperCase(), personalised: b?.personalised === true };
}

// Safe starting profile: the student's own diet, nothing guessed, birthday sharing off. Personalisation and history are on
// only if the student ticked the box on the sign-up form. Everything can be changed in My data.
function newStudent(p) {
  const outlet = store.outlets.find((o) => o.id === 'bistro') ?? store.outlets[0];
  return {
    regNo: p.regNo, name: p.name, email: p.email, diet: p.diet, budget: { min: 20, max: 100 }, birthday: null, favourites: [],
    consent: { personalisation: p.personalised, birthday: false, history: p.personalised }, dontShow: [],
    primaryOutlet: outlet.id, demo: false, selfSignup: true, createdAt: new Date().toISOString(),
  };
}

// ---------- mail ----------
let transporter = null;
async function defaultMailer({ to, code }) {
  const user = process.env.SMTP_USER, pass = process.env.SMTP_PASS;
  if (!user || !pass) throw new Error('SMTP_USER / SMTP_PASS are not set');
  const { default: nodemailer } = await import('nodemailer');
  transporter ??= nodemailer.createTransport({ service: 'gmail', auth: { user, pass } });
  await transporter.sendMail({
    from: `Campus+ <${user}>`,
    to,
    subject: 'Your Campus+ login code',
    text: `Your Campus+ login code is ${code}.\n\nIt works for 10 minutes and only once. If you did not ask for it, ignore this email.\n\n(Prototype: simulated, no real Swiggy service.)`,
  });
}
let mailer = defaultMailer;

// ---------- routes ----------
export function registerStudentAuthRoutes(app) {
  app.post('/api/auth/student/request-code', (req, res) => {
    const email = normEmail(req.body?.email);
    if (!validEmail(email)) return res.status(400).json({ error: 'email-invalid' });
    const ip = String(req.ip);
    // The same limits apply to every email, registered or not, so a 429 reveals nothing.
    if (limits.reqIp.blocked(ip) || limits.reqEmail.blocked(email) || limits.reqCooldown.blocked(email)) return res.status(429).json({ error: 'too-many-requests' });
    limits.reqIp.hit(ip); limits.reqEmail.hit(email); limits.reqCooldown.hit(email);

    const s = findStudent(email);
    if (s) {
      const code = String(crypto.randomInt(0, 1_000_000)).padStart(6, '0');
      const salt = crypto.randomBytes(16).toString('hex');
      challenges.set(email, { salt, hash: hashCode(salt, code), exp: Date.now() + CODE_TTL_MS, attempts: 0 });
      store.addAudit({ actor: maskRegNo(s.regNo), action: 'login-code-requested' });
      // Background send: the reply below is identical and equally fast for unknown emails.
      Promise.resolve().then(() => mailer({ to: email, code })).catch((e) => console.error('login email failed:', e.message));
    }
    res.json({ ok: true, expiresIn: CODE_TTL_MS / 1000 });
  });

  // Create account, step 1. Same code, same limits, same reply for everyone with a valid-looking college email.
  // An existing account just gets a normal login code. A registration number already used by a different email gets no mail.
  app.post('/api/auth/student/signup/request-code', (req, res) => {
    const p = readSignup(req.body);
    if (p.error) return res.status(400).json({ error: p.error });
    const ip = String(req.ip);
    if (limits.reqIp.blocked(ip) || limits.signupIp.blocked(ip) || limits.reqEmail.blocked(p.email) || limits.reqCooldown.blocked(p.email)) return res.status(429).json({ error: 'too-many-requests' });
    limits.reqIp.hit(ip); limits.signupIp.hit(ip); limits.reqEmail.hit(p.email); limits.reqCooldown.hit(p.email);

    const existing = findStudent(p.email);
    if (existing || !store.getStudent(p.regNo)) {
      const code = String(crypto.randomInt(0, 1_000_000)).padStart(6, '0');
      const salt = crypto.randomBytes(16).toString('hex');
      challenges.set(p.email, { salt, hash: hashCode(salt, code), exp: Date.now() + CODE_TTL_MS, attempts: 0, signup: existing ? null : p });
      store.addAudit({ actor: maskRegNo(existing ? existing.regNo : p.regNo), action: 'signup-code-requested' });
      Promise.resolve().then(() => mailer({ to: p.email, code })).catch((e) => console.error('login email failed:', e.message));
    }
    res.json({ ok: true, expiresIn: CODE_TTL_MS / 1000 });
  });

  app.post('/api/auth/student/verify-code', (req, res) => {
    const email = normEmail(req.body?.email);
    const code = String(req.body?.code ?? '').trim();
    const ip = String(req.ip), pair = `${ip}|${email}`;
    if (limits.verIp.blocked(ip) || limits.verPair.blocked(pair)) return res.status(429).json({ error: 'too-many-attempts' });
    limits.verIp.hit(ip);

    const ch = challenges.get(email);
    let ok = false;
    if (ch && validEmail(email) && /^\d{6}$/.test(code) && ch.exp > Date.now()) {
      const a = hashCode(ch.salt, code);
      ok = crypto.timingSafeEqual(a, ch.hash);
    }
    if (!ok) {
      limits.verPair.hit(pair);
      if (ch) { ch.attempts++; if (ch.attempts >= MAX_ATTEMPTS || ch.exp <= Date.now()) challenges.delete(email); }
      return res.status(401).json({ error: 'invalid-or-expired-code' });
    }
    challenges.delete(email); // single use
    limits.verPair.clear(pair);
    let s = findStudent(email);
    if (!s && ch.signup) { // Create account, step 2: the code proved the email, so the account is made now.
      if (store.getStudent(ch.signup.regNo)) return res.status(401).json({ error: 'invalid-or-expired-code' });
      s = newStudent(ch.signup);
      store.addStudent(s);
      store.addAudit({ actor: maskRegNo(s.regNo), action: 'student-signup' });
    }
    if (!s) return res.status(401).json({ error: 'invalid-or-expired-code' });

    const sid = crypto.randomBytes(16).toString('hex');
    const exp = Date.now() + SESSION_TTL_SEC * 1000;
    store.addDevice({ id: sid, regNo: s.regNo, createdAt: new Date().toISOString(), exp });
    store.addAudit({ actor: maskRegNo(s.regNo), action: 'student-login-email' });
    res.json({ token: sign({ role: 'student', sub: s.regNo, sid }, SESSION_TTL_SEC), role: 'student', name: s.name, expiresAt: new Date(exp).toISOString() });
  });

  // Logout removes the device session, so the token stops working at once (student tokens only; staff tokens just expire).
  app.post('/api/auth/logout', requireAuth('student', 'cashier', 'merchant'), (req, res) => {
    if (req.auth.sid) store.removeDevice(req.auth.sid);
    store.addAudit({ actor: req.auth.role === 'student' ? maskRegNo(req.auth.sub) : req.auth.sub, action: 'logout' });
    res.json({ ok: true });
  });
}

// Student routes use this instead of requireAuth('student'): a token with a device id must still have a live device session.
// Tokens from the old demo login have no device id and keep working until that login is removed.
const liveSession = (req, res, next) => {
  const sid = req.auth.sid;
  if (sid) {
    const d = store.getDevice(sid);
    if (!d || d.exp < Date.now() || d.regNo !== req.auth.sub) return res.status(401).json({ error: 'not-signed-in' });
  }
  next();
};
export const requireStudent = [requireAuth('student'), liveSession];

// For tests only.
export const testHooks = {
  setMailer: (fn) => { mailer = fn; },
  reset: () => { challenges.clear(); limits = makeLimits(); mailer = defaultMailer; },
  expire: (email) => { const c = challenges.get(email); if (c) c.exp = 0; },
  peek: (email) => challenges.get(email),
};