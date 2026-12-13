import { rupees } from '../lib/api.js';

const when = (t) => new Date(t).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' });
export function printSlip(which) {
  document.body.dataset.print = which;
  window.print();
  setTimeout(() => delete document.body.dataset.print, 500);
}

// The token slip (the signature of Campus+): mono type, dashed edges, the token number as the one big figure.
// The mono face has no rupee sign, so the font stack falls back to Figtree for it.
const SLIP_FONT = { fontFamily: "'JetBrains Mono', Figtree, ui-monospace, monospace" };
const RULE = 'border-t border-dashed border-muted';
const LOGO_SRC = '/assets/swiggy-1.svg';

// An <img> can't be recoloured with CSS, so the SVG is used as a mask and filled with currentColor,
// which makes it the same colour as the slip text (text-charcoal).
const LOGO_MASK = {
  backgroundColor: 'currentColor',
  WebkitMaskImage: `url(${LOGO_SRC})`, maskImage: `url(${LOGO_SRC})`,
  WebkitMaskRepeat: 'no-repeat', maskRepeat: 'no-repeat',
  WebkitMaskPosition: 'center', maskPosition: 'center',
  WebkitMaskSize: 'contain', maskSize: 'contain',
  printColorAdjust: 'exact', WebkitPrintColorAdjust: 'exact',
};
const Logo = () => <div role="img" aria-label="Swiggy" className="mx-auto mb-2 h-7 w-full" style={LOGO_MASK} />;

const Row = ({ l, r, bold }) => <div className={`flex justify-between gap-3 ${bold ? 'font-medium' : ''}`}><span>{l}</span><span className="tabular-nums">{r}</span></div>;
const Token = ({ n }) => n == null ? null : (
  <div className="my-3 border-y border-dashed border-muted py-3 text-center">
    <div className="text-[11px] uppercase tracking-widest text-muted">Token</div>
    <div className="text-4xl font-medium leading-none">{n}</div>
  </div>
);
const Slip = ({ id, title, children, which, logo }) => (
  <div>
    <div id={id} style={SLIP_FONT} className="slip w-[300px] border border-dashed border-muted bg-white p-5 text-xs leading-relaxed text-charcoal">
      {logo && <Logo />}
      <div className="text-center text-sm font-medium">{title}</div>
      {children}
    </div>
    <button className="btn btn-secondary no-print mt-3 h-8 px-3" onClick={() => printSlip(which)}>Print {which.toUpperCase()}</button>
  </div>
);

export function Kot({ kot }) {
  return (
    <Slip id="slip-kot" which="kot" title={`KOT ${kot.kotNo}`}>
      <div className="text-center text-muted">{kot.outletName}</div>
      <Token n={kot.token} />
      <div className="space-y-0.5 pb-2">
        <Row l="Type" r={kot.orderType} /><Row l="Time" r={when(kot.time)} /><Row l="Student" r={kot.student} />
      </div>
      <div className={`${RULE} space-y-0.5 pt-2`}>
        {kot.items.map((i) => <Row key={i.name} l={i.name} r={`\u00D7 ${i.qty}`} bold />)}
      </div>
      <div className={`mt-3 ${RULE} pt-2 text-center font-medium`}>{kot.note}</div>
    </Slip>
  );
}

export function Bill({ bill }) {
  return (
    <Slip id="slip-bill" which="bill" title={`BILL ${bill.billNo}`} logo>
      <div className="text-center text-muted">{bill.outletName}</div>
      <Token n={bill.token} />
      <div className="space-y-0.5 pb-2"><Row l="Time" r={when(bill.time)} /><Row l="Student" r={bill.student} /></div>
      <div className={`${RULE} space-y-0.5 pt-2`}>
        {bill.items.map((i) => <Row key={i.itemId} l={`${i.name} \u00D7 ${i.qty}`} r={rupees(i.amount)} />)}
      </div>
      <div className={`mt-2 ${RULE} space-y-0.5 pt-2`}>
        <Row l="Subtotal" r={rupees(bill.subtotal)} />
        {bill.discount > 0 && <Row l="Combo discount" r={`\u2212 ${rupees(bill.discount)}`} />}
        {bill.comp && <Row l={`Complimentary: ${bill.comp.name}`} r={`\u2212 ${rupees(bill.compValue)}`} />}
        {bill.cashierDiscount > 0 && <Row l={`Cashier discount ${bill.cashierPercent}%`} r={`\u2212 ${rupees(bill.cashierDiscount)}`} />}
        <Row l={bill.taxLabel} r={rupees(bill.tax)} />
        <div className="pt-1 text-sm"><Row l="TOTAL" r={rupees(bill.total)} bold /></div>
      </div>
      <div className={`mt-2 ${RULE} space-y-0.5 pt-2`}>
        <Row l="Payment" r={bill.payment.method.toUpperCase()} /><Row l="Status" r={bill.payment.status} />
      </div>
    </Slip>
  );
}