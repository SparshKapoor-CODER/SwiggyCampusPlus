# File detail: Swiggy Campus+ (10 Dec 2026, after Phase A)

Review status: **Full** = whole source read. **Mostly** = read, a few parts not seen. **Listed** = exists in your folder listing but I have not read it yet.
Rule that applies everywhere: prices come only from menus and outlet combo discounts. Merchants and cashiers never see a student's food history.

## Root
| File | Purpose | Status |
|---|---|---|
| package.json | Workspaces (server, client); scripts `seed`, `dev`, `build`, `test`; dev dependency `concurrently`. `pg` and `nodemailer` live in `server/package.json` | Full |
| package-lock.json | npm lock | Listed |
| .env / .env.example | Settings (`LLM_PROVIDER`, `PORT`, `DEMO_MODE`, `DEMO_OTP`, `DATABASE_URL`, `SMTP_USER`, `SMTP_PASS`, `OWNER_EMAIL`, keys). `.env` stays in the project root and git-ignored; loaded by `server/src/env.js` | Listed (never share `.env`) |
| .gitignore | Should ignore `.env`, `node_modules`, `data/runtime/` | Listed (check it) |
| CLAUDE.md | Source of truth for scope and rules. Needs updating for the Flutter app (sections 3, 6, 8.2, 13) | Full |
| README.md | Install, configure, run, reset, demo script | Listed |
| context.txt | Dump of source files used to share code with me; delete when done | Full |

## server/src
| File | Purpose | Status / notes |
|---|---|---|
| env.js | NEW. Loads the root `.env` whatever folder the server starts from. Must be the first import in `index.js` | Full |
| index.js | Express app and all routes (health, outlets, menu, logins, student, POS, merchant reset, `registerMerchantRoutes`). Imports `./env.js` first. KOT day IST | Full |
| merchant.js | NEW. Dashboard summary (`buildSummary`) and order status route, outlet-scoped, IST | Full (mine) |
| store.js | Store: Neon when `DATABASE_URL` is set, otherwise JSON file; in memory for tests (`CAMPUS_NO_PERSIST`). Logs which storage is used. New collections must be added to `KEYS`. Seeds Neon only when `students` is empty. `reset()` leaves the runtime file alone in tests | Full (confirmed 10 Dec) |
| auth.js | HMAC-signed tokens, `requireAuth(...roles)`, scrypt PIN check, rate limiter, secret in `data/runtime/secret.txt` | Full |
| pos.js | `priceCart`: server-side pricing, diet and availability checks, outlet combo discounts, illustrative tax | Full |
| combos.js | Combo engine: filters, scoring, diversify, templated reasons, optional Grok ranking with validation and fallback | Full. See BUILD_LOG.md finding 8 |
| swiggyMcp.js | Adapter: `searchRestaurants`, `getMenu`, returns `source: "mock"`; MCP not connected | Listed |
| util.js | `maskRegNo` (keeps first 5 characters) | Full |
| config/economics.js | Illustrative commission 10%, cost Rs 3/order, celebration Rs 3000 x 20/month | Full |
| config/pos.js | Illustrative tax rate 5%, order type "Counter pickup" | Full |

## server/tests
| File | Purpose | Status |
|---|---|---|
| setup.js | Sets `CAMPUS_NO_PERSIST=1`, `DEMO_OTP`, `DEMO_MODE` so tests never touch Neon or demo data | Full |
| auth.test.js | 12 tests (23 in total with `combos.test.js`, all passing on 10 Dec): roles, one-time codes, consent lookup, server prices, fair price, diet/availability, outlet scoping, KOT/bill privacy, history consent, POS combos, rate limit | Full |
| combos.test.js | Combo engine tests (budget, diet, availability, fallback, validation, masking, Grok fallbacks), 11 tests | Listed |
| (missing) merchant.test.js | Needed: scoping, status order, 409 on skipping, no full reg numbers | To write |

## scripts and data
| File | Purpose | Status |
|---|---|---|
| scripts/generateSeed.mjs | Deterministic seed generator, IST order hours, also writes `staff.json` with scrypt-hashed demo PINs | Full (fixed, run 10 Dec) |
| scripts/checkSetup.mjs | Neon and Gmail check (never prints secrets); both OK on 10 Dec | Full |
| data/outlets.json | 5 outlets (illustrative) | Listed |
| data/menus/*.json | One menu per outlet: items, diet, tags, availability, combos with discounts | Listed |
| data/students.json | 4 students. Fields: regNo, name, diet, budget {min,max}, birthday, favourites, consent {personalisation, birthday, history}, dontShow, primaryOutlet, demo. **No `email` field yet** (Phase B adds it; Neon needs Reset to pick it up) | Full |
| data/orders.json | 96 seeded orders: id, regNo, status "completed", outletId, ts, items, total | First 3 read |
| data/staff.json | Cashier and merchant accounts with scrypt-hashed demo PINs (cashier-bistro, merchant-bistro, cashier-underbelly) | Redacted copy read |
| data/runtime/state.json, secret.txt | Generated at run time; git-ignored; reset by the Reset button | Listed |

## client
| File | Purpose | Status |
|---|---|---|
| src/App.jsx | Routes: /login, /pos, /student, /merchant with role guards | Full |
| src/main.jsx, index.css, index.html, vite/tailwind/postcss configs | Entry and build setup; Swiggy colour tokens in Tailwind | Tailwind config read, rest listed |
| src/pages/Login.jsx | Staff and student tabs plus demo shortcuts. Student tab goes away with the Flutter move | Full |
| src/pages/Pos.jsx | Cashier screen: lookup/scan, student card, budget chips, combos with "Why this?", menu, cart, KOT and bill. Demo date now IST. Birthday banner still has placeholder text | Full (fixed 10 Dec) |
| src/pages/Merchant.jsx | REPLACED: live orders, status buttons, charts, impact panel, reset | Full (mine) |
| src/pages/Student.jsx | Web student page (show code, profile, orders). Fallback only; to be removed later | Full |
| src/components/Badge.jsx, TopBar.jsx, RequireRole.jsx | Source badge, top bar with logout, role guard | Full |
| src/components/Slips.jsx | Thermal-style KOT and Bill slips with print CSS | Listed |
| src/lib/api.js | `fetch` wrapper with token and friendly errors; `rupees()`; includes merchant calls | Full |
| src/lib/auth.jsx | Session context (sessionStorage) | Full |
| src/merchant.routes.js | **Unmerged stub, delete** | Full |
| src/lib/api.merchant.additions.js | **Unmerged stub, delete** | Full |

## docs, report, public
| File | Purpose | Status |
|---|---|---|
| docs/BUILD_LOG.md | Build log. Phase A marked confirmed | Updated 10 Dec |
| docs/file_detail.md, Next.md | This file and the plan | Updated 10 Dec |
| docs/decisions.md | Decisions and new-dependency notes. `pg`, `nodemailer`, Neon storage and `env.js` recorded; Flutter packages still to add | Updated 10 Dec |
| docs/swiggy-mcp-tools.md | Placeholder until MCP tools are known | Listed |
| docs/research-results.md, survey.md, cafe-interview-guide.md | Research notes | Listed |
| report/Swiggy_Campus_Plus.pptx | The 5-slide deck. Do not modify | Listed |
| public/assets/swiggy-1.svg | Logo asset | Listed |

## Files still to be created
- Housekeeping: delete `client/src/merchant.routes.js`, `client/src/lib/api.merchant.additions.js`, `*.bak`, `temp_share/`, `context.txt` when done
- `server/src/emailOtp.js`, `server/src/studentApi.js`, `server/src/tickets.js` (app orders, counter edits, payment, token)
- `server/tests/studentOtp.test.js`, `studentApi.test.js`, `tickets.test.js`, `merchant.test.js`
- `mobile/` Flutter project
- No longer needed: `db.js`, `store.pg.js`, `store.memory.js`, `schema.sql`, `seedDb.mjs`