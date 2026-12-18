"""Validate the generated English–Traditional Chinese plant dataset."""

from __future__ import annotations

import json
import re
from pathlib import Path

import pandas as pd


PROJECT_DIR = Path(__file__).resolve().parent
CSV_PATH = PROJECT_DIR / "data" / "processed" / "asian_plants_en_zh_hant.csv"
REPORT_PATH = PROJECT_DIR / "data" / "processed" / "validation_report.json"
HAN_RE = re.compile(r"[\u3400-\u4dbf\u4e00-\u9fff\uf900-\ufaff]")
def main() -> None:
    frame = pd.read_csv(CSV_PATH, encoding="utf-8-sig", dtype={"wikidata_qid": "string"})
    required = [
        "english_name",
        "traditional_chinese_name",
        "scientific_name",
        "asia_research_grade_observations",
        "inat_taxon_id",
        "inat_taxon_url",
    ]
    missing_required = {
        column: int(frame[column].isna().sum()) for column in required
    }
    observations = pd.to_numeric(
        frame["asia_research_grade_observations"], errors="coerce"
    )
    report = {
        "rows": int(len(frame)),
        "unique_inat_taxon_ids": int(frame["inat_taxon_id"].nunique()),
        "duplicate_inat_taxon_ids": int(frame["inat_taxon_id"].duplicated().sum()),
        "unique_scientific_names": int(frame["scientific_name"].nunique()),
        "duplicate_scientific_names": int(frame["scientific_name"].duplicated().sum()),
        "missing_required_fields": missing_required,
        "chinese_names_with_han_characters": int(
            frame["traditional_chinese_name"].fillna("").map(lambda value: bool(HAN_RE.search(value))).sum()
        ),
        "chinese_primary_names_preserved_from_inaturalist_zh_tw": int(
            frame["names_sources"]
            .fillna("")
            .str.contains("iNaturalist zh-TW primary name", regex=False)
            .sum()
        ),
        "rows_with_other_english_names": int(frame["other_english_names"].fillna("").ne("").sum()),
        "rows_with_other_chinese_names": int(frame["other_chinese_names"].fillna("").ne("").sum()),
        "rows_with_wikidata_qid": int(frame["wikidata_qid"].fillna("").ne("").sum()),
        "observation_counts_descending": bool(observations.is_monotonic_decreasing),
        "first_rank_in_source": int(frame["asia_observation_rank"].min()),
        "last_rank_in_source": int(frame["asia_observation_rank"].max()),
        "observation_count_min": int(observations.min()),
        "observation_count_max": int(observations.max()),
    }
    failures = {
        "row_count_not_1800": report["rows"] != 1800,
        "duplicate_taxon_ids": report["duplicate_inat_taxon_ids"] != 0,
        "missing_required_fields": any(value != 0 for value in missing_required.values()),
        "invalid_chinese_names": report["chinese_names_with_han_characters"] != report["rows"],
        "observations_not_descending": not report["observation_counts_descending"],
    }
    report["checks_passed"] = not any(failures.values())
    report["failures"] = [name for name, failed in failures.items() if failed]
    REPORT_PATH.write_text(
        json.dumps(report, ensure_ascii=False, indent=2),
        encoding="utf-8",
    )
    print(json.dumps(report, ensure_ascii=True, indent=2))
    if not report["checks_passed"]:
        raise SystemExit(1)


if __name__ == "__main__":
    main()
