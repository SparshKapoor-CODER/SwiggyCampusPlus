import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from generate import build  # noqa: E402
from text import tokenize  # noqa: E402


class GenerateTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.train, cls.dev, cls.held = build(500, 100)

    def test_tags_and_tokens_align(self):
        for row in self.train + self.dev:
            self.assertEqual(len(row["tokens"]), len(row["tags"]))
            self.assertEqual(tokenize(" ".join(row["tokens"])), row["tokens"])
            prev = "O"
            for tag in row["tags"]:
                if tag.startswith("I-"):
                    self.assertEqual(prev[2:], tag[2:])
                prev = tag

    def test_seed_is_fixed(self):
        self.assertEqual(build(500, 100), (self.train, self.dev, self.held))

    def test_no_query_in_both_splits(self):
        train = {" ".join(r["tokens"]) for r in self.train}
        self.assertFalse(train & {" ".join(r["tokens"]) for r in self.dev})


if __name__ == "__main__":
    unittest.main()
