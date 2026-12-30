"""Tagged tokens -> structured query. Names are matched to the catalogue or reported, never guessed."""
from generate import forms, load_catalogue

NUMBERS = {"a": 1, "ek": 1, "one": 1, "do": 2, "two": 2, "teen": 3, "three": 3, "char": 4,
           "four": 4, "paanch": 5, "five": 5, "half dozen": 6}
DIETS = {"veg": "veg", "bina ande": "veg", "non veg": "non-veg", "non-veg": "non-veg",
         "nonveg": "non-veg", "eggetarian": "eggetarian"}
SHARED = {"mayuri": ["mayuri-cafe", "mayuri-ab1"]}
FILLER = {"ka", "ki", "ke", "wala", "wali", "se", "me", "aur", "and", "de", "kuch"}


def trim(span):
    """Drop connector words the tagger wrongly pulled into a name."""
    words = span.split()
    while words and words[0] in FILLER:
        words.pop(0)
    while words and words[-1] in FILLER:
        words.pop()
    return " ".join(words) or span


def distance(a, b):
    """Edit distance; swapping two neighbouring letters counts as one."""
    older, old = None, list(range(len(b) + 1))
    for i, x in enumerate(a, 1):
        new = [i]
        for j, y in enumerate(b, 1):
            best = min(old[j] + 1, new[j - 1] + 1, old[j - 1] + (x != y))
            if i > 1 and j > 1 and x == b[j - 2] and a[i - 2] == y:
                best = min(best, older[j - 2] + 1)
            new.append(best)
        older, old = old, new
    return old[-1]


def match(span, table):
    """table maps a typed form to its catalogue name. Returns None when unsure."""
    if span in table:
        return table[span]
    limit = 0 if len(span) <= 3 else 1 if len(span) <= 6 else 2
    scored = [(distance(span, form), name) for form, name in table.items()]
    best = min(d for d, _ in scored)
    names = {name for d, name in scored if d == best}
    return names.pop() if best <= limit and len(names) == 1 else None


def spans(tokens, tags):
    out = []
    for token, tag in zip(tokens, tags):
        kind = tag[2:]
        if tag.startswith("I-") and out and out[-1][0] == kind:
            out[-1][1] += " " + token.lower()
        elif tag != "O":
            out.append([kind, token.lower()])
    return out


class Normaliser:
    def __init__(self):
        names, aliases = load_catalogue()
        self.dishes = {s: s for s in aliases["short"] + ["chicken", "egg"]}
        for name in names:
            for form in forms(name, aliases):
                self.dishes[form] = name
        self.outlets = {form: oid for oid, group in aliases["outlets"].items() for form in group}

    def query(self, tokens, tags):
        out = {"items": [], "outlet": None, "maxPrice": None, "diet": None, "unmatched": []}
        qty = None
        for kind, text in spans(tokens, tags):
            if kind == "QTY":
                value = int(text) if text.isdecimal() else NUMBERS.get(text)
                if value and out["items"] and out["items"][-1]["qty"] is None and qty is None and \
                        tokens and tokens[-1].lower() == text:
                    out["items"][-1]["qty"] = value  # "samosa 2"
                else:
                    qty = value
            elif kind == "DISH":
                name = match(trim(text), self.dishes)
                if name:
                    out["items"].append({"name": name, "qty": qty})
                else:
                    out["unmatched"].append(text)
                qty = None
            elif kind == "REST":
                if text in SHARED:
                    out["outletChoices"] = SHARED[text]
                    continue
                outlet = match(text, self.outlets)
                if outlet:
                    out["outlet"] = outlet
                else:
                    out["unmatched"].append(text)
            elif kind == "PRICE":
                digits = [int(w) for w in text.split() if w.isdecimal()]
                out["maxPrice"] = digits[0] if digits else None
            elif kind == "DIET":
                out["diet"] = match(text, DIETS)
        for item in out["items"]:
            item["qty"] = min(item["qty"] or 1, 10)
        return out
