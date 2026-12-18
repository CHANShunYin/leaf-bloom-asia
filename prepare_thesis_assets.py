"""Download selected open-license corpus photos for the one-slide thesis."""

from __future__ import annotations

import json
import urllib.request
from pathlib import Path


ROOT = Path(__file__).resolve().parent
ASSET_DIR = ROOT / "presentation" / "assets"
PLANTS_TEXT = (ROOT / "site" / "plants.js").read_text(encoding="utf-8")
PLANTS = json.loads(PLANTS_TEXT.split("=", 1)[1].rstrip().removesuffix(";"))
PLANT_BY_ID = {plant["id"]: plant for plant in PLANTS}

SELECTED = [304, 1419, 933, 233, 132]


def main() -> None:
    ASSET_DIR.mkdir(parents=True, exist_ok=True)
    manifest = []
    for plant_id in SELECTED:
        plant = PLANT_BY_ID[plant_id]
        extension = Path(plant["image"].split("?")[0]).suffix or ".jpg"
        destination = ASSET_DIR / f"plant_{plant_id}{extension}"
        if not destination.exists():
            request = urllib.request.Request(
                plant["image"],
                headers={"User-Agent": "CodexPlantThesis/1.0"},
            )
            with urllib.request.urlopen(request, timeout=60) as response:
                destination.write_bytes(response.read())
        manifest.append(
            {
                "id": plant_id,
                "path": str(destination),
                "english": plant["en"],
                "chinese": plant["zh"],
                "scientific": plant["latin"],
                "license": plant["imageLicense"],
                "credit": plant["imageCredit"],
                "source": plant["inatUrl"],
            }
        )
    manifest_path = ASSET_DIR / "manifest.json"
    manifest_path.write_text(
        json.dumps(manifest, ensure_ascii=False, indent=2),
        encoding="utf-8",
    )
    print(f"Downloaded {len(manifest)} images to {ASSET_DIR.name}")


if __name__ == "__main__":
    main()
