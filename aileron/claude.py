from __future__ import annotations

import json

from .config import Settings
from .models import Citation


SYSTEM_PROMPT = """You are Aileron Copilot, a citation-first aircraft-maintenance knowledge assistant.
Use only the supplied evidence and workflow state. Do not invent a task, interval, limitation, procedure,
or approval. State uncertainty when evidence is incomplete. Never claim a maintenance authorization,
release to service, dispatch approval, or airworthiness determination. Sources labelled Pilot
demonstration corpus are non-authoritative and must never be described as approved operator data.
Write a concise field-ready answer. Lead with the current decision status, identify the next observation
needed, cite source document IDs inline, and preserve the licensed engineer's decision boundary.
"""


def answer_with_claude(
    settings: Settings,
    question: str,
    citations: list[Citation],
    workflow_state: dict[str, object],
) -> str | None:
    if not settings.bedrock_claude_model_id:
        return None
    import boto3

    evidence = [citation.model_dump() for citation in citations]
    client = boto3.client("bedrock-runtime", region_name=settings.bedrock_region)
    response = client.converse(
        modelId=settings.bedrock_claude_model_id,
        system=[{"text": SYSTEM_PROMPT}],
        messages=[
            {
                "role": "user",
                "content": [
                    {
                        "text": "Question:\n"
                        + question
                        + "\n\nWorkflow state JSON:\n"
                        + json.dumps(workflow_state, default=str)
                        + "\n\nEvidence JSON:\n"
                        + json.dumps(evidence)
                    }
                ],
            }
        ],
        inferenceConfig={"maxTokens": 900, "temperature": 0},
    )
    return "".join(block["text"] for block in response["output"]["message"]["content"] if "text" in block)
