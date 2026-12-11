# Next steps and plan (updated 11 Dec 2026, deadline 22 Dec 2026)

## 0. Owner answers and open checks
- Database: Neon. Device: real phone over USB (`adb reverse tcp:4000 tcp:4000`). OTP: real emails through Gmail. Android licences accepted.
- Done: `npm run seed`, `node scripts/checkSetup.mjs`, college inbox check, Phase A and B confirmed.
- To do now: copy the Phase C files (`tickets.js`, `store.js`, `index.js`, `tickets.test.js`), run `npm test` (target 50 passing), then start the server once so Neon creates the `tickets` and `overrides` tables.
- Housekeeping: delete the two stub files, `*.bak`, `temp_share/`; check `.gitignore`; commit.

## 1. Core flow: order in app, finish at counter
1. **Order (app):** pick outlet, add a combo or menu items, tap "Order at counter". This saves a ticket. Nothing goes to the kitchen yet.
2. **Show (app):** QR, or registration number plus the 6-digit counter code (2 minutes, single use; not the email login code).
3. **Load (POS):** cashier scans or types it and sees the ticket.
4. **Customise (POS):** add, remove or change quantity. "Out of stock / machine broke" removes the item and marks it unavailable for that outlet until switched back on. The server re-prices every change.
5. **Confirm (POS):** the app shows the final items, changes and total. The cart locks.
6. **Pay:** cashier asks cash or UPI.
   - UPI: a payment request appears in the app; the student taps Pay. **Simulated**, no real money.
   - Cash: cashier taps "Cash received".
7. **After payment:** KOT goes to the kitchen; the app shows the token number, bill and status (new, preparing, ready).

Ticket states: `open` -> `at_counter` -> `awaiting_payment` -> `paid`, or `cancelled` / `expired`.

Rules:
- Editing after confirm cancels any UPI request and needs a new confirm.
- Student can cancel before paying, or decline the UPI request; cashier can switch to cash.
- Unpaid tickets expire after 30 minutes. A ticket can be paid only once.
- Token numbers are per outlet per day (IST).
- With history consent off, the app still gets the token and bill; the link to the student is removed at the end of the day.
- Walk-in orders without the app keep working.
- Same price for everyone; diet check stays on the server. The app updates by polling every 3 seconds (no push notifications).

## 2. Build phases
- **A. Neon storage:** written, Completed.
- **B. Email OTP login:** 6-digit code, hashed, 10 minutes, single use, 5 attempts, rate limits, same reply for unknown emails, 90-day device session, logout. Add student `email` (owner's from `OWNER_EMAIL`, not in committed files). Keep the old demo login until the app passes the 15 Dec check     (*completed and vified against many cases*).
- **C. Tickets and payment (server):** written 11 Dec, awaiting `npm test` on the owner's machine. `tickets.js`, out-of-stock marks, 18 tests (no double payment, no KOT before payment, edit voids request, student sees only own ticket, expiry). The share code doubles as the counter code; POS lookup loads the ticket. API list is in `PHASE_C_NOTES.md`.
- **D. POS screen (next):** show the loaded ticket after scan, edit items, "Out of stock" button, confirm, cash or UPI request, waiting state (poll `GET /api/pos/ticket`), then KOT and bill from the paid ticket. Also an availability list so staff can switch items back on.
- **E. Student API:** profile, consent, history pause/delete, "Not for me", combos, Data Centre.
- **F. Flutter app:** login, home and combos, menu and cart, counter QR, order status and UPI request, token and bill, orders, Data Centre. Packages: `http`, `flutter_secure_storage`, `qr_flutter`, `provider`. Debug build needs cleartext HTTP allowed for localhost.
- **G. Celebrations and Party Planner:** package from real menu, booking, merchant Accept/Decline.
- **H. Swiggy MCP:** only with real docs or credentials; otherwise keep `Simulated`.
- **I. Polish:** README, CLAUDE.md (sections 3, 6, 8.2, 13; AI provider list), POS birthday banner, video.

## 3. Schedule (tight)
| Date | Work |
|---|---|
| 11 Dec | A and B confirmed; C written (ahead of plan) |
| 12 Dec | Confirmed C (`npm test`), start D |
| 13 Dec | Finish D, and E for what the app needs first |
| 14-16 Dec | F |
| 15 Dec evening | **Decision point:** login, order and counter QR must work on the phone. If not, add cart, payment and token to the web Student page instead |
| 17 Dec | Rest of E, Data Centre |
| 18-19 Dec | G, then H if possible |
| 20 Dec | I and dry runs |
| 21 Dec | Record and submit if ready |
| 22 Dec | Buffer, final submit |

If time runs short, cut in this order: H, Food Rescue, celebration extras (decoration, cake). Keep the counter flow.

## 4. Rules that do not change
- Same item, same price for every student. Diet is declared, never inferred. No device profiling.
- KOT: items only, masked ID. Bill is separate. No screen shows a student's food history to staff or college administrators.
- Honest labels: `Simulated` unless fetched through Swiggy MCP.
- Private/local only: no public repo, no Play Store, no screenshots posted, the APK is not shared outside the team.
- No secrets in code or logs. Every new dependency gets a line in `docs/decisions.md`.

## 5. Files to send next
For Phase D: `client/src/pages/Pos.jsx`, `client/src/lib/api.js`, `client/src/components/Slips.jsx`. Also `server/src/swiggyMcp.js` so I can check what `getMenu()` returns for an unknown outlet.