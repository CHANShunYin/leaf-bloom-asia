"""Create a compact Asia-only Natural Earth dataset for the website map."""

from __future__ import annotations

import json
import urllib.request
from pathlib import Path


PROJECT_DIR = Path(__file__).resolve().parent
SOURCE_URL = (
    "https://raw.githubusercontent.com/nvkelso/natural-earth-vector/"
    "master/geojson/ne_110m_admin_0_countries.geojson"
)
RAW_PATH = PROJECT_DIR / "data" / "raw" / "natural_earth_countries.geojson"
OUTPUT_PATH = PROJECT_DIR / "site" / "asia-map.js"

EXTRA_ASIA_NAMES = {
    "Armenia",
    "Azerbaijan",
    "Georgia",
    "Russia",
    "Turkey",
}

NAME_MAP = {
    "Lao PDR": "Laos",
    "North Macedonia": "North Macedonia",
    "Timor-Leste": "Timor-Leste",
    "United Arab Emirates": "United Arab Emirates",
    "Brunei": "Brunei",
    "Hong Kong S.A.R.": "Hong Kong",
    "Macao S.A.R": "Macau",
    "Palestine": "Palestine",
}


def compact_geometry(geometry: dict) -> dict:
    def round_ring(ring):
        return [[round(point[0], 3), round(point[1], 3)] for point in ring]

    if geometry["type"] == "Polygon":
        coordinates = [round_ring(ring) for ring in geometry["coordinates"]]
    else:
        coordinates = [
            [round_ring(ring) for ring in polygon]
            for polygon in geometry["coordinates"]
        ]
    return {"type": geometry["type"], "coordinates": coordinates}


def main() -> None:
    if not RAW_PATH.exists():
        RAW_PATH.parent.mkdir(parents=True, exist_ok=True)
        request = urllib.request.Request(
            SOURCE_URL,
            headers={"User-Agent": "CodexPlantAtlas/1.0"},
        )
        with urllib.request.urlopen(request, timeout=60) as response:
            RAW_PATH.write_bytes(response.read())

    source = json.loads(RAW_PATH.read_text(encoding="utf-8"))
    features = []
    for feature in source["features"]:
        properties = feature.get("properties", {})
        name = properties.get("NAME") or properties.get("ADMIN")
        continent = properties.get("CONTINENT")
        if name not in EXTRA_ASIA_NAMES and continent != "Asia":
            continue
        features.append(
            {
                "name": name,
                "label": NAME_MAP.get(name, name),
                "iso": properties.get("ISO_A2") or "",
                "geometry": compact_geometry(feature["geometry"]),
            }
        )

    payload = "window.ASIA_MAP = " + json.dumps(
        features,
        ensure_ascii=False,
        separators=(",", ":"),
    ) + ";\n"
    OUTPUT_PATH.write_text(payload, encoding="utf-8")
    print(f"Wrote {len(features)} Asia features to {OUTPUT_PATH.name}")


if __name__ == "__main__":
    main()
