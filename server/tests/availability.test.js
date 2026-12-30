// Staff can switch items off and back on, including items the menu file lists as unavailable.
import './setup.js';
import test from 'node:test';
import assert from 'node:assert/strict';

const store = await import('../src/store.js');
const { applyOverrides } = await import('../src/tickets.js');

const menu = store.menus.bistro;
const item = (id) => applyOverrides('bistro', menu).items.find((i) => i.id === id);

test('a menu-unavailable item can be switched on, then off again', () => {
  store.reset();
  const off = menu.items.find((i) => !i.available).id;
  store.setSwitchedOn('bistro', off, 'test');
  assert.equal(item(off).available, true);
  store.setOutOfStock('bistro', off, 'test');
  assert.equal(item(off).available, false);
  assert.equal(store.getState().overrides.length, 1);
});
