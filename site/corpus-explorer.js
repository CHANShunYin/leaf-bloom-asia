(() => {
  "use strict";

  const corpus = window.CORPUS;
  const entries = Array.isArray(corpus?.entries) ? corpus.entries : [];
  const metadata = corpus?.metadata || {};
  const i18n = window.LeafBloomI18n || {
    getLanguage: () => (document.documentElement.lang === "zh-Hant" ? "zh" : "en"),
    onChange() {},
  };
  const numberFormat = new Intl.NumberFormat("en-US");

  const CATEGORY_META = {
    direct_description: {
      number: "01",
      labelEn: "Direct & descriptive",
      labelZh: "直接描述對應",
      shortEn: "Direct",
      shortZh: "直接描述",
      colorVar: "direct",
    },
    reframed_description: {
      number: "02",
      labelEn: "Reframed, but still descriptive",
      labelZh: "描述重點轉移",
      shortEn: "Reframed",
      shortZh: "描述轉移",
      colorVar: "reframed",
    },
    figurative_cultural: {
      number: "03",
      labelEn: "Figurative or culturally motivated",
      labelZh: "比喻或文化聯想對應",
      shortEn: "Figurative",
      shortZh: "比喻文化",
      colorVar: "figurative",
    },
    phonetic_loan: {
      number: "04",
      labelEn: "Phonetic (sound-based) or hybrid loan",
      labelZh: "音譯、音意合譯或借用對應",
      shortEn: "Phonetic",
      shortZh: "音譯借用",
      colorVar: "phonetic",
    },
    unclear_unresolved: {
      number: "05",
      labelEn: "Unclear or unresolved",
      labelZh: "不清楚或未解決的對應",
      shortEn: "Unclear",
      shortZh: "未解決",
      colorVar: "unclear",
    },
  };
  const CATEGORY_ORDER = Object.keys(CATEGORY_META);

  const DEFAULTS = Object.freeze({
    q: "",
    category: "all",
    checked: "all",
    review: "all",
    sort: "corpus_id",
    dir: "asc",
    page: 1,
    size: 50,
    topn: 12,
    weight: 1,
  });
  const SORT_KEYS = new Set([
    "corpus_id",
    "source_text",
    "target_text",
    "scientific_name",
    "category",
    "human_checked",
    "asia_observation_rank",
  ]);
  const REVIEW_VALUES = new Set([
    "all",
    "checked",
    "fixed50",
    "browsing",
    "revised",
    "flagged",
  ]);
  const PAGE_SIZES = new Set([25, 50, 100]);

  const ENGLISH_STOP_WORDS = new Set([
    "common",
    "plant",
    "plants",
    "tree",
    "trees",
    "shrub",
    "shrubs",
    "herb",
    "herbs",
    "flower",
    "flowers",
    "flowering",
    "vine",
    "vines",
    "grass",
    "grasses",
    "the",
    "and",
    "with",
    "from",
  ]);
  const GENERIC_CHINESE = new Set([..."草花樹木藤葉子"]);

  const state = { ...DEFAULTS, selectedId: "", dialogId: "" };
  let toastTimer = 0;

  const byId = new Map(entries.map((entry) => [entry.corpus_id, entry]));
  for (const entry of entries) {
    entry._search = normalize(
      [
        entry.corpus_id,
        entry.entry_id,
        entry.source_text,
        entry.target_text,
        entry.scientific_name,
        entry.other_english_names,
        entry.other_chinese_names,
        entry.source,
        entry.source_id,
        entry.inat_taxon_id,
        entry.wikidata_qid,
        entry.category,
        entry.category_label_en,
        entry.category_label_zh_hant,
        CATEGORY_META[entry.category]?.labelEn,
        CATEGORY_META[entry.category]?.labelZh,
      ].join(" "),
    );
    entry._wc = countEnglishWords(entry.source_text);
    entry._cc = countChineseCharacters(entry.target_text);
  }

  const elements = {
    search: document.getElementById("corpus-query"),
    searchForm: document.getElementById("corpus-search-form"),
    clearSearch: document.getElementById("corpus-clear-search"),
    filterCategory: document.getElementById("filter-category"),
    filterChecked: document.getElementById("filter-checked"),
    filterReview: document.getElementById("filter-review"),
    reset: document.getElementById("corpus-reset"),
    exportTop: document.getElementById("corpus-export"),
    exportBottom: document.getElementById("corpus-export-bottom"),
    resultsSummary: document.getElementById("corpus-results-summary"),
    activeChips: document.getElementById("active-filter-chips"),
    scatterSvg: document.getElementById("length-scatter"),
    scatterStats: document.getElementById("scatter-stats"),
    scatterLegend: document.getElementById("scatter-legend"),
    scatterWrap: document.getElementById("scatter-wrap"),
    scatterTooltip: document.getElementById("scatter-tooltip"),
    treemap: document.getElementById("strategy-treemap"),
    treemapStatus: document.getElementById("treemap-status"),
    networkSvg: document.getElementById("name-network"),
    networkStatus: document.getElementById("network-status"),
    networkTopN: document.getElementById("network-topn"),
    networkTopNOutput: document.getElementById("network-topn-output"),
    networkWeight: document.getElementById("network-weight"),
    networkWeightOutput: document.getElementById("network-weight-output"),
    thead: document.getElementById("corpus-thead"),
    tbody: document.getElementById("corpus-tbody"),
    tableWrap: document.querySelector(".corpus-table-wrap"),
    empty: document.getElementById("corpus-empty"),
    emptyReset: document.getElementById("corpus-empty-reset"),
    pageSummary: document.getElementById("corpus-page-summary"),
    pageSize: document.getElementById("corpus-page-size"),
    pageLabel: document.getElementById("corpus-page-label"),
    prev: document.getElementById("corpus-prev"),
    next: document.getElementById("corpus-next"),
    dialog: document.getElementById("entry-dialog"),
    dialogContent: document.getElementById("entry-dialog-content"),
    dialogClose: document.getElementById("entry-dialog-close"),
    toast: document.getElementById("corpus-toast"),
  };

  function tr(en, zh) {
    return i18n.getLanguage() === "zh" ? zh : en;
  }

  function normalize(value) {
    return String(value ?? "")
      .normalize("NFKC")
      .toLowerCase()
      .replace(/\s+/g, " ")
      .trim();
  }

  function escapeHtml(value) {
    return String(value ?? "")
      .replaceAll("&", "&amp;")
      .replaceAll("<", "&lt;")
      .replaceAll(">", "&gt;")
      .replaceAll('"', "&quot;")
      .replaceAll("'", "&#039;");
  }

  function countEnglishWords(value) {
    return (String(value ?? "").match(/[A-Za-z]+(?:['’-][A-Za-z]+)*/g) || []).length;
  }

  function countChineseCharacters(value) {
    return [...String(value ?? "")].filter((char) => /[\u3400-\u9fff]/.test(char)).length;
  }

  function categoryLabel(category, short = false) {
    const meta = CATEGORY_META[category];
    if (!meta) return category;
    if (short) return tr(meta.shortEn, meta.shortZh);
    return tr(meta.labelEn, meta.labelZh);
  }

  function humanLabel(value) {
    return value === "yes" ? tr("✓ Yes", "✓ 是") : tr("× No", "× 否");
  }

  function safeInteger(raw, min, max, fallback) {
    const value = Number.parseInt(raw ?? "", 10);
    if (!Number.isFinite(value)) return fallback;
    return Math.min(max, Math.max(min, value));
  }

  function loadStateFromUrl() {
    const params = new URLSearchParams(window.location.search);
    const next = { ...DEFAULTS };
    next.q = (params.get("q") || "").trim();
    const category = params.get("category");
    if (category && CATEGORY_META[category]) next.category = category;
    const checked = params.get("checked");
    if (checked === "yes" || checked === "no") next.checked = checked;
    const review = params.get("review");
    if (review && REVIEW_VALUES.has(review)) next.review = review;
    const sort = params.get("sort");
    if (sort && SORT_KEYS.has(sort)) next.sort = sort;
    const dir = params.get("dir");
    if (dir === "asc" || dir === "desc") next.dir = dir;
    next.page = safeInteger(params.get("page"), 1, 100000, 1);
    const size = safeInteger(params.get("size"), 25, 100, 50);
    next.size = PAGE_SIZES.has(size) ? size : 50;
    next.topn = safeInteger(params.get("topn"), 6, 24, 12);
    next.weight = safeInteger(params.get("weight"), 1, 8, 1);
    Object.assign(state, next, { selectedId: "", dialogId: "" });
  }

  function writeStateToUrl() {
    const params = new URLSearchParams();
    if (state.q) params.set("q", state.q);
    if (state.category !== DEFAULTS.category) params.set("category", state.category);
    if (state.checked !== DEFAULTS.checked) params.set("checked", state.checked);
    if (state.review !== DEFAULTS.review) params.set("review", state.review);
    if (state.sort !== DEFAULTS.sort) params.set("sort", state.sort);
    if (state.dir !== DEFAULTS.dir) params.set("dir", state.dir);
    if (state.page !== DEFAULTS.page) params.set("page", String(state.page));
    if (state.size !== DEFAULTS.size) params.set("size", String(state.size));
    if (state.topn !== DEFAULTS.topn) params.set("topn", String(state.topn));
    if (state.weight !== DEFAULTS.weight) params.set("weight", String(state.weight));
    const query = params.toString();
    const nextUrl = `${window.location.pathname}${query ? `?${query}` : ""}${window.location.hash}`;
    window.history.replaceState(null, "", nextUrl);
  }

  function syncControls() {
    if (document.activeElement !== elements.search) elements.search.value = state.q;
    elements.clearSearch.hidden = !state.q;
    elements.filterCategory.value = state.category;
    elements.filterChecked.value = state.checked;
    elements.filterReview.value = state.review;
    elements.pageSize.value = String(state.size);
    elements.networkTopN.value = String(state.topn);
    elements.networkTopNOutput.textContent = String(state.topn);
    elements.networkWeight.value = String(state.weight);
    elements.networkWeightOutput.textContent = String(state.weight);
  }

  function matchesReviewSet(entry) {
    if (state.review === "all") return true;
    if (state.review === "checked") return entry.human_checked === "yes";
    if (state.review === "fixed50") return entry.manual_check_sample === "yes";
    if (state.review === "browsing") {
      return entry.human_checked === "yes" && entry.manual_check_sample !== "yes";
    }
    if (state.review === "revised") {
      return Boolean(entry.ai_category && entry.ai_category !== entry.category);
    }
    if (state.review === "flagged") return entry.review_decision === "no";
    return true;
  }

  function filteredEntries() {
    const query = normalize(state.q);
    return entries.filter((entry) => {
      if (query && !entry._search.includes(query)) return false;
      if (state.category !== "all" && entry.category !== state.category) return false;
      if (state.checked !== "all" && entry.human_checked !== state.checked) return false;
      return matchesReviewSet(entry);
    });
  }

  function sortedEntries(rows) {
    const direction = state.dir === "desc" ? -1 : 1;
    const key = state.sort;
    const valueFor = (entry) => {
      if (key === "category") return CATEGORY_ORDER.indexOf(entry.category);
      if (key === "human_checked") return entry.human_checked === "yes" ? 0 : 1;
      if (key === "asia_observation_rank") return Number(entry.asia_observation_rank) || 0;
      return entry[key] ?? "";
    };
    return [...rows].sort((a, b) => {
      const av = valueFor(a);
      const bv = valueFor(b);
      let result;
      if (typeof av === "number" && typeof bv === "number") result = av - bv;
      else if (key === "target_text") result = String(av).localeCompare(String(bv), "zh-Hant");
      else result = String(av).localeCompare(String(bv), "en", { numeric: true, sensitivity: "base" });
      if (result === 0) result = a.corpus_id.localeCompare(b.corpus_id);
      return result * direction;
    });
  }

  function mean(values) {
    return values.length ? values.reduce((sum, value) => sum + value, 0) / values.length : 0;
  }

  function pearson(valuesX, valuesY) {
    if (valuesX.length !== valuesY.length || valuesX.length < 2) return null;
    const mx = mean(valuesX);
    const my = mean(valuesY);
    let numerator = 0;
    let dx = 0;
    let dy = 0;
    for (let index = 0; index < valuesX.length; index += 1) {
      const x = valuesX[index] - mx;
      const y = valuesY[index] - my;
      numerator += x * y;
      dx += x * x;
      dy += y * y;
    }
    const denominator = Math.sqrt(dx * dy);
    return denominator ? numerator / denominator : null;
  }

  function statPill(label, value) {
    return `<span class="stat-pill"><strong>${escapeHtml(value)}</strong> ${escapeHtml(label)}</span>`;
  }

  function hashUnit(value) {
    let hash = 2166136261;
    for (let index = 0; index < value.length; index += 1) {
      hash ^= value.charCodeAt(index);
      hash = Math.imul(hash, 16777619);
    }
    return (hash >>> 0) / 4294967295;
  }

  function renderHeroStats() {
    const checked = entries.filter((entry) => entry.human_checked === "yes").length;
    const errors = Number(metadata?.manual_check?.errors_found ?? 9);
    document.getElementById("hero-count-entries").textContent = numberFormat.format(entries.length);
    document.getElementById("hero-count-checked").textContent = numberFormat.format(checked);
    document.getElementById("hero-count-errors").textContent = numberFormat.format(errors);
  }

  function renderSummary(rows) {
    elements.resultsSummary.textContent = tr(
      `Showing ${numberFormat.format(rows.length)} of ${numberFormat.format(entries.length)} entries`,
      `顯示 ${numberFormat.format(entries.length)} 筆中的 ${numberFormat.format(rows.length)} 筆`,
    );
    const chips = [];
    if (state.q) chips.push({ key: "q", label: `${tr("Search", "搜尋")}: “${state.q}”` });
    if (state.category !== "all") {
      chips.push({ key: "category", label: `${CATEGORY_META[state.category].number} ${categoryLabel(state.category, true)}` });
    }
    if (state.checked !== "all") {
      chips.push({ key: "checked", label: state.checked === "yes" ? tr("Human-checked", "已人工核對") : tr("Not yet checked", "尚未核對") });
    }
    if (state.review !== "all") {
      const reviewLabels = {
        checked: tr("Completed 51-entry check", "已完成的 51 筆核對"),
        fixed50: tr("Fixed-seed audit subset", "固定種子核對子集"),
        browsing: tr("Random-browsing checks", "隨機瀏覽核對"),
        revised: tr("Revised from AI category", "曾修訂 AI 類別"),
        flagged: tr("Reviewer name corrections (integrated)", "審核員名稱修訂（已整合）"),
      };
      chips.push({ key: "review", label: reviewLabels[state.review] });
    }
    if (state.sort !== DEFAULTS.sort || state.dir !== DEFAULTS.dir) {
      chips.push({ key: "sort", label: `${tr("Sort", "排序")}: ${state.sort} ${state.dir === "desc" ? "↓" : "↑"}` });
    }
    if (state.topn !== DEFAULTS.topn) {
      chips.push({ key: "topn", label: `${tr("Network top-N", "網絡顯示詞數")}: ${state.topn}` });
    }
    if (state.weight !== DEFAULTS.weight) {
      chips.push({ key: "weight", label: `${tr("Min link weight", "最低連線權重")}: ${state.weight}` });
    }
    elements.activeChips.innerHTML = chips
      .map(
        (chip) =>
          `<button class="active-filter-chip" type="button" data-clear-filter="${chip.key}" title="${escapeHtml(tr("Remove this condition", "移除這項條件"))}"><span>${escapeHtml(chip.label)}</span><span aria-hidden="true">×</span></button>`,
      )
      .join("");
  }

  function commit(options = {}) {
    const { resetPage = true } = options;
    if (resetPage) state.page = 1;
    writeStateToUrl();
    syncControls();
    renderAll();
  }

  function renderAll() {
    const rows = filteredEntries();
    renderHeroStats();
    renderSummary(rows);
    renderScatter(rows);
    renderTreemap(rows);
    renderNetwork(rows);
    renderTable(rows);
    if (elements.dialog.open && state.dialogId) renderEntryDialog(state.dialogId);
  }

  // ---------------------------------------------------------------------------
  // 1. Term-Length Scatterplot
  // ---------------------------------------------------------------------------

  function scatterMarkup(rows) {
    const width = 1000;
    const height = 470;
    const left = 74;
    const right = 34;
    const top = 24;
    const bottom = 64;
    const plotWidth = width - left - right;
    const plotHeight = height - top - bottom;
    const xScale = (value) => left + ((value - 0.5) / 5) * plotWidth;
    const yScale = (value) => top + ((10.5 - value) / 10) * plotHeight;
    const parts = [
      `<title id="scatter-svg-title">${escapeHtml(tr("Term-Length Scatterplot", "詞語長度散點圖"))}</title>`,
      `<desc id="scatter-svg-desc">${escapeHtml(tr("Scatterplot of English word count against Traditional Chinese character count.", "比較英文詞數與繁體中文字數的散點圖。"))}</desc>`,
    ];

    for (let tick = 1; tick <= 10; tick += 1) {
      const y = yScale(tick);
      parts.push(`<line class="scatter-grid-line" x1="${left}" y1="${y}" x2="${left + plotWidth}" y2="${y}" />`);
      parts.push(`<text class="scatter-tick" x="${left - 13}" y="${y + 5}" text-anchor="end">${tick}</text>`);
    }
    for (let tick = 1; tick <= 5; tick += 1) {
      const x = xScale(tick);
      parts.push(`<line class="scatter-grid-line" x1="${x}" y1="${top}" x2="${x}" y2="${top + plotHeight}" />`);
      parts.push(`<text class="scatter-tick" x="${x}" y="${top + plotHeight + 25}" text-anchor="middle">${tick}</text>`);
    }
    parts.push(`<line class="scatter-axis" x1="${left}" y1="${top + plotHeight}" x2="${left + plotWidth}" y2="${top + plotHeight}" />`);
    parts.push(`<line class="scatter-axis" x1="${left}" y1="${top}" x2="${left}" y2="${top + plotHeight}" />`);
    parts.push(
      `<text class="scatter-axis-label" x="${left + plotWidth / 2}" y="${height - 12}" text-anchor="middle">${escapeHtml(tr("English words in source_text", "source_text 的英文詞數"))}</text>`,
    );
    parts.push(
      `<text class="scatter-axis-label" transform="translate(20 ${top + plotHeight / 2}) rotate(-90)" text-anchor="middle">${escapeHtml(tr("Traditional Chinese characters in target_text", "target_text 的繁體中文字數"))}</text>`,
    );

    const ordered = [...rows].sort((a, b) => {
      const aLayer = a.human_checked === "yes" ? 1 : 0;
      const bLayer = b.human_checked === "yes" ? 1 : 0;
      if (aLayer !== bLayer) return aLayer - bLayer;
      return a.corpus_id.localeCompare(b.corpus_id);
    });
    for (const entry of ordered) {
      const jitterX = (hashUnit(`${entry.corpus_id}|x`) - 0.5) * 0.56;
      const jitterY = (hashUnit(`${entry.corpus_id}|y`) - 0.5) * 0.64;
      const cx = xScale(entry._wc + jitterX).toFixed(2);
      const cy = yScale(entry._cc + jitterY).toFixed(2);
      const radius = entry.human_checked === "yes" ? 7.6 : 6.2;
      const selected = entry.corpus_id === state.selectedId ? " is-selected" : "";
      const label = `${entry.source_text} → ${entry.target_text}; ${entry._wc} ${tr("English words", "個英文詞")}, ${entry._cc} ${tr("Chinese characters", "個中文字")}; ${categoryLabel(entry.category)}; ${tr("human-checked", "已人工核對")}: ${humanLabel(entry.human_checked)}`;
      parts.push(
        `<circle class="scatter-point${selected}" data-id="${escapeHtml(entry.corpus_id)}" data-category="${entry.category}" data-checked="${entry.human_checked}" cx="${cx}" cy="${cy}" r="${radius}" tabindex="-1" role="button" aria-label="${escapeHtml(label)}"><title>${escapeHtml(entry.source_text)} → ${escapeHtml(entry.target_text)}</title></circle>`,
      );
    }
    return parts.join("");
  }

  function renderScatter(rows) {
    const words = rows.map((entry) => entry._wc);
    const characters = rows.map((entry) => entry._cc);
    const correlation = pearson(words, characters);
    elements.scatterStats.innerHTML = [
      statPill(tr("entries in view", "目前條目"), numberFormat.format(rows.length)),
      statPill(tr("mean English words", "平均英文詞數"), rows.length ? mean(words).toFixed(2) : "—"),
      statPill(tr("mean Chinese characters", "平均中文字數"), rows.length ? mean(characters).toFixed(2) : "—"),
      statPill(tr("Pearson r", "皮爾森相關係數 r"), correlation === null ? "—" : correlation.toFixed(2)),
    ].join("");
    elements.scatterSvg.innerHTML = scatterMarkup(rows);

    const counts = Object.fromEntries(CATEGORY_ORDER.map((category) => [category, 0]));
    rows.forEach((entry) => {
      counts[entry.category] = (counts[entry.category] || 0) + 1;
    });
    const legend = [
      `<button class="legend-button" type="button" data-scatter-category="all" aria-pressed="${state.category === "all"}"><span class="legend-dot" style="--legend-color: var(--ink-soft)"></span>${escapeHtml(tr("All strategies", "全部策略"))}<span class="legend-count">${numberFormat.format(rows.length)}</span></button>`,
      ...CATEGORY_ORDER.map(
        (category) =>
          `<button class="legend-button" type="button" data-scatter-category="${category}" aria-pressed="${state.category === category}"><span class="legend-dot" style="--legend-color: var(--cat-${CATEGORY_META[category].colorVar})"></span>${escapeHtml(categoryLabel(category))}<span class="legend-count">${numberFormat.format(counts[category] || 0)}</span></button>`,
      ),
    ];
    elements.scatterLegend.innerHTML = legend.join("");
    hideScatterTooltip();
  }

  function showScatterTooltip(entry, clientX, clientY) {
    elements.scatterTooltip.innerHTML = `<strong>${escapeHtml(entry.source_text)} → ${escapeHtml(entry.target_text)}</strong>${escapeHtml(entry.scientific_name)}<br /><em>${escapeHtml(categoryLabel(entry.category))} · ${escapeHtml(humanLabel(entry.human_checked))}</em>`;
    const rect = elements.scatterWrap.getBoundingClientRect();
    const maxLeft = Math.max(8, rect.width - 280);
    const left = Math.min(maxLeft, Math.max(8, clientX - rect.left + 14));
    const top = Math.max(8, clientY - rect.top - 14);
    elements.scatterTooltip.style.left = `${left}px`;
    elements.scatterTooltip.style.top = `${top}px`;
    elements.scatterTooltip.hidden = false;
  }

  function hideScatterTooltip() {
    elements.scatterTooltip.hidden = true;
  }

  function closestScatterPoint(target) {
    return target instanceof Element ? target.closest(".scatter-point") : null;
  }

  function initializeScatterEvents() {
    elements.scatterSvg.addEventListener("pointermove", (event) => {
      const point = closestScatterPoint(event.target);
      if (!point) {
        hideScatterTooltip();
        return;
      }
      const entry = byId.get(point.dataset.id);
      if (entry) showScatterTooltip(entry, event.clientX, event.clientY);
    });
    elements.scatterSvg.addEventListener("pointerleave", hideScatterTooltip);
    elements.scatterSvg.addEventListener("click", (event) => {
      const point = closestScatterPoint(event.target);
      if (!point) return;
      const entry = byId.get(point.dataset.id);
      if (!entry) return;
      state.q = entry.source_text;
      state.selectedId = entry.corpus_id;
      state.page = 1;
      commit({ resetPage: false });
      showToast(
        tr(
          `Search set to “${entry.source_text}” — ${entry.target_text}`,
          `已搜尋「${entry.source_text}」——${entry.target_text}`,
        ),
      );
    });
    elements.scatterLegend.addEventListener("click", (event) => {
      const button = event.target instanceof Element ? event.target.closest("[data-scatter-category]") : null;
      if (!button) return;
      const requested = button.dataset.scatterCategory;
      state.category = requested === "all" || state.category === requested ? "all" : requested;
      state.selectedId = "";
      commit();
    });
  }

  // ---------------------------------------------------------------------------
  // 2. Naming-Strategy Treemap
  // ---------------------------------------------------------------------------

  function worstAspect(row, side) {
    const sum = row.reduce((total, item) => total + item.area, 0);
    const max = Math.max(...row.map((item) => item.area));
    const min = Math.min(...row.map((item) => item.area));
    if (!sum || !min) return Infinity;
    return Math.max((side * side * max) / (sum * sum), (sum * sum) / (side * side * min));
  }

  function squarify(items, width, height) {
    const total = items.reduce((sum, item) => sum + item.value, 0);
    if (!total || !items.length) return [];
    const scale = (width * height) / total;
    const remaining = items.map((item) => ({ ...item, area: item.value * scale }));
    const result = [];
    let x = 0;
    let y = 0;
    let w = width;
    let h = height;
    while (remaining.length && w > 0 && h > 0) {
      const side = Math.min(w, h);
      const row = [];
      while (remaining.length) {
        const candidate = [...row, remaining[0]];
        if (!row.length || worstAspect(candidate, side) <= worstAspect(row, side)) row.push(remaining.shift());
        else break;
      }
      const rowArea = row.reduce((sum, item) => sum + item.area, 0);
      if (w >= h) {
        const stripWidth = rowArea / h;
        let offsetY = y;
        row.forEach((item) => {
          const itemHeight = item.area / stripWidth;
          result.push({ ...item, x, y: offsetY, w: stripWidth, h: itemHeight });
          offsetY += itemHeight;
        });
        x += stripWidth;
        w -= stripWidth;
      } else {
        const stripHeight = rowArea / w;
        let offsetX = x;
        row.forEach((item) => {
          const itemWidth = item.area / stripHeight;
          result.push({ ...item, x: offsetX, y, w: itemWidth, h: stripHeight });
          offsetX += itemWidth;
        });
        y += stripHeight;
        h -= stripHeight;
      }
    }
    return result;
  }

  function renderTreemap(rows) {
    const groups = new Map();
    for (const entry of rows) {
      if (!groups.has(entry.category)) {
        groups.set(entry.category, { id: entry.category, total: 0, yes: 0, no: 0 });
      }
      const item = groups.get(entry.category);
      item.total += 1;
      if (entry.human_checked === "yes") item.yes += 1;
      else item.no += 1;
    }
    const items = CATEGORY_ORDER.map((category) => groups.get(category)).filter((item) => item && item.total > 0);
    items.sort((a, b) => b.total - a.total || CATEGORY_ORDER.indexOf(a.id) - CATEGORY_ORDER.indexOf(b.id));
    elements.treemapStatus.innerHTML = [
      statPill(tr("entries in view", "目前條目"), numberFormat.format(rows.length)),
      statPill(tr("visible strategies", "可見策略"), numberFormat.format(items.length)),
    ].join("");
    if (!items.length) {
      elements.treemap.innerHTML = `<div class="chart-empty">${escapeHtml(tr("No entries match the current filters.", "目前篩選沒有符合的條目。"))}</div>`;
      return;
    }
    const tiles = squarify(
      items.map((item) => ({ ...item, value: item.total })),
      1000,
      500,
    );
    elements.treemap.innerHTML = tiles
      .map((tile) => {
        const meta = CATEGORY_META[tile.id];
        const compact = tile.w < 135 || tile.h < 86;
        const tiny = tile.w < 58 || tile.h < 52;
        const label = categoryLabel(tile.id);
        const shortLabel = categoryLabel(tile.id, true);
        const children = [];
        if (tile.yes > 0) {
          children.push(
            `<button class="treemap-child is-checked" type="button" data-treemap-category="${tile.id}" data-treemap-checked="yes" style="flex-grow:${tile.yes}" aria-label="${escapeHtml(tr(`Filter ${label} and human-checked entries (${tile.yes})`, `篩選「${label}」及已人工核對條目（${tile.yes}）`))}"><span class="treemap-child-label">✓ ${escapeHtml(tr("checked", "已核對"))}</span><span class="treemap-child-count">${numberFormat.format(tile.yes)}</span></button>`,
          );
        }
        if (tile.no > 0) {
          children.push(
            `<button class="treemap-child is-unchecked" type="button" data-treemap-category="${tile.id}" data-treemap-checked="no" style="flex-grow:${tile.no}" aria-label="${escapeHtml(tr(`Filter ${label} and not-yet-checked entries (${tile.no})`, `篩選「${label}」及尚未核對條目（${tile.no}）`))}"><span class="treemap-child-label">${escapeHtml(tr("AI provisional", "AI 暫定"))}</span><span class="treemap-child-count">${numberFormat.format(tile.no)}</span></button>`,
          );
        }
        return `
          <div class="treemap-tile${compact ? " is-compact" : ""}${tiny ? " is-tiny" : ""}" data-category="${tile.id}" style="left:${((tile.x / 1000) * 100).toFixed(3)}%;top:${((tile.y / 500) * 100).toFixed(3)}%;width:${((tile.w / 1000) * 100).toFixed(3)}%;height:${((tile.h / 500) * 100).toFixed(3)}%">
            <button class="treemap-parent" type="button" data-treemap-category="${tile.id}" title="${escapeHtml(`${meta.number} · ${label} · ${tile.total} ${tr("entries", "筆")}`)}" aria-label="${escapeHtml(tr(`Filter category ${label} (${tile.total} entries)`, `篩選類別「${label}」（${tile.total} 筆）`))}">
              <span class="treemap-number">${meta.number}</span>
              <span class="treemap-category-name">${escapeHtml(shortLabel)}</span>
              <span class="treemap-count">${numberFormat.format(tile.total)}</span>
            </button>
            <div class="treemap-children">${children.join("")}</div>
          </div>`;
      })
      .join("");
  }

  function initializeTreemapEvents() {
    elements.treemap.addEventListener("click", (event) => {
      const button = event.target instanceof Element ? event.target.closest("[data-treemap-category]") : null;
      if (!button) return;
      const category = button.dataset.treemapCategory;
      const checked = button.dataset.treemapChecked;
      if (checked === "yes" || checked === "no") {
        const same = state.category === category && state.checked === checked;
        state.category = same ? "all" : category;
        state.checked = same ? "all" : checked;
      } else {
        state.category = state.category === category ? "all" : category;
      }
      state.selectedId = "";
      commit();
    });
  }

  // ---------------------------------------------------------------------------
  // 3. Bilingual Name-Component Network
  // ---------------------------------------------------------------------------

  function buildNetwork(rows, topN, minWeight) {
    const englishCounts = new Map();
    const chineseCounts = new Map();
    const edgeCounts = new Map();
    const increment = (map, key) => map.set(key, (map.get(key) || 0) + 1);

    for (const entry of rows) {
      const english = new Set(
        (String(entry.source_text).match(/[A-Za-z]+(?:['’-][A-Za-z]+)*/g) || [])
          .map((word) => word.toLowerCase())
          .filter((word) => word.length >= 3 && !ENGLISH_STOP_WORDS.has(word)),
      );
      const chinese = new Set(
        [...String(entry.target_text)].filter(
          (char) => /[\u3400-\u9fff]/.test(char) && !GENERIC_CHINESE.has(char),
        ),
      );
      english.forEach((word) => increment(englishCounts, word));
      chinese.forEach((char) => increment(chineseCounts, char));
      english.forEach((word) => {
        chinese.forEach((char) => increment(edgeCounts, `${word}\u0001${char}`));
      });
    }

    const topEntries = (map, count) =>
      [...map.entries()]
        .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
        .slice(0, count);
    const topEnglish = topEntries(englishCounts, topN);
    const topChinese = topEntries(chineseCounts, topN);
    const englishSet = new Set(topEnglish.map(([term]) => term));
    const chineseSet = new Set(topChinese.map(([term]) => term));
    const allEdges = [];
    let maxWeight = 1;
    for (const [key, weight] of edgeCounts.entries()) {
      const [english, chinese] = key.split("\u0001");
      if (!englishSet.has(english) || !chineseSet.has(chinese)) continue;
      allEdges.push({ english, chinese, weight });
      if (weight > maxWeight) maxWeight = weight;
    }
    const edges = allEdges.filter((edge) => edge.weight >= minWeight);
    const activeEnglish = new Set(edges.map((edge) => edge.english));
    const activeChinese = new Set(edges.map((edge) => edge.chinese));
    return {
      englishNodes: topEnglish.filter(([term]) => activeEnglish.has(term)).map(([term, count]) => ({ term, count })),
      chineseNodes: topChinese.filter(([term]) => activeChinese.has(term)).map(([term, count]) => ({ term, count })),
      edges,
      maxWeight,
      totalCandidateEdges: allEdges.length,
    };
  }

  function networkNodeMarkup(nodes, side, x, height, maxCount) {
    if (!nodes.length) return "";
    const top = 50;
    const usable = height - top * 2;
    return nodes
      .map((node, index) => {
        const y = nodes.length === 1 ? height / 2 : top + ((index + 0.5) / nodes.length) * usable;
        const radius =
          side === "en"
            ? 8 + Math.sqrt(node.count / maxCount) * 3.5
            : 11 + Math.sqrt(node.count / maxCount) * 6.5;
        const label = node.term;
        const labelX = side === "en" ? x - radius - 9 : x;
        const labelY = y + 4.5;
        const title = tr(`${label} · appears in ${node.count} name(s)`, `${label} · 出現於 ${node.count} 個名稱`);
        return `<g class="network-node network-node-${side}" data-term="${escapeHtml(node.term)}" data-language-side="${side}" tabindex="0" role="button" aria-label="${escapeHtml(title)}"><circle cx="${x}" cy="${y.toFixed(2)}" r="${radius.toFixed(2)}"></circle><text class="network-node-label" x="${labelX.toFixed(2)}" y="${labelY.toFixed(2)}">${escapeHtml(label)}</text><title>${escapeHtml(title)}</title></g>`;
      })
      .join("");
  }

  function renderNetwork(rows) {
    elements.networkTopNOutput.textContent = String(state.topn);
    elements.networkWeightOutput.textContent = String(state.weight);
    const graph = buildNetwork(rows, state.topn, state.weight);
    elements.networkStatus.innerHTML = [
      statPill(tr("English terms", "英文詞語"), numberFormat.format(graph.englishNodes.length)),
      statPill(tr("Chinese characters", "中文字"), numberFormat.format(graph.chineseNodes.length)),
      statPill(tr("visible links", "可見連線"), numberFormat.format(graph.edges.length)),
      statPill(tr("threshold", "門檻"), `≥ ${state.weight}`),
    ].join("");

    const title = `<title id="network-svg-title">${escapeHtml(tr("Bilingual Name-Component Network", "雙語名稱成分網絡"))}</title>`;
    const desc = `<desc id="network-svg-desc">${escapeHtml(tr("Network connecting frequent English name components to co-occurring Traditional Chinese characters.", "連結常見英文名稱成分與共同出現的繁體中文字的網絡。"))}</desc>`;
    if (!graph.edges.length) {
      elements.networkSvg.innerHTML = `${title}${desc}<text x="500" y="300" text-anchor="middle" fill="currentColor" font-size="18">${escapeHtml(tr("No links meet this threshold. Lower the minimum link weight or clear a filter.", "沒有連線達到此門檻。請降低最低連線權重或清除篩選。"))}</text>`;
      return;
    }

    const width = 1000;
    const height = 600;
    const positions = new Map();
    const englishX = 165;
    const chineseX = 845;
    const maxEnglish = Math.max(...graph.englishNodes.map((node) => node.count), 1);
    const maxChinese = Math.max(...graph.chineseNodes.map((node) => node.count), 1);
    graph.englishNodes.forEach((node, index) => {
      const top = 50;
      const usable = height - top * 2;
      const y = graph.englishNodes.length === 1 ? height / 2 : top + ((index + 0.5) / graph.englishNodes.length) * usable;
      positions.set(`en\u0001${node.term}`, { x: englishX, y });
    });
    graph.chineseNodes.forEach((node, index) => {
      const top = 50;
      const usable = height - top * 2;
      const y = graph.chineseNodes.length === 1 ? height / 2 : top + ((index + 0.5) / graph.chineseNodes.length) * usable;
      positions.set(`zh\u0001${node.term}`, { x: chineseX, y });
    });

    const edgeMarkup = graph.edges
      .map((edge, index) => {
        const from = positions.get(`en\u0001${edge.english}`);
        const to = positions.get(`zh\u0001${edge.chinese}`);
        const bend = 215;
        const path = `M ${from.x} ${from.y.toFixed(2)} C ${from.x + bend} ${from.y.toFixed(2)}, ${to.x - bend} ${to.y.toFixed(2)}, ${to.x} ${to.y.toFixed(2)}`;
        const strokeWidth = Math.min(8, 0.8 + Math.sqrt(edge.weight) * 1.6);
        const opacity = Math.min(0.8, 0.16 + edge.weight * 0.11);
        return `<path class="network-edge" data-edge-index="${index}" data-en="${escapeHtml(edge.english)}" data-zh="${escapeHtml(edge.chinese)}" data-weight="${edge.weight}" d="${path}" style="stroke-width:${strokeWidth.toFixed(2)};opacity:${opacity.toFixed(2)}"><title>${escapeHtml(edge.english)} ↔ ${escapeHtml(edge.chinese)} · ${edge.weight}</title></path>`;
      })
      .join("");

    elements.networkSvg.innerHTML = `${title}${desc}
      <text x="${englishX}" y="23" text-anchor="middle" fill="currentColor" font-size="13" font-family="var(--font-body)" opacity="0.65">${escapeHtml(tr("ENGLISH COMPONENTS", "英文成分"))}</text>
      <text x="${chineseX}" y="23" text-anchor="middle" fill="currentColor" font-size="13" font-family="var(--font-body)" opacity="0.65">${escapeHtml(tr("CHINESE CHARACTERS", "中文字"))}</text>
      <g class="network-edges">${edgeMarkup}</g>
      <g class="network-nodes">${networkNodeMarkup(graph.englishNodes, "en", englishX, height, maxEnglish)}${networkNodeMarkup(graph.chineseNodes, "zh", chineseX, height, maxChinese)}</g>`;

    elements.networkSvg.querySelectorAll(".network-node").forEach((node) => {
      const term = node.dataset.term;
      const side = node.dataset.languageSide;
      const focus = () => focusNetworkNode(node, term, side);
      const blur = () => blurNetworkNode();
      node.addEventListener("pointerenter", focus);
      node.addEventListener("pointerleave", blur);
      node.addEventListener("focus", focus);
      node.addEventListener("blur", blur);
      node.addEventListener("click", () => activateNetworkTerm(term));
      node.addEventListener("keydown", (event) => {
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault();
          activateNetworkTerm(term);
        }
      });
    });
  }

  function focusNetworkNode(node, term, side) {
    elements.networkSvg.classList.add("has-focus");
    elements.networkSvg.querySelectorAll(".network-node").forEach((candidate) => {
      candidate.classList.toggle("is-focus", candidate === node);
    });
    elements.networkSvg.querySelectorAll(".network-edge").forEach((edge) => {
      const matches = side === "en" ? edge.dataset.en === term : edge.dataset.zh === term;
      edge.classList.toggle("is-focus", matches);
    });
  }

  function blurNetworkNode() {
    elements.networkSvg.classList.remove("has-focus");
    elements.networkSvg.querySelectorAll(".is-focus").forEach((node) => node.classList.remove("is-focus"));
  }

  function activateNetworkTerm(term) {
    state.q = term;
    state.selectedId = "";
    state.page = 1;
    commit({ resetPage: false });
    showToast(tr(`Search set to component “${term}”`, `已搜尋成分「${term}」`));
  }

  function initializeNetworkEvents() {
    elements.networkTopN.addEventListener("input", () => {
      state.topn = safeInteger(elements.networkTopN.value, 6, 24, 12);
      state.selectedId = "";
      writeStateToUrl();
      elements.networkTopNOutput.textContent = String(state.topn);
      const rows = filteredEntries();
      renderNetwork(rows);
      renderSummary(rows);
    });
    elements.networkWeight.addEventListener("input", () => {
      state.weight = safeInteger(elements.networkWeight.value, 1, 8, 1);
      state.selectedId = "";
      writeStateToUrl();
      elements.networkWeightOutput.textContent = String(state.weight);
      const rows = filteredEntries();
      renderNetwork(rows);
      renderSummary(rows);
    });
  }

  // ---------------------------------------------------------------------------
  // Corpus data grid, CSV export, and details dialog
  // ---------------------------------------------------------------------------

  const TABLE_COLUMNS = [
    { key: "corpus_id", en: "ID", zh: "編號" },
    { key: "source_text", en: "English name (source_text)", zh: "英文名稱（source_text）" },
    { key: "target_text", en: "Traditional Chinese (target_text)", zh: "繁體中文（target_text）" },
    { key: "scientific_name", en: "Scientific name", zh: "學名" },
    { key: "category", en: "Category", zh: "類別" },
    { key: "human_checked", en: "Human checked", zh: "人工核對" },
    { key: null, en: "Review", zh: "審核" },
    { key: "asia_observation_rank", en: "Source", zh: "來源" },
  ];

  function renderTableHead() {
    elements.thead.innerHTML = `<tr>${TABLE_COLUMNS.map((column) => {
      if (!column.key) return `<th scope="col">${escapeHtml(tr(column.en, column.zh))}</th>`;
      const active = state.sort === column.key;
      const arrow = active ? (state.dir === "asc" ? "↑" : "↓") : "↕";
      return `<th scope="col" aria-sort="${active ? (state.dir === "asc" ? "ascending" : "descending") : "none"}"><button type="button" data-sort-key="${column.key}">${escapeHtml(tr(column.en, column.zh))} <span class="sort-arrow${active ? " is-active" : ""}" aria-hidden="true">${arrow}</span></button></th>`;
    }).join("")}</tr>`;
  }

  function reviewBadges(entry) {
    const badges = [];
    if (entry.ai_category && entry.ai_category !== entry.category) {
      badges.push(`<span class="status-badge review-badge-revised">${escapeHtml(tr("Revised from AI", "曾修訂 AI 類別"))}</span>`);
    }
    if (entry.review_decision === "no") {
      if (entry.name_correction_status === "integrated") {
        badges.push(`<span class="status-badge review-badge-revised">${escapeHtml(tr("Name change integrated", "名稱修訂已整合"))}</span>`);
      } else {
        badges.push(`<span class="status-badge review-badge-flagged">${escapeHtml(tr("Flagged: name fix", "標記：修正名稱"))}</span>`);
      }
    }
    if (entry.review_decision === "yes") {
      badges.push(`<span class="status-badge review-badge-approved">${escapeHtml(tr("Approved", "已通過"))}</span>`);
    }
    if (!badges.length) return `<span>—</span>`;
    return `<div class="review-badges">${badges.join("")}</div>`;
  }

  function sourceCell(entry) {
    const links = [];
    if (entry.inat_taxon_url) {
      links.push(`<a class="source-link" href="${escapeHtml(entry.inat_taxon_url)}" target="_blank" rel="noopener" title="${escapeHtml(entry.source)}">iNat ↗</a>`);
    }
    if (entry.wikidata_url) {
      links.push(`<a class="source-link" href="${escapeHtml(entry.wikidata_url)}" target="_blank" rel="noopener">Wikidata ↗</a>`);
    }
    if (entry.wikipedia_url) {
      links.push(`<a class="source-link" href="${escapeHtml(entry.wikipedia_url)}" target="_blank" rel="noopener">Wikipedia ↗</a>`);
    }
    return `<div class="source-links-cell">${links.join("")}</div><span class="source-date">${escapeHtml(entry.source_date || "")}</span>`;
  }

  function renderTable(rows) {
    renderTableHead();
    const sorted = sortedEntries(rows);
    const totalPages = Math.max(1, Math.ceil(sorted.length / state.size));
    state.page = Math.min(state.page, totalPages);
    const start = (state.page - 1) * state.size;
    const pageRows = sorted.slice(start, start + state.size);
    elements.tableWrap.hidden = sorted.length === 0;
    elements.empty.hidden = sorted.length > 0;
    elements.tbody.innerHTML = pageRows
      .map((entry) => {
        const meta = CATEGORY_META[entry.category];
        const checkedClass = entry.human_checked === "yes" ? "is-yes" : "is-no";
        const checkedSymbol = entry.human_checked === "yes" ? "✓" : "×";
        return `<tr data-row-id="${escapeHtml(entry.corpus_id)}">
          <td><button class="row-id-button" type="button" data-inspect-id="${escapeHtml(entry.corpus_id)}" aria-label="${escapeHtml(tr(`Inspect ${entry.corpus_id}`, `檢視 ${entry.corpus_id}`))}">${escapeHtml(entry.corpus_id)}</button></td>
          <td class="name-en-cell">${escapeHtml(entry.source_text)}</td>
          <td class="name-zh-cell">${escapeHtml(entry.target_text)}</td>
          <td class="scientific-cell">${escapeHtml(entry.scientific_name)}</td>
          <td><span class="category-badge" data-category="${entry.category}">${escapeHtml(meta.number)} · ${escapeHtml(categoryLabel(entry.category))}</span></td>
          <td><span class="status-badge checked-badge ${checkedClass}">${checkedSymbol} ${escapeHtml(entry.human_checked === "yes" ? tr("Yes", "是") : tr("No", "否"))}</span></td>
          <td>${reviewBadges(entry)}</td>
          <td>${sourceCell(entry)}</td>
        </tr>`;
      })
      .join("");
    if (sorted.length) {
      const first = start + 1;
      const last = Math.min(start + state.size, sorted.length);
      elements.pageSummary.textContent = tr(
        `Showing ${numberFormat.format(first)}–${numberFormat.format(last)} of ${numberFormat.format(sorted.length)} filtered entries`,
        `顯示已篩選 ${numberFormat.format(sorted.length)} 筆中的第 ${numberFormat.format(first)}–${numberFormat.format(last)} 筆`,
      );
    } else {
      elements.pageSummary.textContent = tr("No filtered entries to display", "沒有可顯示的篩選條目");
    }
    elements.pageLabel.textContent = tr(
      `Page ${numberFormat.format(state.page)} of ${numberFormat.format(totalPages)}`,
      `第 ${numberFormat.format(state.page)}／${numberFormat.format(totalPages)} 頁`,
    );
    elements.prev.disabled = state.page <= 1;
    elements.next.disabled = state.page >= totalPages;
    elements.pageSize.value = String(state.size);
  }

  function formatReviewedAt(value) {
    if (!value) return "—";
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return value;
    return date.toLocaleString(i18n.getLanguage() === "zh" ? "zh-HK" : "en-HK", {
      year: "numeric",
      month: "short",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  }

  function renderEntryDialog(corpusId) {
    const entry = byId.get(corpusId);
    if (!entry) return;
    const original = entry.ai_category ? categoryLabel(entry.ai_category) : "—";
    const current = categoryLabel(entry.category);
    const aliasesEn = entry.other_english_names || "—";
    const aliasesZh = entry.other_chinese_names || "—";
    const notes = [
      entry.checker_notes
        ? `<section class="detail-section"><h3>${escapeHtml(tr("Checker notes", "核對備註"))}</h3><p>${escapeHtml(entry.checker_notes)}</p></section>`
        : "",
      entry.reviewer_notes
        ? `<section class="detail-section"><h3>${escapeHtml(tr("Reviewer notes", "審核員備註"))}</h3><p>${escapeHtml(entry.reviewer_notes)}</p></section>`
        : "",
      entry.category_basis
        ? `<section class="detail-section"><h3>${escapeHtml(tr("Why this category was proposed", "為何提出此類別"))}</h3><p>${escapeHtml(entry.category_basis)}</p></section>`
        : "",
    ].join("");
    const links = [
      entry.inat_taxon_url ? `<a href="${escapeHtml(entry.inat_taxon_url)}" target="_blank" rel="noopener">iNaturalist ${escapeHtml(entry.inat_taxon_id)} ↗</a>` : "",
      entry.wikidata_url ? `<a href="${escapeHtml(entry.wikidata_url)}" target="_blank" rel="noopener">Wikidata ${escapeHtml(entry.wikidata_qid)} ↗</a>` : "",
      entry.wikipedia_url ? `<a href="${escapeHtml(entry.wikipedia_url)}" target="_blank" rel="noopener">Wikipedia ↗</a>` : "",
    ].join("");
    elements.dialogContent.innerHTML = `
      <article class="entry-detail">
        <p class="eyebrow">${escapeHtml(entry.corpus_id)} · ${escapeHtml(tr("Corpus entry", "語料條目"))}</p>
        <h2 id="entry-dialog-title">${escapeHtml(entry.source_text)}</h2>
        <p class="detail-zh">${escapeHtml(entry.target_text)}</p>
        <p><em>${escapeHtml(entry.scientific_name)}</em></p>
        <div class="detail-pair">
          <div><small>source_text</small><strong>${escapeHtml(entry.source_text)}</strong></div>
          <span class="pair-arrow" aria-hidden="true">→</span>
          <div><small>target_text</small><strong>${escapeHtml(entry.target_text)}</strong></div>
        </div>
        <dl class="detail-meta">
          <div><dt>${escapeHtml(tr("Current category", "目前類別"))}</dt><dd>${escapeHtml(CATEGORY_META[entry.category]?.number || "")} · ${escapeHtml(current)}</dd></div>
          <div><dt>${escapeHtml(tr("Original AI category", "原本 AI 類別"))}</dt><dd>${escapeHtml(original)}</dd></div>
          <div><dt>${escapeHtml(tr("Human checked", "人工核對"))}</dt><dd>${escapeHtml(humanLabel(entry.human_checked))}</dd></div>
          <div><dt>${escapeHtml(tr("Review decision", "審核決定"))}</dt><dd>${escapeHtml(entry.review_decision || "—")}</dd></div>
          ${entry.name_correction_status === "integrated" ? `<div><dt>${escapeHtml(tr("Name correction", "名稱修訂"))}</dt><dd>${escapeHtml(tr("Integrated in the processed CSV", "已整合至處理後 CSV"))}</dd></div>` : ""}
          <div><dt>${escapeHtml(tr("Other English names", "其他英文名稱"))}</dt><dd>${escapeHtml(aliasesEn)}</dd></div>
          <div><dt>${escapeHtml(tr("Other Chinese names", "其他中文名稱"))}</dt><dd>${escapeHtml(aliasesZh)}</dd></div>
          <div><dt>${escapeHtml(tr("Review timestamp", "審核時間"))}</dt><dd>${escapeHtml(formatReviewedAt(entry.reviewed_at))}</dd></div>
          <div><dt>${escapeHtml(tr("Fixed-seed audit entry", "固定種子核對條目"))}</dt><dd>${entry.manual_check_sample === "yes" ? escapeHtml(tr(`Yes · #${entry.manual_check_order}`, `是 · 第 ${entry.manual_check_order} 筆`)) : escapeHtml(tr("No · random-browsing check if checked", "否 · 如已核對則屬隨機瀏覽核對"))}</dd></div>
        </dl>
        ${notes}
        ${entry.name_correction_note ? `<section class="detail-section"><h3>${escapeHtml(tr("Integrated correction", "已整合修訂"))}</h3><p>${escapeHtml(entry.name_correction_note)}</p></section>` : ""}
        <section class="detail-section">
          <h3>${escapeHtml(tr("Source record", "來源紀錄"))}</h3>
          <p class="detail-source">${escapeHtml(entry.source)}</p>
          <div class="detail-links">${links}</div>
        </section>
      </article>`;
  }

  function openEntryDialog(corpusId) {
    state.dialogId = corpusId;
    renderEntryDialog(corpusId);
    if (typeof elements.dialog.showModal === "function") {
      if (!elements.dialog.open) elements.dialog.showModal();
    } else {
      elements.dialog.setAttribute("open", "");
    }
  }

  function downloadFilteredCsv() {
    const rows = sortedEntries(filteredEntries());
    if (!rows.length) {
      showToast(tr("There are no filtered rows to export.", "沒有可匯出的篩選列。"));
      return;
    }
    const fields = Object.keys(entries[0] || {}).filter((key) => !key.startsWith("_"));
    const escapeCsv = (value) => {
      const text = String(value ?? "");
      return /[",\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
    };
    const lines = [fields.join(","), ...rows.map((row) => fields.map((field) => escapeCsv(row[field])).join(","))];
    const blob = new Blob([`\uFEFF${lines.join("\r\n")}\r\n`], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    const now = new Date();
    const date = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
    anchor.href = url;
    anchor.download = `leaf-bloom-corpus-filtered-${date}.csv`;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 2000);
    showToast(
      tr(`Exported ${numberFormat.format(rows.length)} filtered entries as CSV.`, `已匯出 ${numberFormat.format(rows.length)} 筆篩選條目為 CSV。`),
    );
  }

  function showToast(message) {
    window.clearTimeout(toastTimer);
    elements.toast.textContent = message;
    elements.toast.classList.add("is-visible");
    toastTimer = window.setTimeout(() => elements.toast.classList.remove("is-visible"), 3200);
  }

  function resetFilters() {
    state.q = "";
    state.category = "all";
    state.checked = "all";
    state.review = "all";
    state.sort = DEFAULTS.sort;
    state.dir = DEFAULTS.dir;
    state.page = 1;
    state.selectedId = "";
    commit({ resetPage: false });
  }

  function clearSingleCondition(key) {
    if (key === "q") state.q = "";
    else if (key === "category") state.category = "all";
    else if (key === "checked") state.checked = "all";
    else if (key === "review") state.review = "all";
    else if (key === "sort") {
      state.sort = DEFAULTS.sort;
      state.dir = DEFAULTS.dir;
    } else if (key === "topn") state.topn = DEFAULTS.topn;
    else if (key === "weight") state.weight = DEFAULTS.weight;
    state.selectedId = "";
    commit();
  }

  function initializeControls() {
    elements.search.addEventListener("input", () => {
      state.q = elements.search.value.trim();
      state.page = 1;
      state.selectedId = "";
      writeStateToUrl();
      elements.clearSearch.hidden = !state.q;
      renderAll();
    });
    elements.searchForm.addEventListener("submit", (event) => {
      event.preventDefault();
      state.q = elements.search.value.trim();
      commit();
    });
    elements.clearSearch.addEventListener("click", () => {
      state.q = "";
      state.selectedId = "";
      commit();
      elements.search.focus();
    });
    elements.filterCategory.addEventListener("change", () => {
      state.category = elements.filterCategory.value;
      state.selectedId = "";
      commit();
    });
    elements.filterChecked.addEventListener("change", () => {
      state.checked = elements.filterChecked.value;
      state.selectedId = "";
      commit();
    });
    elements.filterReview.addEventListener("change", () => {
      state.review = elements.filterReview.value;
      state.selectedId = "";
      commit();
    });
    elements.reset.addEventListener("click", resetFilters);
    elements.emptyReset.addEventListener("click", resetFilters);
    elements.activeChips.addEventListener("click", (event) => {
      const button = event.target instanceof Element ? event.target.closest("[data-clear-filter]") : null;
      if (button) clearSingleCondition(button.dataset.clearFilter);
    });
    elements.pageSize.addEventListener("change", () => {
      state.size = safeInteger(elements.pageSize.value, 25, 100, 50);
      commit();
    });
    elements.prev.addEventListener("click", () => {
      if (state.page > 1) {
        state.page -= 1;
        writeStateToUrl();
        renderTable(filteredEntries());
        renderSummary(filteredEntries());
        document.getElementById("corpus-explorer").scrollIntoView({ behavior: "smooth", block: "start" });
      }
    });
    elements.next.addEventListener("click", () => {
      const rows = filteredEntries();
      const maxPage = Math.max(1, Math.ceil(rows.length / state.size));
      if (state.page < maxPage) {
        state.page += 1;
        writeStateToUrl();
        renderTable(rows);
        renderSummary(rows);
        document.getElementById("corpus-explorer").scrollIntoView({ behavior: "smooth", block: "start" });
      }
    });
    elements.exportTop.addEventListener("click", downloadFilteredCsv);
    elements.exportBottom.addEventListener("click", downloadFilteredCsv);
    elements.thead.addEventListener("click", (event) => {
      const button = event.target instanceof Element ? event.target.closest("[data-sort-key]") : null;
      if (!button) return;
      const key = button.dataset.sortKey;
      if (state.sort === key) state.dir = state.dir === "asc" ? "desc" : "asc";
      else {
        state.sort = key;
        state.dir = "asc";
      }
      commit();
    });
    elements.tbody.addEventListener("click", (event) => {
      const button = event.target instanceof Element ? event.target.closest("[data-inspect-id]") : null;
      if (button) openEntryDialog(button.dataset.inspectId);
    });
    elements.dialogClose.addEventListener("click", () => elements.dialog.close());
    elements.dialog.addEventListener("click", (event) => {
      if (event.target === elements.dialog) elements.dialog.close();
    });
    elements.dialog.addEventListener("close", () => {
      state.dialogId = "";
    });
    window.addEventListener("popstate", () => {
      loadStateFromUrl();
      syncControls();
      renderAll();
    });
  }

  if (!entries.length) {
    document.querySelector(".corpus-main").innerHTML =
      `<section class="corpus-section"><div class="corpus-empty"><span aria-hidden="true">✿</span><h3>${escapeHtml(tr("The corpus data did not load", "語料資料未能載入"))}</h3><p>${escapeHtml(tr("Refresh the page or check that corpus.js is available.", "請重新整理頁面，或確認 corpus.js 可供載入。"))}</p></div></section>`;
    return;
  }

  loadStateFromUrl();
  syncControls();
  initializeControls();
  initializeScatterEvents();
  initializeTreemapEvents();
  initializeNetworkEvents();
  renderAll();
  i18n.onChange(() => {
    syncControls();
    renderAll();
    hideScatterTooltip();
  });
})();
