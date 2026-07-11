import json
from pathlib import Path


ROOT = Path(__file__).resolve().parents[1]


def test_sources_have_required_provenance_fields() -> None:
    manifest = json.loads((ROOT / "data" / "manifests" / "sources.json").read_text())
    required = {"id", "title", "publisher", "url", "filename", "kind", "usage", "operational_authority"}
    assert manifest["sources"]
    for source in manifest["sources"]:
        assert required <= source.keys()
        assert source["url"].startswith("https://")


def test_synthetic_records_are_explicitly_labelled() -> None:
    path = ROOT / "data" / "synthetic" / "demo_defects.jsonl"
    for line in path.read_text().splitlines():
        record = json.loads(line)
        assert record["synthetic"] is True
        assert "Not a Vietjet maintenance record" in record["notice"]


def test_synthetic_technical_corpus_has_all_required_document_types() -> None:
    corpus = ROOT / "data" / "synthetic" / "technical_corpus.jsonl"
    records = [json.loads(line) for line in corpus.read_text().splitlines() if line.strip()]
    types = {record["document_type"] for record in records}
    assert {"AMM", "MEL", "CDL", "TSM", "Engineering Order", "Historical Maintenance Record"} <= types
    assert all(record["synthetic"] is True for record in records)
    assert all(record["authority"] == "Simulation only" for record in records)
