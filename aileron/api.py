from contextlib import asynccontextmanager

from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware

from .claude import answer_with_claude
from .config import get_settings
from .database import connection, initialize_database
from .ingestion import ingest_synthetic
from .embeddings import get_embedder
from .models import Assessment, QueryRequest
from .retrieval import retrieve
from .workflow import build_workflow_state, prepare_citations


@asynccontextmanager
async def lifespan(_: FastAPI):
    settings = get_settings()
    initialize_database(settings)
    if settings.bootstrap_synthetic:
        ingest_synthetic(settings)
    yield


app = FastAPI(title="Aileron Copilot RAG API", version="0.1.0", lifespan=lifespan)
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=False,
    allow_methods=["GET", "POST", "OPTIONS"],
    allow_headers=["*"],
)


@app.get("/health")
def health() -> dict[str, object]:
    settings = get_settings()
    database_status = "unavailable"
    vector_extension = False
    document_count = 0
    chunk_count = 0
    try:
        with connection(settings) as conn:
            database_status = "connected" if conn.execute("SELECT 1").fetchone()[0] == 1 else "unavailable"
            vector_extension = bool(
                conn.execute("SELECT EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'vector')").fetchone()[0]
            )
            document_count = int(conn.execute("SELECT COUNT(*) FROM documents").fetchone()[0])
            chunk_count = int(conn.execute("SELECT COUNT(*) FROM document_chunks").fetchone()[0])
    except Exception:
        database_status = "unavailable"
    return {
        "status": "ok",
        "embedding_provider": settings.embedding_provider,
        "generation_provider": "bedrock_claude" if settings.bedrock_claude_model_id else "retrieval_only",
        "database_status": database_status,
        "vector_extension": vector_extension,
        "document_count": document_count,
        "chunk_count": chunk_count,
    }


@app.post("/v1/assess", response_model=Assessment)
def assess(request: QueryRequest) -> Assessment:
    settings = get_settings()
    try:
        citations = prepare_citations(
            request,
            retrieve(settings, get_embedder(settings), request),
        )
    except Exception as error:
        raise HTTPException(status_code=503, detail=f"Retrieval unavailable: {error}") from error
    if not citations:
        workflow_state = build_workflow_state(request, [])
        return Assessment(
            mode="retrieval_only",
            answer="No evidence matched the selected aircraft, ATA, and source-authority filters.",
            citations=[],
            safety_notice="No operational conclusion can be drawn without approved maintenance data.",
            **workflow_state,
        )
    workflow_state = build_workflow_state(request, citations)
    try:
        generated = answer_with_claude(settings, request.question, citations, workflow_state)
    except Exception:
        generated = None
    return Assessment(
        mode="claude_grounded" if generated else "retrieval_only",
        answer=generated
        or "Evidence retrieved and workflow state calculated. Claude generation is currently unavailable.",
        citations=citations,
        safety_notice=(
            "Pilot demonstration corpus. This result is not a maintenance authorization, "
            "dispatch approval, or release to service."
        ),
        **workflow_state,
    )
