# Next steps: Campus+ NL Search (updated 30 Dec 2026: model and tagging service done; next is real queries, then /api/search)

| Phase | Work | Done when |
|---|---|---|
| 0 | Student app redesign with search (below), after-tax budget fix | `npm test` green, queries being saved |
| 1 | Annotation guide, aliases, `generate.py`; start collecting real queries | tags and tokens align on every line |
| 2 | Models 0 and 1, `evaluate.py` | first results table |
| 3 | Model 2 (CRF) | per-type F1 |
| 4 | Model 3 (BiLSTM-CRF) and ablations | table with dev and gold F1 |
| 5 | Normaliser, `serve.py`, `/api/search` | three query shapes return menu items |
| 6 | `/search` page | demo runs offline |
| 7 | Report, error analysis, slides | examples of real failures included |
| Optional | MuRIL | only after phase 7 |

Short on time: drop the optional row, then ablations. Keep phases 1, 2, 4, 5 and the real test set.

## Phase 0: done (30 Dec)
Swiggy-style home with cafe cards, search on home and menu, anonymous query saving, after-tax budget fix, POS item availability. Tested on the phone and pushed to git.

## Phase 1: done (30 Dec)
Annotation guide, aliases, tokeniser and generator: 8,000 train and 1,000 dev queries, 3 tests passed on the owner's machine.

## Phases 2 and 3: done (30 Dec)
Rule matcher, HMM, CRF, xlsx and chart export. Dev F1: 0.948, 0.721, 0.895.

## Phase 4 and service: done (30 Dec)
BiLSTM-CRF, normaliser, `/tag`, progress bars and the connector fix. Commit if not already done.

## Next: real queries (gold set)
1. Collect at least 300 in an xlsx or csv with one column, `query`. No names, email or registration numbers.
2. Build the converter (not written yet): file to a labelling sheet, then to `nlp/data/gold.jsonl`.
3. Label by `docs/annotation-guide.md`, check the labels, then run `python nlp/evaluate.py`.
4. Never train on these or write templates or aliases from them.

## Then: connect to the app
1. Node `POST /api/search`: call `/tag`, match menus, apply `maxPrice` after tax, keep the diet rule, fall back if the service is down. A short form like "burger" lists choices; nothing is added to the cart automatically.
2. App search box shows results; then the web `/search` page.

Needed for this: `server/src/index.js`, `studentApi.js`, `tickets.js`, `combos.js`; `mobile/lib/api.dart`, `search.dart`, `order_screen.dart`, `menu_screen.dart`.

Open: course deadline, required deliverables, team members, whether pretrained models are allowed.

---
# Earlier hackathon plan (history, not current work)

# Next steps and plan (updated 12 Dec 2026: Phase G and the cashier adjustments are done and confirmed on web and phone, `npm test` 97 of 97; Swiggy MCP is not available, so everything stays Simulated; next is the UI polish, Phase U; deadline 22 Dec 2026)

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
- Done 12 Dec: Phase G (celebrations and Party Planner). Server: `planner.js`, `bookings.js`, `celebrations.js`, `config/celebrations.js`; app: new Celebrate tab (`celebrations_screen.dart`); merchant page: celebration requests with Accept and Decline, a celebrations-per-week chart and accepted-booking commission. 15 tests in `celebrations.test.js`. Owner confirmed on web and phone: "works completely fine". The Accept and Decline buttons first did nothing because `api.js` lacked `merchantDecideBooking`; added.
- Done 12 Dec: cashier adjustments (owner request): a complimentary item for a birthday and a capped percentage discount with a reason. `pos.js`, `tickets.js`, `index.js`, `merchant.js`, `Pos.jsx`, `Slips.jsx`, `ticket_screen.dart`, new `config/adjustments.js`, 8 tests in `adjustments.test.js`. `npm test` is **97 of 97 passing** (74 + 15 + 8). Owner confirmed it works on web and phone.
- Decided 12 Dec: no Swiggy MCP access, so Phase H is dropped. All data stays labelled `Simulated`; `swiggyMcp.js` keeps returning mock data.
- Decided 12 Dec: the interface looks AI-generated. Phase U (below) fixes it with the unslop method (https://github.com/heydamir/unslop, by Damir Sokolovsky, CC BY 4.0) and the Swiggy logo `public/assets/swiggy-1.svg`.
- To do now: Phase U (UI polish, section 2). Also open: collect the owner's other requested changes (list not yet received); build the favourites picker (the server route exists, the picker goes in `data_screen.dart`); phone-test slice 3 (My data controls, My orders) one by one. Still to check: open `http://localhost:4000/api/health` in Chrome on the phone.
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
- **G. Celebrations and Party Planner: done and confirmed 12 Dec (web and phone).** Student types a request (or fills fields) in the Celebrate tab; the rule parser always works and an optional Grok parse only fills gaps (typed text only is sent). The package comes from the outlet's real menu file (starters, mains, drinks, dessert, quantities per guest, cheapest-to-richest ladder to fit the budget, closest option shown when nothing fits) with the maths shown. Proposed offers (labelled as proposals): 5% for 48+ hours ahead, 3% for 8+ guests, 2% Monday to Thursday, capped at 10%; free birthday dessert; free decoration at Rs 3000 of food. Add-ons: decoration Rs 500, cake Rs 600. Booking: 4 to 15 guests, 6 hours to 30 days ahead, 20% deposit (simulated), max 3 open requests; the server re-prices and checks the total the student saw. Merchant Accept or Decline (pending only); a decline or a student cancel refunds the deposit (simulated). Tests: `server/tests/celebrations.test.js` (15).
- **H. Swiggy MCP: dropped (12 Dec, owner has no access).** Everything stays `Simulated`. Do not wire it, do not invent tool names.
- **I. Polish:** README, CLAUDE.md (sections 3, 6, 8.2, 13; AI provider list; add Phase G, the cashier adjustment exceptions and the UI rules), demo video. The POS birthday banner is done (it now follows the server's `birthdayEligible`).
- **Cashier adjustments (added and built 12 Dec, owner request; confirmed on web and phone).** The cashier can make one item complimentary for a birthday, and can give a whole-number discount up to 20% with a reason (Small order, Regular customer, Long wait, Other). Free item only when the student has personalisation and birthday sharing on and today is within 3 days of the birthday (IST); the item costs at most Rs 200. The discount applies to the cart after combo offers and the free item; tax is on the reduced amount. Stored on the ticket, re-applied on every re-price, shown on the cashier screen, the student's ticket screen and the printed bill, written to the audit log with the staff ID, and counted on the merchant page. Any change voids a UPI request and needs a new confirm. Route: `POST /api/pos/ticket/adjust`; walk-in orders send `adjust` on quote and order. This is a deliberate exception to "same price for every student", see section 4.
- **U. UI polish with unslop (planned, not started).** Goal: the web screens and the phone app stop looking AI-generated and look like one product. See the full plan right below.

## 2b. Phase U: UI polish (unslop) plan
Method: unslop by Damir Sokolovsky (https://github.com/heydamir/unslop, CC BY 4.0, keep the credit). It audits first, writes a direction, waits for the owner's approval, then fixes the screen in nine ordered passes: spacing, color, icons, copy, type, layout, details, visuals, motion. It keeps the features, content and order of sections; it changes only the craft. Its references (`signs.md`, `tokens.md`, `visuals.md`) hold the exact values.

**How to run it**
- Option 1 (recommended): install the skill in Claude Code on the owner's machine, from the project root: `claude plugin marketplace add heydamir/unslop`, then `claude plugin install unslop@heydamir --scope local`, then a new Claude Code session, then `/unslop the cashier POS and the merchant page` (and again for the app screens). It stops after the audit and direction for approval.
- Option 2: in this chat, send screenshots and the files for one screen at a time; the same rules are applied by hand and the full replacement files come back. Slower, same result.
- Optional story video (screen unslopping itself): needs `npm install -D playwright`, `npx playwright install chromium` and ffmpeg; carries the credit "unslop by @heydamir". Cut first if time is short.

**Logo.** `public/assets/swiggy-1.svg` is the real brand mark, so unslop keeps it as it is (no recolour, no glow, no tile). Vite serves files from `client/public`, not the repo root `public`, so copy it to `client/public/assets/swiggy-1.svg` and use `/assets/swiggy-1.svg` in the top bar, login and slips. For Flutter, copy it to `mobile/assets/` and add it under `flutter: assets:` in `pubspec.yaml`. Drawing an SVG in Flutter needs the `flutter_svg` package (a new dependency: add a line to `docs/decisions.md`) or a PNG export of the logo (no dependency). Decide once the file has been seen: it was not uploaded to this chat yet.

**Direction (draft for the owner to approve before any edit; derived from the product)**
- Product: students order food at campus outlets in an app and finish at the counter; cashiers run the counter and merchants watch the day.
- Character: warm, quick, plain-spoken, like a busy counter at lunch hour. Not clean, modern, sleek or premium.
- World: campus canteens, steel counters, printed tokens and kitchen slips, steam off a chai.
- Moments (the only places that get rich colour and detail): the token card in the app (the big token number, like a printed slip, with the live status bar); the ticket panel at the POS (reads like a receipt); the one main chart on the merchant page.
- Signature: the token slip. A mono token number and a dashed edge, used on the token card, the bill and the KOT, and nowhere else.
- Brand: Swiggy orange (#FC8019 in the Tailwind config and `common.dart`) is the real accent and Swiggy charcoal (#282C3F) is real, so they stay. The orange moves out of the surfaces and stays on the primary action, the selection and one key figure.

**First audit guess from the source files (to be confirmed on screenshots)**
- Peach tint (`bg-tint`, `kTint`, `#FFF3E8`) fills most cards, panels, chips and the status boxes, so the surfaces read as orange. Surfaces go to a neutral ramp (light: page #fafafa, card #fff, raised #f4f4f5, text #171717, #525252, #737373).
- Pills everywhere (`rounded-full` buttons and chips, `rounded-2xl` on every card). Radius by size instead: controls 8 to 10, cards 12 to 16.
- Filled orange on many buttons and chips at once, so nothing leads. One primary action per screen.
- Heavy weights (`w700`, `w800`, `font-semibold` everywhere, 800 on the token and the status word). Weights 400 and 500, hierarchy from size and colour.
- Five equal stat cards in a row and two equal charts on the merchant page. Compact stats above one wide main chart, a ranked list beside it.
- A greeting as the app bar title ("Hi <name>"). The title names the screen.
- The orange `Simulated` pill on every screen. It must stay (CLAUDE.md section 4, honest labels) but becomes a quiet mono label.
- No emoji were seen. Icons are the default Material set; keep one set, one size.

**Passes for this project**
1. Tokens first, one place each. Web: `client/tailwind.config.js` and `client/src/index.css`. App: a new `mobile/lib/theme.dart` (colours, radius scale, text styles) used by `main.dart` and `common.dart`, so no screen carries its own colour or `fontWeight`.
2. Type: one interface family plus one mono for the token, money and meta (a warm family such as Figtree or Instrument Sans with JetBrains Mono, or Geist and Geist Mono; pick on the approved direction). Phone: bundle the font files in `mobile/assets/fonts` (no new dependency) or add `google_fonts` (new dependency, needs a decisions line).
3. Web order: `Login.jsx`, `TopBar.jsx`, `Pos.jsx`, `Slips.jsx`, `Merchant.jsx`. The web Student page is being removed, so skip it.
4. Phone order: `login_screen.dart`, Order tab and combo cards (`order_screen.dart`), `ticket_screen.dart` with the token card (the signature moment), `common.dart` (`OrderStatusCard`), `celebrations_screen.dart`, `menu_screen.dart`, `orders_screen.dart`, `data_screen.dart`.
5. Copy: remove the greeting headline, keep every label short, no trailing periods on labels, keep the fairness wording and the `Simulated` labels exactly as required.
6. Check: the unslop checklist, before and after screenshots of each screen (kept private: CLAUDE.md says no screenshots are posted), `npm test` still 97, a full phone run-through (order, pay, status, collected, celebrate, My data).

**Rules for this phase**
- Behaviour does not change. No route, test or field changes; the server tests must stay 97 of 97.
- Do not replace decoration with new decoration (no glass, grain, neon, bento tiles).
- Keep `Simulated` labels and the fairness text; both are rules, not decoration.
- Each new dependency or font gets a line in `docs/decisions.md`; credit unslop in `README.md`.
- Send the owner's other requested app changes before the phone passes start, so each screen is only redone once.

**What to send to start Phase U**
- `public/assets/swiggy-1.svg` (upload it to the chat; it has not been seen yet).
- Screenshots: phone (login, Order tab with combos, ticket and token, Celebrate, My orders, My data) and web (`/login`, `/pos` with a ticket loaded, `/merchant`).
- Files: `client/tailwind.config.js`, `client/src/index.css`, `client/index.html`, `client/src/components/TopBar.jsx`, `client/src/pages/Login.jsx`, `mobile/lib/main.dart`, `mobile/lib/login_screen.dart`, `mobile/lib/data_screen.dart`, `mobile/lib/session.dart`, `mobile/pubspec.yaml`.

## 3. Schedule (tight; revised 12 Dec)
| Date | Work |
|---|---|
| 11 Dec | A, B, C, D and E confirmed; F slices 1 and 2 confirmed on the phone; F2 status card and "Browse full menu" confirmed; slice 3 and the server side of the collected step written |
| 12 Dec | Collected step in the app confirmed; G (celebrations and Party Planner) and the cashier adjustments done and confirmed on web and phone, `npm test` 97 of 97; UI plan and docs written |
| 13 Dec | Owner's other app changes and the favourites picker; Phase U start: upload the SVG and screenshots, install unslop, audit and direction approved |
| 14 Dec | U: web tokens, `Login.jsx`, `TopBar.jsx`, `Pos.jsx`, `Slips.jsx`, `Merchant.jsx` |
| 15 Dec | U: phone `theme.dart`, type, `main.dart`, `common.dart`, Order tab, ticket and token card |
| 16 Dec | U: Celebrate, menu, My orders, My data, login; full phone run-through |
| 17 Dec | Remove the old demo login and the web Student page; fixes from the run-through |
| 18 Dec | U checks: checklist, before and after screenshots, tests still 97 |
| 19 Dec | README (credit unslop), CLAUDE.md updates (sections 3, 6, 8.2, 13, Phase G, adjustments, UI), housekeeping and commit |
| 20 Dec | Dry runs of the demo |
| 21 Dec | Record and submit if ready |
| 22 Dec | Buffer, final submit |

If time runs short, cut in this order: story video, Food Rescue, celebration extras (decoration, cake), the motion and visuals passes of Phase U. Keep the counter flow and the honest `Simulated` labels. Phase H is already dropped.

## 4. Rules that do not change
- Menu prices are the same for every student. Diet is declared, never inferred. No device profiling. Two staff-controlled exceptions, both capped, with a reason, shown on the ticket, the app and the bill, and logged: a complimentary birthday item and a cashier discount of up to 20% (Phase G adjustments). Nothing computes a price from a student's profile.
- KOT: items only, masked ID. Bill is separate. No screen shows a student's food history to staff or college administrators.
- Honest labels: everything is `Simulated`. The Swiggy MCP is not available, so nothing is labelled live.
- Private/local only: no public repo, no Play Store, no screenshots posted, the APK is not shared outside the team.
- No secrets in code or logs. Every new dependency gets a line in `docs/decisions.md`.
- UI work follows the unslop method (credit Damir Sokolovsky, CC BY 4.0). It changes how things look, never what they do; tests stay 97 of 97.

# Importent note
Before you collect responses: evaluate.py can't score an xlsx or csv directly. It reads nlp/data/gold.jsonl, where every word has a tag. So the steps are:

Collect the queries in one column named query, with no names or registration numbers. Aim for at least 300.
Convert them into a labelling sheet.
Check and correct the tags by hand, following annotation-guide.md.
Convert that sheet to gold.jsonl and run python nlp/evaluate.py. The gold results and charts then appear automatically.

The converter for steps 2 and 4 isn't written yet. I can write it so the sheet starts with suggested tags that you only need to correct. Suggestions from a model can bias your labels towards that model, so blank tags are the safer choice if you have the time.

## 5. Files to send next
Decided 11 Dec, applied and confirmed 12 Dec: F2 ends with a "collected" step. Phase G and the cashier adjustments are done and confirmed (12 Dec).
Send next: (1) the owner's list of other changes to the app (not received yet), with the screen file for each (`data_screen.dart` or `orders_screen.dart` if the change is there); (2) for the favourites picker, `data_screen.dart` and `session.dart`; (3) for Phase U, the list at the end of section 2b (the SVG, screenshots and the web and app style files); (4) later, any `mobile/lib` file that fails to build (paste the first red error), and `server/src/index.js` only if a route changes.
Small clean-ups: `collected.test.js` accepts 403 or 404 for another student's ticket; the server returns 404 `ticket-not-found`, so the test can be tightened to 404. "Delete my history" does not detach celebration bookings yet (a small change in `studentApi.js`). Open assumptions carried over: `getMenu()` in `swiggyMcp.js` returns `{ data, ... }` and no `data` for an unknown outlet; the outlet flag for celebrations is read from `acceptsCelebrations` or `celebrations` in `outlets.json` and defaults to yes.