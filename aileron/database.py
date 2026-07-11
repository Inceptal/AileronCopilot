from __future__ import annotations

import json
from contextlib import contextmanager
from typing import Iterator

import psycopg
from pgvector.psycopg import register_vector

from .config import Settings


@contextmanager
def connection(settings: Settings) -> Iterator[psycopg.Connection]:
    with psycopg.connect(settings.database_url) as conn:
        register_vector(conn)
        yield conn


SCHEMA = """
CREATE EXTENSION IF NOT EXISTS vector;

CREATE TABLE IF NOT EXISTS documents (
    id BIGSERIAL PRIMARY KEY,
    document_id TEXT NOT NULL UNIQUE,
    document_type TEXT NOT NULL,
    title TEXT NOT NULL,
    revision TEXT,
    aircraft_family TEXT NOT NULL,
    aircraft_effectivity TEXT,
    ata_chapter TEXT,
    source_authority TEXT NOT NULL,
    synthetic BOOLEAN NOT NULL DEFAULT FALSE,
    source_notice TEXT NOT NULL,
    metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS document_chunks (
    id BIGSERIAL PRIMARY KEY,
    document_id BIGINT NOT NULL REFERENCES documents(id) ON DELETE CASCADE,
    chunk_index INTEGER NOT NULL,
    section TEXT,
    page INTEGER,
    content TEXT NOT NULL,
    content_tsv TSVECTOR GENERATED ALWAYS AS (to_tsvector('english', content)) STORED,
    embedding VECTOR(1024) NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE(document_id, chunk_index)
);

CREATE INDEX IF NOT EXISTS document_chunks_tsv_idx ON document_chunks USING GIN(content_tsv);
CREATE INDEX IF NOT EXISTS document_chunks_embedding_idx
ON document_chunks USING hnsw (embedding vector_cosine_ops);

CREATE TABLE IF NOT EXISTS retrieval_audit (
    id BIGSERIAL PRIMARY KEY,
    query TEXT NOT NULL,
    filters JSONB NOT NULL,
    citation_document_ids JSONB NOT NULL,
    mode TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
"""


def initialize_database(settings: Settings) -> None:
    # The first connection cannot register the vector adapter because a new Azure
    # database has no vector type until this statement succeeds.
    with psycopg.connect(settings.database_url) as conn:
        conn.execute(SCHEMA)
        conn.commit()


def upsert_document(
    settings: Settings,
    record: dict,
    chunks: list[tuple[str, str | None]],
    embeddings: list[list[float]],
) -> None:
    if len(chunks) != len(embeddings):
        raise ValueError("Every chunk requires one embedding")
    with connection(settings) as conn:
        with conn.cursor() as cur:
            cur.execute(
                """
                INSERT INTO documents (
                    document_id, document_type, title, revision, aircraft_family,
                    aircraft_effectivity, ata_chapter, source_authority, synthetic,
                    source_notice, metadata
                ) VALUES (%(document_id)s, %(document_type)s, %(title)s, %(revision)s,
                    %(aircraft_family)s, %(aircraft_effectivity)s, %(ata_chapter)s,
                    %(source_authority)s, %(synthetic)s, %(source_notice)s, %(metadata)s)
                ON CONFLICT (document_id) DO UPDATE SET
                    document_type = EXCLUDED.document_type,
                    title = EXCLUDED.title,
                    revision = EXCLUDED.revision,
                    aircraft_family = EXCLUDED.aircraft_family,
                    aircraft_effectivity = EXCLUDED.aircraft_effectivity,
                    ata_chapter = EXCLUDED.ata_chapter,
                    source_authority = EXCLUDED.source_authority,
                    synthetic = EXCLUDED.synthetic,
                    source_notice = EXCLUDED.source_notice,
                    metadata = EXCLUDED.metadata
                RETURNING id
                """,
                {
                    "document_id": record["document_id"],
                    "document_type": record["document_type"],
                    "title": record["title"],
                    "revision": record.get("revision"),
                    "aircraft_family": record.get("aircraft_family", "A321neo"),
                    "aircraft_effectivity": record.get("aircraft_effectivity"),
                    "ata_chapter": record.get("ata_chapter"),
                    "source_authority": record.get("authority", "public"),
                    "synthetic": record.get("synthetic", False),
                    "source_notice": record.get("source_notice", ""),
                    "metadata": json.dumps(record),
                },
            )
            database_document_id = cur.fetchone()[0]
            cur.execute("DELETE FROM document_chunks WHERE document_id = %s", (database_document_id,))
            cur.executemany(
                """
                INSERT INTO document_chunks (document_id, chunk_index, section, content, embedding)
                VALUES (%s, %s, %s, %s, %s)
                """,
                [
                    (database_document_id, index, section, content, embedding)
                    for index, ((content, section), embedding) in enumerate(zip(chunks, embeddings))
                ],
            )
        conn.commit()
