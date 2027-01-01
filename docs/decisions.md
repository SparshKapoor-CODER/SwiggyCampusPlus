# Decisions

- Test runner: Node's built-in `node:test` (no extra dependency).
- Student favourites are stored as item **names** and matched by name across outlets (item ids are per outlet).
- Students without personalisation consent get no combos and no profile data (POS shows a plain menu); diet is profile data, so it is not used either.
- Combo prices come only from outlet menus and outlet-defined combo discounts. No per-student price path exists (tested).
- Ad hoc combos are 1-3 distinct items, qty 1. Outlet-defined combos get their discount only when all their items are available and pass the diet filter.
- Combo ids are rank-based per request, not stable across requests.
- LLM provider: Grok (xAI) via its OpenAI-compatible Chat Completions endpoint (`XAI_API_KEY`, `GROK_MODEL`, optional `XAI_BASE_URL`). xAI marks Chat Completions as legacy in favour of its Responses API; switch later if needed. Output is prompted as JSON-only, parsed defensively, then checked by `validateLlmPick()`. `anthropic`/`gemini` from CLAUDE.md are not wired. Uses built-in `fetch`, no new dependency.
- Swiggy MCP: not configured. `swiggyMcp.js` returns mock data with `source: "mock"`. No tool names invented; see docs/swiggy-mcp-tools.md once discovered.
- Dependencies: express, cors, dotenv (server); react, react-router-dom, recharts, vite, tailwind v3 (client); concurrently (root).
- `report/` is empty here: copy `Swiggy_Campus_Plus.pptx` into it locally.
- Security (added after review): single app with role-based login (student, cashier, merchant), server-signed HMAC tokens using Node crypto (no new dependency), role checks on every route, outlet taken from the cashier's token. Staff PINs are scrypt-hashed in `data/staff.json`; PINs and the student OTP are fictional demo values. Signing secret comes from `AUTH_SECRET` or is generated once into `data/runtime/secret.txt`.
- Deviation from CLAUDE.md 8.1: the cashier cannot look up a student by registration number alone. They need the student's one-time code (the simulated QR). Reason: registration numbers follow a guessable pattern. Demo mode adds a "Scan QR (simulated)" button that issues the demo student's code server-side.
- A successful lookup creates a 15-minute POS session bound to that cashier. Combos, quotes and orders use the session, so a cashier cannot request combos for arbitrary students.
- Cashier sees declared preferences only (diet, budget band, favourites, birthday if shared), never order history or the don't-show list.
- Students without history consent: orders are stored as guest orders (no registration number).
- Prices are never accepted from the client; the server prices carts from the menu and applies outlet-defined combo discounts greedily. Tax is an illustrative 5%, labelled as such.
- The old unauthenticated `/api/students/:regNo`, `/api/combos` and `/api/admin/reset` routes were removed. Reset is now `POST /api/merchant/reset` (merchant only).
- Combo variety: top picks are chosen greedily with an overlap penalty, and a discounted outlet combo is guaranteed in the first three when one exists.
- Rupee amounts in the UI use the rupee symbol with Intl en-IN formatting; server reason strings still say "Rs".
- pg: PostgreSQL client for the Neon database.
- nodemailer: sends student login codes over Gmail SMTP.
- Storage (Phase A, confirmed 10 Dec 2026): Neon PostgreSQL online is the live store. `DATABASE_URL` in the root `.env` switches it on; without it the server uses `data/runtime/state.json`. Tests set `CAMPUS_NO_PERSIST=1` and never touch Neon or the runtime file. The server logs `Storage: Neon database` or `Storage: local JSON file` at start.
- `.env` loading: `server/src/env.js` loads the project-root `.env` whatever folder the server starts from (`npm run dev -w server` runs inside `server/`, so the plain `dotenv/config` missed it). It must stay the first import in `index.js`.
- Neon seeds its tables only when the `students` table is empty. Changed seed data (new student fields, corrected order times) reaches Neon only after the merchant Reset button or a migration.
- `reset()` deletes the runtime JSON file only when `CAMPUS_NO_PERSIST` is not set, so a test can never wipe the demo state.
- POS demo date uses the IST date (`Asia/Kolkata`), not the UTC date.
- Order status changes persist because the status route calls `store.addAudit` after changing it. Add an explicit `store.save()` there if that audit call is ever removed.
- Student login: emailed 6-digit code (hashed, 10 min, single use, 5 attempts), 90-day device session stored in Neon table devices; logout deletes the session.
- Owner's email comes from OWNER_EMAIL, not from committed files.
- The email is sent in the background so timing does not reveal registered emails.
- Phase C counter code (11 Dec 2026): no separate ticket code. The existing 2-minute single-use share code does both jobs; `/api/pos/lookup` also loads the student's live ticket for that outlet (`open` -> `at_counter`) and stores its id in the POS session.
- A POS session that loaded a ticket cannot place a walk-in order (409 `session-has-ticket`), so one student cannot be charged twice. Walk-in orders without a ticket work as before.
- Tickets: 30 minutes from creation, then `expired` (checked lazily on every ticket route, no timers). One live ticket per student: an unused `open` one is replaced by a new one, one at the counter or awaiting payment blocks a new one (409).
- Order, KOT, bill and token are created only in `settle()` at payment time, after re-pricing. If stock or price changed since confirm, the ticket returns to `at_counter` (409 `ticket-changed`) and nothing is sold.
- Every change to a ticket bumps its `revision` and voids any UPI request. Confirm and payment must send the revision the cashier saw, so a stale screen cannot confirm or charge.
- Token number = per-outlet, per-IST-day KOT counter, stored on the order and the ticket. The KOT itself is unchanged (items only, masked ID).
- Out of stock = rows in the `overrides` collection (`outletId:itemId`). They only switch an item off; items the menu lists as unavailable stay unavailable. Applied to the public menu, POS menu, quote, orders, combos and tickets. Cashier or merchant can switch back on; outlet comes from the token.
- Without history consent, a ticket keeps the student link for the rest of the IST day, then `sweep()` sets `regNo` to null (only once the ticket is no longer live). The order itself was already a guest order.
- UPI is simulated: the student's Pay button (`/pay`) completes it. No real money moves. Labels stay `Simulated`.
- Ticket changes call `store.save()` explicitly (plus an audit entry) and do not rely on `addAudit` to persist.
- `reset()` also clears tickets and out-of-stock marks (seed data), and still keeps device sessions.
- `USE_LIMIT` env var raises the per-staff rate limit (default 60 per minute); only the ticket tests set it.
- No new dependency in Phase C.
- Phase D POS (11 Dec 2026): one screen, two modes. If the scan returns a live ticket the right panel is the ticket; otherwise it is the old walk-in cart. A session that loaded a ticket never uses the walk-in cart (matches the server 409 `session-has-ticket`).
- Ticket edits from the POS send the whole item list plus the revision the cashier saw; the server prices it. The client never computes totals for a ticket and reads them from `pricing`.
- The POS polls the ticket every 3 seconds only while it is `at_counter` or `awaiting_payment`; no sockets, no push.
- Cashier "Out of stock" and "Cancel ticket" ask for a browser confirmation first, because both affect the student's order or the whole outlet.
- The out-of-stock list on the POS is built from menu items with `available: false`. It cannot tell a cashier mark from a menu item that is unavailable in the seed, so "Switch back on" on a seed-unavailable item does nothing (the server only switches off overrides).
- The paid-ticket screen shows whatever the server returns (KOT, bill). A missing KOT is reported on screen rather than hidden.
- KOT and bill slips show the token number when the order has one.
- No new dependency in Phase D.
- Phase E (11 Dec 2026): student profile, consent, Not for me, history delete, Data Centre and combos live in `server/src/studentApi.js`. Every route reads the student from the token.
- Profile edits are validated as a whole (all or nothing). The profile route refuses regNo, name, consent, dontShow and any unknown field; consent changes only through the consent route (booleans only).
- Favourites (max 10) and Not for me (max 50) accept only real menu item names, stored with the menu's spelling, matched by name across outlets. Birthday must be a real past date from 1980.
- "Delete my history" detaches orders and closed tickets from the student (regNo set to null, the same shape as a guest order) instead of removing rows, so outlet sales stay correct. The merchant repeat-student count can drop. Live tickets are kept. It is a POST with `confirm: true`, not a DELETE, so every client can send the body.
- Changing `consent.history` also updates `historyConsent` on the student's live tickets, so the end-of-day unlink follows the current choice.
- "Show cheaper" is `cheaper: true` on the student combos route: 75% of the budget rounded down to Rs 5, minimum Rs 20. The budget is the student's own input; prices never depend on the student.
- Student combos use `menuFor`, so outlet out-of-stock marks apply. With no personalisation consent the route returns no combos and uses no profile data.
- Student write routes are limited to 30 per minute per student, combos to 30 per minute per student.
- No new dependency in Phase E.
- Phase F (11 Dec 2026): Flutter project in `mobile/`, Android only (`--org com.campusplus --project-name campus_plus`). Packages added: `http` 1.7.0 (API calls), `flutter_secure_storage` 11.2.0 (login token), `qr_flutter` 4.1.0 (counter QR), `provider` 6.1.6 (app state). Do not run `flutter upgrade` mid-project (Flutter 3.44.4, Dart 3.12.2).
- Debug builds allow cleartext HTTP (`android:usesCleartextTraffic="true"`) so the phone reaches the server through `adb reverse tcp:4000 tcp:4000`; the `INTERNET` permission is also declared. Remove cleartext before any build shared outside the team. The server address `localhost:4000` is set in `api.dart`.
- App login: college email plus emailed 6-digit code; the code field accepts exactly 6 digits. The token is kept in secure storage, so the app stays signed in. Sign-out calls the logout route (the server revokes the device session). A 401 on any signed-in request clears the token and returns to login. An unreachable server shows "Cannot reach the server", never a crash.
- App structure: three bottom tabs, Order, My orders and My data (two tabs until slice 3, 11 Dec). My data is editable since slice 3. An unfinished order shows an "order waiting" card on the Order tab.
- The app updates by polling the ticket every 3 seconds (no push), the same rule as the POS. The counter code button shows the registration number, a 6-digit code and a QR, valid 2 minutes (the existing share code). UPI stays simulated: Pay and Decline in the app, labels stay `Simulated`. Cancel order is available until payment.
- "Show cheaper" in the app calls the server with `cheaper: true` and moves the budget slider to the new value. "Not for me" asks which item of the combo to hide, then re-runs the suggestions.
- The starter `test/widget_test.dart` was deleted because it refers to the counter app.
- 15 Dec decision point (login, order and counter QR work on the phone) was met on 11 Dec, so the web Student page is no longer needed as a fallback. The old demo login (`123456`) can be removed when the owner decides.
- Phase F2 (built and confirmed on the phone, 11 Dec 2026, owner request): the student sees the current order status in the app until the order is delivered. Words shown: Pending (server `new`), Preparing (`preparing`), Done, it's hot (`ready`). The status comes from the server (the merchant dashboard sets it); the app never invents or advances it. It is read from the student's ticket by the existing 3-second polling, not from the orders list, so it also works for a student without history consent (the ticket stays linked until the end of the IST day). A status card on the Order tab stays visible while the order is open. No new dependency. No server change was needed (checked: `orderStatus` is read live from the KOT, and the merchant status route changes that same KOT). The status card (`OrderStatusCard` in `common.dart`) shows only paid orders created today that are new, preparing or ready. Polling ran every 3 seconds only while an order was live or not yet ready; since 12 Dec it also continues while the order is `ready` (see the collected step below). The first version had no state after `ready`; the collected step below fixes that.
- Phase F slice 3 (11 Dec 2026): My data is now editable. Consent switches (personalisation, birthday sharing, order history; history off = paused), edit diet, budget band and birthday (birthday can be removed), "Not for me" items can be shown again, and "Delete my order history" asks for confirmation first. Every change calls the existing server route and then reloads from the server; the app does not trust its own copy, and the server validates. A third tab, My orders, lists the student's tickets newest first (outlet, date, items, total, and token plus kitchen status for paid orders); tapping one opens the bill. It uses the existing tickets list, so the server cap of 20 applies. The Order tab stays alive so its status polling keeps running; My orders and My data reload each time they are opened. No server change, no new dependency.
- Favourites picker: not built yet. The profile route accepts favourites, but the picker needs real menu item names. The public menu route is `GET /api/menu/:outletId`, so this can now be built.
- Menu and cart (11 Dec 2026, confirmed on the phone): "Browse full menu" on the Order tab (`menu_screen.dart`) lets a student pick single items, for example to try something new. Items are grouped by category with a green, yellow or red dot for veg, eggetarian or non-veg; out-of-stock items are greyed and cannot be added. A diet filter switch is on by default and hides items that do not fit the declared diet; the student can switch it off to see everything. Cart: up to 10 of each item. The total in the app is a rough figure before tax and the screen says the final total is set at the counter. "Order at counter" creates the same kind of ticket as a combo through the existing ticket route, so counter code, UPI, token and status card work unchanged. The server re-prices and re-checks diet and stock, and refuses if the student already has an open order. The app reads the menu from `GET /api/menu/:outletId` (public, includes out-of-stock marks through `menuResponse`; response `{ data: { items } }`). The first guess `/api/outlets/<id>/menu` was wrong and showed an error on the Menu screen; the real route was found in `index.js` with `Select-String` and fixed in `api.dart`. No new dependency.
- Collected step (11 Dec 2026, owner request; server and merchant page written 11 Dec, app side applied and confirmed on the phone 12 Dec): after `ready` there is now a last status, `collected`. Reason: "Got it" was first remembered only on the phone (memory, then secure storage), and the card still came back after every restart. The phone-only storage was removed from the app on 12 Dec (`order_screen.dart` no longer imports `flutter_secure_storage`; the package stays because `session.dart` keeps the login token in it). The owner chose to record it on the server, set either by the student pressing "Got it" or by the merchant.
  - Student route: `POST /api/student/tickets/:id/collected`. It works only for a paid ticket whose kitchen status is `ready`; otherwise 409 `not-ready`. Pressing it twice is harmless. Another student's ticket returns 404 `ticket-not-found`, like every other ticket route. Preparing does not count as ready.
  - Merchant: statuses are now `new`, `preparing`, `ready`, `collected`, moving one step at a time (no skipping, no going back). The merchant dashboard has a "Mark collected" button on a ready order, for when a student forgets.
  - Collected orders stay in today's list with a grey "collected" pill (they do not disappear), so the merchant can still see them. The "open" count is only new and preparing. `today.collected` is a separate count. An order collected yesterday is not counted today. A kitchen ticket with no status counts as `new`.
  - App (applied 12 Dec, confirmed on the phone): "Got it" on the green Done card calls the collected route, so the card is gone for good, even after a restart or on another phone. The ticket screen has an "I have collected it" button on a ready order. The status card shows a grey "Collected" with a full bar. The ticket screen's top text for a collected order was left as it was ("Paid. Your order is with the kitchen."); a separate "Collected. Enjoy your meal!" text was planned but not built. My orders uses the same status words (`kStatusWords`), so it should show "Collected"; not checked on the phone.
  - Polling rule (12 Dec): the Order tab polls every 3 seconds while a paid order is on the card (new, preparing or ready), and the ticket screen polls while the order is new, preparing or ready. Polling stops on the ticket screen once the order is collected, cancelled or expired. Reason: a merchant pressing "Mark collected" on a ready order must remove the card within about 3 seconds, so polling cannot stop at `ready`. A collected order no longer matches the card's filter (new, preparing, ready), so it drops out by itself.
  - No new dependency. Needs a server restart (server files changed: `tickets.js`, `merchant.js`).
- Tests for the collected step are in their own files: `server/tests/merchant.test.js` (7 tests of the dashboard summary) and `server/tests/collected.test.js` (4 tests of the student route and the merchant step rules). They are separate from `auth.test.js` because its login rate-limit test locks `merchant-bistro` for 60 seconds inside that process.
- Phase G (12 Dec 2026): celebrations and the Party Planner. Files: `planner.js` (parse and package, pure), `bookings.js` (booking rules, pure, testable without a server), `celebrations.js` (routes), `config/celebrations.js` (all numbers). No new dependency.
- Planner: a rule-based parser always works (guests, budget, diet, occasion, decoration, cake, outlet name, a date and time in IST). An optional Grok parse (same env vars as combos) only fills fields the rules missed; its output is cleaned by `sanitiseParsed()` and it sends only the student's typed request, never the profile or the registration number. The LLM never sees or sets a price.
- A package is built from the outlet's real menu file (`store.menus`), not from today's out-of-stock marks, because a booking is for later and the cafe confirms. The course of an item (starter, main, drink, dessert) is guessed from its tags, category and name. Prices come only from the menu and `config/celebrations.js`; `buildPackage` takes no student, so a per-student price is impossible by construction (tested: same input, same output).
- Fitting the budget: the planner tries four courses, then fewer, from richest to cheapest items, and keeps the first option that fits; if none fits it shows the closest option and says by how much it is over. Booking an over-budget package is refused (409 `over-budget`).
- Offers are proposals to the cafe and are labelled so: 5% for booking 48 or more hours ahead, 3% for 8 or more guests, 2% for Monday to Thursday (together capped at 10%), a free dessert for a birthday booking, free basic decoration when food is Rs 3000 or more. They depend on the booking, never on who the student is. Add-ons (decoration Rs 500, cake Rs 600) and all offers are illustrative.
- Booking rules: 4 to 15 guests; start between 6 hours and 30 days ahead; at most 3 open requests per student; a deposit of 20% rounded up to Rs 10, paid in the app and simulated; no duplicate request for the same outlet and time. The booking route ignores free text and rebuilds the package from the structured fields, needs `confirm: true` and the total the student saw (409 `package-changed` otherwise).
- Merchant: `POST /api/merchant/bookings/:id/decision` with accept or decline, for the merchant's own outlet only, pending requests only; accepting a request whose start time has passed is refused (409 `booking-expired`). A decline, or a student cancelling a pending request, refunds the deposit (simulated). An accepted request is changed with the cafe, not cancelled in the app.
- The merchant sees the masked student ID only (no name, no food history). The summary gains `celebrations`: pending count, celebrations per week by event date (pending and accepted), the request list, and accepted value with commission at the existing illustrative rate.
- Open: "Delete my history" does not detach bookings yet. The outlet flag is read from `acceptsCelebrations` or `celebrations` in `outlets.json` and defaults to yes. Tests: `server/tests/celebrations.test.js` (15).
- Cashier adjustments (12 Dec 2026, owner request). A complimentary item and a percentage discount are decisions by cafe staff, so they are an exception to "same price for every student", not a change to how prices are computed. Controls: the free item needs personalisation on, birthday sharing on, today within 3 days of the birthday (IST) and an item of at most Rs 200 (one unit); the discount is a whole number from 1 to 20 with a reason from a fixed list. Limits and reasons live in `config/adjustments.js`.
- Order of the maths in `priceCart`: subtotal, combo discount, free item, then the cashier percent on what is left, then illustrative tax on the reduced amount; the total never goes below zero. Adjustments are stored on the ticket (`t.adjust`) and applied again on every re-price. A free item that stops applying (item removed, consent turned off) is dropped with a note on a stored ticket, and refused with an error when the cashier asks for it. A bad percent is always an error. With no adjustment the result has no extra fields.
- Any adjustment is an edit: it voids a UPI request and needs a new confirm. It is shown on the cashier screen, the student's ticket screen and the printed bill, written to the audit log with the staff ID and the adjustment (no food history), and counted on the merchant page (orders and rupees given). The student app wording is now "Menu prices are the same for every student. Cafe staff may add a discount or a free birthday item."
- Eligibility for the free item is decided by the server (`birthdayEligible` in the POS lookup). The old browser-side "Demo date" on the POS was removed because it could disagree with the server. To demo the free item, set the birthday to today in My data and turn on birthday sharing and personalisation. Tests: `server/tests/adjustments.test.js` (8). `npm test` is 97 of 97.
- Tests folder is `server/tests/`, run with `node --test --import ./tests/setup.js`.
- Swiggy MCP (12 Dec 2026): the owner has no access, so Phase H is dropped and `swiggyMcp.js` stays a mock. Everything remains labelled `Simulated`.
- UI polish (12 Dec 2026, planned): the interface will be reworked with the unslop method by Damir Sokolovsky (https://github.com/heydamir/unslop, CC BY 4.0; credit it in `README.md`). It audits, sets a direction, waits for the owner's approval, then changes spacing, colour, icons, copy, type, layout, details, visuals and motion in that order. Behaviour does not change. The real Swiggy logo `public/assets/swiggy-1.svg` is kept as it is. Swiggy orange stays the accent but leaves the surfaces. The `Simulated` labels and the fairness wording stay (they are rules). A new font or `flutter_svg` would be a new dependency and needs a line here before it is added; bundling font files or a PNG logo needs none.

## NLP course project (29 Dec 2026)
Entries above are the hackathon history. From here the project is Campus+ NL Search (see CLAUDE.md).
- Owner decision: keep the existing Swiggy branding and files.
- The student app search box is built first, to collect real queries anonymously.
- Method follows the Zomato NLS approach (BIO tagging, BiLSTM-CRF, word2vec + BPE). Added tags QTY, PRICE, DIET to Zomato's dish and restaurant.
- Training data is synthetic; the test set is real, hand-labelled student queries.
- Baselines (rules, HMM, CRF) are required so the neural model has something to beat.
- Tagger runs as a separate Python service; Node keeps menus, pricing and consent.
- Planned Python dependencies: numpy, sklearn-crfsuite, seqeval, torch, pytorch-crf, gensim, sentencepiece, fastapi, uvicorn (transformers only if model 4 is built).
- Student app redesign comes before the NLP work: Swiggy-style cafe cards on home, each opening its menu, with ordering through the existing ticket flow.
- Search bars on both home and menu. They use plain word matching until the NL tagger is ready.

## Phase 0 (30 Dec 2026)
- Combo budgets are checked against the after-tax amount (`payable`), using the same rounding as `priceCart`. Search price limits will use `withTax()` too.
- Search log: `POST /api/student/search-log` stores `{id, text, ts}` in the new `searches` collection, max 200 characters, 20 per minute per student, no audit entry. Text that looks like a registration number, email or phone number is not stored. Merchant Reset keeps it.
- Cafe cards use the new `GET /api/student/outlets` (type, hours, open now in IST) from `data/outlets.json`.
- Search bars use plain word matching in `mobile/lib/search.dart` until `/api/search` exists. Text is logged on keyboard search, or when a result is opened or an item added.
- No new dependency.
- Combo variety: the next suggestion is the best one sharing no item with those already picked (pairings before single items); a discounted outlet combo is still included when one is affordable.

## POS item availability (30 Dec 2026)
- Replaces the Phase C rule that menu-unavailable items stay off. Staff marks in `overrides` switch an item off, or (with `on: true`) switch on an item the menu file lists as unavailable. Per outlet, seen by the student app, cleared by merchant Reset.
- `POST /api/availability` takes `{ itemId, available }`.
- Any item can be marked from the POS panel. To remove an item already on a ticket, use "Out of stock" on the ticket line.

## NLP Phase 1: data (30 Dec 2026)
- Tagging: "ab1" is always REST; category words ("drinks", "meetha") are O; "chicken" or "egg" alone is DISH, "veg" alone is DIET.
- Data: seed 42; 15% of dish names (with their aliases) and a separate set of templates are used only in dev.
- One tokeniser (`nlp/text.py`) for generation, labelling and serving.
- Aliases and short forms in `aliases.json` were written by the assistant; the owner should check them.

## NLP Phase 2: models 0 and 1 (30 Dec 2026)
- Model 0: longest match over menu names, aliases, outlets and diet words; regex for QTY and PRICE.
- Model 1: bigram HMM, add-k smoothing (k = 0.01), words seen once treated as unknown, I- tags only after the same type.
- Scores are entity level with seqeval; `evaluate.py` writes `docs/results.md` and reads `nlp/data/gold.jsonl` when it exists.
- Phase 2 Python dependencies: numpy, seqeval.

## NLP Phase 4 and serving (30 Dec 2026)
- BiLSTM-CRF: 64-d word2vec plus mean of 64-d BPE piece vectors (vocab 300), hidden 128, 8 epochs, seed 42, 5% word dropout.
- `evaluate.py` trains all models and saves the full BiLSTM-CRF to `nlp/models/saved/` (git-ignored). No separate `train.py`.
- `serve.py` uses the BiLSTM-CRF; `TAGGER=gazetteer` or a missing model file switches to model 0. Listens on 127.0.0.1 only; query text is not logged.
- Normaliser: edit distance limit 0, 1 or 2 by length; unsure or tied names go to `unmatched`. "mayuri" returns `outletChoices`. "bina ande" is treated as veg.
- New dependencies: torch, gensim, sentencepiece, pytorch-crf, fastapi, uvicorn, httpx (tests), openpyxl, matplotlib, sklearn-crfsuite.

## Connector fix and evaluation notes (30 Dec 2026)
- The normaliser drops leading and trailing connector words (ka, ki, ke, wala, wali, se, me, aur, and, de, kuch) from a dish span before matching.
- Queries used to debug the model (such as "bistro ki coffee") are kept out of the gold set.
- Ablation results are single-seed and change between runs; do not claim a component helps without averaging several seeds.
- Gold queries will arrive as xlsx or csv from students; they need hand labelling into `nlp/data/gold.jsonl` before scoring.

## Coverage set and phrase templates (1 Jan 2027)
- The patterned query sheet is reported as `coverage`, never as gold.
- Gold queries come from students who have not seen that sheet, through an anonymous form (no email collection) and the app search log.
- The labelling sheet starts with blank tags, so model suggestions cannot bias the labels. Only queries marked `y` are exported.
- Extra phrase rows are appended to train only, after dev is drawn; templates must not copy dev templates.
- No further template changes based on dev or coverage results.
- Ablations remain single-seed; do not rank components from them.
- The service keeps loading the BiLSTM-CRF until gold scores exist; then serve the best model, even if it is a simpler one.
