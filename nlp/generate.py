"""Synthetic BIO data: templates x catalogue. Run from the repo root: python nlp/generate.py"""
import json
import random
from pathlib import Path

from text import tokenize

ROOT = Path(__file__).resolve().parent.parent
SEED = 42
N_TRAIN, N_DEV = 8000, 1000

# {D} dish, {Q} quantity, {R} outlet, {P} price, {V} diet. All other words are O.
TRAIN_TEMPLATES = [
    "{D}", "{Q} {D}", "{Q} {D} aur {Q} {D}", "{Q} {D} and {Q} {D}", "{D} {D}",
    "{D} aur {D}", "{D} , {D}", "{Q} {D} , {Q} {D} , {D}", "{R} ka {D}",
    "{R} se {Q} {D}", "{D} from {R}", "{R} {D}", "{P} kuch {V}", "{P} {D}",
    "{D} {P}", "kuch {V} {P} near {R}", "{V} {P}", "mujhe {Q} {D} chahiye",
    "{Q} {D} de do", "bhai {Q} {D} dena", "{R} me kya hai {P}", "{D} x {Q}",
    "kuch meetha {P}", "{V} {D} {R} se", "i want {Q} {D} please", "{D} {Q}",
    "{Q} plate {D}", "{V} wala kuch {R} me", "{R} me {D} hai kya",
    "{R} ki {D}", "{R} ke {D}", "{R} wali {D}", "{R} wala {D}", "{Q} {D} {R} ki",
]
DEV_TEMPLATES = [
    "{Q} {D} ke saath {Q} {D}", "{D} milega {R} pe", "{P} wala {D} aur {D}",
    "yaar {R} se {D} mangwa do", "can i get {Q} {D} from {R}",
    "{V} khana chahiye {P}", "{D} with {D} {P}", "{Q} {D} order karna hai",
]
QTY = ["1", "2", "3", "4", "5", "ek", "do", "teen", "char", "one", "two", "three", "a", "half dozen"]
AMOUNTS = ["30", "40", "50", "60", "80", "100", "120", "150", "200"]
PRICES = ["{n} ke andar", "{n} ke under", "under {n}", "under rs {n}", "rs {n} tak", "{n} tak",
          "below {n}", "budget {n}", "{n} me", "₹ {n}", "{n} rupees ke andar", "max {n}"]
DIET = ["veg", "non veg", "non-veg", "eggetarian", "bina ande"]


def load_catalogue():
    names = set()
    for f in sorted((ROOT / "data" / "menus").glob("*.json")):
        names.update(i["name"].lower() for i in json.loads(f.read_text(encoding="utf-8"))["items"])
    aliases = json.loads((ROOT / "nlp" / "data" / "aliases.json").read_text(encoding="utf-8"))
    outlets = json.loads((ROOT / "data" / "outlets.json").read_text(encoding="utf-8"))
    missing = set(aliases["dishes"]) - names
    assert not missing, f"aliases for unknown dishes: {missing}"
    assert set(aliases["outlets"]) == {o["id"] for o in outlets}, "outlet aliases out of date"
    return sorted(names), aliases


def forms(name, aliases):
    """Ways a student may type one menu name. '(2 pcs)' is never typed."""
    return [name.split(" (")[0]] + aliases["dishes"].get(name, [])


def typo(word, rng):
    if len(word) < 4 or not word.isalpha() or not word.isascii():
        return word
    i = rng.randrange(1, len(word) - 1)
    return rng.choice([word[:i] + word[i + 1:],                              # drop
                       word[:i] + word[i] + word[i:],                        # double
                       word[:i] + word[i + 1] + word[i] + word[i + 2:]])     # swap


def fill(template, dishes, outlets, rng):
    tokens, tags = [], []
    for part in template.split():
        label = None
        if part == "{D}":
            label, value = "DISH", rng.choice(rng.choice(dishes))
        elif part == "{Q}":
            label, value = "QTY", rng.choice(QTY)
        elif part == "{R}":
            label, value = "REST", rng.choice(rng.choice(outlets))
        elif part == "{P}":
            label, value = "PRICE", rng.choice(PRICES).format(n=rng.choice(AMOUNTS))
        elif part == "{V}":
            label, value = "DIET", rng.choice(DIET)
        else:
            value = part
        for k, tok in enumerate(tokenize(value)):
            if label not in ("QTY", "PRICE") and rng.random() < 0.04:
                tok = typo(tok, rng)
            tokens.append(tok)
            tags.append("O" if label is None else ("B-" if k == 0 else "I-") + label)
    return {"tokens": tokens, "tags": tags}


def build(n_train=N_TRAIN, n_dev=N_DEV, seed=SEED):
    rng = random.Random(seed)
    names, aliases = load_catalogue()
    held = set(rng.sample(names, round(0.15 * len(names))))
    dev_dishes = [forms(n, aliases) for n in sorted(held)]
    held_forms = {f for group in dev_dishes for f in group}
    train_dishes = [[f for f in forms(n, aliases) if f not in held_forms] for n in names if n not in held]
    train_dishes += [[s] for s in aliases["short"] if s not in held_forms]
    train_dishes = [g for g in train_dishes if g]
    outlets = list(aliases["outlets"].values())

    seen = set()

    def sample(n, templates, dishes):
        rows = []
        for _ in range(n * 20):
            if len(rows) == n:
                break
            row = fill(rng.choice(templates), dishes, outlets, rng)
            key = " ".join(row["tokens"])
            if key not in seen:
                seen.add(key)
                rows.append(row)
        assert len(rows) == n, "not enough distinct queries"
        return rows

    return sample(n_train, TRAIN_TEMPLATES, train_dishes), sample(n_dev, DEV_TEMPLATES, dev_dishes), sorted(held)


if __name__ == "__main__":
    train, dev, held = build()
    out = ROOT / "nlp" / "data"
    for name, rows in (("train", train), ("dev", dev)):
        text = "".join(json.dumps(r, ensure_ascii=False) + "\n" for r in rows)
        (out / f"{name}.jsonl").write_text(text, encoding="utf-8")
    print(f"train {len(train)}, dev {len(dev)}, held-out dishes: {', '.join(held)}")
