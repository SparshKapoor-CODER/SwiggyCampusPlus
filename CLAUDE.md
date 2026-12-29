# CLAUDE.md - Campus+ NL Search (NLP course project)

Read this whole file before writing code. It replaces the hackathon brief. When something is not covered, pick the simplest option and note it in `docs/decisions.md`.

## 1. Goal
Owner: Sparsh, B.Tech CSE (AI/ML), VIT Bhopal. Add **natural language food search** to the existing Campus+ prototype. A student types how they talk:

- `2 samosa aur ek chai` (several dishes)
- `bistro ka veg burger` (outlet + dish)
- `100 ke andar kuch veg near ab1` (constraints and filler)

A model tags every token, the tags become a structured query, and the app shows matching menu items with a cart. The method follows Zomato's published Natural Language Search (word2vec + BPE, BiLSTM-CRF), as summarised in `Zomato_NL_Search.pptx`. Do not copy its results or claim its click-through gains.

## 2. What already exists (keep it working)
Node + Express server, React web (`/pos`, `/merchant`), Flutter student app, menus for 5 outlets in `data/menus/` (89 entries, 74 distinct dish names), combo engine, cart pricing, tickets. `npm test` must stay green (108 tests at the last check).

## 3. Phase 0 before any NLP
1. Keep the existing branding and files; the repo stays private.
2. Fix: combos must fit the budget **after** tax. Search price limits use the same rule.
3. Add a search box to the Flutter Order tab that collects queries: `POST /api/student/search-log` stores only the text and time (no registration number), max 200 characters, rate-limited. The box says the text is saved anonymously for a college project.

## 4. Tagging scheme (BIO, 11 tags)
Entity types `DISH`, `REST`, `QTY`, `PRICE`, `DIET`; each gets `B-` and `I-`, plus `O`.
Example: `2/B-QTY samosa/B-DISH aur/O ek/B-QTY chai/B-DISH`.
`PRICE` covers the whole phrase (`100 ke andar`). Write `docs/annotation-guide.md` with rules and 20 examples before labelling anything.

## 5. Data (`nlp/data/`)
- **Catalogue:** dish and outlet names from `data/menus/` and `data/outlets.json`, plus `aliases.json` (chai/tea, chawal/rice, spelling variants).
- **Synthetic train/dev:** templates x catalogue, with Hinglish connectors, number words, typos and filler. Fixed random seed.
- **Gold test:** at least 300 queries typed by real students (app search box, or an anonymous form for people who cannot use the app), hand-labelled, no names or registration numbers, never used for training or for writing templates. Ask the owner to collect these; do not generate them.
- Split dev by **held-out dishes and templates**. A random split of template data gives near-perfect, meaningless scores.

## 6. Models, in this order (each is a row in the results table)
| # | Model | Built with |
|---|---|---|
| 0 | Gazetteer longest match + regex for QTY and PRICE | plain Python |
| 1 | HMM + Viterbi, written from scratch | numpy |
| 2 | Linear-chain CRF with shape, prefix, suffix, gazetteer features | sklearn-crfsuite |
| 3 | BiLSTM-CRF on word2vec + BPE embeddings | PyTorch, pytorch-crf, gensim, sentencepiece |
| 4 | Optional: fine-tuned MuRIL | transformers |

Metric: entity-level precision, recall and F1 per type (seqeval), on dev and gold separately. Ablate model 3: no CRF, no BPE, no word2vec. Report what actually happens, including if a simpler model wins. Embeddings trained on synthetic text are weak; say so.

## 7. After tagging
1. Normalise each DISH and REST span: lowercase, alias table, then edit distance against the catalogue (threshold depends on length). Below threshold, say "not found"; never guess.
2. Output `{ items:[{name, qty}], outlet, maxPrice, diet, unmatched:[] }`.
3. Retrieve from available menu items. Rank by match score, then the student's favourites if consented, then price.
4. Three result shapes: multiple dishes; dish + outlet; dish or outlet with constraints.
5. Prices come only from menus. The model never sets a price.

## 8. Serving
`nlp/serve.py` (FastAPI, port 8000): `POST /tag`. Node `POST /api/search` calls it, resolves against menus, and falls back to model 0 if the service is down. Return `model` in the response so the UI can show which one ran.

## 9. Screen
New web route `/search`: one input, the tokens coloured by tag, the structured query, result cards, add to cart. This is the course demo. The Flutter search box from phase 0 shows results once `/api/search` works.

## 10. Privacy
Diet comes from the declared profile; a word like "veg" filters that one query and is never saved to the profile. Do not log queries with a registration number. No device data.

## 11. Folder
`nlp/` holds `data/`, `generate.py`, `models/`, `train.py`, `evaluate.py`, `serve.py`, `tests/`, `requirements.txt`. Model files are git-ignored.

## 12. Working rules
Windows, PowerShell commands. State a short plan before each phase in `docs/Next.md`, commit after it, and say what works and what is simulated. Validate the service output in Node. No secrets in code.
