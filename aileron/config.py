from functools import lru_cache

from pydantic import AliasChoices, Field
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    database_url: str = "postgresql://aileron:aileron@localhost:5432/aileron"
    embedding_provider: str = "local_hash"
    bedrock_region: str = Field(
        default="us-east-1", validation_alias=AliasChoices("BEDROCK_REGION", "AWS_REGION", "AWS_DEFAULT_REGION")
    )
    bedrock_titan_model_id: str = "amazon.titan-embed-text-v2:0"
    bedrock_claude_model_id: str | None = Field(
        default=None, validation_alias=AliasChoices("BEDROCK_CLAUDE_MODEL_ID", "ANTHROPIC_MODEL")
    )
    embedding_dimensions: int = 1024
    top_k: int = 8
    bootstrap_synthetic: bool = False


@lru_cache
def get_settings() -> Settings:
    return Settings()
