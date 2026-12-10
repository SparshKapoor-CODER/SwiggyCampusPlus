# Next steps and plan (written 10 Dec 2026, deadline 22 Dec 2026)

## 0. Open items for the owner (answer these first)
1. Accept Android licences: `flutter doctor --android-licenses` (type `y`), then `flutter doctor`  (the usesr did it so you canignore this one).
2. Test device: real phone over USB (`adb reverse tcp:4000 tcp:4000`, app uses `http://localhost:4000`) or emulator (`http://10.0.2.2:4000`).
3. Database: Neon online (default) or local Postgres. Create the project, put `DATABASE_URL` in `.env`. Never paste it in chat. Use only fictional demo data.
4. Email: do VIT emails look like `<name>.<registration_number>@vitbhopal.ac.in`? Plan assumes we look students up by an `email` field in the seed instead.
5. Sending real OTP emails is optional: Gmail with 2-step verification and an app password in `.env` (`SMTP_USER`, `SMTP_PASS`). Without it the server prints the code in its console and the app shows a "Simulated" badge.

## 1. Housekeeping (about 15 minutes)
- Delete `client/src/merchant.routes.js`, `client/src/lib/api.merchant.additions.js`, `*.bak` files and `temp_share/`.
- Fix the seed time zone bug (built.md finding 1) in `scripts/generateSeed.mjs`, run `npm run seed`, press Reset demo data. Needs the generator file.
- Confirm `.gitignore` covers `.env`, `node_modules`, `data/runtime/`.
- `git commit -m "Milestone 5: merchant dashboard"`.

## 2. Plan in detail

### Architecture after the change
- **Web (React):** `/login` (staff only), `/pos`, `/merchant`.
- **Server (Node + Express):** the same API, plus student email OTP login and student routes for the app. The server is the only thing that touches the database and the LLM.
- **Database (PostgreSQL):** mutable data only (students, consent, orders, KOTs, audit, login codes, device sessions, later bookings). Outlets, menus and staff stay read-only JSON.
- **Mobile (Flutter, Android only):** folder `mobile/` next to `client/` and `server/` (not an npm workspace).
- **Offline demo:** if `DATABASE_URL` is not set the server uses an in-memory store with the same interface, so tests and an offline recording still work.

### Phase A: Postgres data layer (about 1.5 days)
- New dependency `pg` (record in decisions.md).
- `server/sql/schema.sql` tables: `students` (reg_no, email unique, name, diet, budget_min, budget_max, birthday, primary_outlet, consent_personalisation, consent_birthday, consent_history), `student_dont_show` (reg_no, item_name), `orders` (id, reg_no nullable, outlet_id, ts, items jsonb, subtotal, discount, tax, total, payment jsonb, status, kot_no, bill_no), `kots` (order_id, kot_no, outlet_id, ts, status, student_masked, items jsonb), `audit` (ts, actor, action, meta jsonb), `login_codes`, `device_sessions`.
- `store` becomes async with the same function names; callers get `await`. Places to change: `index.js`, `merchant.js`, `combos.js` (already takes injected `getStudent` / `ordersOf`), tests.
- `scripts/seedDb.mjs` loads `data/*.json` into Postgres. The merchant Reset button truncates and reseeds.
- Add an `email` field to each seeded student. Use fictional addresses for fictional students. Keep the owner's real email out of committed files: read it from `.env` (`OWNER_EMAIL`).
- Acceptance: all existing tests pass on the in-memory store; a smoke test passes against Postgres; POS to merchant flow works on Postgres.

### Phase B: Email OTP login (about 1 day)
- `POST /api/auth/student/request {email}`: lower-case the email, check the domain allowlist (`ALLOWED_EMAIL_DOMAINS`, default `vitbhopal.ac.in`; a fictional demo domain only when `DEMO_MODE=true`) and that the student exists. **Always answer the same generic message** so nobody can discover which emails are registered. Limits: 3 requests per email per 10 minutes, 20 per IP per hour.
- Code: 6 digits from `crypto.randomInt`, stored as an HMAC hash (never plain), expires in 10 minutes, single use, 5 attempts then the code dies.
- Delivery: Nodemailer over SMTP (new dependency, record it). Fallback with no SMTP: print the code to the server console only (never in the API response) and mark the response `simulated: true`.
- `POST /api/auth/student/verify {email, code, deviceLabel}`: on success create a `device_sessions` row (random token, only its hash stored, about 90 days) and return the token. `requireAuth('student')` checks the session is not revoked. Add `POST /api/student/logout` and "sign out everywhere".
- Remove the static `DEMO_OTP` student path and the web Student demo shortcut.
- Tests (new file `studentOtp.test.js`): generic response for unknown email, wrong domain rejected, code expires, single use, attempt limit, rate limit, revoked session rejected.

### Phase C: Student API (about 1 day)
All routes act only on the registration number inside the token, never on a request parameter.
- `GET /api/student/me`, `PATCH /api/student/profile` (declared diet, budget, favourites, optional birthday).
- `PATCH /api/student/consent` (personalisation, birthday, history). History off means new orders are guest orders and the combo engine ignores history.
- `GET /api/student/orders`, `DELETE /api/student/orders` (real delete), pause = history consent off.
- `POST /api/student/dont-show {item}` and `DELETE` (the "Not for me" action), `POST /api/student/combos {outletId, budget}` (also used for "Show cheaper"), `GET /api/student/data-centre` (each data item, why it is used, its control), `POST /api/student/share-code` (existing).
- Tests (`studentApi.test.js`): student A can never read or change student B; delete really removes rows; veg student never receives egg or non-veg combos; prices identical for all students.

### Phase D: Flutter app (about 3 days)
- Project: `flutter create mobile --org com.campusplus --platforms android`.
- Packages (record in decisions.md): `http`, `flutter_secure_storage`, `qr_flutter`, `provider`.
- Config: `--dart-define=API_BASE=http://localhost:4000`. Android debug builds need a network security config that allows cleartext HTTP to localhost (Android 9+ blocks it otherwise). Release builds are never published.
- Theme: Swiggy orange `#FC8019`, charcoal `#282C3F`, tint `#FFF3E8`, grey `#686B78`. A `Simulated` badge widget on every screen that uses simulated data.
- Screens: Splash (check saved session), Email entry, Code entry, First-login consent, Home (outlet picker, budget slider, Suggest combos, "Why this?", "Not for me", "Show cheaper"), Show at counter (QR plus 6-digit code with countdown), Orders (pause and delete), Data Centre (table of data items, toggles, delete my history, banner "No device profiling. Prices are the same for everyone."), Celebrations (Phase E), Log out.
- QR content: registration number plus one-time code. The POS keeps its "Scan QR (simulated)" button and the typed fallback.
- Acceptance: install on the phone, log in by email code, see combos within budget, show the code, the cashier verifies it on `/pos`, order appears in app history and on `/merchant`.

### Phase E: Celebrations and AI Party Planner (milestone 7, about 1.5 days)
- `server/src/planner.js`: parse free text to a strict JSON request (LLM or regex fallback), build a package from the outlet's real menu for N guests, show the maths, apply "Proposed offers" from config, total within budget or show the closest option.
- `bookings` table with status `pending`, deposit (simulated). Merchant dashboard gets booking requests with Accept/Decline; the app shows the status change.

### Phase F: Swiggy MCP adapter (milestone 8)
- Needs the competition docs or credentials. Until then keep the mock adapter and the `Simulated` badge. Do not invent tool names.

### Phase G: Polish and video (milestone 9)
- Update README and CLAUDE.md (sections 3, 6, 8.2, 13) for the app, fix POS birthday banner text and add the "Plan a celebration" shortcut, no console errors, clean reset, demo mode.
- Dry run twice, record the 2 to 3 minute video, submit.

## 3. Schedule
| Date | Work |
|---|---|
| 10-11 Dec | Housekeeping, licences, Phase A |
| 12-13 Dec | Phase B and C |
| 14-16 Dec | Phase D (core: login, combos, QR, orders) |
| 16 Dec evening | **Decision point:** if login, combos and QR do not work in the app, fall back to the web Student page for the video and show the app as a bonus |
| 17-18 Dec | Phase E, Data Centre polish |
| 19 Dec | Phase F if credentials exist, otherwise polish |
| 20 Dec | Phase G, dry runs |
| 21 Dec | Record video (buffer day) |
| 22 Dec | Submit (aim to finish the evening before) |

## 4. Rules that do not change
- Same item, same price for every student. Diet is declared, never inferred. No device profiling.
- KOT: items only, masked ID. Bill is separate. No screen shows a student's food history to staff or college administrators.
- Honest labels: `Simulated` unless fetched through Swiggy MCP.
- Private/local only: no public repo, no Play Store, no screenshots posted, the APK is not shared outside the team.
- No secrets in code or logs. Every new dependency gets a line in `docs/decisions.md`.

## 5. Files to send me for the next step
Run from `D:\SwiggyCampusPlus`, then upload everything in `temp_share`:

```powershell
$t = New-Item -ItemType Directory -Force -Path .\temp_share
Copy-Item .\scripts\generateSeed.mjs, .\server\src\util.js, .\server\src\swiggyMcp.js, .\server\tests\combos.test.js, .\client\src\components\Slips.jsx, .\client\src\main.jsx, .\.gitignore, .\.env.example, .\docs\decisions.md, .\README.md -Destination $t
Get-ChildItem $t | Select-Object Name, Length
```

Also send the output of `flutter doctor` after accepting the licences, and your answers to section 0.
