(() => {
  "use strict";

  const plants = Array.isArray(window.PLANTS) ? window.PLANTS : [];
  const plantById = new Map(plants.map((plant) => [plant.id, plant]));
  const numberFormat = new Intl.NumberFormat("en-US");
  const zhCollator = new Intl.Collator("zh-Hant");
  const enCollator = new Intl.Collator("en", { sensitivity: "base" });
  const i18n = window.LeafBloomI18n || {
    apply() {},
    getLanguage: () => (document.documentElement.lang === "zh-Hant" ? "zh" : "en"),
    onChange() {},
    text: (en, zh) => (document.documentElement.lang === "zh-Hant" ? zh : en),
  };
  const tr = i18n.text;
  const favorites = new Set(readFavorites());
  const journal = loadJournal();
  let spacedLearning = loadSpacedLearning();
  let seasonCache = loadSeasonCache();
  const statusMeta = {
    native: { label: "Native in Asia", zh: "亞洲原生", short: "Native", zhShort: "原生", color: "var(--leaf)" },
    endemic: { label: "Endemic to Asia", zh: "亞洲特有", short: "Endemic", zhShort: "特有", color: "var(--lilac)" },
    introduced: { label: "Introduced to Asia", zh: "傳入亞洲", short: "Introduced", zhShort: "外來引入", color: "var(--marigold)" },
    unknown: { label: "Origin unclassified", zh: "原產地未分類", short: "Unclassified", zhShort: "未分類", color: "var(--sky)" },
  };
  const COUNTRY_ZH = {
    Afghanistan: "阿富汗",
    Azerbaijan: "亞塞拜然",
    Bahrain: "巴林",
    Bangladesh: "孟加拉",
    Bhutan: "不丹",
    Borneo: "婆羅洲",
    "British Indian Ocean Territory": "英屬印度洋領地",
    Brunei: "汶萊",
    Cambodia: "柬埔寨",
    China: "中國",
    "Christmas Island": "聖誕島",
    "Cocos Islands": "科科斯群島",
    "East Timor": "東帝汶",
    Georgia: "喬治亞",
    "Hong Kong": "香港",
    India: "印度",
    Indonesia: "印尼",
    Iran: "伊朗",
    Iraq: "伊拉克",
    Israel: "以色列",
    Japan: "日本",
    Jordan: "約旦",
    Kazakhstan: "哈薩克",
    Kuwait: "科威特",
    Kyrgyzstan: "吉爾吉斯",
    Laos: "寮國",
    Lebanon: "黎巴嫩",
    Macao: "澳門",
    Malaysia: "馬來西亞",
    Maldives: "馬爾地夫",
    Mongolia: "蒙古",
    Myanmar: "緬甸",
    Nepal: "尼泊爾",
    "North Korea": "北韓",
    Oman: "阿曼",
    Pakistan: "巴基斯坦",
    Palestine: "巴勒斯坦",
    Philippines: "菲律賓",
    Qatar: "卡達",
    Russia: "俄羅斯",
    "Sakhalin-Kurile": "庫頁島—千島群島",
    "Saudi Arabia": "沙烏地阿拉伯",
    Singapore: "新加坡",
    "South Korea": "南韓",
    "Sri Lanka": "斯里蘭卡",
    Syria: "敘利亞",
    Taiwan: "臺灣",
    Tajikistan: "塔吉克",
    Thailand: "泰國",
    Turkmenistan: "土庫曼",
    Türkiye: "土耳其",
    "United Arab Emirates": "阿拉伯聯合大公國",
    Uzbekistan: "烏茲別克",
    Vietnam: "越南",
    Yemen: "葉門",
  };
  const TRAIT_ZH = {
    Aquatic: "水生",
    Fern: "蕨類",
    "Grass or reed": "禾草或蘆葦",
    Herb: "草本植物",
    Palm: "棕櫚",
    Shrub: "灌木",
    Succulent: "多肉植物",
    Tree: "喬木",
    Vine: "藤本",
    Blue: "藍色",
    Green: "綠色",
    Orange: "橙色",
    Pink: "粉紅色",
    "Purple or violet": "紫色或紫羅蘭色",
    Red: "紅色",
    White: "白色",
    Yellow: "黃色",
    "Coastal or mangrove": "海岸或紅樹林",
    "Disturbed or roadside": "受干擾地或路邊",
    "Dry or arid": "乾燥或乾旱地",
    Forest: "森林",
    "Garden or cultivated": "花園或栽培地",
    "Grassland or meadow": "草原或草甸",
    "Mountain or rocky": "山地或岩石地",
    "Wetland or waterside": "濕地或水邊",
    Deciduous: "落葉",
    Edible: "可食用",
    Evergreen: "常綠",
    Fragrant: "芳香",
    "Glossy foliage": "光澤葉片",
    Hairy: "有毛",
    "Milky sap": "乳汁",
    "Thorny or spiny": "有刺",
    "Toxic warning": "毒性警示",
  };

  function countryName(name) {
    return tr(name, COUNTRY_ZH[name] || name);
  }

  function traitName(value) {
    return tr(value, TRAIT_ZH[value] || value);
  }

  function statusInfo(status) {
    const item = statusMeta[status] || statusMeta.unknown;
    return {
      ...item,
      label: tr(item.label, item.zh),
      short: tr(item.short, item.zhShort),
    };
  }

  const state = {
    query: "",
    status: "all",
    sort: "rank",
    visible: 24,
    country: "all",
    growthForm: "all",
    color: "all",
    habitat: "all",
    feature: "all",
  };

  const elements = {
    heroSearch: document.getElementById("hero-search"),
    heroQuery: document.getElementById("hero-query"),
    heroSuggestions: document.getElementById("hero-suggestions"),
    exploreQuery: document.getElementById("explore-query"),
    exploreSearch: document.getElementById("explore-search"),
    clearSearch: document.getElementById("clear-search"),
    sortSelect: document.getElementById("sort-select"),
    resultCount: document.getElementById("results-count"),
    grid: document.getElementById("plant-grid"),
    emptyState: document.getElementById("empty-state"),
    loadMore: document.getElementById("load-more"),
    resetFilters: document.getElementById("reset-filters"),
    emptyReset: document.getElementById("empty-reset"),
    surpriseHero: document.getElementById("surprise-hero"),
    themeToggle: document.getElementById("theme-toggle"),
    dialog: document.getElementById("plant-dialog"),
    dialogContent: document.getElementById("dialog-content"),
    dialogClose: document.getElementById("dialog-close"),
    toast: document.getElementById("toast"),
    heroPhotoCollage: document.getElementById("hero-photo-collage"),
    rankGarden: document.getElementById("rank-garden"),
    characterGarden: document.getElementById("character-garden"),
    observationField: document.getElementById("observation-field"),
    quizCard: document.getElementById("quiz-card"),
    quizStreak: document.getElementById("quiz-streak"),
    quizDue: document.getElementById("quiz-due"),
    quizReviewDue: document.getElementById("quiz-review-due"),
    countryFilter: document.getElementById("country-filter"),
    growthFilter: document.getElementById("growth-filter"),
    colorFilter: document.getElementById("color-filter"),
    habitatFilter: document.getElementById("habitat-filter"),
    featureFilter: document.getElementById("feature-filter"),
    clearAdvanced: document.getElementById("clear-advanced"),
    trailGrid: document.getElementById("trail-grid"),
    atlas: document.getElementById("asia-atlas"),
    atlasSelection: document.getElementById("atlas-selection"),
    journalList: document.getElementById("journal-list"),
    journalCount: document.getElementById("journal-count"),
    compareDialog: document.getElementById("compare-dialog"),
    compareContent: document.getElementById("compare-content"),
    compareClose: document.getElementById("compare-close"),
  };

  let toastTimer;
  let quiz = null;
  let quizStreak = 0;
  let quizDueOnly = false;
  let activeDialogPlantId = null;
  const recentlyQuizzed = [];
  let atlasCountryPlants = new Map();

  if (!plants.length) {
    elements.grid.innerHTML =
      '<div class="empty-state"><h3>Plant data did not load</h3><p>Please refresh the page or serve the site with a local web server.</p></div>';
    return;
  }

  for (const plant of plants) {
    plant.searchText = normalize(
      [plant.en, plant.zh, plant.latin, ...plant.enAliases, ...plant.zhAliases].join(" "),
    );
  }

  initializeTheme();
  initializeHero();
  initializeHeroCollage();
  initializeExplorer();
  initializeAdvancedFilters();
  initializeAtlas();
  initializeTrails();
  initializeRankGarden();
  initializeCharacterGarden();
  initializeObservationField();
  initializeJournal();
  initializeQuiz();
  initializeDialog();
  renderGrid(true);
  i18n.onChange(() => {
    renderGrid();
    updateAtlasSelection();
    renderDueCount();
  });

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
    elements.themeToggle.innerHTML =
      theme === "night"
        ? '<span aria-hidden="true">☀</span>'
        : '<span aria-hidden="true">☾</span>';
    elements.themeToggle.dataset.ariaEn =
      theme === "night" ? "Switch to day garden" : "Switch to night garden";
    elements.themeToggle.dataset.ariaZh =
      theme === "night" ? "切換至日間花園" : "切換至夜間花園";
    i18n.apply(elements.themeToggle);
    try {
      localStorage.setItem("leaf-bloom-theme", theme);
    } catch {
      // Theme still works without persistence.
    }
  }

  function initializeHero() {
    elements.heroQuery.addEventListener("input", () => {
      renderSuggestions(elements.heroQuery.value);
    });

    elements.heroQuery.addEventListener("focus", () => {
      if (elements.heroQuery.value.trim()) {
        renderSuggestions(elements.heroQuery.value);
      }
    });

    elements.heroSearch.addEventListener("submit", (event) => {
      event.preventDefault();
      applyQuery(elements.heroQuery.value.trim());
      document.getElementById("explore").scrollIntoView({ behavior: "smooth" });
    });

    elements.heroSuggestions.addEventListener("click", (event) => {
      const button = event.target.closest("[data-suggestion-id]");
      if (!button) return;
      hideSuggestions();
      openPlant(Number(button.dataset.suggestionId));
    });

    elements.surpriseHero.addEventListener("click", openRandomPlant);

    document.addEventListener("click", (event) => {
      if (!elements.heroSearch.contains(event.target)) hideSuggestions();
    });
  }

  function initializeHeroCollage() {
    if (!elements.heroPhotoCollage) return;
    const preferredIds = [304, 1419, 233, 933, 1, 2, 3, 13];
    const localHeroImages = {
      304: "images/hero-ginger.jpeg",
      1419: "images/hero-orchid.jpeg",
      233: "images/hero-fern.jpeg",
      933: "images/hero-waterlily.jpg",
    };
    const preferredPlants = preferredIds
      .map((id) => plantById.get(id))
      .filter(Boolean);
    const fallbackPlants = plants
      .filter((plant) => plant.image && ["cc0", "cc-by"].includes(plant.imageLicense))
      .slice(0, 8);
    const selected = (preferredPlants.length >= 4 ? preferredPlants : fallbackPlants).slice(0, 8);
    if (!selected.length) {
      elements.heroPhotoCollage.innerHTML =
        `<div class="hero-collage-empty">${escapeHtml(tr("Plant portraits are not available.", "暫時沒有植物肖像。"))}</div>`;
      return;
    }
    elements.heroPhotoCollage.innerHTML = `
      <div class="hero-slideshow-orbit" aria-hidden="true"></div>
      <div class="hero-slideshow-stage">
      ${selected
        .map(
          (plant, index) => `
            <button class="hero-slide" type="button" data-hero-slide="${index}"
              data-open-plant="${plant.id}"
              aria-label="${index === 0 ? "Open" : "Show"} ${escapeAttribute(plant.en)}, ${escapeAttribute(plant.zh)}"
              data-aria-en="${index === 0 ? "Open" : "Show"} ${escapeAttribute(plant.en)}, ${escapeAttribute(plant.zh)}"
              data-aria-zh="${index === 0 ? "開啟" : "顯示"} ${escapeAttribute(plant.en)}、${escapeAttribute(plant.zh)}">
              <img src="${escapeAttribute(localHeroImages[plant.id] || plant.image)}" alt="${escapeAttribute(plant.en)} (${escapeAttribute(plant.zh)})" loading="${index < 2 ? "eager" : "lazy"}" />
              <span class="hero-slide-label">
                <small data-en="Plant portrait · ${String(index + 1).padStart(2, "0")}" data-zh="植物肖像 · ${String(index + 1).padStart(2, "0")}">Plant portrait · ${String(index + 1).padStart(2, "0")}</small>
                <strong>${escapeHtml(plant.en)}</strong>
                <span>${escapeHtml(plant.zh)} · <em>${escapeHtml(plant.latin)}</em></span>
              </span>
            </button>
          `,
        )
        .join("")}
      </div>
      <div class="hero-slideshow-controls">
        <button class="hero-slideshow-arrow" type="button" data-hero-step="-1" aria-label="Previous plant photo" data-aria-en="Previous plant photo" data-aria-zh="上一張植物照片">←</button>
        <div class="hero-slideshow-status" aria-live="polite">
          <span id="hero-slide-counter">01 / ${String(selected.length).padStart(2, "0")}</span>
          <span class="hero-slideshow-progress" aria-hidden="true"><i id="hero-slide-progress"></i></span>
          <span class="hero-slideshow-caption" data-en="Click the main portrait to meet the plant" data-zh="點按主要相片，認識這種植物">Click the main portrait to meet the plant</span>
        </div>
        <button class="hero-slideshow-arrow" type="button" data-hero-step="1" aria-label="Next plant photo" data-aria-en="Next plant photo" data-aria-zh="下一張植物照片">→</button>
        <button class="hero-slideshow-play" type="button" data-hero-autoplay aria-label="Pause photo slideshow" data-aria-en="Pause photo slideshow" data-aria-zh="暫停照片輪播" aria-pressed="true">
          <span aria-hidden="true">Ⅱ</span>
        </button>
      </div>
      <div class="hero-slide-dots" role="tablist" aria-label="Choose a plant portrait" data-aria-en="Choose a plant portrait" data-aria-zh="選擇植物肖像">
        ${selected
          .map(
            (plant, index) => `
              <button class="hero-slide-dot" type="button" role="tab" data-hero-dot="${index}"
                aria-label="Show portrait ${index + 1}: ${escapeAttribute(plant.en)}"
                data-aria-en="Show portrait ${index + 1}: ${escapeAttribute(plant.en)}"
                data-aria-zh="顯示第 ${index + 1} 幅肖像：${escapeAttribute(plant.en)}" aria-selected="${index === 0}"></button>
            `,
          )
          .join("")}
      </div>
    `;
    const slideButtons = [...elements.heroPhotoCollage.querySelectorAll("[data-hero-slide]")];
    const dotButtons = [...elements.heroPhotoCollage.querySelectorAll("[data-hero-dot]")];
    const counter = document.getElementById("hero-slide-counter");
    const progress = document.getElementById("hero-slide-progress");
    const playButton = elements.heroPhotoCollage.querySelector("[data-hero-autoplay]");
    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const slideDuration = 5200;
    let currentIndex = 0;
    let elapsed = 0;
    let lastTick = performance.now();
    let manualPaused = reduceMotion;
    let hoverPaused = false;

    const isPaused = () => manualPaused || hoverPaused;

    const updatePlaybackButton = () => {
      const paused = isPaused();
      playButton.setAttribute("aria-pressed", String(!paused));
      playButton.dataset.ariaEn = paused ? "Play photo slideshow" : "Pause photo slideshow";
      playButton.dataset.ariaZh = paused ? "播放照片輪播" : "暫停照片輪播";
      i18n.apply(playButton);
      playButton.innerHTML = `<span aria-hidden="true">${paused ? "▶" : "Ⅱ"}</span>`;
    };

    const showSlide = (nextIndex) => {
      const count = selected.length;
      currentIndex = (nextIndex + count) % count;
      const previousIndex = (currentIndex - 1 + count) % count;
      const nextIndexValue = (currentIndex + 1) % count;
      slideButtons.forEach((button, index) => {
        const active = index === currentIndex;
        button.classList.toggle("is-active", active);
        button.classList.toggle("is-prev", index === previousIndex && count > 1);
        button.classList.toggle("is-next", index === nextIndexValue && count > 1);
        button.setAttribute("aria-hidden", String(!active));
        button.tabIndex = active ? 0 : -1;
        button.dataset.ariaEn = `${active ? "Open" : "Show"} ${selected[index].en}, ${selected[index].zh}`;
        button.dataset.ariaZh = `${active ? "開啟" : "顯示"} ${selected[index].en}、${selected[index].zh}`;
        i18n.apply(button);
      });
      dotButtons.forEach((button, index) => {
        button.setAttribute("aria-selected", String(index === currentIndex));
        button.tabIndex = index === currentIndex ? 0 : -1;
      });
      counter.textContent = `${String(currentIndex + 1).padStart(2, "0")} / ${String(count).padStart(2, "0")}`;
      elapsed = 0;
      progress.style.width = "0%";
    };

    const tick = (now) => {
      if (isPaused()) {
        lastTick = now;
      } else {
        elapsed += Math.min(now - lastTick, 120);
        lastTick = now;
        progress.style.width = `${Math.min(100, (elapsed / slideDuration) * 100)}%`;
        if (elapsed >= slideDuration) showSlide(currentIndex + 1);
      }
      requestAnimationFrame(tick);
    };

    elements.heroPhotoCollage.addEventListener("click", (event) => {
      const step = event.target.closest("[data-hero-step]");
      if (step) {
        showSlide(currentIndex + Number(step.dataset.heroStep));
        return;
      }
      const dot = event.target.closest("[data-hero-dot]");
      if (dot) {
        showSlide(Number(dot.dataset.heroDot));
        return;
      }
      if (event.target.closest("[data-hero-autoplay]")) {
        manualPaused = !manualPaused;
        elapsed = 0;
        progress.style.width = "0%";
        lastTick = performance.now();
        updatePlaybackButton();
        return;
      }
      const slide = event.target.closest("[data-hero-slide]");
      if (!slide) return;
      const index = Number(slide.dataset.heroSlide);
      if (index !== currentIndex) {
        showSlide(index);
        return;
      }
      openPlant(Number(slide.dataset.openPlant));
    });
    elements.heroPhotoCollage.addEventListener("keydown", (event) => {
      if (event.key === "ArrowLeft") {
        event.preventDefault();
        showSlide(currentIndex - 1);
      } else if (event.key === "ArrowRight") {
        event.preventDefault();
        showSlide(currentIndex + 1);
      }
    });
    elements.heroPhotoCollage.addEventListener("pointerenter", (event) => {
      if (event.pointerType && event.pointerType !== "mouse") return;
      hoverPaused = true;
      lastTick = performance.now();
      updatePlaybackButton();
    });
    elements.heroPhotoCollage.addEventListener("pointerleave", (event) => {
      if (event.pointerType && event.pointerType !== "mouse") return;
      hoverPaused = false;
      lastTick = performance.now();
      updatePlaybackButton();
    });
    showSlide(0);
    updatePlaybackButton();
    requestAnimationFrame(tick);
  }

  function renderSuggestions(query) {
    const normalizedQuery = normalize(query);
    if (!normalizedQuery) {
      hideSuggestions();
      return;
    }
    const matches = rankSearchMatches(normalizedQuery).slice(0, 6);
    if (!matches.length) {
      hideSuggestions();
      return;
    }
    elements.heroSuggestions.innerHTML = matches
      .map(
        (plant) => `
          <button class="suggestion" type="button" data-suggestion-id="${plant.id}">
            ${plant.image ? `<img src="${escapeAttribute(plant.image)}" alt="" loading="lazy" />` : '<span aria-hidden="true">✿</span>'}
            <span>
              <strong>${escapeHtml(plant.en)}</strong>
              <span>${escapeHtml(plant.latin)}</span>
            </span>
            <span class="suggestion-zh">${escapeHtml(plant.zh)}</span>
          </button>
        `,
      )
      .join("");
    elements.heroSuggestions.hidden = false;
  }

  function hideSuggestions() {
    elements.heroSuggestions.hidden = true;
  }

  function initializeExplorer() {
    elements.exploreQuery.addEventListener("input", () => {
      state.query = elements.exploreQuery.value.trim();
      state.visible = 24;
      elements.clearSearch.hidden = !state.query;
      renderGrid();
    });

    elements.exploreSearch.addEventListener("submit", (event) => {
      event.preventDefault();
      state.query = elements.exploreQuery.value.trim();
      renderGrid(true);
    });

    elements.clearSearch.addEventListener("click", () => {
      elements.exploreQuery.value = "";
      state.query = "";
      elements.clearSearch.hidden = true;
      renderGrid(true);
      elements.exploreQuery.focus();
    });

    elements.sortSelect.addEventListener("change", () => {
      state.sort = elements.sortSelect.value;
      renderGrid(true);
    });

    document.querySelectorAll("[data-status]").forEach((button) => {
      button.addEventListener("click", () => setStatus(button.dataset.status));
    });

    elements.loadMore.addEventListener("click", () => {
      state.visible += 24;
      renderGrid();
    });

    elements.resetFilters.addEventListener("click", resetExplorer);
    elements.emptyReset.addEventListener("click", () => {
      resetExplorer();
      document.getElementById("explore").scrollIntoView({ behavior: "smooth" });
    });

    elements.grid.addEventListener("click", (event) => {
      const favoriteButton = event.target.closest("[data-favorite-id]");
      if (favoriteButton) {
        event.stopPropagation();
        toggleFavorite(Number(favoriteButton.dataset.favoriteId), favoriteButton);
        return;
      }
      const openButton = event.target.closest("[data-open-plant]");
      if (openButton) openPlant(Number(openButton.dataset.openPlant));
    });

    elements.grid.addEventListener("error", handleImageError, true);
  }

  function initializeAdvancedFilters() {
    const countryCounts = new Map();
    for (const plant of plants) {
      for (const country of plant.countries || []) {
        countryCounts.set(country.name, (countryCounts.get(country.name) || 0) + 1);
      }
    }
    [...countryCounts.entries()]
      .sort((a, b) => b[1] - a[1] || enCollator.compare(a[0], b[0]))
      .forEach(([country, count]) => {
        const option = document.createElement("option");
        option.value = country;
        option.dataset.en = `${country} (${numberFormat.format(count)} plants)`;
        option.dataset.zh = `${COUNTRY_ZH[country] || country}（${numberFormat.format(count)} 種植物）`;
        option.textContent = tr(option.dataset.en, option.dataset.zh);
        elements.countryFilter.append(option);
      });

    populateTraitSelect(elements.growthFilter, "growthForm");
    populateTraitSelect(elements.colorFilter, "color");
    populateTraitSelect(elements.habitatFilter, "habitat");
    populateTraitSelect(elements.featureFilter, "feature");

    const filterMap = [
      [elements.countryFilter, "country"],
      [elements.growthFilter, "growthForm"],
      [elements.colorFilter, "color"],
      [elements.habitatFilter, "habitat"],
      [elements.featureFilter, "feature"],
    ];
    for (const [element, key] of filterMap) {
      element.addEventListener("change", () => {
        state[key] = element.value;
        state.visible = 24;
        if (key === "country") updateAtlasSelection();
        renderGrid(true);
      });
    }
    elements.clearAdvanced.addEventListener("click", () => {
      clearAdvancedFilters();
      renderGrid(true);
    });
  }

  function populateTraitSelect(select, group) {
    const values = new Map();
    for (const plant of plants) {
      for (const value of plant.traits?.[group] || []) {
        values.set(value, (values.get(value) || 0) + 1);
      }
    }
    [...values.entries()]
      .sort((a, b) => b[1] - a[1] || enCollator.compare(a[0], b[0]))
      .forEach(([value, count]) => {
        const option = document.createElement("option");
        option.value = value;
        option.dataset.en = `${value} (${numberFormat.format(count)})`;
        option.dataset.zh = `${TRAIT_ZH[value] || value}（${numberFormat.format(count)}）`;
        option.textContent = tr(option.dataset.en, option.dataset.zh);
        select.append(option);
      });
    i18n.apply(select);
  }

  function clearAdvancedFilters() {
    state.country = "all";
    state.growthForm = "all";
    state.color = "all";
    state.habitat = "all";
    state.feature = "all";
    elements.countryFilter.value = "all";
    elements.growthFilter.value = "all";
    elements.colorFilter.value = "all";
    elements.habitatFilter.value = "all";
    elements.featureFilter.value = "all";
    updateAtlasSelection();
  }

  function initializeAtlas() {
    const mapFeatures = Array.isArray(window.ASIA_MAP) ? window.ASIA_MAP : [];
    if (!mapFeatures.length || !elements.atlas) return;
    atlasCountryPlants = new Map();
    for (const plant of plants) {
      for (const country of plant.countries || []) {
        if (!atlasCountryPlants.has(country.name)) atlasCountryPlants.set(country.name, []);
        atlasCountryPlants.get(country.name).push(plant);
      }
    }
    const countryCounts = new Map(
      [...atlasCountryPlants.entries()].map(([country, items]) => [country, items.length]),
    );
    const alias = {
      "Lao PDR": "Laos",
      "Hong Kong S.A.R.": "Hong Kong",
      "Macao S.A.R": "Macau",
      Turkey: "Türkiye",
    };
    const maximum = Math.max(...countryCounts.values(), 1);
    const baseWidth = 900;
    const baseHeight = 560;
    const mapDomain = { west: 18, east: 194, north: 84, south: -12 };
    // Russian Far East polygons cross the antimeridian. Wrapping the few
    // negative longitudes into the eastern edge keeps the whole nearby region
    // in one continuous frame instead of drawing outside the SVG viewBox.
    const normalizedLongitude = (longitude) => (longitude < mapDomain.west ? longitude + 360 : longitude);
    const project = ([longitude, latitude]) => {
      const x =
        18 +
        ((normalizedLongitude(longitude) - mapDomain.west) /
          (mapDomain.east - mapDomain.west)) *
          864;
      const y =
        14 +
        ((mapDomain.north - latitude) / (mapDomain.north - mapDomain.south)) * 532;
      return [x, y];
    };
    const ringPath = (ring) =>
      ring
        .map((coordinate, index) => {
          const [x, y] = project(coordinate);
          return `${index === 0 ? "M" : "L"}${x.toFixed(1)},${y.toFixed(1)}`;
        })
        .join("") + "Z";
    const geometryPath = (geometry) => {
      if (geometry.type === "Polygon") {
        return geometry.coordinates.map(ringPath).join("");
      }
      return geometry.coordinates
        .map((polygon) => polygon.map(ringPath).join(""))
        .join("");
    };
    const polygonArea = (ring) => {
      let area = 0;
      for (let index = 0; index < ring.length - 1; index += 1) {
        const [x0, y0] = ring[index];
        const [x1, y1] = ring[index + 1];
        area += x0 * y1 - x1 * y0;
      }
      return area / 2;
    };
    const ringCentroid = (ring) => {
      let area = 0;
      let x = 0;
      let y = 0;
      for (let index = 0; index < ring.length - 1; index += 1) {
        const [x0, y0] = ring[index];
        const [x1, y1] = ring[index + 1];
        const cross = x0 * y1 - x1 * y0;
        area += cross;
        x += (x0 + x1) * cross;
        y += (y0 + y1) * cross;
      }
      if (Math.abs(area) < 0.0001) {
        const points = ring.slice(0, -1);
        return [
          points.reduce((sum, point) => sum + point[0], 0) / points.length,
          points.reduce((sum, point) => sum + point[1], 0) / points.length,
        ];
      }
      return [x / (3 * area), y / (3 * area)];
    };
    const featureCentroid = (geometry) => {
      const polygons = geometry.type === "Polygon" ? [geometry.coordinates] : geometry.coordinates;
      const largest = polygons
        .map((polygon) => polygon[0])
        .sort((a, b) => Math.abs(polygonArea(a)) - Math.abs(polygonArea(b)))
        .at(-1);
      return ringCentroid(largest);
    };
    const mapMarkup = mapFeatures
      .map((feature) => {
        const country = alias[feature.label] || feature.label;
        const count = countryCounts.get(country) || 0;
        const level =
          count === 0
            ? 0
            : Math.min(4, 1 + Math.floor((count / maximum) * 3.2));
        const countryZh = COUNTRY_ZH[country] || country;
        return `<path class="atlas-country atlas-level-${level}"
          d="${geometryPath(feature.geometry)}"
          data-atlas-country="${escapeAttribute(country)}"
          data-atlas-count="${count}"
          tabindex="${count ? "0" : "-1"}"
          role="${count ? "button" : "img"}"
          aria-label="${escapeAttribute(tr(`${country}: ${numberFormat.format(count)} plants with checklist evidence`, `${countryZh}：${numberFormat.format(count)} 種植物有名錄證據`))}"
          data-aria-en="${escapeAttribute(country)}: ${numberFormat.format(count)} plants with checklist evidence"
          data-aria-zh="${escapeAttribute(countryZh)}：${numberFormat.format(count)} 種植物有名錄證據">
          <title data-en="${escapeHtml(country)}: ${numberFormat.format(count)} plants with checklist evidence" data-zh="${escapeHtml(countryZh)}：${numberFormat.format(count)} 種植物有名錄證據">${escapeHtml(countryName(country))}: ${numberFormat.format(count)} ${tr("plants with checklist evidence", "種植物有名錄證據")}</title>
        </path>`;
      })
      .join("");
    const markers = mapFeatures
      .map((feature) => {
        const country = alias[feature.label] || feature.label;
        const count = countryCounts.get(country) || 0;
        if (!count) return "";
        const [longitude, latitude] = featureCentroid(feature.geometry);
        const [x, y] = project([longitude, latitude]);
        if (x < 14 || x > 886 || y < 14 || y > 546) return "";
        const radius = 7.5 + Math.sqrt(count / maximum) * 9;
        const countryZh = COUNTRY_ZH[country] || country;
        return `<g class="atlas-pin" data-atlas-country="${escapeAttribute(country)}"
            data-atlas-count="${count}" tabindex="0" role="button"
            aria-label="${escapeAttribute(tr(`${country}: ${numberFormat.format(count)} plants with checklist evidence`, `${countryZh}：${numberFormat.format(count)} 種植物有名錄證據`))}"
            data-aria-en="${escapeAttribute(country)}: ${numberFormat.format(count)} plants with checklist evidence"
            data-aria-zh="${escapeAttribute(countryZh)}：${numberFormat.format(count)} 種植物有名錄證據">
            <circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${radius.toFixed(1)}"></circle>
            <text x="${x.toFixed(1)}" y="${(y + 3).toFixed(1)}">${numberFormat.format(count)}</text>
            <title data-en="${escapeHtml(country)}: ${numberFormat.format(count)} plants with checklist evidence" data-zh="${escapeHtml(countryZh)}：${numberFormat.format(count)} 種植物有名錄證據">${escapeHtml(countryName(country))}: ${numberFormat.format(count)} ${tr("plants with checklist evidence", "種植物有名錄證據")}</title>
          </g>`;
      })
      .join("");
    elements.atlas.innerHTML = `
      <title data-en="Plant checklist evidence across Asia and nearby regions" data-zh="亞洲及鄰近地區的植物名錄證據">Plant checklist evidence across Asia and nearby regions</title>
      <desc data-en="Country shapes and numbered pins show how many collection plants have checklist evidence in each area." data-zh="國家形狀及編號標記顯示每個地區有多少種植物有名錄證據。">Country shapes and numbered pins show how many collection plants have checklist evidence in each area.</desc>
      ${mapMarkup}${markers}
    `;
    const chooseCountry = (event) => {
      const target = event.target.closest("[data-atlas-country]");
      if (!target) return;
      const country = target.dataset.atlasCountry;
      const count = Number(target.dataset.atlasCount);
      if (!count) {
        showToast(
          tr(
            `No country-level checklist evidence is captured for ${country}.`,
            `未有收集到 ${COUNTRY_ZH[country] || country} 的國家層級名錄證據。`,
          ),
        );
        return;
      }
      state.country = country;
      state.visible = 24;
      elements.countryFilter.value = country;
      updateAtlasSelection();
      renderGrid(true);
    };
    elements.atlas.addEventListener("click", chooseCountry);
    elements.atlas.addEventListener("keydown", (event) => {
      if (event.key === "Enter" || event.key === " ") {
        event.preventDefault();
        chooseCountry(event);
      }
    });
    elements.atlasSelection.addEventListener("click", (event) => {
      const plantButton = event.target.closest("[data-open-plant]");
      if (plantButton) {
        openPlant(Number(plantButton.dataset.openPlant));
        return;
      }
      const exploreButton = event.target.closest("[data-atlas-explore]");
      if (!exploreButton) return;
      const country = exploreButton.dataset.atlasExplore;
      state.country = country;
      state.visible = 24;
      elements.countryFilter.value = country;
      updateAtlasSelection();
      renderGrid(true);
      document.getElementById("explore").scrollIntoView({ behavior: "smooth" });
    });

    const viewState = { zoom: 1, panX: 0.5, panY: 0.5 };
    const zoomLabel = document.getElementById("atlas-zoom-label");
    const panXInput = document.getElementById("atlas-pan-x");
    const panYInput = document.getElementById("atlas-pan-y");
    const controlHint = document.getElementById("atlas-control-hint");
    const applyAtlasView = () => {
      const viewWidth = baseWidth / viewState.zoom;
      const viewHeight = baseHeight / viewState.zoom;
      const maxX = baseWidth - viewWidth;
      const maxY = baseHeight - viewHeight;
      const viewX = maxX * viewState.panX;
      const viewY = maxY * viewState.panY;
      elements.atlas.setAttribute(
        "viewBox",
        `${viewX.toFixed(2)} ${viewY.toFixed(2)} ${viewWidth.toFixed(2)} ${viewHeight.toFixed(2)}`,
      );
      if (zoomLabel) zoomLabel.textContent = `${Math.round(viewState.zoom * 100)}%`;
      if (panXInput) {
        panXInput.disabled = viewState.zoom <= 1.001;
        panXInput.value = String(Math.round(viewState.panX * 100));
      }
      if (panYInput) {
        panYInput.disabled = viewState.zoom <= 1.001;
        panYInput.value = String(Math.round(viewState.panY * 100));
      }
      if (controlHint) {
        controlHint.dataset.en =
          viewState.zoom <= 1.001
            ? "Zoom in with + to unlock the horizontal and vertical panning bars."
            : "Drag the west–east and north–south bars to glide around the enlarged map.";
        controlHint.dataset.zh =
          viewState.zoom <= 1.001
            ? "按 + 放大後，即可使用水平及垂直平移滑桿。"
            : "拖動東西向及南北向滑桿，在放大的地圖上移動。";
        controlHint.textContent = tr(controlHint.dataset.en, controlHint.dataset.zh);
      }
    };
    elements.atlas.parentElement?.parentElement
      ?.querySelector(".atlas-controls")
      ?.addEventListener("click", (event) => {
        const button = event.target.closest("[data-atlas-zoom]");
        if (!button) return;
        const action = button.dataset.atlasZoom;
        if (action === "in") {
          viewState.zoom = Math.min(3, viewState.zoom * 1.25);
        } else if (action === "out") {
          viewState.zoom = Math.max(1, viewState.zoom / 1.25);
        } else {
          viewState.zoom = 1;
          viewState.panX = 0.5;
          viewState.panY = 0.5;
        }
        if (viewState.zoom <= 1.001) {
          viewState.zoom = 1;
          viewState.panX = 0.5;
          viewState.panY = 0.5;
        }
        applyAtlasView();
      });
    panXInput?.addEventListener("input", () => {
      viewState.panX = Number(panXInput.value) / 100;
      applyAtlasView();
    });
    panYInput?.addEventListener("input", () => {
      viewState.panY = Number(panYInput.value) / 100;
      applyAtlasView();
    });
    applyAtlasView();
    updateAtlasSelection();
  }

  function updateAtlasSelection() {
    if (!elements.atlas) return;
    elements.atlas.querySelectorAll("[data-atlas-country]").forEach((element) => {
      element.classList.toggle(
        "is-selected",
        state.country !== "all" && element.dataset.atlasCountry === state.country,
      );
    });
    if (state.country === "all") {
      const evidenceCount = new Set(
        [...atlasCountryPlants.values()].flat().map((plant) => plant.id),
      ).size;
      elements.atlasSelection.innerHTML = `
        <strong data-en="Asia &amp; nearby regions" data-zh="亞洲及鄰近地區">Asia &amp; nearby regions</strong>
        <p data-en="${numberFormat.format(evidenceCount)} plants have country-level checklist evidence. Choose a shaded country or numbered pin." data-zh="${numberFormat.format(evidenceCount)} 種植物有國家層級名錄證據。請選擇有顏色的國家或編號標記。">${numberFormat.format(evidenceCount)} plants have country-level checklist evidence. Choose a shaded country or numbered pin.</p>
      `;
      i18n.apply(elements.atlasSelection);
      return;
    }
    const countryPlants = atlasCountryPlants.get(state.country) || [];
    const topPlants = countryPlants
      .slice()
      .sort((a, b) => a.rank - b.rank)
      .slice(0, 3);
    elements.atlasSelection.innerHTML = `
      <strong>${escapeHtml(countryName(state.country))}</strong>
      <p data-en="${numberFormat.format(countryPlants.length)} plants with country-level checklist evidence." data-zh="${numberFormat.format(countryPlants.length)} 種植物有國家層級名錄證據。">${numberFormat.format(countryPlants.length)} plants with country-level checklist evidence.</p>
      ${
        topPlants.length
          ? `<div class="map-plant-links">${topPlants
              .map(
                (plant) =>
                  `<button type="button" data-open-plant="${plant.id}">${escapeHtml(plant.en)} · ${escapeHtml(plant.zh)}</button>`,
              )
              .join("")}</div>`
          : ""
      }
      <button class="atlas-explore-button" type="button" data-atlas-explore="${escapeAttribute(state.country)}">
        <span data-en="Explore ${numberFormat.format(countryPlants.length)} plants" data-zh="探索 ${numberFormat.format(countryPlants.length)} 種植物">Explore ${numberFormat.format(countryPlants.length)} plants</span> <span aria-hidden="true">↓</span>
      </button>
    `;
    i18n.apply(elements.atlasSelection);
  }

  function initializeTrails() {
    const countryCounts = new Map();
    for (const plant of plants) {
      for (const country of plant.countries || []) {
        countryCounts.set(country.name, (countryCounts.get(country.name) || 0) + 1);
      }
    }
    const preferredRegions = [
      "Hong Kong",
      "Taiwan",
      "Japan",
      "China",
      "South Korea",
      "India",
      "Thailand",
      "Russia",
    ];
    const regionTrails = preferredRegions
      .filter((country) => (countryCounts.get(country) || 0) > 0)
      .slice(0, 8)
      .map((country) => ({
        type: "Regional trail",
        typeZh: "地區路線",
        title: country,
        titleZh:
          {
            "Hong Kong": "香港",
            Taiwan: "臺灣",
            Japan: "日本",
            China: "中國",
            "South Korea": "南韓",
            India: "印度",
            Thailand: "泰國",
            Russia: "俄羅斯",
          }[country] || country,
        note: `${numberFormat.format(countryCounts.get(country))} plants with checklist evidence`,
        noteZh: `${numberFormat.format(countryCounts.get(country))} 種植物有名錄證據`,
        filters: { country },
        accent: "var(--leaf)",
        glow: "var(--leaf-pale)",
      }));
    const themeTrails = [
      {
        type: "Habitat trail",
        typeZh: "棲地路線",
        title: "Wetland wander",
        titleZh: "濕地漫遊",
        note: "Waterside, marsh, and aquatic clues",
        noteZh: "水邊、沼澤及水生線索",
        filters: { habitat: "Wetland or waterside" },
        accent: "var(--sky)",
        glow: "color-mix(in srgb, var(--sky) 30%, transparent)",
      },
      {
        type: "Habitat trail",
        typeZh: "棲地路線",
        title: "Forest canopy",
        titleZh: "森林樹冠",
        note: "Plants with woodland and forest cues",
        noteZh: "帶有林地及森林線索的植物",
        filters: { habitat: "Forest" },
        accent: "var(--leaf)",
        glow: "var(--leaf-pale)",
      },
      {
        type: "Feature trail",
        typeZh: "特徵路線",
        title: "Scented finds",
        titleZh: "芳香尋蹤",
        note: "Fragrant plants and aromatic words",
        noteZh: "芳香植物與帶香氣的名稱",
        filters: { feature: "Fragrant" },
        accent: "var(--rose)",
        glow: "var(--rose-pale)",
      },
      {
        type: "Shape trail",
        typeZh: "形態路線",
        title: "Fern corner",
        titleZh: "蕨類角落",
        note: "Plants described as ferns",
        noteZh: "描述中提及蕨類的植物",
        filters: { growthForm: "Fern" },
        accent: "var(--lilac)",
        glow: "var(--lilac-pale)",
      },
    ];
    const trails = [...regionTrails, ...themeTrails].slice(0, 12);
    elements.trailGrid.innerHTML = trails
      .map(
        (trail) => `
          <button class="trail-card" type="button"
            style="--trail-accent:${trail.accent};--trail-glow:${trail.glow}"
            data-trail="${escapeAttribute(JSON.stringify(trail.filters))}">
            <span class="trail-type" data-en="${escapeAttribute(trail.type)}" data-zh="${escapeAttribute(trail.typeZh)}">${escapeHtml(trail.type)}</span>
            <h3 data-en="${escapeAttribute(trail.title)}" data-zh="${escapeAttribute(trail.titleZh)}">${escapeHtml(trail.title)}</h3>
            <p data-en="${escapeAttribute(trail.note)}" data-zh="${escapeAttribute(trail.noteZh)}">${escapeHtml(trail.note)}</p>
          </button>
        `,
      )
      .join("");
    elements.trailGrid.addEventListener("click", (event) => {
      const card = event.target.closest("[data-trail]");
      if (!card) return;
      const filters = JSON.parse(card.dataset.trail);
      clearAdvancedFilters();
      Object.assign(state, filters);
      const elementMap = {
        country: elements.countryFilter,
        growthForm: elements.growthFilter,
        color: elements.colorFilter,
        habitat: elements.habitatFilter,
        feature: elements.featureFilter,
      };
      for (const [key, value] of Object.entries(filters)) {
        if (elementMap[key]) elementMap[key].value = value;
      }
      updateAtlasSelection();
      renderGrid(true);
      document.getElementById("explore").scrollIntoView({ behavior: "smooth" });
    });
  }

  function applyQuery(value) {
    state.query = value;
    state.visible = 24;
    elements.exploreQuery.value = value;
    elements.clearSearch.hidden = !value;
    elements.heroQuery.value = value;
    renderGrid(true);
  }

  function resetExplorer() {
    state.query = "";
    state.status = "all";
    state.sort = "rank";
    state.visible = 24;
    elements.exploreQuery.value = "";
    elements.heroQuery.value = "";
    elements.clearSearch.hidden = true;
    elements.sortSelect.value = "rank";
    clearAdvancedFilters();
    updateStatusButtons();
    renderGrid(true);
  }

  function setStatus(status, shouldScroll = false) {
    state.status = status;
    state.visible = 24;
    updateStatusButtons();
    renderGrid(true);
    if (shouldScroll) {
      document.getElementById("explore").scrollIntoView({ behavior: "smooth" });
    }
  }

  function updateStatusButtons() {
    document.querySelectorAll("[data-status]").forEach((button) => {
      const active = button.dataset.status === state.status;
      button.classList.toggle("is-active", active);
      button.setAttribute("aria-pressed", String(active));
    });
  }

  function filteredPlants() {
    const query = normalize(state.query);
    let result = plants;
    if (query) {
      result = result.filter((plant) => plant.searchText.includes(query));
    }
    if (state.status !== "all") {
      result = result.filter((plant) => plant.status === state.status);
    }
    if (state.country !== "all") {
      result = result.filter((plant) =>
        (plant.countries || []).some((country) => country.name === state.country),
      );
    }
    const traitFilters = [
      ["growthForm", state.growthForm],
      ["color", state.color],
      ["habitat", state.habitat],
      ["feature", state.feature],
    ];
    for (const [group, value] of traitFilters) {
      if (value !== "all") {
        result = result.filter((plant) =>
          (plant.traits?.[group] || []).includes(value),
        );
      }
    }
    return [...result].sort((a, b) => {
      if (state.sort === "name-en") return enCollator.compare(a.en, b.en);
      if (state.sort === "name-zh") return zhCollator.compare(a.zh, b.zh);
      if (state.sort === "observations") return b.obsGlobal - a.obsGlobal;
      return a.rank - b.rank;
    });
  }

  function renderGrid(reset = false) {
    if (reset) state.visible = Math.max(24, state.visible);
    const filtered = filteredPlants();
    const visible = filtered.slice(0, state.visible);
    updateBloomMapSelection();
    elements.grid.innerHTML = visible.map(plantCard).join("");
    elements.resultCount.textContent = querySummary(filtered.length, visible.length);
    elements.emptyState.hidden = filtered.length !== 0;
    elements.grid.hidden = filtered.length === 0;
    elements.loadMore.closest(".load-more-wrap").hidden =
      filtered.length === 0 || visible.length >= filtered.length;
  }

  function querySummary(total, visible) {
    const statusText =
      state.status === "all"
        ? ""
        : ` · ${statusInfo(state.status).short}`;
    const queryText = state.query
      ? tr(` for “${state.query}”`, `：「${state.query}」`)
      : "";
    const advancedCount = [
      state.country,
      state.growthForm,
      state.color,
      state.habitat,
      state.feature,
    ].filter((value) => value !== "all").length;
    const fieldGuideText = advancedCount
      ? tr(
          ` · ${advancedCount} field-guide ${advancedCount === 1 ? "filter" : "filters"}`,
          ` · ${advancedCount} 項野外指南篩選`,
        )
      : "";
    if (!total) {
      return tr(
        `No matching plants${queryText}${statusText}${fieldGuideText}`,
        `找不到植物${queryText}${statusText}${fieldGuideText}`,
      );
    }
    return tr(
      `Showing ${numberFormat.format(Math.min(total, visible))} of ${numberFormat.format(total)} plants${queryText}${statusText}${fieldGuideText}`,
      `顯示 ${numberFormat.format(Math.min(total, visible))} 種，共 ${numberFormat.format(total)} 種植物${queryText}${statusText}${fieldGuideText}`,
    );
  }

  function plantCard(plant) {
    const favorite = favorites.has(plant.id);
    return `
      <article class="plant-card">
        <button class="favorite-button${favorite ? " is-favorite" : ""}" type="button"
          data-favorite-id="${plant.id}"
          aria-label="${favorite ? tr("Remove from favorites", "從最愛移除") : tr("Add to favorites", "加入最愛")}: ${escapeAttribute(plant.en)}"
          aria-pressed="${favorite}">
          ${favorite ? "♥" : "♡"}
        </button>
        <button class="plant-open" type="button" data-open-plant="${plant.id}">
          <div class="plant-photo">
            <div class="photo-fallback" aria-hidden="true">✿</div>
            ${plant.image ? `<img src="${escapeAttribute(plant.image)}" alt="${escapeAttribute(plant.en)} (${escapeAttribute(plant.zh)})" loading="lazy" />` : ""}
            ${plant.image ? "" : `<span class="photo-fallback-note" data-en="No reusable photo available" data-zh="沒有可重用照片">No reusable photo available</span>`}
            <span class="status-pill">${escapeHtml(statusInfo(plant.status).short)}</span>
          </div>
          <div class="plant-card-body">
            <h3>${escapeHtml(plant.en)}</h3>
            <p class="plant-card-zh">${escapeHtml(plant.zh)}</p>
            <p class="latin-name">${escapeHtml(plant.latin)}</p>
            <p class="plant-card-note">${escapeHtml(plant.clue)}</p>
            <div class="plant-card-meta">
              <span class="rarity">${rarityLabel(plant.rank)}</span>
              <span>${numberFormat.format(plant.obsAsia)} ${tr("Asia sightings", "次亞洲觀察")}</span>
            </div>
          </div>
        </button>
      </article>
    `;
  }

  function favoriteButton(plant, className = "") {
    const favorite = favorites.has(plant.id);
    return `<button class="${className}${favorite ? " is-favorite" : ""}" type="button"
      data-dialog-favorite="${plant.id}" aria-pressed="${favorite}">
      ${favorite ? tr("♥ Saved", "♥ 已收藏") : tr("♡ Save this plant", "♡ 收藏這株植物")}
    </button>`;
  }

  function toggleFavorite(id, button) {
    if (!plantById.has(id)) return;
    if (favorites.has(id)) {
      favorites.delete(id);
      button.classList.remove("is-favorite");
      button.textContent = button.hasAttribute("data-dialog-favorite")
        ? tr("♡ Save this plant", "♡ 收藏這株植物")
        : "♡";
      button.setAttribute("aria-pressed", "false");
      showToast(tr("Removed from your plant pocket.", "已從你的植物口袋移除。"));
    } else {
      favorites.add(id);
      button.classList.add("is-favorite");
      button.textContent = button.hasAttribute("data-dialog-favorite")
        ? tr("♥ Saved", "♥ 已收藏")
        : "♥";
      button.setAttribute("aria-pressed", "true");
      showToast(tr("Saved to your plant pocket.", "已收藏到你的植物口袋。"));
    }
    try {
      localStorage.setItem("leaf-bloom-favorites", JSON.stringify([...favorites]));
    } catch {
      // Favorites remain available for this visit.
    }
  }

  function readFavorites() {
    try {
      const stored = JSON.parse(localStorage.getItem("leaf-bloom-favorites") || "[]");
      return Array.isArray(stored) ? stored.map(Number) : [];
    } catch {
      return [];
    }
  }

  function rarityLabel(rank) {
    if (rank <= 50) return tr("Very common", "非常常見");
    if (rank <= 250) return tr("Widely noticed", "廣泛留意");
    if (rank <= 700) return tr("Often spotted", "經常遇見");
    return tr("Frequently recorded", "錄得頻繁");
  }

  function rankSearchMatches(query) {
    return plants
      .filter((plant) => plant.searchText.includes(query))
      .sort((a, b) => {
        const aScore = matchScore(a, query);
        const bScore = matchScore(b, query);
        return bScore - aScore || a.rank - b.rank;
      });
  }

  function matchScore(plant, query) {
    const exactNames = [plant.en, plant.zh, plant.latin].map(normalize);
    if (exactNames.includes(query)) return 4;
    if (exactNames.some((name) => name.startsWith(query))) return 3;
    if (exactNames.some((name) => name.includes(query))) return 2;
    return 1;
  }

  function openRandomPlant() {
    const pool = filteredPlants();
    const source = pool.length ? pool : plants;
    const plant = source[Math.floor(Math.random() * source.length)];
    openPlant(plant.id);
  }

  function initializeDialog() {
    elements.dialogClose.addEventListener("click", () => elements.dialog.close());
    elements.dialog.addEventListener("close", () => window.speechSynthesis?.cancel());
    elements.compareClose.addEventListener("click", () => elements.compareDialog.close());
    elements.compareDialog.addEventListener("click", (event) => {
      if (event.target === elements.compareDialog) elements.compareDialog.close();
    });
    elements.dialog.addEventListener("click", (event) => {
      if (event.target === elements.dialog) elements.dialog.close();
      const favoriteButtonElement = event.target.closest("[data-dialog-favorite]");
      if (favoriteButtonElement) {
        toggleFavorite(
          Number(favoriteButtonElement.dataset.dialogFavorite),
          favoriteButtonElement,
        );
      }
      const relatedButton = event.target.closest("[data-dialog-open]");
      if (relatedButton) {
        openPlant(Number(relatedButton.dataset.dialogOpen));
      }
      const galleryButton = event.target.closest("[data-photo-index]");
      if (galleryButton) {
        const index = Number(galleryButton.dataset.photoIndex);
        selectGalleryPhoto(index);
      }
      const narrationButton = event.target.closest("[data-narrate]");
      if (narrationButton) {
        narratePlant(Number(narrationButton.dataset.narrate), narrationButton);
      }
      if (event.target.closest("[data-stop-narration]")) {
        window.speechSynthesis?.cancel();
      }
      const compareButton = event.target.closest("[data-compare-plant]");
      if (compareButton) {
        openComparison(Number(compareButton.dataset.comparePlant));
      }
      const journalToggle = event.target.closest("[data-journal-toggle]");
      if (journalToggle) {
        const form = document.getElementById("journal-entry-form");
        form.hidden = !form.hidden;
        if (!form.hidden) {
          form.querySelector("[name='journal-date']").focus();
        }
      }
      const locationButton = event.target.closest("[data-journal-location]");
      if (locationButton) requestJournalLocation(locationButton);
      const saveJournalButton = event.target.closest("[data-save-journal]");
      if (saveJournalButton) saveJournalEntry(saveJournalButton);
    });
    elements.compareDialog.addEventListener("click", (event) => {
      const openButton = event.target.closest("[data-compare-open]");
      if (openButton) {
        elements.compareDialog.close();
        openPlant(Number(openButton.dataset.compareOpen));
      }
    });
  }

  function openPlant(id) {
    const plant = plantById.get(id);
    if (!plant) return;
    activeDialogPlantId = id;
    const safeWiki = safeUrl(plant.wikipediaUrl);
    const safeInat = safeUrl(plant.inatUrl);
    const safeWikidata = safeUrl(plant.wikidataUrl);
    const photos = plant.photos?.length > 0 ? plant.photos : [];
    const aliasesEn = plant.enAliases.length
      ? `<div class="alias-group"><strong data-en="Also called" data-zh="英文別名">Also called</strong><span class="alias-list">${escapeHtml(plant.enAliases.join(" · "))}</span></div>`
      : "";
    const aliasesZh = plant.zhAliases.length
      ? `<div class="alias-group"><strong data-en="Other Chinese names" data-zh="其他中文名稱">其他中文名稱</strong><span class="alias-list">${escapeHtml(plant.zhAliases.join(" · "))}</span></div>`
      : "";
    const traitLabels = Object.values(plant.traits || {}).flat();
    const uniqueTraits = [...new Set(traitLabels)];
    const countries = plant.countries || [];
    const countryPreview = countries.slice(0, 8);
    const lookalikes = findLookalikes(plant, 3);
    const gallery = photos.length
      ? photos
          .slice(0, 8)
          .map(
            (photo, index) => `
          <button class="gallery-thumb${index === 0 ? " is-active" : ""}" type="button"
            data-photo-index="${index}" aria-label="Show community photo ${index + 1}"
            data-aria-en="Show community photo ${index + 1}" data-aria-zh="顯示第 ${index + 1} 張社群照片">
            <img src="${escapeAttribute(photo.image)}" alt="" loading="lazy" />
          </button>
        `,
          )
          .join("")
      : `<p class="gallery-empty" data-en="No reusable photos are available for this plant." data-zh="此植物沒有可重用照片。">No reusable photos are available for this plant.</p>`;
    const lookalikeMarkup = lookalikes
      .map(
        (item) => `
          <button class="lookalike-card" type="button" data-dialog-open="${item.id}">
            <img src="${escapeAttribute(item.image)}" alt="" loading="lazy" />
            <span>
              <strong>${escapeHtml(item.en)}</strong>
              <span>${escapeHtml(item.zh)} · ${escapeHtml(item.latin)}</span>
            </span>
          </button>
        `,
      )
      .join("");
    const nameClueMarkup = (plant.nameClues || [])
      .map(
        (clue) =>
          `<span class="name-character">${escapeHtml(clue.character)} · ${escapeHtml(clue.meaning)}</span>`,
      )
      .join("");
    const countryMarkup = countryPreview.length
      ? countryPreview
          .map((country) => {
            const status = statusMeta[country.status] || {
              short: country.status,
              zhShort: country.status,
            };
            return `<span data-en="${escapeAttribute(country.name)} · ${escapeAttribute(status.short)}" data-zh="${escapeAttribute(COUNTRY_ZH[country.name] || country.name)} · ${escapeAttribute(status.zhShort)}">${escapeHtml(countryName(country.name))} · ${escapeHtml(statusInfo(country.status).short)}</span>`;
          })
          .join("")
      : '<span data-en="No country-level checklist evidence captured" data-zh="未收集到國家層級名錄證據">No country-level checklist evidence captured</span>';
    const moreCountries =
      countries.length > countryPreview.length
        ? `<span data-en="+${numberFormat.format(countries.length - countryPreview.length)} more" data-zh="另有 ${numberFormat.format(countries.length - countryPreview.length)} 個">+${numberFormat.format(countries.length - countryPreview.length)} more</span>`
        : "";
    const sourceLinks = [
      safeInat
        ? `<a href="${escapeAttribute(safeInat)}" target="_blank" rel="noreferrer" data-en="iNaturalist taxon ↗" data-zh="iNaturalist 分類群 ↗">iNaturalist taxon ↗</a>`
        : "",
      safeWikidata
        ? `<a href="${escapeAttribute(safeWikidata)}" target="_blank" rel="noreferrer">Wikidata ↗</a>`
        : "",
      safeWiki
        ? `<a href="${escapeAttribute(safeWiki)}" target="_blank" rel="noreferrer" data-en="Read source notes ↗" data-zh="閱讀來源說明 ↗">Read source notes ↗</a>`
        : "",
    ].join("");
    const mainPhotoMarkup = plant.image
      ? `<img data-dialog-main-photo src="${escapeAttribute(plant.image)}" alt="${escapeAttribute(plant.en)} (${escapeAttribute(plant.zh)})" />`
      : `<div class="dialog-photo-placeholder"><span aria-hidden="true">✿</span><strong data-en="No reusable photo available" data-zh="沒有可重用照片">No reusable photo available</strong><small data-en="Images without a verified reusable licence have been removed." data-zh="未確認可重用授權的圖片已被移除。">Images without a verified reusable licence have been removed.</small></div>`;
    const photoCreditMarkup = plant.imageCredit
      ? `${tr("Photo credit: ", "照片來源：")}${escapeHtml(plant.imageCredit)}.`
      : plant.image
        ? tr("Photo from iNaturalist.", "照片來自 iNaturalist。")
        : tr("No reusable photo is displayed for this plant.", "此植物沒有顯示可重用照片。");
    elements.dialogContent.innerHTML = `
      <div class="dialog-image-wrap">
        ${mainPhotoMarkup}
      </div>
      <div class="dialog-body">
        <p class="eyebrow">${escapeHtml(statusInfo(plant.status).label)} · ${tr("Asia rank", "亞洲排名")} ${formatRank(plant.rank)}</p>
        <h2 id="dialog-title">${escapeHtml(plant.en)}</h2>
        <p class="dialog-zh">${escapeHtml(plant.zh)}</p>
        <p class="latin-name dialog-latin">${escapeHtml(plant.latin)}</p>
        <div class="dialog-fact">
          <strong data-en="What to notice" data-zh="值得留意">What to notice</strong>
          <p>${escapeHtml(plant.clue)}</p>
        </div>
        <p class="dialog-description">${escapeHtml(
          plant.description ||
            tr(
              "This record currently has a photo and name-focused field note rather than a longer encyclopedic summary.",
              "此條目目前只有照片及以名稱為主的野外提示，未有較長的百科式簡介。",
            ),
        )}</p>
        <div class="dialog-section">
          <div class="dialog-section-heading">
            <h3 data-en="Read it aloud" data-zh="朗讀出來">Read it aloud</h3>
            <span class="dialog-section-note" data-en="Uses your device’s available speech voices." data-zh="使用裝置可用的語音朗讀。">Uses your device’s available speech voices.</span>
          </div>
          <div class="narration-row">
            <button class="narrate-button" type="button" data-narrate="${plant.id}" data-narration-language="en" data-en="Listen in English" data-zh="聽英文">Listen in English</button>
            <button class="narrate-button" type="button" data-narrate="${plant.id}" data-narration-language="zh" data-en="聽中文" data-zh="聽中文">聽中文</button>
            <button class="narrate-button" type="button" data-stop-narration data-en="Stop" data-zh="停止">Stop</button>
          </div>
        </div>
        ${aliasesEn}
        ${aliasesZh}

        <div class="dialog-section">
          <div class="dialog-section-heading">
            <h3 data-en="Life-stage &amp; detail gallery" data-zh="不同階段及細節相簿">Life-stage &amp; detail gallery</h3>
            <span class="dialog-section-note" data-en="Community views. Stage labels are shown only when available at the source." data-zh="社群觀察照片；只有來源提供時才會顯示生長階段標籤。">Community views. Stage labels are shown only when available at the source.</span>
          </div>
          <div class="gallery-strip">${gallery}</div>
          <p class="dialog-credit" data-dialog-photo-credit>
            ${photoCreditMarkup}
          </p>
        </div>

        <div class="dialog-section">
          <div class="dialog-section-heading">
            <h3 data-en="Seasonal observation pulse" data-zh="季節觀察脈動">Seasonal observation pulse</h3>
            <span class="dialog-section-note" data-en="Asia research-grade observations, last five years." data-zh="過去五年亞洲的研究級觀察。">Asia research-grade observations, last five years.</span>
          </div>
          <div class="seasonality-wrap" id="seasonality-wrap">
            <div class="seasonal-loading" data-en="Loading monthly observation activity…" data-zh="正在載入每月觀察活動…">Loading monthly observation activity…</div>
          </div>
        </div>

        <div class="dialog-section">
          <div class="dialog-section-heading">
            <h3 data-en="Name story" data-zh="名稱故事">Name story</h3>
            <span class="dialog-section-note" data-en="Character meanings are clues, not a complete etymology." data-zh="中文字義只是線索，並非完整詞源。">Character meanings are clues, not a complete etymology.</span>
          </div>
          <div class="name-story-grid">
            <div class="name-story-card">
              <strong data-en="Scientific placement" data-zh="科學分類位置">Scientific placement</strong>
              <p>
                ${plant.family ? tr(`Family ${escapeHtml(plant.family)}. `, `科：${escapeHtml(plant.family)}。`) : ""}
                ${plant.genus ? tr(`Genus ${escapeHtml(plant.genus)}. `, `屬：${escapeHtml(plant.genus)}。`) : ""}
                ${tr("The Latin name is", "學名為")} <em>${escapeHtml(plant.latin)}</em>.
              </p>
            </div>
            <div class="name-story-card">
              <strong data-en="Chinese naming clues" data-zh="中文命名線索">Chinese naming clues</strong>
              <p data-en="Common characters can hint at colour, growth form, or habitat." data-zh="常見中文字可提示顏色、生長形態或棲地。">Common characters can hint at colour, growth form, or habitat.</p>
              <div class="name-character-list">
                ${nameClueMarkup || '<span class="name-character" data-en="No component clues available" data-zh="沒有構詞線索">No component clues available</span>'}
              </div>
            </div>
          </div>
        </div>

        <div class="dialog-section">
          <div class="dialog-section-heading">
            <h3 data-en="Where it has checklist evidence" data-zh="名錄證據所在地">Where it has checklist evidence</h3>
            <span class="dialog-section-note" data-en="From iNaturalist place checklists; absence does not prove a plant is absent." data-zh="資料來自 iNaturalist 地區名錄；未列出不代表植物不存在。">From iNaturalist place checklists; absence does not prove a plant is absent.</span>
          </div>
          <div class="dialog-meta">${countryMarkup}${moreCountries}</div>
        </div>

        <div class="dialog-section">
          <div class="dialog-section-heading">
            <h3 data-en="Inferred field traits" data-zh="推斷的野外特徵">Inferred field traits</h3>
            <span class="dialog-section-note" data-en="Read from names and descriptions; verify before relying on them." data-zh="由名稱及描述推斷；採用前請先核實。">Read from names and descriptions; verify before relying on them.</span>
          </div>
          <div class="dialog-meta">
            ${uniqueTraits.length ? uniqueTraits.map((trait) => `<span data-en="${escapeAttribute(trait)}" data-zh="${escapeAttribute(TRAIT_ZH[trait] || trait)}">${escapeHtml(traitName(trait))}</span>`).join("") : '<span data-en="No trait cue available" data-zh="沒有特徵線索">No trait cue available</span>'}
          </div>
        </div>

        <div class="dialog-section">
          <div class="dialog-section-heading">
            <h3 data-en="Lookalikes to compare" data-zh="相似植物對照">Lookalikes to compare</h3>
            <button class="small-button" type="button" data-compare-plant="${plant.id}" data-en="Open side-by-side comparison" data-zh="開啟並排對照">Open side-by-side comparison</button>
          </div>
          <div class="lookalike-strip">
            ${lookalikeMarkup || '<p class="dialog-section-note" data-en="No close lookalikes in this collection." data-zh="此圖鑑沒有相近的相似植物。">No close lookalikes in this collection.</p>'}
          </div>
        </div>

        <div class="dialog-meta">
          <span data-en="${numberFormat.format(plant.obsAsia)} Asia observations" data-zh="${numberFormat.format(plant.obsAsia)} 次亞洲觀察">${numberFormat.format(plant.obsAsia)} Asia observations</span>
          <span data-en="${numberFormat.format(plant.obsGlobal)} global observations" data-zh="${numberFormat.format(plant.obsGlobal)} 次全球觀察">${numberFormat.format(plant.obsGlobal)} global observations</span>
          <span data-en="Photo: ${escapeHtml(plant.imageLicense || "source license")}" data-zh="照片：${escapeHtml(plant.imageLicense || "來源所示授權")}">Photo: ${escapeHtml(plant.imageLicense || "source license")}</span>
        </div>
        <div class="dialog-links">
          ${favoriteButton(plant)}
          <button class="journal-action-button" type="button" data-journal-toggle data-en="Add to field journal" data-zh="加入野外筆記">Add to field journal</button>
          <button type="button" data-dialog-open="${nextPlantId(plant.id)}" data-en="Meet another plant" data-zh="認識另一種植物">Meet another plant</button>
          ${sourceLinks}
        </div>

        <form class="journal-form" id="journal-entry-form" hidden>
          <div class="journal-form-row">
            <label><span data-en="Date" data-zh="日期">Date</span>
              <input type="date" name="journal-date" value="${new Date().toISOString().slice(0, 10)}" />
            </label>
            <label><span data-en="Place" data-zh="地點">Place</span>
              <input type="text" name="journal-place" placeholder="Park, trail, neighbourhood…" data-placeholder-en="Park, trail, neighbourhood…" data-placeholder-zh="公園、山徑、社區…" />
            </label>
          </div>
          <label><span data-en="What did you notice?" data-zh="你留意到甚麼？">What did you notice?</span>
            <textarea name="journal-note" placeholder="Leaves, flowers, scent, weather, a question…" data-placeholder-en="Leaves, flowers, scent, weather, a question…" data-placeholder-zh="葉子、花朵、氣味、天氣、一個疑問…"></textarea>
          </label>
          <div class="journal-form-actions">
            <button class="small-button" type="button" data-journal-location data-en="Use my location" data-zh="使用我的位置">Use my location</button>
            <button class="button button-primary" type="button" data-save-journal="${plant.id}" data-en="Save journal entry" data-zh="儲存野外筆記">Save journal entry</button>
            <span class="journal-form-status" data-journal-status data-en="Location is optional and stays on this device." data-zh="位置為可選項目，只會留在這部裝置。">Location is optional and stays on this device.</span>
          </div>
        </form>
        <p class="dialog-credit">${safeWiki ? tr("Description adapted from the linked Wikipedia summary; text is subject to CC BY-SA.", "簡介改編自連結的 Wikipedia 摘要，文字受 CC BY-SA 條款約束。") : ""}</p>
      </div>
    `;
    elements.dialogContent.dataset.plantId = String(id);
    i18n.apply(elements.dialogContent);
    if (elements.dialog.open) elements.dialog.close();
    elements.dialog.showModal();
    loadSeasonality(plant.id);
  }

  function formatRank(rank) {
    return `#${numberFormat.format(rank)}`;
  }

  function nextPlantId(id) {
    const index = plants.findIndex((plant) => plant.id === id);
    return plants[(index + 1 + plants.length) % plants.length].id;
  }

  function selectGalleryPhoto(index) {
    const plant = plantById.get(activeDialogPlantId);
    const photo = plant?.photos?.[index];
    if (!photo) return;
    const mainPhoto = elements.dialogContent.querySelector("[data-dialog-main-photo]");
    if (mainPhoto) {
      mainPhoto.src = photo.image;
      mainPhoto.alt = tr(
        `${plant.en} (${plant.zh}), community photo ${index + 1}`,
        `${plant.en}（${plant.zh}），社群照片 ${index + 1}`,
      );
    }
    elements.dialogContent.querySelectorAll("[data-photo-index]").forEach((button) => {
      button.classList.toggle("is-active", Number(button.dataset.photoIndex) === index);
    });
    const credit = elements.dialogContent.querySelector("[data-dialog-photo-credit]");
    if (credit) {
      credit.textContent = photo.credit
        ? tr(`Photo credit: ${photo.credit}.`, `照片來源：${photo.credit}。`)
        : tr("Photo from iNaturalist.", "照片來自 iNaturalist。");
    }
  }

  function narratePlant(id, button) {
    if (!("speechSynthesis" in window)) {
      showToast(tr("Speech narration is not available in this browser.", "此瀏覽器不支援語音朗讀。"));
      return;
    }
    const plant = plantById.get(id);
    if (!plant) return;
    const language =
      button.dataset.narrationLanguage === "zh" ? "zh-TW" : "en-US";
    const text =
      language === "zh-TW"
        ? `${plant.zh}。${plant.description || plant.clue}`
        : `${plant.en}. ${plant.clue}`;
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = language;
    utterance.rate = language === "zh-TW" ? 0.9 : 0.95;
    window.speechSynthesis.speak(utterance);
    showToast(
      language === "zh-TW"
        ? "正在朗讀中文野外提示。"
        : tr("Reading the English field note.", "正在朗讀英文野外提示。"),
    );
  }

  function findLookalikes(plant, limit) {
    const plantTraits = new Set(Object.values(plant.traits || {}).flat());
    return plants
      .filter((candidate) => candidate.id !== plant.id && Boolean(candidate.image))
      .map((candidate) => {
        const candidateTraits = new Set(Object.values(candidate.traits || {}).flat());
        let sharedTraits = 0;
        for (const trait of plantTraits) {
          if (candidateTraits.has(trait)) sharedTraits += 1;
        }
        const score =
          (plant.genus && candidate.genus === plant.genus ? 100 : 0) +
          (plant.family && candidate.family === plant.family ? 16 : 0) +
          sharedTraits * 2;
        return { candidate, score, sharedTraits };
      })
      .sort(
        (a, b) =>
          b.score - a.score ||
          a.candidate.rank - b.candidate.rank,
      )
      .slice(0, limit)
      .map((item) => item.candidate);
  }

  function openComparison(id) {
    const plant = plantById.get(id);
    if (!plant) return;
    const group = [plant, ...findLookalikes(plant, 3)];
    elements.compareContent.innerHTML = `
      <div class="compare-heading">
        <p class="eyebrow" data-en="Lookalike bench" data-zh="相似植物對照台">Lookalike bench</p>
        <h2 id="compare-title" data-en="Compare similar plants" data-zh="比較相似植物">Compare similar plants</h2>
        <p data-en="Similarity uses genus, family, and overlapping field-guide clues. Similarity is a prompt for closer inspection, not a species identification." data-zh="相似程度根據屬、科及重疊的野外指南線索計算；它只是提醒你仔細觀察，並非物種鑑定。">Similarity uses genus, family, and overlapping field-guide clues. Similarity is a prompt for closer inspection, not a species identification.</p>
      </div>
      <div class="compare-grid">
        ${group
          .map((item, index) => {
            const traits = [...new Set(Object.values(item.traits || {}).flat())].slice(0, 6);
            return `
              <article class="compare-card">
                ${item.image ? `<img src="${escapeAttribute(item.image)}" alt="${escapeAttribute(item.en)}" loading="lazy" />` : `<div class="compare-photo-placeholder"><span aria-hidden="true">✿</span><small data-en="No reusable photo" data-zh="沒有可重用照片">No reusable photo</small></div>`}
                <div class="compare-card-body">
                  <p class="eyebrow">${index === 0 ? tr("Your plant", "你選的植物") : tr(`Lookalike ${index}`, `相似植物 ${index}`)}</p>
                  <h3>${escapeHtml(item.en)}</h3>
                  <p class="compare-zh">${escapeHtml(item.zh)}</p>
                  <p class="latin-name">${escapeHtml(item.latin)}</p>
                  <p class="compare-clue">${escapeHtml(item.clue)}</p>
                  <div class="compare-tags">
                    ${traits.length ? traits.map((trait) => `<span data-en="${escapeAttribute(trait)}" data-zh="${escapeAttribute(TRAIT_ZH[trait] || trait)}">${escapeHtml(traitName(trait))}</span>`).join("") : '<span data-en="No trait cue" data-zh="沒有特徵線索">No trait cue</span>'}
                  </div>
                  <button class="small-button" type="button" data-compare-open="${item.id}" data-en="Open full entry" data-zh="開啟完整條目">Open full entry</button>
                </div>
              </article>
            `;
          })
          .join("")}
      </div>
    `;
    elements.compareDialog.showModal();
  }

  async function loadSeasonality(id) {
    const plant = plantById.get(id);
    const wrapper = document.getElementById("seasonality-wrap");
    if (!plant || !wrapper) return;
    if (seasonCache[id]) {
      renderSeasonality(seasonCache[id], wrapper);
      return;
    }
    const endDate = new Date();
    const startDate = new Date(endDate);
    startDate.setFullYear(startDate.getFullYear() - 5);
    const dateParam = (date) => date.toISOString().slice(0, 10);
    const query = new URLSearchParams({
      taxon_id: String(plant.inatTaxonId || findInatTaxonId(plant)),
      place_id: "97395",
      interval: "month",
      quality_grade: "research",
      d1: dateParam(startDate),
      d2: dateParam(endDate),
    });
    try {
      const response = await fetch(
        `https://api.inaturalist.org/v1/observations/histogram?${query}`,
      );
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const payload = await response.json();
      const months = Array(12).fill(0);
      for (const [key, value] of Object.entries(payload.results?.month || {})) {
        const month = Number(key.slice(5, 7)) - 1;
        if (month >= 0 && month < 12) months[month] += Number(value) || 0;
      }
      seasonCache[id] = months;
      saveSeasonCache();
      if (activeDialogPlantId === id) renderSeasonality(months, wrapper);
    } catch {
      if (activeDialogPlantId !== id) return;
      wrapper.innerHTML =
        `<div class="seasonal-unavailable">${tr("Seasonal observation data is unavailable right now. The iNaturalist source link still has current records.", "季節觀察資料暫時未能載入；你仍可透過 iNaturalist 來源連結查看最新紀錄。")}</div>`;
    }
  }

  function findInatTaxonId(plant) {
    const match = String(plant.inatUrl || "").match(/\/taxa\/(\d+)/);
    return match ? Number(match[1]) : null;
  }

  function renderSeasonality(months, wrapper) {
    const maximum = Math.max(...months, 1);
    const total = months.reduce((sum, value) => sum + value, 0);
    const peak = months.indexOf(Math.max(...months));
    const monthNames = tr(
      ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"],
      ["1月", "2月", "3月", "4月", "5月", "6月", "7月", "8月", "9月", "10月", "11月", "12月"],
    );
    if (!total) {
      wrapper.innerHTML =
        `<div class="seasonal-unavailable">${tr("No month-level research-grade observations were available for this species in Asia during the selected five-year window.", "在選定的五年期間，亞洲沒有此物種按月整理的研究級觀察紀錄。")}</div>`;
      return;
    }
    wrapper.innerHTML = `
      <div class="seasonal-chart" role="img" aria-label="${tr(`Monthly Asia observation activity, peaking in ${monthNames[peak]}`, `每月亞洲觀察活動，高峰為 ${monthNames[peak]}`)}">
        ${months
          .map(
            (value, index) => `
              <div class="seasonal-month" title="${tr(`${monthNames[index]}: ${numberFormat.format(value)} observations`, `${monthNames[index]}：${numberFormat.format(value)} 次觀察`)}">
                <div class="seasonal-bar-track">
                  <span class="seasonal-bar" style="height:${Math.max(2, (value / maximum) * 100).toFixed(1)}%"></span>
                </div>
                <span>${monthNames[index][0]}</span>
              </div>
            `,
          )
          .join("")}
      </div>
      <p class="seasonal-caption">${tr(`${numberFormat.format(total)} monthly records; activity peaks in ${monthNames[peak]}. Observations reflect both plant presence and people’s recording habits.`, `共 ${numberFormat.format(total)} 筆按月紀錄；活動高峰在 ${monthNames[peak]}。觀察次數同時反映植物分布與人們的記錄習慣。`)}</p>
    `;
  }

  function initializeBloomMap() {
    const mapFeatures = Array.isArray(window.ASIA_MAP) ? window.ASIA_MAP : [];
    if (!elements.bloomMap || !mapFeatures.length) return;
    const countryPlants = new Map();
    for (const plant of plants) {
      for (const country of plant.countries || []) {
        if (!countryPlants.has(country.name)) countryPlants.set(country.name, []);
        countryPlants.get(country.name).push(plant);
      }
    }
    const countryCounts = new Map(
      [...countryPlants.entries()].map(([country, items]) => [country, items.length]),
    );
    const aliases = {
      "Lao PDR": "Laos",
      "Hong Kong S.A.R.": "Hong Kong",
      "Macao S.A.R": "Macau",
    };
    const maximum = Math.max(...countryCounts.values(), 1);
    const project = ([longitude, latitude]) => {
      const x = 18 + ((longitude - 24) / 132) * 864;
      const y = 18 + ((61 - latitude) / 73) * 524;
      return [x, y];
    };
    const ringPath = (ring) =>
      ring
        .map((coordinate, index) => {
          const [x, y] = project(coordinate);
          return `${index === 0 ? "M" : "L"}${x.toFixed(1)},${y.toFixed(1)}`;
        })
        .join("") + "Z";
    const geometryPath = (geometry) =>
      geometry.type === "Polygon"
        ? geometry.coordinates.map(ringPath).join("")
        : geometry.coordinates.map((polygon) => polygon.map(ringPath).join("")).join("");
    const ringCentroid = (ring) => {
      let area = 0;
      let x = 0;
      let y = 0;
      for (let index = 0; index < ring.length - 1; index += 1) {
        const [x0, y0] = ring[index];
        const [x1, y1] = ring[index + 1];
        const cross = x0 * y1 - x1 * y0;
        area += cross;
        x += (x0 + x1) * cross;
        y += (y0 + y1) * cross;
      }
      if (Math.abs(area) < 0.0001) {
        const points = ring.slice(0, -1);
        return [
          points.reduce((sum, point) => sum + point[0], 0) / points.length,
          points.reduce((sum, point) => sum + point[1], 0) / points.length,
        ];
      }
      return [x / (3 * area), y / (3 * area)];
    };
    const featureCentroid = (geometry) => {
      const polygons =
        geometry.type === "Polygon" ? [geometry.coordinates] : geometry.coordinates;
      const largest = polygons
        .map((polygon) => polygon[0])
        .sort((a, b) => Math.abs(polygonArea(a)) - Math.abs(polygonArea(b)))
        .at(-1);
      return ringCentroid(largest);
    };
    const polygonArea = (ring) => {
      let area = 0;
      for (let index = 0; index < ring.length - 1; index += 1) {
        const [x0, y0] = ring[index];
        const [x1, y1] = ring[index + 1];
        area += x0 * y1 - x1 * y0;
      }
      return area / 2;
    };
    const mapMarkup = mapFeatures
      .map((feature) => {
        const country = aliases[feature.label] || feature.label;
        const count = countryCounts.get(country) || 0;
        const level = count === 0 ? 0 : Math.min(4, 1 + Math.floor((count / maximum) * 3.2));
        return `<path class="bloom-country bloom-country-level-${level}"
          d="${geometryPath(feature.geometry)}"
          data-map-country="${escapeAttribute(country)}"
          data-map-count="${count}"
          tabindex="${count ? "0" : "-1"}"
          role="${count ? "button" : "img"}"
          aria-label="${escapeAttribute(feature.label)}: ${numberFormat.format(count)} plants with checklist evidence">
          <title>${escapeHtml(feature.label)}: ${numberFormat.format(count)} plants</title>
        </path>`;
      })
      .join("");
    const markers = mapFeatures
      .map((feature) => {
        const country = aliases[feature.label] || feature.label;
        const count = countryCounts.get(country) || 0;
        if (!count) return "";
        const [longitude, latitude] = featureCentroid(feature.geometry);
        const [x, y] = project([longitude, latitude]);
        if (x < 12 || x > 888 || y < 12 || y > 548) return "";
        const radius = 8 + Math.sqrt(count / maximum) * 13;
        return `<g class="bloom-map-pin" data-map-country="${escapeAttribute(country)}"
            data-map-count="${count}" tabindex="0" role="button"
            aria-label="${escapeAttribute(feature.label)}: ${numberFormat.format(count)} plants">
            <circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${radius.toFixed(1)}"></circle>
            <text x="${x.toFixed(1)}" y="${(y + 3).toFixed(1)}">${numberFormat.format(count)}</text>
            <title>${escapeHtml(feature.label)}: ${numberFormat.format(count)} plants</title>
          </g>`;
      })
      .join("");
    elements.bloomMap.innerHTML = `
      <title>Plant checklist evidence across Asian countries</title>
      <desc>Country shapes and circular markers show the number of plants with country-level checklist evidence.</desc>
      ${mapMarkup}${markers}
    `;
    const selectCountry = (event) => {
      const target = event.target.closest("[data-map-country]");
      if (!target) return;
      const country = target.dataset.mapCountry;
      const count = Number(target.dataset.mapCount || 0);
      if (!count) {
        showToast(`No country-level checklist evidence is captured for ${country}.`);
        return;
      }
      state.country = country;
      state.visible = 24;
      elements.countryFilter.value = country;
      updateAtlasSelection();
      updateBloomMapSelection();
      renderGrid(true);
    };
    elements.bloomMap.addEventListener("click", selectCountry);
    elements.bloomMap.addEventListener("keydown", (event) => {
      if (event.key === "Enter" || event.key === " ") {
        event.preventDefault();
        selectCountry(event);
      }
    });
    elements.bloomMapSummary.addEventListener("click", (event) => {
      const button = event.target.closest("[data-open-plant]");
      if (button) openPlant(Number(button.dataset.openPlant));
    });
    elements.bloomMap.dataset.countryPlants = JSON.stringify(
      Object.fromEntries(
        [...countryPlants.entries()].map(([country, items]) => [
          country,
          items
            .slice()
            .sort((a, b) => a.rank - b.rank)
            .slice(0, 3)
            .map((plant) => ({
              id: plant.id,
              en: plant.en,
              zh: plant.zh,
            })),
        ]),
      ),
    );
    updateBloomMapSelection();
  }

  function updateBloomMapSelection() {
    if (!elements.bloomMap) return;
    elements.bloomMap.querySelectorAll("[data-map-country]").forEach((element) => {
      element.classList.toggle(
        "is-selected",
        state.country !== "all" && element.dataset.mapCountry === state.country,
      );
    });
    if (state.country === "all") {
      elements.bloomMapSummary.innerHTML =
        "<strong>Across Asia</strong><p>Select a country to filter the explorer and reveal representative plants.</p>";
      return;
    }
    let topPlants = [];
    try {
      const all = JSON.parse(elements.bloomMap.dataset.countryPlants || "{}");
      topPlants = all[state.country] || [];
    } catch {
      topPlants = [];
    }
    const count = Number(
      elements.bloomMap.querySelector(`[data-map-country="${CSS.escape(state.country)}"]`)
        ?.dataset.mapCount || 0,
    );
    elements.bloomMapSummary.innerHTML = `
      <strong>${escapeHtml(state.country)}</strong>
      <p>${numberFormat.format(count)} plants with country-level checklist evidence.</p>
      ${
        topPlants.length
          ? `<div class="map-plant-links">${topPlants
              .map(
                (plant) =>
                  `<button type="button" data-open-plant="${plant.id}">${escapeHtml(plant.en)} · ${escapeHtml(plant.zh)}</button>`,
              )
              .join("")}</div>`
          : ""
      }
    `;
  }

  function initializeRankGarden() {
    const top = plants.slice(0, 12);
    const maximum = top[0].obsAsia;
    elements.rankGarden.innerHTML = top
      .map(
        (plant) => `
          <button class="rank-row" type="button" data-open-plant="${plant.id}">
            <span class="rank-name">
              <strong>${escapeHtml(plant.en)}</strong>
              <span>${escapeHtml(plant.zh)}</span>
            </span>
            <span class="rank-bar" style="--bar-width:${Math.max(
              4,
              (plant.obsAsia / maximum) * 100,
            ).toFixed(2)}%"></span>
            <span class="rank-count">${numberFormat.format(plant.obsAsia)}</span>
          </button>
        `,
      )
      .join("");
    elements.rankGarden.addEventListener("click", (event) => {
      const button = event.target.closest("[data-open-plant]");
      if (button) openPlant(Number(button.dataset.openPlant));
    });
  }

  function initializeCharacterGarden() {
    const counts = new Map();
    const stopCharacters = new Set(["植", "物"]);
    for (const plant of plants) {
      const characters = new Set(Array.from(plant.zh).filter((char) => /\p{Script=Han}/u.test(char)));
      for (const char of characters) {
        if (stopCharacters.has(char)) continue;
        counts.set(char, (counts.get(char) || 0) + 1);
      }
    }
    const top = [...counts.entries()]
      .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], "zh-Hant"))
      .slice(0, 24);
    const maximum = top[0]?.[1] || 1;
    elements.characterGarden.innerHTML = top
      .map(([character, count], index) => {
        const ratio = count / maximum;
        const size = 18 + ratio * 30;
        const tone = 16 + ratio * 32;
        return `<button class="character-button" type="button" data-character="${escapeAttribute(character)}"
          style="--size:${size.toFixed(1)}px;--tone:${tone.toFixed(0)}%"
          aria-label="${escapeAttribute(character)}, appears in ${count} plant names"
          data-aria-en="${escapeAttribute(character)}, appears in ${count} plant names"
          data-aria-zh="${escapeAttribute(character)}，見於 ${count} 個植物名稱">
          ${escapeHtml(character)}
        </button>`;
      })
      .join("");
    elements.characterGarden.addEventListener("click", (event) => {
      const button = event.target.closest("[data-character]");
      if (!button) return;
      applyQuery(button.dataset.character);
      document.getElementById("explore").scrollIntoView({ behavior: "smooth" });
    });
  }

  function initializeObservationField() {
    const sample = stratifiedSample(plants, 220);
    const asiaValues = sample.map((plant) => Math.log10(plant.obsAsia + 1));
    const globalValues = sample.map((plant) => Math.log10(plant.obsGlobal + 1));
    const asiaMin = Math.min(...asiaValues);
    const asiaMax = Math.max(...asiaValues);
    const globalMin = Math.min(...globalValues);
    const globalMax = Math.max(...globalValues);
    elements.observationField.innerHTML = sample
      .map((plant) => {
        const asiaRatio = (Math.log10(plant.obsAsia + 1) - asiaMin) / (asiaMax - asiaMin || 1);
        const globalRatio =
          (Math.log10(plant.obsGlobal + 1) - globalMin) / (globalMax - globalMin || 1);
        const left = 5 + asiaRatio * 84;
        const bottom = 6 + globalRatio * 82;
        const size = 6 + asiaRatio * 14;
        return `<button class="observation-dot status-${plant.status}" type="button"
          data-open-plant="${plant.id}"
          style="left:${left.toFixed(2)}%;bottom:${bottom.toFixed(2)}%;--dot-size:${size.toFixed(1)}px;--dot-color:${statusMeta[plant.status]?.color || "var(--sage)"}"
          aria-label="${escapeAttribute(plant.en)}, ${escapeAttribute(plant.zh)}, ${numberFormat.format(plant.obsAsia)} Asia observations"
          data-aria-en="${escapeAttribute(plant.en)}, ${escapeAttribute(plant.zh)}, ${numberFormat.format(plant.obsAsia)} Asia observations"
          data-aria-zh="${escapeAttribute(plant.en)}、${escapeAttribute(plant.zh)}，${numberFormat.format(plant.obsAsia)} 次亞洲觀察"
          title="${escapeAttribute(tr(`${plant.en} · ${plant.zh} · ${numberFormat.format(plant.obsAsia)} Asia observations`, `${plant.en} · ${plant.zh} · ${numberFormat.format(plant.obsAsia)} 次亞洲觀察`))}"></button>`;
      })
      .join("");
    elements.observationField.addEventListener("click", (event) => {
      const button = event.target.closest("[data-open-plant]");
      if (button) openPlant(Number(button.dataset.openPlant));
    });
  }

  function stratifiedSample(items, count) {
    if (items.length <= count) return [...items];
    const step = items.length / count;
    return Array.from({ length: count }, (_, index) => items[Math.floor(index * step)]);
  }

  function initializeJournal() {
    renderJournal();
    elements.journalList.addEventListener("click", (event) => {
      const openButton = event.target.closest("[data-journal-plant]");
      if (openButton) {
        openPlant(Number(openButton.dataset.journalPlant));
        return;
      }
      const deleteButton = event.target.closest("[data-journal-delete]");
      if (deleteButton) {
        const index = journal.findIndex(
          (entry) => entry.id === deleteButton.dataset.journalDelete,
        );
        if (index >= 0) {
          journal.splice(index, 1);
          saveJournal();
          renderJournal();
          showToast(tr("Journal entry removed.", "已移除野外筆記。"));
        }
      }
    });
  }

  function renderJournal() {
    elements.journalCount.textContent = numberFormat.format(journal.length);
    if (!journal.length) {
      elements.journalList.innerHTML = `
        <div class="journal-empty">
          <strong data-en="Your field journal is waiting." data-zh="你的野外筆記正等着你。">Your field journal is waiting.</strong>
          <p data-en="Open a plant card, choose “Add to field journal,” and record the encounter." data-zh="打開植物卡片，選擇「加入野外筆記」，記錄這次相遇。">Open a plant card, choose “Add to field journal,” and record the encounter.</p>
        </div>
      `;
      return;
    }
    elements.journalList.innerHTML = [...journal]
      .sort((a, b) => String(b.date).localeCompare(String(a.date)))
      .map((entry) => {
        const plant = plantById.get(Number(entry.plantId));
        if (!plant) return "";
        const coordinates =
          entry.latitude !== null &&
          entry.longitude !== null &&
          entry.latitude !== undefined &&
          entry.longitude !== undefined
            ? `https://www.openstreetmap.org/?mlat=${encodeURIComponent(entry.latitude)}&mlon=${encodeURIComponent(entry.longitude)}#map=15/${encodeURIComponent(entry.latitude)}/${encodeURIComponent(entry.longitude)}`
            : "";
        return `
          <article class="journal-entry">
            ${plant.image ? `<img src="${escapeAttribute(plant.image)}" alt="${escapeAttribute(plant.en)}" loading="lazy" />` : `<div class="journal-photo-placeholder" aria-hidden="true">✿</div>`}
            <div>
              <h3>${escapeHtml(plant.en)}</h3>
              <p class="journal-zh">${escapeHtml(plant.zh)}</p>
              <span class="journal-date">${escapeHtml(formatJournalDate(entry.date))}</span>
              <span class="journal-place">${escapeHtml(entry.place || tr("Place not recorded", "未記錄地點"))}</span>
              ${entry.note ? `<span class="journal-note">${escapeHtml(entry.note)}</span>` : ""}
              <div class="journal-entry-actions">
                <button type="button" data-journal-plant="${plant.id}" data-en="Open plant" data-zh="開啟植物">Open plant</button>
                ${coordinates ? `<a href="${escapeAttribute(coordinates)}" target="_blank" rel="noreferrer" data-en="Map ↗" data-zh="地圖 ↗">Map ↗</a>` : ""}
                <button type="button" data-journal-delete="${escapeAttribute(entry.id)}" data-en="Remove" data-zh="移除">Remove</button>
              </div>
            </div>
          </article>
        `;
      })
      .join("");
  }

  function formatJournalDate(value) {
    if (!value) return tr("Date not recorded", "未記錄日期");
    const date = new Date(`${value}T00:00:00`);
    return Number.isNaN(date.valueOf())
      ? value
      : date.toLocaleDateString(tr("en-HK", "zh-Hant-HK"), {
          year: "numeric",
          month: "short",
          day: "numeric",
        });
  }

  function requestJournalLocation(button) {
    const form = button.closest(".journal-form");
    const status = form.querySelector("[data-journal-status]");
    if (!navigator.geolocation) {
      status.textContent = tr("Location is not available in this browser.", "此瀏覽器無法使用位置功能。");
      return;
    }
    status.textContent = tr("Requesting your location…", "正在要求你的位置…");
    navigator.geolocation.getCurrentPosition(
      (position) => {
        form.dataset.latitude = String(position.coords.latitude);
        form.dataset.longitude = String(position.coords.longitude);
        status.textContent = tr("Coordinates captured for this entry.", "已為這則筆記記錄座標。");
      },
      () => {
        status.textContent = tr("Location was not shared; you can still save the text entry.", "未分享位置；你仍可儲存文字筆記。");
      },
      { enableHighAccuracy: false, timeout: 8000, maximumAge: 60000 },
    );
  }

  function saveJournalEntry(button) {
    const plantId = Number(button.dataset.saveJournal);
    const plant = plantById.get(plantId);
    const form = button.closest(".journal-form");
    if (!plant || !form) return;
    const data = new FormData(form);
    const entry = {
      id:
        typeof crypto.randomUUID === "function"
          ? crypto.randomUUID()
          : `${Date.now()}-${Math.random().toString(36).slice(2)}`,
      plantId,
      date: String(data.get("journal-date") || new Date().toISOString().slice(0, 10)),
      place: String(data.get("journal-place") || "").trim(),
      note: String(data.get("journal-note") || "").trim(),
      latitude: form.dataset.latitude || null,
      longitude: form.dataset.longitude || null,
      createdAt: new Date().toISOString(),
    };
    journal.unshift(entry);
    saveJournal();
    renderJournal();
    form.reset();
    form.querySelector("[name='journal-date']").value = new Date().toISOString().slice(0, 10);
    delete form.dataset.latitude;
    delete form.dataset.longitude;
    form.querySelector("[data-journal-status]").textContent =
      tr("Location is optional and stays on this device.", "位置為可選項目，只會留在這部裝置。");
    form.hidden = true;
    showToast(tr("Saved to your private field journal.", "已儲存到你的私人野外筆記。"));
  }

  function saveJournal() {
    try {
      localStorage.setItem("leaf-bloom-journal-v1", JSON.stringify(journal));
    } catch {
      showToast(tr("The browser could not save this journal entry.", "瀏覽器未能儲存這則野外筆記。"));
    }
  }

  function loadJournal() {
    try {
      const stored = JSON.parse(localStorage.getItem("leaf-bloom-journal-v1") || "[]");
      return Array.isArray(stored) ? stored : [];
    } catch {
      return [];
    }
  }

  function initializeQuiz() {
    renderDueCount();
    createQuizRound();
    elements.quizReviewDue.addEventListener("click", () => {
      quizDueOnly = true;
      createQuizRound();
      document.getElementById("quiz").scrollIntoView({ behavior: "smooth" });
    });
    elements.quizCard.addEventListener("click", (event) => {
      const choice = event.target.closest("[data-quiz-choice]");
      if (choice && quiz && !quiz.answered) {
        answerQuiz(Number(choice.dataset.quizChoice));
        return;
      }
      const next = event.target.closest("[data-next-quiz]");
      if (next) createQuizRound();
      const meet = event.target.closest("[data-quiz-plant]");
      if (meet) openPlant(Number(meet.dataset.quizPlant));
    });
  }

  function createQuizRound() {
    const eligible = plants.filter(
      (plant) => plant.image && (plant.clue.length > 80 || plant.description.length > 80),
    );
    const recentSet = new Set(recentlyQuizzed);
    const now = Date.now();
    const due = eligible.filter((plant) => {
      const record = spacedLearning[plant.id];
      return !record || Number(record.nextDue || 0) <= now;
    });
    let pool = quizDueOnly
      ? due
      : eligible.filter((plant) => !recentSet.has(plant.id));
    if (quizDueOnly && !pool.length) {
      quizDueOnly = false;
      showToast(tr("No due cards remain. A new plant will join the deck.", "已沒有到期卡片；下一種新植物會加入牌組。"));
      pool = eligible.filter((plant) => !recentSet.has(plant.id));
    }
    if (!pool.length) pool = eligible;
    const answer = pool[Math.floor(Math.random() * pool.length)];
    recentlyQuizzed.push(answer.id);
    if (recentlyQuizzed.length > 12) recentlyQuizzed.shift();
    const distractors = shuffle(
      eligible
        .filter((plant) => plant.id !== answer.id)
        .slice(0, 800)
        .sort(() => Math.random() - 0.5),
    ).slice(0, 3);
    const choices = shuffle([answer, ...distractors]);
    quiz = { answer, choices, answered: false };
    const clue = redactNames(
      answer.clue || answer.description,
      [answer.en, answer.zh, ...answer.enAliases, ...answer.zhAliases],
    );
    elements.quizCard.innerHTML = `
      <img class="quiz-photo" src="${escapeAttribute(answer.image)}" alt="${tr("Mystery plant photo", "謎樣植物照片")}" />
      <div class="quiz-content">
        <p class="eyebrow" data-en="Mystery plant · field note" data-zh="謎樣植物・野外筆記">Mystery plant · field note</p>
        <h3 data-en="Which plant is this?" data-zh="這是哪一種植物？">Which plant is this?</h3>
        <p class="quiz-clue">${escapeHtml(clue)}</p>
        <div class="quiz-choices">
          ${choices
            .map(
              (plant) => `
                <button class="quiz-choice" type="button" data-quiz-choice="${plant.id}">
                  <strong>${escapeHtml(plant.zh)}</strong>
                  <span>${escapeHtml(plant.en)}</span>
                </button>
              `,
            )
            .join("")}
        </div>
        <div class="quiz-feedback" id="quiz-feedback"></div>
      </div>
    `;
  }

  function answerQuiz(id) {
    quiz.answered = true;
    const correct = id === quiz.answer.id;
    quizStreak = correct ? quizStreak + 1 : 0;
    elements.quizStreak.textContent = String(quizStreak);
    updateSpacedLearning(quiz.answer.id, correct);
    elements.quizCard.querySelectorAll("[data-quiz-choice]").forEach((button) => {
      const playerAnswer = Number(button.dataset.quizChoice);
      button.disabled = true;
      if (playerAnswer === quiz.answer.id) button.classList.add("is-correct");
      if (playerAnswer === id && !correct) button.classList.add("is-wrong");
    });
    const feedback = document.getElementById("quiz-feedback");
    feedback.classList.add("is-visible");
    feedback.innerHTML = `
      <p><strong>${correct ? tr("Petals for you!", "送你花瓣！") : tr("A new plant friend!", "認識了一位新植物朋友！")}</strong><br />
      ${escapeHtml(quiz.answer.en)} · ${escapeHtml(quiz.answer.zh)}
      <br /><span>${correct ? tr("This card will return later for spaced review.", "這張卡片會稍後再出現，進行間隔複習。") : tr("This card is due again in ten minutes.", "這張卡片會在十分鐘後再複習。")}</span></p>
      <div class="quiz-feedback-actions">
        <button class="button button-soft" type="button" data-quiz-plant="${quiz.answer.id}" data-en="Meet it" data-zh="認識它">Meet it</button>
        <button class="button button-primary" type="button" data-next-quiz data-en="Next mystery" data-zh="下一道謎題">Next mystery</button>
      </div>
    `;
  }

  function updateSpacedLearning(plantId, correct) {
    const previous = spacedLearning[plantId] || {
      correct: 0,
      wrong: 0,
      streak: 0,
      nextDue: 0,
    };
    const next = { ...previous };
    if (correct) {
      next.correct = Number(previous.correct || 0) + 1;
      next.streak = Number(previous.streak || 0) + 1;
      const intervals = [1, 3, 7, 14, 30, 60];
      const days = intervals[Math.min(next.streak - 1, intervals.length - 1)];
      next.nextDue = Date.now() + days * 24 * 60 * 60 * 1000;
    } else {
      next.wrong = Number(previous.wrong || 0) + 1;
      next.streak = 0;
      next.nextDue = Date.now() + 10 * 60 * 1000;
    }
    next.lastSeen = Date.now();
    spacedLearning[plantId] = next;
    try {
      localStorage.setItem("leaf-bloom-spaced-v1", JSON.stringify(spacedLearning));
    } catch {
      // Spaced review still works for this session.
    }
    renderDueCount();
  }

  function renderDueCount() {
    const now = Date.now();
    const dueCount = plants.filter((plant) => {
      const record = spacedLearning[plant.id];
      return !record || Number(record.nextDue || 0) <= now;
    }).length;
    elements.quizDue.textContent = numberFormat.format(dueCount);
  }

  function loadSpacedLearning() {
    try {
      const stored = JSON.parse(localStorage.getItem("leaf-bloom-spaced-v1") || "{}");
      return stored && typeof stored === "object" && !Array.isArray(stored) ? stored : {};
    } catch {
      return {};
    }
  }

  function redactNames(text, names) {
    let result = text;
    const sorted = [...names]
      .filter(Boolean)
      .sort((a, b) => b.length - a.length);
    for (const name of sorted) {
      result = result.replace(new RegExp(escapeRegExp(name), "gi"), "this plant");
    }
    return result;
  }

  function handleImageError(event) {
    if (!(event.target instanceof HTMLImageElement)) return;
    const image = event.target;
    if (image.classList.contains("quiz-photo") || image.closest(".dialog-image-wrap")) {
      image.style.display = "none";
      return;
    }
    image.style.display = "none";
  }

  function showToast(message) {
    clearTimeout(toastTimer);
    elements.toast.textContent = message;
    elements.toast.classList.add("is-visible");
    toastTimer = setTimeout(() => {
      elements.toast.classList.remove("is-visible");
    }, 2200);
  }

  function loadSeasonCache() {
    try {
      const stored = JSON.parse(localStorage.getItem("leaf-bloom-season-cache-v1") || "{}");
      return stored && typeof stored === "object" && !Array.isArray(stored) ? stored : {};
    } catch {
      return {};
    }
  }

  function saveSeasonCache() {
    try {
      localStorage.setItem("leaf-bloom-season-cache-v1", JSON.stringify(seasonCache));
    } catch {
      // The chart still works for the current view.
    }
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

  function escapeRegExp(value) {
    return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  }

  function shuffle(items) {
    const copy = [...items];
    for (let index = copy.length - 1; index > 0; index -= 1) {
      const swapIndex = Math.floor(Math.random() * (index + 1));
      [copy[index], copy[swapIndex]] = [copy[swapIndex], copy[index]];
    }
    return copy;
  }

  function seedShuffle(items, seed) {
    let value = seed;
    for (let index = items.length - 1; index > 0; index -= 1) {
      value = (value * 16807) % 2147483647;
      const swapIndex = value % (index + 1);
      [items[index], items[swapIndex]] = [items[swapIndex], items[index]];
    }
  }
})();
