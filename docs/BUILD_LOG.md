# Build log: Swiggy Campus+ prototype (updated 10 Dec 2026, Phase A confirmed)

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

### Phase B: email OTP login, written 10 Dec


## New ordering flow decided 10 Dec 2026
Student orders in the app, shows a QR (or registration number plus counter code) at the counter, the cashier can change the order, confirms it, takes cash or sends a UPI request to the app, and the student receives a token and bill. Details in `Next.md`. Not built yet.

## Direction change decided 10 Dec 2026
- Students leave the website. The web app keeps only `/pos` (cashier) and `/merchant`.
- Students use an Android app built with Flutter (Dart 3.12.2, Flutter 3.44.4 installed).
- Student login: college email plus a one-time code (OTP) sent by the server. No Google sign-in, no password, no EmailJS (its key would sit inside the APK). After the first login the device stays signed in for about 90 days.
- Data moves from the JSON/in-memory store to PostgreSQL (Neon online to start; the same code works on local Postgres, switched by `DATABASE_URL`). Outlets, menus and staff stay as read-only JSON seed files.
- The web Student page stays as a fallback until the Flutter app works, and is removed afterwards.
- Full plan: see `Next.md`.

## Environment check (owner's machine, 10 Dec)
- Node v24, Java 17 (Temurin) on PATH, adb 1.0.41, Dart 3.12.2, Flutter 3.44.4 (do not run `flutter upgrade` mid-project).
- Android SDK at E:\Android\Sdk (platform 36.1). Android licences NOT accepted yet: run `flutter doctor --android-licenses`.
- Visual Studio warning is only for Windows desktop apps; ignore it.
- No local Postgres or Docker needed: the database is Neon online. No Android device connected yet.

## Review findings (full file review, 10 Dec)
Real issues found, in order of importance:
1. **Seed order times are shifted.** FIXED and confirmed (Phase A).
2. Two unmerged stub files are still in the repo: `client/src/merchant.routes.js` and `client/src/lib/api.merchant.additions.js`. They are not imported anywhere, but use different endpoint names and no outlet scoping. Delete them.
3. No automated tests cover the merchant routes. Add `server/tests/merchant.test.js` as a separate file (the login rate-limit test in `auth.test.js` locks `merchant-bistro` for 60 seconds inside that process).
4. `Pos.jsx` demo date used the UTC date. FIXED (IST). KOT numbering also fixed.
5. The POS birthday banner contains placeholder text ("Celebrations booking comes next") and lacks the "Plan a celebration" shortcut from the spec. Fix during polish.
6. Students currently have no way to change consent, pause or delete history, or mark "Not interested" / "Show cheaper" (CLAUDE.md sections 7.1 and 8.2). These are server and Flutter work in the next phase.
7. Student login is a static simulated OTP (`123456`). To be replaced by the email OTP.
8. `combos.js`: combo ids are rank-based per request; favourites match by item name; combo hour uses server local time; `reasonsFor` has an unused parameter and combo objects carry an internal `now` field. Harmless, but note for cleanup.
9. Only 3 staff accounts exist (2 cashiers, 1 merchant). Underbelly has a cashier but no merchant login.
10. `.gitignore` and `.env`: confirm with `git check-ignore .env data/runtime` that both are ignored before committing.
11. `merchant.js` status change persists only because `addAudit` is called afterwards. Add an explicit `store.save()` if that ever changes.

## Not done yet
- Phase B email OTP login (next), student API, app ordering and counter flow, Flutter app.
- Housekeeping still open: delete the two stub files (finding 2), `*.bak`, `temp_share/`; commit; add `server/tests/merchant.test.js`.
- Milestone 7: celebrations and AI Party Planner (`planner.js` not started), merchant booking Accept/Decline.
- Milestone 8: real Swiggy MCP wiring (needs the competition docs or credentials).
- Milestone 9: demo mode and polish, update README and CLAUDE.md.
- P2 Food Rescue: not started (optional).
- Update the deck in `report/` only if the owner wants it to mention the app (deck is the source of truth; do not modify without asking).