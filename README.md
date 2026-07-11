# Aileron Copilot

Aileron Copilot turns a raw aircraft defect into a cited, engineer-ready evidence package. It retrieves applicable maintenance evidence, checks aircraft effectivity, detects revision conflicts, asks the engineer for facts it cannot infer, and preserves the licensed engineer's decision authority.

Built for the Galaxy Holdings aviation track and demonstrated for Vietjet on A320 and A321neo maintenance scenarios.

**Live demo:** [fly.inceptal.ai](https://fly.inceptal.ai)

## What the demo shows

- Defect capture by text, dictation, or inspection image
- Aircraft and ATA context locking
- Hybrid full-text and pgvector evidence retrieval
- AMM, MEL, CDL, TSM, engineering, and historical cross-reference
- Aircraft effectivity and revision validation
- Revision conflict detection
- Engineer clarification gates for missing observations
- Grounded AWS Bedrock Claude responses with source citations
- Aircraft zone visualisation
- Evidence reader, revision comparison, handoff package, and audit trail
- Four prepared operational scenarios

The primary demo is the **PACK 1 fault after engine start** case for A321neo VJC123 at SGN.

## Safety and data boundary

This is a hackathon demonstration, not an approved source of aircraft maintenance instructions.

- Pilot technical records are fictional and clearly classified as a demonstration corpus.
- Public FAA and NASA records are global historical context, not Vietjet records.
- Approved Vietjet AMM, MEL, CDL, TSM, engineering orders, and maintenance records are not included.
- The application must not be used to authorize maintenance, dispatch, airworthiness, or release to service.
- Final operational disposition always remains with authorized maintenance personnel.

See [docs/DATA_POLICY.md](docs/DATA_POLICY.md) and [data/manifests/sources.json](data/manifests/sources.json) for provenance and licensing notes.

## Architecture

```text
Engineer defect and question
        |
        v
Aileron FastAPI service
        |
        +--> PostgreSQL full-text search
        +--> pgvector semantic retrieval
        |
        v
Effectivity and revision workflow engine
        |
        v
AWS Bedrock Claude grounded synthesis
        |
        v
Cited evidence package and engineer handoff
```

Runtime components:

| Component | Purpose |
| --- | --- |
| Static HTML, CSS, and JavaScript | Engineer workstation interface |
| FastAPI | Assessment and health API |
| Azure Database for PostgreSQL | Documents, chunks, vectors, and retrieval audit |
| pgvector | Semantic similarity search |
| PostgreSQL full-text search | Keyword retrieval |
| AWS Bedrock Claude | Evidence-grounded response generation |
| Amazon Titan Text Embeddings V2 | Optional production embedding model |
| Azure Container Apps | Hosted web and API services |

Detailed designs are in [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) and [docs/RAG_ARCHITECTURE.md](docs/RAG_ARCHITECTURE.md).

## Quick start: interface only

Requirements:

- Python 3.11 or newer

Start the static interface:

```powershell
python -m http.server 4173 --directory web
```

Open [http://localhost:4173](http://localhost:4173). By default, the local interface uses the hosted demonstration API.

## Full local stack

Requirements:

- Python 3.11 or newer
- Docker for the local PostgreSQL and pgvector service
- AWS credentials only if Bedrock generation is required

Create the environment:

```powershell
Copy-Item .env.example .env
python -m venv .venv
.venv\Scripts\Activate.ps1
python -m pip install --upgrade pip
pip install -e ".[dev]"
```

Start PostgreSQL with pgvector:

```powershell
docker compose up -d postgres
```

Initialize and populate the demonstration corpus:

```powershell
python scripts/initialize_rag.py
python scripts/ingest_synthetic_rag.py
```

Start the API:

```powershell
uvicorn aileron.api:app --reload --port 8000
```

Start the interface in a second terminal:

```powershell
python -m http.server 4173 --directory web
```

Open the interface with the local API selected:

```text
http://localhost:4173/?api=http://localhost:8000
```

## Configuration

Copy `.env.example` to `.env`. Important values:

| Variable | Default | Description |
| --- | --- | --- |
| `DATABASE_URL` | Local PostgreSQL | PostgreSQL connection string |
| `EMBEDDING_PROVIDER` | `local_hash` | Use `local_hash` for development or `bedrock_titan` for Titan embeddings |
| `EMBEDDING_DIMENSIONS` | `1024` | Must match the pgvector schema |
| `TOP_K` | `8` | Maximum retrieved evidence chunks |
| `BOOTSTRAP_SYNTHETIC` | `false` | Ingest the pilot corpus during API startup |
| `BEDROCK_CLAUDE_MODEL_ID` | Empty | Bedrock Claude model or inference profile ID |
| `BEDROCK_TITAN_MODEL_ID` | Titan V2 | Titan embedding model ID |
| `AWS_REGION` | `us-east-1` | Bedrock region |

`local_hash` embeddings are deterministic and credential-free, but exist only for development. Do not use them for an airline pilot.

## API

### Health

```http
GET /health
```

Returns generation, database, pgvector, document, and chunk status.

### Grounded assessment

```http
POST /v1/assess
Content-Type: application/json
```

Example:

```json
{
  "question": "What must I confirm before this case can advance?",
  "scenario_id": "pack",
  "defect_context": "PACK 1 FAULT displayed after engine start.",
  "observations": {},
  "aircraft_tail": "VJC123",
  "station": "SGN",
  "aircraft_family": "A321neo",
  "ata_chapter": "21",
  "include_synthetic": true,
  "include_public": true,
  "include_approved": false
}
```

The response includes the grounded answer, citations, known facts, missing checks, blocking conditions, retrieval trace, revision conflicts, completeness, and decision status.

## Run checks

```powershell
python -m pytest -q
node --check web/app.js
node --check web/experience.js
```

## Record the 1920x1080 demo

The deterministic Demo Tour records the PACK 1 workflow from defect capture through engineer handoff.

```powershell
npm install
npm run setup:video
npm run record:demo
```

Outputs are written to `output/` and intentionally excluded from Git.

To capture the deployed application:

```powershell
$env:AILERON_DEMO_URL = "https://fly.inceptal.ai"
npm run record:demo
```

## Azure deployment

The repository contains separate container definitions:

- `Dockerfile` for the FastAPI service
- `Dockerfile.web` for the Nginx static interface

The expected Azure resources are:

1. Azure Container Registry
2. Azure Container Apps Environment
3. Azure Database for PostgreSQL Flexible Server with the `vector` extension
4. Container App secrets or Key Vault references for database and AWS credentials

See [infra/README.md](infra/README.md) and [infra/containerapp.yaml](infra/containerapp.yaml). Never commit live credentials or database connection strings.

## Repository layout

```text
aileron/               FastAPI, retrieval, workflow, Bedrock, and database code
app/                   Earlier Streamlit prototype retained for reference
config/                Product and ingestion configuration
data/manifests/        Tracked source provenance and licensing metadata
data/synthetic/        Fictional pilot-corpus records
docs/                  Architecture, data policy, RAG, and improvement plan
infra/                 Azure deployment templates
scripts/               Database, ingestion, data preparation, and demo tooling
tests/                 Workflow and validation tests
web/                   Current engineer-first interface
```

Downloaded documents, processed datasets, generated indexes, recordings, local environments, and secrets are excluded through `.gitignore`.

## Prepared scenarios

| Scenario | Aircraft | Station | ATA | Primary AI capability |
| --- | --- | --- | --- | --- |
| PACK 1 fault after engine start | A321neo | SGN | 21 | Revision conflict and dispatch gates |
| GREEN hydraulic low quantity | A320 | SGN | 29 | Location, leak context, and escalation |
| IRS 2 drift on alignment | A321neo | HAN | 34 | Alignment context and effectivity |
| Missing lower-fuselage panel | A320 | DAD | 53 | CDL applicability and configuration identity |

## Pilot pathway

A controlled Vietjet pilot would replace the demonstration corpus with approved read-only source integrations, validate effectivity and revision metadata, replay historical defects in shadow mode, and measure:

- Time to a cited evidence package
- Revision conflicts detected before submission
- Missing observations identified before review
- Engineer correction and acceptance rates
- MCC handoff completeness

No operational automation should be introduced without airline safety, engineering, security, and regulatory approval.
