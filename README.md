# Swiggy Campus+ (prototype)

Hackathon prototype for Swiggy "Food for Thought 2.0". **Private, local only. Do not deploy or publish** (Swiggy confidentiality).
Menus, prices and students are illustrative/fictional, except the owner's own demo account.

## Install (PowerShell)
    npm install
(A ready `.env` is included with `LLM_PROVIDER=none`, so it runs offline at zero cost. Never commit real keys.)

## Configure `.env` (optional: Grok is an add-on, not required)
`LLM_PROVIDER=none` runs the rule-based engine (works fully offline). For Grok set `LLM_PROVIDER=grok`, `XAI_API_KEY` and `GROK_MODEL` (key and model name from console.x.ai). If the call fails or returns bad output, the app falls back to rules.
Swiggy MCP values stay empty until you have the competition docs.

## Run
    npm run dev      # server :4000 and client :5173
    npm test         # server unit tests
    npm run build    # client production build
    npm run seed     # regenerate data/*.json (deterministic)

## Sign in (simulated)
Open http://localhost:5173. In demo mode the login page has one-click buttons for each role. Manual demo logins:

| Role | ID | PIN / OTP |
|---|---|---|
| Cashier (Bistro) | `cashier-bistro` | PIN `2468` |
| Cashier (Underbelly) | `cashier-underbelly` | PIN `8642` |
| Merchant (Bistro) | `merchant-bistro` | PIN `1357` |
| Student (owner demo) | `24BAI10017` | OTP `123456` |
| Student (fictional) | `24BCE10101` veg, `24BCS10102` non-veg, `24BEC10103` no consent | OTP `123456` |

These are fictional demo credentials. Set `DEMO_MODE=false` in `.env` to disable the demo shortcuts and the simulated QR scan.

## Security model (prototype level)
- One app, three roles. The UI hides pages, but the **server enforces** access: signed short-lived tokens, role checks on every route, and the cashier's outlet taken from their token.
- A cashier loads a student's profile only with the student's **one-time code** (the simulated QR, 2 minutes, single use). A registration number alone is not enough.
- Students can read only their own data. Merchants never see a student's food history. Cashiers see declared preferences only, and only with consent.
- Orders from students without history consent are saved as guest orders. KOT and bill show a masked ID. Login and lookups are rate-limited and audit-logged (masked IDs only).
- This is simulated authentication. A real version would use college login or a Swiggy account OTP and proper consent records.

## Reset demo data
Merchant page, "Reset demo data" button, or delete `data/runtime/`.

## Status (milestones from CLAUDE.md section 12)
1. Scaffold, 2. Data and store, 3. Combo engine: done. Login and roles: done. 4. POS flow (lookup, combos, cart, KOT and bill): done. Student page: basic (code, profile, orders).
23 server tests passing. The web screens have not been clicked through in a browser by the author of this code, so report anything odd.
Next: 5. Merchant dashboard, 6. Student Data Centre, 7. Celebrations, 8. MCP adapter, 9. Polish.

## Demo script
See CLAUDE.md section 13.
