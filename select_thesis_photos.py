"""Print strong open-license plant-photo candidates for the thesis slide."""

from __future__ import annotations

import json
import re
from pathlib import Path


ROOT = Path(__file__).resolve().parent
TEXT = (ROOT / "site" / "plants.js").read_text(encoding="utf-8")
PLANTS = json.loads(TEXT.split("=", 1)[1].rstrip().removesuffix(";"))

WANTED = re.compile(
    r"lotus|water lily|hibiscus|orchid|jasmine|bamboo|fern|canna|lily|"
    r"morning glory|frangipani|bougainvillea|camellia|azalea|wisteria|"
    r"magnolia|banana|taro|ginger|ixora|gardenia|heliconia|waterlily",
    re.IGNORECASE,
)


def main() -> None:
    candidates = [
        plant
        for plant in PLANTS
        if plant["image"]
        and plant.get("imageLicense") in {"cc0", "cc-by"}
        and WANTED.search(plant["en"])
    ]
    candidates.sort(key=lambda plant: plant["rank"])
    for plant in candidates[:40]:
        print(
            json.dumps(
                {
                    "id": plant["id"],
                    "en": plant["en"],
                    "zh": plant["zh"],
                    "latin": plant["latin"],
                    "license": plant.get("imageLicense", ""),
                    "rank": plant["rank"],
                    "image": plant["image"],
                },
                ensure_ascii=True,
            )
        )


if __name__ == "__main__":
    main()
