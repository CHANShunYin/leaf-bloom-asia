(() => {
  "use strict";

  const STORAGE_KEY = "leaf-bloom-review-v1";
  const PREFS_KEY = "leaf-bloom-review-prefs-v1";
  const plants = Array.isArray(window.PLANTS) ? window.PLANTS : [];
  const plantById = new Map(plants.map((plant) => [plant.id, plant]));
  const numberFormat = new Intl.NumberFormat("en-US");
  const params = new URLSearchParams(window.location.search);
  const i18n = window.LeafBloomI18n || {
    apply() {},
    getLanguage: () => (document.documentElement.lang === "zh-Hant" ? "zh" : "en"),
    onChange() {},
    text: (en, zh) => (document.documentElement.lang === "zh-Hant" ? zh : en),
  };
  const tr = i18n.text;
  const CATEGORY_OPTIONS = [
    { id: "direct_description", label: "01 · Direct & descriptive", zh: "01 · 直接描述對應" },
    { id: "reframed_description", label: "02 · Reframed, but still descriptive", zh: "02 · 描述重點轉移" },
    { id: "figurative_cultural", label: "03 · Figurative or culturally motivated", zh: "03 · 比喻或文化聯想對應" },
    { id: "phonetic_loan", label: "04 · Phonetic (sound-based) or hybrid loan", zh: "04 · 音譯、音意合譯或借用對應" },
    { id: "unclear_unresolved", label: "05 · Unclear or unresolved", zh: "05 · 不清楚或未解決的對應" },
  ];

  const state = {
    query: "",
    filter: "all",
    currentId: null,
    autoAdvance: false,
  };
  let reviews = loadReviews();
  let toastTimer;

  const elements = {
    query: document.getElementById("review-query"),
    clear: document.getElementById("review-clear"),
    filter: document.getElementById("review-filter"),
    autoAdvance: document.getElementById("auto-advance"),
    exportButton: document.getElementById("export-review"),
    clearReview: document.getElementById("clear-review"),
    list: document.getElementById("review-list"),
    queueTitle: document.getElementById("queue-title"),
    queueCount: document.getElementById("queue-count"),
    editor: document.getElementById("review-editor"),
    progressLabel: document.getElementById("review-progress-label"),
    corpusProgress: document.getElementById("corpus-progress"),
    progressBar: document.getElementById("review-progress-bar"),
    progressFill: document.getElementById("review-progress-fill"),
    savedState: document.getElementById("review-saved-state"),
    metricYes: document.getElementById("metric-yes"),
    metricNo: document.getElementById("metric-no"),
    metricAvg: document.getElementById("metric-avg"),
    metricGaps: document.getElementById("metric-gaps"),
    themeToggle: document.getElementById("theme-toggle"),
    toast: document.getElementById("review-toast"),
  };

  if (!plants.length) {
    elements.editor.innerHTML =
      `<div class="review-no-selection"><span aria-hidden="true">✿</span><h2>${escapeHtml(tr("Plant data did not load", "植物資料未能載入"))}</h2><p>${escapeHtml(tr("Refresh the page or run it from the local preview server.", "請重新整理頁面，或透過本機預覽伺服器開啟。"))}</p></div>`;
    return;
  }

  for (const plant of plants) {
    plant.searchText = normalize(
      [
        plant.id,
        plant.rank,
        plant.en,
        plant.zh,
        plant.latin,
        plant.corpus_id,
        plant.source_text,
        plant.target_text,
        plant.category,
        ...plant.enAliases,
        ...plant.zhAliases,
      ].join(" "),
    );
  }

  initializePreferences();
  initializeTheme();
  initializeFilters();
  initializeEditorActions();
  initializeKeyboard();
  initializeExport();
  initializeClearReview();

  const requestedId = Number(params.get("id"));
  const savedId = Number(
    Object.keys(reviews)
      .sort((a, b) => new Date(reviews[b].updatedAt || 0) - new Date(reviews[a].updatedAt || 0))
      .at(0),
  );
  state.currentId =
    (requestedId && plantById.has(requestedId) && requestedId) ||
    (savedId && plantById.has(savedId) && savedId) ||
    firstUnreviewedId() ||
    plants[0].id;

  renderAll();
  i18n.onChange(() => {
    updateThemeButton(document.documentElement.dataset.theme || "day", false);
    elements.savedState.textContent = tr("Saved locally", "已保存在此瀏覽器");
    renderAll();
  });

  function initializePreferences() {
    try {
      const preferences = JSON.parse(localStorage.getItem(PREFS_KEY) || "{}");
      state.autoAdvance = Boolean(preferences.autoAdvance);
    } catch {
      state.autoAdvance = false;
    }
    elements.autoAdvance.checked = state.autoAdvance;
    elements.autoAdvance.addEventListener("change", () => {
      state.autoAdvance = elements.autoAdvance.checked;
      try {
        localStorage.setItem(
          PREFS_KEY,
          JSON.stringify({ autoAdvance: state.autoAdvance }),
        );
      } catch {
        // Preference persistence is optional.
      }
    });
  }

  function initializeTheme() {
    let savedTheme = "";
    try {
      savedTheme = localStorage.getItem("leaf-bloom-theme") || "";
    } catch {
      savedTheme = "";
    }
    const preferred = window.matchMedia("(prefers-color-scheme: dark)").matches
      ? "night"
      : "day";
    applyTheme(savedTheme || preferred);
    elements.themeToggle.addEventListener("click", () => {
      const current = document.documentElement.dataset.theme || "day";
      applyTheme(current === "night" ? "day" : "night");
    });
  }

  function applyTheme(theme) {
    document.documentElement.dataset.theme = theme;
    updateThemeButton(theme, true);
  }

  function updateThemeButton(theme, persist) {
    elements.themeToggle.innerHTML =
      theme === "night"
        ? '<span aria-hidden="true">☀</span>'
        : '<span aria-hidden="true">☾</span>';
    elements.themeToggle.setAttribute(
      "aria-label",
      tr(
        theme === "night" ? "Switch to day garden" : "Switch to night garden",
        theme === "night" ? "切換至日間花園" : "切換至夜間花園",
      ),
    );
    if (!persist) return;
    try {
      localStorage.setItem("leaf-bloom-theme", theme);
    } catch {
      // Theme still works without persistence.
    }
  }

  function initializeFilters() {
    elements.query.addEventListener("input", () => {
      state.query = elements.query.value.trim();
      elements.clear.hidden = !state.query;
      renderAll();
    });
    elements.filter.addEventListener("change", () => {
      state.filter = elements.filter.value;
      ensureCurrentInFilter();
      renderAll();
    });
    elements.clear.addEventListener("click", () => {
      elements.query.value = "";
      state.query = "";
      elements.clear.hidden = true;
      renderAll();
      elements.query.focus();
    });
  }

  function initializeEditorActions() {
    elements.list.addEventListener("click", (event) => {
      const button = event.target.closest("[data-review-id]");
      if (!button) return;
      selectEntry(Number(button.dataset.reviewId));
    });

    elements.editor.addEventListener("click", (event) => {
      const decisionButton = event.target.closest("[data-review-decision]");
      if (decisionButton) {
        setDecision(
          state.currentId,
          decisionButton.dataset.reviewDecision,
        );
        return;
      }
      const ratingButton = event.target.closest("[data-review-rating]");
      if (ratingButton) {
        setRating(state.currentId, Number(ratingButton.dataset.reviewRating));
        return;
      }
      const humanCheckButton = event.target.closest("[data-human-checked]");
      if (humanCheckButton) {
        setHumanChecked(
          state.currentId,
          humanCheckButton.dataset.humanChecked === "yes" ? "yes" : "no",
          { advance: humanCheckButton.dataset.humanChecked === "yes" },
        );
        return;
      }
      const navigationButton = event.target.closest("[data-review-nav]");
      if (navigationButton) {
        navigate(navigationButton.dataset.reviewNav);
        return;
      }
      const resetButton = event.target.closest("[data-review-reset-current]");
      if (resetButton) clearCurrent();
    });

    elements.editor.addEventListener("input", (event) => {
      if (event.target.matches("[data-review-notes]")) {
        saveNotes(state.currentId, event.target.value);
      } else if (event.target.matches("[data-corpus-notes]")) {
        saveCorpusNotes(state.currentId, event.target.value);
      }
    });

    elements.editor.addEventListener("change", (event) => {
      if (!event.target.matches("[data-corpus-category]")) return;
      setCorpusCategory(state.currentId, event.target.value);
    });

    elements.editor.addEventListener("error", (event) => {
      if (event.target instanceof HTMLImageElement) {
        event.target.style.display = "none";
      }
    }, true);
  }

  function initializeKeyboard() {
    document.addEventListener("keydown", (event) => {
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      const shortcut = event.key.toLowerCase();
      const inEditableField = event.target.closest("input, textarea, select");
      if (!inEditableField && shortcut === "i") {
        const plant = plantById.get(state.currentId);
        const sourceUrl = safeUrl(plant?.inatUrl || "");
        if (sourceUrl) {
          event.preventDefault();
          window.open(sourceUrl, "_blank", "noopener,noreferrer");
        } else {
          showToast(tr("No iNaturalist source link is available for this entry.", "此條目沒有 iNaturalist 來源連結。"));
        }
        return;
      }
      if (!inEditableField && shortcut === "c") {
        const plant = plantById.get(state.currentId);
        if (!plant || plant.in_corpus_sample !== "yes") {
          showToast(tr("Select a sampled corpus entry before marking it human-checked.", "請先選取語料樣本條目，再標示為已人工核對。"));
          return;
        }
        event.preventDefault();
        setHumanChecked(state.currentId, "yes", { advance: true });
        return;
      }
      if (
        event.target.closest("input, textarea, select, button, a") ||
        event.metaKey || event.ctrlKey || event.altKey
      ) {
        return;
      }
      const key = event.key.toLowerCase();
      if (key === "y") {
        event.preventDefault();
        setDecision(state.currentId, "yes");
      } else if (key === "n") {
        event.preventDefault();
        setDecision(state.currentId, "no");
      } else if (/^[1-5]$/.test(key)) {
        event.preventDefault();
        setRating(state.currentId, Number(key));
      } else if (event.key === "ArrowLeft") {
        event.preventDefault();
        navigate("prev");
      } else if (event.key === "ArrowRight") {
        event.preventDefault();
        navigate("next");
      }
    });
  }

  function initializeExport() {
    elements.exportButton.addEventListener("click", exportCsv);
  }

  function initializeClearReview() {
    elements.clearReview.addEventListener("click", () => {
      const count = Object.keys(reviews).length;
      if (!count) {
        showToast(tr("There are no review decisions to clear.", "沒有可清除的審核決定。"));
        return;
      }
      if (
        !window.confirm(
          tr(
            `Clear all ${count} local edits, ratings, and notes from this browser? Downloaded review data will remain. Download a CSV first if you want a backup.`,
            `要清除此瀏覽器內全部 ${numberFormat.format(count)} 項本機修訂、評分及備註嗎？已匯入的審核資料不會受影響。如需備份，請先下載 CSV。`,
          ),
        )
      ) {
        return;
      }
      reviews = {};
      persistReviews(tr("Local edits cleared. Imported review data is unchanged.", "已清除本機修訂；已匯入的審核資料保持不變。"));
      renderAll();
    });
  }

  function filteredPlants() {
    const query = normalize(state.query);
    return plants.filter((plant) => {
      if (query && !plant.searchText.includes(query)) return false;
      const review = reviews[plant.id];
      const decision = effectiveDecision(plant, review);
      if (state.filter === "unreviewed") return !decision;
      if (state.filter === "yes") return decision === "yes";
      if (state.filter === "no") return decision === "no";
      if (state.filter === "missing-description") return !plant.description;
      if (state.filter === "has-aliases") return plant.zhAliases.length > 0;
      if (state.filter === "corpus-500") return plant.in_corpus_sample === "yes";
      if (state.filter === "manual-check") return plant.manual_check_sample === "yes";
      if (state.filter === "human-checked") {
        return effectiveHumanChecked(plant, review) === "yes";
      }
      if (state.filter === "human-unchecked") {
        return (
          plant.in_corpus_sample === "yes" &&
          effectiveHumanChecked(plant, review) !== "yes"
        );
      }
      if (state.filter.startsWith("cat:")) {
        return (
          plant.in_corpus_sample === "yes" &&
          effectiveCategory(plant, review) === state.filter.slice(4)
        );
      }
      return true;
    });
  }

  function ensureCurrentInFilter() {
    const visible = filteredPlants();
    if (!visible.some((plant) => plant.id === state.currentId)) {
      state.currentId = visible[0]?.id || null;
    }
  }

  function renderAll() {
    ensureCurrentInFilter();
    renderMetrics();
    renderQueue();
    renderEditor();
  }

  function renderMetrics() {
    const decisions = plants
      .map((plant) => effectiveDecision(plant, reviews[plant.id]))
      .filter(Boolean);
    const yes = decisions.filter((decision) => decision === "yes").length;
    const no = decisions.filter((decision) => decision === "no").length;
    const ratings = plants
      .map((plant) => effectiveQuality(plant, reviews[plant.id]))
      .filter((rating) => rating > 0);
    const average = ratings.length
      ? ratings.reduce((sum, rating) => sum + rating, 0) / ratings.length
      : null;
    const missingDescriptions = plants.filter((plant) => !plant.description).length;
    const percent = (decisions.length / plants.length) * 100;
    const corpusPlants = plants.filter((plant) => plant.in_corpus_sample === "yes");
    const humanChecked = corpusPlants.filter(
      (plant) => effectiveHumanChecked(plant, reviews[plant.id]) === "yes",
    ).length;

    elements.progressLabel.textContent = tr(
      `${numberFormat.format(decisions.length)} of ${numberFormat.format(plants.length)} quality decisions`,
      `品質決定：${numberFormat.format(decisions.length)}／${numberFormat.format(plants.length)}`,
    );
    elements.progressFill.style.width = `${percent.toFixed(2)}%`;
    elements.progressBar.setAttribute("aria-valuenow", String(decisions.length));
    elements.progressBar.setAttribute("aria-valuemax", String(plants.length));
    elements.metricYes.textContent = numberFormat.format(yes);
    elements.metricNo.textContent = numberFormat.format(no);
    elements.metricAvg.textContent = average === null ? "—" : `${average.toFixed(1)} / 5`;
    elements.metricGaps.textContent = numberFormat.format(missingDescriptions);
    if (elements.corpusProgress) {
      elements.corpusProgress.textContent = tr(
        `Corpus: ${numberFormat.format(humanChecked)} / ${numberFormat.format(corpusPlants.length)} human-checked`,
        `語料：${numberFormat.format(humanChecked)}／${numberFormat.format(corpusPlants.length)} 已人工核對`,
      );
    }
  }

  function renderQueue() {
    const visible = filteredPlants();
    const categoryFilterLabels = Object.fromEntries(
      CATEGORY_OPTIONS.map((option) => [
        `cat:${option.id}`,
        tr(option.label, option.zh),
      ]),
    );
    const filterLabels = {
      all: tr("All entries", "所有條目"),
      unreviewed: tr("Unreviewed", "未審核"),
      yes: tr("Approved", "已通過"),
      no: tr("Needs fixes", "需要修正"),
      "missing-description": tr("Missing descriptions", "缺少簡介"),
      "has-aliases": tr("Has Chinese aliases", "有中文別名"),
      "corpus-500": tr("500-entry corpus sample", "500 筆語料樣本"),
      "manual-check": tr("Fixed-seed audit subset (24 of 50 checked)", "固定種子核對子集（50 筆中已核對 24 筆）"),
      "human-checked": tr("Completed 51-entry check", "已完成的 51 筆核對"),
      "human-unchecked": tr("Awaiting human check", "等待人工核對"),
      ...categoryFilterLabels,
    };
    elements.queueTitle.textContent = filterLabels[state.filter];
    elements.queueCount.textContent = numberFormat.format(visible.length);
    if (!visible.length) {
      elements.list.innerHTML =
        `<div class="review-empty-list">${escapeHtml(tr("No entries match this queue.", "此佇列沒有符合的條目。"))}</div>`;
      return;
    }
    elements.list.innerHTML = visible
      .map((plant) => {
        const decision = effectiveDecision(plant, reviews[plant.id]);
        const symbol = decision === "yes" ? "✓" : decision === "no" ? "×" : "·";
        return `
          <button class="review-list-item${plant.id === state.currentId ? " is-current" : ""}"
            type="button" data-review-id="${plant.id}" data-decision="${decision}">
            <span class="queue-rank">${plant.rank}</span>
            <span class="queue-names">
              <strong>${escapeHtml(plant.en)}</strong>
              <span>${escapeHtml(plant.zh)} · ${escapeHtml(plant.latin)}</span>
            </span>
            <span class="queue-state" aria-label="${escapeAttribute(decision === "yes" ? tr("Approved", "已通過") : decision === "no" ? tr("Needs fixes", "需要修正") : tr("Unreviewed", "未審核"))}">${symbol}</span>
          </button>
        `;
      })
      .join("");
    requestAnimationFrame(() => {
      elements.list
        .querySelector(`[data-review-id="${state.currentId}"]`)
        ?.scrollIntoView({ block: "nearest" });
    });
  }

  function renderEditor() {
    const plant = plantById.get(state.currentId);
    if (!plant) {
      elements.editor.innerHTML = `
        <div class="review-no-selection">
          <span aria-hidden="true">✿</span>
          <h2>${escapeHtml(tr("No entry in this queue", "此佇列沒有條目"))}</h2>
          <p>${escapeHtml(tr("Change the filter or search to bring plants back into view.", "請更改篩選或搜尋條件，讓植物重新顯示。"))}</p>
        </div>
      `;
      return;
    }
    const review = reviews[plant.id] || {};
    const decision = effectiveDecision(plant, review);
    const quality = effectiveQuality(plant, review);
    const position = filteredPlants().findIndex((item) => item.id === plant.id) + 1;
    const total = filteredPlants().length;
    const safeInat = safeUrl(plant.inatUrl);
    const safeWikidata = safeUrl(plant.wikidataUrl);
    const safeWiki = safeUrl(plant.wikipediaUrl);
    const aliasesEn = plant.enAliases.length ? plant.enAliases.join(" · ") : "—";
    const aliasesZh = plant.zhAliases.length ? plant.zhAliases.join(" · ") : "—";
    const decisionLabel =
      decision === "yes"
        ? `<span class="review-decision-pill is-yes">✓ ${escapeHtml(tr("Approved", "已通過"))}</span>`
        : decision === "no"
          ? `<span class="review-decision-pill is-no">× ${escapeHtml(tr("Needs fixes", "需要修正"))}</span>`
          : `<span class="review-decision-pill is-none">${escapeHtml(tr("Not reviewed", "未審核"))}</span>`;
    const inCorpusSample = plant.in_corpus_sample === "yes";
    const corpusCategory = effectiveCategory(plant, review);
    const humanChecked = effectiveHumanChecked(plant, review);
    const categoryEdited = Boolean(
      review.corpusCategory && review.corpusCategory !== plant.category,
    );
    const categoryOptions = CATEGORY_OPTIONS.map(
      (option) => `
        <option value="${option.id}"${option.id === corpusCategory ? " selected" : ""}>${escapeHtml(tr(option.label, option.zh))}</option>
      `,
    ).join("");
    const confidence = String(plant.category_confidence || "low");
    const confidenceLabel = tr(
      confidence.charAt(0).toUpperCase() + confidence.slice(1),
      { high: "高", medium: "中", low: "低" }[confidence] || confidence,
    );
    const corpusPanel = inCorpusSample
      ? `
        <section class="corpus-annotation" aria-label="${escapeAttribute(tr("Corpus annotation for this entry", "此條目的語料標註"))}">
          <div class="corpus-annotation-header">
            <strong>${escapeHtml(tr("Corpus annotation", "語料標註"))}</strong>
            <div class="corpus-badges">
              <span class="corpus-badge">${escapeHtml(plant.corpus_id)}</span>
              <span class="corpus-badge">${escapeHtml(categoryEdited ? tr("Student edit (local)", "學生修訂（本機）") : tr(`AI provisional · ${plant.category_confidence || "low"}`, `AI 暫定 · ${confidenceLabel}`))}</span>
              ${plant.manual_check_sample === "yes" ? `<span class="corpus-badge is-required">${escapeHtml(tr(`Fixed-seed audit #${plant.manual_check_order}`, `固定種子核對第 ${plant.manual_check_order} 筆`))}</span>` : humanChecked === "yes" ? `<span class="corpus-badge">${escapeHtml(tr("Random-browsing check", "隨機瀏覽核對"))}</span>` : ""}
              ${plant.name_correction_status === "integrated" ? `<span class="corpus-badge is-checked">✓ ${escapeHtml(tr("Name correction integrated", "名稱修訂已整合"))}</span>` : ""}
              <span class="corpus-badge${humanChecked === "yes" ? " is-checked" : ""}">${humanChecked === "yes" ? `✓ ${escapeHtml(tr("Human checked", "已人工核對"))}` : `× ${escapeHtml(tr("Not yet checked", "尚未核對"))}`}</span>
            </div>
          </div>
          <div class="corpus-pair" aria-label="${escapeAttribute(tr("Bilingual pair", "雙語詞對"))}">
            <span><small>source_text</small><br />${escapeHtml(plant.source_text)}</span>
            <small aria-hidden="true">→</small>
            <span><small>target_text</small><br />${escapeHtml(plant.target_text)}</span>
          </div>
          <p class="corpus-basis"><strong>${escapeHtml(tr("Why this draft label?", "為何是這個暫定標籤？"))}</strong> ${escapeHtml(plant.category_basis || tr("No rule note available.", "沒有分類依據備註。"))}</p>
          <p class="corpus-fast-tip">${tr(
            "<strong>Fast check:</strong> press <kbd>I</kbd> to open iNaturalist, then <kbd>C</kbd> to mark this entry <code>human_checked = yes</code> and jump to the next unchecked entry.",
            "<strong>快速核對：</strong>按 <kbd>I</kbd> 開啟 iNaturalist，再按 <kbd>C</kbd> 把此條目標為 <code>human_checked = yes</code>，並跳至下一筆未核對條目。",
          )}</p>
          <label class="corpus-category-label" for="corpus-category-${plant.id}">
            ${escapeHtml(tr("Category (codebook 1.1)", "類別（分類準則 1.1）"))}
            <select class="corpus-category-select" id="corpus-category-${plant.id}" data-corpus-category>
              ${categoryOptions}
            </select>
          </label>
          <div class="corpus-check-row" role="group" aria-label="${escapeAttribute(tr("Human verification status", "人工核對狀態"))}">
            <button class="human-check-button${humanChecked === "yes" ? " is-selected" : ""}" type="button" data-human-checked="yes" aria-pressed="${humanChecked === "yes"}">
              <span aria-hidden="true">✓</span> ${escapeHtml(tr("Names, source and category checked", "名稱、來源及類別已核對"))}
            </button>
            <button class="human-check-button${humanChecked === "no" ? " is-selected" : ""}" type="button" data-human-checked="no" aria-pressed="${humanChecked === "no"}">
              <span aria-hidden="true">×</span> ${escapeHtml(tr("Not yet human-checked", "尚未人工核對"))}
            </button>
          </div>
          <label class="review-notes-label" for="corpus-notes-${plant.id}">${escapeHtml(tr("Corpus check note", "語料核對備註"))}</label>
          <textarea class="review-notes corpus-notes" id="corpus-notes-${plant.id}" data-corpus-notes
            placeholder="${escapeAttribute(tr("What did you verify, change, or still need to check?", "你核實了甚麼、修改了甚麼，或仍需核對甚麼？"))}">${escapeHtml(effectiveCorpusNotes(plant, review))}</textarea>
        </section>
      `
      : `<p class="corpus-not-sampled">${escapeHtml(tr(`Outside the fixed 500-entry corpus sample. The botanical review tools below still work for all ${numberFormat.format(plants.length)} plants.`, `此植物不在固定的 500 筆語料樣本內。下方植物審核工具仍適用於全部 ${numberFormat.format(plants.length)} 種植物。`))}</p>`;

    elements.editor.innerHTML = `
      <article class="review-entry">
        <div class="review-entry-photo">
          ${
            plant.image
              ? `<img src="${escapeAttribute(plant.image)}" alt="${escapeAttribute(plant.en)} (${escapeAttribute(plant.zh)})" />`
              : `<div class="review-photo-placeholder"><span aria-hidden="true">✿</span><strong>${escapeHtml(tr("No reusable photo available", "沒有可重用照片"))}</strong><small>${escapeHtml(tr("Images without a verified reusable licence have been removed.", "未確認可重用授權的圖片已被移除。"))}</small></div>`
          }
          <span class="review-image-label">
            ${
              plant.image
                ? `${plant.imageCredit ? escapeHtml(tr(`Photo: ${plant.imageCredit}`, `照片：${plant.imageCredit}`)) : escapeHtml(tr("Photo from iNaturalist", "照片來自 iNaturalist"))} · ${escapeHtml(plant.imageLicense || tr("license shown at source", "授權見來源"))}`
                : escapeHtml(tr("No reusable photo displayed", "沒有顯示可重用照片"))
            }
          </span>
        </div>
        <div class="review-entry-body">
          <div class="review-entry-topline">
            <span class="review-entry-position">${escapeHtml(tr(`Entry ${numberFormat.format(plant.id)} · ${numberFormat.format(position)} of ${numberFormat.format(total)} in queue`, `條目 ${numberFormat.format(plant.id)} · 佇列第 ${numberFormat.format(position)}／${numberFormat.format(total)} 筆`))}</span>
            ${decisionLabel}
          </div>
          <h2>${escapeHtml(plant.en)}</h2>
          <p class="review-entry-zh">${escapeHtml(plant.zh)}</p>
          <p class="latin-name review-entry-latin">${escapeHtml(plant.latin)}</p>

          <div class="review-callout">
            <strong>${escapeHtml(tr("Identification clue", "辨認線索"))}</strong>
            <p>${escapeHtml(plant.clue)}</p>
          </div>
          <p class="review-description${plant.description ? "" : " is-missing"}">
            ${escapeHtml(
              plant.description ||
                tr(
                  "Missing description. Decide whether to approve the names and photo without a summary, flag it for research, or add a note with the missing context.",
                  "缺少簡介。你可以決定在沒有摘要下是否通過名稱與照片、標記為需要查核，或加入備註說明缺少的背景資料。",
                ),
            )}
          </p>

          <div class="review-alias-grid">
            <div class="review-alias">
              <strong>${escapeHtml(tr("Other English names", "其他英文名稱"))}</strong>
              <p>${escapeHtml(aliasesEn)}</p>
            </div>
            <div class="review-alias">
              <strong>${escapeHtml(tr("Other Chinese names", "其他中文名稱"))}</strong>
              <p>${escapeHtml(aliasesZh)}</p>
            </div>
          </div>

          <div class="review-facts">
            <span>${escapeHtml(tr(`Asia rank #${numberFormat.format(plant.rank)}`, `亞洲排名第 ${numberFormat.format(plant.rank)} 位`))}</span>
            <span>${escapeHtml(tr(`${numberFormat.format(plant.obsAsia)} Asia observations`, `${numberFormat.format(plant.obsAsia)} 次亞洲觀察`))}</span>
            <span>${escapeHtml(tr(`${numberFormat.format(plant.obsGlobal)} global observations`, `${numberFormat.format(plant.obsGlobal)} 次全球觀察`))}</span>
            <span>${escapeHtml(statusLabel(plant.status))}</span>
            <span>${plant.description ? escapeHtml(tr("Description available", "有植物簡介")) : escapeHtml(tr("No description", "沒有簡介"))}</span>
          </div>

          ${corpusPanel}

          <div class="review-controls">
            <div class="quality-row">
              <span class="quality-label">
                <strong>${escapeHtml(tr("Optional quality rating", "可選品質評分"))}</strong>
                ${quality ? escapeHtml(tr(`${quality} of 5`, `5 分之 ${quality}`)) : escapeHtml(tr("Choose 1–5 stars", "選擇 1–5 星"))}
              </span>
              <div class="rating-stars" role="group" aria-label="${escapeAttribute(tr("Quality rating from 1 to 5", "1 至 5 星品質評分"))}">
                ${[1, 2, 3, 4, 5]
                  .map(
                    (value) => `
                      <button class="star-button${value <= quality ? " is-filled" : ""}"
                        type="button" data-review-rating="${value}"
                        aria-label="${escapeAttribute(tr(`${value} out of 5 stars`, `5 星中的 ${value} 星`))}" aria-pressed="${value <= quality}">★</button>
                    `,
                  )
                  .join("")}
              </div>
            </div>

            <div class="decision-row">
              <button class="decision-button decision-yes${decision === "yes" ? " is-selected" : ""}"
                type="button" data-review-decision="yes" aria-pressed="${decision === "yes"}">
                <span aria-hidden="true">✓</span>
                <span><strong>${escapeHtml(tr("Looks accurate", "看來準確"))}</strong><small>${escapeHtml(tr("Approve this entry", "通過此條目"))}</small></span>
              </button>
              <button class="decision-button decision-no${decision === "no" ? " is-selected" : ""}"
                type="button" data-review-decision="no" aria-pressed="${decision === "no"}">
                <span aria-hidden="true">×</span>
                <span><strong>${escapeHtml(tr("Needs correction", "需要修正"))}</strong><small>${escapeHtml(tr("Flag for changes", "標記為需要修改"))}</small></span>
              </button>
            </div>

            <label class="review-notes-label" for="review-notes-${plant.id}">${escapeHtml(tr("Reviewer note", "審核者備註"))}</label>
            <textarea class="review-notes" id="review-notes-${plant.id}" data-review-notes
              placeholder="${escapeAttribute(tr("What should be fixed or remembered?", "有甚麼需要修正或記住？"))}">${escapeHtml(effectiveNotes(plant, review))}</textarea>

            <div class="review-entry-actions">
              <div class="review-nav-buttons">
                <button class="small-button" type="button" data-review-nav="prev">← ${escapeHtml(tr("Previous", "上一筆"))}</button>
                <button class="small-button" type="button" data-review-nav="next">${escapeHtml(tr("Next", "下一筆"))} →</button>
                <button class="small-button" type="button" data-review-nav="next-unreviewed">${escapeHtml(tr("Next unreviewed", "下一筆未審核"))}</button>
              </div>
              <div class="review-link-buttons">
                ${safeInat ? `<a class="small-button" href="${escapeAttribute(safeInat)}" target="_blank" rel="noreferrer">iNaturalist ↗</a>` : ""}
                ${safeWiki ? `<a class="small-button" href="${escapeAttribute(safeWiki)}" target="_blank" rel="noreferrer">Wikipedia ↗</a>` : ""}
                ${safeWikidata ? `<a class="small-button" href="${escapeAttribute(safeWikidata)}" target="_blank" rel="noreferrer">Wikidata ↗</a>` : ""}
                <button class="small-button" type="button" data-review-reset-current>${escapeHtml(tr("Reset local edits", "重設本機修訂"))}</button>
              </div>
            </div>
          </div>
        </div>
      </article>
    `;
  }

  function effectiveCategory(plant, review = null) {
    return String(review?.corpusCategory || plant.category || "");
  }

  function effectiveHumanChecked(plant, review = null) {
    return String(review?.humanChecked || plant.human_checked || "no");
  }

  function effectiveDecision(plant, review = null) {
    return String(review?.decision ?? plant.review_decision ?? "");
  }

  function effectiveQuality(plant, review = null) {
    const value = Number(review?.rating ?? plant.quality_rating_1_to_5 ?? 0);
    return Number.isFinite(value) && value > 0 ? value : 0;
  }

  function effectiveNotes(plant, review = null) {
    return String(review?.notes ?? plant.reviewer_notes ?? "");
  }

  function effectiveCorpusNotes(plant, review = null) {
    return String(review?.corpusNotes ?? plant.checker_notes ?? "");
  }

  function effectiveReviewedAt(plant, review = null) {
    return String(review?.reviewedAt ?? plant.reviewed_at ?? "");
  }

  function setCorpusCategory(id, category) {
    if (!plantById.has(id) || !CATEGORY_OPTIONS.some((option) => option.id === category)) return;
    const review = reviews[id] || {};
    reviews[id] = {
      ...review,
      corpusCategory: category,
      corpusCategoryUpdatedAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    persistReviews(tr("Corpus category updated.", "已更新語料類別。"));
    renderMetrics();
    renderQueue();
    renderEditor();
  }

  function setHumanChecked(id, status, options = {}) {
    if (!plantById.has(id)) return;
    const normalized = status === "yes" ? "yes" : "no";
    const review = reviews[id] || {};
    reviews[id] = {
      ...review,
      humanChecked: normalized,
      humanCheckedAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    persistReviews(
      normalized === "yes"
        ? tr("Marked human_checked = yes.", "已標示 human_checked = yes。")
        : tr("Marked human_checked = no.", "已標示 human_checked = no。"),
    );
    renderMetrics();
    renderQueue();
    renderEditor();
    if (options.advance && normalized === "yes") {
      window.setTimeout(() => navigate("next-corpus-unchecked"), 160);
    }
  }

  function saveCorpusNotes(id, corpusNotes) {
    if (!plantById.has(id)) return;
    const review = reviews[id] || {};
    reviews[id] = {
      ...review,
      corpusNotes,
      updatedAt: new Date().toISOString(),
    };
    persistReviews(tr("Corpus check note saved.", "已儲存語料核對備註。"));
  }

  function setDecision(id, decision) {
    if (!plantById.has(id)) return;
    const review = reviews[id] || {};
    reviews[id] = {
      ...review,
      decision,
      reviewedAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    persistReviews(
      decision === "yes"
        ? tr("Marked as approved.", "已標示為通過。")
        : tr("Flagged for correction.", "已標記為需要修正。"),
    );
    renderMetrics();
    renderQueue();
    renderEditor();
    if (state.autoAdvance) {
      window.setTimeout(() => navigate("next-unreviewed"), 220);
    }
  }

  function setRating(id, rating) {
    if (!plantById.has(id)) return;
    const review = reviews[id] || {};
    reviews[id] = {
      ...review,
      rating,
      updatedAt: new Date().toISOString(),
    };
    persistReviews(tr(`Rated ${rating} of 5.`, `已評為 5 分之 ${rating}。`));
    renderMetrics();
    renderEditor();
  }

  function saveNotes(id, notes) {
    if (!plantById.has(id)) return;
    const review = reviews[id] || {};
    reviews[id] = {
      ...review,
      notes,
      updatedAt: new Date().toISOString(),
    };
    persistReviews(tr("Note saved.", "已儲存備註。"));
  }

  function selectEntry(id) {
    state.currentId = id;
    try {
      history.replaceState(null, "", `review.html?id=${id}`);
    } catch {
      // URL updates are a convenience, not a requirement.
    }
    renderQueue();
    renderEditor();
    if (window.innerWidth <= 820) {
      document.querySelector(".review-editor").scrollIntoView({
        behavior: "smooth",
        block: "start",
      });
    }
  }

  function navigate(direction) {
    const visible = filteredPlants();
    if (!visible.length) return;
    const currentIndex = visible.findIndex((plant) => plant.id === state.currentId);
    if (direction === "next-unreviewed") {
      const start = Math.max(0, currentIndex + 1);
      const later = visible.slice(start).find((plant) => !effectiveDecision(plant, reviews[plant.id]));
      const earlier = visible.find((plant) => !effectiveDecision(plant, reviews[plant.id]));
      const target = later || earlier;
      if (!target) {
        showToast(tr("Every entry in this queue has a decision.", "此佇列的所有條目均已有審核決定。"));
        return;
      }
      selectEntry(target.id);
      return;
    }
    if (direction === "next-corpus-unchecked") {
      const sampled = visible.filter((plant) => plant.in_corpus_sample === "yes");
      if (!sampled.length) {
        showToast(tr("No sampled corpus entries are in this queue.", "此佇列沒有語料樣本條目。"));
        return;
      }
      const currentIndex = sampled.findIndex((plant) => plant.id === state.currentId);
      const needsCheck = (plant) => effectiveHumanChecked(plant, reviews[plant.id]) !== "yes";
      const start = currentIndex >= 0 ? currentIndex + 1 : 0;
      const later = sampled.slice(start).find(needsCheck);
      const earlier = sampled.slice(0, Math.max(0, currentIndex)).find(needsCheck);
      const target = later || earlier;
      if (!target) {
        showToast(tr("Every sampled entry in this queue is human-checked.", "此佇列的所有樣本條目均已人工核對。"));
        return;
      }
      selectEntry(target.id);
      return;
    }
    const offset = direction === "prev" ? -1 : 1;
    const nextIndex = (currentIndex + offset + visible.length) % visible.length;
    selectEntry(visible[nextIndex].id);
  }

  function clearCurrent() {
    const plant = plantById.get(state.currentId);
    if (!plant || !reviews[plant.id]) {
      showToast(tr("This entry has no local edits to reset.", "此條目沒有可重設的本機修訂。"));
      return;
    }
    delete reviews[plant.id];
    persistReviews(tr("Local edits reset for this entry.", "已重設此條目的本機修訂。"));
    renderAll();
  }

  function persistReviews(message = tr("Saved locally.", "已保存在此瀏覽器。")) {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(reviews));
      elements.savedState.textContent = tr("Saved just now", "剛剛已儲存");
      window.setTimeout(() => {
        elements.savedState.textContent = tr("Saved locally", "已保存在此瀏覽器");
      }, 1800);
    } catch {
      elements.savedState.textContent = tr("Could not save locally", "未能保存在此瀏覽器");
      elements.savedState.style.color = "var(--rose)";
    }
    if (message) showToast(message);
  }

  function loadReviews() {
    try {
      const raw = JSON.parse(localStorage.getItem(STORAGE_KEY) || "{}");
      if (!raw || typeof raw !== "object" || Array.isArray(raw)) return {};
      for (const review of Object.values(raw)) {
        if (!review || typeof review !== "object") continue;
        if (review.corpusCategory === "opaque_conventional" || review.corpusCategory === "non_equivalent") {
          review.corpusCategory = "unclear_unresolved";
        }
      }
      return raw;
    } catch {
      return {};
    }
  }

  function firstUnreviewedId() {
    return plants.find((plant) => !effectiveDecision(plant, reviews[plant.id]))?.id || null;
  }

  function exportCsv() {
    const headers = [
      "corpus_id",
      "entry_id",
      "source_text",
      "target_text",
      "source",
      "category",
      "human_checked",
      "checker_notes",
      "category_status",
      "category_confidence",
      "category_basis",
      "manual_check_sample",
      "in_corpus_sample",
      "asia_observation_rank",
      "english_name",
      "traditional_chinese_name",
      "scientific_name",
      "review_decision",
      "quality_rating_1_to_5",
      "reviewer_notes",
      "reviewed_at",
      "inat_taxon_url",
    ];
    const rows = plants.map((plant) => {
      const review = reviews[plant.id] || {};
      const category = effectiveCategory(plant, review);
      const humanChecked = effectiveHumanChecked(plant, review);
      const categoryStatus =
        plant.in_corpus_sample !== "yes"
          ? "not_sampled"
          : review.corpusCategory
            ? "student_edited_local"
            : plant.category_status || "ai_provisional_not_human_checked";
      return [
        plant.corpus_id || "",
        plant.id,
        plant.source_text || plant.en,
        plant.target_text || plant.zh,
        plant.source || "",
        category,
        humanChecked,
        effectiveCorpusNotes(plant, review),
        categoryStatus,
        plant.category_confidence || "",
        plant.category_basis || "",
        plant.manual_check_sample || "no",
        plant.in_corpus_sample || "no",
        plant.rank,
        plant.en,
        plant.zh,
        plant.latin,
        effectiveDecision(plant, review),
        effectiveQuality(plant, review) || "",
        effectiveNotes(plant, review),
        effectiveReviewedAt(plant, review),
        plant.inatUrl,
      ];
    });
    const csv = [headers, ...rows]
      .map((row) => row.map(csvCell).join(","))
      .join("\r\n");
    const blob = new Blob(["\uFEFF", csv], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `corpus_review_${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.append(anchor);
    anchor.click();
    anchor.remove();
    URL.revokeObjectURL(url);
    showToast(tr("Review CSV downloaded.", "已下載審核 CSV。"));
  }

  function csvCell(value) {
    const text = String(value ?? "");
    return `"${text.replaceAll('"', '""')}"`;
  }

  function showToast(message) {
    clearTimeout(toastTimer);
    elements.toast.textContent = message;
    elements.toast.classList.add("is-visible");
    toastTimer = window.setTimeout(() => {
      elements.toast.classList.remove("is-visible");
    }, 1800);
  }

  function statusLabel(status) {
    const labels = {
      native: tr("Native in Asia", "亞洲原生"),
      endemic: tr("Endemic to Asia", "亞洲特有"),
      introduced: tr("Introduced to Asia", "傳入亞洲"),
      unknown: tr("Origin unclassified", "原產地未分類"),
    };
    return labels[status] || status;
  }

  function safeUrl(value) {
    if (!value) return "";
    try {
      const url = new URL(value);
      return ["http:", "https:"].includes(url.protocol) ? url.href : "";
    } catch {
      return "";
    }
  }

  function normalize(value) {
    return String(value || "")
      .normalize("NFKD")
      .replace(/\p{Diacritic}/gu, "")
      .toLocaleLowerCase();
  }

  function escapeHtml(value) {
    return String(value ?? "")
      .replaceAll("&", "&amp;")
      .replaceAll("<", "&lt;")
      .replaceAll(">", "&gt;")
      .replaceAll('"', "&quot;")
      .replaceAll("'", "&#039;");
  }

  function escapeAttribute(value) {
    return escapeHtml(value);
  }
})();
