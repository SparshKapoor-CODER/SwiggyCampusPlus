"""Turns query spreadsheets into test data. Run from the repo root.

  python nlp/convert.py coverage FILE.xlsx   patterned sheet -> nlp/data/coverage.jsonl (auto-tagged)
  python nlp/convert.py sheet FILE.xlsx      real queries -> nlp/data/labelling.xlsx (you tag it)
  python nlp/convert.py gold                 labelling.xlsx -> nlp/data/gold.jsonl
"""
import json
import re
import sys
from pathlib import Path

from openpyxl import Workbook, load_workbook
from openpyxl.styles import Font
from openpyxl.worksheet.datavalidation import DataValidation

from text import tokenize

DATA = Path(__file__).resolve().parent / "data"
TAGS = ["O"] + [f"{p}-{t}" for t in ("DISH", "REST", "QTY", "PRICE", "DIET") for p in "BI"]
# Words that are never part of a dish in the patterned sheet
FILLER = set("at i want how much is available order price the combo meal deal peena hai kitne ka ki "
             "milega kya de do karna khana chahiye saath mein aur and ke offer garam +".split())
OUTLETS = [["mayuri", "cafe"], ["mayuri", "ab1"], ["ab's", "dakshin"], ["bistro"], ["underbelly"]]
PRIVATE = re.compile(r"\d{2}[A-Za-z]{3}\d{5}|\S+@\S+\.\S+|\d{10}")


def read_queries(path):
    """Yields (query, dish) from the first sheet. The query column is headed Query or Quarry."""
    rows = load_workbook(path, read_only=True, data_only=True).worksheets[0].iter_rows(values_only=True)
    head = [str(c or "").strip().lower() for c in next(rows)]
    q = next((i for i, h in enumerate(head) if h in ("query", "quarry")), None)
    if q is None:
        sys.exit("No column named 'query'.")
    d = head.index("dish") if "dish" in head else None
    seen = set()
    for row in rows:
        text = str(row[q] or "").strip()
        if text and text.lower() not in seen:
            seen.add(text.lower())
            yield text, str(row[d] or "") if d is not None else ""


def span(tags, start, end, kind):
    tags[start:end] = [f"B-{kind}"] + [f"I-{kind}"] * (end - start - 1)


def auto_tag(tokens, dish):
    low = [t.lower() for t in tokens]
    tags = ["O"] * len(low)
    used = [w in FILLER for w in low]
    for name in OUTLETS:
        for i in range(len(low) - len(name) + 1):
            if low[i:i + len(name)] == name:
                span(tags, i, i + len(name), "REST")
                used[i:i + len(name)] = [True] * len(name)
    for i, w in enumerate(low):
        # "thanda" alone is a category word; "thandi lassi" is a lassi
        if w == "ek":
            tags[i], used[i] = "B-QTY", True
        elif w == "thanda" or (w == "thandi" and low[i + 1:i + 2] == ["lassi"]):
            used[i] = True
    sizes = [len(tokenize(part.split("(")[0])) for part in dish.split("+")]
    i = 0
    while i < len(low):
        if used[i]:
            i += 1
            continue
        j = i
        while j < len(low) and not used[j]:
            j += 1
        # Dishes written side by side ("chai samosa") are split using the Dish column
        if len(sizes) > 1 and j - i == sum(sizes):
            for size in sizes:
                span(tags, i, i + size, "DISH")
                i += size
        else:
            span(tags, i, j, "DISH")
        i = j
    return tags


def write_jsonl(rows, path):
    path.write_text("".join(json.dumps(r, ensure_ascii=False) + "\n" for r in rows), encoding="utf-8")
    print(f"Wrote {len(rows)} queries to {path}")


def coverage(source):
    rows = []
    for text, dish in read_queries(source):
        tokens = tokenize(text)
        rows.append({"tokens": tokens, "tags": auto_tag(tokens, dish)})
    write_jsonl(rows, DATA / "coverage.jsonl")


def sheet(source):
    out = DATA / "labelling.xlsx"
    if out.exists():
        sys.exit(f"{out} already exists. Rename it first so your labels are not lost.")
    wb = Workbook()
    ws = wb.active
    ws.title = "Labels"
    ws.append(["id", "token", "tag", "done", "query"])
    number = skipped = 0
    for text, _ in read_queries(source):
        if PRIVATE.search(text):
            skipped += 1
            continue
        number += 1
        for k, token in enumerate(tokenize(text)):
            ws.append([number, token, None, None, text if k == 0 else None])
            ws.cell(ws.max_row, 2).data_type = "s"  # keep "=..." as text, not a formula
    choices = DataValidation(type="list", formula1='"' + ",".join(TAGS) + '"', allow_blank=True)
    ws.add_data_validation(choices)
    choices.add(f"C2:C{ws.max_row}")
    for row in ws.iter_rows():
        for cell in row:
            cell.font = Font(name="Arial", bold=cell.row == 1)
    for col, width in zip("ABCDE", (8, 22, 12, 8, 50)):
        ws.column_dimensions[col].width = width
    ws.freeze_panes = "A2"
    help_ws = wb.create_sheet("How to")
    for line in ["Pick a tag in column C for words that are not O. A blank tag means O.",
                 "Type y in column D on the first row of each query you have finished.",
                 "Only queries marked y go into gold.jsonl. Rules: docs/annotation-guide.md",
                 "Example: 2 = B-QTY, samosa = B-DISH, aur = blank, ek = B-QTY, chai = B-DISH"]:
        help_ws.append([line])
    help_ws.column_dimensions["A"].width = 90
    wb.save(out)
    print(f"Wrote {number} queries to {out} (skipped {skipped} with personal data)")


def gold():
    queries = {}
    rows = load_workbook(DATA / "labelling.xlsx", read_only=True)["Labels"].iter_rows(min_row=2, values_only=True)
    for line, row in enumerate(rows, start=2):
        number, token, tag, done = (list(row) + [None] * 4)[:4]
        if number is None:
            continue
        q = queries.setdefault(number, {"tokens": [], "tags": [], "done": False})
        tag = str(tag or "O").strip().upper()
        previous = q["tags"][-1] if q["tags"] else "O"
        if tag not in TAGS:
            sys.exit(f"Row {line}: unknown tag {tag}")
        if tag.startswith("I-") and previous[2:] != tag[2:]:
            sys.exit(f"Row {line}: {tag} must follow B- or I- of the same type")
        q["tokens"].append(str(token))
        q["tags"].append(tag)
        q["done"] = q["done"] or str(done or "").strip().lower() == "y"
    finished = [{"tokens": q["tokens"], "tags": q["tags"]} for q in queries.values() if q["done"]]
    print(f"{len(queries) - len(finished)} queries not marked done")
    write_jsonl(finished, DATA / "gold.jsonl")


if __name__ == "__main__":
    args = sys.argv[1:]
    if args[:1] == ["gold"]:
        gold()
    elif len(args) == 2 and args[0] in ("coverage", "sheet"):
        {"coverage": coverage, "sheet": sheet}[args[0]](args[1])
    else:
        sys.exit(__doc__)
