# Aileron Copilot Site Improvement Plan

Last updated: 11 July 2026

Production site: [https://fly.inceptal.ai](https://fly.inceptal.ai)

## Implementation Progress

Local changes completed, not yet deployed:

- [x] Add the Home problem and value statement.
- [x] Add the before and after demo benchmark.
- [x] Require the engineer to press **Run cited assessment**.
- [x] Expose the six orchestrated tool actions and their outputs.
- [x] Add platform health, architecture, and data provenance to Admin.
- [x] Extend the API health contract with database, pgvector, document, and chunk status.
- [ ] Complete visual browser QA at 1920 by 1080.
- [ ] Deploy the verified web and API revisions.
- [x] Add the Vietjet pilot pathway and pilot success metrics.
- [ ] Add a backup demo link.

## Current Position

The deployed site already demonstrates a credible maintenance workflow:

- Four prepared aircraft maintenance scenarios
- Defect capture by text, dictation, or inspection image
- Bedrock Claude grounded responses
- Multi-step retrieval and assessment trace
- Aircraft and ATA effectivity validation
- AMM, MEL, CDL, TSM, engineering, and historical evidence
- Revision conflict detection
- Engineer clarification gates
- Aircraft zone visualisation
- Evidence reader with exact citations
- Engineer handoff package and audit trail
- Clear engineer authority boundary

The main remaining opportunity is to make the judging value proposition, agentic tool use, measurable impact, and pilot pathway more explicit.

## P0: Highest-Priority Improvements

### 1. Add a Clear Problem and Value Statement

Place this above the scenario selector on the Home page:

> Maintenance engineers lose critical turnaround time searching fragmented manuals and validating references. Aileron converts a raw aircraft defect into a cited, engineer-ready decision package in under a minute.

Acceptance criteria:

- The problem is visible without scrolling.
- The copy appears before the product workflow or technology explanation.
- The wording clearly connects to the Vietjet maintenance knowledge copilot brief.

### 2. Add a Before and After Impact Card

Present this as a demonstration benchmark, not a Vietjet operational performance claim.

Suggested content:

| Manual workflow | Aileron workflow |
| --- | --- |
| Search multiple manuals separately | Search all applicable evidence together |
| Manually verify aircraft effectivity | Automatically filter aircraft and ATA applicability |
| Risk using a superseded reference | Detect and exclude revision conflicts |
| Assemble a handoff manually | Produce a cited engineer handoff package |
| Approximately 15 minutes in the demo scenario | Under 60 seconds in the demo scenario |

Acceptance criteria:

- All numbers are labelled as demo benchmarks.
- The card shows time saved and risk reduced.
- Engineer approval remains explicit.

### 3. Make the Assessment an Explicit Engineer Action

The normal Copilot page should not automatically run an assessment when it opens.

Required behaviour:

1. Open Copilot in a ready state.
2. Let the engineer review or edit the defect report.
3. Start retrieval only after **Run cited assessment** is pressed.
4. Show the retrieval stages and final result in view.

Acceptance criteria:

- No Bedrock request runs automatically on route entry.
- The button visibly changes to an active retrieval state.
- The result identifies known facts, blocking conditions, decision status, and citations.

### 4. Make Agentic Tool Use Explicit

Keep the existing assessment trace, but name the orchestrated tools and their outputs.

Suggested trace:

1. **Investigation planner:** Claude converts the defect into an evidence plan.
2. **Evidence retrieval:** PostgreSQL and pgvector retrieve candidate sources.
3. **Effectivity validator:** Aircraft family, tail context, station, and ATA filters are applied.
4. **Revision comparator:** Historical and current references are compared.
5. **Clarification gate:** Missing field observations are requested from the engineer.
6. **Decision package builder:** Known facts, open conditions, citations, and audit history are assembled.

Acceptance criteria:

- Judges can distinguish the workflow from a single prompt and response.
- Each stage shows an input, action, and output.
- The interface does not expose private chain-of-thought reasoning.

## P1: Technical Credibility

### 5. Add Platform Health to Admin

Add a compact system status section:

- AWS Bedrock Claude: connected
- Aileron assessment API: connected
- PostgreSQL and pgvector: available
- Azure Container Apps: healthy
- Evidence index: source and chunk counts
- Last successful assessment timestamp

Acceptance criteria:

- Status values come from real health endpoints where possible.
- Failures are shown honestly instead of being replaced by static green badges.
- No credentials, tokens, or private endpoints are exposed.

### 6. Strengthen Data Provenance

Add a provenance summary to Library or Admin:

- Public reference material
- Pilot demonstration corpus
- Generated maintenance scenarios
- Approved operator data not yet connected
- No claim that pilot sources are approved Vietjet maintenance data

Acceptance criteria:

- Every source has a visible authority classification.
- Public, pilot-generated, historical, and operator-approved sources can be distinguished.
- The engineer authority boundary remains visible in evidence packages and exports.

### 7. Add a Compact Architecture View

Show the real request path:

```text
Engineer defect
    -> Aileron API
    -> pgvector retrieval
    -> effectivity and revision validation
    -> Bedrock Claude grounded synthesis
    -> cited decision package
    -> engineer review and audit trail
```

Acceptance criteria:

- AWS Bedrock, Azure Container Apps, PostgreSQL, and pgvector are accurately credited.
- The architecture supports the agentic workflow shown in the product.
- The explanation remains secondary to the maintenance problem and outcome.

## P2: Pilot Readiness

### 8. Add a Vietjet Pilot Pathway

Suggested copy:

> Ready for a Vietjet pilot. Connect approved Vietjet manuals, aircraft configuration data, and historical defect records to validate Aileron with MCC and engineering teams in a controlled A321neo pilot.

Suggested pilot phases:

1. Connect approved source repositories in a read-only environment.
2. Validate document parsing, revision metadata, and effectivity rules.
3. Run historical defect cases alongside the existing engineer workflow.
4. Measure retrieval time, missed-reference rate, and handoff completeness.
5. Expand to a controlled operational trial with mandatory engineer approval.

### 9. Add Pilot Success Metrics

Potential measures:

- Median time from defect entry to cited evidence package
- Percentage of answers with complete source traceability
- Superseded references detected before submission
- Missing observations identified before engineer review
- Engineer acceptance or correction rate
- Time required to prepare MCC handoff

Do not publish unsupported performance claims. Establish baselines during the pilot.

### 10. Add a Backup Demo Link

Provide a subtle link from Admin or the project presentation page to the recorded 1920 by 1080 demo.

Acceptance criteria:

- The live workflow remains the primary demonstration.
- The backup video is easy to open if Wi-Fi or an external service fails.
- The link does not distract from the engineer workflow.

## Submission and Pitch Checklist

These items belong in the submission or pitch process rather than the maintenance interface:

- Confirm the correct event track.
- Complete every required event portal field.
- List every technology partner and service accurately.
- Credit AWS Bedrock Claude, Microsoft Azure, PostgreSQL with pgvector, and OpenAI Codex.
- Disclose relevant pre-existing code and assets.
- Keep aircraft geometry attribution.
- Assign one primary pitch narrator.
- Confirm on-site team check-in.
- Keep the backup demo available offline.

## Recommended Work Order

1. Stop automatic assessment on Copilot entry.
2. Add the problem and value statement.
3. Add the demo benchmark impact card.
4. Expand the agentic trace with named tools.
5. Add live system health and data provenance.
6. Add the Vietjet pilot pathway and success metrics.
7. Add the backup video link and complete the submission checklist.

## Definition of Done

The site is ready for its next iteration when a new judge can answer these questions without explanation:

1. What maintenance problem does Aileron solve?
2. Why is it valuable to a Vietjet engineer at an aircraft?
3. What multi-step AI workflow runs after the engineer submits a defect?
4. Which evidence and validation tools were used?
5. What remains under licensed engineer authority?
6. What measurable improvement should a pilot validate?
7. How can Vietjet move from the demonstration corpus to approved operational data?
