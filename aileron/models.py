from typing import Literal

from pydantic import BaseModel, Field


class QueryRequest(BaseModel):
    question: str = Field(min_length=3, max_length=4000)
    scenario_id: str | None = None
    defect_context: str | None = Field(default=None, max_length=4000)
    observations: dict[str, str | bool | None] = Field(default_factory=dict)
    aircraft_tail: str = "VJC123"
    station: str = "SGN"
    aircraft_family: str = "A321neo"
    ata_chapter: str | None = None
    include_synthetic: bool = True
    include_public: bool = True
    include_approved: bool = False


class Citation(BaseModel):
    document_id: str
    document_type: str
    title: str
    revision: str | None = None
    section: str | None = None
    page: int | None = None
    source_authority: str
    synthetic: bool
    score: float
    excerpt: str
    aircraft_effectivity: str | None = None
    why_applicable: str | None = None
    decision_gate: str | None = None


class RevisionConflict(BaseModel):
    reference: str
    historical_revision: str
    current_revision: str
    found_in: str
    change_summary: str
    resolution: str


class Assessment(BaseModel):
    mode: Literal["retrieval_only", "claude_grounded"]
    answer: str
    citations: list[Citation]
    unresolved_questions: list[str]
    safety_notice: str
    known_facts: list[str] = Field(default_factory=list)
    required_checks: list[str] = Field(default_factory=list)
    blocking_conditions: list[str] = Field(default_factory=list)
    retrieval_trace: list[str] = Field(default_factory=list)
    revision_conflicts: list[RevisionConflict] = Field(default_factory=list)
    completeness: int = Field(default=0, ge=0, le=100)
    decision_status: Literal["blocked", "ready_for_engineer_review", "insufficient_evidence"] = "blocked"
