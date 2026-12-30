import sys
import tempfile
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from fastapi.testclient import TestClient  # noqa: E402

from generate import build  # noqa: E402
from models.bilstm import BiLSTMCRF  # noqa: E402
from normalise import Normaliser  # noqa: E402
from serve import create_app  # noqa: E402
from text import tokenize  # noqa: E402


class ServeTest(unittest.TestCase):
    def test_query_is_structured(self):
        tokens = tokenize("2 samosa aur ek chai")
        query = Normaliser().query(tokens, ["B-QTY", "B-DISH", "O", "B-QTY", "B-DISH"])
        self.assertEqual(query["items"], [{"name": "samosa", "qty": 2}, {"name": "masala chai", "qty": 1}])

    def test_connector_inside_a_name_is_dropped(self):
        query = Normaliser().query(["bistro", "ki", "coffee"], ["B-REST", "B-DISH", "I-DISH"])
        self.assertEqual(query["items"], [{"name": "coffee", "qty": 1}])

    def test_unknown_name_is_not_guessed(self):
        query = Normaliser().query(["biryani"], ["B-DISH"])
        self.assertEqual((query["items"], query["unmatched"]), ([], ["biryani"]))

    def test_saved_model_gives_the_same_tags(self):
        model = BiLSTMCRF(epochs=1).fit(build(500, 100)[0])
        tokens = tokenize("bistro ka veg burger")
        with tempfile.TemporaryDirectory() as folder:
            path = Path(folder) / "m.pt"
            model.save(path)
            self.assertEqual(BiLSTMCRF.load(path).predict(tokens), model.predict(tokens))
            body = TestClient(create_app(path)).post("/tag", json={"text": "bistro ka veg burger"}).json()
        self.assertEqual(body["model"], "bilstm-crf")
        self.assertEqual(len(body["tags"]), 4)

    def test_long_text_is_refused(self):
        client = TestClient(create_app(Path("missing.pt")))
        self.assertEqual(client.post("/tag", json={"text": "a" * 201}).status_code, 422)


if __name__ == "__main__":
    unittest.main()
