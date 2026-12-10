// In-memory store loaded from data/*.json, with live changes persisted to data/runtime/state.json
// so a demo survives a restart. "reset()" wipes the runtime file and reloads the seed.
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
  return { students: readJson('students.json'), orders: readJson('orders.json'), kots: [], bookings: [], audit: [] };
}
function load() {
  if (process.env.CAMPUS_NO_PERSIST) { state = loadSeed(); return; }
  try { state = JSON.parse(fs.readFileSync(RUNTIME, 'utf8')); } catch { state = loadSeed(); }
  state.audit ??= []; state.kots ??= []; state.bookings ??= [];
}
function persist() {
  if (process.env.CAMPUS_NO_PERSIST) return; // tests must never touch the demo's runtime file
  fs.mkdirSync(path.dirname(RUNTIME), { recursive: true });
  fs.writeFileSync(RUNTIME, JSON.stringify(state));
}
load();

export const getState = () => state;
export const getStudent = (regNo) => state.students.find((s) => s.regNo.toLowerCase() === String(regNo).toLowerCase());
export const ordersOf = (regNo) => state.orders.filter((o) => o.regNo === regNo);
export function save() { persist(); }
export function reset() { fs.rmSync(RUNTIME, { force: true }); state = loadSeed(); }

export function addOrder(o) { state.orders.push(o); persist(); }
export function addKot(k) { state.kots.push(k); persist(); }
// Audit log keeps masked IDs only, never food history.
export function addAudit(a) { state.audit.push({ ts: new Date().toISOString(), ...a }); if (state.audit.length > 500) state.audit.splice(0, state.audit.length - 500); persist(); }
