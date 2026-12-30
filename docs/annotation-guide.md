# Annotation guide: Campus+ NL Search

Follow this for both `generate.py` and the hand-labelled gold queries.

## Tags
`O`, and `B-` / `I-` for `DISH`, `REST`, `QTY`, `PRICE`, `DIET` (11 tags). `B-` starts a span, `I-` continues it.

## Tokens
1. Split on spaces. Make punctuation and symbols (`, . ? + & ₹`) separate tokens.
2. Split glued numbers and words: `2samosa` -> `2 samosa`, `rs100` -> `rs 100`, `x2` -> `x 2`.
3. Keep `ab1`, `ab's` and `non-veg` as single tokens.
4. Tag the text as typed. Do not correct spelling; matching ignores case.

## Rules
**DISH**
- A menu name or a short or misspelt form of it: `masala chai`, `chai`, `pizza`, `maggi`, `samosaa`.
- `veg`, `egg`, `chicken`, `cold`, `masala` belong to the DISH when they are part of the dish name (`veg burger`, `cold coffee`).
- `chicken` or `egg` alone is a DISH.
- Two dishes side by side each start with `B-`: `chai samosa`.
- Category or taste words are `O`: `drinks`, `snacks`, `meetha`, `thanda`, `khana`.

**REST**
- An outlet name or short form: `bistro`, `underbelly`, `mayuri`, `mayuri cafe`, `dakshin`, `ab's dakshin`, `ab1`.
- `ab1` is REST even after `near`; `near` is `O`.
- `mayuri` alone is REST although two outlets match. Matching handles that, not the tagger.

**QTY**
- The count of a dish, before or after it: `2`, `ek`, `do`, `teen`, `a`, `half dozen`.
- Units are `O`: `plate`, `cup`, `pcs`, `x`.
- `do` meaning "give" (`de do`) is `O`.

**PRICE**
- The whole price limit: amount, currency and limit words: `100 ke andar`, `under 100`, `rs 50 tak`, `budget 150`, `80 me`.
- `wala`, `wali` after it are `O`.
- `sasta` and `cheap` with no amount are `O`.

**DIET**
- A diet word that is not part of a dish name: `veg`, `non-veg`, `non veg`, `eggetarian`, `bina ande`.

**O**
- Everything else: `aur`, `and`, `ka`, `se`, `with`, `kuch`, `chahiye`, `please`.

## Examples
```
1.  2/B-QTY samosa/B-DISH aur/O ek/B-QTY chai/B-DISH
2.  bistro/B-REST ka/O veg/B-DISH burger/I-DISH
3.  100/B-PRICE ke/I-PRICE andar/I-PRICE kuch/O veg/B-DIET near/O ab1/B-REST
4.  chai/B-DISH samosa/B-DISH
5.  mujhe/O do/B-QTY cold/B-DISH coffee/I-DISH chahiye/O
6.  ek/B-QTY masala/B-DISH dosa/I-DISH de/O do/O
7.  underbelly/B-REST se/O pizza/B-DISH
8.  mayuri/B-REST cafe/I-REST ki/O adrak/B-DISH chai/I-DISH
9.  under/B-PRICE 50/I-PRICE snacks/O
10. non/B-DIET veg/I-DIET under/B-PRICE rs/I-PRICE 150/I-PRICE
11. maggi/B-DISH x/O 2/B-QTY
12. ab's/B-REST dakshin/I-REST ka/O filter/B-DISH coffee/I-DISH
13. 3/B-QTY plate/O veg/B-DISH momos/I-DISH aur/O fries/B-DISH
14. kuch/O meetha/O 40/B-PRICE tak/I-PRICE
15. bina/B-DIET ande/I-DIET wala/O cake/B-DISH
16. chicken/B-DISH wala/O kuch/O underbelly/B-REST me/O
17. bread/B-DISH omelette/I-DISH ,/O lassi/B-DISH
18. half/B-QTY dozen/I-QTY egg/B-DISH puff/I-DISH
19. ₹/B-PRICE 20/I-PRICE wali/O chai/B-DISH
20. brownie/B-DISH with/I-DISH ice/I-DISH cream/I-DISH
```
In example 20, `with` is inside the DISH because the menu name is "Brownie with Ice Cream".
