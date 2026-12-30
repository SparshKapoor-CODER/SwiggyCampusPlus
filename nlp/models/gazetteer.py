"""Model 0: longest match against the catalogue, regex for QTY and PRICE."""
import re

from generate import DIET, forms, load_catalogue
from text import tokenize

_NUM_WORDS = {"ek", "do", "teen", "char", "paanch", "one", "two", "three", "four", "five", "a"}
_CUR = r"(?:₹|rs\.?|rupees?|rupaye)"
_AFTER = r"(?:ke\s+(?:andar|under|niche)|tak|me|mein)"
_PRICE = re.compile(
    rf"(?<!\S)(?:(?:under|below|budget|max)\s+(?:{_CUR}\s+)?\d+(?:\s+{_CUR})?(?:\s+{_AFTER})?"
    rf"|{_CUR}\s+\d+(?:\s+{_AFTER})?"
    rf"|\d+(?:\s+{_CUR})?\s+{_AFTER}"
    rf"|\d+\s+{_CUR})(?!\S)")


class Gazetteer:
    def __init__(self):
        names, aliases = load_catalogue()
        self.phrases = {}
        dishes = [f for n in names for f in forms(n, aliases)] + aliases["short"] + ["chicken", "egg"]
        for label, values in (("DISH", dishes), ("DIET", DIET),
                              ("REST", [f for g in aliases["outlets"].values() for f in g])):
            for value in values:
                self.phrases[tuple(tokenize(value.lower()))] = label
        self.longest = max(map(len, self.phrases))

    def predict(self, tokens):
        low = [t.lower() for t in tokens]
        tags = ["O"] * len(low)

        def mark(i, j, label):
            tags[i:j] = ["B-" + label] + ["I-" + label] * (j - i - 1)

        text = " ".join(low)
        for m in _PRICE.finditer(text):
            i = text[:m.start()].count(" ")
            mark(i, i + m.group().count(" ") + 1, "PRICE")
        i = 0
        while i < len(low):
            for n in range(min(self.longest, len(low) - i), 0, -1):
                label = self.phrases.get(tuple(low[i:i + n]))
                if label and all(t == "O" for t in tags[i:i + n]):
                    mark(i, i + n, label)
                    i += n - 1
                    break
            i += 1
        for i, word in enumerate(low):
            if tags[i] != "O" or not (word.isdigit() or word in _NUM_WORDS):
                continue
            if i and low[i - 1] == "de" and word == "do":
                continue
            tags[i] = "B-QTY"
        for i in range(len(low) - 1):
            if low[i:i + 2] == ["half", "dozen"]:
                mark(i, i + 2, "QTY")
        return tags
