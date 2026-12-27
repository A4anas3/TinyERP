"""Coaching knowledge base: Markdown in `knowledge/coaching/`, searched through Qdrant.

It holds general guidance only. Records about people, vehicles and money stay in the ERP.
"""

from __future__ import annotations

import logging
import os
import re
from contextlib import asynccontextmanager
from dataclasses import dataclass
from pathlib import Path
from typing import Any, AsyncIterator, Dict, Iterable, List, Optional
from uuid import NAMESPACE_URL, uuid4, uuid5

import yaml
from qdrant_client import AsyncQdrantClient, models

from tinyerp.rag.embeddings import LOCAL, EmbeddingError, configured_model, embed

logger = logging.getLogger(__name__)

KNOWLEDGE_DIR = Path(__file__).resolve().parents[2] / "knowledge" / "coaching"
MAX_CHUNK_CHARS = 1200
MAX_RESULTS = 8
# Most unrelated questions score below this with the local embedder. Model scores are not comparable, so they get no cut-off.
LOCAL_MIN_SCORE = 0.09


class KnowledgeError(Exception):
    """The knowledge base cannot answer now. The message is safe to show."""


@dataclass(frozen=True)
class Chunk:
    doc_id: str
    title: str
    section: str
    part: int
    text: str
    audience: List[str]
    updated: str

    @property
    def id(self) -> str:
        return str(uuid5(NAMESPACE_URL, f"tinyai-coaching/{self.doc_id}/{self.section}/{self.part}"))

    @property
    def embedding_text(self) -> str:
        # The heading says what the passage is about, so it counts twice.
        return f"{self.title}\n{self.section}\n{self.section}\n{self.text}"

    def payload(self, embedder: str, ingest_id: str) -> Dict[str, Any]:
        return {
            "doc_id": self.doc_id, "title": self.title, "section": self.section, "text": self.text,
            "audience": self.audience, "updated": self.updated, "embedder": embedder, "ingest_id": ingest_id,
        }


def collection_name() -> str:
    return os.getenv("COACHING_COLLECTION") or "tinyai_coaching"


@asynccontextmanager
async def open_client() -> AsyncIterator[AsyncQdrantClient]:
    client = AsyncQdrantClient(
        url=os.getenv("QDRANT_URL") or "http://127.0.0.1:6335",
        api_key=os.getenv("QDRANT_API_KEY") or None,
        timeout=10,
        check_compatibility=False,
    )
    try:
        yield client
    finally:
        await client.close()


def _split(text: str) -> List[str]:
    """Keep a section whole when it fits, otherwise pack whole paragraphs."""
    parts: List[str] = []
    for paragraph in re.split(r"\n\s*\n", text.strip()):
        if parts and len(parts[-1]) + len(paragraph) + 2 <= MAX_CHUNK_CHARS:
            parts[-1] += f"\n\n{paragraph}"
        else:
            parts.append(paragraph)
    return parts


def load_chunks(folder: Path = KNOWLEDGE_DIR) -> List[Chunk]:
    """One chunk per `##` section of every document."""
    chunks: List[Chunk] = []
    for path in sorted(folder.glob("*.md")):
        _, header, body = path.read_text(encoding="utf-8").split("---\n", 2)
        meta = yaml.safe_load(header)
        for block in re.split(r"^## ", body, flags=re.MULTILINE)[1:]:
            section, _, text = block.partition("\n")
            chunks += [
                Chunk(path.stem, meta["title"], section.strip(), part, piece,
                      [str(role).lower() for role in meta["audience"]], str(meta["updated"]))
                for part, piece in enumerate(_split(text))
            ]
    return chunks


async def _embed_documents(texts: List[str], embedder: str) -> tuple[str, List[List[float]]]:
    """`auto` uses the LiteLLM model and falls back to the local embedder."""
    model = configured_model() if embedder == "auto" else embedder
    if model not in ("local", LOCAL):
        try:
            return model, await embed(texts, model)
        except EmbeddingError as exc:
            if embedder != "auto":
                raise KnowledgeError(str(exc)) from exc
            logger.warning("%s Using the local embedder.", exc)
    return LOCAL, await embed(texts, LOCAL)


async def ingest(embedder: str = "auto", folder: Path = KNOWLEDGE_DIR) -> Dict[str, Any]:
    """Load every document into Qdrant. Safe to repeat: changed sections are replaced and removed ones deleted."""
    chunks = load_chunks(folder)
    if not chunks:
        raise KnowledgeError(f"No documents found in {folder}.")
    used, vectors = await _embed_documents([chunk.embedding_text for chunk in chunks], embedder)
    name, ingest_id, size = collection_name(), uuid4().hex, len(vectors[0])
    async with open_client() as client:
        if await client.collection_exists(name):
            info = await client.get_collection(name)
            # Vectors of two embedders cannot be mixed in one collection.
            if info.config.params.vectors.size != size or await _collection_embedder(client) not in (None, used):
                await client.delete_collection(name)
        if not await client.collection_exists(name):
            await client.create_collection(
                name, vectors_config=models.VectorParams(size=size, distance=models.Distance.COSINE)
            )
        await client.upsert(name, wait=True, points=[
            models.PointStruct(id=chunk.id, vector=vector, payload=chunk.payload(used, ingest_id))
            for chunk, vector in zip(chunks, vectors)
        ])
        await client.delete(name, wait=True, points_selector=models.FilterSelector(filter=models.Filter(
            must_not=[models.FieldCondition(key="ingest_id", match=models.MatchValue(value=ingest_id))]
        )))
        stored = (await client.count(name, exact=True)).count
    return {"collection": name, "embedder": used, "dimensions": size,
            "documents": len({chunk.doc_id for chunk in chunks}), "chunks": stored}


async def _collection_embedder(client: AsyncQdrantClient) -> Optional[str]:
    points, _ = await client.scroll(collection_name(), limit=1, with_payload=["embedder"])
    return points[0].payload["embedder"] if points else None


async def search(query: str, roles: Iterable[str], limit: int = 4) -> List[Dict[str, Any]]:
    """Best passages the caller's roles may read, each with a citation."""
    try:
        async with open_client() as client:
            # Questions must use the embedder the documents were stored with.
            embedder = await _collection_embedder(client)
            if embedder is None:
                raise KnowledgeError("The coaching knowledge base is empty.")
            [vector] = await embed([query], embedder)
            if not any(vector):
                return []
            found = await client.query_points(
                collection_name(),
                query=vector,
                query_filter=models.Filter(must=[
                    models.FieldCondition(key="audience", match=models.MatchAny(any=sorted(roles)))
                ]),
                limit=max(1, min(limit, MAX_RESULTS)),
                score_threshold=LOCAL_MIN_SCORE if embedder == LOCAL else None,
                with_payload=True,
            )
    except KnowledgeError:
        raise
    except EmbeddingError as exc:
        logger.warning("[Knowledge] %s", exc)
        raise KnowledgeError("The coaching knowledge base cannot be searched now.") from exc
    except Exception as exc:  # the client raises several unrelated types when Qdrant is down or not loaded
        logger.warning("[Knowledge] Qdrant search failed (%s).", type(exc).__name__)
        raise KnowledgeError("The coaching knowledge base is not available now.") from exc
    return [
        {
            "ref": number,
            "citation": f"{point.payload['title']} › {point.payload['section']}",
            "document": f"{point.payload['doc_id']}.md",
            "updated": point.payload["updated"],
            "score": round(point.score, 3),
            "text": point.payload["text"],
        }
        for number, point in enumerate(found.points, start=1)
    ]
