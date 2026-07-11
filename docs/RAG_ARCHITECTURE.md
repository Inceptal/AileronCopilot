# RAG architecture

## Selected stack

- Azure Container Apps hosts the API and user interface.
- Azure Database for PostgreSQL Flexible Server stores metadata, audit events, full-text indexes, and pgvector embeddings.
- Amazon Bedrock Titan Text Embeddings V2 creates retrieval embeddings.
- Anthropic Claude on Amazon Bedrock produces citation-grounded responses.

## Retrieval contract

Each indexed chunk must include document ID, type, revision, aircraft family, effectivity, ATA chapter, source authority, and synthetic status. Retrieval combines PostgreSQL full-text search with cosine-vector similarity and filters by metadata before content reaches Claude.

Only retrieved citations are passed to Claude. The system prompt prohibits operational authorization, release-to-service language, and unsupported claims.

## Local development

```powershell
Copy-Item .env.example .env
docker compose up -d postgres
python scripts/initialize_rag.py
python scripts/ingest_synthetic_rag.py
uvicorn aileron.api:app --reload
```

Set `EMBEDDING_PROVIDER=local_hash` for a no-credentials wiring test. Use `bedrock_titan` only after configuring AWS credentials or an `AWS_BEARER_TOKEN_BEDROCK` Bedrock bearer token.

## Azure deployment

Build and deploy the Docker image to Azure Container Registry, then deploy it to Azure Container Apps. Configure `DATABASE_URL`, `AWS_REGION`, `BEDROCK_TITAN_MODEL_ID`, and `ANTHROPIC_MODEL` as application settings. Configure the Bedrock bearer token or AWS credentials as secrets. For production, store them in Key Vault and grant least-privilege Bedrock invocation permissions. See `infra/containerapp.yaml` for the deployment shape.
