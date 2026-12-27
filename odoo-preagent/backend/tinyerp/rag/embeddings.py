"""Text embeddings: the LiteLLM proxy when it is available, otherwise a local hashing embedder."""

from __future__ import annotations

import math
import os
import re
from collections import Counter
from typing import List
from zlib import crc32

import httpx

LOCAL = "local-hash-v1"
LOCAL_DIM = 4096
DEFAULT_MODEL = "gemini-embedding-001"
BATCH = 50

_STOPWORDS = frozenset(
    "a about after all an and any are as at be before by can do does for from get give has have how i if in into is it "
    "its me my need no not of on or our should so that the their them then there they this to up us was we what when "
    "where which who will with you your tell explain please".split()
)
# In almost every section, so they say little about which one is meant.
_COMMON = frozenset({"learner", "lesson", "car", "driv", "school"})
# Words staff use -> the words the documents use.
_SYNONYMS = {
    "money": "refund fee", "opening": "timing", "closing": "timing", "broke": "breakdown", "charge": "fee", "cost": "price", "license": "licence", "dl": "licence", "ll": "learner licence",
    "bike": "scooter", "teach": "coach", "teaching": "coach", "scared": "nervous", "afraid": "nervous",
    "anxious": "nervous", "stall": "clutch stall", "reschedule": "move", "absent": "no-show",
    "female": "woman", "lady": "woman", "paperwork": "document", "quit": "leave", "slope": "hill",
}


class EmbeddingError(Exception):
    """The embedding model could not be used."""


def _stem(word: str) -> str:
    for suffix in ("ation", "ing", "ies", "ed", "es", "s"):
        if word.endswith(suffix) and len(word) - len(suffix) >= 4:
            word = word[: -len(suffix)]
            break
    if len(word) > 4 and word[-1] == word[-2]:
        word = word[:-1]  # stalling -> stall -> stal, cancelled -> cancel
    return word.rstrip("e") if len(word) > 4 else word


def _words(text: str) -> List[str]:
    words: List[str] = []
    for word in re.findall(r"[^\W_]+", text.lower().replace("'s", "").replace("’s", "")):
        for part in _SYNONYMS.get(word, word).replace("-", " ").split():
            if part not in _STOPWORDS:
                words.append(_stem(part))
    return words


def local_embed(text: str) -> List[float]:
    """Hashed words and word pairs, L2-normalised. Matches shared words, not meaning."""
    words = _words(text)
    counts = Counter([*words, *(f"{a} {b}" for a, b in zip(words, words[1:]))])
    vector = [0.0] * LOCAL_DIM
    for term, count in counts.items():
        digest = crc32(term.encode())
        weight = (0.3 if term in _COMMON else 1.0) * (1 + math.log(count))
        vector[digest % LOCAL_DIM] += weight if digest >> 31 else -weight
    norm = math.sqrt(sum(v * v for v in vector))
    return [v / norm for v in vector] if norm else vector


def configured_model() -> str:
    """Embedding model on the LiteLLM proxy. Set COACHING_EMBEDDING_MODEL=local to never call a provider."""
    return (os.getenv("COACHING_EMBEDDING_MODEL") or DEFAULT_MODEL).strip()


async def embed(texts: List[str], embedder: str) -> List[List[float]]:
    """Embed with `embedder`: LOCAL or a model name on the LiteLLM proxy."""
    if embedder == LOCAL:
        return [local_embed(text) for text in texts]
    base = (os.getenv("LITELLM_PROXY_URL") or "http://127.0.0.1:4001/v1").rstrip("/")
    headers = {"Authorization": f"Bearer {os.getenv('LITELLM_MASTER_KEY', '')}"}
    vectors: List[List[float]] = []
    try:
        async with httpx.AsyncClient(timeout=httpx.Timeout(30, connect=3)) as client:
            for start in range(0, len(texts), BATCH):
                batch = texts[start:start + BATCH]
                response = await client.post(
                    f"{base}/embeddings", headers=headers, json={"model": embedder, "input": batch}
                )
                response.raise_for_status()
                rows = sorted(response.json()["data"], key=lambda row: row["index"])
                if len(rows) != len(batch):
                    raise EmbeddingError("The embedding model returned an incomplete answer.")
                vectors += [row["embedding"] for row in rows]
    except (httpx.HTTPError, ValueError, KeyError, TypeError) as exc:
        raise EmbeddingError(f"Embedding model '{embedder}' is not available ({type(exc).__name__}).") from exc
    return vectors
