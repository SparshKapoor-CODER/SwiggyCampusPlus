# Build log: Swiggy Campus+ prototype (updated 1 Jan 2027: coverage set, converter, progress meters and phrase templates; real queries still to be collected)

Deadline: 22 Dec 2026. Source of truth: CLAUDE.md (needs updating for the new plan, see Next.md). Repo is private/local only.

## Done

### Milestone 1: Scaffold
- npm workspaces monorepo: `server/` (Node + Express, ES modules), `client/` (Vite + React + Tailwind v3). Ports: server 4000, client 5173 (Vite proxies `/api`).
- Routes `/pos`, `/student`, `/merchant`, top bar, `Badge` component (`Simulated` / `Live via Swiggy MCP`). `/api/health` returns `{ ok, llm, demoMode }`.

### Milestone 2: Data and store
- `scripts/generateSeed.mjs` writes `data/`: 5 outlets, 89 menu items with combos and discounts, 4 students (owner 24BAI10017 plus 3 fictional), 96 seeded orders. All marked illustrative.
- `server/src/store.js`: synchronous in-memory store persisted to `data/runtime/state.json`; `reset()` restores the seed.

### Milestone 3: Combo engine and tests
- `server/src/combos.js`: diet hard filter, availability filter, "don't show" list, 1-3 item combos within budget (prefers 70%+ of budget), scoring, templated reasons, up to 3 results, optional Grok ranking with strict validation and rule-based fallback.
- Fair price rule: prices come only from menus and outlet combo discounts.

### Milestone 4: Login, roles and POS
- `auth.js` (HMAC-signed tokens, scrypt PIN check, rate limiter), `pos.js` (server-side cart pricing), role-guarded routes, audit log, one-time student share codes (2 minutes, single use), POS sessions, KOT and bill generation (KOT has masked ID and no prices or payment).
- Client: Login (with demo shortcuts), full POS screen, basic web Student page, TopBar, role guard.
- `server/tests/auth.test.js`: 12 tests (roles, one-time codes, consent-limited lookup, server pricing, fair price, diet and availability, outlet scoping, KOT/bill privacy, history consent, POS combos, login rate limit).

### Milestone 5: Merchant dashboard (done 10 Dec, confirmed working by the owner)
- New `server/src/merchant.js`: `GET /api/merchant/summary` and `POST /api/merchant/orders/:orderId/status`, registered from `index.js` with `registerMerchantRoutes(app)`.
- Outlet scoping: a merchant only sees their own outlet (merchant-bistro sees Bistro only).
- Today (IST) sales, order count, average bill, repeat-student count (count only, no identities). Live order list from today's KOTs with status buttons. Status can only move forward one step (new, preparing, ready; `collected` was added later the same week, see Phase F continued), otherwise 409.
- Busiest-hours chart, top-items chart (recharts), Business impact panel (GMV, commission, variable cost, contribution, celebration calculator) driven by `config/economics.js`, captioned "Illustrative assumptions, not actual Swiggy rates". Page polls every 3 seconds.
- `client/src/pages/Merchant.jsx` rewritten; `api.js` gained `merchantSummary` and `merchantSetStatus`.
- Aggregation (`buildSummary`) was tested with made-up data. `server/tests/merchant.test.js` (7 tests of the summary) was added 11 Dec; there are still no route tests for the merchant status route apart from the ones in `collected.test.js`.
- Left out on purpose at the time: booking requests (Accept/Decline) and celebrations-per-week chart. Both were added in Phase G (12 Dec).

### Phase A: Neon storage and fixes (done and confirmed on the owner's machine, 10 Dec)
- `store.js`: with `DATABASE_URL` set, data lives in Neon (one table per collection: students, orders, kots, bookings, audit; one JSON row per record). Reads stay in memory; saves write only changed rows. First start seeds the tables. Same functions as before, so no async rewrite. Logs `Storage: Neon database` at start.
- `reset()` no longer deletes the runtime JSON file when `CAMPUS_NO_PERSIST` is set (tests cannot wipe demo data).
- New `server/src/env.js`: loads the root `.env` whatever folder the server starts from. `index.js` now imports it first. Before this fix `DATABASE_URL` (and the other settings) were not being loaded when the server ran through `npm run dev -w server`.
- `generateSeed.mjs`: order hours are now IST on any machine. `npm run seed` run, then Reset pressed once so Neon holds the corrected seed.
- `index.js`: KOT numbers restart at IST midnight.
- `Pos.jsx`: demo date now uses the IST date.
- `scripts/checkSetup.mjs`: Neon check OK and Gmail send OK (run 10 Dec). Needs `SMTP_USER`, `SMTP_PASS` (Gmail app password), `OWNER_EMAIL` in `.env`.
- `pg` and `nodemailer` installed in `server`.
- Checks passed: `npm test` 23 of 23, tables created in Neon, order status survives a server restart, chart peaks 4 to 6 PM.
- Watch: `.env` now loads properly, so `LLM_PROVIDER`, `DEMO_MODE`, `XAI_API_KEY` may behave differently from before. Neon free databases sleep when idle; open the app once before a demo or recording.

### Phase B: email OTP login (written 10 Dec, confirmed against many test cases)
- New `server/src/emailOtp.js`: `POST /api/auth/student/request-code` and `/verify-code`. Emailed 6-digit code, stored hashed, valid 10 minutes, single use, 5 wrong tries delete it. Known and unknown emails get the same reply (the email is sent in the background). Limits: 1/min and 3/10 min per email, 10/10 min per IP; verify limited per IP and per IP+email.
- 90-day device session stored in the Neon table `devices`; `requireStudent` checks it on every student route; `POST /api/auth/logout` deletes it so the token stops at once.
- `store.js` gained the `devices` collection; Reset keeps device sessions. The owner's email comes from `OWNER_EMAIL`. `setup.js` sets a fake `OWNER_EMAIL` for tests.
- Old demo login (`123456`) still works while `DEMO_MODE` is on, until the 15 Dec check.
- `server/tests/studentOtp.test.js`: 9 tests. Total target 32 (23 + 9).

### Phase C: tickets and payment, server side (written and confirmed 11 Dec; `npm test` 50 of 50 on the owner's machine)
- New `server/src/tickets.js`: ticket states `open -> at_counter -> awaiting_payment -> paid`, or `cancelled` / `expired`.
  - Student routes: `POST /api/student/tickets`, `GET /api/student/tickets` and `/:id`, `POST /:id/cancel`, `/pay` (simulated UPI), `/decline-upi`. A student sees only their own tickets (404 otherwise).
  - Cashier routes (work on the ticket loaded into the POS session): `GET /api/pos/ticket`, `POST /api/pos/ticket/items`, `/out-of-stock`, `/confirm`, `/payment` (cash or UPI request), `/cancel`.
  - `POST /api/pos/lookup` now also loads the student's live ticket for that outlet (`open` becomes `at_counter`) and returns `ticket` (or null). The existing one-time share code is the counter code; no second code.
  - Out of stock: `GET` and `POST /api/availability` (cashier or merchant, outlet from token). Marks live in the new `overrides` collection and apply to menu, quote, orders, combos and tickets.
- `issueOrder()` (in `tickets.js`) now builds the order, KOT and bill for both walk-in orders and paid tickets. Order has a `token` (the per-outlet, per-IST-day KOT counter).
- Order, KOT and bill exist only after payment. Payment re-prices first; if stock or price changed since confirm, the ticket goes back to `at_counter` (409 `ticket-changed`).
- Any edit after confirm voids the UPI request and needs a new confirm (revision numbers stop stale screens). A ticket can be paid once. Unpaid tickets expire after 30 minutes (checked on each ticket route, no timers).
- Without history consent the ticket is unlinked from the student after the IST day ends (never while it is still live).
- `store.js`: new collections `tickets` and `overrides` (Neon creates the tables on first start; no Reset needed). `reset()` clears them and now really skips deleting the runtime file when `CAMPUS_NO_PERSIST` is set (the copy I received did not have that guard; fixed again).
- `index.js`: walk-in `/api/pos/orders` refuses a session that loaded a ticket (409 `session-has-ticket`); `USE_LIMIT` env raises the staff rate limit for tests only.
- `server/tests/tickets.test.js`: 18 tests (server pricing, diet/stock, cash and UPI flows, no KOT before payment, no double payment, edit voids request, own tickets only, expiry, cancel, one live ticket, out of stock and switch back on, reopen on stock change, walk-in block, outlet/session scoping, history-consent unlink, token numbers). Target total 50 passing (32 + 18). In my stand-in run, 18 of 18 passed and the 12 `auth.test.js` tests still passed.
- Not done in Phase C: POS screen (Phase D), student combos route that uses `menuFor` (Phase E), merchant UI for switching items back on.


### Phase D: POS screen for tickets (done and confirmed on the owner's machine, 11 Dec)
- Changed files: `client/src/pages/Pos.jsx`, `client/src/lib/api.js`, `client/src/components/Slips.jsx`. No server change, no new dependency.
- Scan loads the student's live ticket (from `POST /api/pos/lookup`). With no ticket the screen says "walk-in order" and the old cart flow works unchanged.
- Ticket panel: items with +/- and an "Out of stock" button per item, totals from the server, status label. Every edit sends the full item list with the revision the cashier saw; the server re-prices.
- Buttons by state: `at_counter` shows "Confirm with student"; `awaiting_payment` shows "Cash received" and "Send UPI request" plus a waiting note while the UPI request is open; "Cancel ticket" while live. Cancelled and expired tickets show a message.
- The screen polls `GET /api/pos/ticket` every 3 seconds while the ticket is live, so a student paying, declining or cancelling on the phone shows up without a refresh.
- After payment the KOT and bill show with the token number (`Slips.jsx` prints a Token row on both). If the server returned a paid ticket without a KOT the screen says so instead of hiding the bill.
- Availability panel: "Show out-of-stock items" lists menu items with `available: false` and a "Switch back on" button.
- Real ticket JSON (seen 11 Dec): `id, outletId, outletName, status, revision, items[{itemId,name,price,qty,amount}], pricing{subtotal,discount,appliedCombos,tax,taxLabel,total}, createdAt, expiresAt, confirmedAt, upi, token, orderStatus, bill, source`. Totals are under `pricing`. The first draft of Pos.jsx read them from the top level and was fixed after the owner pasted a real ticket.
- Tested by hand with PowerShell acting as the student (demo login, `POST /api/student/tickets`) and the Bistro cashier at `/pos`. Owner reported the whole flow working. `npm test` is unaffected (server unchanged).

### Phase E: student API (done and confirmed on the owner's machine, 11 Dec)
- New `server/src/studentApi.js`, registered from `index.js` with `registerStudentApi(app)` (after `registerTicketRoutes`). No change to `store.js`, `tickets.js` or `combos.js`. No new dependency.
- Routes (student token only; the token decides whose data, never a request parameter):
  - `GET` / `PATCH /api/student/profile`: diet, budget {min,max}, birthday (YYYY-MM-DD or null), favourites (real item names, max 10), primaryOutlet. Validated whole, all or nothing. regNo, name, consent, dontShow and any other field are refused (400 `field-not-allowed`).
  - `PATCH /api/student/consent`: personalisation, birthday, history (booleans only). A live ticket follows the new history choice.
  - `POST /api/student/dont-show` and `/dont-show/remove`: "Not for me", matched by real item name (422 `item-unknown`), max 50.
  - `POST /api/student/history/delete` with `{confirm:true}`: detaches the student's orders and closed tickets (regNo becomes null, same shape as a guest order). Live tickets stay.
  - `GET /api/student/data-centre`: rows (value, why, control, consent switch) and the "No device profiling. Prices are the same for everyone." banner. Registration number masked.
  - `POST /api/student/combos` `{outletId?, budget?, cheaper?}`: uses `menuFor`, so out-of-stock marks apply. Defaults to the primary outlet and the saved max budget. `cheaper:true` = 75% of the budget rounded down to Rs 5, minimum Rs 20 (409 `cannot-go-cheaper` at Rs 20 or less). No consent returns `{combos:[], noConsent:true}`.
- `server/tests/studentApi.test.js`: 13 tests (login needed on every route, valid profile update, bad input refused with nothing changed, profile route cannot touch identity or consent, own record only, consent rules and live ticket follow, combos within budget and diet, no-consent gives no combos, cheaper budget, out-of-stock never offered, Not for me add and remove, history delete, Data Centre masking). `npm test` is 63 of 63 on the owner's machine (50 + 13). The 13 first passed against a stand-in project before the owner's run.
- Checked by hand 11 Dec with PowerShell and the real emailed code: Data Centre returned; combos at Rs 100 gave a first combo of Rs 100 saving Rs 10; with `cheaper` the totals were Rs 70 (under the Rs 75 cap); Samosa added to and removed from Not for me. `adb devices` showed the phone and `adb reverse tcp:4000 tcp:4000` worked.
- Not checked yet: opening `http://localhost:4000/api/health` in Chrome on the phone.
- Heads up: history delete leaves the orders as guest orders so outlet sales stay correct; the merchant repeat-student count can drop after a delete. The merchant Reset button restores the seed orders.
- Not done in Phase E: the student screens for all of this (Flutter, Phase F).

### Phase F: Flutter student app (slices 1 and 2 done and working on the owner's phone, 11 Dec)
- Project created in `mobile/` with `flutter create --org com.campusplus --project-name campus_plus --platforms android mobile` (Android only). Packages added: `http` 1.7.0, `flutter_secure_storage` 11.2.0, `qr_flutter` 4.1.0, `provider` 6.1.6. Test phone: moto g34 5G (`ZA222K75YD`) over USB. First debug build took about 5 minutes; later builds are faster.
- Android setup: `android:usesCleartextTraffic="true"` on `<application>` (debug only, remove before any build shared outside the team) and the `INTERNET` permission in `AndroidManifest.xml`. The starter `test/widget_test.dart` was deleted. If Gradle complains about minSdk, set `minSdk = 23` in `android/app/build.gradle.kts`.
- **Slice 1 (login and home), working:** `main.dart`, `api.dart`, `session.dart`, `login_screen.dart`, `home_screen.dart`. Email plus emailed 6-digit code (the field accepts exactly 6 digits), token kept in secure storage, stays signed in after the app is closed, sign-out calls logout (the server revokes the device session), a 401 from the server clears the token and returns to login, and an unreachable server shows "Cannot reach the server" instead of crashing. Home showed "Hi Sparsh", the "No device profiling" banner and the Data Centre rows marked Simulated. The owner got the code email and reached the home screen on the phone.
- Slice 1 problem found and fixed: the phone first showed the starter counter app because the old starter `main.dart` (4,927 bytes) was still in `lib/`. It was replaced with the 946-byte Campus+ `main.dart`, then hot restart (capital R) showed the login screen.
- **Slice 2 (order flow), working:** four new files (`common.dart`, `data_screen.dart`, `order_screen.dart`, `ticket_screen.dart`) and two replaced (`api.dart`, `home_screen.dart`). Two bottom tabs, Order and My data.
  - Order tab: outlet picker (defaults to the primary outlet), budget slider Rs 20 to Rs 300, "Suggest combos for me". Each combo shows items, prices, a "Saves Rs X" chip and a "Why this?" expander. "Not for me" asks which item to hide and re-runs the suggestions. "Show cheaper" re-runs at 75% of the budget and moves the slider. "Order at counter" saves the ticket and opens the order screen.
  - Order screen: refreshes every 3 seconds. "Show my counter code" shows the registration number, a 6-digit code and a QR, valid 2 minutes. It shows the cashier's changes and totals, then a UPI request with Pay and Decline (simulated), then the token number, kitchen status and bill number. Cancel order works until payment. If the student leaves the order screen, an "order waiting" card on the Order tab brings them back.
  - My data tab: the Data Centre, read-only for now.
- Tested by the owner with the cashier screen at `http://localhost:5173/pos` (scan, edit, confirm, UPI request, pay). Owner reported on 11 Dec: all works fine, some changes wanted (list to follow). The decision point set for 15 Dec (login, order and counter QR on the phone) was therefore met on 11 Dec.
- No server change in slices 1 and 2 (the collected step later changed `tickets.js` and `merchant.js`). The Flutter source files were not compiled in the assistant's sandbox; they were built and run on the owner's machine.
- Requested 11 Dec (F2): the student sees the current order status until the order is collected, in student words: Pending, Preparing, Done (it's hot). Built and confirmed the same day; see "Phase F continued" below. The step after `ready` was decided as `collected`.
- Not done at the end of slices 1 and 2 (now built, see below): Data Centre controls, "My orders", menu and cart, F2 and the collected step.

### Phase F continued (11 and 12 Dec): F2, slice 3, menu and cart, collected step
- **F2 live order status (built; owner: "all is working" on the phone).** First check: no server change needed. The ticket's `orderStatus` is read live from the KOT and the merchant status route changes that same KOT; the student's ticket list is newest first and carries `orderStatus`, `token` and `createdAt`. Files: `common.dart` (new `OrderStatusCard`: the word, a 3-step bar and the token), `order_screen.dart`, `ticket_screen.dart`.
  - Words: Pending (`new`), Preparing (`preparing`), "Done, it's hot" (`ready`, green, "Collect it from the counter"). The status always comes from the server; the app never advances it.
  - Order tab: finds today's paid order that is still new, preparing or ready and shows the card at the top; tapping it opens the bill. Polls every 3 seconds only while an order is live or being prepared. It reads the ticket, not the orders list, so it also works without history consent. The ticket screen shows the same card in place of the old "Being prepared" line.
- **Slice 3: Data Centre controls and "My orders" (written; in use on the phone, not individually confirmed).** Changed `api.dart`, `data_screen.dart`, `home_screen.dart`; new `orders_screen.dart`. No server change, no new dependency.
  - My data: switches for personalised suggestions, birthday sharing and order history (history off = paused). Tap Diet, Budget band or Birthday to edit; birthday can be removed. "Not for me" rows: tap and pick an item to show it again. "Delete my order history" asks for confirmation, then the server detaches orders and closed tickets and keeps any open ticket. Every change reloads from the server, which validates it.
  - My orders (third tab): tickets newest first with outlet, date, items, total, and token plus kitchen status for paid orders; tap opens the bill. Uses the existing tickets list, so the server cap of 20 applies. After "Delete my order history" closed orders disappear, matching the server.
  - The Order tab stays alive so its polling keeps running; My orders and My data reload each time they are opened.
  - Not done: favourites picker (needs menu item names; the menu route was not known then and is now `GET /api/menu/:outletId`).
- **Browse full menu with cart (built; confirmed on the phone: "works perfectly now").** Owner request: show the full menu so a student can try something new. New `menu_screen.dart`; updated `order_screen.dart` and `api.dart`. Reached from the Order tab after choosing an outlet.
  - Items grouped by category with a green, yellow or red dot for veg, eggetarian or non-veg. Out-of-stock items are greyed and show "Not available now". A diet filter switch (on by default) hides items that do not fit the declared diet; switching it off shows everything.
  - Cart: Add, plus and minus, up to 10 of each. The bottom bar shows the item count and a rough total before tax; the final total is set at the counter. "Order at counter" creates the same kind of ticket as a combo, so counter code, UPI, token and status card all work as before. The server re-prices, re-checks diet and stock, and refuses if the student already has an open order.
  - Bug found: the Menu screen showed an error because `api.dart` called a guessed path, `/api/outlets/<id>/menu`. `Select-String` on `index.js` showed the real route, `GET /api/menu/:outletId` (line 40, uses `menuResponse`, which includes out-of-stock marks). Fixed in `menu()` in `api.dart`; the response shape `{ data: { items } }` already matched.
- **"Got it" came back after every restart.** The first fix stored dismissed order ids in the phone's secure storage (kept the last 30). The owner reported the same issue, and suggested a collected step on the merchant side. The collected-step version was meant to remove the phone-only storage, but the Dart files uploaded later (11 Dec) still contained it. It was removed on 12 Dec when the collected-step app files were applied (see below).
- **Collected step (server and merchant page written and tested 11 Dec; app side applied and confirmed on the phone 12 Dec).**
  - `tickets.js`: new route `POST /api/student/tickets/:id/collected`. Works only for a paid ticket whose kitchen status is `ready`, otherwise 409 `not-ready` (preparing is not ready). Pressing it twice is harmless. Another student's ticket gives 404 `ticket-not-found`.
  - `merchant.js`: `collected` is the last status after `ready`; the merchant moves one step at a time. First version removed collected orders from the live list; this was reversed once `Merchant.jsx` had been seen: collected orders stay in today's list. The summary gives `today.collected`, and the "open" count is only new and preparing.
  - `client/src/pages/Merchant.jsx`: grey "collected" pill (row slightly faded), "Mark collected" button on a ready order (for a student who forgets), a Collected today stat box. `client/src/lib/api.js` needed no change because `merchantSetStatus` already sends any status.
  - App side applied 12 Dec (the uploaded copies of 11 Dec still had the old phone-only "Got it"; full updated files were written and copied into `mobile/lib`):
    - `api.dart`: new `markCollected(id)` calling the route, and a `not-ready` message.
    - `common.dart`: `kStatusWords` gets `collected` = "Collected"; `OrderStatusCard` shows a grey card with a full bar for it.
    - `order_screen.dart`: "Got it" calls the route; the secure-storage `dismissed_orders` code and its import are removed. The Order tab now polls every 3 seconds while a paid order is on the card, including `ready`, so a merchant "Mark collected" removes the card within about 3 seconds. A collected order drops out of the card's list by itself because only new, preparing and ready are kept.
    - `ticket_screen.dart`: "I have collected it" button under the status card on a ready order. Polling continues while the order is new, preparing or ready and stops once it is collected, cancelled or expired.
    - `home_screen.dart`: header comment fixed to three tabs.
  - Confirmed on the phone 12 Dec: the owner ran the test list (Got it on the Order tab, I have collected it on the ticket screen, Mark collected on the merchant page, restart the app) and reported "its working absolutely fine". Not checked on the phone: the "Collected" word in My orders (`orders_screen.dart` was not changed; it should pick up the new `kStatusWords` entry). The ticket screen's top text for a collected order still reads "Paid. Your order is with the kitchen."; the status card under it says Collected. An earlier plan mentioned a text "Collected. Enjoy your meal!"; it was not built.
  - `flutter_secure_storage` stays in `pubspec.yaml` because `session.dart` uses it for the login token. A phone that ran the old version keeps a leftover `dismissed_orders` value; it is harmless and is wiped when the student signs out.
  - Server files changed, so the server must be restarted.
- **Tests added 11 Dec.** `server/tests/merchant.test.js`: 7 tests (status list order, collected stays in today's list, open count, collected count, yesterday not counted, no status counts as new, outlet scoping and no-outlet = all). `server/tests/collected.test.js`: 4 tests (refused without login, unpaid or not-ready; happy path with a double press; another student cannot collect; merchant one step at a time, cannot skip or go back, can mark collected). Target total 74 (63 + 7 + 4).
  - First run: 74 tests, 71 passed, 3 failed, all in `collected.test.js`, all a 404 from the collected route (expected 401 for no login, a TypeError reading `error` of null, expected 200 for the student press after the merchant). The running server did not have the new route; `tickets.js` was supplied again. **Re-run (11 Dec): all tests pass (74 of 74).** That also confirms the collected route and the merchant step rules on the owner's machine.
  - The test for another student's ticket accepts 403 or 404; the server returns 404, so it can be tightened.

### Phase G: celebrations and Party Planner (done and confirmed on web and phone, 12 Dec)
- New server files: `server/src/planner.js` (parse and package, pure), `bookings.js` (booking rules, pure), `celebrations.js` (routes), `config/celebrations.js` (every number). `index.js` registers `registerCelebrationRoutes(app)`. No new dependency; the `bookings` collection already existed in `store.js` (Neon creates nothing new).
- Student routes (token decides whose): `GET /api/student/celebrations/options`, `POST /plan` (free text and/or fields, returns the resolved request, the package with its maths, and what was assumed), `POST /bookings` (structured fields, `confirm: true`, `expectedTotal`), `GET /bookings`, `POST /bookings/:id/cancel`. Merchant route: `POST /api/merchant/bookings/:id/decision`.
- Planner: rule-based parse always works; optional Grok parse fills gaps only (typed text only is sent). The package comes from the outlet's real menu, four courses with quantities per guest, richest option that fits the budget, or the closest option labelled as over budget. Proposed offers capped at 10%, free birthday dessert, free decoration at Rs 3000 of food, add-ons decoration Rs 500 and cake Rs 600. Deposit 20% rounded up to Rs 10 (simulated).
- Booking: 4 to 15 guests, 6 hours to 30 days ahead, at most 3 open requests; the server rebuilds and re-checks the total (409 `package-changed`, `over-budget`); merchant accepts or declines pending requests; a decline or a student cancel refunds the deposit (simulated).
- Merchant page (`Merchant.jsx`, `merchant.js`): celebration requests with Accept and Decline, celebrations per week (by event date), accepted bookings counted in the Business impact panel. Masked ID only.
- App: new fourth tab Celebrate (`celebrations_screen.dart`): free text plus optional fields, "Plan it", package card with "Show the maths" and the proposed offers, "Request booking" with a deposit dialog, and a list of requests with status (Waiting for the cafe, Accepted, Declined, Cancelled) refreshed every 3 seconds while one is pending. `api.dart` and `home_screen.dart` updated.
- Tests: `server/tests/celebrations.test.js`, 15 tests (parser, package diet and prices and maths, budget fitting, determinism, offers and caps, decoration and cake, request validation, booking lifecycle). They first passed in a stand-in run.
- Bug found and fixed: the merchant Accept and Decline buttons did nothing because the web `api.js` had no `merchantDecideBooking`; the click threw an error with no message on the page. Added the method and readable messages for the booking errors.
- Open: "Delete my history" does not detach bookings; the outlet flag for celebrations is a guess (`acceptsCelebrations` or `celebrations`, default yes).

### Cashier adjustments (done and confirmed on web and phone, 12 Dec; owner request)
- Request: on a birthday the cashier can make an item complimentary, and can give a percentage discount when the order is small.
- Server: `pos.js` rewritten (`priceCart` takes an optional `adjust`, new `birthdayNear()`), new `config/adjustments.js` (max 20%, four reasons, 3-day birthday window, free item up to Rs 200), `tickets.js` (adjustments stored on the ticket, reused on every re-price, new `POST /api/pos/ticket/adjust`, order and bill carry the adjustment, audit entry), `index.js` (lookup returns `birthdayEligible` and the limits; walk-in quote and order accept `adjust`), `merchant.js` (adjustments count and value).
- Web: `Pos.jsx` has a Cashier adjustments box on both a loaded ticket and a walk-in cart (free-item dropdown, percent, reason, Apply, Remove) and shows the new lines in the totals; the browser-side "Demo date" was removed because the server decides eligibility. `Slips.jsx` prints "Complimentary" and "Cashier discount" on the bill. `Merchant.jsx` shows how many orders had adjustments and their value. `api.js` gained `posAdjust` and messages.
- App: `ticket_screen.dart` shows "Complimentary" and "Cafe discount" lines and server notes; `order_screen.dart` and `menu_screen.dart` fairness wording changed to "Menu prices are the same for every student. Cafe staff may add a discount or a free birthday item."
- Tests: `server/tests/adjustments.test.js`, 8 tests (birthday window and consents, free item maths and refusals, percent maths and caps, both together, never below zero). First run on the owner's machine: 12 failures because `pos.js` (and the new `config/adjustments.js`) had not been copied; the old `priceCart` ignored `adjust` and `index.js` imported `birthdayNear` from it. After copying both files `npm test` was **97 of 97** (74 + 15 + 8).
- Confirmed by the owner on web and phone: "works completely fine".

## New ordering flow decided 10 Dec 2026
Student orders in the app, shows a QR (or registration number plus counter code) at the counter, the cashier can change the order, confirms it, takes cash or sends a UPI request to the app, and the student receives a token and bill. Details in `Next.md`. Server side done in Phase C, the POS screen in Phase D and the student API in Phase E (all 11 Dec); the Flutter app (Phase F) has slices 1 and 2 (login, then the order flow), the F2 status card and the full menu with cart working on the phone as of 11 Dec; the collected step works end to end (server tests 74 of 74, and the app side confirmed on the phone on 12 Dec); slice 3 is written and in use.

## Direction change decided 10 Dec 2026
- Students leave the website. The web app keeps only `/pos` (cashier) and `/merchant`.
- Students use an Android app built with Flutter (Dart 3.12.2, Flutter 3.44.4 installed).
- Student login: college email plus a one-time code (OTP) sent by the server. No Google sign-in, no password, no EmailJS (its key would sit inside the APK). After the first login the device stays signed in for about 90 days.
- Data moves from the JSON/in-memory store to PostgreSQL (Neon online to start; the same code works on local Postgres, switched by `DATABASE_URL`). Outlets, menus and staff stay as read-only JSON seed files.
- The web Student page stays as a fallback until the Flutter app works, and is removed afterwards.
- Full plan: see `Next.md`.

## Environment check (owner's machine, 10 Dec)
- Node v24, Java 17 (Temurin) on PATH, adb 1.0.41, Dart 3.12.2, Flutter 3.44.4 (do not run `flutter upgrade` mid-project).
- Android SDK at E:\Android\Sdk (platform 36.1). Android licences accepted (see Next.md).
- Visual Studio warning is only for Windows desktop apps; ignore it.
- No local Postgres or Docker needed: the database is Neon online. Phone (moto g34 5G) now connected over USB with `adb reverse tcp:4000 tcp:4000`.

## Review findings (full file review, 10 Dec)
Real issues found, in order of importance:
1. **Seed order times are shifted.** FIXED and confirmed (Phase A).
2. Two unmerged stub files are still in the repo: `client/src/merchant.routes.js` and `client/src/lib/api.merchant.additions.js`. They are not imported anywhere, but use different endpoint names and no outlet scoping. Delete them.
3. Merchant tests: DONE 11 Dec. `server/tests/merchant.test.js` (7 tests of the summary) and `server/tests/collected.test.js` (4 tests including the merchant step rule) are separate files (the login rate-limit test in `auth.test.js` locks `merchant-bistro` for 60 seconds inside that process). `npm test` is 74 of 74 passing.
4. `Pos.jsx` demo date used the UTC date. FIXED (IST). KOT numbering also fixed.
5. FIXED 12 Dec. The POS birthday banner no longer has placeholder text; it follows the server's `birthdayEligible`, offers the free item and points to the app's Celebrate tab.
6. Server side FIXED in Phase E (consent, history delete, "Not for me", "Show cheaper"). The student screens for them are still to build in the Flutter app (Phase F).
7. Student login was a static simulated OTP (`123456`). Email OTP is done (Phase B). The old demo login stays for now; the 15 Dec check was met early on 11 Dec, so it can be removed (set `DEMO_MODE=false` or delete the route) when the owner decides.
8. `combos.js`: combo ids are rank-based per request; favourites match by item name; combo hour uses server local time; `reasonsFor` has an unused parameter and combo objects carry an internal `now` field. Harmless, but note for cleanup.
9. Only 3 staff accounts exist (2 cashiers, 1 merchant). Underbelly has a cashier but no merchant login.
10. `.gitignore` and `.env`: confirm with `git check-ignore .env data/runtime` that both are ignored before committing.
11. `merchant.js` status change persists only because `addAudit` is called afterwards. Add an explicit `store.save()` if that ever changes. (`tickets.js` calls `store.save()` explicitly.)
12. Check `store.reset()` in your repo: the copy sent on 11 Dec had no `CAMPUS_NO_PERSIST` guard on the runtime-file delete, although Phase A was logged as fixed. The Phase C `store.js` has it.

## NLP course project, Phase 0 (30 Dec 2026, done)
- App: home search and cafe cards with open or closed state, menu search, combo suggestions below the cards (`order_screen.dart`, `menu_screen.dart`, new `search.dart`, `api.dart`).
- Server: `GET /api/student/outlets`, `POST /api/student/search-log`, new `searches` collection (kept on Reset).
- Combos now fit the budget after tax and prefer suggestions that share no items.
- POS: fixed "Switch back on" (`available-invalid`); items the menu file lists as unavailable can be switched on; any item can be marked out of stock from "Manage item availability".
- Tests: 113 of 113 on the owner's machine after the combo fix; `availability.test.js` then added one more (114 expected).
- Owner: everything works, tested on the phone, pushed to git.

## Not done yet
- Phase F Flutter app, remaining: the owner's other requested changes (list not yet received), the favourites picker and a phone test of slice 3.
- Phase U, UI polish with unslop (decided 12 Dec, not started): the screens look AI-generated. Plan, direction draft and first audit guess are in `Next.md` section 2b; the real Swiggy logo `public/assets/swiggy-1.svg` is kept. Needs the SVG file and screenshots first.
- Tests: `npm test` is 97 of 97 passing on the owner's machine (74 + 15 celebrations + 8 adjustments).
- Housekeeping still open: delete the two stub files (finding 2), `*.bak`, `temp_share/`; commit. Small: "Delete my history" does not detach celebration bookings yet.
- Milestone 7 (celebrations, Party Planner, Accept/Decline): done in Phase G, 12 Dec.
- Milestone 8 (real Swiggy MCP wiring): dropped 12 Dec; the owner has no access. Everything stays `Simulated`.
- Milestone 9: demo mode and polish, update README (credit unslop) and CLAUDE.md (sections 3, 6, 8.2, 13, Phase G, cashier adjustments).
- P2 Food Rescue: not started (optional).
- Update the deck in `report/` only if the owner wants it to mention the app (deck is the source of truth; do not modify without asking).

## NLP course project, Phase 1: data (30 Dec 2026, done)
- Added `docs/annotation-guide.md`, `nlp/data/aliases.json`, `nlp/text.py` (tokeniser), `nlp/generate.py`, `nlp/tests/test_generate.py`.
- Seed 42: 8,000 train and 1,000 dev queries. Dev uses held-out dishes and separate templates.
- Owner ran it on Windows: same held-out dishes, 3 of 3 tests passed.

## NLP course project, Phase 2: models 0 and 1 (30 Dec 2026, done)
- Added `nlp/models/` (gazetteer + regex, HMM + Viterbi), `nlp/evaluate.py`, `nlp/requirements.txt`, `nlp/tests/test_models.py` (5 NLP tests passing in the assistant's environment).
- Fixed a dev template in `generate.py` ("{P} me ..." tagged "me" as O, against the guide).
- Dev results, entity level (synthetic data): model 0 P 0.942, R 0.954, F1 0.948; model 1 P 0.651, R 0.807, F1 0.721 (DISH F1 0.571).
- Model 0 knows every menu name, held-out ones included, so its dev score is favoured. No gold results yet.

## NLP Phase 3: CRF, and results export (30 Dec 2026, done)
- `nlp/models/crf.py`. Owner ran it: 6 of 6 tests; dev F1 0.895 with gazetteer features, 0.732 without.
- `evaluate.py` now also writes `docs/results.xlsx` and `docs/figures/`.

## NLP Phase 4 and tagging service (30 Dec 2026, done)
- Added `nlp/models/bilstm.py` (BiLSTM-CRF, word2vec + BPE), `nlp/normalise.py`, `nlp/serve.py` (`POST /tag`, port 8000), `nlp/tests/test_serve.py`. 10 of 10 NLP tests passing in the assistant's environment.
- Dev F1 (synthetic): BiLSTM-CRF 0.743; without CRF 0.752; without BPE 0.726; without word2vec 0.697. One seed each, so small gaps mean little.
- The neural model is below model 0 (0.948) and the CRF with gazetteer (0.895) on dev. No gold results yet.
- Not done: Node `POST /api/search`, app and web screens.
- Owner ran it on Windows: 8 models trained, 10 tests passed, `/tag` answered correctly for "bistro ka veg burger" and "bistro ka burger". Owner's pre-fix dev F1: BiLSTM-CRF 0.734, without CRF 0.721, without BPE 0.752, without word2vec 0.697.

## NLP: progress bars and connector fix (30 Dec 2026)
- tqdm progress bars in `evaluate.py` and BiLSTM training.
- "bistro ki coffee" tagged "ki" as part of the dish. Added ki/ke/wali/wala templates and connector trimming in `normalise.py`; 11 tests passed in the assistant's environment. Owner reports it done; test output not seen.
- Post-fix dev F1 (assistant's run; data changed, so not comparable with earlier figures): gazetteer 0.948, HMM 0.751, CRF 0.906, CRF without gazetteer 0.755, BiLSTM-CRF 0.758, without CRF 0.706, without BPE 0.697, without word2vec 0.749. Owner's own figures are in `docs/results.xlsx`.

## NLP: coverage set, converter and progress meters (1 Jan 2027)
- A sheet of patterned queries (`Quarry_all_dishes.xlsx`) could not serve as the gold set: it reads as generated. It became a coverage set, `nlp/data/coverage.jsonl`, 1,361 unique queries, tagged automatically by rules using its Dish column (tags not hand-checked).
- New `nlp/convert.py`: `coverage` (patterned sheet), `sheet` (real queries to a labelling sheet with blank tags) and `gold` (finished rows to `gold.jsonl`). The labelling round trip was tried on one query in the assistant's environment.
- `evaluate.py` also scores `coverage`, and shows an overall meter, a per-model scoring bar and F1 lines. Owner ran it: all 24 steps finished (about 5 to 7 minutes).

## NLP: everyday phrasings in the training data (1 Jan 2027)
- First coverage run: 937 of 1,361 queries had a non-dish word never seen in training ("at", "is", "order", "kitne", ...).
- `generate.py` gained `PHRASE_TEMPLATES` and 3,000 extra training rows (11,000 in total), drawn after dev so that dev and the first 8,000 rows are unchanged.
- The first version included two near copies of dev templates ("{D} order karna hai", "{D} ke saath {D}"), which inflated dev scores (BiLSTM-CRF 0.874). Both were removed and the models rerun.
- Results, micro F1, one seed each ("before" = without the extra rows):

| Model | Dev F1 before | Dev F1 now | Coverage F1 before | Coverage F1 now |
|---|---|---|---|---|
| 0 Rules | 0.948 | 0.948 | 0.964 | 0.964 |
| 1 HMM | 0.751 | 0.806 | 0.645 | 0.946 |
| 2 CRF | 0.906 | 0.943 | 0.748 | 0.989 |
| 2 CRF without gazetteer | 0.755 | 0.829 | 0.685 | 0.966 |
| 3 BiLSTM-CRF | 0.737 | 0.802 | 0.719 | 0.966 |
| 3 without CRF | 0.713 | 0.773 | 0.717 | 0.977 |
| 3 without BPE | 0.724 | 0.733 | 0.793 | 0.970 |
| 3 without word2vec | 0.750 | 0.839 | 0.729 | 0.979 |

- Dev is synthetic. Coverage "now" is leaked, because the new templates were written after reading those queries; it only shows the phrasing gap is closed. Some new phrasings also resemble dev wording, so dev is not fully independent.
- Weakest point: BiLSTM-CRF DISH precision on dev (unseen dishes) is 0.549.
- `make_form.gs` written to create the query collection Google Form; not yet run.
- Not re-run after the generator change: `nlp/tests`. No gold results yet.
