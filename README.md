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

Demo logins are on the login page when `DEMO_MODE=true`.

## Reference
Method based on Zomato's Natural Language Search article (2022) and Huang, Xu and Yu, arXiv:1508.01991.
