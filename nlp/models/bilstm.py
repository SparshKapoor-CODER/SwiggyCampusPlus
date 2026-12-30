"""Model 3: BiLSTM-CRF on word2vec + BPE embeddings. Flags switch parts off for ablation."""
import io
import random

import sentencepiece as spm
import torch
from gensim.models import Word2Vec
from torch import nn
from torch.nn.utils.rnn import pack_padded_sequence, pad_packed_sequence, pad_sequence
from torchcrf import CRF as CRFLayer
from tqdm import tqdm

from models.hmm import TAGS

DIM, HIDDEN, SEED = 64, 128, 42
PAD, UNK = 0, 1


def _norm(token):
    return "<num>" if token.isdigit() else token.lower()


class _Net(nn.Module):
    def __init__(self, n_words, n_pieces, use_crf, use_bpe):
        super().__init__()
        self.words = nn.Embedding(n_words, DIM, padding_idx=PAD)
        self.pieces = nn.Embedding(n_pieces, DIM, padding_idx=PAD) if use_bpe else None
        self.lstm = nn.LSTM(DIM * (2 if use_bpe else 1), HIDDEN, batch_first=True, bidirectional=True)
        self.drop = nn.Dropout(0.3)
        self.out = nn.Linear(2 * HIDDEN, len(TAGS))
        self.crf = CRFLayer(len(TAGS), batch_first=True) if use_crf else None

    def forward(self, words, pieces, lengths):
        x = self.words(words)
        if self.pieces is not None:
            # mean of the BPE pieces of each word
            count = (pieces != PAD).sum(-1, keepdim=True).clamp(min=1)
            x = torch.cat([x, self.pieces(pieces).sum(-2) / count], dim=-1)
        packed = pack_padded_sequence(self.drop(x), lengths, batch_first=True, enforce_sorted=False)
        hidden, _ = pad_packed_sequence(self.lstm(packed)[0], batch_first=True)
        return self.out(self.drop(hidden))


class BiLSTMCRF:
    def __init__(self, use_crf=True, use_bpe=True, use_word2vec=True, epochs=8):
        self.flags = {"use_crf": use_crf, "use_bpe": use_bpe, "use_word2vec": use_word2vec}
        self.epochs = epochs

    def _split(self, word):
        return self.sp.encode(word, out_type=str) if self.sp else []

    def _encode(self, tokens):
        words = [_norm(t) for t in tokens]
        ids = torch.tensor([self.word_ids.get(w, UNK) for w in words])
        pieces = [[self.piece_ids.get(p, UNK) for p in self._split(w)][:8] for w in words]
        return ids, torch.tensor([p + [PAD] * (8 - len(p)) for p in pieces])

    def _vectors(self, sentences, table, layer):
        w2v = Word2Vec(sentences, vector_size=DIM, window=3, min_count=1, sg=1, epochs=10,
                       seed=SEED, workers=1)
        with torch.no_grad():
            for key, i in table.items():
                if key in w2v.wv:
                    layer.weight[i] = torch.tensor(w2v.wv[key].copy())

    def fit(self, rows):
        random.seed(SEED)
        torch.manual_seed(SEED)
        sentences = [[_norm(t) for t in r["tokens"]] for r in rows]
        self.sp, self.spm_bytes = None, None
        if self.flags["use_bpe"]:
            buffer = io.BytesIO()
            spm.SentencePieceTrainer.train(
                sentence_iterator=(" ".join(s) for s in sentences), model_writer=buffer,
                model_type="bpe", vocab_size=300, hard_vocab_limit=False,
                user_defined_symbols=["<num>"], minloglevel=2)
            self.spm_bytes = buffer.getvalue()
            self.sp = spm.SentencePieceProcessor(model_proto=self.spm_bytes)
        piece_sentences = [[p for w in s for p in self._split(w)] for s in sentences]
        self.word_ids = {w: i + 2 for i, w in enumerate(sorted({w for s in sentences for w in s}))}
        self.piece_ids = {p: i + 2 for i, p in enumerate(sorted({p for s in piece_sentences for p in s}))}
        self.net = _Net(len(self.word_ids) + 2, len(self.piece_ids) + 2,
                        self.flags["use_crf"], self.flags["use_bpe"])
        if self.flags["use_word2vec"]:
            self._vectors(sentences, self.word_ids, self.net.words)
            if self.sp:
                self._vectors(piece_sentences, self.piece_ids, self.net.pieces)

        data = [(*self._encode(r["tokens"]), torch.tensor([TAGS.index(t) for t in r["tags"]])) for r in rows]
        optimiser = torch.optim.Adam(self.net.parameters(), lr=0.005)
        self.net.train()
        bar = tqdm(total=self.epochs * ((len(data) + 63) // 64), desc="  BiLSTM batches", leave=False)
        for epoch in range(self.epochs):
            random.shuffle(data)
            for start in range(0, len(data), 64):
                words, pieces, tags = zip(*data[start:start + 64])
                lengths = torch.tensor([len(w) for w in words])
                words, pieces, tags = (pad_sequence(x, batch_first=True) for x in (words, pieces, tags))
                mask = torch.arange(words.shape[1])[None, :] < lengths[:, None]
                # hide some words so the model learns what to do with unknown ones
                words = words.masked_fill((torch.rand(words.shape) < 0.05) & mask, UNK)
                scores = self.net(words, pieces, lengths)
                if self.net.crf is not None:
                    loss = -self.net.crf(scores, tags, mask=mask, reduction="token_mean")
                else:
                    loss = nn.functional.cross_entropy(scores[mask], tags[mask])
                optimiser.zero_grad()
                loss.backward()
                nn.utils.clip_grad_norm_(self.net.parameters(), 5.0)
                optimiser.step()
                bar.set_postfix(epoch=f"{epoch + 1}/{self.epochs}", loss=f"{loss.item():.3f}")
                bar.update()
        bar.close()
        self.net.eval()
        return self

    def predict(self, tokens):
        if not tokens:
            return []
        words, pieces = self._encode(tokens)
        with torch.no_grad():
            scores = self.net(words[None], pieces[None], torch.tensor([len(tokens)]))
            path = self.net.crf.decode(scores)[0] if self.net.crf is not None else scores[0].argmax(-1).tolist()
        return [TAGS[i] for i in path]

    def save(self, path):
        path.parent.mkdir(parents=True, exist_ok=True)
        torch.save({"flags": self.flags, "words": self.word_ids, "pieces": self.piece_ids,
                    "spm": self.spm_bytes, "state": self.net.state_dict()}, path)

    @classmethod
    def load(cls, path):
        saved = torch.load(path, map_location="cpu", weights_only=True)
        model = cls(**saved["flags"])
        model.word_ids, model.piece_ids = saved["words"], saved["pieces"]
        model.sp = spm.SentencePieceProcessor(model_proto=saved["spm"]) if saved["spm"] else None
        model.net = _Net(len(model.word_ids) + 2, len(model.piece_ids) + 2,
                         model.flags["use_crf"], model.flags["use_bpe"])
        model.net.load_state_dict(saved["state"])
        model.net.eval()
        return model
