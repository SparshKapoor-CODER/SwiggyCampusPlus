import { useEffect, useMemo, useState } from 'react';
import { api, rupees } from '../lib/api.js';
import Badge from '../components/Badge.jsx';
import { Kot, Bill } from '../components/Slips.jsx';

const CHIPS = [50, 100, 150];
const RANK = { veg: 0, eggetarian: 1, 'non-veg': 2 };
const today = () => new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
const card = 'rounded-2xl bg-tint p-4';
const btn = 'rounded-full bg-swiggy px-4 py-2 text-sm font-medium text-white disabled:opacity-40';
const input = 'rounded-xl border border-gray-300 px-3 py-2 focus:outline-none focus:border-swiggy';

export default function Pos() {
  const [regNo, setRegNo] = useState('');
  const [code, setCode] = useState('');
  const [sess, setSess] = useState(null); // { sessionId, student }
  const [menu, setMenu] = useState(null);
  const [budget, setBudget] = useState(100);
  const [combos, setCombos] = useState(null);
  const [open, setOpen] = useState(null); // combo id with "Why this?" expanded
  const [cart, setCart] = useState({});   // itemId -> qty
  const [quote, setQuote] = useState(null);
  const [payment, setPayment] = useState('upi');
  const [done, setDone] = useState(null);
  const [err, setErr] = useState('');
  const [demoDate, setDemoDate] = useState(today());

  useEffect(() => { api.posMenu().then(setMenu).catch((e) => setErr(e.message)); }, []);
  const student = sess?.student;
  const personalised = !!student && !student.plain;

  const byId = useMemo(() => new Map((menu?.data?.items || []).map((i) => [i.id, i])), [menu]);
  // Declared diet is a hard filter: when the student consented, the menu only shows what they may eat.
  const items = useMemo(() => (menu?.data?.items || []).filter((i) => !personalised || RANK[i.diet] <= RANK[student.diet]), [menu, personalised, student]);
  const categories = [...new Set(items.map((i) => i.category))];

  useEffect(() => {
    if (!sess || Object.keys(cart).length === 0) { setQuote(null); return; }
    let live = true;
    api.posQuote({ sessionId: sess.sessionId, items: Object.entries(cart).map(([itemId, qty]) => ({ itemId, qty })) })
      .then((q) => live && setQuote(q)).catch((e) => live && setErr(e.message));
    return () => { live = false; };
  }, [cart, sess]);

  const safe = (p) => { setErr(''); return p.catch((e) => setErr(e.message)); };
  const startSession = (r) => { setSess(r); setCart({}); setCombos(null); setDone(null); if (r.student.budget) setBudget(r.student.budget.min); };
  const verify = (reg = regNo, c = code) => safe(api.posLookup({ regNo: reg, code: c }).then(startSession));
  const scan = () => safe(api.demoScan().then((r) => { setRegNo(r.regNo); setCode(r.code); return api.posLookup({ regNo: r.regNo, code: r.code }).then(startSession); }));
  const suggest = (b = budget) => safe(api.posCombos({ sessionId: sess.sessionId, budget: b }).then((r) => { setCombos(r.combos); setOpen(null); }));
  const setQty = (id, d) => setCart((c) => { const n = (c[id] || 0) + d; const next = { ...c }; if (n <= 0) delete next[id]; else next[id] = Math.min(n, 20); return next; });
  const addCombo = (c) => setCart((cur) => { const next = { ...cur }; c.items.forEach((i) => { next[i.itemId] = Math.min((next[i.itemId] || 0) + 1, 20); }); return next; });
  const confirm = () => safe(api.posOrder({ sessionId: sess.sessionId, items: Object.entries(cart).map(([itemId, qty]) => ({ itemId, qty })), payment }).then((r) => { setDone(r); setCart({}); setQuote(null); }));
  const reset = () => { setSess(null); setDone(null); setCart({}); setCombos(null); setRegNo(''); setCode(''); setErr(''); };
  const isBirthday = student?.birthday && student.birthday.slice(5) === demoDate.slice(5);

  return (
    <main className="mx-auto max-w-5xl p-6">
      <div className="no-print flex items-center gap-3"><h1 className="text-2xl font-semibold">Cashier POS</h1><Badge source={menu?.source} /></div>
      {err && <p className="no-print mt-3 rounded-xl bg-red-50 p-3 text-sm text-red-700">{err}</p>}

      {done ? (
        <section className="mt-6">
          <div className="no-print mb-4 flex items-center gap-3"><h2 className="text-lg font-medium">Order confirmed</h2><Badge /><button className={btn + ' ml-auto'} onClick={reset}>New order</button></div>
          <div className="flex flex-wrap gap-8"><Kot kot={done.kot} /><Bill bill={done.bill} /></div>
          <p className="no-print mt-4 text-xs text-muted">The KOT goes to the kitchen with items only. The bill is a separate document. Both show a masked student ID. Payment is simulated.</p>
        </section>
      ) : (
        <>
          {!sess ? (
            <section className={`${card} mt-6`}>
              <h2 className="font-medium">Find the student</h2>
              <p className="text-sm text-muted">Enter the registration number and the one-time code on the student's phone.</p>
              <div className="mt-3 flex flex-wrap gap-2">
                <input className={input} placeholder="Registration number" value={regNo} onChange={(e) => setRegNo(e.target.value)} />
                <input className={input + ' w-36'} placeholder="6-digit code" inputMode="numeric" value={code} onChange={(e) => setCode(e.target.value)} />
                <button className={btn} disabled={!regNo || !code} onClick={() => verify()}>Verify</button>
                <button className="rounded-full border border-swiggy px-4 py-2 text-sm text-swiggy hover:bg-white" onClick={scan}>Scan QR (simulated)</button>
              </div>
            </section>
          ) : (
            <section className={`${card} mt-6`}>
              <div className="flex flex-wrap items-center gap-3">
                <div className="text-lg font-medium">{student.name}</div><span className="text-sm text-muted">{student.regNo}</span>
                <span className={`rounded-full px-2 py-0.5 text-xs ${personalised ? 'bg-green-100 text-green-800' : 'bg-gray-200 text-charcoal'}`}>{personalised ? 'Consent: personalisation on' : 'No consent: plain menu'}</span>
                <Badge />
                <button className="ml-auto text-sm text-muted underline" onClick={reset}>Change student</button>
              </div>
              {personalised ? (
                <div className="mt-2 grid gap-x-8 text-sm sm:grid-cols-3">
                  <div><span className="text-muted">Diet: </span>{student.diet}</div>
                  <div><span className="text-muted">Budget: </span>{rupees(student.budget.min)} to {rupees(student.budget.max)}</div>
                  <div><span className="text-muted">Favourites: </span>{student.favourites.join(', ') || 'none'}</div>
                </div>
              ) : <p className="mt-2 text-sm text-muted">No profile data is shown or used for this student.</p>}
              {personalised && student.birthday && (
                <div className="mt-3 flex items-center gap-2 text-xs text-muted">Demo date <input type="date" className="rounded border px-1" value={demoDate} onChange={(e) => setDemoDate(e.target.value)} /></div>
              )}
              {isBirthday && <div className="mt-2 rounded-xl bg-white p-3 text-sm">Birthday today. Offer a complimentary dessert with this order. (Celebrations booking comes next.)</div>}
            </section>
          )}

          {sess && (
            <div className="mt-6 grid gap-6 lg:grid-cols-[1fr_340px]">
              <div className="space-y-6">
                <section>
                  <h2 className="font-medium">Combos within budget</h2>
                  <div className="mt-2 flex flex-wrap items-center gap-2">
                    {CHIPS.map((c) => <button key={c} onClick={() => setBudget(c)} className={`rounded-full px-4 py-1.5 text-sm ${budget === c ? 'bg-swiggy text-white' : 'bg-tint'}`}>{rupees(c)}</button>)}
                    <input className={input + ' w-28'} type="number" min="10" value={budget} onChange={(e) => setBudget(Number(e.target.value))} />
                    <button className={btn} disabled={!personalised || !(budget > 0)} onClick={() => suggest()}>Suggest combos</button>
                  </div>
                  {!personalised && <p className="mt-2 text-sm text-muted">Combos need the student's consent. Add items from the menu instead.</p>}
                  {combos && combos.length === 0 && <p className="mt-3 text-sm text-muted">No combo fits {rupees(budget)}. Try a higher budget.</p>}
                  <div className="mt-3 space-y-3">
                    {(combos || []).map((c) => (
                      <div key={c.id} className="rounded-2xl border border-gray-200 p-4">
                        <div className="flex items-start justify-between gap-3">
                          <div>
                            <div className="font-medium">{c.items.map((i) => i.name).join(' + ')}</div>
                            <div className="text-sm text-muted">{rupees(c.total)}{c.savings > 0 && <span className="ml-2 text-green-700">saves {rupees(c.savings)}</span>}</div>
                          </div>
                          <button className={btn} onClick={() => addCombo(c)}>Add to cart</button>
                        </div>
                        <button className="mt-2 text-sm text-swiggy underline" onClick={() => setOpen(open === c.id ? null : c.id)}>Why this?</button>
                        {open === c.id && <ul className="mt-1 list-disc pl-5 text-sm text-muted">{c.reasons.map((r) => <li key={r}>{r}</li>)}</ul>}
                      </div>
                    ))}
                  </div>
                </section>

                <section>
                  <h2 className="font-medium">Menu {menu && <Badge source={menu.source} />}</h2>
                  {categories.map((cat) => (
                    <div key={cat} className="mt-3">
                      <div className="text-sm font-medium text-muted">{cat}</div>
                      <div className="mt-1 grid gap-2 sm:grid-cols-2">
                        {items.filter((i) => i.category === cat).map((i) => (
                          <button key={i.id} disabled={!i.available} onClick={() => setQty(i.id, 1)} className="flex justify-between rounded-xl border border-gray-200 px-3 py-2 text-left text-sm hover:bg-tint disabled:opacity-40">
                            <span>{i.name}{!i.available && ' (unavailable)'}</span><span>{rupees(i.price)}</span>
                          </button>
                        ))}
                      </div>
                    </div>
                  ))}
                </section>
              </div>

              <aside className={`${card} h-fit lg:sticky lg:top-6`}>
                <h2 className="font-medium">Cart</h2>
                {Object.keys(cart).length === 0 && <p className="mt-2 text-sm text-muted">Add a combo or menu items.</p>}
                <ul className="mt-2 space-y-2">
                  {Object.entries(cart).map(([id, q]) => (
                    <li key={id} className="flex items-center justify-between text-sm">
                      <span>{byId.get(id)?.name}</span>
                      <span className="flex items-center gap-2">
                        <button className="h-6 w-6 rounded-full bg-white" onClick={() => setQty(id, -1)}>-</button>{q}
                        <button className="h-6 w-6 rounded-full bg-white" onClick={() => setQty(id, 1)}>+</button>
                      </span>
                    </li>
                  ))}
                </ul>
                {quote && (
                  <div className="mt-3 space-y-1 border-t border-white pt-3 text-sm">
                    <div className="flex justify-between"><span>Subtotal</span><span>{rupees(quote.subtotal)}</span></div>
                    {quote.discount > 0 && <div className="flex justify-between text-green-700"><span>Combo discount</span><span>- {rupees(quote.discount)}</span></div>}
                    <div className="flex justify-between"><span>{quote.taxLabel}</span><span>{rupees(quote.tax)}</span></div>
                    <div className="flex justify-between text-base font-semibold"><span>Total</span><span>{rupees(quote.total)}</span></div>
                    <p className="text-xs text-muted">Same price for every student.</p>
                  </div>
                )}
                <div className="mt-3 flex items-center gap-2 text-sm">
                  {['cash', 'upi'].map((m) => <button key={m} onClick={() => setPayment(m)} className={`rounded-full px-3 py-1 ${payment === m ? 'bg-swiggy text-white' : 'bg-white'}`}>{m.toUpperCase()}</button>)}
                  <Badge />
                </div>
                <button className={btn + ' mt-4 w-full'} disabled={!quote} onClick={confirm}>Confirm order</button>
              </aside>
            </div>
          )}
        </>
      )}
    </main>
  );
}
