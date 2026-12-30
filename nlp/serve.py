"""Tagging service. Run from the repo root: python nlp/serve.py  (needs nlp/evaluate.py run once)."""
import os
from pathlib import Path

import uvicorn
from fastapi import FastAPI
from pydantic import BaseModel, Field

from models.bilstm import BiLSTMCRF
from models.gazetteer import Gazetteer
from normalise import Normaliser
from text import tokenize

SAVED = Path(__file__).resolve().parent / "models" / "saved" / "bilstm_crf.pt"


class Query(BaseModel):
    text: str = Field(min_length=1, max_length=200)


def create_app(model_path=SAVED, tagger=None):
    # TAGGER=gazetteer runs the rule matcher instead of the neural model
    tagger = tagger or os.environ.get("TAGGER", "bilstm")
    if tagger == "bilstm" and model_path.exists():
        model, name = BiLSTMCRF.load(model_path), "bilstm-crf"
    else:
        model, name = Gazetteer(), "gazetteer"
    normaliser = Normaliser()
    app = FastAPI()

    @app.post("/tag")
    def tag(query: Query):
        tokens = tokenize(query.text)
        tags = model.predict(tokens)
        return {"tokens": tokens, "tags": tags, "query": normaliser.query(tokens, tags), "model": name}

    return app


if __name__ == "__main__":
    # local only; query text is not logged
    uvicorn.run(create_app(), host="127.0.0.1", port=8000)
