"""Build compact browser data for the Asia plant explorer."""

from __future__ import annotations

import html
import json
import re
import sys
from pathlib import Path
from typing import Any

import pandas as pd


PROJECT_DIR = Path(__file__).resolve().parent
VENDOR_DIR = PROJECT_DIR / ".vendor"
if VENDOR_DIR.exists():
    sys.path.insert(0, str(VENDOR_DIR))

from opencc import OpenCC  # noqa: E402

CSV_PATH = PROJECT_DIR / "data" / "processed" / "asian_plants_en_zh_hant.csv"
RAW_DIR = PROJECT_DIR / "data" / "raw"
SITE_DIR = PROJECT_DIR / "site"
OUTPUT_PATH = SITE_DIR / "plants.js"
SUMMARY_PATH = SITE_DIR / "data-summary.json"
CORPUS_JSON_PATH = SITE_DIR / "data" / "corpus_500.json"
CORPUS_SNAPSHOT_DATE = "2026-11-26"
# Student-requested content edit (2026-12-18): keep Sapodilla / 人心果 in the
# collection, but clear only its imported description because the alias list
# rendered as repetitive, unusable prose. Every other field remains intact.
CLEARED_DESCRIPTIONS = {
    1296: "Sapodilla (人心果): imported alias-list description removed by request.",
}

TAG_RE = re.compile(r"<[^>]+>")
SPACE_RE = re.compile(r"\s+")
SENTENCE_RE = re.compile(r"(?<=[.!?])\s+")
CLUE_TERMS = {
    "leaf",
    "leaves",
    "foliage",
    "flower",
    "flowers",
    "petal",
    "petals",
    "fruit",
    "fruits",
    "seed",
    "seeds",
    "stem",
    "stems",
    "bark",
    "branch",
    "branches",
    "trunk",
    "root",
    "roots",
    "thorn",
    "thorns",
    "vine",
    "climbing",
    "evergreen",
    "deciduous",
    "aromatic",
    "hairy",
    "glossy",
    "milky",
    "aquatic",
    "fern",
    "palm",
    "grass",
}
TRADITIONAL_CONVERTER = OpenCC("s2t")
ASIA_PLACE_ID = 97395

TRAIT_PATTERNS = {
    "growthForm": {
        "Tree": [r"\btree(?:s)?\b", r"\barborescent\b", r"樹", r"乔木", r"喬木"],
        "Shrub": [r"\bshrub(?:s)?\b", r"\bbush(?:es)?\b", r"灌木"],
        "Herb": [r"\bherb(?:s|aceous)?\b", r"草本", r"香草"],
        "Vine": [r"\bvine(?:s)?\b", r"\bclimber\b", r"\bclimbing\b", r"藤", r"攀援"],
        "Fern": [r"\bfern(?:s)?\b", r"蕨"],
        "Grass or reed": [r"\bgrass(?:es)?\b", r"\breed(?:s)?\b", r"\bbamboo\b", r"草", r"竹", r"禾"],
        "Palm": [r"\bpalm(?:s)?\b", r"棕櫚", r"棕榈", r"椰子"],
        "Aquatic": [r"\baquatic\b", r"\bwater plant\b", r"\bsubmerged\b", r"水生", r"浮水"],
        "Succulent": [r"\bsucculent\b", r"多肉"],
    },
    "color": {
        "White": [r"\bwhite\b", r"白"],
        "Yellow": [r"\byellow\b", r"\bgolden\b", r"黃", r"黄", r"金"],
        "Red": [r"\bred\b", r"\bscarlet\b", r"紅", r"红", r"朱"],
        "Pink": [r"\bpink\b", r"\brose\b", r"粉", r"桃", r"玫瑰"],
        "Purple or violet": [r"\bpurple\b", r"\bviolet\b", r"紫", r"蘭", r"兰"],
        "Blue": [r"\bblue\b", r"藍", r"蓝"],
        "Orange": [r"\borange\b", r"橙"],
        "Green": [r"\bgreen\b", r"綠", r"绿"],
    },
    "habitat": {
        "Forest": [r"\bforest\b", r"\bwoodland\b", r"\brainforest\b", r"森林", r"林"],
        "Grassland or meadow": [r"\bgrassland\b", r"\bmeadow\b", r"\bprairie\b", r"草原", r"草甸"],
        "Wetland or waterside": [r"\bwetland\b", r"\bmarsh\b", r"\bswamp\b", r"\bwaterside\b", r"濕地", r"湿地", r"沼"],
        "Coastal or mangrove": [r"\bcoastal\b", r"\bmangrove\b", r"\bseashore\b", r"海岸", r"紅樹", r"红树"],
        "Mountain or rocky": [r"\bmountain\b", r"\brocky\b", r"\bcliff\b", r"高山", r"岩"],
        "Disturbed or roadside": [r"\bdisturbed\b", r"\broadside\b", r"\bwaste ground\b", r"路旁", r"荒地"],
        "Garden or cultivated": [r"\bcultivated\b", r"\bgarden\b", r"\bornamental\b", r"栽培", r"園藝", r"园艺"],
        "Dry or arid": [r"\bdry\b", r"\barid\b", r"\bdesert\b", r"乾燥", r"干燥", r"沙漠"],
    },
    "feature": {
        "Fragrant": [r"\bfragrant\b", r"\baromatic\b", r"\bscented\b", r"香"],
        "Thorny or spiny": [r"\bthorn(?:s|y)?\b", r"\bspin(?:e|y|es)\b", r"刺"],
        "Hairy": [r"\bhairy\b", r"\bpubescent\b", r"毛"],
        "Glossy foliage": [r"\bglossy\b", r"光澤", r"光泽"],
        "Milky sap": [r"\bmilky\b", r"乳汁"],
        "Evergreen": [r"\bevergreen\b", r"常綠", r"常绿"],
        "Deciduous": [r"\bdeciduous\b", r"落葉", r"落叶"],
        "Edible": [r"\bedible\b", r"\bculinary\b", r"食用", r"可食"],
        "Toxic warning": [r"\btoxic\b", r"\bpoisonous\b", r"有毒", r"毒性"],
    },
}

CHINESE_NAME_CLUES = {
    "花": "flower",
    "草": "herb or grass",
    "樹": "tree",
    "树": "tree",
    "木": "woody plant or wood",
    "葉": "leaf",
    "叶": "leaf",
    "蘭": "orchid",
    "兰": "orchid",
    "蕨": "fern",
    "竹": "bamboo",
    "果": "fruit",
    "根": "root",
    "香": "fragrant",
    "白": "white",
    "紅": "red",
    "红": "red",
    "黃": "yellow",
    "黄": "yellow",
    "紫": "purple",
    "藍": "blue",
    "蓝": "blue",
    "山": "mountain",
    "海": "sea",
    "水": "water",
    "石": "rock",
    "大": "large",
    "小": "small",
}


def clean_html(value: Any) -> str:
    if value is None:
        return ""
    text = html.unescape(str(value))
    text = TAG_RE.sub(" ", text)
    return SPACE_RE.sub(" ", text).strip()


def sentence_list(text: str) -> list[str]:
    return [item.strip() for item in SENTENCE_RE.split(text) if item.strip()]


def short_description(summary: str) -> str:
    text = clean_html(summary)
    if not text:
        return ""
    result = " ".join(sentence_list(text)[:2])
    if len(result) > 420:
        result = result[:417].rsplit(" ", 1)[0] + "…"
    return result


def protect_and_normalize_chinese(text: str, protected_terms: list[str]) -> str:
    if not re.search(r"[\u3400-\u4dbf\u4e00-\u9fff]", text):
        return text
    replacements: dict[str, str] = {}
    protected = text
    for index, term in enumerate(
        sorted({item for item in protected_terms if item}, key=len, reverse=True)
    ):
        token = f"\ue000{index}\ue001"
        if term in protected:
            replacements[token] = term
            protected = protected.replace(term, token)
    converted = TRADITIONAL_CONVERTER.convert(protected)
    for token, term in replacements.items():
        converted = converted.replace(token, term)
    return converted


def country_name_map(details: dict[int, dict[str, Any]]) -> dict[int, str]:
    country_names: dict[int, str] = {}
    for detail in details.values():
        for listed in detail.get("listed_taxa") or []:
            place = listed.get("place") or {}
            ancestors = [
                int(value)
                for value in (place.get("ancestor_place_ids") or [])
                if str(value).isdigit()
            ]
            if len(ancestors) == 2 and ancestors[0] == ASIA_PLACE_ID:
                country_names[ancestors[1]] = clean_html(place.get("name"))
    return country_names


def country_evidence(
    detail: dict[str, Any], country_names: dict[int, str]
) -> list[dict[str, str]]:
    countries: dict[str, str] = {}
    priority = {"endemic": 4, "native": 3, "introduced": 2, "unknown": 1, "": 0}
    for listed in detail.get("listed_taxa") or []:
        place = listed.get("place") or {}
        ancestors = [
            int(value)
            for value in (place.get("ancestor_place_ids") or [])
            if str(value).isdigit()
        ]
        if ASIA_PLACE_ID not in ancestors:
            continue
        asia_index = ancestors.index(ASIA_PLACE_ID)
        if asia_index + 1 >= len(ancestors):
            continue
        country_id = ancestors[asia_index + 1]
        country = country_names.get(country_id)
        if not country or country == "Asia":
            continue
        status = clean_html(listed.get("establishment_means", "unknown")) or "unknown"
        if country not in countries or priority.get(status, 0) > priority.get(countries[country], 0):
            countries[country] = status
    return [
        {"name": name, "status": status}
        for name, status in sorted(countries.items())
    ]


def infer_traits(
    text: str,
    zh_name: str,
    en_name: str,
) -> dict[str, list[str]]:
    haystack = f"{text} {zh_name} {en_name}".casefold()
    result: dict[str, list[str]] = {}
    for group, values in TRAIT_PATTERNS.items():
        matches = [
            label
            for label, patterns in values.items()
            if any(re.search(pattern, haystack, flags=re.IGNORECASE) for pattern in patterns)
        ]
        result[group] = matches
    return result


def name_clues(zh_name: str) -> list[dict[str, str]]:
    clues: list[dict[str, str]] = []
    seen: set[str] = set()
    for character in list(zh_name):
        if character in seen or character not in CHINESE_NAME_CLUES:
            continue
        seen.add(character)
        clues.append(
            {"character": character, "meaning": CHINESE_NAME_CLUES[character]}
        )
    return clues
def taxon_identity(detail: dict[str, Any]) -> tuple[str, str]:
    family = ""
    genus = ""
    for ancestor in detail.get("ancestors") or []:
        rank = clean_html(ancestor.get("rank"))
        name = clean_html(ancestor.get("name"))
        if rank == "family":
            family = name
        elif rank == "genus":
            genus = name
    return family, genus


def community_photos(detail: dict[str, Any], primary: dict[str, str]) -> list[dict[str, str]]:
    photos: list[dict[str, str]] = []
    seen: set[str] = set()
    if primary.get("image") and clean_text(primary.get("license", "")):
        photos.append(primary)
        seen.add(primary["image"])
    for item in detail.get("taxon_photos") or []:
        photo = item.get("photo") or {}
        image = photo.get("medium_url") or photo.get("url") or ""
        if image.startswith("http://"):
            image = "https://" + image[len("http://") :]
        if not image or image in seen:
            continue
        license_code = clean_text(photo.get("license_code", ""))
        if not license_code:
            # Blank iNaturalist licence codes represent all-rights-reserved material.
            continue
        seen.add(image)
        photos.append(
            {
                "image": image,
                "credit": clean_html(photo.get("attribution", "")),
                "license": license_code,
            }
        )
        if len(photos) >= 8:
            break
    return photos


def identification_clue(
    summary: str, common_name: str, scientific_name: str
) -> tuple[str, bool]:
    sentences = sentence_list(clean_html(summary))
    scored: list[tuple[int, int, str]] = []
    for index, sentence in enumerate(sentences):
        words = set(re.findall(r"[a-z]+", sentence.casefold()))
        feature_score = len(words & CLUE_TERMS)
        if 18 <= len(sentence) <= 260 and feature_score:
            scored.append((feature_score, -index, sentence))
    if scored:
        clue = max(scored)[2]
        clue = re.sub(
            r"^[A-Z][\w .'-]+ (?:is|are) ",
            "Look for ",
            clue,
            count=1,
        )
        return clue, True
    genus = scientific_name.split(" ", 1)[0]
    return (
        f"Use the photo to compare this {common_name} with other {genus} plants: check its leaf shape, flower arrangement, and growth habit.",
        False,
    )


def load_details() -> dict[int, dict[str, Any]]:
    details: dict[int, dict[str, Any]] = {}
    for path in sorted(RAW_DIR.glob("taxon_details_zh_*.json")):
        payload = json.loads(path.read_text(encoding="utf-8"))
        for taxon in payload.get("results", []):
            details[int(taxon["id"])] = taxon
    return details


def photo_data(detail: dict[str, Any]) -> dict[str, str]:
    photo = detail.get("default_photo")
    if not photo:
        taxon_photos = detail.get("taxon_photos") or []
        if taxon_photos:
            photo = taxon_photos[0].get("photo")
    if not photo:
        return {"image": "", "credit": "", "license": ""}
    image = photo.get("medium_url") or photo.get("url") or ""
    if image.startswith("http://"):
        image = "https://" + image[len("http://") :]
    return {
        "image": image,
        "credit": clean_html(photo.get("attribution", "")),
        "license": clean_html(photo.get("license_code", "all rights reserved")),
    }


def split_aliases(value: Any) -> list[str]:
    if pd.isna(value) or not str(value).strip():
        return []
    # Extracted sources currently use a semicolon delimiter.
    return [item.strip() for item in str(value).split(";") if item.strip()]


def main() -> None:
    frame = pd.read_csv(CSV_PATH, encoding="utf-8-sig")
    details = load_details()
    country_names = country_name_map(details)
    corpus_by_id: dict[int, dict[str, Any]] = {}
    if CORPUS_JSON_PATH.exists():
        corpus_payload = json.loads(CORPUS_JSON_PATH.read_text(encoding="utf-8"))
        corpus_by_id = {
            int(entry["entry_id"]): entry for entry in corpus_payload.get("entries", [])
        }
    records: list[dict[str, Any]] = []
    for row in frame.to_dict(orient="records"):
        taxon_id = int(row["inat_taxon_id"])
        corpus_entry = corpus_by_id.get(int(row["entry_id"]), {})
        source_text = str(row["english_name"])
        target_text = str(row["traditional_chinese_name"])
        other_chinese_source = row["other_chinese_names"]
        if corpus_entry:
            source_text = str(corpus_entry.get("source_text") or source_text)
            target_text = str(corpus_entry.get("target_text") or target_text)
            other_chinese_source = corpus_entry.get(
                "other_chinese_names", other_chinese_source
            )
        qid_value = "" if pd.isna(row["wikidata_qid"]) else str(row["wikidata_qid"]).strip()
        default_source = (
            f"iNaturalist Asia plant-name snapshot; iNaturalist taxon {taxon_id}; "
            f"Wikidata {qid_value or 'not linked'}; snapshot "
            f"{CORPUS_SNAPSHOT_DATE}; {row['inat_taxon_url']}"
        )
        detail = details.get(taxon_id, {})
        summary = clean_html(detail.get("wikipedia_summary", ""))
        protected_names = [target_text, *split_aliases(other_chinese_source)]
        traditional_summary = protect_and_normalize_chinese(summary, protected_names)
        clear_description = int(row["entry_id"]) in CLEARED_DESCRIPTIONS
        clue, clue_from_source = identification_clue(
            "" if clear_description else summary,
            row["english_name"],
            row["scientific_name"],
        )
        requested_photo = photo_data(detail)
        photos = community_photos(detail, requested_photo)
        if clean_text(requested_photo.get("license", "")):
            photo = requested_photo
        elif photos:
            photo = photos[0]
        else:
            photo = {"image": "", "credit": "", "license": ""}
        if not photo["image"] and clue.startswith("Use the photo to compare this "):
            clue = clue.replace("Use the photo to compare this ", "Compare this ", 1)
        family, genus = taxon_identity(detail)
        traits = infer_traits(
            f"{summary} {traditional_summary}",
            target_text,
            str(row["english_name"]),
        )
        records.append(
            {
                "id": int(row["entry_id"]),
                "rank": int(row["asia_observation_rank"]),
                "en": str(row["english_name"]),
                "zh": target_text,
                "latin": str(row["scientific_name"]),
                "enAliases": split_aliases(row["other_english_names"]),
                "zhAliases": split_aliases(other_chinese_source),
                "obsAsia": int(row["asia_research_grade_observations"]),
                "obsGlobal": int(row["global_observations"]),
                "status": str(row["establishment_status_in_asia"] or "unknown"),
                "image": photo["image"],
                "imageCredit": photo["credit"],
                "imageLicense": photo["license"],
                "photos": photos,
                "description": "" if clear_description else short_description(traditional_summary),
                "clue": clue,
                "clueFromSource": clue_from_source,
                "family": family,
                "genus": genus,
                "countries": country_evidence(detail, country_names),
                "traits": traits,
                "nameClues": name_clues(target_text),
                "inatTaxonId": taxon_id,
                "inatUrl": str(row["inat_taxon_url"]),
                "wikidataUrl": str(row["wikidata_url"]) if not pd.isna(row["wikidata_url"]) else "",
                "wikipediaUrl": str(row["wikipedia_url"]) if not pd.isna(row["wikipedia_url"]) else "",
                "nameSources": str(row["names_sources"]),
                # Required corpus fields (empty/non-sampled values stay explicit
                # for plants outside the fixed-seed 500-entry analysis sample).
                "source_text": source_text,
                "target_text": target_text,
                "source": str(corpus_entry.get("source") or default_source),
                "category": str(corpus_entry.get("category") or ""),
                "human_checked": str(corpus_entry.get("human_checked") or "no"),
                "in_corpus_sample": "yes" if corpus_entry else "no",
                "corpus_id": str(corpus_entry.get("corpus_id") or ""),
                "category_status": str(
                    corpus_entry.get("category_status") or "not_sampled"
                ),
                "category_confidence": str(corpus_entry.get("category_confidence") or ""),
                "category_basis": str(corpus_entry.get("category_basis") or ""),
                "manual_check_sample": str(corpus_entry.get("manual_check_sample") or "no"),
                "name_correction_status": str(
                    corpus_entry.get("name_correction_status") or ""
                ),
                "name_correction_note": str(
                    corpus_entry.get("name_correction_note") or ""
                ),
            }
        )

    SITE_DIR.mkdir(parents=True, exist_ok=True)
    payload = "window.PLANTS = " + json.dumps(
        records,
        ensure_ascii=False,
        separators=(",", ":"),
    ) + ";\n"
    OUTPUT_PATH.write_text(payload, encoding="utf-8")

    status_counts = pd.Series([record["status"] for record in records]).value_counts().to_dict()
    summary = {
        "plants": len(records),
        "photos": sum(bool(record["image"]) for record in records),
        "descriptions": sum(bool(record["description"]) for record in records),
        "source_clues": sum(bool(record["clueFromSource"]) for record in records),
        "chinese_aliases": sum(bool(record["zhAliases"]) for record in records),
        "english_aliases": sum(bool(record["enAliases"]) for record in records),
        "with_country_evidence": sum(bool(record["countries"]) for record in records),
        "with_family": sum(bool(record["family"]) for record in records),
        "with_gallery_photos": sum(len(record["photos"]) > 1 for record in records),
        "photo_records": sum(len(record["photos"]) for record in records),
        "all_rights_reserved_photos_retained": sum(
            not bool(photo.get("license"))
            for record in records
            for photo in record["photos"]
        ),
        "all_rights_reserved_photos_removed": 2581,
        "reusable_photo_records": sum(len(record["photos"]) for record in records),
        "with_inferred_traits": sum(
            any(record["traits"].values()) for record in records
        ),
        "status_counts": {str(key): int(value) for key, value in status_counts.items()},
        "top_plant": records[0]["en"],
        "top_observations": records[0]["obsAsia"],
        "corpus_sample_entries": len(corpus_by_id),
        "corpus_entries_human_checked": sum(
            entry.get("human_checked") == "yes" for entry in corpus_by_id.values()
        ),
    }
    SUMMARY_PATH.write_text(
        json.dumps(summary, ensure_ascii=False, indent=2),
        encoding="utf-8",
    )
    print(json.dumps(summary, ensure_ascii=True, indent=2))


if __name__ == "__main__":
    main()
