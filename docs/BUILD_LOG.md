# Build log: Swiggy Campus+ prototype (updated 11 Dec 2026, Phases A to E confirmed; Phase F slices 1 and 2 confirmed on the phone)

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
- Today (IST) sales, order count, average bill, repeat-student count (count only, no identities). Live order list from today's KOTs with status buttons. Status can only move forward one step (new, preparing, ready), otherwise 409.
- Busiest-hours chart, top-items chart (recharts), Business impact panel (GMV, commission, variable cost, contribution, celebration calculator) driven by `config/economics.js`, captioned "Illustrative assumptions, not actual Swiggy rates". Page polls every 3 seconds.
- `client/src/pages/Merchant.jsx` rewritten; `api.js` gained `merchantSummary` and `merchantSetStatus`.
- Aggregation (`buildSummary`) was tested with made-up data; there is no automated test for the routes yet.
- Left out on purpose: booking requests (Accept/Decline) and celebrations-per-week chart, because bookings arrive with milestone 7.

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
- No server change in Phase F. The Flutter source files were not compiled in the assistant's sandbox; they were built and run on the owner's machine.
- Requested 11 Dec (F2, not built yet): the student sees the current order status until the order is delivered, in student words: Pending, Preparing, Done (it's hot). Slice 2 already shows a kitchen status after payment on the order screen; F2 adds the three plain labels and a status card on the Order tab that stays while the order is open. Server statuses today are `new`, `preparing`, `ready` (merchant moves them forward one step). There is no state after `ready` yet, so "delivered" needs an owner decision (see Next.md section 5).
- Not done in Phase F yet: Data Centre controls in the app (consent toggles, pause or delete history, edit diet and budget), "My orders" list, menu and cart (single items, not only combos), and the changes the owner has asked for.

## New ordering flow decided 10 Dec 2026
Student orders in the app, shows a QR (or registration number plus counter code) at the counter, the cashier can change the order, confirms it, takes cash or sends a UPI request to the app, and the student receives a token and bill. Details in `Next.md`. Server side done in Phase C, the POS screen in Phase D and the student API in Phase E (all 11 Dec); the Flutter app (Phase F) has slices 1 and 2 (login, then the order flow) working on the phone as of 11 Dec.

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
3. No automated tests cover the merchant routes. Add `server/tests/merchant.test.js` as a separate file (the login rate-limit test in `auth.test.js` locks `merchant-bistro` for 60 seconds inside that process).
4. `Pos.jsx` demo date used the UTC date. FIXED (IST). KOT numbering also fixed.
5. (Still open after Phase D.) The POS birthday banner contains placeholder text ("Celebrations booking comes next") and lacks the "Plan a celebration" shortcut from the spec. Fix during polish.
6. Server side FIXED in Phase E (consent, history delete, "Not for me", "Show cheaper"). The student screens for them are still to build in the Flutter app (Phase F).
7. Student login was a static simulated OTP (`123456`). Email OTP is done (Phase B). The old demo login stays for now; the 15 Dec check was met early on 11 Dec, so it can be removed (set `DEMO_MODE=false` or delete the route) when the owner decides.
8. `combos.js`: combo ids are rank-based per request; favourites match by item name; combo hour uses server local time; `reasonsFor` has an unused parameter and combo objects carry an internal `now` field. Harmless, but note for cleanup.
9. Only 3 staff accounts exist (2 cashiers, 1 merchant). Underbelly has a cashier but no merchant login.
10. `.gitignore` and `.env`: confirm with `git check-ignore .env data/runtime` that both are ignored before committing.
11. `merchant.js` status change persists only because `addAudit` is called afterwards. Add an explicit `store.save()` if that ever changes. (`tickets.js` calls `store.save()` explicitly.)
12. Check `store.reset()` in your repo: the copy sent on 11 Dec had no `CAMPUS_NO_PERSIST` guard on the runtime-file delete, although Phase A was logged as fixed. The Phase C `store.js` has it.

## Not done yet
- Phase F Flutter app, remaining: Data Centre controls (consent toggles, pause or delete history, edit diet and budget), "My orders", menu and cart (single items), F2 live order status for the student (Pending, Preparing, Done), and the owner's requested changes. Then polish and celebrations.
- Housekeeping still open: delete the two stub files (finding 2), `*.bak`, `temp_share/`; commit; add `server/tests/merchant.test.js`.
- Milestone 7: celebrations and AI Party Planner (`planner.js` not started), merchant booking Accept/Decline.
- Milestone 8: real Swiggy MCP wiring (needs the competition docs or credentials).
- Milestone 9: demo mode and polish, update README and CLAUDE.md.
- P2 Food Rescue: not started (optional).
- Update the deck in `report/` only if the owner wants it to mention the app (deck is the source of truth; do not modify without asking).