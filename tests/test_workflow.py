import unittest

from aileron.models import Citation, QueryRequest
from aileron.workflow import build_workflow_state, prepare_citations


def sample_citation() -> Citation:
    return Citation(
        document_id="SIM-TSM-21-10-001",
        document_type="TSM",
        title="PACK 1 Indication: Simulated Fault-Isolation Logic",
        revision="SIM-1.0",
        section="Decision Gates",
        source_authority="Simulation only",
        synthetic=True,
        score=0.8,
        excerpt="Check the simulated linked cautions before continuing.",
    )


class WorkflowTests(unittest.TestCase):
    def test_pack_case_starts_blocked_with_two_missing_observations(self):
        request = QueryRequest(question="Assess PACK 1 fault", scenario_id="pack", ata_chapter="21")
        state = build_workflow_state(request, [sample_citation()])
        self.assertEqual(state["decision_status"], "blocked")
        self.assertEqual(state["completeness"], 50)
        self.assertEqual(len(state["unresolved_questions"]), 2)
        self.assertEqual(len(state["revision_conflicts"]), 1)

    def test_pack_case_advances_after_safe_observations(self):
        request = QueryRequest(
            question="Update PACK case",
            scenario_id="pack",
            ata_chapter="21",
            observations={"indication_status": "present", "linked_cautions": "none"},
        )
        state = build_workflow_state(request, [sample_citation()])
        self.assertEqual(state["decision_status"], "ready_for_engineer_review")
        self.assertEqual(state["completeness"], 100)
        self.assertEqual(state["blocking_conditions"], [])

    def test_presentation_keeps_demo_authority_visible_without_sim_labels(self):
        request = QueryRequest(question="Assess PACK 1 fault", scenario_id="pack", ata_chapter="21")
        citation = prepare_citations(request, [sample_citation()])[0]
        self.assertEqual(citation.document_id, "TSM-21-10-001")
        self.assertEqual(citation.source_authority, "Pilot demonstration corpus")
        self.assertNotIn("simulated", citation.excerpt.lower())


if __name__ == "__main__":
    unittest.main()
