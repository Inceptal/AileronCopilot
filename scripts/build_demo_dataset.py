from __future__ import annotations

import json
from pathlib import Path

import pandas as pd


ROOT = Path(__file__).resolve().parents[1]
RAW = ROOT / "data" / "raw" / "faa"
OUTPUT = ROOT / "data" / "processed"


def is_a320_family(frame: pd.DataFrame) -> pd.Series:
    searchable = frame.fillna("").astype(str).agg(" ".join, axis=1).str.upper()
    return searchable.str.contains(r"\bA(?:318|319|320|321)\b|AIRBUS.*32[01]", regex=True)


def main() -> None:
    OUTPUT.mkdir(parents=True, exist_ok=True)
    frames = []
    for path in sorted(RAW.glob("SDR-*.csv")):
        frame = pd.read_csv(path, dtype=str, encoding_errors="replace", low_memory=False)
        selected = frame.loc[is_a320_family(frame)].copy()
        selected["source_file"] = path.name
        selected["provenance_label"] = "FAA global historical defect report; not Vietjet data"
        frames.append(selected)

    if frames:
        combined = pd.concat(frames, ignore_index=True)
        combined.to_csv(OUTPUT / "faa_sdr_a320_family.csv", index=False)
        print(f"Wrote {len(combined):,} A320-family SDR records")

        a321neo = combined.loc[
            (combined["AircraftMake"].fillna("").str.upper() == "AIRBUS")
            & combined["AircraftModel"].fillna("").str.upper().str.match(r"^A321.*N")
        ].copy()
        a321neo["provenance_label"] = "FAA global A321neo historical defect report; not Vietjet data"
        a321neo.to_csv(OUTPUT / "faa_sdr_a321neo.csv", index=False)
        print(f"Wrote {len(a321neo):,} A321neo SDR records")
    else:
        print("No FAA SDR files found. Run scripts/download_sources.py first.")

    synthetic_path = ROOT / "data" / "synthetic" / "demo_defects.jsonl"
    records = [
        json.loads(line)
        for line in synthetic_path.read_text(encoding="utf-8").splitlines()
        if line.strip()
    ]
    pd.DataFrame(records).to_csv(OUTPUT / "synthetic_demo_defects.csv", index=False)

    corpus_path = ROOT / "data" / "synthetic" / "technical_corpus.jsonl"
    corpus = [
        json.loads(line)
        for line in corpus_path.read_text(encoding="utf-8").splitlines()
        if line.strip()
    ]
    pd.DataFrame(corpus).to_json(
        OUTPUT / "synthetic_technical_corpus.json", orient="records", indent=2, force_ascii=False
    )
    print(f"Wrote {len(corpus):,} synthetic technical-document records")


if __name__ == "__main__":
    main()
