from __future__ import annotations

import csv
import json
import random
import re
import sys
from collections import Counter
from pathlib import Path
from typing import Any

PROJECT_DIR = Path(__file__).resolve().parent
INPUT_CSV = PROJECT_DIR / "data" / "processed" / "asian_plants_en_zh_hant.csv"
OUTPUT_CSV = PROJECT_DIR / "data" / "processed" / "corpus_500_en_zh_hant.csv"
OUTPUT_METADATA = PROJECT_DIR / "data" / "processed" / "corpus_500_metadata.json"
SITE_JSON = PROJECT_DIR / "site" / "data" / "corpus_500.json"
SITE_JS = PROJECT_DIR / "site" / "corpus.js"

SAMPLE_SIZE = 500
SAMPLE_SEED = 2026
MANUAL_CHECK_SIZE = 50
MANUAL_CHECK_SEED = 2027
SOURCE_DATE = "2026-11-26"
CREATED_DATE = "2026-12-18"
SOURCE_CORPUS = "iNaturalist Asia plant-name snapshot"

CATEGORIES: dict[str, dict[str, str]] = {
    "direct_description": {
        "number": "01",
        "en": "Direct & descriptive",
        "zh_hant": "直接描述對應",
    },
    "reframed_description": {
        "number": "02",
        "en": "Reframed, but still descriptive",
        "zh_hant": "描述重點轉移",
    },
    "figurative_cultural": {
        "number": "03",
        "en": "Figurative or culturally motivated",
        "zh_hant": "比喻或文化聯想對應",
    },
    "phonetic_loan": {
        "number": "04",
        "en": "Phonetic (sound-based) or hybrid loan",
        "zh_hant": "音譯、音意合譯或借用對應",
    },
    "unclear_unresolved": {
        "number": "05",
        "en": "Unclear or unresolved",
        "zh_hant": "不清楚或未解決的對應",
    },
}

# These worked cases are written into the draft codebook. They are kept as an
# explicit audit trail because a rule-assisted classifier should not silently
# decide nuanced figurative, loan, or boundary examples from character overlap.
WORKED_CASES: dict[int, tuple[str, str, str]] = {
    1: ("reframed_description", "high", "Worked boundary: white ↔ large-flowered; flower description is foregrounded on both sides."),
    2: ("unclear_unresolved", "high", "Worked case: paper/mulberry ↔ 構樹 has no transparent shared descriptive component."),
    3: ("reframed_description", "high", "Worked case: daisy ↔ 長柄菊 shifts from a flower-type label to long-stalk chrysanthemum."),
    4: ("reframed_description", "high", "Worked boundary: Scots ↔ Europe and red-pine emphasis change the descriptive framing."),
    5: ("reframed_description", "high", "Worked case: creeping habit ↔ yellow flowers foreground different observable cues."),
    9: ("unclear_unresolved", "low", "Worked boundary: elephant-ear metaphor ↔ 血桐 has no evidenced image bridge; pending human validation."),
    10: ("direct_description", "high", "Worked case: white ↔ 白 is shared; clover is rendered descriptively as three-leaf herb."),
    13: ("figurative_cultural", "high", "Worked case: sensitive ↔ 含羞 both personify the plant's response."),
    277: ("direct_description", "high", "Worked case: prickly ↔ 刺 and wild rose ↔ 薔薇 retain the same descriptive core."),
    357: ("unclear_unresolved", "high", "One source name maps to three Chinese alternatives separated by 、."),
    583: ("unclear_unresolved", "low", "Worked boundary: coffee senna ↔ 望江南 lacks a transparent cross-linguistic link; pending human validation."),
    645: ("unclear_unresolved", "low", "Worked boundary: touch-me-not balsam ↔ 水金鳳 lacks an evidenced bridge; pending human validation."),
    687: ("phonetic_loan", "medium", "Worked historical loan: 羅望子 is commonly treated as a sound-based regional loan; verify etymology in the report."),
    731: ("unclear_unresolved", "high", "target_text contains a parenthetical alternative name."),
    1012: ("unclear_unresolved", "high", "Worked case: common hibiscus ↔ 木槿 is an established conventional name."),
    1077: ("figurative_cultural", "high", "Worked case: firecracker ↔ 炮竹 retains the same object metaphor."),
    1170: ("figurative_cultural", "high", "Worked case: snake ↔ tiger-tail shifts the animal image while keeping figurative motivation."),
    1209: ("phonetic_loan", "high", "Worked hybrid loan: coffee ↔ 咖啡 + 樹 (semantic classifier)."),
    1312: ("figurative_cultural", "high", "Worked cultural re-motivation: eponym Poinsettia ↔ 聖誕紅 (Christmas-red association)."),
    1392: ("reframed_description", "high", "Worked boundary: horse ↔ European replaces a modifier; 薄荷 is not counted as a direct sound match in this pair."),
    1464: ("phonetic_loan", "high", "Worked hybrid loan: cacao ↔ 可可 + 樹 (semantic classifier)."),
    1724: ("unclear_unresolved", "high", "target_text lists three Chinese alternatives separated by commas."),
}

# concept -> (English tokens, Traditional Chinese forms). Generic plant heads
# are intentionally not counted as semantic overlap because Chinese names add
# them routinely as classifiers (e.g. 樹, 草, 花).
CONCEPTS: dict[str, tuple[tuple[str, ...], tuple[str, ...]]] = {
    "white": (("white", "snowy"), ("白",)),
    "red": (("red", "crimson", "scarlet"), ("紅", "赤", "朱")),
    "yellow": (("yellow",), ("黃", "黄")),
    "golden": (("golden", "gold"), ("金",)),
    "black": (("black", "dark"), ("黑", "烏")),
    "blue": (("blue", "bluemink"), ("藍", "蓝")),
    "purple": (("purple", "violet", "lavender"), ("紫",)),
    "pink": (("pink",), ("粉",)),
    "orange": (("orange",), ("橙", "橘")),
    "green": (("green",), ("綠", "绿")),
    "silver": (("silver", "silvery"), ("銀",)),
    "brown": (("brown", "brownish"), ("褐", "棕")),
    "grey": (("gray", "grey"), ("灰",)),
    "large": (("giant", "large", "larger", "big", "bigger", "great", "greater", "huge", "maximum", "maxima", "largeflower", "largeleaf", "bigleaf"), ("大", "巨", "碩")),
    "small": (("small", "little", "dwarf", "tiny", "miniature", "smallflower", "smallleaf"), ("小", "矮", "微")),
    "long": (("long", "longleaf", "longleaved"), ("長", "长")),
    "short": (("short",), ("短",)),
    "tall": (("tall", "high", "towering"), ("高",)),
    "broad": (("broad", "broadleaf", "broadleaved", "wide", "wideleaf"), ("闊", "寬", "廣", "宽")),
    "round": (("round", "roundleaf", "roundleaved", "circular"), ("圓", "圆")),
    "narrow": (("narrow", "narrowleaf", "slender", "thin", "linear"), ("細", "細", "狹", "窄", "瘦")),
    "thick": (("thick", "thickleaf"), ("厚", "粗")),
    "flat": (("flat", "even"), ("扁", "平")),
    "prostrate": (("prostrate", "prostrata", "creeping", "trailing"), ("匍", "匐", "蔓", "爬", "臥", "卧", "伏")),
    "climbing": (("climbing", "climber", "twining", "scandent"), ("攀", "藤", "蔓", "纏", "缠")),
    "floating": (("floating", "floatingleaf"), ("浮",)),
    "water": (("water", "aquatic", "hydro", "pond", "lake"), ("水", "池", "湖", "潭", "塘")),
    "wetland": (("marsh", "swamp", "bog", "wetland", "waterside"), ("澤", "澤", "沼", "濕", "溼", "濕地")),
    "coastal": (("sea", "marine", "coastal", "beach", "shore", "seashore", "mangrove"), ("海", "濱", "岸", "沙", "紅樹")),
    "mountain": (("mountain", "mount", "montane", "alpine", "highland", "hill"), ("山", "峰", "嶺", "高")),
    "rocky": (("rock", "rocky", "stone", "cliff", "saxatile"), ("岩", "石", "崖")),
    "forest": (("forest", "woodland", "woods", "rainforest", "jungle"), ("林", "森", "林")),
    "field": (("field", "meadow", "pasture", "prairie", "grassland", "rangeland"), ("野", "田", "原", "牧", "甸")),
    "roadside": (("roadside", "road", "way", "ruderal", "waste"), ("路", "道", "荒")),
    "garden": (("garden", "cultivated", "ornamental", "domestic"), ("園", "栽", "家", "圃")),
    "dry": (("dry", "desert", "arid", "xeric"), ("旱", "沙", "漠", "乾", "燥", "干")),
    "island": (("island", "insular"), ("島", "嶼", "屿")),
    "valley": (("valley", "gully"), ("谷", "溪谷")),
    "river": (("river", "stream", "brook", "fluvial", "riparian"), ("溪", "河", "川", "江", "澗")),
    "cliff": (("cliff", "cliffside"), ("崖", "壁")),
    "china": (("china", "chinese", "sino", "cathay"), ("中國", "中華", "華夏", "中土")),
    "taiwan": (("taiwan", "taiwanese", "formosan", "formosana"), ("臺", "台", "臺灣", "台灣")),
    "japan": (("japan", "japanese", "japonica", "japonicum"), ("日", "日本")),
    "india": (("india", "indian", "indica", "indicum"), ("印", "印度")),
    "africa": (("africa", "african", "africana"), ("非", "非洲")),
    "asia": (("asia", "asian", "asiatic", "asiatica", "oriental", "eastern", "east"), ("亞", "亞洲", "東", "东方")),
    "europe": (("europe", "european", "europaea", "europaeum"), ("歐", "歐洲")),
    "scots": (("scots", "scotland", "scottish"), ("蘇格蘭", "蘇格")),
    "siberia": (("siberia", "siberian", "sibirica"), ("西伯", "西伯利亞")),
    "himalaya": (("himalaya", "himalayan"), ("喜馬", "喜馬拉雅")),
    "brazil": (("brazil", "brazilian"), ("巴西",)),
    "mexico": (("mexico", "mexican"), ("墨西哥",)),
    "america": (("america", "american", "americas"), ("美洲", "美國")),
    "australia": (("australia", "australian"), ("澳洲", "澳大利亞")),
    "malay": (("malay", "malayan", "malaysia", "malaysian"), ("馬來", "马来")),
    "persia": (("persia", "persian"), ("波斯",)),
    "mediterranean": (("mediterranean",), ("地中海",)),
    "arctic": (("arctic", "boreal"), ("北極", "寒")),
    "western": (("western", "west", "occidental"), ("西",)),
    "northern": (("northern", "north", "boreal"), ("北",)),
    "southern": (("southern", "south", "austral"), ("南",)),
    "thorny": (("thorn", "thorny", "prickly", "spiny", "spine", "spiny", "spinous", "aculeate"), ("刺", "荊", "棘")),
    "hairy": (("hairy", "pubescent", "hirsute", "villous", "bearded", "shaggy", "woolly"), ("毛", "鬚", "須", "絨")),
    "fragrant": (("fragrant", "scented", "aromatic", "perfumed", "sweetly"), ("香", "芳")),
    "stinking": (("stinking", "fetid", "malodorous", "smelly"), ("臭", "腥")),
    "poisonous": (("poison", "poisonous", "toxic", "venomous"), ("毒",)),
    "naked": (("naked", "hairless", "glabrous", "smooth"), ("裸", "光", "滑")),
    "false": (("false", "bastard", "mock"), ("假", "偽", "伪")),
    "true": (("true",), ("真",)),
    "wild": (("wild",), ("野",)),
    "sacred": (("sacred", "holy", "blessed"), ("聖", "圣")),
    "spring": (("spring", "vernal"), ("春",)),
    "summer": (("summer", "aestival"), ("夏",)),
    "autumn": (("autumn", "fall", "autumnal"), ("秋",)),
    "winter": (("winter", "wintry"), ("冬",)),
    "night": (("night", "nocturnal", "nightshade"), ("夜", "晚")),
    "evening": (("evening", "vesper"), ("夕", "晚")),
    "morning": (("morning", "matutinal"), ("晨", "朝", "早")),
    "moon": (("moon", "lunar"), ("月",)),
    "sun": (("sun", "solar"), ("日", "陽", "阳")),
    "star": (("star", "starry", "stellar"), ("星",)),
    "wind": (("wind", "windy"), ("風", "风")),
    "fire": (("fire", "flame", "flaming", "burning", "torch"), ("火", "焰", "炎", "炬")),
    "smoke": (("smoke", "smoking", "fumatory"), ("煙", "烟")),
    "ice": (("ice", "icy", "frost"), ("冰", "霜")),
    "snow": (("snow", "snowy"), ("雪",)),
    "rain": (("rain", "rainy"), ("雨",)),
    "sweet": (("sweet", "sweetish"), ("甜", "甘")),
    "bitter": (("bitter",), ("苦",)),
    "sour": (("sour", "acidic", "acid"), ("酸", "醋", "酢")),
    "spicy": (("spicy", "hot", "pungent", "peppery"), ("辣", "辛", "椒")),
    "one": (("one", "single", "solitary", "mono", "uni"), ("一", "單", "单", "獨")),
    "two": (("two", "twin", "double", "bi"), ("二", "兩", "双", "雙", "對")),
    "three": (("three", "triple", "tri", "threelobe", "trilobe", "trilobed", "triloba", "trifoliate", "trifloiate", "tripartite", "tripartita"), ("三", "參")),
    "four": (("four", "tetra"), ("四",)),
    "five": (("five", "penta"), ("五",)),
    "six": (("six",), ("六",)),
    "seven": (("seven",), ("七",)),
    "eight": (("eight", "octo"), ("八",)),
    "nine": (("nine",), ("九",)),
    "ten": (("ten", "deca"), ("十",)),
    "hundred": (("hundred",), ("百",)),
    "thousand": (("thousand",), ("千",)),
    "many": (("many", "multiflora", "multiflorum", "poly", "dense", "denseflower"), ("多", "繁", "密", "眾")),
    "few": (("few", "pauciflora", "sparse"), ("少", "稀", "寡")),
    "cat": (("cat", "feline", "catmint"), ("貓", "猫")),
    "dog": (("dog", "canine"), ("狗", "犬")),
    "tiger": (("tiger", "tigrina", "tigrinum"), ("虎",)),
    "lion": (("lion", "leonine"), ("獅", "狮")),
    "elephant": (("elephant", "elephantine"), ("象",)),
    "snake": (("snake", "serpent", "ophio"), ("蛇",)),
    "fish": (("fish", "ichthyo"), ("魚", "鱼")),
    "bird": (("bird", "avian"), ("鳥", "鸟", "禽")),
    "crow": (("crow", "raven"), ("鴉", "鸦", "烏")),
    "butterfly": (("butterfly", "lepidopteran"), ("蝶", "蝴")),
    "bee": (("bee", "honeybee", "apian"), ("蜂", "蜜")),
    "spider": (("spider", "arachnid"), ("蛛", "蜘")),
    "frog": (("frog", "toad"), ("蛙", "蟾", "蛤")),
    "mouse": (("mouse", "mice", "rat", "murine"), ("鼠",)),
    "pig": (("pig", "hog", "swine", "porcine"), ("豬", "猪", "豚")),
    "cow": (("cow", "cattle", "bovine", "ox"), ("牛",)),
    "horse": (("horse", "equine"), ("馬", "马")),
    "goat": (("goat", "caprine"), ("羊",)),
    "duck": (("duck", "duckweed"), ("鴨", "鸭")),
    "goose": (("goose", "gooseneck"), ("鵝", "鹅")),
    "chicken": (("chicken", "hen", "cock", "rooster"), ("雞", "鸡")),
    "dragon": (("dragon", "draco"), ("龍", "龙")),
    "phoenix": (("phoenix",), ("鳳", "凤")),
    "monkey": (("monkey", "simian"), ("猴", "猿")),
    "hare": (("hare", "rabbit"), ("兔",)),
    "wolf": (("wolf", "lupine"), ("狼",)),
    "fox": (("fox", "vulpine"), ("狐",)),
    "bear": (("bear", "ursine"), ("熊",)),
    "deer": (("deer", "cervine"), ("鹿",)),
    "crab": (("crab",), ("蟹",)),
    "shrimp": (("shrimp", "prawn"), ("蝦", "虾")),
    "shell": (("shell", "shellfish"), ("貝", "螺")),
    "worm": (("worm", "earthworm"), ("蟲", "虫", "蚓")),
    "snail": (("snail", "slug"), ("蝸", "蜗", "蛞")),
    "ant": (("ant",), ("蟻", "蚁")),
    "peacock": (("peacock", "peahen", "pavo"), ("孔雀",)),
    "crane": (("crane",), ("鶴", "鹤")),
    "eagle": (("eagle", "hawk"), ("鷹", "鹰")),
    "owl": (("owl",), ("鴞", "猫头鹰")),
    "pigeon": (("pigeon", "dove"), ("鴿", "鸽")),
    "heart": (("heart", "heartleaf", "cordate", "cordifolia", "cordatum"), ("心",)),
    "sword": (("sword", "ensiform", "gladiate"), ("劍", "剑")),
    "arrow": (("arrow", "sagittate", "sagittifolia"), ("箭", "矢")),
    "bell": (("bell", "bellflower", "campanulate", "campanula"), ("鐘", "钟", "鈴", "铃")),
    "cup": (("cup", "cupflower", "calyx"), ("杯", "盅", "盞")),
    "umbrella": (("umbrella", "parasol", "peltate"), ("傘", "伞")),
    "fan": (("fan", "fanleaf", "flabellate"), ("扇",)),
    "feather": (("feather", "plume", "plumose"), ("羽", "翎")),
    "wing": (("wing", "winged", "pter"), ("翅", "翼")),
    "comb": (("comb", "pectinate"), ("梳",)),
    "needle": (("needle", "needlegrass"), ("針", "针")),
    "thread": (("thread", "filament", "filamentous", "filiformis"), ("線", "线", "絲", "丝")),
    "net": (("net", "reticulate", "reticulata", "netted"), ("網", "网")),
    "scale": (("scale", "scaly", "lepidote"), ("鱗", "鳞")),
    "tooth": (("tooth", "toothed", "dentate", "dentata"), ("齒", "齿", "牙")),
    "claw": (("claw", "unguis", "clawed"), ("爪",)),
    "horn": (("horn", "horned", "corniculate", "cornuta"), ("角",)),
    "tail": (("tail", "tailed", "caudate", "caudata"), ("尾",)),
    "tongue": (("tongue", "lingua", "lingulate"), ("舌",)),
    "ear": (("ear", "eared", "auricle", "auriculata"), ("耳",)),
    "eye": (("eye", "eyed", "ocellate"), ("眼", "目")),
    "hand": (("hand", "palmate"), ("手", "掌")),
    "foot": (("foot", "pedate", "pedata", "peduncle"), ("足", "腳", "脚")),
    "finger": (("finger", "digitate", "digitata"), ("指",)),
    "head": (("head", "headed", "capitata", "capitate"), ("頭", "头")),
    "hair": (("hair", "hairy", "capillaris", "capillary"), ("髮", "发", "毛", "絲")),
    "beard": (("beard", "bearded", "barbata", "barbatum"), ("鬚", "须", "髯")),
    "mouth": (("mouth", "stoma", "stomata"), ("口", "嘴")),
    "throat": (("throat", "gular"), ("喉",)),
}

PHONETIC_RULES: tuple[tuple[str, tuple[str, ...], str], ...] = (
    ("coffee", ("咖啡",), "coffee ↔ 咖啡 (phonetic loan) with a Chinese semantic classifier"),
    ("cacao", ("可可",), "cacao ↔ 可可 (phonetic loan) with a Chinese semantic classifier"),
    ("cocoa", ("可可",), "cocoa ↔ 可可 (phonetic loan) with a Chinese semantic classifier"),
    ("tamarind", ("羅望子",), "tamarind ↔ 羅望子 (historical regional loan; verify etymology)"),
)

FIGURATIVE_RULES: tuple[tuple[str, tuple[str, ...], str], ...] = (
    ("sensitive plant", ("含羞",), "both names use personification (sensitive / 含羞)"),
    ("firecracker", ("炮竹", "炮仗", "鞭炮"), "both names use a firecracker metaphor"),
    ("snake plant", ("虎尾",), "animal imagery shifts from snake to tiger-tail"),
    ("poinsettia", ("聖誕",), "English eponym ↔ Chinese Christmas-red cultural association"),
)

DELIMITER_RE = re.compile(r"[、,/;；()（）]")
SPACE_SEPARATED_NAMES_RE = re.compile(r"[\u3400-\u9fff]\s+[\u3400-\u9fff]")
REGIONAL_CONCEPTS = {
    "china",
    "taiwan",
    "japan",
    "india",
    "africa",
    "asia",
    "europe",
    "scots",
    "siberia",
    "himalaya",
    "brazil",
    "mexico",
    "america",
    "australia",
    "malay",
    "persia",
    "mediterranean",
    "arctic",
    "western",
    "northern",
    "southern",
}
INCIDENTAL_PLACE_STRINGS = ("土耳其", "烏拉圭", "烏克蘭", "馬達加斯加")


def read_rows() -> list[dict[str, str]]:
    with INPUT_CSV.open("r", encoding="utf-8-sig", newline="") as handle:
        rows = list(csv.DictReader(handle))
    ids = [int(row["entry_id"]) for row in rows]
    if len(rows) != 1800:
        raise ValueError(f"Expected the frozen 1,800-row frame, found {len(rows):,}.")
    if len(set(ids)) != len(ids):
        raise ValueError("Duplicate entry_id values in sampling frame.")
    return rows


def concept_hits(en_name: str, zh_name: str) -> tuple[list[str], list[str], list[str]]:
    normalized = en_name.casefold().replace("’", "'")
    normalized = re.sub(r"'s\b", "", normalized)
    tokens = set(re.findall(r"[a-z]+", normalized))
    zh_features = zh_name
    for incidental in INCIDENTAL_PLACE_STRINGS:
        zh_features = zh_features.replace(incidental, "")
    en_concepts: list[str] = []
    zh_concepts: list[str] = []
    for concept, (english_tokens, chinese_forms) in CONCEPTS.items():
        if tokens.intersection(english_tokens):
            en_concepts.append(concept)
        target_haystack = zh_name if concept in REGIONAL_CONCEPTS else zh_features
        if any(form in target_haystack for form in chinese_forms):
            zh_concepts.append(concept)
    shared = [concept for concept in en_concepts if concept in set(zh_concepts)]
    return en_concepts, zh_concepts, shared


def classify(row: dict[str, str]) -> tuple[str, str, str]:
    entry_id = int(row["entry_id"])
    en_name = row["english_name"].strip()
    zh_name = row["traditional_chinese_name"].strip()
    en_folded = en_name.casefold()

    # Structural one-to-many alignments override lexical strategy labels.
    delimiter_match = DELIMITER_RE.search(zh_name) or SPACE_SEPARATED_NAMES_RE.search(zh_name)
    if delimiter_match:
        delimiter = delimiter_match.group(0)
        return (
            "unclear_unresolved",
            "high",
            f"Rule U-5: target_text lists more than one name or a parenthetical variant (delimiter: {delimiter}).",
        )

    if entry_id in WORKED_CASES:
        return WORKED_CASES[entry_id]

    for needle, chinese_forms, explanation in PHONETIC_RULES:
        if needle in en_folded and any(form in zh_name for form in chinese_forms):
            return "phonetic_loan", "high", f"Rule L-4: {explanation}."

    for needle, chinese_forms, explanation in FIGURATIVE_RULES:
        if needle in en_folded and any(form in zh_name for form in chinese_forms):
            return "figurative_cultural", "high", f"Rule F-3: {explanation}."

    en_concepts, zh_concepts, shared = concept_hits(en_name, zh_name)
    if shared:
        rendered = ", ".join(shared)
        confidence = "high" if len(shared) >= 2 else "medium"
        return (
            "direct_description",
            confidence,
            f"Rule D-1: shared descriptive cue(s): {rendered}.",
        )
    if en_concepts and zh_concepts:
        return (
            "reframed_description",
            "low",
            f"Rule R-2: descriptive cues appear on both sides but do not match: English={en_concepts}; Chinese={zh_concepts}.",
        )
    if en_concepts or zh_concepts:
        side = f"English={en_concepts}" if en_concepts else f"Chinese={zh_concepts}"
        return (
            "unclear_unresolved",
            "low",
            f"Rule U-5: no shared cue detected; cues on one side only ({side}); validate by hand.",
        )
    return (
        "unclear_unresolved",
        "low",
        "Rule U-5: no transparent shared cue detected by the provisional lexicon; validate by hand.",
    )


def build_source(row: dict[str, str], row_number: int) -> dict[str, str]:
    taxon_id = row["inat_taxon_id"]
    qid = row["wikidata_qid"]
    url = row["inat_taxon_url"]
    source = (
        f"{SOURCE_CORPUS}; iNaturalist taxon {taxon_id}; "
        f"Wikidata {qid or 'not linked'}; snapshot {SOURCE_DATE}; {url}"
    )
    return {
        "corpus_id": f"C{row_number:04d}",
        "entry_id": int(row["entry_id"]),
        "source_text": row["english_name"],
        "target_text": row["traditional_chinese_name"],
        "source": source,
        "source_corpus": SOURCE_CORPUS,
        "source_id": f"iNaturalist:{taxon_id}; Wikidata:{qid or 'NA'}",
        "source_date": SOURCE_DATE,
        "source_url": url,
    }


def main() -> None:
    rows = read_rows()
    rng = random.Random(SAMPLE_SEED)
    sampled = rng.sample(rows, SAMPLE_SIZE)

    manual_rng = random.Random(MANUAL_CHECK_SEED)
    manual_ids = {
        int(row["entry_id"])
        for row in manual_rng.sample(sampled, MANUAL_CHECK_SIZE)
    }
    manual_order = {
        int(row["entry_id"]): index
        for index, row in enumerate(
            [row for row in sampled if int(row["entry_id"]) in manual_ids], start=1
        )
    }

    entries: list[dict[str, Any]] = []
    for row_number, row in enumerate(sampled, start=1):
        category, confidence, basis = classify(row)
        entry: dict[str, Any] = build_source(row, row_number)
        entry.update(
            {
                "category": category,
                "category_label_en": CATEGORIES[category]["en"],
                "category_label_zh_hant": CATEGORIES[category]["zh_hant"],
                "human_checked": "no",
                "checker_notes": "",
                "category_status": "ai_provisional_not_human_checked",
                "category_confidence": confidence,
                "category_basis": basis,
                "manual_check_sample": "yes" if int(row["entry_id"]) in manual_ids else "no",
                "manual_check_order": manual_order.get(int(row["entry_id"]), ""),
                "scientific_name": row["scientific_name"],
                "other_english_names": row["other_english_names"],
                "other_chinese_names": row["other_chinese_names"],
                "asia_observation_rank": int(row["asia_observation_rank"]),
                "asia_research_grade_observations": int(row["asia_research_grade_observations"]),
                "global_observations": int(row["global_observations"]),
                "establishment_status_in_asia": row["establishment_status_in_asia"],
                "names_sources": row["names_sources"],
                "inat_taxon_id": int(row["inat_taxon_id"]),
                "wikidata_qid": row["wikidata_qid"],
                "inat_taxon_url": row["inat_taxon_url"],
                "wikidata_url": row["wikidata_url"],
                "wikipedia_url": row["wikipedia_url"],
            }
        )
        entries.append(entry)

    # Deterministic validations on the generated annotation table.
    required = (
        "source_text",
        "target_text",
        "source",
        "source_corpus",
        "source_id",
        "source_date",
        "category",
        "human_checked",
    )
    if len(entries) != SAMPLE_SIZE:
        raise AssertionError("Incorrect sample size.")
    if len({entry["entry_id"] for entry in entries}) != SAMPLE_SIZE:
        raise AssertionError("Duplicate IDs in output sample.")
    if sum(entry["manual_check_sample"] == "yes" for entry in entries) != MANUAL_CHECK_SIZE:
        raise AssertionError("Incorrect manual-check subset size.")
    for entry in entries:
        for field in required:
            if not str(entry[field]).strip():
                raise AssertionError(f"Empty required field {field} in {entry['corpus_id']}")
        if entry["category"] not in CATEGORIES:
            raise AssertionError(f"Invalid category in {entry['corpus_id']}")
        if entry["human_checked"] != "no":
            raise AssertionError("No entry may be pre-marked as human checked.")
        if entry["source_date"] != SOURCE_DATE or str(entry["inat_taxon_id"]) not in entry["source"]:
            raise AssertionError(f"Incomplete provenance in {entry['corpus_id']}")

    category_counts = Counter(entry["category"] for entry in entries)
    confidence_counts = Counter(entry["category_confidence"] for entry in entries)
    metadata: dict[str, Any] = {
        "schema_version": "1.0",
        "created_date": CREATED_DATE,
        "title": "English–Traditional Chinese Plant-Name Correspondence Corpus",
        "unit": "One English primary common name paired with one Traditional Chinese primary name for the same iNaturalist taxon.",
        "sampling": {
            "frame": "The frozen 1,800-row file data/processed/asian_plants_en_zh_hant.csv, ranked by research-grade iNaturalist observations in Asia.",
            "method": "Simple random sample without replacement using Python random.Random(seed).sample over rows sorted as stored in the frame.",
            "seed": SAMPLE_SEED,
            "sample_size": SAMPLE_SIZE,
            "frame_size": len(rows),
            "inclusion_rule": "No additional filters; every row in the frozen 1,800-entry frame had a non-empty English and Traditional Chinese primary name and a taxon link.",
            "python": f"{sys.version_info.major}.{sys.version_info.minor}",
        },
        "manual_check": {
            "protocol": "Check each flagged entry against the linked iNaturalist taxon page and Wikidata/Wikipedia records; confirm both names, category, and any notes. Set human_checked to yes only after checking.",
            "seed": MANUAL_CHECK_SEED,
            "sample_size": MANUAL_CHECK_SIZE,
            "field_to_tick": "manual_check_sample",
            "checked_so_far": 0,
            "errors_found": None,
        },
        "provenance": {
            "source_corpus": SOURCE_CORPUS,
            "snapshot_date": SOURCE_DATE,
            "base_url": "https://www.inaturalist.org/taxa/{inat_taxon_id}",
            "secondary_name_sources": ["Wikidata aliases", "Chinese Wikipedia summary aliases normalized with OpenCC, with source strings protected"],
        },
        "annotation": {
            "status": "AI-assisted provisional draft; not human validated",
            "codebook_version": "0.4-draft",
            "human_checked_yes": 0,
            "human_checked_no": SAMPLE_SIZE,
            "category_counts": {key: category_counts.get(key, 0) for key in CATEGORIES},
            "confidence_counts": dict(sorted(confidence_counts.items())),
            "warning": "Rule-assisted labels are starting proposals only. The student must test the codebook, rewrite the definitions, recode disagreements, and personally validate the 50 flagged entries.",
        },
        "fields": {
            "source_text": "English primary common name from the frozen table.",
            "target_text": "Traditional Chinese primary name from the frozen table (traditional characters preserved, including any listed alternatives).",
            "source": "Human-readable provenance string containing corpus name, iNaturalist taxon ID, Wikidata ID, snapshot date, and URL.",
            "category": "Provisional codebook category ID (see codebook.html).",
            "human_checked": "yes/no; initially no for every entry, including the 50-entry required manual-check subset.",
            "manual_check_sample": "yes marks the fixed-seed 50-entry subset reserved for required personal verification.",
        },
    }

    payload = {"metadata": metadata, "entries": entries}
    OUTPUT_CSV.parent.mkdir(parents=True, exist_ok=True)
    SITE_JSON.parent.mkdir(parents=True, exist_ok=True)

    fieldnames = list(entries[0].keys())
    with OUTPUT_CSV.open("w", encoding="utf-8-sig", newline="") as handle:
        writer = csv.DictWriter(handle, fieldnames=fieldnames)
        writer.writeheader()
        writer.writerows(entries)

    OUTPUT_METADATA.write_text(json.dumps(metadata, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    SITE_JSON.write_text(json.dumps(payload, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    compact = json.dumps(payload, ensure_ascii=False, separators=(",", ":"))
    SITE_JS.write_text(f"window.CORPUS = {compact};\n", encoding="utf-8")

    print(
        json.dumps(
            {
                "output_csv": str(OUTPUT_CSV.relative_to(PROJECT_DIR)),
                "output_json": str(SITE_JSON.relative_to(PROJECT_DIR)),
                "sample_size": len(entries),
                "seed": SAMPLE_SEED,
                "manual_check_subset": sum(e["manual_check_sample"] == "yes" for e in entries),
                "category_counts": metadata["annotation"]["category_counts"],
                "confidence_counts": metadata["annotation"]["confidence_counts"],
            },
            ensure_ascii=True,
            indent=2,
        )
    )


if __name__ == "__main__":
    main()
