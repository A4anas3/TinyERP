"""Load `knowledge/coaching/*.md` into Qdrant.

    python -m tinyerp.rag.ingest                       # LiteLLM model, or the local embedder if it is down
    python -m tinyerp.rag.ingest --embedder local      # never call a provider
    python -m tinyerp.rag.ingest --query "refund"      # also show what a search returns
"""

from __future__ import annotations

import argparse
import asyncio
import json
import sys

from dotenv import load_dotenv

from tinyerp.rag.knowledge import KnowledgeError, ingest, search


async def _run(args: argparse.Namespace) -> None:
    print(json.dumps(await ingest(args.embedder)))
    for query in args.query:
        print(f"\n? {query}")
        for hit in await search(query, {"owner"}):
            print(f"  {hit['score']:.3f}  {hit['citation']}")


def main() -> int:
    parser = argparse.ArgumentParser(description="Load the coaching documents into Qdrant.")
    parser.add_argument("--embedder", default="auto", help="auto, local, or a model name on the LiteLLM proxy")
    parser.add_argument("--query", action="append", default=[], help="search after loading (repeatable)")
    args = parser.parse_args()
    load_dotenv()
    try:
        asyncio.run(_run(args))
    except KnowledgeError as exc:
        print(f"Ingest failed: {exc}", file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
