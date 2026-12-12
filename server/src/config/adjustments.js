// Cashier adjustments. Illustrative limits; a real rollout would set these per outlet.
// These are decisions by cafe staff, not per-student pricing: they are capped, need a reason, show on the ticket and the bill, and are logged.
export const adjustments = {
  maxPercent: 20,                 // cashier discount, whole percent, on the whole cart after combo offers
  reasons: [
    { id: 'small-order', label: 'Small order' },
    { id: 'regular-customer', label: 'Regular customer' },
    { id: 'long-wait', label: 'Long wait' },
    { id: 'other', label: 'Other' },
  ],
  birthdayWindowDays: 3,          // complimentary item allowed this many days either side of the student's birthday
  maxComplimentaryValue: 200,     // price of the one free item, in rupees
};
