"""Build a ranked English–Traditional Chinese plant name dataset.

Sources:
* iNaturalist species counts for research-grade plant observations in Asia.
* iNaturalist taxon localization (English and zh-TW).
* Wikipedia page metadata for Wikidata item IDs.
* Wikidata labels and aliases for English and Chinese vernacular names.

The output is a reproducible snapshot. API responses are cached in data/raw.
"""

from __future__ import annotations

import argparse
import html
import json
import re
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
from collections import defaultdict
from pathlib import Path
from typing import Any, Iterable

import pandas as pd


PROJECT_DIR = Path(__file__).resolve().parent
VENDOR_DIR = PROJECT_DIR / ".vendor"
if VENDOR_DIR.exists():
    sys.path.insert(0, str(VENDOR_DIR))

try:
    from opencc import OpenCC
except ImportError:
    OpenCC = None

CHINESE_CONVERTER = OpenCC("s2t") if OpenCC is not None else None


INAT_API = "https://api.inaturalist.org/v1"
WIKIDATA_ENDPOINT = "https://query.wikidata.org/sparql"
ASIA_PLACE_ID = 97395
PLANTAE_TAXON_ID = 47126
DEFAULT_TARGET = 1800
CANDIDATE_BUFFER = 1000
DETAIL_BATCH_SIZE = 30
WIKIPEDIA_BATCH_SIZE = 40
WIKIDATA_BATCH_SIZE = 80
REQUEST_DELAY_SECONDS = 1.0
USER_AGENT = "CodexPlantDataset/1.0 (bilingual research dataset)"
HAN_RE = re.compile(r"[\u3400-\u4dbf\u4e00-\u9fff\uf900-\ufaff]")
BOLD_RE = re.compile(r"<b>(.*?)</b>", flags=re.IGNORECASE | re.DOTALL)
TAG_RE = re.compile(r"<[^>]+>")


def clean_text(value: Any) -> str:
    if value is None:
        return ""
    text = html.unescape(str(value))
    text = TAG_RE.sub("", text)
    return re.sub(r"\s+", " ", text).strip()


def unique_names(values: Iterable[Any], exclude: Iterable[str] = ()) -> list[str]:
    excluded = {clean_text(item).casefold() for item in exclude if clean_text(item)}
    seen: set[str] = set()
    result: list[str] = []
    for value in values:
        name = clean_text(value)
        key = name.casefold()
        if not name or key in excluded or key in seen:
            continue
        seen.add(key)
        result.append(name)
    return result


def request_json(
    url: str,
    *,
    data: bytes | None = None,
    headers: dict[str, str] | None = None,
    retries: int = 6,
) -> dict[str, Any]:
    request_headers = {"User-Agent": USER_AGENT, "Accept": "application/json"}
    if headers:
        request_headers.update(headers)
    last_error: Exception | None = None
    for attempt in range(retries):
        try:
            request = urllib.request.Request(url, data=data, headers=request_headers)
            with urllib.request.urlopen(request, timeout=60) as response:
                return json.loads(response.read().decode("utf-8"))
        except urllib.error.HTTPError as exc:
            last_error = exc
            if exc.code == 429 and attempt < retries - 1:
                retry_after = exc.headers.get("Retry-After", "15")
                try:
                    wait_seconds = max(5, int(retry_after))
                except ValueError:
                    wait_seconds = 15
                time.sleep(min(wait_seconds, 45))
                continue
            if attempt == retries - 1:
                break
            time.sleep(2 ** attempt)
        except (urllib.error.URLError, TimeoutError, json.JSONDecodeError) as exc:
            last_error = exc
            if attempt == retries - 1:
                break
            time.sleep(1.5 ** attempt)
    raise RuntimeError(f"Request failed: {url}") from last_error


def cached_json(path: Path, fetch: callable) -> dict[str, Any]:
    if path.exists() and path.stat().st_size > 2:
        return json.loads(path.read_text(encoding="utf-8"))
    payload = fetch()
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(
        json.dumps(payload, ensure_ascii=False, indent=2),
        encoding="utf-8",
    )
    time.sleep(REQUEST_DELAY_SECONDS)
    return payload


def fetch_candidates(raw_dir: Path, candidate_count: int) -> list[dict[str, Any]]:
    rows: list[dict[str, Any]] = []
    per_page = 200
    page = 1
    while len(rows) < candidate_count:
        query = urllib.parse.urlencode(
            {
                "place_id": ASIA_PLACE_ID,
                "taxon_id": PLANTAE_TAXON_ID,
                "quality_grade": "research",
                "per_page": per_page,
                "page": page,
                "locale": "en",
            }
        )
        url = f"{INAT_API}/observations/species_counts?{query}"
        path = raw_dir / f"species_counts_{page:03d}.json"
        payload = cached_json(path, lambda url=url: request_json(url))
        batch = payload.get("results", [])
        if not batch:
            break
        rows.extend(
            {
                "inat_taxon_id": int(item["taxon"]["id"]),
                "asia_observations": int(item.get("count") or 0),
                "scientific_name": clean_text(item["taxon"].get("name")),
                "rank": clean_text(item["taxon"].get("rank")),
                "global_observations": int(item["taxon"].get("observations_count") or 0),
                "english_name_inat": clean_text(item["taxon"].get("preferred_common_name")),
                "establishment_status": clean_text(
                    item["taxon"].get("preferred_establishment_means")
                    or (
                        item["taxon"].get("establishment_means", {}).get(
                            "establishment_means"
                        )
                        if isinstance(item["taxon"].get("establishment_means"), dict)
                        else ""
                    )
                ),
                "inat_taxon_url": f"https://www.inaturalist.org/taxa/{item['taxon']['id']}",
            }
            for item in batch
        )
        if len(batch) < per_page:
            break
        page += 1

    species = [row for row in rows if row["rank"] == "species"]
    deduped = {row["inat_taxon_id"]: row for row in species}
    ordered = sorted(
        deduped.values(),
        key=lambda row: (-row["asia_observations"], row["scientific_name"]),
    )
    for index, row in enumerate(ordered, start=1):
        row["asia_observation_rank"] = index
    return ordered[:candidate_count]


def fetch_taxon_details(
    candidates: list[dict[str, Any]], raw_dir: Path
) -> dict[int, dict[str, Any]]:
    details: dict[int, dict[str, Any]] = {}
    ids = [row["inat_taxon_id"] for row in candidates]
    batches = [
        ids[start : start + DETAIL_BATCH_SIZE]
        for start in range(0, len(ids), DETAIL_BATCH_SIZE)
    ]
    for number, batch in enumerate(batches, start=1):
        id_text = ",".join(str(item) for item in batch)
        query = urllib.parse.urlencode({"locale": "zh-TW", "include": "names"})
        url = f"{INAT_API}/taxa/{id_text}?{query}"
        path = raw_dir / f"taxon_details_zh_{number:03d}.json"
        payload = cached_json(path, lambda url=url: request_json(url))
        for taxon in payload.get("results", []):
            details[int(taxon["id"])] = taxon
    return details


def parse_wikipedia_url(url: str) -> tuple[str, str] | None:
    if not url:
        return None
    parsed = urllib.parse.urlparse(url)
    host = parsed.hostname or ""
    if ".wikipedia.org" not in host or "/wiki/" not in parsed.path:
        return None
    language = host.split(".")[0]
    title = urllib.parse.unquote(parsed.path.split("/wiki/", 1)[1]).replace("_", " ")
    return language, title


def fetch_wikidata_ids(
    candidates: list[dict[str, Any]],
    details: dict[int, dict[str, Any]],
    raw_dir: Path,
) -> dict[int, str]:
    page_requests: dict[str, list[tuple[int, str]]] = defaultdict(list)
    for row in candidates:
        detail = details.get(row["inat_taxon_id"], {})
        parsed = parse_wikipedia_url(detail.get("wikipedia_url", ""))
        if parsed:
            language, title = parsed
            page_requests[language].append((row["inat_taxon_id"], title))

    result: dict[int, str] = {}
    for language in sorted(page_requests):
        entries = page_requests[language]
        for start in range(0, len(entries), WIKIPEDIA_BATCH_SIZE):
            batch = entries[start : start + WIKIPEDIA_BATCH_SIZE]
            titles = "|".join(title for _, title in batch)
            query = urllib.parse.urlencode(
                {
                    "action": "query",
                    "prop": "pageprops",
                    "ppprop": "wikibase_item",
                    "redirects": 1,
                    "titles": titles,
                    "format": "json",
                    "formatversion": 2,
                }
            )
            url = f"https://{language}.wikipedia.org/w/api.php?{query}"
            number = start // WIKIPEDIA_BATCH_SIZE + 1
            path = raw_dir / "wikipedia" / f"{language}_{number:03d}.json"
            payload = cached_json(path, lambda url=url: request_json(url))
            query_data = payload.get("query", {})

            aliases: dict[str, str] = {}
            for item in query_data.get("normalized", []):
                aliases[item["from"].casefold()] = item["to"]
            for item in query_data.get("redirects", []):
                aliases[item["from"].casefold()] = item["to"]

            resolved_titles: dict[str, str] = {}
            for page in query_data.get("pages", []):
                qid = page.get("pageprops", {}).get("wikibase_item")
                if page.get("title") and qid:
                    resolved_titles[page["title"].casefold()] = qid

            for taxon_id, original_title in batch:
                title_key = original_title.casefold()
                resolved = aliases.get(title_key, original_title)
                qid = resolved_titles.get(resolved.casefold())
                if qid:
                    result[taxon_id] = qid
    return result


def fetch_wikidata_names(
    qids: Iterable[str], raw_dir: Path
) -> tuple[dict[str, list[str]], dict[str, list[str]]]:
    chinese: dict[str, list[str]] = defaultdict(list)
    english: dict[str, list[str]] = defaultdict(list)
    unique_qids = sorted(set(qids))
    for start in range(0, len(unique_qids), WIKIDATA_BATCH_SIZE):
        batch = unique_qids[start : start + WIKIDATA_BATCH_SIZE]
        values = " ".join(f"wd:{qid}" for qid in batch)
        query = f"""
SELECT ?item ?label ?alias WHERE {{
  VALUES ?item {{ {values} }}
  {{
    ?item rdfs:label ?label .
    FILTER(LANG(?label) IN ("en", "zh", "zh-hans", "zh-hant", "zh-tw", "zh-hk"))
  }}
  UNION
  {{
    ?item skos:altLabel ?alias .
    FILTER(LANG(?alias) IN ("en", "zh", "zh-hans", "zh-hant", "zh-tw", "zh-hk"))
  }}
}}
"""
        body = urllib.parse.urlencode({"query": query, "format": "json"}).encode("utf-8")
        number = start // WIKIDATA_BATCH_SIZE + 1
        path = raw_dir / "wikidata" / f"names_{number:03d}.json"
        payload = cached_json(
            path,
            lambda body=body: request_json(
                WIKIDATA_ENDPOINT,
                data=body,
                headers={"Content-Type": "application/x-www-form-urlencoded"},
            ),
        )
        for binding in payload.get("results", {}).get("bindings", []):
            item_url = binding.get("item", {}).get("value", "")
            qid = item_url.rsplit("/", 1)[-1]
            value_node = binding.get("label") or binding.get("alias") or {}
            value = clean_text(value_node.get("value", ""))
            language = value_node.get("xml:lang", "")
            if not value:
                continue
            if language == "en":
                english[qid].append(value)
            elif language in {"zh-hant", "zh-tw", "zh-hk"} and HAN_RE.search(value):
                chinese[qid].append(value)
            elif language in {"zh", "zh-hans"} and HAN_RE.search(value):
                normalized, _ = normalize_chinese(value, convert=True)
                chinese[qid].append(normalized)
    return chinese, english


def wikipedia_aliases(summary: str) -> tuple[list[str], list[str]]:
    chinese: list[str] = []
    english: list[str] = []
    for fragment in BOLD_RE.findall(summary or ""):
        value = clean_text(fragment)
        if not value:
            continue
        if HAN_RE.search(value):
            chinese.append(value)
        elif re.search(r"[A-Za-z]", value):
            english.append(value)
    return chinese, english


def normalize_chinese(value: str, *, convert: bool = True) -> tuple[str, bool]:
    text = clean_text(value)
    if not text or CHINESE_CONVERTER is None or not convert:
        return text, False
    converted = CHINESE_CONVERTER.convert(text)
    return converted, converted != text


def build_rows(
    candidates: list[dict[str, Any]],
    details: dict[int, dict[str, Any]],
    qids: dict[int, str],
    wikidata_chinese: dict[str, list[str]],
    wikidata_english: dict[str, list[str]],
    target: int,
) -> list[dict[str, Any]]:
    rows: list[dict[str, Any]] = []
    for candidate in candidates:
        taxon_id = candidate["inat_taxon_id"]
        detail = details.get(taxon_id, {})
        qid = qids.get(taxon_id, "")

        primary_zh_raw = clean_text(detail.get("preferred_common_name"))
        if not HAN_RE.search(primary_zh_raw):
            primary_zh_raw = ""
        primary_zh, _ = normalize_chinese(primary_zh_raw, convert=False)

        summary_zh_raw, summary_en = wikipedia_aliases(
            detail.get("wikipedia_summary", "")
        )
        summary_zh = [
            value
            for value in summary_zh_raw
            if normalize_chinese(value, convert=True)[0] == value
        ]
        zh_pool = [
            *summary_zh,
            *(wikidata_chinese.get(qid, []) if qid else []),
        ]
        normalized_zh_pool = [normalize_chinese(item)[0] for item in zh_pool]

        primary_en_candidates = [
            candidate.get("english_name_inat", ""),
            detail.get("english_common_name", ""),
            detail.get("preferred_common_name", "")
            if not HAN_RE.search(clean_text(detail.get("preferred_common_name", "")))
            else "",
        ]
        primary_en = next(
            (
                clean_text(item)
                for item in primary_en_candidates
                if clean_text(item)
                and clean_text(item).casefold() != candidate["scientific_name"].casefold()
            ),
            "",
        )

        en_pool = [
            *summary_en,
            *(wikidata_english.get(qid, []) if qid else []),
        ]
        zh_aliases = unique_names(normalized_zh_pool, exclude=[primary_zh])
        en_aliases = unique_names(en_pool, exclude=[primary_en, candidate["scientific_name"]])

        if not primary_zh or not primary_en or not candidate["scientific_name"]:
            continue

        zh_source = "iNaturalist zh-TW primary name"

        if qid and wikidata_chinese.get(qid):
            zh_source += "; aliases from Wikidata"
        if summary_zh:
            zh_source += "; aliases from Chinese Wikipedia summary, OpenCC-normalized"

        rows.append(
            {
                "entry_id": len(rows) + 1,
                "asia_observation_rank": candidate["asia_observation_rank"],
                "english_name": primary_en,
                "traditional_chinese_name": primary_zh,
                "scientific_name": candidate["scientific_name"],
                "other_english_names": "; ".join(en_aliases[:10]),
                "other_chinese_names": "; ".join(zh_aliases[:10]),
                "asia_research_grade_observations": candidate["asia_observations"],
                "global_observations": candidate["global_observations"],
                "establishment_status_in_asia": candidate["establishment_status"] or "unknown",
                "names_sources": zh_source,
                "inat_taxon_id": taxon_id,
                "wikidata_qid": qid,
                "inat_taxon_url": candidate["inat_taxon_url"],
                "wikidata_url": f"https://www.wikidata.org/wiki/{qid}" if qid else "",
                "wikipedia_url": detail.get("wikipedia_url", ""),
            }
        )
        if len(rows) % 200 == 0:
            print(f"Built {len(rows):,} complete rows...")
        if len(rows) >= target:
            break
    return rows


def write_outputs(rows: list[dict[str, Any]], output_dir: Path) -> Path:
    output_dir.mkdir(parents=True, exist_ok=True)
    dataframe = pd.DataFrame(rows)
    csv_path = output_dir / "asian_plants_en_zh_hant.csv"
    dataframe.to_csv(csv_path, index=False, encoding="utf-8-sig")
    return csv_path


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--target", type=int, default=DEFAULT_TARGET)
    args = parser.parse_args()
    if not 1500 <= args.target <= 2000:
        raise SystemExit("--target must be between 1500 and 2000")

    raw_dir = PROJECT_DIR / "data" / "raw"
    output_dir = PROJECT_DIR / "data" / "processed"
    candidate_count = args.target + CANDIDATE_BUFFER

    print(f"Fetching top {candidate_count:,} Asia plant candidates...")
    candidates = fetch_candidates(raw_dir, candidate_count)
    print(f"Retained {len(candidates):,} species candidates.")

    print("Fetching Traditional Chinese names and Wikipedia summaries...")
    details = fetch_taxon_details(candidates, raw_dir)
    print(f"Retrieved {len(details):,} localized taxon records.")

    print("Resolving Wikidata item IDs...")
    qids = fetch_wikidata_ids(candidates, details, raw_dir)
    print(f"Resolved {len(qids):,} Wikidata items.")

    print("Fetching English and Chinese aliases from Wikidata...")
    wikidata_zh, wikidata_en = fetch_wikidata_names(qids.values(), raw_dir)

    print(f"Building {args.target:,} complete English–Traditional Chinese rows...")
    rows = build_rows(
        candidates,
        details,
        qids,
        wikidata_zh,
        wikidata_en,
        args.target,
    )
    if len(rows) < args.target:
        raise SystemExit(
            f"Only built {len(rows):,} complete rows; increase CANDIDATE_BUFFER."
        )

    csv_path = write_outputs(rows, output_dir)
    print(f"Wrote {len(rows):,} rows to data/processed/{csv_path.name}")


if __name__ == "__main__":
    main()
