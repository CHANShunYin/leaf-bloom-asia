(() => {
  "use strict";

  const STORAGE_KEY = "leaf-bloom-interface-language";
  const THEME_KEY = "leaf-bloom-theme";
  const body = document.body;
  const listeners = new Set();
  let language = "en";

  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved === "en" || saved === "zh") language = saved;
  } catch {
    language = "en";
  }

  function text(en, zh) {
    return language === "zh" ? zh : en;
  }

  function eachMatch(root, selector, callback) {
    if (root?.nodeType === 1 && root.matches(selector)) callback(root);
    root?.querySelectorAll?.(selector).forEach(callback);
  }

  function setIfChanged(element, property, desired) {
    if (typeof desired !== "string") return;
    if (element[property] !== desired) element[property] = desired;
  }

  function applyTranslations(root = document) {
    eachMatch(root, "[data-lang-block]", (block) => {
      const hidden = block.dataset.langBlock !== language;
      if (block.hidden !== hidden) block.hidden = hidden;
    });
    eachMatch(root, "[data-en][data-zh]", (element) => {
      const value = language === "zh" ? element.dataset.zh : element.dataset.en;
      if (element.textContent !== value) element.textContent = value;
    });
    eachMatch(root, "[data-html-en][data-html-zh]", (element) => {
      const value = language === "zh" ? element.dataset.htmlZh : element.dataset.htmlEn;
      if (typeof value !== "string") return;
      const applied = language + "\u0000" + value;
      if (element.dataset.i18nHtmlApplied === applied) return;
      element.innerHTML = value;
      element.dataset.i18nHtmlApplied = applied;
    });
    eachMatch(root, "[data-placeholder-en][data-placeholder-zh]", (element) => {
      const value =
        language === "zh" ? element.dataset.placeholderZh : element.dataset.placeholderEn;
      if (value !== undefined && element.placeholder !== value) element.placeholder = value;
    });
    eachMatch(root, "[data-aria-en][data-aria-zh]", (element) => {
      const value = language === "zh" ? element.dataset.ariaZh : element.dataset.ariaEn;
      if (value !== undefined) element.setAttribute("aria-label", value);
    });
    eachMatch(root, "[data-label-en][data-label-zh]", (element) => {
      const value = language === "zh" ? element.dataset.labelZh : element.dataset.labelEn;
      if (value !== undefined) element.setAttribute("label", value);
    });
    eachMatch(root, "[data-href-en][data-href-zh]", (element) => {
      element.setAttribute(
        "href",
        language === "zh" ? element.dataset.hrefZh : element.dataset.hrefEn,
      );
    });
  }

  function applyLanguage(nextLanguage) {
    language = nextLanguage;
    document.documentElement.lang = language === "zh" ? "zh-Hant" : "en";
    applyTranslations(document);
    document.title =
      language === "zh"
        ? body.dataset.titleZh || document.title
        : body.dataset.titleEn || document.title;
    document.querySelectorAll("[data-language-switch]").forEach((button) => {
      button.setAttribute(
        "aria-label",
        language === "zh" ? "切換至英文" : "Switch to Traditional Chinese",
      );
      button.setAttribute("aria-pressed", String(language === "zh"));
      const status = button.querySelector("[data-language-status]");
      if (status) status.textContent = language === "zh" ? "繁中" : "EN";
      const label = button.querySelector("[data-language-label]");
      if (label) label.textContent = language === "zh" ? "English" : "Traditional Chinese";
    });
    try {
      localStorage.setItem(STORAGE_KEY, language);
    } catch {
      // The selected language still applies for the current page.
    }
    listeners.forEach((listener) => listener(language));
  }

  localStorage?.getItem(STORAGE_KEY);
  window.LeafBloomI18n = {
    apply: applyTranslations,
    getLanguage: () => language,
    onChange(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    text,
  };

  document.querySelectorAll("[data-language-switch]").forEach((button) => {
    button.addEventListener("click", () => {
      applyLanguage(language === "en" ? "zh" : "en");
    });
  });

  function applyTheme(theme) {
    document.documentElement.dataset.theme = theme;
    document.querySelectorAll("[data-theme-toggle]").forEach((button) => {
      if (button.id === "theme-toggle") return;
      button.textContent = theme === "night" ? "☀" : "☾";
      button.setAttribute(
        "aria-label",
        text(
          theme === "night" ? "Switch to day garden" : "Switch to night garden",
          theme === "night" ? "切換至日間花園" : "切換至夜間花園",
        ),
      );
    });
    try {
      localStorage.setItem(THEME_KEY, theme);
    } catch {
      // Theme still applies for the current page.
    }
  }

  if (!document.getElementById("theme-toggle")) {
    let savedTheme = "";
    try {
      savedTheme = localStorage.getItem(THEME_KEY) || "";
    } catch {
      savedTheme = "";
    }
    applyTheme(
      savedTheme ||
        (window.matchMedia("(prefers-color-scheme: dark)").matches ? "night" : "day"),
    );
    document.querySelectorAll("[data-theme-toggle]").forEach((button) => {
      button.addEventListener("click", () => {
        applyTheme(document.documentElement.dataset.theme === "night" ? "day" : "night");
      });
    });
  }

  applyLanguage(language);

  const observer = new MutationObserver((mutations) => {
    const hasAddedElement = mutations.some((mutation) =>
      [...mutation.addedNodes].some((node) => node.nodeType === 1),
    );
    if (hasAddedElement) applyTranslations(document);
  });
  observer.observe(document.body, { childList: true, subtree: true });
})();
