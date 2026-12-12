// Celebration settings. Illustrative assumptions (a real rollout would set these per outlet). Used by planner.js and bookings.js.
// Offers are PROPOSALS to the cafe: the UI labels them "Proposed offers". They depend on the booking (size, date), never on the student.
export const celebrations = {
  occasions: [
    { id: 'birthday', label: 'Birthday' },
    { id: 'small-party', label: 'Small party' },
    { id: 'friends-treat', label: "Friends' treat" },
    { id: 'farewell', label: 'Farewell' },
  ],
  guests: { min: 4, max: 15 },
  minLeadHours: 6,          // a booking must start at least this far ahead
  maxAdvanceDays: 30,
  defaultPerPerson: 250,    // used only when no budget is given
  maxBudget: 50000,
  depositRate: 0.2,         // simulated payment, no real money
  depositRoundTo: 10,
  maxOpenBookings: 3,       // pending + accepted, per student
  addons: {
    decoration: { label: 'Basic decoration', price: 500 },
    cake: { label: 'Cake (1 kg)', price: 600 },
  },
  offers: {
    advance: { hoursAhead: 48, percent: 5, label: '5% off for booking 48+ hours ahead' },
    group: { minGuests: 8, percent: 3, label: '3% group combo discount for 8+ guests' },
    weekday: { days: [1, 2, 3, 4], percent: 2, label: '2% off for Monday to Thursday celebrations' },
    birthdayDessert: { label: 'Complimentary dessert for a birthday booking' },
    freeDecoration: { minFood: 3000, label: 'Basic decoration free when food is Rs 3000 or more' },
  },
  maxPercent: 10,           // cap on the percentage offers together
};
