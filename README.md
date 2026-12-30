# Campus+ NL Search

NLP course project: food search for campus outlets that understands Hinglish queries such as `2 samosa aur ek chai 50 ke andar`. Private prototype; menus, prices and students are illustrative.

## Status
- Ordering prototype (POS, merchant page, Flutter student app, combos, tickets): built.
- NL search: **planned, not built yet.** See `docs/Next.md`.

## How search will work
query -> tokens -> BIO tagger (DISH, REST, QTY, PRICE, DIET) -> spelling and alias match against menus -> ranked results -> cart

Models compared: gazetteer rules, HMM, CRF, BiLSTM-CRF (word2vec + BPE). Metric: entity-level F1.

## Run the existing app (PowerShell)
    npm install
    Copy-Item .env.example .env
    npm run dev      # server :4000, web :5173
    npm test

## Sign in (simulated)
Open http://localhost:5173. In demo mode the login page has one-click buttons for each role. Manual demo logins:

| Role | ID | PIN / OTP |
|---|---|---|
| Cashier (Bistro) | `cashier-bistro` | PIN `2468` |
| Cashier (Underbelly) | `cashier-underbelly` | PIN `8642` |
| Merchant (Bistro) | `merchant-bistro` | PIN `1357` |
| Student (owner demo) | `24BAI10017` | OTP `123456` |
| Student (fictional) | `24BCE10101` veg, `24BCS10102` non-veg, `24BEC10103` no consent | OTP `123456` |

Demo logins are on the login page when `DEMO_MODE=true`.

## Reference
Method based on Zomato's Natural Language Search article (2022) and Huang, Xu and Yu, arXiv:1508.01991.
