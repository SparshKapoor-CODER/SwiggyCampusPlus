// In-memory store loaded from data/*.json, with live changes persisted to data/runtime/state.json
// so a demo survives a restart. "reset()" wipes the runtime file and reloads the seed.
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const DATA = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', 'data');
const RUNTIME = path.join(DATA, 'runtime', 'state.json');
const readJson = (f) => JSON.parse(fs.readFileSync(path.join(DATA, f), 'utf8'));

export const outlets = readJson('outlets.json');
export const staff = readJson('staff.json');
export const menus = Object.fromEntries(outlets.map((o) => [o.id, readJson(`menus/${o.id}.json`)]));

let state;
function loadSeed() {
  return { students: readJson('students.json'), orders: readJson('orders.json'), kots: [], bookings: [], audit: [], devices: [], tickets: [], overrides: [], searches: [] };
}
function load() {
  if (process.env.CAMPUS_NO_PERSIST) { state = loadSeed(); return; }
  try { state = JSON.parse(fs.readFileSync(RUNTIME, 'utf8')); } catch { state = loadSeed(); }
  state.audit ??= []; state.kots ??= []; state.bookings ??= []; state.devices ??= []; state.tickets ??= []; state.overrides ??= []; state.searches ??= [];
}
function persist() {
  if (process.env.CAMPUS_NO_PERSIST) return; // tests must never touch the demo's runtime file
  if (db) { queue = queue.then(sync).catch((e) => console.error('database save failed:', e.message)); return; }
  fs.mkdirSync(path.dirname(RUNTIME), { recursive: true });
  fs.writeFileSync(RUNTIME, JSON.stringify(state));
}

// With DATABASE_URL set, Neon holds the data: one table per collection, one JSON row per record.
// Reads stay in memory (single server); each save writes only the rows that changed.
const KEYS = {
  students: (r) => r.regNo, orders: (r) => r.id, kots: (r) => r.orderId, bookings: (r) => r.id,
  devices: (r) => r.id, // student device sessions (email login), 90 days
  tickets: (r) => r.id, // Phase C: app orders waiting for the counter (open -> at_counter -> awaiting_payment -> paid)
  overrides: (r) => r.id, // Phase C: items an outlet marked out of stock ("outletId:itemId")
  searches: (r) => r.id, // anonymous search text for the NLP test set: { id, text, ts }
  audit: (r) => crypto.createHash('sha1').update(JSON.stringify(r)).digest('hex'),
};
const saved = Object.fromEntries(Object.keys(KEYS).map((t) => [t, new Map()])); // what the database has now
let db = null;
let queue = Promise.resolve();

async function sync() {
  for (const [table, keyOf] of Object.entries(KEYS)) {
    const now = new Map(state[table].map((r) => [String(keyOf(r)), JSON.stringify(r)]));
    const changed = [...now].filter(([id, json]) => saved[table].get(id) !== json).map(([id, json]) => ({ id, data: JSON.parse(json) }));
    const gone = [...saved[table].keys()].filter((id) => !now.has(id));
    if (gone.length) await db.query(`delete from ${table} where id = any($1)`, [gone]);
    if (changed.length) await db.query(`insert into ${table} (id, data) select id, data from jsonb_to_recordset($1::jsonb) as x(id text, data jsonb) on conflict (id) do update set data = excluded.data`, [JSON.stringify(changed)]);
    saved[table] = now;
  }
}

async function loadDb() {
  const { default: pg } = await import('pg');
  db = new pg.Pool({ connectionString: process.env.DATABASE_URL, max: 3 });
  db.on('error', (e) => console.error('database connection:', e.message));
  const loaded = {};
  for (const table of Object.keys(KEYS)) {
    await db.query(`create table if not exists ${table} (seq bigserial, id text primary key, data jsonb not null)`);
    const { rows } = await db.query(`select id, data from ${table} order by seq`);
    loaded[table] = rows.map((r) => r.data);
    saved[table] = new Map(rows.map((r) => [r.id, JSON.stringify(r.data)]));
  }
  if (!loaded.students.length) { state = loadSeed(); await sync(); return; } // first run: seed the database
  loaded.orders.sort((a, b) => new Date(a.ts) - new Date(b.ts)); // combo engine expects oldest first
  state = loaded;
}

if (process.env.DATABASE_URL && !process.env.CAMPUS_NO_PERSIST) await loadDb();
else load();

export const getState = () => state;
export const getStudent = (regNo) => state.students.find((s) => s.regNo.toLowerCase() === String(regNo).toLowerCase());
export const ordersOf = (regNo) => state.orders.filter((o) => o.regNo === regNo);
export function save() { persist(); }
// Reset restores the seed (tickets and out-of-stock marks go too) but keeps device sessions, so pressing Reset before a demo
// does not sign the phone out. The runtime file is only deleted outside tests, so a test can never wipe the demo state.
// Accounts students created themselves in the app (selfSignup) are kept too, so Reset never deletes a real sign-up.
export function reset() {
  const devices = state.devices || [];
  const signedUp = state.students.filter((s) => s.selfSignup);
  if (!process.env.CAMPUS_NO_PERSIST) fs.rmSync(RUNTIME, { force: true });
  const searches = state.searches || []; // collected queries are real data, so Reset keeps them
  state = loadSeed(); state.searches = searches; state.devices = devices; state.students.push(...signedUp); persist();
}

export function addOrder(o) { state.orders.push(o); persist(); }
export function addStudent(s) { state.students.push(s); persist(); } // self sign-up (emailOtp.js)
export function addKot(k) { state.kots.push(k); persist(); }
// Audit log keeps masked IDs only, never food history.
export function addAudit(a) { state.audit.push({ ts: new Date().toISOString(), ...a }); if (state.audit.length > 500) state.audit.splice(0, state.audit.length - 500); persist(); }

// Search log: text and time only. The random id is just the database key and links to nobody.
export function addSearch(text) { state.searches.push({ id: crypto.randomUUID(), text, ts: new Date().toISOString() }); persist(); }

// Device sessions: { id, regNo, createdAt, exp (ms) }. Expired ones are dropped whenever a new one is added.
export const getDevice = (id) => state.devices.find((d) => d.id === id);
export function addDevice(d) { state.devices = state.devices.filter((x) => x.exp > Date.now()); state.devices.push(d); persist(); }
export function removeDevice(id) { state.devices = state.devices.filter((d) => d.id !== id); persist(); }

// Tickets are plain objects edited in place by tickets.js, which calls save() afterwards.
export const getTicket = (id) => state.tickets.find((t) => t.id === id);
export function addTicket(t) { state.tickets.push(t); persist(); }

// Staff availability marks, one per outlet and item: { id: "outletId:itemId", outletId, itemId, by, ts, on? }.
// Without "on" the item is switched off (out of stock). With on: true, staff switched on an item the menu file lists as unavailable.
const marks = (outletId) => state.overrides.filter((o) => o.outletId === outletId);
export const outOfStock = (outletId) => marks(outletId).filter((o) => !o.on);
export const switchedOn = (outletId) => marks(outletId).filter((o) => o.on);
function setMark(outletId, itemId, by, extra = {}) {
  const id = `${outletId}:${itemId}`;
  state.overrides = state.overrides.filter((o) => o.id !== id);
  state.overrides.push({ id, outletId, itemId, by, ts: new Date().toISOString(), ...extra });
  persist();
}
export const setOutOfStock = (outletId, itemId, by) => setMark(outletId, itemId, by);
export const setSwitchedOn = (outletId, itemId, by) => setMark(outletId, itemId, by, { on: true });
export function clearOutOfStock(outletId, itemId) {
  const id = `${outletId}:${itemId}`;
  if (state.overrides.some((o) => o.id === id)) { state.overrides = state.overrides.filter((o) => o.id !== id); persist(); }
}
