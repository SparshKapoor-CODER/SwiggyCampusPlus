"""Model 2: linear-chain CRF with shape, prefix, suffix and gazetteer features."""
import sklearn_crfsuite

from models.gazetteer import Gazetteer


def _shape(word):
    return "".join("d" if c.isdigit() else "a" if c.isalpha() else c for c in word)[:6]


class CRF:
    def __init__(self, use_gazetteer=True):
        self.gazetteer = Gazetteer() if use_gazetteer else None
        self.model = sklearn_crfsuite.CRF(algorithm="lbfgs", c1=0.1, c2=0.1, max_iterations=100,
                                          all_possible_transitions=True)

    def features(self, tokens):
        low = [t.lower() for t in tokens]
        hints = self.gazetteer.predict(tokens) if self.gazetteer else None
        rows = []
        for i, word in enumerate(low):
            f = {"bias": 1.0, "word": word, "shape": _shape(word), "digit": word.isdigit(),
                 "p2": word[:2], "p3": word[:3], "s2": word[-2:], "s3": word[-3:]}
            if hints:
                f["gaz"] = hints[i]
            for off in (-2, -1, 1, 2):
                j = i + off
                f[f"w{off}"] = low[j] if 0 <= j < len(low) else "<pad>"
                if hints and 0 <= j < len(low):
                    f[f"gaz{off}"] = hints[j]
            rows.append(f)
        return rows

    def fit(self, rows):
        self.model.fit([self.features(r["tokens"]) for r in rows], [r["tags"] for r in rows])
        return self

    def predict(self, tokens):
        return list(self.model.predict_single(self.features(tokens))) if tokens else []
