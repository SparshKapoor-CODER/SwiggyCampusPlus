# CLAUDE.md - Swiggy Campus+ prototype

You are building the working prototype for **Swiggy Campus+**, a submission to the Swiggy "Food for Thought 2.0" hackathon. Read this whole file before writing any code. When something here conflicts with a guess, this file wins. When something is not covered, pick the simplest option that serves the demo and note it in `docs/decisions.md`.

## 1. Context

- Owner: Sparsh, B.Tech CSE (AI/ML), VIT Bhopal. Teammate: Drishti.
- Competition: Swiggy Food for Thought 2.0. Problem statement: "What should Swiggy build next for India's college students?"
- Submission deadline: **22 Dec 2026**. Deliverables: (a) a 5-slide business case (already made, lives in `report/`), (b) a **short video walkthrough** of this prototype (preferably a web app).
- Scoring: business case 70%, prototype 30%. The prototype is judged on: problem-solution fit, a clear core user journey from start to finish, use of **Swiggy MCP capabilities** wherever relevant, and feasibility. It does NOT need to be production-ready.
- The prototype must bring the business case to life. It is not a separate idea. Anything in the deck (`report/Swiggy_Campus_Plus.pptx`) is the source of truth for scope and wording.
- **Confidentiality:** Swiggy forbids publishing or showcasing submitted material publicly without approval. Never deploy this publicly, never push to a public GitHub repo, never post screenshots. Keep the repo private/local.

## 2. The problem and the insight

VIT Bhopal (Kothri Kalan, Sehore, MP) is about 62 km from Bhopal city. Students report that Swiggy, Zomato, Blinkit and Ola/Uber are unserviceable at campus. The campus does have outlets (Bistro, Mayuri Cafe, Underbelly, AB's Dakshin, Mayuri AB1) but access is physical and undigitised: students walk to each outlet. A Reddit poll shows students want in-campus delivery. A student-built tool, craVIT, offers pre-order and pickup only.

Hostel students already prepay mess fees, so we do NOT replace the mess and do NOT sell meal subscriptions. We target supplementary food (chai, snacks, cravings, late night) and occasions (birthdays, treats, farewells).

## 3. The product: Swiggy Campus+

One platform, four modules:

1. **Smart Cafe POS** - cashier enters a registration number or scans a student QR; profile loads (with consent); a KOT goes to the kitchen and a separate bill to the student.
2. **AI Combo Assistant** - student sets a budget (for example Rs 100); the AI proposes combos that match diet, history and live menu, each with a "why this?" explanation.
3. **Celebrations** - occasion menus (birthday, small party, friends' treat, farewell), packages for 4-15 people, advance booking with a deposit, decoration and cake add-ons. A natural-language AI Party Planner proposes a package; the restaurant confirms.
4. **Campus Food Rescue** - cafes list safe surplus food near closing at a disclosed discount; opted-in students get a notification.

### Scope priorities (build in this order)

- **P0 (must work, this is the demo):** Cashier POS -> student profile -> AI combos within budget -> order -> KOT + bill -> history update -> merchant dashboard.
- **P1:** Celebrations booking with the AI Party Planner, plus the student Data Centre (view/pause/delete data).
- **P2 (only if time remains):** Food Rescue as one extra card/list. Otherwise leave it on the slides.

Do not build features outside this list.

## 4. Non-negotiable principles (also shown in the UI)

- **Campus Fair Price Promise:** the same item has the same price for every student. Personalisation changes recommendations, never prices. No code path may compute a per-student price.
- **Explainable AI:** every recommendation shows a "Why this?" with plain reasons (liked item, diet match, within budget, available now, savings versus buying separately).
- **Opt-in data only:** use only (a) declared preferences, (b) the app's own order history, (c) the student-set budget. Do NOT collect or mimic installed apps, battery level, device model, Wi-Fi name, accessibility settings, or other-app usage. Do not add any code that reads these.
- **Student control:** a "Data Centre" screen shows what is stored and why, with toggles and a "delete my history" button that really deletes.
- **Diet is declared, not inferred.** Values: `veg`, `eggetarian`, `non-veg`. Never infer diet from purchase history. Hard filter: veg never sees egg or non-veg items; eggetarian never sees non-veg.
- **Privacy in outputs:** mask the registration number on the KOT (for example `24BAI*****`). The KOT has no payment details; the bill is a separate document. Individual food history is never shown to "college administrators" (no such screen exists).
- **Honest labelling:** every screen that uses simulated data or a simulated step shows a small badge: `Simulated`. Anything fetched through Swiggy MCP shows `Live via Swiggy MCP`. Never present simulated data as real.
- Demo students and registration numbers are fictional except the owner's own demo account. Do not put real personal data in seed files beyond that.

## 5. Swiggy MCP integration

The competition provides Swiggy MCP capabilities. I (the owner) do not know the exact tool list yet. **Do not invent tool names.**

Steps:
1. Check whether the MCP server is configured in this Claude Code session (`/mcp`). If it is, list its tools and write them to `docs/swiggy-mcp-tools.md` with their input/output shapes.
2. If it is not configured, ask me for the MCP URL/credentials or the competition docs link, and meanwhile continue with the mock adapter.
3. Put all MCP access behind one adapter module, `server/src/swiggyMcp.js`, exposing a small interface (for example `searchRestaurants`, `getMenu`, `placeOrder`). Each function tries MCP first and falls back to `data/` mock files, returning `{ data, source: "mcp" | "mock" }`. The UI uses `source` to show the right badge.
4. Use MCP for what it supports: restaurant discovery, menus and prices, ordering. Keep simulated: registration-number lookup, KOT printing, campus-internal fulfilment, surplus listings.
5. Never hard-code credentials. Never log tokens.

## 6. Tech stack

- Frontend: **Vite + React + Tailwind CSS**. One app with three routes: `/pos` (cashier), `/student` (mobile-first, max width about 420px, centred on desktop), `/merchant` (dashboard). A small top bar lets the demo jump between them.
- Backend: **Node.js + Express** in `server/`, in-memory store loaded from `data/*.json` plus a JSON file persisted to `data/runtime/` so a demo survives a restart. No database server.
- AI: server-side only (the browser never sees an API key). Provider chosen by env var `LLM_PROVIDER` (`anthropic` | `gemini` | `none`). With `none` or a missing key, the app uses the rule-based engine in section 7 and still works end to end. The demo must never fail because the API is down.
- Config: `.env` (git-ignored) loaded by the server. Keep `.env.example` current. Never commit real keys.
- Windows: the owner uses PowerShell on Windows. Give commands in PowerShell syntax. Use cross-platform npm scripts.
- Root `package.json` scripts: `dev` (runs client and server together, for example with `concurrently`), `build`, `test`. Ports: server 4000, client 5173.

## 7. AI logic

### 7.1 Combo engine (`server/src/combos.js`)

Input: `{ studentId, outletId, budget }`. Output: up to 3 combos.

Always run deterministic steps first, then let the LLM only rank and explain:

1. Candidate items = outlet menu items that are available now and pass the student's diet filter.
2. Build combos of 1-3 items whose total is **<= budget**. Prefer combos where total >= 70% of budget (use the budget, do not leave it all unspent).
3. Score each combo: +liked items (from order history frequency and declared favourites), +time-of-day fit (for example chai and snacks 4-6 PM), +savings versus buying separately (from combo discounts the outlet defined), +variety versus the last order, -items the student marked "don't show".
4. Take the top candidates. If an LLM is enabled, send the student's declared preferences, the top 5 scored combos and the budget, and ask it to pick the best 3 and write one-sentence reasons. **The LLM must return JSON only** and may only choose from the provided combos; validate against the schema and discard anything that is not a provided combo or exceeds the budget. If validation fails, fall back to the rule-based order and templated reasons.
5. Each returned combo: `{ id, items:[{itemId,name,price,qty}], total, savings, reasons:[string], source:"llm"|"rules" }`.

Reason templates (rules mode): "You often order {item}.", "Within your Rs {budget} budget.", "Matches your {diet} preference.", "Saves Rs {x} versus buying separately.", "Available now."

Students can react: "Not interested in {item}" (stored as a preference) and "Show cheaper" (re-run with a lower budget).

### 7.2 Party planner (`server/src/planner.js`)

Input: free text such as "Birthday for 10 friends at Bistro, budget Rs 3000, vegetarian, basic decoration". Steps: parse to a structured request (guests, budget, diet, occasion, date/time if given, wants decoration/cake) using the LLM with a strict JSON schema, or a simple regex/keyword parser in fallback mode. Then build a package from the outlet's real menu: starters, mains, breads/rice, beverages for N guests with sensible quantities, optional decoration and cake add-ons, per-person price, total, and which conditional offer applies. Show the maths. Total must be <= budget when possible; otherwise say so and show the closest option.

**The AI proposes; the restaurant confirms.** A booking is created with status `pending`; the merchant dashboard has Accept/Decline buttons; the student sees the status change. Collect a deposit amount (simulated payment) on booking.

Conditional offers (config, not hard-coded in UI): 5% off for booking 48+ hours ahead; special group combo for 8+ guests; complimentary dessert for a birthday booking; free basic decoration above Rs 3000 spend; extra offer for weekday celebrations. These are proposals to negotiate with the cafe, label them "Proposed offers" in the UI.

## 8. Screens

### 8.1 Cashier POS (`/pos`)
- Outlet selector (default Bistro). Large registration-number input and a "Scan QR" button (simulated: a button that picks the demo student).
- On lookup: a verified student card (name, diet, budget band, favourites, birthday if shared, consent status). If the student has not consented to personalisation, show a plain menu and no profile data.
- Budget chips (Rs 50 / 100 / 150) and a free amount field; "Suggest combos" shows the 3 combos with reasons; cashier can also add items manually from the menu.
- Cart, taxes line (clearly labelled illustrative, no real tax claims), payment method (Cash / UPI, simulated), "Confirm order".
- On confirm: show a **KOT** card (KOT number, outlet, order type, time, masked student ID, items and quantities only, "PLEASE PREPARE ORDER") and a separate **Bill** card (items, prices, discount, taxes, total, payment status, full student ID not shown, only masked). Both look like thermal-printer slips and have a "Print" button using browser print CSS.
- Birthday banner: if today is the student's birthday (use a demo override date control), show a birthday offer and a "Plan a celebration" shortcut.

### 8.2 Student app (`/student`)
- Mobile-first. Login is simulated with the registration number.
- Home: budget slider, "Suggest combos for me", the combos with "Why this?" expanders, an "Not for me" action.
- Order history with pause/delete controls.
- **Data Centre:** a table of each data item (registration ID, birthday, diet, favourites, order history, budget), why it is used, and its control (editable / optional / pause / delete). A banner states: "No device profiling. Prices are the same for everyone."
- Celebrations tab: occasion tiles (Birthday, Small Party, Friends' Treat, Farewell), the AI Party Planner text box, the generated package with a per-person breakdown, date/time/guests, deposit, "Request booking", then booking status.
- (P2) Rescue tab: list of discounted surplus items with a collect-by time.

### 8.3 Merchant dashboard (`/merchant`)
- Today's orders (live list with KOT status: new / preparing / ready), sales total, average bill, repeat-student count.
- Booking requests with Accept/Decline, guest count, package value, deposit.
- Demand insights from the stored orders: busiest hours chart, top items, and celebration bookings per week (use `recharts`).
- **Business impact panel** (the link to slide 4): GMV, Swiggy commission at the configured rate, contribution after variable cost, and the illustrative celebration-economics calculator (bookings per month x booking value x commission). All constants live in `server/src/config/economics.js` and the panel is captioned "Illustrative assumptions, not actual Swiggy rates." Defaults: commission 10%, variable cost per order Rs 3, average celebration booking Rs 3000, 20 bookings per month.
- (P2) A "List surplus" form for Food Rescue.

## 9. Data (`data/`)

Create realistic seed files:

- `outlets.json`: Bistro, Mayuri Cafe, Underbelly, AB's Dakshin, Mayuri AB1 (name, type, hours, accepts celebrations yes/no). Mark prices and menus as **illustrative, not the real menus**.
- `menus/<outlet>.json`: 15-30 items per outlet with `id, name, category, price, diet (veg|eggetarian|non-veg), available, tags`, plus 3-5 outlet-defined combos with a combo discount. Include chai, coffee, sandwiches, samosa, maggi, momos, cold coffee, dessert, South Indian items for AB's Dakshin, and some egg and non-veg items so the diet filter visibly works.
- `students.json`: 3 fictional demo students plus the owner's demo account (`24BAI10017`, name Sparsh, eggetarian, budget band Rs 100-150, favourites masala chai and veg sandwich). Fields: regNo, name, diet, budget, birthday (optional), consent flags (`personalisation`, `birthday`, `history`), `dontShow` list. Seed 20-40 past orders per student in `orders.json` so recommendations have something to learn from.
- `runtime/` (git-ignored): live orders, KOTs, bookings and consent changes made during the demo, with a "Reset demo data" button on the merchant page that restores the seed.

## 10. Folder structure

```
SwiggyCampusPlus/
  CLAUDE.md
  README.md
  .env.example
  .gitignore
  report/            <- the 5-slide deck lives here; do not modify it
  docs/              <- research notes, survey, decisions, MCP tool list
  data/              <- seed JSON; data/runtime/ is generated
  server/
    src/ (index.js, swiggyMcp.js, combos.js, planner.js, store.js, config/economics.js)
    tests/
  client/
    src/ (pages/Pos.jsx, pages/Student.jsx, pages/Merchant.jsx, components/, lib/api.js)
```

## 11. Visual design

Match the deck: Swiggy orange `#FC8019` as the dominant accent, charcoal `#282C3F` for text and dark bands, white background, light orange tint `#FFF3E8` for cards, soft grey `#686B78` for secondary text. Rounded cards, generous spacing, clear hierarchy, no emoji clutter. Use the Rs sign (the rupee symbol) for money, formatted with `Intl.NumberFormat('en-IN')`. Keep it clean enough to look good in a screen recording at 1080p. Make the POS and merchant views desktop-first and the student view mobile-first.

## 12. Build plan and acceptance checks

Work in milestones. After each, run it, fix it, and make a small git commit.

1. **Scaffold:** monorepo, `npm run dev` starts both, `/api/health` returns ok, three empty routes render with the top bar.
2. **Data and store:** seed files, loaders, reset endpoint.
3. **Combo engine + tests:** unit tests (Vitest or Node test runner) must prove: every combo is within budget; veg students never get egg/non-veg; unavailable items never appear; the fallback works with no API key; prices are identical for all students.
4. **POS flow (P0 demo):** lookup 24BAI10017, budget 100, three combos with reasons, confirm, KOT and bill render, order is saved and shows in history.
5. **Merchant dashboard:** the order appears live (poll every 3 seconds is fine), status buttons work, charts and the impact panel render.
6. **Student app + Data Centre:** budget, combos, history, working delete/pause.
7. **Celebrations + planner:** request, merchant accept, status update.
8. **MCP adapter:** discover tools, wire what is supported, badges correct.
9. **Polish for video:** a "Demo mode" page or keyboard shortcut that pre-fills the demo student, a clean reset, no console errors, no placeholder text.

## 13. The demo script (this is what the video shows, about 2-3 minutes)

1. Open `/pos`, enter `24BAI10017`; the profile loads with a consent badge.
2. Set Rs 100; three combos appear with "Why this?" reasons; point out the diet filter and savings.
3. Select a combo, confirm; the KOT and bill generate; the student ID is masked on the KOT.
4. Show `/student`: history updated, then the Data Centre (pause and delete work), then the "No device profiling, same price for everyone" banner.
5. Birthday: open Celebrations, type the planner prompt (10 friends, Rs 3000, vegetarian, decoration), review the package and request the booking.
6. Open `/merchant`: accept the booking, show orders, the busiest-hours chart and the business impact panel.
7. Close on the Swiggy MCP badges showing what is live versus simulated.

Everything in this script must work offline from seed data, with the AI on or off.

## 14. Working rules for you (Claude Code)

- Before big steps, state a short plan. Keep changes small and commit often (`git commit` with clear messages). The repo is local/private.
- Prefer simple, readable code over clever abstractions. Comment the why for non-obvious logic (especially the scoring and the fairness rules).
- Do not add dependencies casually; list any new dependency and why in `docs/decisions.md`.
- Validate all LLM output against a schema; never trust it for prices or availability.
- Never put secrets in code or logs. Never add telemetry or any code that reads device information.
- If a requirement is ambiguous, choose the simpler option, note it in `docs/decisions.md`, and keep going; ask me only for things you cannot decide (MCP credentials, API keys, real cafe menus).
- Keep a short `README.md` with: how to install, how to configure `.env`, how to run, how to reset demo data, and the demo script.
- At the end of each milestone, tell me what works, what is simulated, and what is next.
