# File detail: Swiggy Campus+ (12 Dec 2026, Phases A to E confirmed; Phase F slices 1 and 2, F2, the menu and cart and the collected step working on the phone; slice 3 written and in use)

Review status: **Full** = whole source read. **Mostly** = read, a few parts not seen. **Listed** = exists in your folder listing but I have not read it yet. **Written** = file supplied/written but not yet confirmed on the owner's machine (Phase C: run only against stand-in files).
Rule that applies everywhere: prices come only from menus and outlet combo discounts. Merchants and cashiers never see a student's food history.

## Root
| File | Purpose | Status |
|---|---|---|
| package.json | Workspaces (server, client); scripts `seed`, `dev`, `build`, `test`; dev dependency `concurrently`. `pg` and `nodemailer` live in `server/package.json` | Full |
| package-lock.json | npm lock | Listed |
| .env / .env.example | Settings (`LLM_PROVIDER`, `PORT`, `DEMO_MODE`, `DEMO_OTP`, `DATABASE_URL`, `SMTP_USER`, `SMTP_PASS`, `OWNER_EMAIL`, keys). `OWNER_EMAIL` is used for the owner’s student login. `.env` stays in the project root and git-ignored; loaded by `server/src/env.js` | Listed (never share `.env`) |
| .gitignore | Should ignore `.env`, `node_modules`, `data/runtime/` | Listed (check it) |
| CLAUDE.md | Source of truth for scope and rules. Needs updating for the Flutter app (sections 3, 6, 8.2, 13) | Full |
| README.md | Install, configure, run, reset, demo script | Listed |
| context.txt | Dump of source files used to share code with me; delete when done | Full |

## server/src
| File | Purpose | Status / notes |
|---|---|---|
| env.js | NEW. Loads the root `.env` whatever folder the server starts from. Must be the first import in `index.js` | Full |
| index.js | Express app and all routes (health, outlets, menu, logins, student, POS, merchant reset, `registerMerchantRoutes`). Imports `./env.js` first. KOT day IST. Phase C (11 Dec, replacement written): imports `registerTicketRoutes`, `menuFor`, `menuResponse`, `attachTicket`, `cashierView`, `issueOrder` from `tickets.js`; public and POS menu routes include out-of-stock marks; quote, orders and combos use `menuFor`; `/api/pos/lookup` returns `ticket` and stores `ticketId` in the session; walk-in `/api/pos/orders` uses `issueOrder` and refuses sessions with a ticket; `registerTicketRoutes(app, { sessions, limitUse })` added; `USE_LIMIT` env for tests. Phase B edits applied: imports `registerStudentAuthRoutes` and `requireStudent` from `emailOtp.js`; `/api/student/me`, `/orders`, `/share-code` use `requireStudent`; `registerStudentAuthRoutes(app)` added after `registerMerchantRoutes(app)`; old `/api/auth/student` login now also requires `DEMO_MODE`, so fixed `123456` login switches off with `DEMO_MODE=false` | Full (Phase C replacement confirmed 11 Dec). Phase E adds `import { registerStudentApi } from './studentApi.js'` and `registerStudentApi(app)` after `registerTicketRoutes(app, { sessions, limitUse })`; confirmed 11 Dec |
| merchant.js | NEW. Dashboard summary (`buildSummary`) and order status route, outlet-scoped, IST. Updated 11 Dec: statuses are `new`, `preparing`, `ready`, `collected` (one step at a time); collected orders stay in today's list; `open` counts only new and preparing; `today.collected` is a separate count; a ticket with no status counts as `new` | Full (mine). Collected update written 11 Dec; works by hand with the app (12 Dec) |
| store.js | Store: Neon when `DATABASE_URL` is set, otherwise JSON file; in memory for tests (`CAMPUS_NO_PERSIST`). Logs which storage is used. New collections must be added to `KEYS`. Seeds Neon only when `students` is empty. `reset()` leaves the runtime file alone in tests. Phase B: full replacement adds `devices` collection; Neon creates the `devices` table on first start, so no migration or Reset is needed for device sessions; Reset keeps device sessions. Phase C: adds `tickets` and `overrides` collections (Neon creates the tables on first start, no Reset needed) with `getTicket`, `addTicket`, `outOfStock`, `setOutOfStock`, `clearOutOfStock`; `reset()` also clears them and only deletes the runtime file when `CAMPUS_NO_PERSIST` is not set | Full (Phases B and C confirmed) |
| auth.js | HMAC-signed tokens, `requireAuth(...roles)`, scrypt PIN check, rate limiter, secret in `data/runtime/secret.txt` | Full |
| pos.js | `priceCart`: server-side pricing, diet and availability checks, outlet combo discounts, illustrative tax | Full |
| combos.js | Combo engine: filters, scoring, diversify, templated reasons, optional Grok ranking with validation and fallback | Full. See BUILD_LOG.md finding 8 |
| emailOtp.js | NEW Phase B. Student email OTP login: `POST /api/auth/student/request-code` and `POST /api/auth/student/verify-code`; known and unknown emails get same reply/speed because email is sent in background; limits 1/min, 3/10 min per email, 10/10 min per IP; code hashed, lasts 10 min, single-use, 5 wrong tries delete it; verify attempts limited per IP and per IP+email; returns `{token, name, expiresAt}`; token lasts 90 days and is tied to a `devices` row; `requireStudent`; `POST /api/auth/logout` deletes device row so token stops immediately | Written (Phase B, 10 Dec; Completed and virified against many test cases) |
| tickets.js | NEW Phase C. Ticket state machine and routes (student and cashier), `settle()` (the only place a ticket becomes paid), `issueOrder()` (order, KOT, bill, token; shared with walk-in orders), `sweep()` (expiry and end-of-day unlink), `menuFor`/`menuResponse`/`applyOverrides` (menus with out-of-stock marks), `attachTicket` (used by POS lookup), out-of-stock routes `GET`/`POST /api/availability`, `testHooks.reset`. Updated 11 Dec: `POST /api/student/tickets/:id/collected` (paid and kitchen-ready tickets only, else 409 `not-ready`; repeat is harmless; other students get 404 `ticket-not-found`) | Written (Phase C, confirmed 11 Dec: 18 tests, `npm test` 50 of 50 on the owner's machine). Collected route written 11 Dec; its tests pass (74 of 74); works by hand with the app (12 Dec) |
| studentApi.js | NEW Phase E. Student's own data, token decides whose: `GET`/`PATCH /api/student/profile` (diet, budget, birthday, favourites, primaryOutlet; whole-or-nothing validation; real item names only), `PATCH /api/student/consent`, `POST /api/student/dont-show` and `/dont-show/remove`, `POST /api/student/history/delete` (needs `confirm: true`; detaches orders and closed tickets, keeps live tickets), `GET /api/student/data-centre`, `POST /api/student/combos` (uses `menuFor`; `cheaper: true` = 75% of budget). Limits 30 writes and 30 combo calls per minute per student. `testHooks.reset` | Written (Phase E, 11 Dec; confirmed, 63 tests passing in total) |
| swiggyMcp.js | Adapter: `searchRestaurants`, `getMenu`, returns `source: "mock"`; MCP not connected | Listed |
| util.js | `maskRegNo` (keeps first 5 characters) | Full |
| config/economics.js | Illustrative commission 10%, cost Rs 3/order, celebration Rs 3000 x 20/month | Full |
| config/pos.js | Illustrative tax rate 5%, order type "Counter pickup" | Full |

## server/tests
| File | Purpose | Status |
|---|---|---|
| setup.js | Sets `CAMPUS_NO_PERSIST=1`, `DEMO_OTP`, `DEMO_MODE` so tests never touch Neon or demo data. Phase B adds `OWNER_EMAIL` set to a fake address so tests never use the real owner email | Full |
| auth.test.js | 12 tests; 23 existing tests with `combos.test.js` passed on 10 Dec. Phase B total 32 with `studentOtp.test.js` (23 + 9). Phase C total 50 with `tickets.test.js` (+18). Phase E total 63 with `studentApi.test.js` (+13). Still passes unchanged against the Phase C `index.js` (12 of 12 in the stand-in run) | Full |
| combos.test.js | Combo engine tests (budget, diet, availability, fallback, validation, masking, Grok fallbacks), 11 tests | Listed |
| tickets.test.js | NEW Phase C. 18 tests: server pricing, diet/stock refusal, cash flow, UPI flow, no KOT before payment, no double payment, edit voids request and stale revision refused, decline UPI then cash, own tickets only, expiry, cancel, one live ticket, out of stock and switch back on, empty ticket, reopen on stock change, walk-in blocked with a ticket, outlet/session scoping, history-consent unlink, token numbers. Sets `USE_LIMIT` and imports `index.js` dynamically | Written (Phase C, confirmed 11 Dec; 50 passed in total) |
| studentApi.test.js | NEW Phase E. 13 tests: login needed on every route, valid profile update (real item names), bad input refused and nothing changed, profile route cannot touch regNo/name/consent/dontShow, own record only, consent rules and live ticket follows history choice, combos within budget and diet, no consent gives no combos, cheaper budget, out-of-stock never offered, Not for me add/remove, history delete (needs confirm, keeps live tickets and other students), Data Centre masking | Written (Phase E, 11 Dec; confirmed, 63 passed in total) |
| studentOtp.test.js | NEW Phase B. 9 tests for email OTP request/verify, hashed code, single-use/expiry/5-attempt deletion, per-email/IP rate limits, device session, logout revocation | Written (Phase B, 10 Dec; Completed and virified against many test cases) |
| merchant.test.js | NEW 11 Dec. 7 tests of the dashboard summary: status list order (new, preparing, ready, collected), collected stays in today's list, open count, collected count, yesterday not counted, no status counts as new, outlet scoping (no outlet = all) | Written; passing (74 of 74 in total on the owner's machine) |
| collected.test.js | NEW 11 Dec. 4 tests of the collected step: refused without login, unpaid or not-ready (409 `not-ready`); happy path with a double press and merchant summary; another student cannot collect; merchant one step at a time, cannot skip or go back, can mark collected. Accepts 403 or 404 for another student's ticket (server returns 404) | Written; passing. First run had 3 failures (404, route missing from the running server); after the fix `npm test` is 74 of 74 (63 + 7 + 4) |

## scripts and data
| File | Purpose | Status |
|---|---|---|
| scripts/generateSeed.mjs | Deterministic seed generator, IST order hours, also writes `staff.json` with scrypt-hashed demo PINs | Full (fixed, run 10 Dec) |
| scripts/checkSetup.mjs | Neon and Gmail check (never prints secrets); both OK on 10 Dec | Full |
| data/outlets.json | 5 outlets (illustrative) | Listed |
| data/menus/*.json | One menu per outlet: items, diet, tags, availability, combos with discounts | Listed |
| data/students.json | 4 students. Fields: regNo, name, diet, budget {min,max}, birthday, favourites, consent {personalisation, birthday, history}, dontShow, primaryOutlet, demo. **No `email` field yet**. Phase B reads the owner’s email from `OWNER_EMAIL` at login time, so it is not in `students.json` or Neon seed data. Other students can get an `email` field later; adding it to seed data would need a Neon Reset | Full |
| data/orders.json | 96 seeded orders: id, regNo, status "completed", outletId, ts, items, total | First 3 read |
| data/staff.json | Cashier and merchant accounts with scrypt-hashed demo PINs (cashier-bistro, merchant-bistro, cashier-underbelly) | Redacted copy read |
| data/runtime/state.json, secret.txt | Generated at run time; git-ignored; reset by the Reset button. Phase B: Reset keeps device sessions, so pressing Reset before a demo does not sign your phone out | Listed |

## client
| File | Purpose | Status |
|---|---|---|
| src/App.jsx | Routes: /login, /pos, /student, /merchant with role guards | Full |
| src/main.jsx, index.css, index.html, vite/tailwind/postcss configs | Entry and build setup; Swiggy colour tokens in Tailwind | Tailwind config read, rest listed |
| src/pages/Login.jsx | Staff and student tabs plus demo shortcuts. Student tab goes away with the Flutter move | Full |
| src/pages/Pos.jsx | Cashier screen. Phase D (11 Dec): ticket mode after scan (edit items, per-item Out of stock, Confirm with student, Cash received, Send UPI request, waiting note, Cancel ticket, 3-second polling), out-of-stock list with Switch back on, KOT and bill with token after payment. Walk-in cart mode unchanged. Ticket JSON guesses live in `normTicket`, `money` (reads `pricing`) and `slipsOf` at the top. Birthday banner still has placeholder text | Full (Phase D replacement confirmed 11 Dec) |
| src/pages/Merchant.jsx | REPLACED: live orders, status buttons, charts, impact panel, reset. Updated 11 Dec: grey "collected" pill (row slightly faded), "Mark collected" button on a ready order, Collected today stat box, open count only new and preparing | Full (mine). Collected update written 11 Dec; works by hand with the app (12 Dec) |
| src/pages/Student.jsx | Web student page (show code, profile, orders). Fallback only; to be removed later | Full |
| src/components/Badge.jsx, TopBar.jsx, RequireRole.jsx | Source badge, top bar with logout, role guard | Full |
| src/components/Slips.jsx | Thermal-style KOT and Bill slips with print CSS. Phase D: shows a Token row when `kot.token` or `bill.token` exists | Full (Phase D edit confirmed 11 Dec) |
| src/lib/api.js | (Seen 11 Dec; no change needed for the collected step because `merchantSetStatus` sends any status.) `fetch` wrapper with token and friendly errors; `rupees()`; merchant calls. Phase D adds `posTicket`, `posTicketItems`, `posOutOfStock`, `posConfirm`, `posPayment`, `posTicketCancel`, `availability`, `setAvailability` and friendly messages for `ticket-changed`, `session-has-ticket`, `stale-revision` | Full (Phase D edit confirmed 11 Dec) |
| src/lib/auth.jsx | Session context (sessionStorage) | Full |
| src/merchant.routes.js | **Unmerged stub, delete** | Full |
| src/lib/api.merchant.additions.js | **Unmerged stub, delete** | Full |

## mobile (Flutter app, Phase F, Android only)
The Dart files below were written in chat and built on the owner's machine, not compiled in my sandbox. On 11 Dec the owner uploaded the 11 `mobile/lib` files and this table was rewritten from that source. On 12 Dec the app side of the collected step was applied in five files (`api.dart`, `common.dart`, `order_screen.dart`, `ticket_screen.dart`, `home_screen.dart`) and confirmed on the phone; their rows describe the updated files. The other rows describe the 11 Dec copies.
| File | Purpose | Status |
|---|---|---|
| mobile/pubspec.yaml | Created by `flutter create` (project `campus_plus`, org `com.campusplus`). Packages added: `http`, `flutter_secure_storage`, `qr_flutter`, `provider` | Listed (not re-read) |
| mobile/android/app/src/main/AndroidManifest.xml | Patched: `android:usesCleartextTraffic="true"` on `<application>` (debug only, remove before sharing a build) and the `INTERNET` permission | Confirmed 11 Dec |
| mobile/android/app/build.gradle.kts | Set `minSdk = 23` only if Gradle complains | Listed |
| mobile/lib/main.dart | Entry: `ChangeNotifierProvider` with `Session()..restore()`, Material 3 theme seeded with Swiggy orange on a white background, spinner while restoring, then `HomeScreen` or `LoginScreen` | Full (read from source 11 Dec) |
| mobile/lib/api.dart | API client. Base `http://localhost:4000` (works only through `adb reverse`). 10-second timeout; no network gives `network` ("Cannot reach the server..."); a 401 on a signed-in request calls `onSignedOut`. Friendly messages for known error codes (unknown ones show "Something went wrong (code)"). Calls: login (`requestCode`, `verifyCode`, `logout`); data (`me`, `profile`, `dataCentre`, `updateProfile`, `updateConsent`, `removeNotForMe`, `deleteHistory`); `menu(outletId)` = `GET /api/menu/:outletId` reading `data.items`; `outlets`; `combos`; `notForMe`; tickets (`createTicket`, `tickets`, `ticket`, cancel, pay, decline-upi); `shareCode`. `markCollected(id)` = `POST /api/student/tickets/:id/collected` (added 12 Dec) and a `not-ready` message | Full (updated 12 Dec); confirmed on the phone |
| mobile/lib/session.dart | Login state: token and name in secure storage, restore on start, `signIn`, `signOut` (calls logout, then clears), a 401 clears the session. `_clear` runs `deleteAll()` on secure storage, so signing out also wipes anything else kept there | Full (read from source 11 Dec) |
| mobile/lib/login_screen.dart | Email box, Send code, 6-digit code field (max 6, numbers only), "Use a different email or get a new code", inline error, `Simulated` badge. Says "If that email is registered..." so it never reveals whether an email exists | Full (read from source 11 Dec) |
| mobile/lib/home_screen.dart | Shell: app bar "Hi <name>" with sign-out icon; three tabs (Order, My orders, My data) in an `IndexedStack`. The Order tab stays alive; the other two are built only while selected, so they reload each time they are opened. The top comment was fixed to "three tabs" on 12 Dec | Full (updated 12 Dec) |
| mobile/lib/common.dart | Colours, `rs()` rupee formatting, `SimBadge`, `kStatusWords` (`new` = Pending, `preparing` = Preparing, `ready` = "Done, it's hot", `collected` = Collected, added 12 Dec) and `OrderStatusCard` (token and outlet, the word, 3-step bar (grey and full when collected), green with "Collect it from the counter" when ready, optional "Got it" button when `onDismiss` is given, tap opens the order) | Full (updated 12 Dec); confirmed on the phone |
| mobile/lib/order_screen.dart | Order tab: outlet dropdown (defaults to the primary outlet), budget slider Rs 20 to 300 (starts from the saved max budget), "Suggest combos for me", "Browse full menu", combo cards (items, total, "Saves" chip, "Why this?", "Not for me" dialog then re-suggest, "Show cheaper", "Order at counter"), "You have an order waiting" card. Status card for today's paid order that is new, preparing or ready; polls every 3 seconds while a ticket is live or a paid order is on the card (including ready, so a merchant "Mark collected" removes it). "Got it" on the green card calls `markCollected`, so the server records it; the old secure-storage `dismissed_orders` code and its import were removed (12 Dec) | Full (updated 12 Dec); confirmed on the phone |
| mobile/lib/ticket_screen.dart | One order: status text, token and `OrderStatusCard` when paid, simulated UPI Pay and Decline, items and totals (subtotal, combo discount, tax, total), bill line, counter code with registration number and QR (valid 2 minutes, single use, "New code"), Cancel order while live. "I have collected it" button on a ready order (calls `markCollected`). Polls every 3 seconds while live, or paid and new, preparing or ready. The top status text for a collected order is unchanged ("Paid. Your order is with the kitchen."); the card under it shows Collected | Full (updated 12 Dec); confirmed on the phone |
| mobile/lib/data_screen.dart | My data (slice 3, editable). Loads `data-centre` and `profile`; banner, rows with a switch for consent rows, tap-to-edit for Diet (dialog), Budget band (range slider Rs 10 to 300), Birthday (date picker, or remove) and Not for me (tap an item to show it again). "Delete my order history" asks for confirmation and shows how many orders were unlinked. Each change reloads from the server; pull to refresh. **No favourites editor** | Full (read from source 11 Dec) |
| mobile/lib/orders_screen.dart | My orders (slice 3): tickets newest first (outlet and status label, date and time, items, token and kitchen word for paid orders, total); tap opens the ticket screen; pull to refresh. Status labels: Paid, Cancelled, Expired, Saved, At the counter, Awaiting payment. `kStatusWords` has a `collected` entry since 12 Dec, so a collected order should show "Collected" (file not changed; not checked on the phone) | Full (read from source 11 Dec) |
| mobile/lib/menu_screen.dart | Browse full menu: loads `GET /api/menu/:outletId` and the student's diet; items grouped by category with a diet dot (green veg, yellow eggetarian, red non-veg); out-of-stock items greyed with "Not available now" and cannot be added. Diet filter switch (on by default): a veg student sees veg only, eggetarian sees veg and eggetarian, non-veg sees all. Cart up to 10 of each; bottom bar shows count and a rough total before tax; "Order at counter" creates a ticket and replaces the screen with the ticket screen | Full (read from source 11 Dec); confirmed on the phone |
| mobile/test/widget_test.dart | Starter test, deleted on purpose (it refers to the counter app) | Deleted |
Still to add in the app: the owner's other requested changes (list not yet received) and a favourites picker (the menu route `GET /api/menu/:outletId` is known; the picker goes in `data_screen.dart` and saves through `PATCH /api/student/profile` with `favourites`, max 10 real item names). Data Centre controls, "My orders", menu and cart, F2 and the collected step are in the app.

## docs, report, public
| File | Purpose | Status |
|---|---|---|
| docs/BUILD_LOG.md | Build log. Phases A to E logged and confirmed. Phase F slices 1 and 2 (Flutter login, home, order flow) logged as working on the phone; slice 3, F2, menu and cart and the collected step logged under "Phase F continued" (app side confirmed 12 Dec) | Updated 12 Dec |
| docs/file_detail.md, Next.md | This file and the plan. Phase F slices 1 to 3, F2, menu and cart and the collected step done (confirmed on the phone 12 Dec); next are the owner's other requested changes, the favourites picker and a phone test of slice 3 | Updated 12 Dec |
| docs/decisions.md | Decisions and new-dependency notes. Phase D decisions added 11 Dec (two-mode POS, polling, confirmations, out-of-stock list, no new dependency). `pg`, `nodemailer`, Neon storage and `env.js` recorded; Phase C decisions added 11 Dec (counter code reuse, ticket rules, out-of-stock marks, token numbers, history-consent unlink, `USE_LIMIT`). Phase B decisions added: student login by emailed 6-digit code (hashed, 10 min, single-use, 5 attempts), 90-day device session in Neon table `devices`, logout deletes session; owner’s email comes from `OWNER_EMAIL`, not committed files; email sent in background so timing does not reveal registered emails. Phase E decisions added 11 Dec (student routes in `studentApi.js`, validation rules, history delete detaches, cheaper = 75%, limits, no new dependency). Phase F decisions added 11 Dec (Flutter packages `http`, `flutter_secure_storage`, `qr_flutter`, `provider` added; debug-only cleartext HTTP; server address through `adb reverse`; app behaviour rules). Later 11 Dec: F2 built, slice 3, menu and cart, and the collected step (server-side `collected` status, student and merchant buttons, why the phone-only fix was dropped); 12 Dec: collected step applied in the app, and the polling rule (keep polling while ready) | Updated 12 Dec |
| docs/swiggy-mcp-tools.md | Placeholder until MCP tools are known | Listed |
| docs/research-results.md, survey.md, cafe-interview-guide.md | Research notes | Listed |
| report/Swiggy_Campus_Plus.pptx | The 5-slide deck. Do not modify | Listed |
| public/assets/swiggy-1.svg | Logo asset | Listed |

## Phase B operational notes
- Pending OTP codes live in server memory; a restart means asking for a new code.
- Logout revokes only student tokens. Staff tokens still just expire after 8 hours.
- Old demo-login tokens have no device id, so they keep working until the old `/api/auth/student` login is removed after the 15 Dec check.
- Mail failures are logged without the address or the code. If no mail arrives, look for `login email failed:` in the server console.
- Check: `npm test` target is 32 passing (23 existing + 9 new). Then start the server and use the PowerShell `request-code` / `verify-code` commands with the college email; confirm the email arrived and login worked.

## Phase C operational notes
- Tickets and out-of-stock marks are stored (Neon tables `tickets` and `overrides`, or the runtime JSON file) and survive a restart. The merchant Reset button clears both.
- POS session ids and one-time share codes are still in memory only; after a server restart the cashier scans again, which reloads the ticket.
- Expiry and the end-of-day unlink run when a ticket route is called, not on a timer.
- The app and the POS poll every 3 seconds: students `GET /api/student/tickets/:id`, cashiers `GET /api/pos/ticket?sessionId=`.
- Check: `npm test` target is 50 passing (32 + 18). Then try the flow by hand: save a ticket as a student, scan at `/pos`, confirm and pay (needs the Phase D POS screen, or curl until then).
- Open assumption: `getMenu()` in `swiggyMcp.js` returns `{ data, ... }` and no `data` for an unknown outlet.

## Phase D operational notes
- The POS needs no server restart; it is client code only. After copying the three files Vite reloads.
- A ticket appears at the POS only after the student scan loads it (the share code is the counter code). Press "Change student" to leave a ticket and start another.
- "Switch back on" only works for items a cashier or merchant marked out of stock; items the seed lists as unavailable stay off.
- Test by hand: student side from PowerShell (login, `POST /api/student/tickets`, `/pay`, `/decline-upi`), cashier side at `/pos`. Run all PowerShell lines in one window so `$b` and `$h` stay set.

## Phase E operational notes
- Server only: add `studentApi.js`, restart the server (no database change; Neon tables are unchanged).
- Every route uses the student from the token. Demo-login tokens and email-login tokens both work.
- Favourites and Not for me take real menu item names only; the Flutter app should offer a picker built from the menus, not free text.
- "Delete my history" changes the Neon orders you seeded (regNo becomes null). Press Reset on `/merchant` to restore the seed. Reset also restores the seed students, so profile, consent and Not for me changes go back too.
- Test by hand from PowerShell: email login (`request-code`, `verify-code`), then `GET /api/student/data-centre`, `POST /api/student/combos` (with and without `cheaper`), `POST /api/student/dont-show` and `/remove`. Run all lines in one window so `$b` and `$h` stay set.
- `npm test` is 63 passing (50 + 13).

## Phase F operational notes
- Run the server first (`npm run dev` from the project root), then from `D:\SwiggyCampusPlus\mobile`: `adb reverse tcp:4000 tcp:4000` and `flutter run -d ZA222K75YD`. Run `flutter run` from `mobile/`, not the project root (the root gives "No pubspec.yaml file found").
- After a Dart edit press `r` (hot reload) or `R` (capital, hot restart) in the `flutter run` window. If a new file or package was added, stop with `q` and run again.
- `adb reverse` is cleared when the phone is unplugged; run it again. "Cannot reach the server" on Send code usually means that.
- If the phone shows the counter demo app, the old starter `main.dart` is still in `mobile/lib/`.
- Do not run `flutter upgrade` mid-project (Flutter 3.44.4, Dart 3.12.2).
- Cashier side of the test: `/pos` at `http://localhost:5173/pos`, Bistro cashier, registration number plus the 6-digit counter code from the phone.
- Slices 1 and 2, F2, slice 3 and the menu need no server change. The collected step changes `tickets.js` and `merchant.js` in `server/src`: copy both and restart the server (a Flutter hot restart does not pick up server changes). `npm test` is 74 of 74 passing (63 + 7 merchant + 4 collected). If the collected tests ever fail with 404, an old `tickets.js` is still running.
- Test the collected step by hand: pay a ticket, move it with the merchant buttons (Start preparing, Mark ready), press "Got it" on the phone, check the merchant row turns "collected" and the card stays gone after restarting the app. Done 12 Dec, works. Also try "I have collected it" on the ticket screen and "Mark collected" on the merchant page (the card should disappear within about 3 seconds).
- `order_screen.dart` no longer uses `flutter_secure_storage` (12 Dec); `session.dart` still does for the login token, so keep the package. A leftover `dismissed_orders` value on a phone is harmless and is wiped at sign-out.
- Menu: the app reads `GET /api/menu/:outletId`. If "Browse full menu" shows an error, check that path first.

## Files still to be created
- Housekeeping: delete `client/src/merchant.routes.js`, `client/src/lib/api.merchant.additions.js`, `*.bak`, `temp_share/`, `context.txt` when done
- `server/tests/merchant.test.js` and `collected.test.js`: done 11 Dec, `npm test` 74 of 74 passing
- Phase C files (`tickets.js`, `store.js`, `index.js` replacements, `tickets.test.js`) are done and confirmed (50 tests passing)
- Phase D files (`Pos.jsx`, `api.js`, `Slips.jsx`) are done and confirmed
- Phase E files (`studentApi.js`, `studentApi.test.js`, two-line `index.js` edit) are done and confirmed (63 tests passing)
- `mobile/` Flutter project: created; slices 1 and 2, F2 and the menu and cart working on the phone (11 Dec); the collected step working on the phone (12 Dec; server tests 74 of 74 passing); slice 3 written and in use. Still to write: the owner's other requested changes and the favourites picker
- Phase B files (`emailOtp.js`, `studentOtp.test.js`, `setup.js` update) are done and confirmed
- No longer needed: `db.js`, `store.pg.js`, `store.memory.js`, `schema.sql`, `seedDb.mjs`