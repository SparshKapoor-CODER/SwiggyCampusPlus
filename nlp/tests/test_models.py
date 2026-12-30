import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from generate import build  # noqa: E402
from models.crf import CRF  # noqa: E402
from models.gazetteer import Gazetteer  # noqa: E402
from models.hmm import HMM  # noqa: E402
from text import tokenize  # noqa: E402


class ModelTest(unittest.TestCase):
    def test_gazetteer(self):
        model = Gazetteer()
        self.assertEqual(model.predict(tokenize("2 samosa aur ek chai")),
                         ["B-QTY", "B-DISH", "O", "B-QTY", "B-DISH"])
        self.assertEqual(model.predict(tokenize("100 ke andar kuch veg near ab1")),
                         ["B-PRICE", "I-PRICE", "I-PRICE", "O", "B-DIET", "O", "B-REST"])

    def test_hmm_gives_valid_bio(self):
        model = HMM().fit(build(500, 100)[0])
        tags = model.predict(tokenize("bistro ka veg burger zzz"))
        self.assertEqual(len(tags), 5)
        for prev, tag in zip(["O"] + tags, tags):
            if tag.startswith("I-"):
                self.assertEqual(prev[2:], tag[2:])

    def test_crf_tags_every_token(self):
        model = CRF().fit(build(500, 100)[0])
        self.assertEqual(len(model.predict(tokenize("2 samosa aur ek chai"))), 5)
        self.assertEqual(model.predict([]), [])


if __name__ == "__main__":
    unittest.main()
