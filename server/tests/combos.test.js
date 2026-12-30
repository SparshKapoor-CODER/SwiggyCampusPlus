import test from 'node:test';
import assert from 'node:assert/strict';
import { outlets, menus, getState } from '../src/store.js';
import { getCombos, buildCombos, validateLlmPick, dietAllows } from '../src/combos.js';
import { maskRegNo } from '../src/util.js';

const students = getState().students;
const BUDGETS = [20, 30, 50, 75, 100, 150, 200];
const now = new Date('2026-12-10T17:00:00');
delete process.env.LLM_PROVIDER; delete process.env.ANTHROPIC_API_KEY; delete process.env.GEMINI_API_KEY;

async function all(fn) {
  for (const s of students) for (const o of outlets) for (const b of BUDGETS) fn(s, o.id, b, await getCombos({ regNo: s.regNo, outletId: o.id, budget: b, now }));
}

test('every combo is within budget', async () => {
  await all((s, o, b, r) => { for (const c of r.combos) assert.ok(c.payable <= b, `${s.name}/${o}/Rs${b}: payable ${c.payable}`); });
});

test('diet is a hard filter (veg never sees egg/non-veg; eggetarian never non-veg)', async () => {
  await all((s, o, b, r) => {
    for (const c of r.combos) for (const it of c.items) {
      const diet = menus[o].items.find((m) => m.id === it.itemId).diet;
      assert.ok(dietAllows(s.diet, diet), `${s.diet} got ${diet} item ${it.name}`);
    }
  });
});

test('unavailable items never appear', async () => {
  await all((s, o, b, r) => {
    for (const c of r.combos) for (const it of c.items) assert.equal(menus[o].items.find((m) => m.id === it.itemId).available, true, it.name);
  });
  const u = menus.bistro.items.filter((i) => !i.available).map((i) => i.name);
  assert.ok(u.length > 0);
});

test('works with no API key: falls back to rule-based combos with reasons', async () => {
  process.env.LLM_PROVIDER = 'anthropic'; // provider chosen but no key
  const r = await getCombos({ regNo: '24BAI10017', outletId: 'bistro', budget: 100, now });
  delete process.env.LLM_PROVIDER;
  assert.ok(r.combos.length > 0);
  for (const c of r.combos) { assert.equal(c.source, 'rules'); assert.ok(c.reasons.length >= 2); }
});

test('prices are identical for every student (Campus Fair Price Promise)', async () => {
  await all((s, o, b, r) => {
    for (const c of r.combos) for (const it of c.items) assert.equal(it.price, menus[o].items.find((m) => m.id === it.itemId).price);
  });
  // Same combo, same total for two different students
  const find = async (reg) => (await getCombos({ regNo: reg, outletId: 'mayuri-ab1', budget: 100, now })).combos;
  const a = (await find('24BAI10017')).flatMap((c) => c.items.map((i) => [i.itemId, i.price]));
  const b = (await find('24BCS10102')).flatMap((c) => c.items.map((i) => [i.itemId, i.price]));
  for (const [id, p] of a) for (const [id2, p2] of b) if (id === id2) assert.equal(p, p2);
});

test('"not interested" items (dontShow) are respected', () => {
  const s = { ...students[0], dontShow: ['Masala Chai'] };
  const cs = buildCombos({ student: s, menu: menus.bistro, orders: [], budget: 100, now });
  assert.ok(cs.length > 0);
  for (const c of cs) assert.ok(!c.items.some((i) => i.name === 'Masala Chai'));
});

test('no personalisation consent -> no combos and no profile data used', async () => {
  const r = await getCombos({ regNo: '24BEC10103', outletId: 'mayuri-cafe', budget: 60, now });
  assert.equal(r.noConsent, true);
  assert.deepEqual(r.combos, []);
});

test('LLM output validation discards anything not provided or over budget', () => {
  const cands = [{ id: 'a', total: 80 }, { id: 'b', total: 120 }];
  assert.equal(validateLlmPick([{ id: 'zzz', reason: 'x' }], cands, 100), null);
  assert.equal(validateLlmPick([{ id: 'b', reason: 'x' }], cands, 100), null);
  assert.deepEqual(validateLlmPick([{ id: 'a', reason: ' ok ' }, { id: 'a', reason: 'dup' }], cands, 100), [{ id: 'a', reason: 'ok' }]);
  assert.equal(validateLlmPick('not json', cands, 100), null);
});

test('registration number is masked for KOT/bill', () => {
  assert.equal(maskRegNo('24BAI10017'), '24BAI*****');
});

test('grok provider: valid response is used, and bad responses or failures fall back to rules', async () => {
  const realFetch = globalThis.fetch;
  process.env.LLM_PROVIDER = 'grok'; process.env.XAI_API_KEY = 'test'; process.env.GROK_MODEL = 'test-model';
  const ask = () => getCombos({ regNo: '24BAI10017', outletId: 'bistro', budget: 100, now });
  const base = await (async () => { process.env.LLM_PROVIDER = 'none'; const r = await ask(); process.env.LLM_PROVIDER = 'grok'; return r; })();
  const ids = base.combos.map((c) => c.id);
  try {
    globalThis.fetch = async () => ({ ok: true, json: async () => ({ choices: [{ message: { content: '```json\n' + JSON.stringify({ picks: [{ id: ids[1], reason: 'Great mix.' }, { id: 'made-up', reason: 'x' }] }) + '\n```' } }] }) });
    let r = await ask();
    assert.equal(r.combos[0].source, 'llm'); assert.equal(r.combos[0].id, ids[1]); assert.equal(r.combos.length, 1);
    globalThis.fetch = async () => ({ ok: true, json: async () => ({ choices: [{ message: { content: 'not json' } }] }) });
    r = await ask(); assert.equal(r.combos[0].source, 'rules');
    globalThis.fetch = async () => { throw new Error('network down'); };
    r = await ask(); assert.equal(r.combos[0].source, 'rules');
  } finally { globalThis.fetch = realFetch; delete process.env.LLM_PROVIDER; delete process.env.XAI_API_KEY; delete process.env.GROK_MODEL; }
});

test('combo suggestions are varied and include a saving when one exists', async () => {
  const r = await getCombos({ regNo: '24BAI10017', outletId: 'bistro', budget: 100, now });
  const names = new Set(r.combos.flatMap((c) => c.items.map((i) => i.name)));
  assert.ok(names.size >= 5, `only ${names.size} distinct items across 3 combos`);
  assert.ok(r.combos.some((c) => c.savings > 0), 'expected one combo with a saving');
  assert.ok(r.combos.some((c) => c.reasons.some((x) => x.startsWith('Saves Rs'))));
});
