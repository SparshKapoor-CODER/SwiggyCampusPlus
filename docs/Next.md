# Next steps and plan (updated 12 Dec 2026, after the collected step was applied in the app and confirmed on the phone; deadline 22 Dec 2026)

## 0. Owner answers and open checks
- Database: Neon. Device: real phone over USB (`adb reverse tcp:4000 tcp:4000`). OTP: real emails through Gmail. Android licences accepted.
- Done: `npm run seed`, `node scripts/checkSetup.mjs`, college inbox check, Phase A and B confirmed.
- Done 11 Dec: Phase C files copied, `npm test` 50 passing, Neon tables `tickets` and `overrides` created. Phase D POS screen confirmed working by hand (scan, edit, out of stock, confirm, cash and UPI, KOT and bill with token).
- Done 11 Dec: Phase E student API (`studentApi.js`, 13 tests, `npm test` 63 passing). Checked by hand with the real emailed code: Data Centre, combos at Rs 100, "cheaper", Not for me add and remove.
- Done 11 Dec: Phase F slices 1 and 2. Flutter project created, packages added, email-code login, home and order flow (outlet, budget, combos, Why this?, Not for me, Show cheaper, Order at counter, counter code and QR, UPI Pay or Decline, token and bill) tested on the phone with the cashier screen. Owner: all works fine, some changes wanted.
- Done 11 Dec: F2 live order status card (Pending, Preparing, Done) confirmed on the phone: "all is working". No server change was needed.
- Done 11 Dec: "Browse full menu" with cart for single items confirmed on the phone ("works perfectly now") after the menu path was corrected to `GET /api/menu/:outletId`.
- Written 11 Dec, in use on the phone but not individually confirmed: Phase F slice 3 (My data controls, My orders tab).
- Done 11 Dec: the collected step on the server and merchant page (`tickets.js`, `merchant.js`, `Merchant.jsx`) is written and its server tests pass. Reason: the card for a ready order kept coming back after restart, even after a phone-side fix. `merchant.test.js` (7) and `collected.test.js` (4) added; `npm test` is **74 of 74 passing**. The app side was applied on 12 Dec (next line).
- Done 12 Dec: the collected step in the app. Updated `api.dart`, `common.dart`, `order_screen.dart`, `ticket_screen.dart` and `home_screen.dart` copied into `mobile/lib`. Owner walked orders through Start preparing and Mark ready, then "Got it" on the Order tab, "I have collected it" on the ticket screen and "Mark collected" on the merchant page: "its working absolutely fine". Server and merchant page were already in place (`npm test` 74 of 74).
- To do now: collect the owner's other requested changes (list not yet received); build the favourites picker (the server route exists, the picker goes in `data_screen.dart`); phone-test slice 3 (My data controls, My orders) one by one. Still to check: open `http://localhost:4000/api/health` in Chrome on the phone.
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
7. **After payment:** KOT goes to the kitchen; the app shows the token number, bill and the live status until the order is collected: Pending, Preparing, Done (it's hot), then Collected (the student taps "Got it" or the merchant taps "Mark collected"). Student-facing words are in phase F2.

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
- **F. Flutter app (in progress):** project in `mobile/`. Done and working on the phone (11 and 12 Dec): login, home, order tab with combos, ticket and counter code, UPI request, token and bill, the F2 status card, "Browse full menu" with cart (single items), and the collected step (confirmed 12 Dec). Written 11 Dec and in use, not individually confirmed: Data Centre controls (consent toggles, pause history, delete history, edit diet, budget and birthday) and "My orders" (slice 3). To do: the owner's other requested changes (list not yet received) and the favourites picker. Packages: `http`, `flutter_secure_storage`, `qr_flutter`, `provider`. Debug build allows cleartext HTTP for localhost.
- **F2. Live order status for the student (added and built 11 Dec, owner request; confirmed on the phone):** after payment the student can see the current order status in the app until the order is delivered: **Pending** (kitchen has it, not started), **Preparing**, **Done, it's hot** (ready to collect). Shown as a status card on the Order tab that stays while the order is open, so it is visible after leaving the order screen, and also on the order screen. Updates by the same 3-second polling (no push). It follows the server order status the merchant dashboard already sets (`new`, `preparing`, `ready`). Checked: the ticket's `orderStatus` is read live from the KOT, so it follows the merchant's change; no server change was needed. The step after `ready` was settled as "collected" (F2b below and section 5).
- **F2b. Collected step (added and written 11 Dec, owner request; app side applied and confirmed on the phone 12 Dec):** after `ready` there is a last status `collected`, kept on the server. The student presses "Got it" on the green Done card (or "I have collected it" on the ticket screen), or the merchant presses "Mark collected". New route `POST /api/student/tickets/:id/collected` (only for a paid, ready order, else 409 `not-ready`; twice is harmless; own tickets only). The merchant dashboard keeps collected orders in today's list with a grey pill, shows a Collected today count, and the open count is only new and preparing. Tests: `merchant.test.js` (7), `collected.test.js` (4); `npm test` 74 of 74 passing. App side (applied 12 Dec, confirmed on the phone): "Got it" now calls the route and the phone-only storage is gone; the ticket screen has "I have collected it" on a ready order; the Order tab and the ticket screen keep polling while a paid order is new, preparing or ready, so a merchant "Mark collected" removes the card within about 3 seconds; the status card shows a grey "Collected" with a full bar. Checked by hand: Got it, I have collected it, merchant Mark collected, and the card stays gone after restarting the app.
- **G. Celebrations and Party Planner:** package from real menu, booking, merchant Accept/Decline.
- **H. Swiggy MCP:** only with real docs or credentials; otherwise keep `Simulated`.
- **I. Polish:** README, CLAUDE.md (sections 3, 6, 8.2, 13; AI provider list), POS birthday banner, video.

## 3. Schedule (tight; revised 11 Dec)
| Date | Work |
|---|---|
| 11 Dec | A, B, C, D and E confirmed; F slices 1 and 2 (login, order flow, counter code, payment, token) confirmed on the phone (well ahead of plan); F2 status card and "Browse full menu" with cart confirmed; slice 3 and the server side of the collected step written |
| 12 Dec | Collected step in the app applied and confirmed on the phone (done; `npm test` already 74 of 74); owner's other requested changes to the app (list still to come); favourites picker; phone test of slice 3 |
| 13 Dec | F: fixes from testing and polish |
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
Decided 11 Dec, applied and confirmed 12 Dec: F2 now ends with a "collected" step. The student presses "Got it" (or "I have collected it" on the ticket screen), or the merchant presses "Mark collected". It is stored on the server, so the card stays gone after a restart. The earlier phone-only fix did not work; it was removed from `order_screen.dart` on 12 Dec.
Send next: the owner's list of other changes to the app (not received yet), with the screen file for each (`data_screen.dart` or `orders_screen.dart` if the change is there); for the favourites picker, `data_screen.dart` and `session.dart`; later, any `mobile/lib` file that fails to build (paste the first red error), and `server/src/index.js` only if a route changes. Small clean-ups: (the `home_screen.dart` comment was fixed on 12 Dec); `collected.test.js` accepts 403 or 404 for another student's ticket; the server returns 404 `ticket-not-found`, so the test can be tightened to 404. Open assumption carried over: `getMenu()` in `swiggyMcp.js` returns `{ data, ... }` and no `data` for an unknown outlet.