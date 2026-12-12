import { rupees } from '../lib/api.js';

const when = (t) => new Date(t).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' });
export function printSlip(which) {
  document.body.dataset.print = which;
  window.print();
  setTimeout(() => delete document.body.dataset.print, 500);
}
const Row = ({ l, r, bold }) => <div className={`flex justify-between ${bold ? 'font-bold' : ''}`}><span>{l}</span><span>{r}</span></div>;
const Slip = ({ id, title, children, which }) => (
  <div>
    <div id={id} className="slip w-[300px] bg-white border border-dashed border-muted p-4 font-mono text-xs leading-relaxed text-charcoal">
      <div className="text-center font-bold text-sm">{title}</div>
      {children}
    </div>
    <button className="no-print mt-2 rounded-full border border-charcoal px-4 py-1 text-sm hover:bg-tint" onClick={() => printSlip(which)}>Print {which.toUpperCase()}</button>
  </div>
);

export function Kot({ kot }) {
  return (
    <Slip id="slip-kot" which="kot" title={`KOT ${kot.kotNo}`}>
      <div className="text-center">{kot.outletName}</div>
      <div className="my-2 border-t border-dashed border-muted pt-2">
        {kot.token != null && <Row l="Token" r={`#${kot.token}`} bold />}<Row l="Type" r={kot.orderType} /><Row l="Time" r={when(kot.time)} /><Row l="Student" r={kot.student} />
      </div>
      <div className="border-t border-dashed border-muted pt-2">
        {kot.items.map((i) => <Row key={i.name} l={i.name} r={`x ${i.qty}`} bold />)}
      </div>
      <div className="mt-3 border-t border-dashed border-muted pt-2 text-center font-bold">{kot.note}</div>
    </Slip>
  );
}

export function Bill({ bill }) {
  return (
    <Slip id="slip-bill" which="bill" title={`BILL ${bill.billNo}`}>
      <div className="text-center">{bill.outletName}</div>
      <div className="my-2 border-t border-dashed border-muted pt-2">{bill.token != null && <Row l="Token" r={`#${bill.token}`} bold />}<Row l="Time" r={when(bill.time)} /><Row l="Student" r={bill.student} /></div>
      <div className="border-t border-dashed border-muted pt-2">
        {bill.items.map((i) => <Row key={i.itemId} l={`${i.name} x ${i.qty}`} r={rupees(i.amount)} />)}
      </div>
      <div className="mt-2 border-t border-dashed border-muted pt-2">
        <Row l="Subtotal" r={rupees(bill.subtotal)} />
        {bill.discount > 0 && <Row l="Combo discount" r={`- ${rupees(bill.discount)}`} />}
        {bill.comp && <Row l={`Complimentary: ${bill.comp.name}`} r={`- ${rupees(bill.compValue)}`} />}
        {bill.cashierDiscount > 0 && <Row l={`Cashier discount ${bill.cashierPercent}%`} r={`- ${rupees(bill.cashierDiscount)}`} />}
        <Row l={bill.taxLabel} r={rupees(bill.tax)} />
        <Row l="TOTAL" r={rupees(bill.total)} bold />
      </div>
      <div className="mt-2 border-t border-dashed border-muted pt-2">
        <Row l="Payment" r={bill.payment.method.toUpperCase()} /><Row l="Status" r={bill.payment.status} />
      </div>
    </Slip>
  );
}