// Generates data/*.json seed files. Deterministic (seeded RNG) so re-running gives the same data.
// All menus and prices are ILLUSTRATIVE, not the real campus menus. All students except the owner's demo account are fictional.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'data');
const write = (f, o) => { fs.mkdirSync(path.dirname(path.join(root, f)), { recursive: true }); fs.writeFileSync(path.join(root, f), JSON.stringify(o, null, 2) + '\n'); };

// name|category|price|diet|tags   (tags: breakfast, chai-snack, meal, dessert, late-night)
const parse = (s) => s.trim().split('\n').map((l) => { const [name, category, price, diet, tags] = l.split('|'); return { name, category, price: +price, diet, tags: tags ? tags.split(',') : [] }; });

const outlets = [
  { id: 'bistro', name: 'Bistro', type: 'Cafe and fast food', hours: { open: '08:00', close: '23:00' }, acceptsCelebrations: true,
    menu: `Masala Chai|Beverages|20|veg|chai-snack,breakfast
Coffee|Beverages|30|veg|chai-snack,breakfast
Cold Coffee|Beverages|60|veg|chai-snack,late-night
Lemon Iced Tea|Beverages|40|veg|chai-snack
Chocolate Shake|Beverages|80|veg|dessert,late-night
Samosa|Snacks|15|veg|chai-snack
French Fries|Snacks|50|veg|chai-snack,late-night
Veg Maggi|Snacks|40|veg|chai-snack,late-night
Egg Maggi|Snacks|50|eggetarian|chai-snack,late-night
Veg Momos|Snacks|60|veg|chai-snack,late-night
Chicken Momos|Snacks|80|non-veg|chai-snack,late-night
Veg Sandwich|Sandwiches|50|veg|breakfast,chai-snack
Grilled Cheese Sandwich|Sandwiches|70|veg|chai-snack,meal
Egg Sandwich|Sandwiches|55|eggetarian|breakfast,chai-snack
Chicken Sandwich|Sandwiches|80|non-veg|chai-snack,meal
Veg Burger|Burgers|60|veg|meal
Chicken Burger|Burgers|90|non-veg|meal
Egg Bhurji Pav|Meals|60|eggetarian|breakfast,meal
Brownie|Desserts|60|veg|dessert`,
    unavailable: ['Lemon Iced Tea'],
    combos: [['Chai + Samosa', ['Masala Chai', 'Samosa'], 5], ['Sandwich + Cold Coffee', ['Veg Sandwich', 'Cold Coffee'], 10], ['Maggi + Chai', ['Veg Maggi', 'Masala Chai'], 5], ['Momos + Fries', ['Veg Momos', 'French Fries'], 8], ['Burger + Fries', ['Veg Burger', 'French Fries'], 10]] },
  { id: 'mayuri-cafe', name: 'Mayuri Cafe', type: 'Tea, snacks and rolls', hours: { open: '07:00', close: '22:00' }, acceptsCelebrations: false,
    menu: `Masala Chai|Beverages|15|veg|chai-snack,breakfast
Adrak Chai|Beverages|20|veg|chai-snack,breakfast
Coffee|Beverages|25|veg|chai-snack,breakfast
Cold Coffee|Beverages|55|veg|chai-snack
Samosa|Snacks|15|veg|chai-snack
Kachori|Snacks|20|veg|chai-snack,breakfast
Bread Pakora|Snacks|20|veg|chai-snack
Poha|Meals|30|veg|breakfast
Aloo Paratha|Meals|45|veg|breakfast,meal
Paneer Paratha|Meals|60|veg|breakfast,meal
Egg Omelette|Meals|35|eggetarian|breakfast
Bread Omelette|Meals|40|eggetarian|breakfast,chai-snack
Veg Sandwich|Sandwiches|45|veg|chai-snack
Veg Roll|Rolls|50|veg|chai-snack,late-night
Egg Roll|Rolls|55|eggetarian|chai-snack,late-night
Chicken Roll|Rolls|70|non-veg|chai-snack,late-night
Gulab Jamun|Desserts|30|veg|dessert
Jalebi|Desserts|25|veg|dessert`,
    unavailable: ['Jalebi'],
    combos: [['Chai + Samosa', ['Masala Chai', 'Samosa'], 3], ['Chai + Bread Pakora', ['Masala Chai', 'Bread Pakora'], 3], ['Poha + Chai', ['Poha', 'Masala Chai'], 5], ['Paratha + Chai', ['Aloo Paratha', 'Masala Chai'], 5]] },
  { id: 'underbelly', name: 'Underbelly', type: 'Pizza, pasta and shakes', hours: { open: '11:00', close: '00:00' }, acceptsCelebrations: true,
    menu: `Margherita Pizza|Pizza|120|veg|meal
Farmhouse Pizza|Pizza|150|veg|meal
Chicken Tikka Pizza|Pizza|170|non-veg|meal
Penne Alfredo|Pasta|110|veg|meal
Chicken Pasta|Pasta|140|non-veg|meal
Garlic Bread|Sides|60|veg|chai-snack,meal
Veg Wrap|Wraps|80|veg|meal,late-night
Egg Wrap|Wraps|80|eggetarian|meal,late-night
Chicken Wrap|Wraps|100|non-veg|meal,late-night
Veg Burger|Burgers|70|veg|meal
Loaded Nachos|Snacks|90|veg|chai-snack,late-night
Peri Peri Fries|Snacks|70|veg|chai-snack,late-night
Chicken Wings|Snacks|130|non-veg|chai-snack,late-night
Masala Chai|Beverages|25|veg|chai-snack
Iced Tea|Beverages|50|veg|chai-snack
Cold Coffee|Beverages|70|veg|chai-snack,late-night
Oreo Shake|Beverages|90|veg|dessert,late-night
Mango Smoothie|Beverages|80|veg|chai-snack
Brownie with Ice Cream|Desserts|90|veg|dessert
Choco Lava Cake|Desserts|80|eggetarian|dessert`,
    unavailable: ['Chicken Wings'],
    combos: [['Pizza + Cold Coffee', ['Margherita Pizza', 'Cold Coffee'], 15], ['Wrap + Fries', ['Veg Wrap', 'Peri Peri Fries'], 10], ['Pasta + Garlic Bread', ['Penne Alfredo', 'Garlic Bread'], 10], ['Nachos + Iced Tea', ['Loaded Nachos', 'Iced Tea'], 8]] },
  { id: 'abs-dakshin', name: "AB's Dakshin", type: 'South Indian', hours: { open: '07:30', close: '22:00' }, acceptsCelebrations: true,
    menu: `Idli (2 pcs)|Tiffin|40|veg|breakfast
Medu Vada|Tiffin|40|veg|breakfast,chai-snack
Plain Dosa|Dosa|50|veg|breakfast,meal
Masala Dosa|Dosa|70|veg|breakfast,meal
Rava Dosa|Dosa|65|veg|breakfast,meal
Egg Dosa|Dosa|75|eggetarian|meal
Onion Uttapam|Dosa|70|veg|meal
Upma|Tiffin|40|veg|breakfast
Pongal|Tiffin|50|veg|breakfast
Curd Rice|Rice|50|veg|meal
Sambar Rice|Rice|60|veg|meal
Lemon Rice|Rice|55|veg|meal
Rasam Vada|Tiffin|45|veg|chai-snack
Filter Coffee|Beverages|25|veg|chai-snack,breakfast
Masala Chai|Beverages|20|veg|chai-snack,breakfast
Payasam|Desserts|40|veg|dessert
Mysore Pak|Desserts|30|veg|dessert`,
    unavailable: ['Mysore Pak'],
    combos: [['Idli + Vada + Filter Coffee', ['Idli (2 pcs)', 'Medu Vada', 'Filter Coffee'], 10], ['Masala Dosa + Filter Coffee', ['Masala Dosa', 'Filter Coffee'], 8], ['Pongal + Filter Coffee', ['Pongal', 'Filter Coffee'], 5]] },
  { id: 'mayuri-ab1', name: 'Mayuri AB1', type: 'Quick bites and drinks', hours: { open: '08:00', close: '21:00' }, acceptsCelebrations: false,
    menu: `Masala Chai|Beverages|15|veg|chai-snack,breakfast
Coffee|Beverages|25|veg|chai-snack,breakfast
Fresh Lime Soda|Beverages|30|veg|chai-snack
Soft Drink|Beverages|30|veg|chai-snack
Lassi|Beverages|40|veg|chai-snack,dessert
Veg Maggi|Snacks|35|veg|chai-snack,late-night
Cheese Maggi|Snacks|50|veg|chai-snack,late-night
Egg Maggi|Snacks|45|eggetarian|chai-snack,late-night
Samosa|Snacks|15|veg|chai-snack
Veg Puff|Snacks|20|veg|chai-snack
Egg Puff|Snacks|25|eggetarian|chai-snack
Chicken Puff|Snacks|35|non-veg|chai-snack
Veg Sandwich|Sandwiches|40|veg|breakfast,chai-snack
Ice Cream Cup|Desserts|35|veg|dessert
Cookies|Desserts|30|veg|dessert`,
    unavailable: ['Lassi'],
    combos: [['Chai + Veg Puff', ['Masala Chai', 'Veg Puff'], 3], ['Maggi + Soft Drink', ['Veg Maggi', 'Soft Drink'], 5], ['Sandwich + Lassi', ['Veg Sandwich', 'Lassi'], 5]] },
];

const slug = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');
const menus = {};
for (const o of outlets) {
  const items = parse(o.menu).map((it) => ({ id: `${o.id}-${slug(it.name)}`, ...it, available: !o.unavailable.includes(it.name) }));
  const idOf = (n) => { const f = items.find((i) => i.name === n); if (!f) throw new Error(`${o.id}: no item ${n}`); return f.id; };
  const combos = o.combos.map(([name, names, discount]) => ({ id: `${o.id}-combo-${slug(name)}`, name, itemIds: names.map(idOf), discount }));
  menus[o.id] = { outletId: o.id, illustrative: true, note: 'Illustrative menu and prices, not the real campus menu.', items, combos };
  write(`menus/${o.id}.json`, menus[o.id]);
}
write('outlets.json', outlets.map(({ menu, unavailable, combos, ...rest }) => ({ ...rest, illustrative: true })));

const consent = (p = true, b = true, h = true) => ({ personalisation: p, birthday: b, history: h });
const students = [
  { regNo: '24BAI10017', name: 'Sparsh', diet: 'eggetarian', budget: { min: 100, max: 150 }, birthday: null, favourites: ['Masala Chai', 'Veg Sandwich'], consent: consent(true, false, true), dontShow: [], primaryOutlet: 'bistro', demo: 'owner' },
  { regNo: '24BCE10101', name: 'Ananya Rao', diet: 'veg', budget: { min: 60, max: 100 }, birthday: '2006-12-15', favourites: ['Masala Dosa', 'Filter Coffee'], consent: consent(), dontShow: [], primaryOutlet: 'abs-dakshin', demo: 'fictional' },
  { regNo: '24BCS10102', name: 'Rohan Verma', diet: 'non-veg', budget: { min: 80, max: 150 }, birthday: null, favourites: ['Chicken Momos', 'Chicken Sandwich'], consent: consent(true, false, true), dontShow: [], primaryOutlet: 'bistro', demo: 'fictional' },
  { regNo: '24BEC10103', name: 'Dev Malhotra', diet: 'veg', budget: { min: 40, max: 80 }, birthday: null, favourites: [], consent: consent(false, false, false), dontShow: [], primaryOutlet: 'mayuri-cafe', demo: 'fictional-no-consent' },
];
write('students.json', students);

// Demo staff accounts (SIMULATED auth). PINs are demo-only and documented in the README; stored as scrypt hashes with fixed salts so the seed is deterministic.
const hashPin = (pin, salt) => crypto.scryptSync(pin, salt, 32).toString('hex');
const staff = [
  { staffId: 'cashier-bistro', name: 'Bistro Cashier', role: 'cashier', outletId: 'bistro', salt: 'seed-salt-cb', pin: '2468' },
  { staffId: 'merchant-bistro', name: 'Bistro Manager', role: 'merchant', outletId: 'bistro', salt: 'seed-salt-mb', pin: '1357' },
  { staffId: 'cashier-underbelly', name: 'Underbelly Cashier', role: 'cashier', outletId: 'underbelly', salt: 'seed-salt-cu', pin: '8642' },
].map(({ pin, ...x }) => ({ ...x, hash: hashPin(pin, x.salt) }));
write('staff.json', staff);

// Seeded RNG (mulberry32)
let a = 20261222;
const rnd = () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const dietOk = (d, item) => d === 'non-veg' || (d === 'eggetarian' && item !== 'non-veg') || (d === 'veg' && item === 'veg');
const pickW = (arr, w) => { const tot = w.reduce((x, y) => x + y, 0); let r = rnd() * tot; for (let i = 0; i < arr.length; i++) { r -= w[i]; if (r <= 0) return arr[i]; } return arr[arr.length - 1]; };

const orders = [];
const NOW = new Date('2026-12-10T12:00:00+05:30').getTime();
for (const s of students) {
  const n = 20 + Math.floor(rnd() * 21);
  const list = [];
  for (let k = 0; k < n; k++) {
    const outletId = rnd() < 0.7 ? s.primaryOutlet : pickW(outlets.map((o) => o.id), outlets.map(() => 1));
    const pool = menus[outletId].items.filter((i) => dietOk(s.diet, i.diet));
    const w = pool.map((i) => (s.favourites.includes(i.name) ? 6 : i.tags.includes('chai-snack') ? 2 : 1));
    const count = 1 + Math.floor(rnd() * 3);
    const chosen = new Map();
    for (let j = 0; j < count; j++) { const it = pickW(pool, w); chosen.set(it.id, it); }
    const items = [...chosen.values()].map((it) => ({ itemId: it.id, name: it.name, price: it.price, qty: 1 }));
    const day = Math.floor(rnd() * 60);
    const hour = rnd() < 0.7 ? 16 + Math.floor(rnd() * 3) : 9 + Math.floor(rnd() * 13);
    // Hours are IST whatever the time zone of the machine running the seed.
    const IST = 330 * 60000;
    const ist = new Date(NOW - day * 86400000 + IST); ist.setUTCHours(hour, Math.floor(rnd() * 60), 0, 0);
    const ts = new Date(ist.getTime() - IST);
    list.push({ outletId, ts: ts.toISOString(), items, total: items.reduce((x, i) => x + i.price * i.qty, 0) });
  }
  list.sort((x, y) => x.ts.localeCompare(y.ts)).forEach((o, i) => orders.push({ id: `seed-${s.regNo}-${i + 1}`, regNo: s.regNo, status: 'completed', ...o }));
}
write('orders.json', orders);
console.log(`seed written: ${outlets.length} outlets, ${Object.values(menus).reduce((n, m) => n + m.items.length, 0)} items, ${students.length} students, ${orders.length} orders`);