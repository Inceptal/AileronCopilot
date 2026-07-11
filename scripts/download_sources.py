from __future__ import annotations

import hashlib
import json
from pathlib import Path
from urllib.error import HTTPError, URLError
from urllib.request import Request, urlopen


ROOT = Path(__file__).resolve().parents[1]
MANIFEST_PATH = ROOT / "data" / "manifests" / "sources.json"
RAW_DIR = ROOT / "data" / "raw"


def sha256(path: Path) -> str:
    digest = hashlib.sha256()
    with path.open("rb") as handle:
        for block in iter(lambda: handle.read(1024 * 1024), b""):
            digest.update(block)
    return digest.hexdigest()


def validate_download(path: Path) -> None:
    if path.suffix.lower() != ".pdf":
        return
    with path.open("rb") as handle:
        if handle.read(5) != b"%PDF-":
            raise ValueError(f"Downloaded file is not a PDF: {path}")
        handle.seek(max(0, path.stat().st_size - 2048))
        if b"%%EOF" not in handle.read():
            raise ValueError(f"Downloaded PDF is incomplete: {path}")


def download(url: str, destination: Path) -> None:
    destination.parent.mkdir(parents=True, exist_ok=True)
    temporary = destination.with_suffix(destination.suffix + ".part")
    request = Request(url, headers={"User-Agent": "Aileron-Copilot-Hackathon/0.1 public-data-loader"})
    with urlopen(request, timeout=120) as response, temporary.open("wb") as handle:
        while chunk := response.read(1024 * 1024):
            handle.write(chunk)
    validate_download(temporary)
    temporary.replace(destination)


def main() -> None:
    manifest = json.loads(MANIFEST_PATH.read_text(encoding="utf-8"))
    inventory = []
    for source in manifest["sources"]:
        destination = RAW_DIR / source["filename"]
        try:
            if not destination.exists():
                print(f"Downloading {source['id']} -> {destination.relative_to(ROOT)}", flush=True)
                download(source["url"], destination)
            validate_download(destination)
            inventory.append(
                {
                    "id": source["id"],
                    "status": "downloaded",
                    "path": str(destination.relative_to(ROOT)).replace("\\", "/"),
                    "bytes": destination.stat().st_size,
                    "sha256": sha256(destination),
                }
            )
        except (HTTPError, URLError, TimeoutError, ValueError) as error:
            destination.with_suffix(destination.suffix + ".part").unlink(missing_ok=True)
            print(f"WARNING: {source['id']} unavailable: {error}", flush=True)
            inventory.append(
                {
                    "id": source["id"],
                    "status": "unavailable",
                    "path": str(destination.relative_to(ROOT)).replace("\\", "/"),
                    "error": str(error),
                }
            )
    output = ROOT / "data" / "manifests" / "download_inventory.json"
    output.write_text(json.dumps(inventory, indent=2) + "\n", encoding="utf-8")
    print(f"Wrote {output.relative_to(ROOT)}")


if __name__ == "__main__":
    main()
