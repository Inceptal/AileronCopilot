from __future__ import annotations

from .config import Settings
from .database import connection
from .embeddings import Embedder
from .models import Citation, QueryRequest


def retrieve(settings: Settings, embedder: Embedder, request: QueryRequest) -> list[Citation]:
    query_embedding = embedder.embed(request.question)
    authority_filters = []
    if request.include_synthetic:
        authority_filters.extend(["Simulation only", "Pilot demonstration corpus"])
    if request.include_public:
        authority_filters.extend(["public", "Public", "public regulatory source"])
    if request.include_approved:
        authority_filters.append("approved")

    conditions = ["d.aircraft_family ILIKE %s"]
    filters: list[object] = [f"%{request.aircraft_family.replace('neo', '%')}%"]
    if request.ata_chapter:
        conditions.append("d.ata_chapter = %s")
        filters.append(request.ata_chapter)
    if authority_filters:
        conditions.append("d.source_authority = ANY(%s)")
        filters.append(authority_filters)

    where_clause = " AND ".join(conditions)
    sql = f"""
    WITH keyword AS (
        SELECT c.id, ts_rank_cd(c.content_tsv, websearch_to_tsquery('english', %s)) AS keyword_score
        FROM document_chunks c
        JOIN documents d ON d.id = c.document_id
        WHERE {where_clause} AND c.content_tsv @@ websearch_to_tsquery('english', %s)
        ORDER BY keyword_score DESC
        LIMIT 30
    ), semantic AS (
        SELECT c.id, 1 - (c.embedding <=> %s::vector) AS semantic_score
        FROM document_chunks c
        JOIN documents d ON d.id = c.document_id
        WHERE {where_clause}
        ORDER BY c.embedding <=> %s::vector
        LIMIT 30
    ), fused AS (
        SELECT id, SUM(score) AS score FROM (
            SELECT id, 1.0 / (60 + row_number() OVER (ORDER BY keyword_score DESC)) AS score FROM keyword
            UNION ALL
            SELECT id, 1.0 / (60 + row_number() OVER (ORDER BY semantic_score DESC)) AS score FROM semantic
        ) rankings GROUP BY id
    )
    SELECT d.document_id, d.document_type, d.title, d.revision, c.section, c.page,
           d.source_authority, d.synthetic, fused.score, c.content, d.aircraft_effectivity
    FROM fused
    JOIN document_chunks c ON c.id = fused.id
    JOIN documents d ON d.id = c.document_id
    ORDER BY fused.score DESC
    LIMIT %s
    """
    parameters = [
        request.question,
        *filters,
        request.question,
        query_embedding,
        *filters,
        query_embedding,
        settings.top_k,
    ]
    with connection(settings) as conn:
        rows = conn.execute(sql, parameters).fetchall()
    return [
        Citation(
            document_id=row[0],
            document_type=row[1],
            title=row[2],
            revision=row[3],
            section=row[4],
            page=row[5],
            source_authority=row[6],
            synthetic=row[7],
            score=float(row[8]),
            excerpt=row[9][:800],
            aircraft_effectivity=row[10],
        )
        for row in rows
    ]
