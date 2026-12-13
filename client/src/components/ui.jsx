// Small shared pieces. One status look everywhere: a dot and a word, no coloured pills.
const TONE = {
  new: 'bg-muted', preparing: 'bg-swiggy', ready: 'bg-ok', collected: 'bg-charcoal/25',
  pending: 'bg-warn', accepted: 'bg-ok', declined: 'bg-charcoal/25', cancelled: 'bg-charcoal/25',
};
const WORDS = { new: 'New', preparing: 'Preparing', ready: 'Ready', collected: 'Collected', pending: 'Pending', accepted: 'Accepted', declined: 'Declined', cancelled: 'Cancelled' };

export function Status({ s, label }) {
  return (
    <span className="inline-flex items-center gap-1.5 text-sm text-subtle">
      <i className={`h-2 w-2 rounded-full ${TONE[s] || 'bg-muted'}`} aria-hidden="true" />
      {label ?? WORDS[s] ?? s}
    </span>
  );
}
