# Next steps and plan (updated 11 Dec 2026, after Phase F slice 2; deadline 22 Dec 2026)

## 0. Owner answers and open checks
- Database: Neon. Device: real phone over USB (`adb reverse tcp:4000 tcp:4000`). OTP: real emails through Gmail. Android licences accepted.
- Done: `npm run seed`, `node scripts/checkSetup.mjs`, college inbox check, Phase A and B confirmed.
- Done 11 Dec: Phase C files copied, `npm test` 50 passing, Neon tables `tickets` and `overrides` created. Phase D POS screen confirmed working by hand (scan, edit, out of stock, confirm, cash and UPI, KOT and bill with token).
- Done 11 Dec: Phase E student API (`studentApi.js`, 13 tests, `npm test` 63 passing). Checked by hand with the real emailed code: Data Centre, combos at Rs 100, "cheaper", Not for me add and remove.
- Done 11 Dec: Phase F slices 1 and 2. Flutter project created, packages added, email-code login, home and order flow (outlet, budget, combos, Why this?, Not for me, Show cheaper, Order at counter, counter code and QR, UPI Pay or Decline, token and bill) tested on the phone with the cashier screen. Owner: all works fine, some changes wanted.
- To do now: collect the owner's list of changes; then Phase F slice 3 (Data Centre controls and "My orders"), then menu and cart. Still to check: open `http://localhost:4000/api/health` in Chrome on the phone.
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
7. **After payment:** KOT goes to the kitchen; the app shows the token number, bill and the live status until the order is delivered: Pending, Preparing, Done (it's hot). Student-facing words are in phase F2.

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
- **C. Tickets and payment (server):** done 11 Dec, `npm test` 50 passing. `tickets.js`, out-of-stock marks, 18 tests (no double payment, no KOT before payment, edit voids request, student sees only own ticket, expiry). The share code doubles as the counter code; POS lookup loads the ticket. API list is in `PHASE_C_NOTES.md`.
- **D. POS screen:** done and confirmed 11 Dec. Ticket panel, edit, out of stock, confirm, cash or UPI request, waiting state (polls `GET /api/pos/ticket` every 3 seconds), KOT and bill with token, out-of-stock list with switch back on.
- **E. Student API:** done and confirmed 11 Dec, `npm test` 63 passing. `studentApi.js`: profile, consent, Not for me, history delete (detaches orders, keeps live tickets), Data Centre, combos with `menuFor` and `cheaper: true`. Routes are listed in `BUILD_LOG.md`.
- **F. Flutter app (in progress):** project in `mobile/`. Done and working on the phone 11 Dec: login, home, order tab with combos, ticket and counter code, UPI request, token and bill. To do: the owner's requested changes, Data Centre controls (consent toggles, pause or delete history, edit diet and budget), "My orders", menu and cart (single items). Packages: `http`, `flutter_secure_storage`, `qr_flutter`, `provider`. Debug build allows cleartext HTTP for localhost.
- **F2. Live order status for the student (added 11 Dec, owner request):** after payment the student can see the current order status in the app until the order is delivered: **Pending** (kitchen has it, not started), **Preparing**, **Done, it's hot** (ready to collect). Shown as a status card on the Order tab that stays while the order is open, so it is visible after leaving the order screen, and also on the order screen. Updates by the same 3-second polling (no push). It follows the server order status the merchant dashboard already sets (`new`, `preparing`, `ready`). To check first: that the ticket's `orderStatus` follows the merchant's status change. Open question: the server has no step after `ready` (no "collected"); see section 5.
- **G. Celebrations and Party Planner:** package from real menu, booking, merchant Accept/Decline.
- **H. Swiggy MCP:** only with real docs or credentials; otherwise keep `Simulated`.
- **I. Polish:** README, CLAUDE.md (sections 3, 6, 8.2, 13; AI provider list), POS birthday banner, video.

## 3. Schedule (tight; revised 11 Dec)
| Date | Work |
|---|---|
| 11 Dec | A, B, C, D and E confirmed; F slices 1 and 2 (login, order flow, counter code, payment, token) confirmed on the phone (well ahead of plan) |
| 12 Dec | Owner's requested changes to the app; F slice 3: Data Centre controls (consent, pause or delete history, edit diet and budget) and "My orders" |
| 13 Dec | F: menu and cart (add single items, not only combos); F2: live order status card (Pending, Preparing, Done); fixes from testing |
| 14-16 Dec | F polish and full run-through on the phone; start G (celebrations and Party Planner) |
| 15 Dec evening | Decision point **met early on 11 Dec** (login, order and counter QR work on the phone). No need to move the student flow to the web page |
| 17 Dec | Remove the old demo login and the web Student page; G continues, then H if possible |
| 18-19 Dec | G finish, H if possible |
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
The owner's list of changes to the app. Decide for F2: should the status card disappear when the order is `ready`, or should there be a "collected" step (the cashier or merchant marks it, needs a small server change), or should the student tap "I have collected it"? Until decided, F2 stops at Done. Later: any `mobile/lib` file that fails to build (paste the first red error), and `server/src/index.js` only if a route changes. Open assumption carried over: `getMenu()` in `swiggyMcp.js` returns `{ data, ... }` and no `data` for an unknown outlet.