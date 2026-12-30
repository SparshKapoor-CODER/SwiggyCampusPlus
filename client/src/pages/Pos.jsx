import { useEffect, useMemo, useState } from 'react';
import { api, rupees } from '../lib/api.js';
import Badge from '../components/Badge.jsx';
import { Status } from '../components/ui.jsx';
import { Kot, Bill } from '../components/Slips.jsx';

const CHIPS = [50, 100, 150];
const RANK = { veg: 0, eggetarian: 1, 'non-veg': 2 };
const card = 'card p-4';
const btn = 'btn btn-primary';   // the one main action of the moment
const btn2 = 'btn btn-secondary'; // everything else
const chip = (on) => `h-8 rounded-control px-3 text-sm transition-colors duration-150 ease-ui ${on ? 'bg-charcoal text-white' : 'border border-charcoal/20 bg-white hover:bg-raised'}`;
const input = 'field';

// Phase D: every guess about the ticket JSON lives in normTicket/slipsOf. Fix here if tickets.js differs.
const LIVE = ['at_counter', 'awaiting_payment'];
const normTicket = (r) => {
  const t = r && (r.ticket ?? r);
  if (!t || !t.id) return null;
  return { ...t, items: t.items || [], revision: t.revision ?? 0 };
};
const money = (t) => t.pricing ?? t.quote ?? t;
const slipsOf = (t) => ({ kot: t.kot ?? t.order?.kot ?? null, bill: t.bill ?? t.order?.bill ?? null });
const NO_ADJ = { comp: null, percent: null, reason: null };
const adjOf = (a) => (a.comp || a.percent ? { comp: a.comp || null, percent: a.percent || null, reason: a.percent ? a.reason : undefined } : undefined);

// Cashier adjustments (staff decisions, capped, with a reason): one free birthday item and a percentage discount.
function AdjustBox({ opts, eligible, items, adj, onChange }) {
  const [pct, setPct] = useState(adj.percent || '');
  const [reason, setReason] = useState(adj.reason || 'small-order');
  useEffect(() => { setPct(adj.percent || ''); if (adj.reason) setReason(adj.reason); }, [adj.percent, adj.reason]);
  if (!opts) return null;
  const free = eligible ? items.filter((i) => i.price <= opts.maxComplimentaryValue) : [];
  const n = Number(pct);
  const valid = Number.isInteger(n) && n >= 1 && n <= opts.maxPercent;
  return (
    <div className="mt-3 space-y-2 border-t border-line pt-3 text-sm">
      <div className="font-medium">Cashier adjustments</div>
      {eligible ? (
        <label className="flex flex-wrap items-center gap-2">Free birthday item
          <select className="field h-8 px-2" value={adj.comp || ''} onChange={(e) => onChange({ ...adj, comp: e.target.value || null })}>
            <option value="">None</option>
            {free.map((i) => <option key={i.itemId} value={i.itemId}>{i.name} ({rupees(i.price)})</option>)}
          </select>
        </label>
      ) : <p className="text-xs text-muted">Free birthday item: only when the student shares their birthday and it is within 3 days.</p>}
      <div className="flex flex-wrap items-center gap-2">
        <span>Discount</span>
        <input className="field h-8 w-16 px-2" type="number" min="1" max={opts.maxPercent} value={pct} onChange={(e) => setPct(e.target.value)} />%
        <select className="field h-8 px-2" value={reason} onChange={(e) => setReason(e.target.value)}>
          {opts.reasons.map((r) => <option key={r.id} value={r.id}>{r.label}</option>)}
        </select>
        <button className="btn btn-secondary h-8 px-3" disabled={!valid} onClick={() => onChange({ ...adj, percent: n, reason })}>Apply</button>
        {adj.percent ? <button className="text-xs text-bad underline" onClick={() => { setPct(''); onChange({ ...adj, percent: null, reason: null }); }}>Remove</button> : null}
      </div>
      <p className="text-xs text-muted">Up to {opts.maxPercent}%. The reason is recorded and the discount shows on the student's bill.</p>
    </div>
  );
}
function AdjLines({ q, opts }) {
  const pct = q.cashierPercent ?? q.adjust?.percent ?? 0;
  const why = opts?.reasons.find((r) => r.id === (q.cashierReason ?? q.adjust?.reason))?.label;
  return (
    <>
      {q.comp && <div className="flex justify-between text-ok"><span>Complimentary: {q.comp.name}</span><span>- {rupees(q.compValue)}</span></div>}
      {q.cashierDiscount > 0 && <div className="flex justify-between text-ok"><span>Cashier discount {pct}%{why ? ` (${why})` : ''}</span><span>- {rupees(q.cashierDiscount)}</span></div>}
      {(q.notes || []).map((n) => <p key={n} className="text-xs text-bad">{n}</p>)}
    </>
  );
}

const STATUS_TEXT = { open: 'Open', at_counter: 'At counter', awaiting_payment: 'Confirmed, awaiting payment', paid: 'Paid', cancelled: 'Cancelled', expired: 'Expired' };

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
  const [adj, setAdj] = useState(NO_ADJ);     // walk-in cashier adjustments (a ticket keeps its own on the server)
  const [ticket, setTicket] = useState(null); // Phase D: live app ticket loaded at the counter
  const [stock, setStock] = useState(false);  // availability panel open

  const loadMenu = () => api.posMenu().then(setMenu).catch((e) => setErr(e.message));
  useEffect(() => { loadMenu(); }, []);
  const student = sess?.student;
  const personalised = !!student && !student.plain;

  const byId = useMemo(() => new Map((menu?.data?.items || []).map((i) => [i.id, i])), [menu]);
  // Declared diet is a hard filter: when the student consented, the menu only shows what they may eat.
  const items = useMemo(() => (menu?.data?.items || []).filter((i) => !personalised || RANK[i.diet] <= RANK[student.diet]), [menu, personalised, student]);
  const categories = [...new Set(items.map((i) => i.category))];

  useEffect(() => {
    if (!sess || Object.keys(cart).length === 0) { setQuote(null); return; }
    let live = true;
    api.posQuote({ sessionId: sess.sessionId, items: Object.entries(cart).map(([itemId, qty]) => ({ itemId, qty })), adjust: adjOf(adj) })
      .then((q) => live && setQuote(q)).catch((e) => live && setErr(e.message));
    return () => { live = false; };
  }, [cart, sess, adj]);
  useEffect(() => { if (adj.comp && !cart[adj.comp]) setAdj((a) => ({ ...a, comp: null })); }, [cart]);

  // Poll the ticket while it is live (student may pay, decline or cancel on the phone).
  useEffect(() => {
    if (!sess || !ticket || !LIVE.includes(ticket.status)) return;
    const timer = setInterval(() => {
      api.posTicket(sess.sessionId).then((r) => { const t = normTicket(r); if (t) setTicket(t); }).catch(() => {});
    }, 3000);
    return () => clearInterval(timer);
  }, [sess, ticket?.id, ticket?.status]);

  const safe = (p) => { setErr(''); return p.catch((e) => setErr(e.message)); };
  const startSession = (r) => { setSess(r); setTicket(normTicket(r.ticket)); setCart({}); setAdj(NO_ADJ); setCombos(null); setDone(null); if (r.student.budget) setBudget(r.student.budget.min); loadMenu(); };
  const verify = (reg = regNo, c = code) => safe(api.posLookup({ regNo: reg, code: c }).then(startSession));
  const scan = () => safe(api.demoScan().then((r) => { setRegNo(r.regNo); setCode(r.code); return api.posLookup({ regNo: r.regNo, code: r.code }).then(startSession); }));
  const suggest = (b = budget) => safe(api.posCombos({ sessionId: sess.sessionId, budget: b }).then((r) => { setCombos(r.combos); setOpen(null); }));
  const setQty = (id, d) => setCart((c) => { const n = (c[id] || 0) + d; const next = { ...c }; if (n <= 0) delete next[id]; else next[id] = Math.min(n, 20); return next; });
  const addCombo = (c) => setCart((cur) => { const next = { ...cur }; c.items.forEach((i) => { next[i.itemId] = Math.min((next[i.itemId] || 0) + 1, 20); }); return next; });
  const confirm = () => safe(api.posOrder({ sessionId: sess.sessionId, items: Object.entries(cart).map(([itemId, qty]) => ({ itemId, qty })), payment, adjust: adjOf(adj) }).then((r) => { setDone(r); setCart({}); setAdj(NO_ADJ); setQuote(null); }));
  const take = (p) => safe(p.then((r) => { const t = normTicket(r); if (t) setTicket(t); }));
  const tBase = () => ({ sessionId: sess.sessionId, revision: ticket.revision });
  const tItems = (list) => take(api.posTicketItems({ ...tBase(), items: list.map(({ itemId, qty }) => ({ itemId, qty })) }));
  const tQty = (itemId, d) => {
    const cur = ticket.items.map((i) => ({ itemId: i.itemId, qty: i.qty }));
    const row = cur.find((i) => i.itemId === itemId);
    if (row) row.qty += d; else if (d > 0) cur.push({ itemId, qty: d });
    return tItems(cur.filter((i) => i.qty > 0).map((i) => ({ ...i, qty: Math.min(i.qty, 20) })));
  };
  const tAddCombo = (c) => {
    const cur = new Map(ticket.items.map((i) => [i.itemId, i.qty]));
    c.items.forEach((i) => cur.set(i.itemId, Math.min((cur.get(i.itemId) || 0) + 1, 20)));
    return tItems([...cur].map(([itemId, qty]) => ({ itemId, qty })));
  };
  const tOut = (itemId) => { if (window.confirm('Mark this item out of stock for this outlet until switched back on?')) take(api.posOutOfStock({ ...tBase(), itemId })).then(loadMenu); };
  const tConfirm = () => take(api.posConfirm(tBase()));
  const tPay = (method) => take(api.posPayment({ ...tBase(), method }));
  const tCancel = () => { if (window.confirm('Cancel this ticket?')) take(api.posTicketCancel({ sessionId: sess.sessionId })); };
  const switchOn = (itemId) => safe(api.setAvailability({ itemId, available: true }).then(loadMenu));
  const switchOff = (itemId) => { if (window.confirm('Mark this item out of stock for this outlet until switched back on?')) safe(api.setAvailability({ itemId, available: false }).then(loadMenu)); };
  const reset = () => { setTicket(null); setStock(false); setSess(null); setDone(null); setCart({}); setAdj(NO_ADJ); setCombos(null); setRegNo(''); setCode(''); setErr(''); };
  const paid = ticket?.status === 'paid' ? slipsOf(ticket) : null;
  const finished = done || (paid && (paid.kot || paid.bill) ? paid : null);
  const ended = ticket && ['cancelled', 'expired'].includes(ticket.status);
  const editable = ticket && LIVE.includes(ticket.status);
  const pick = (id) => (editable ? tQty(id, 1) : !ticket ? setQty(id, 1) : null);
  const isBirthday = !!student?.birthdayEligible; // decided by the server: birthday shared and within 3 days

  return (
    <main className="mx-auto max-w-[1280px] px-6 py-8">
      <div className="no-print flex items-center gap-3"><h1>Cashier POS</h1><Badge source={menu?.source} /></div>
      {err && <p className="no-print mt-3 rounded-control bg-bad/5 p-3 text-sm text-bad">{err}</p>}

      {finished ? (
        <section className="mt-6">
          <div className="no-print mb-4 flex items-center gap-3"><h2 className="text-lg font-medium">{ticket ? 'Paid. Send to kitchen' : 'Order confirmed'}</h2><Badge /><button className={btn + ' ml-auto'} onClick={reset}>New order</button></div>
          <div className="flex flex-wrap gap-8">{finished.kot ? <Kot kot={finished.kot} /> : <p className="text-sm text-bad">The server did not return the KOT for this paid ticket.</p>}{finished.bill && <Bill bill={finished.bill} />}</div>
          <p className="no-print mt-4 text-xs text-muted">The KOT goes to the kitchen with items only. The bill is a separate document. Both show a masked student ID. Payment is simulated.{ticket && ' The student sees the token and bill in the app.'}</p>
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
                <button className={btn2} onClick={scan}>Scan QR (simulated)</button>
              </div>
            </section>
          ) : (
            <section className={`${card} mt-6`}>
              <div className="flex flex-wrap items-center gap-3">
                <div className="text-lg font-medium">{student.name}</div><span className="text-sm text-muted">{student.regNo}</span>
                <Status s={personalised ? 'accepted' : 'declined'} label={personalised ? 'Consent: personalisation on' : 'No consent: plain menu'} />
                <Badge />
                <button className="ml-auto text-sm text-muted underline underline-offset-4 hover:text-charcoal" onClick={reset}>Change student</button>
              </div>
              {personalised ? (
                <div className="mt-2 grid gap-x-8 text-sm sm:grid-cols-3">
                  <div><span className="text-muted">Diet: </span>{student.diet}</div>
                  <div><span className="text-muted">Budget: </span>{rupees(student.budget.min)} to {rupees(student.budget.max)}</div>
                  <div><span className="text-muted">Favourites: </span>{student.favourites.join(', ') || 'none'}</div>
                </div>
              ) : <p className="mt-2 text-sm text-muted">No profile data is shown or used for this student.</p>}
              {isBirthday && <div className="mt-2 rounded-control bg-raised p-3 text-sm">Birthday time. You can make one item complimentary below (up to ₹{sess.adjustOptions?.maxComplimentaryValue ?? 200}). Students can also plan a celebration from the app's Celebrate tab.</div>}
            </section>
          )}

          {sess && !ticket && <p className="mt-3 text-sm text-muted">No app ticket for this student at this outlet. This is a walk-in order.</p>}
          {ended && <p className="mt-3 rounded-control bg-bad/5 p-3 text-sm text-bad">Ticket {STATUS_TEXT[ticket.status].toLowerCase()}. Press "Change student" to start again.</p>}

          {sess && (
            <div className="mt-6 grid gap-6 lg:grid-cols-[1fr_340px]">
              <div className="space-y-6">
                <section>
                  <h2 className="font-medium">Combos within budget</h2>
                  <div className="mt-2 flex flex-wrap items-center gap-2">
                    {CHIPS.map((c) => <button key={c} onClick={() => setBudget(c)} className={chip(budget === c)}>{rupees(c)}</button>)}
                    <input className={input + ' w-28'} type="number" min="10" value={budget} onChange={(e) => setBudget(Number(e.target.value))} />
                    <button className={btn2} disabled={!personalised || !(budget > 0)} onClick={() => suggest()}>Suggest combos</button>
                  </div>
                  {!personalised && <p className="mt-2 text-sm text-muted">Combos need the student's consent. Add items from the menu instead.</p>}
                  {combos && combos.length === 0 && <p className="mt-3 text-sm text-muted">No combo fits {rupees(budget)}. Try a higher budget.</p>}
                  <div className="mt-3 space-y-3">
                    {(combos || []).map((c) => (
                      <div key={c.id} className="card p-4">
                        <div className="flex items-start justify-between gap-3">
                          <div>
                            <div className="font-medium">{c.items.map((i) => i.name).join(' + ')}</div>
                            <div className="text-sm text-muted">{rupees(c.total)}{c.savings > 0 && <span className="ml-2 text-ok">saves {rupees(c.savings)}</span>}</div>
                          </div>
                          <button className={btn2} disabled={!!ticket && !editable} onClick={() => (ticket ? tAddCombo(c) : addCombo(c))}>{ticket ? 'Add to ticket' : 'Add to cart'}</button>
                        </div>
                        <button className="mt-2 text-sm text-subtle underline underline-offset-4 hover:text-charcoal" onClick={() => setOpen(open === c.id ? null : c.id)}>Why this?</button>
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
                          <button key={i.id} disabled={!i.available || (!!ticket && !editable)} onClick={() => pick(i.id)} className="flex justify-between gap-3 rounded-control border border-line bg-white px-3 py-2 text-left text-sm transition-colors duration-150 ease-ui hover:bg-raised disabled:opacity-40">
                            <span>{i.name}{!i.available && ' (unavailable / out of stock)'}</span><span className="num text-subtle">{rupees(i.price)}</span>
                          </button>
                        ))}
                      </div>
                    </div>
                  ))}
                </section>

                <section className="no-print">
                  <button className="text-sm text-subtle underline underline-offset-4 hover:text-charcoal" onClick={() => setStock((v) => !v)}>{stock ? 'Hide' : 'Manage'} item availability</button>
                  {stock && (
                    <div className="mt-2 space-y-1">
                      {(menu?.data?.items || []).map((i) => (
                        <div key={i.id} className="flex items-center justify-between rounded-control border border-line bg-white px-3 py-2 text-sm">
                          <span>{i.name}{!i.available && <span className="text-bad"> (out of stock)</span>}</span>
                          <button className="text-subtle underline underline-offset-4 hover:text-charcoal" onClick={() => (i.available ? switchOff(i.id) : switchOn(i.id))}>{i.available ? 'Mark out of stock' : 'Switch back on'}</button>
                        </div>))}
                    </div>
                  )}
                </section>
              </div>

              {ticket ? (
              <aside className={`${card} h-fit lg:sticky lg:top-6`}>
                <div className="flex items-center justify-between"><h2 className="font-medium">App ticket</h2><span className="text-sm text-subtle">{STATUS_TEXT[ticket.status] || ticket.status}</span></div>
                {ticket.items.length === 0 && <p className="mt-2 text-sm text-muted">Ticket is empty. Add items from the menu.</p>}
                <ul className="mt-2 space-y-2">
                  {ticket.items.map((i) => (
                    <li key={i.itemId} className="text-sm">
                      <div className="flex items-center justify-between">
                        <span>{i.name || byId.get(i.itemId)?.name}</span>
                        <span className="flex items-center gap-2">
                          <button className="h-7 w-7 rounded-control border border-charcoal/20 bg-white leading-none hover:bg-raised disabled:opacity-40" disabled={!editable} onClick={() => tQty(i.itemId, -1)} aria-label="One less">−</button>{i.qty}
                          <button className="h-7 w-7 rounded-control border border-charcoal/20 bg-white leading-none hover:bg-raised disabled:opacity-40" disabled={!editable} onClick={() => tQty(i.itemId, 1)} aria-label="One more">+</button>
                        </span>
                      </div>
                      {editable && <button className="text-xs text-bad underline" onClick={() => tOut(i.itemId)}>Out of stock</button>}
                    </li>
                  ))}
                </ul>
                {ticket.items.length > 0 && (() => { const q = money(ticket); return (
                  <div className="mt-3 space-y-1 border-t border-line pt-3 text-sm tabular-nums">
                    <div className="flex justify-between"><span>Subtotal</span><span>{rupees(q.subtotal)}</span></div>
                    {q.discount > 0 && <div className="flex justify-between text-ok"><span>Combo discount</span><span>- {rupees(q.discount)}</span></div>}
                    <AdjLines q={q} opts={sess.adjustOptions} />
                    <div className="flex justify-between"><span>{q.taxLabel || 'Tax'}</span><span>{rupees(q.tax)}</span></div>
                    <div className="flex justify-between pt-1 text-lg font-medium"><span>Total</span><span>{rupees(q.total)}</span></div>
                  </div>); })()}
                {editable && ticket.items.length > 0 && (
                  <AdjustBox
                    opts={sess.adjustOptions}
                    eligible={!!student?.birthdayEligible}
                    items={ticket.items}
                    adj={{ comp: ticket.pricing?.comp?.itemId ?? null, percent: ticket.pricing?.cashierPercent || null, reason: ticket.pricing?.cashierReason ?? null }}
                    onChange={(a) => take(api.posAdjust({ sessionId: sess.sessionId, comp: a.comp, percent: a.percent, reason: a.reason }))}
                  />
                )}
                {ticket.status === 'at_counter' && (
                  <>
                    <button className={btn + ' mt-4 w-full'} disabled={ticket.items.length === 0} onClick={tConfirm}>Confirm with student</button>
                    <p className="mt-2 text-xs text-muted">The student's app shows the final items and total. Editing later voids any UPI request.</p>
                  </>
                )}
                {ticket.status === 'awaiting_payment' && (
                  <div className="mt-4 space-y-2">
                    {ticket.upi && ticket.upi.status !== 'declined' ? (
                      <p className="rounded-control bg-raised p-3 text-sm">UPI request sent. Waiting for the student to pay in the app. <Badge /></p>
                    ) : null}
                    <div className="flex gap-2">
                      <button className={btn + ' flex-1'} onClick={() => tPay('cash')}>Cash received</button>
                      <button className={btn2 + ' flex-1'} onClick={() => tPay('upi')}>Send UPI request</button>
                    </div>
                    <p className="text-xs text-muted">If the student declines UPI, take cash instead. Edit items above to change the order (needs a new confirm).</p>
                  </div>
                )}
                {editable && <button className="mt-3 text-sm text-muted underline underline-offset-4 hover:text-charcoal" onClick={tCancel}>Cancel ticket</button>}
              </aside>
              ) : (
              <aside className={`${card} h-fit lg:sticky lg:top-6`}>
                <h2 className="font-medium">Cart</h2>
                {Object.keys(cart).length === 0 && <p className="mt-2 text-sm text-muted">Add a combo or menu items.</p>}
                <ul className="mt-2 space-y-2">
                  {Object.entries(cart).map(([id, q]) => (
                    <li key={id} className="flex items-center justify-between text-sm">
                      <span>{byId.get(id)?.name}</span>
                      <span className="flex items-center gap-2">
                        <button className="h-7 w-7 rounded-control border border-charcoal/20 bg-white leading-none hover:bg-raised" onClick={() => setQty(id, -1)} aria-label="One less">−</button>{q}
                        <button className="h-7 w-7 rounded-control border border-charcoal/20 bg-white leading-none hover:bg-raised" onClick={() => setQty(id, 1)} aria-label="One more">+</button>
                      </span>
                    </li>
                  ))}
                </ul>
                {quote && (
                  <div className="mt-3 space-y-1 border-t border-line pt-3 text-sm tabular-nums">
                    <div className="flex justify-between"><span>Subtotal</span><span>{rupees(quote.subtotal)}</span></div>
                    {quote.discount > 0 && <div className="flex justify-between text-ok"><span>Combo discount</span><span>- {rupees(quote.discount)}</span></div>}
                    <AdjLines q={quote} opts={sess.adjustOptions} />
                    <div className="flex justify-between"><span>{quote.taxLabel}</span><span>{rupees(quote.tax)}</span></div>
                    <div className="flex justify-between pt-1 text-lg font-medium"><span>Total</span><span>{rupees(quote.total)}</span></div>
                    <p className="text-xs text-muted">Menu prices are the same for every student.</p>
                  </div>
                )}
                {Object.keys(cart).length > 0 && (
                  <AdjustBox
                    opts={sess.adjustOptions}
                    eligible={!!student?.birthdayEligible}
                    items={Object.keys(cart).map((id) => ({ itemId: id, name: byId.get(id)?.name, price: byId.get(id)?.price })).filter((i) => i.name)}
                    adj={adj}
                    onChange={setAdj}
                  />
                )}
                <div className="mt-3 flex items-center gap-2 text-sm">
                  {['cash', 'upi'].map((m) => <button key={m} onClick={() => setPayment(m)} className={chip(payment === m)}>{m.toUpperCase()}</button>)}
                  <Badge />
                </div>
                <button className={btn + ' mt-4 w-full'} disabled={!quote} onClick={confirm}>Confirm order</button>
              </aside>
              )}
            </div>
          )}
        </>
      )}
    </main>
  );
}