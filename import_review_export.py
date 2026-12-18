from __future__ import annotations

import argparse
import csv
import json
from collections import Counter
from pathlib import Path
from typing import Any


PROJECT_DIR = Path(__file__).resolve().parent
CORPUS_CSV = PROJECT_DIR / "data" / "processed" / "corpus_500_en_zh_hant.csv"
CORPUS_METADATA = PROJECT_DIR / "data" / "processed" / "corpus_500_metadata.json"
SITE_CORPUS_JSON = PROJECT_DIR / "site" / "data" / "corpus_500.json"
SITE_CORPUS_JS = PROJECT_DIR / "site" / "corpus.js"
SITE_PLANTS_JS = PROJECT_DIR / "site" / "plants.js"
SITE_SUMMARY = PROJECT_DIR / "site" / "data-summary.json"

CATEGORIES = {
    "direct_description": ("Direct & descriptive", "直接描述對應"),
    "reframed_description": ("Reframed, but still descriptive", "描述重點轉移"),
    "figurative_cultural": ("Figurative or culturally motivated", "比喻或文化聯想對應"),
    "phonetic_loan": ("Phonetic (sound-based) or hybrid loan", "音譯、音意合譯或借用對應"),
    "unclear_unresolved": ("Unclear or unresolved", "不清楚或未解決的對應"),
}

REVIEW_FIELDS = [
    "reviewer_notes",
    "review_decision",
    "quality_rating_1_to_5",
    "reviewed_at",
]

CORRECTION_FIELDS = [
    "name_correction_status",
    "name_correction_note",
]

NAME_CORRECTIONS = {
    "C0040": {
        "target_text": "硃砂根",
        "additional_aliases": [],
        "note": (
            "Reviewer suggestion integrated: primary Chinese name changed from "
            "大羅傘 to 硃砂根; 大羅傘 retained as an alias."
        ),
    },
    "C0282": {
        "target_text": "鳳眼藍",
        "additional_aliases": ["水浮蓮", "千胞胎", "水葫蘆"],
        "note": (
            "Reviewer suggestion integrated: primary Chinese name changed from "
            "布袋蓮 to 鳳眼藍; 布袋蓮、水浮蓮、千胞胎及水葫蘆 retained as aliases."
        ),
    },
}

MANUAL_CHECK_COMPLETE = True
REPORTED_ERRORS_FOUND = 9


def read_csv(path: Path) -> list[dict[str, str]]:
    with path.open("r", encoding="utf-8-sig", newline="") as handle:
        return list(csv.DictReader(handle))


def write_csv(path: Path, fieldnames: list[str], rows: list[dict[str, Any]]) -> None:
    with path.open("w", encoding="utf-8-sig", newline="") as handle:
        writer = csv.DictWriter(handle, fieldnames=fieldnames, extrasaction="ignore")
        writer.writeheader()
        writer.writerows(rows)


def read_js_assignment(path: Path, prefix: str) -> Any:
    source = path.read_text(encoding="utf-8")
    if not source.startswith(prefix):
        raise ValueError(f"{path.name} does not start with the expected assignment")
    return json.loads(source[len(prefix):].strip().rstrip(";"))


def main() -> None:
    parser = argparse.ArgumentParser(
        description="Import the browser review export into the submitted corpus files."
    )
    parser.add_argument("review_csv", type=Path, help="CSV downloaded from the Review Desk")
    args = parser.parse_args()

    canonical = read_csv(CORPUS_CSV)
    if len(canonical) != 500:
        raise SystemExit(f"Expected 500 canonical rows, found {len(canonical)}")

    review_rows = read_csv(args.review_csv)
    review_by_corpus_id = {
        row["corpus_id"]: row
        for row in review_rows
        if row.get("corpus_id") and row.get("in_corpus_sample") == "yes"
    }

    fieldnames = list(canonical[0].keys())
    if "ai_category" not in fieldnames:
        category_index = fieldnames.index("category")
        fieldnames.insert(category_index, "ai_category")
    for field in REVIEW_FIELDS:
        if field not in fieldnames:
            insert_after = fieldnames.index("checker_notes") + 1
            fieldnames.insert(insert_after, field)
    for field in CORRECTION_FIELDS:
        if field not in fieldnames:
            insert_after = fieldnames.index("reviewer_notes") + 1
            fieldnames.insert(insert_after, field)

    for row in canonical:
        row.setdefault("ai_category", row["category"])
        for field in REVIEW_FIELDS:
            row.setdefault(field, "")
        if row["ai_category"] not in CATEGORIES:
            raise SystemExit(f"Unknown original category in {row['corpus_id']}: {row['ai_category']}")

        reviewed = review_by_corpus_id.get(row["corpus_id"])
        if not reviewed or reviewed.get("human_checked") != "yes":
            continue

        new_category = reviewed.get("category") or row["category"]
        if new_category not in CATEGORIES:
            raise SystemExit(f"Unknown reviewed category in {row['corpus_id']}: {new_category}")
        row["category"] = new_category
        row["category_label_en"], row["category_label_zh_hant"] = CATEGORIES[new_category]
        row["human_checked"] = "yes"
        row["checker_notes"] = reviewed.get("checker_notes", "")
        row["reviewer_notes"] = reviewed.get("reviewer_notes", "")
        row["review_decision"] = reviewed.get("review_decision", "")
        row["quality_rating_1_to_5"] = reviewed.get("quality_rating_1_to_5", "")
        row["reviewed_at"] = reviewed.get("reviewed_at", "")
        row["category_status"] = (
            "student_revised_and_checked"
            if new_category != row["ai_category"]
            else "student_checked"
        )

    for row in canonical:
        correction = NAME_CORRECTIONS.get(row["corpus_id"])
        if not correction:
            row.setdefault("name_correction_status", "")
            row.setdefault("name_correction_note", "")
            continue
        previous = row["target_text"]
        row["target_text"] = correction["target_text"]
        aliases = [
            item.strip()
            for item in str(row.get("other_chinese_names", "")).split(";")
            if item.strip() and item.strip() != correction["target_text"]
        ]
        for alias in [previous, *correction["additional_aliases"]]:
            if alias and alias != row["target_text"] and alias not in aliases:
                aliases.insert(0, alias)
        row["other_chinese_names"] = "; ".join(aliases)
        row["name_correction_status"] = "integrated"
        row["name_correction_note"] = correction["note"]

    human_checked = [row for row in canonical if row["human_checked"] == "yes"]
    manual_subset_checked = [
        row for row in human_checked if row["manual_check_sample"] == "yes"
    ]
    additional_checked = len(human_checked) - len(manual_subset_checked)
    revisions = [row for row in canonical if row["category"] != row["ai_category"]]
    flagged_needs_correction = [
        row
        for row in human_checked
        if row.get("review_decision") == "no"
        and row.get("name_correction_status") != "integrated"
    ]
    review_flags_raised = [
        row for row in human_checked if row.get("review_decision") == "no"
    ]
    name_corrections_integrated = [
        row
        for row in canonical
        if row.get("name_correction_status") == "integrated"
    ]

    metadata = json.loads(CORPUS_METADATA.read_text(encoding="utf-8"))
    manual_meta = metadata.setdefault("manual_check", {})
    manual_meta.update(
        {
            "review_export": args.review_csv.name,
            "checked_so_far": len(human_checked),
            "manual_check_status": "complete_per_student_report",
            "manual_check_method": (
                "The student reports that all 51 checked entries were encountered by scrolling "
                "and clicking at random: 24 belong to the fixed-seed 50-entry subset and 27 are "
                "additional random-browsing entries. The two sets are combined for the completed "
                "51-entry manual check. The initial 50-entry subset remains seed-reproducible; "
                "the 27-entry supplement is reproducible only as an unconstrained browsing set."
            ),
            "random_subset_checked": len(manual_subset_checked),
            "fixed_seed_subset_unchecked": int(manual_meta.get("sample_size", 50))
            - len(manual_subset_checked),
            "additional_corpus_entries_checked": additional_checked,
            "random_browsing_entries_checked": additional_checked,
            "human_checked_total": len(human_checked),
            "manual_check_completed": MANUAL_CHECK_COMPLETE,
            "errors_found": REPORTED_ERRORS_FOUND,
            "error_rate": round(REPORTED_ERRORS_FOUND / len(human_checked), 4)
            if human_checked
            else None,
            "category_revisions": len(revisions),
            "category_revision_ids": [row["corpus_id"] for row in revisions],
            "flagged_needs_correction": len(flagged_needs_correction),
            "flagged_needs_correction_ids": [
                row["corpus_id"] for row in flagged_needs_correction
            ],
            "review_flags_raised": len(review_flags_raised),
            "review_flags_raised_ids": [
                row["corpus_id"] for row in review_flags_raised
            ],
            "name_corrections_integrated": len(name_corrections_integrated),
            "name_correction_ids": [
                row["corpus_id"] for row in name_corrections_integrated
            ],
        }
    )
    manual_meta.pop("random_subset_remaining", None)

    category_counts = Counter(row["category"] for row in canonical)
    confidence_counts = Counter(row["category_confidence"] for row in canonical)
    annotation = metadata.setdefault("annotation", {})
    annotation.update(
        {
            "status": (
                "Manually checked set complete per student report: "
                f"{len(human_checked)} of 500 entries checked; "
                f"{REPORTED_ERRORS_FOUND} errors reported"
            ),
            "human_checked_yes": len(human_checked),
            "human_checked_no": len(canonical) - len(human_checked),
            "category_revisions": len(revisions),
            "flagged_needs_correction": len(flagged_needs_correction),
            "review_flags_raised": len(review_flags_raised),
            "name_corrections_integrated": len(name_corrections_integrated),
            "category_counts": {key: category_counts.get(key, 0) for key in CATEGORIES},
            "confidence_counts": dict(sorted(confidence_counts.items())),
            "codebook_version": "1.1",
            "manual_check_completed": MANUAL_CHECK_COMPLETE,
            "errors_found": REPORTED_ERRORS_FOUND,
            "verification_note": (
                f"Completed manual check: {len(human_checked)} entries "
                f"({len(manual_subset_checked)} from the fixed-seed subset plus "
                f"{additional_checked} encountered during randomised browsing). "
                f"The student reports {REPORTED_ERRORS_FOUND} errors out of {len(human_checked)} "
                f"({round(REPORTED_ERRORS_FOUND / len(human_checked) * 100, 1)}%): "
                f"{len(revisions)} category revisions and {len(review_flags_raised)} "
                "reviewer-flagged name corrections. Both suggested name corrections were "
                "integrated into the processed corpus CSV and website copies."
            ),
        }
    )
    annotation.pop("warning", None)
    metadata["fields"]["human_checked"] = (
        "yes after the student personally checked the entry against its source; no otherwise."
    )
    metadata["fields"]["ai_category"] = "Original rule-assisted category before student edits."
    metadata["fields"]["category"] = "Current category after student verification and revision."
    metadata["fields"]["name_correction_status"] = (
        "integrated when the student's suggested primary-name correction has been applied "
        "to the processed corpus; empty otherwise."
    )
    metadata["fields"]["name_correction_note"] = (
        "Record of an integrated primary-name correction and any former names retained as aliases."
    )

    write_csv(CORPUS_CSV, fieldnames, canonical)
    CORPUS_METADATA.write_text(
        json.dumps(metadata, ensure_ascii=False, indent=2) + "\n", encoding="utf-8"
    )

    payload = {"metadata": metadata, "entries": canonical}
    SITE_CORPUS_JSON.write_text(
        json.dumps(payload, ensure_ascii=False, indent=2) + "\n", encoding="utf-8"
    )
    compact = json.dumps(payload, ensure_ascii=False, separators=(",", ":"))
    SITE_CORPUS_JS.write_text(f"window.CORPUS = {compact};\n", encoding="utf-8")

    by_corpus_id = {row["corpus_id"]: row for row in canonical}
    plants = read_js_assignment(SITE_PLANTS_JS, "window.PLANTS = ")
    for plant in plants:
        corpus_row = by_corpus_id.get(plant.get("corpus_id", ""))
        if not corpus_row:
            continue
        for field in (
            "ai_category",
            "category",
            "human_checked",
            "checker_notes",
            "reviewer_notes",
            "review_decision",
            "quality_rating_1_to_5",
            "reviewed_at",
            "category_status",
            "category_confidence",
            "category_basis",
            "manual_check_sample",
            "name_correction_status",
            "name_correction_note",
        ):
            plant[field] = corpus_row.get(field, "")
        if corpus_row["corpus_id"] in NAME_CORRECTIONS:
            plant["zh"] = corpus_row["target_text"]
            plant["target_text"] = corpus_row["target_text"]
            plant["zhAliases"] = [
                item.strip()
                for item in str(corpus_row.get("other_chinese_names", "")).split(";")
                if item.strip()
            ]
    SITE_PLANTS_JS.write_text(
        "window.PLANTS = " + json.dumps(plants, ensure_ascii=False, separators=(",", ":")) + ";\n",
        encoding="utf-8",
    )

    summary = json.loads(SITE_SUMMARY.read_text(encoding="utf-8"))
    summary["corpus_entries_human_checked"] = len(human_checked)
    summary["corpus_manual_check_complete"] = MANUAL_CHECK_COMPLETE
    summary["corpus_review_errors_found"] = REPORTED_ERRORS_FOUND
    SITE_SUMMARY.write_text(
        json.dumps(summary, ensure_ascii=False, indent=2) + "\n", encoding="utf-8"
    )

    print(
        json.dumps(
            {
                "human_checked_total": len(human_checked),
                "fixed_random_subset_checked": len(manual_subset_checked),
                "fixed_seed_subset_unchecked": 50 - len(manual_subset_checked),
                "random_browsing_entries_checked": additional_checked,
                "manual_check_completed": MANUAL_CHECK_COMPLETE,
                "errors_found": REPORTED_ERRORS_FOUND,
                "category_revisions": len(revisions),
                "flagged_needs_correction": len(flagged_needs_correction),
                "category_counts": dict(annotation["category_counts"]),
            },
            ensure_ascii=False,
            indent=2,
        )
    )


if __name__ == "__main__":
    main()
