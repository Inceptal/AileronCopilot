from __future__ import annotations

from aileron.config import get_settings
from aileron.ingestion import ingest_synthetic


def main() -> None:
    count = ingest_synthetic(get_settings())
    print(f"Ingested {count} synthetic technical-document records")


if __name__ == "__main__":
    main()
