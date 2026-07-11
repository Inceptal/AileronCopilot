from __future__ import annotations

import hashlib
import json
import math
import re
from abc import ABC, abstractmethod

from .config import Settings


class Embedder(ABC):
    @abstractmethod
    def embed(self, text: str) -> list[float]: ...


class BedrockTitanEmbedder(Embedder):
    def __init__(self, settings: Settings) -> None:
        import boto3

        self.client = boto3.client("bedrock-runtime", region_name=settings.bedrock_region)
        self.model_id = settings.bedrock_titan_model_id
        self.dimensions = settings.embedding_dimensions

    def embed(self, text: str) -> list[float]:
        response = self.client.invoke_model(
            modelId=self.model_id,
            contentType="application/json",
            accept="application/json",
            body=json.dumps(
                {"inputText": text, "normalize": True, "dimensions": self.dimensions}
            ),
        )
        payload = json.loads(response["body"].read())
        return payload["embedding"]


class LocalHashEmbedder(Embedder):
    """Deterministic local fallback for wiring and tests, not semantic production retrieval."""

    def __init__(self, dimensions: int) -> None:
        self.dimensions = dimensions

    def embed(self, text: str) -> list[float]:
        vector = [0.0] * self.dimensions
        for token in re.findall(r"[A-Za-z0-9-]+", text.lower()):
            index = int(hashlib.sha256(token.encode()).hexdigest(), 16) % self.dimensions
            vector[index] += 1.0
        norm = math.sqrt(sum(value * value for value in vector)) or 1.0
        return [value / norm for value in vector]


def get_embedder(settings: Settings) -> Embedder:
    if settings.embedding_provider == "bedrock_titan":
        return BedrockTitanEmbedder(settings)
    if settings.embedding_provider == "local_hash":
        return LocalHashEmbedder(settings.embedding_dimensions)
    raise ValueError(f"Unsupported embedding provider: {settings.embedding_provider}")
