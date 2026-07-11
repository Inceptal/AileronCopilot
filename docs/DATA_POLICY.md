# Data policy

## Source classes

1. Approved operator data: not included. Requires written access and must remain access-controlled.
2. Public regulatory data: FAA and EASA documents, with revision and applicability metadata retained.
3. Public manufacturer material: used only within the publisher's stated terms and never represented as an AMM or TSM.
4. Public historical reports: FAA SDR and NASA ASRS reports, labelled as global examples and not verified operator records.
5. Synthetic demo data: fictional records carrying `synthetic: true`, `authority: Simulation only`, and a visible notice.

## Prohibited representations

- Do not call a draft MMEL an approved Vietjet MEL.
- Do not present FAA SDR or NASA ASRS records as Vietjet records.
- Do not infer an aircraft registration, serial number, or real maintenance outcome for synthetic scenarios.
- Do not provide operational maintenance authorization from the demo.
- Do not ingest leaked, scraped, or unauthorized AMM, MEL, CDL, TSM, or engineering documents.

## Simulation fidelity

The synthetic corpus intentionally models AMM, MEL, CDL, TSM, engineering-order, and maintenance-record relationships. It supports fully simulated defect triage, applicability checks, cross-references, approval gates, confidence, escalation, and simulated dispatch outcomes.

It does not contain real aircraft task instructions, approved limitations, rectification intervals, dispatch authority, or release-to-service language. Any demo verdict is a simulated verdict for fictional `A320-DEMO` and `A321N-DEMO` aircraft only.

## Pilot transition

For a sponsor pilot, replace synthetic references with an approved, access-controlled corpus. Preserve revision, effectivity, aircraft configuration, document authority, and engineer approval in every retrieval result.
