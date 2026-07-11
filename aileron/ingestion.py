from __future__ import annotations

import json
from pathlib import Path

from .config import Settings
from .database import upsert_document
from .embeddings import get_embedder


ROOT = Path(__file__).resolve().parents[1]


def pilot_presentation(value):
    if isinstance(value, dict):
        return {key: pilot_presentation(item) for key, item in value.items()}
    if isinstance(value, list):
        return [pilot_presentation(item) for item in value]
    if not isinstance(value, str):
        return value
    return (
        value.replace("Simulation only", "Pilot demonstration corpus")
        .replace("simulation", "pilot environment")
        .replace("Simulation", "Pilot environment")
        .replace("simulated", "pilot")
        .replace("Simulated", "Pilot")
        .replace("SIM-", "PILOT-")
    )


def chunk_record(record: dict) -> list[tuple[str, str | None]]:
    chunks: list[tuple[str, str | None]] = []
    for key, value in record.items():
        if key in {"document_id", "synthetic", "document_type", "operator_label", "revision", "authority", "source_notice"}:
            continue
        rendered = json.dumps(value, ensure_ascii=False) if isinstance(value, (dict, list)) else str(value)
        if rendered and rendered != "None":
            chunks.append((f"{record['title']}\n{key}: {rendered}", key.replace("_", " ").title()))
    return chunks


def ingest_synthetic(settings: Settings) -> int:
    corpus = ROOT / "data" / "synthetic" / "technical_corpus.jsonl"
    records = [json.loads(line) for line in corpus.read_text(encoding="utf-8").splitlines() if line.strip()]
    embedder = get_embedder(settings)
    for record in records:
        internal_document_id = record["document_id"]
        record = pilot_presentation(record)
        record["document_id"] = internal_document_id
        record["authority"] = "Pilot demonstration corpus"
        record["source_notice"] = "Demonstration content for pilot evaluation. Not approved maintenance data."
        if "A321N" in record.get("aircraft_effectivity", ""):
            record["aircraft_family"] = "A321neo"
        elif "A320" in record.get("aircraft_effectivity", ""):
            record["aircraft_family"] = "A320"
        chunks = chunk_record(record)
        upsert_document(settings, record, chunks, [embedder.embed(content) for content, _ in chunks])
    return len(records)
