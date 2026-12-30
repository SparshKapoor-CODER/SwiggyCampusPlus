"""Tokeniser shared by generation, labelling and serving (docs/annotation-guide.md)."""
import re

_TOKEN = re.compile(r"ab1|[^\W\d_]+(?:['’\-][^\W\d_]+)*|\d+|\S", re.IGNORECASE)


def tokenize(text):
    return _TOKEN.findall(text)
