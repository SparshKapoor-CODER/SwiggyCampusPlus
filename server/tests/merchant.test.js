// Merchant dashboard summary: status list, the collected step, outlet scoping.
// Pure tests of buildSummary (no server, no database).
import { test } from 'node:test';
import assert from 'node:assert/strict';

process.env.CAMPUS_NO_PERSIST = '1'; // never touch Neon or the runtime file
delete process.env.DATABASE_URL;
const { buildSummary, STATUSES } = await import('../src/merchant.js');

const NOW = new Date('2026-12-11T06:00:00Z'); // 11:30 in India, same IST day
const YESTERDAY = '2026-12-10T06:00:00Z';
const TODAY = '2026-12-11T05:30:00Z';

const order = (id, outletId, ts = TODAY) => ({ id, regNo: null, outletId, ts, items: [{ name: 'Chai', qty: 1, price: 20 }], total: 20 });
const kot = (orderId, outletId, status, time = TODAY) => ({ orderId, outletId, kotNo: `K-${orderId}`, time, student: '24B***', items: [{ name: 'Chai', qty: 1 }], status });

function state() {
  const ids = ['a', 'b', 'c', 'd'];
  const statuses = ['new', 'preparing', 'ready', 'collected'];
  return {
    orders: [...ids.map((id) => order(id, 'o1')), order('x', 'o2'), order('old', 'o1', YESTERDAY)],
    kots: [...ids.map((id, i) => kot(id, 'o1', statuses[i])), kot('x', 'o2', 'new'), kot('old', 'o1', 'collected', YESTERDAY)],
  };
}

test('status list ends with collected, after ready', () => {
  assert.deepEqual(STATUSES, ['new', 'preparing', 'ready', 'collected']);
});

test('collected orders stay in today\'s list with their status', () => {
  const s = buildSummary(state(), 'o1', NOW);
  assert.equal(s.live.length, 4);
  assert.deepEqual(s.live.map((l) => l.status).sort(), ['collected', 'new', 'preparing', 'ready']);
});

test('open count is only new and preparing; collected is counted separately', () => {
  const s = buildSummary(state(), 'o1', NOW);
  assert.equal(s.today.preparing, 2);
  assert.equal(s.today.collected, 1);
});

test('a collected order from an earlier day is not counted today', () => {
  const s = buildSummary(state(), 'o1', NOW);
  assert.equal(s.today.collected, 1); // 'old' was collected yesterday
  assert.ok(!s.live.some((l) => l.orderId === 'old'));
});

test('a kot with no status counts as new', () => {
  const st = { orders: [order('n', 'o1')], kots: [{ ...kot('n', 'o1', undefined) }] };
  const s = buildSummary(st, 'o1', NOW);
  assert.equal(s.live[0].status, 'new');
  assert.equal(s.today.preparing, 1);
});

test('outlet scoping: another outlet\'s orders never appear', () => {
  const s = buildSummary(state(), 'o1', NOW);
  assert.ok(!s.live.some((l) => l.orderId === 'x'));
  const other = buildSummary(state(), 'o2', NOW);
  assert.equal(other.live.length, 1);
  assert.equal(other.today.collected, 0);
});

test('no outlet means all outlets', () => {
  const s = buildSummary(state(), null, NOW);
  assert.equal(s.live.length, 5);
});
