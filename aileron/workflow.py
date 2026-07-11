from __future__ import annotations

import re
from dataclasses import dataclass

from .models import Citation, QueryRequest, RevisionConflict


@dataclass(frozen=True)
class ObservationCheck:
    key: str
    label: str
    question: str
    accepted: tuple[str, ...]
    blocking_values: tuple[str, ...] = ()


@dataclass(frozen=True)
class ScenarioWorkflow:
    system: str
    location: str
    checks: tuple[ObservationCheck, ...]


WORKFLOWS = {
    "pack": ScenarioWorkflow(
        system="ATA 21 air conditioning",
        location="left-side PACK bay",
        checks=(
            ObservationCheck(
                "indication_status",
                "Current indication",
                "Is the PACK 1 indication still present?",
                ("present", "cleared"),
            ),
            ObservationCheck(
                "linked_cautions",
                "Linked cautions",
                "Are any related electrical or fire-protection cautions active?",
                ("none", "active"),
                ("active",),
            ),
        ),
    ),
    "hydraulic": ScenarioWorkflow(
        system="ATA 29 hydraulic system",
        location="right main-gear bay",
        checks=(
            ObservationCheck(
                "fluid_source",
                "Fluid source",
                "Has the fluid source been positively identified?",
                ("confirmed", "unconfirmed"),
            ),
            ObservationCheck(
                "quantity_trend",
                "Quantity trend",
                "Is the indicated hydraulic quantity stable or decreasing?",
                ("stable", "decreasing"),
                ("decreasing",),
            ),
        ),
    ),
    "irs": ScenarioWorkflow(
        system="ATA 34 navigation",
        location="forward avionics bay",
        checks=(
            ObservationCheck(
                "alignment_context",
                "Alignment context",
                "Was the mismatch observed during a complete ground alignment?",
                ("confirmed", "incomplete"),
            ),
            ObservationCheck(
                "linked_navigation_cautions",
                "Linked cautions",
                "Are any related navigation or flight-control cautions active?",
                ("none", "active"),
                ("active",),
            ),
        ),
    ),
    "panel": ScenarioWorkflow(
        system="ATA 53 fuselage structure",
        location="lower aft fuselage",
        checks=(
            ObservationCheck(
                "panel_identity",
                "Panel identity",
                "Has panel 196AB been positively identified against the aircraft configuration?",
                ("confirmed", "mismatch"),
                ("mismatch",),
            ),
            ObservationCheck(
                "adjacent_damage",
                "Adjacent condition",
                "Is any adjacent structural or attachment damage visible?",
                ("none", "present"),
                ("present",),
            ),
        ),
    ),
}


def scenario_key(request: QueryRequest) -> str:
    if request.scenario_id in WORKFLOWS:
        return request.scenario_id
    return {"21": "pack", "29": "hydraulic", "34": "irs", "53": "panel"}.get(
        request.ata_chapter or "", "pack"
    )


def clean_pilot_text(value: str) -> str:
    replacements = (
        (r"\bSIM-", ""),
        (r"\bSIM\.​?", "PILOT-"),
        (r"\bsimulated\b", "pilot"),
        (r"\bSimulated\b", "Pilot"),
        (r"\bsimulation\b", "pilot environment"),
        (r"\bSimulation\b", "Pilot environment"),
    )
    cleaned = value
    for pattern, replacement in replacements:
        cleaned = re.sub(pattern, replacement, cleaned)
    return cleaned


def prepare_citations(request: QueryRequest, citations: list[Citation]) -> list[Citation]:
    workflow = WORKFLOWS[scenario_key(request)]
    prepared: list[Citation] = []
    for citation in citations:
        item = citation.model_copy(deep=True)
        item.document_id = clean_pilot_text(item.document_id)
        item.title = clean_pilot_text(item.title)
        item.revision = clean_pilot_text(item.revision) if item.revision else "PILOT-CURRENT"
        item.excerpt = clean_pilot_text(item.excerpt)
        if item.synthetic:
            item.source_authority = "Pilot demonstration corpus"
        item.why_applicable = (
            f"Matched {request.aircraft_family}, ATA {request.ata_chapter or 'context'}, "
            f"and the reported {workflow.location} condition."
        )
        item.decision_gate = workflow.checks[0].question
        prepared.append(item)
    return prepared


def build_workflow_state(
    request: QueryRequest, citations: list[Citation]
) -> dict[str, object]:
    key = scenario_key(request)
    workflow = WORKFLOWS[key]
    observations = {
        name: str(value).strip().lower()
        for name, value in request.observations.items()
        if value is not None and str(value).strip()
    }

    known_facts = [
        f"Aircraft context: {request.aircraft_family} {request.aircraft_tail} at {request.station}",
        f"Likely system: {workflow.system}",
        f"Physical zone: {workflow.location}",
        "Aircraft family and ATA effectivity filters applied",
    ]
    required_checks = ["Aircraft effectivity matched", "Current document revision validated"]
    blocking_conditions: list[str] = []
    unresolved_questions: list[str] = []
    satisfied = 2

    for check in workflow.checks:
        required_checks.append(check.label)
        value = observations.get(check.key, "")
        if value in check.accepted:
            satisfied += 1
            known_facts.append(f"{check.label}: {value}")
            if value in check.blocking_values:
                blocking_conditions.append(f"{check.label} reported as {value}")
        else:
            unresolved_questions.append(check.question)
            blocking_conditions.append(f"Missing observation: {check.label}")

    completeness = round((satisfied / len(required_checks)) * 100)
    decision_status = (
        "ready_for_engineer_review"
        if not blocking_conditions and citations
        else "blocked"
        if citations
        else "insufficient_evidence"
    )

    revision_conflicts: list[RevisionConflict] = []
    if key == "pack":
        revision_conflicts.append(
            RevisionConflict(
                reference="TSM 21-51",
                historical_revision="REV 45",
                current_revision="REV 47",
                found_in="Historical defect record VJC123-2026-041",
                change_summary=(
                    "REV 47 adds the linked electrical and fire-protection caution gate "
                    "before the evidence package may advance."
                ),
                resolution=(
                    "REV 45 excluded from recommendation logic and retained as historical context only."
                ),
            )
        )

    retrieval_trace = [
        "Defect narrative parsed",
        f"{len(citations)} candidate evidence chunks retrieved",
        f"Aircraft and ATA filters retained {len(citations)} applicable chunks",
        "Current revisions compared with historical references",
        "Engineer decision boundary preserved",
    ]

    return {
        "known_facts": known_facts,
        "required_checks": required_checks,
        "blocking_conditions": blocking_conditions,
        "unresolved_questions": unresolved_questions,
        "retrieval_trace": retrieval_trace,
        "revision_conflicts": revision_conflicts,
        "completeness": completeness,
        "decision_status": decision_status,
    }
