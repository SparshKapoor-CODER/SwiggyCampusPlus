"""Model 1: bigram HMM with Viterbi, from scratch."""
from collections import Counter

import numpy as np

TAGS = ["O"] + [p + t for t in ("DISH", "REST", "QTY", "PRICE", "DIET") for p in ("B-", "I-")]


def _norm(token):
    return "<num>" if token.isdigit() else token.lower()


class HMM:
    def __init__(self, k=0.01):
        self.k = k

    def fit(self, rows):
        counts = Counter(_norm(t) for r in rows for t in r["tokens"])
        # words seen once stand in for unknown words
        self.vocab = {w: i + 1 for i, w in enumerate(sorted(w for w, c in counts.items() if c > 1))}
        n, v = len(TAGS), len(self.vocab) + 1
        start, trans, emit = np.zeros(n), np.zeros((n, n)), np.zeros((n, v))
        for r in rows:
            ids = [TAGS.index(t) for t in r["tags"]]
            start[ids[0]] += 1
            for a, b in zip(ids, ids[1:]):
                trans[a, b] += 1
            for tag, tok in zip(ids, r["tokens"]):
                emit[tag, self.vocab.get(_norm(tok), 0)] += 1
        start += self.k
        trans += self.k
        emit += self.k
        # I-X may only follow B-X or I-X
        for j, tag in enumerate(TAGS):
            if tag.startswith("I-"):
                start[j] = 0
                for i, prev in enumerate(TAGS):
                    if prev[2:] != tag[2:]:
                        trans[i, j] = 0
        with np.errstate(divide="ignore"):
            self.start = np.log(start / start.sum())
            self.trans = np.log(trans / trans.sum(axis=1, keepdims=True))
            self.emit = np.log(emit / emit.sum(axis=1, keepdims=True))
        return self

    def predict(self, tokens):
        if not tokens:
            return []
        obs = [self.vocab.get(_norm(t), 0) for t in tokens]
        score = self.start + self.emit[:, obs[0]]
        back = []
        for o in obs[1:]:
            step = score[:, None] + self.trans
            back.append(step.argmax(axis=0))
            score = step.max(axis=0) + self.emit[:, o]
        path = [int(score.argmax())]
        for pointers in reversed(back):
            path.append(int(pointers[path[-1]]))
        return [TAGS[i] for i in reversed(path)]
