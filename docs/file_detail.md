# File detail: Swiggy Campus+ (11 Dec 2026, Phases A to E confirmed; Phase F slices 1 and 2 working on the phone)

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
| merchant.js | NEW. Dashboard summary (`buildSummary`) and order status route, outlet-scoped, IST | Full (mine) |
| store.js | Store: Neon when `DATABASE_URL` is set, otherwise JSON file; in memory for tests (`CAMPUS_NO_PERSIST`). Logs which storage is used. New collections must be added to `KEYS`. Seeds Neon only when `students` is empty. `reset()` leaves the runtime file alone in tests. Phase B: full replacement adds `devices` collection; Neon creates the `devices` table on first start, so no migration or Reset is needed for device sessions; Reset keeps device sessions. Phase C: adds `tickets` and `overrides` collections (Neon creates the tables on first start, no Reset needed) with `getTicket`, `addTicket`, `outOfStock`, `setOutOfStock`, `clearOutOfStock`; `reset()` also clears them and only deletes the runtime file when `CAMPUS_NO_PERSIST` is not set | Full (Phases B and C confirmed) |
| auth.js | HMAC-signed tokens, `requireAuth(...roles)`, scrypt PIN check, rate limiter, secret in `data/runtime/secret.txt` | Full |
| pos.js | `priceCart`: server-side pricing, diet and availability checks, outlet combo discounts, illustrative tax | Full |
| combos.js | Combo engine: filters, scoring, diversify, templated reasons, optional Grok ranking with validation and fallback | Full. See BUILD_LOG.md finding 8 |
| emailOtp.js | NEW Phase B. Student email OTP login: `POST /api/auth/student/request-code` and `POST /api/auth/student/verify-code`; known and unknown emails get same reply/speed because email is sent in background; limits 1/min, 3/10 min per email, 10/10 min per IP; code hashed, lasts 10 min, single-use, 5 wrong tries delete it; verify attempts limited per IP and per IP+email; returns `{token, name, expiresAt}`; token lasts 90 days and is tied to a `devices` row; `requireStudent`; `POST /api/auth/logout` deletes device row so token stops immediately | Written (Phase B, 10 Dec; Completed and virified against many test cases) |
| tickets.js | NEW Phase C. Ticket state machine and routes (student and cashier), `settle()` (the only place a ticket becomes paid), `issueOrder()` (order, KOT, bill, token; shared with walk-in orders), `sweep()` (expiry and end-of-day unlink), `menuFor`/`menuResponse`/`applyOverrides` (menus with out-of-stock marks), `attachTicket` (used by POS lookup), out-of-stock routes `GET`/`POST /api/availability`, `testHooks.reset` | Written (Phase C, confirmed 11 Dec: 18 tests, `npm test` 50 of 50 on the owner's machine) |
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
| (missing) merchant.test.js | Needed: scoping, status order, 409 on skipping, no full reg numbers | To write |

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
| src/pages/Merchant.jsx | REPLACED: live orders, status buttons, charts, impact panel, reset | Full (mine) |
| src/pages/Student.jsx | Web student page (show code, profile, orders). Fallback only; to be removed later | Full |
| src/components/Badge.jsx, TopBar.jsx, RequireRole.jsx | Source badge, top bar with logout, role guard | Full |
| src/components/Slips.jsx | Thermal-style KOT and Bill slips with print CSS. Phase D: shows a Token row when `kot.token` or `bill.token` exists | Full (Phase D edit confirmed 11 Dec) |
| src/lib/api.js | `fetch` wrapper with token and friendly errors; `rupees()`; merchant calls. Phase D adds `posTicket`, `posTicketItems`, `posOutOfStock`, `posConfirm`, `posPayment`, `posTicketCancel`, `availability`, `setAvailability` and friendly messages for `ticket-changed`, `session-has-ticket`, `stale-revision` | Full (Phase D edit confirmed 11 Dec) |
| src/lib/auth.jsx | Session context (sessionStorage) | Full |
| src/merchant.routes.js | **Unmerged stub, delete** | Full |
| src/lib/api.merchant.additions.js | **Unmerged stub, delete** | Full |

## mobile (Flutter app, Phase F, Android only)
The Dart files below were written in chat and built on the owner's machine, not compiled in my sandbox. They were not re-read for this update, so the purpose column for slice 2 follows the owner's test description.
| File | Purpose | Status |
|---|---|---|
| mobile/pubspec.yaml | Created by `flutter create` (project `campus_plus`, org `com.campusplus`). Packages added: `http`, `flutter_secure_storage`, `qr_flutter`, `provider` | Listed (not re-read) |
| mobile/android/app/src/main/AndroidManifest.xml | Patched: `android:usesCleartextTraffic="true"` on `<application>` (debug only, remove before sharing a build) and the `INTERNET` permission | Confirmed 11 Dec |
| mobile/android/app/build.gradle.kts | Set `minSdk = 23` only if Gradle complains | Listed |
| mobile/lib/main.dart | Entry: `Provider` with `Session()..restore()`, orange Swiggy-style theme, shows a spinner, then `HomeScreen` or `LoginScreen` | Written, confirmed 11 Dec (946 bytes; the 4,927-byte starter must not remain) |
| mobile/lib/api.dart | API client. Server address `localhost:4000` (works only through `adb reverse`). Friendly errors, "Cannot reach the server" message. Replaced in slice 2 with the ticket, combos and data calls | Written, confirmed 11 Dec |
| mobile/lib/session.dart | Login state: token in secure storage, restore on start, sign-out (calls logout), clears token on a 401 | Written, confirmed 11 Dec |
| mobile/lib/login_screen.dart | Email box, Send code, 6-digit code field | Written, confirmed 11 Dec |
| mobile/lib/home_screen.dart | Slice 2: two bottom tabs (Order, My data), sign-out icon, "order waiting" card | Written, confirmed 11 Dec |
| mobile/lib/common.dart | New in slice 2: shared helpers for the screens | Written, confirmed 11 Dec |
| mobile/lib/order_screen.dart | New in slice 2: Order tab side (outlet, budget slider, combos, Why this?, Not for me, Show cheaper, Order at counter). Which of the new files holds which screen is to be confirmed from source | Written, confirmed 11 Dec |
| mobile/lib/ticket_screen.dart | New in slice 2: order screen side (3-second refresh, counter code and QR, cashier changes, UPI Pay and Decline, token and bill, Cancel order) | Written, confirmed 11 Dec |
| mobile/lib/data_screen.dart | New in slice 2: My data tab (Data Centre, read-only) | Written, confirmed 11 Dec |
| mobile/test/widget_test.dart | Starter test, deleted on purpose (it refers to the counter app) | Deleted |
Still to add in the app: Data Centre controls, "My orders", menu and cart, and F2 (live order status card: Pending, Preparing, Done). F2 will most likely touch `home_screen.dart` (status card on the Order tab), `ticket_screen.dart` (labels) and `api.dart` (if a new call is needed); no server file change is expected (`merchant.js` sets the status, `tickets.js` returns `orderStatus` on the ticket; to verify they stay in step).

## docs, report, public
| File | Purpose | Status |
|---|---|---|
| docs/BUILD_LOG.md | Build log. Phases A to E logged and confirmed. Phase F slices 1 and 2 (Flutter login, home, order flow) logged as working on the phone | Updated 11 Dec |
| docs/file_detail.md, Next.md | This file and the plan. Phase F slices 1 and 2 done; next are the owner's requested changes, Data Centre controls and "My orders" | Updated 11 Dec |
| docs/decisions.md | Decisions and new-dependency notes. Phase D decisions added 11 Dec (two-mode POS, polling, confirmations, out-of-stock list, no new dependency). `pg`, `nodemailer`, Neon storage and `env.js` recorded; Phase C decisions added 11 Dec (counter code reuse, ticket rules, out-of-stock marks, token numbers, history-consent unlink, `USE_LIMIT`). Phase B decisions added: student login by emailed 6-digit code (hashed, 10 min, single-use, 5 attempts), 90-day device session in Neon table `devices`, logout deletes session; owner’s email comes from `OWNER_EMAIL`, not committed files; email sent in background so timing does not reveal registered emails. Phase E decisions added 11 Dec (student routes in `studentApi.js`, validation rules, history delete detaches, cheaper = 75%, limits, no new dependency). Phase F decisions added 11 Dec (Flutter packages `http`, `flutter_secure_storage`, `qr_flutter`, `provider` added; debug-only cleartext HTTP; server address through `adb reverse`; app behaviour rules) | Updated 11 Dec |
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
- The app needs no server change; the server is unchanged since Phase E (`npm test` 63 passing).

## Files still to be created
- Housekeeping: delete `client/src/merchant.routes.js`, `client/src/lib/api.merchant.additions.js`, `*.bak`, `temp_share/`, `context.txt` when done
- `server/tests/merchant.test.js`
- Phase C files (`tickets.js`, `store.js`, `index.js` replacements, `tickets.test.js`) are done and confirmed (50 tests passing)
- Phase D files (`Pos.jsx`, `api.js`, `Slips.jsx`) are done and confirmed
- Phase E files (`studentApi.js`, `studentApi.test.js`, two-line `index.js` edit) are done and confirmed (63 tests passing)
- `mobile/` Flutter project: created, slices 1 and 2 done and working on the phone (11 Dec). Still to write: Data Centre controls, "My orders", menu and cart, and the owner's requested changes
- Phase B files (`emailOtp.js`, `studentOtp.test.js`, `setup.js` update) are done and confirmed
- No longer needed: `db.js`, `store.pg.js`, `store.memory.js`, `schema.sql`, `seedDb.mjs`