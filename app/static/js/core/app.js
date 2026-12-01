/**
 * ToolBharat Core UI Module: Theme, i18n, Cookie Banner, Live Search & PWA registration.
 */

import { showToast } from "./helpers.js";
import { initWebVitals } from "./vitals.js";

function initThemeToggle() {
  const btn = document.getElementById("themeToggleBtn");
  if (!btn) return;
  const syncIcon = () => {
    const isDark = document.documentElement.classList.contains("dark");
    btn.textContent = isDark ? "☀️" : "🌙";
  };
  syncIcon();

  btn.addEventListener("click", () => {
    const isDark = document.documentElement.classList.toggle("dark");
    try {
      localStorage.setItem("tb_theme", isDark ? "dark" : "light");
    } catch (_) {}
    syncIcon();
  });
}

function initMobileDrawer() {
  const btn = document.getElementById("mobileMenuBtn");
  const drawer = document.getElementById("mobileNavDrawer");
  if (!btn || !drawer) return;
  btn.addEventListener("click", () => {
    drawer.classList.toggle("hidden");
  });
}

function initCookieBanner() {
  const banner = document.getElementById("cookieBanner");
  const acceptBtn = document.getElementById("cookieAcceptBtn");
  if (!banner || !acceptBtn) return;

  try {
    if (!localStorage.getItem("tb_cookie_ok")) {
      banner.classList.remove("hidden");
    }
  } catch (_) {}

  acceptBtn.addEventListener("click", () => {
    try {
      localStorage.setItem("tb_cookie_ok", "1");
    } catch (_) {}
    banner.classList.add("hidden");
  });
}

function getCookieLang() {
  const match = document.cookie.match(/(?:^|;\s*)tb_lang=(en|mr|hi)\b/);
  return match ? match[1] : null;
}

function getSavedLang() {
  try {
    const ls = localStorage.getItem("tb_lang");
    if (ls === "en" || ls === "mr" || ls === "hi") return ls;
  } catch (_) {}
  return getCookieLang();
}

function persistLang(lang) {
  document.cookie = `tb_lang=${lang}; path=/; max-age=31536000; SameSite=Lax`;
  try {
    localStorage.setItem("tb_lang", lang);
  } catch (_) {}
}

function applyDictionary(lang, dict) {
  if (!dict) return;
  document.documentElement.lang = lang;
  document.documentElement.dataset.renderedLang = lang;

  const select = document.getElementById("langSelect");
  if (select && select.value !== lang) {
    select.value = lang;
  }

  document.querySelectorAll("[data-i18n]").forEach((el) => {
    const key = el.getAttribute("data-i18n");
    if (key && dict[key]) el.textContent = dict[key];
  });
  document.querySelectorAll("[data-i18n-placeholder]").forEach((el) => {
    const key = el.getAttribute("data-i18n-placeholder");
    if (key && dict[key]) el.setAttribute("placeholder", dict[key]);
  });
}

async function clearCachedHtmlPages() {
  try {
    if (navigator.serviceWorker && navigator.serviceWorker.controller) {
      navigator.serviceWorker.controller.postMessage({ type: "CLEAR_HTML_CACHE" });
    }
    if ("caches" in window) {
      const names = await caches.keys();
      await Promise.all(
        names.map(async (name) => {
          const cache = await caches.open(name);
          const reqs = await cache.keys();
          await Promise.all(
            reqs
              .filter((r) => {
                const p = new URL(r.url).pathname;
                return !p.startsWith("/static/") && !p.startsWith("/api/i18n/") && p !== "/offline";
              })
              .map((r) => cache.delete(r))
          );
        })
      );
    }
  } catch (_) {}
}

async function switchAndApplyLanguage(lang, notify = false) {
  persistLang(lang);
  const cacheKey = `tb_i18n_v4_${lang}`;

  // Apply cached translation immediately if available
  try {
    const cachedJson = localStorage.getItem(cacheKey);
    if (cachedJson) {
      applyDictionary(lang, JSON.parse(cachedJson));
    }
  } catch (_) {}

  try {
    const resp = await fetch(`/api/i18n/${encodeURIComponent(lang)}`);
    if (!resp.ok) throw new Error("Failed loading language pack");
    const dict = await resp.json();
    try {
      localStorage.setItem(cacheKey, JSON.stringify(dict));
    } catch (_) {}

    applyDictionary(lang, dict);
    if (notify) {
      await clearCachedHtmlPages();
      showToast(`Language updated: ${dict.lang_label || lang}`);
    }
  } catch (err) {
    if (notify) showToast("Could not switch language.", true);
  }
}

function initLanguageSwitcher() {
  const select = document.getElementById("langSelect");
  if (!select) return;

  const syncFromStorage = () => {
    const saved = getSavedLang();
    const rendered = document.documentElement.dataset.renderedLang || "en";
    if (saved && (saved !== rendered || select.value !== saved)) {
      select.value = saved;
      switchAndApplyLanguage(saved, false);
    } else if (!saved) {
      // Keep localStorage aligned if user arrived with cookie only
      const current = select.value || rendered;
      if (current === "en" || current === "mr" || current === "hi") {
        persistLang(current);
      }
    }
  };

  syncFromStorage();
  window.addEventListener("pageshow", syncFromStorage);

  select.addEventListener("change", (e) => {
    switchAndApplyLanguage(e.target.value, true);
  });
}

function initHomeToolSearchAndFilter() {
  const searchInput = document.getElementById("homeToolSearch");
  const grid = document.getElementById("allToolsGrid");
  const catButtons = document.querySelectorAll(".home-cat-pill");
  const countEl = document.getElementById("visibleToolsCount");
  const statusEl = document.getElementById("searchStatusBar");
  const emptyEl = document.getElementById("noSearchResults");
  const popularSection = document.getElementById("popularSection");

  if (!grid) return;
  let activeCategory = "all";

  const applyFilter = () => {
    const q = (searchInput?.value || "").trim().toLowerCase();
    const cards = grid.querySelectorAll("[data-tool-card]");
    let visible = 0;

    cards.forEach((card) => {
      const cat = card.getAttribute("data-category");
      const hay = card.getAttribute("data-search") || "";
      const matchesCat = activeCategory === "all" || cat === activeCategory;
      const matchesQuery = !q || hay.includes(q);
      const show = matchesCat && matchesQuery;
      card.classList.toggle("hidden", !show);
      if (show) visible += 1;
    });

    if (countEl) countEl.textContent = `Showing ${visible} tool${visible === 1 ? "" : "s"}`;
    if (emptyEl) emptyEl.classList.toggle("hidden", visible > 0);
    if (popularSection) popularSection.classList.toggle("hidden", Boolean(q));

    if (statusEl) {
      if (q) {
        statusEl.classList.remove("hidden");
        statusEl.textContent = `Found ${visible} matching tool(s) for "${q}"`;
      } else {
        statusEl.classList.add("hidden");
      }
    }
  };

  if (searchInput) {
    searchInput.addEventListener("input", applyFilter);
  }

  catButtons.forEach((btn) => {
    btn.addEventListener("click", () => {
      activeCategory = btn.getAttribute("data-cat-filter") || "all";
      catButtons.forEach((b) => {
        const isOn = b === btn;
        if (isOn) {
          b.className = "home-cat-pill rounded-full bg-slate-900 dark:bg-white text-white dark:text-slate-950 px-3.5 py-1.5 text-xs font-extrabold transition";
        } else {
          b.className = "home-cat-pill rounded-full border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 px-3.5 py-1.5 text-xs font-bold hover:border-indigo-400 transition";
        }
      });
      applyFilter();
    });
  });
}

function registerServiceWorker() {
  if ("serviceWorker" in navigator) {
    window.addEventListener("load", () => {
      navigator.serviceWorker.register("/sw.js").catch(() => {});
    });
  }
}

document.addEventListener("DOMContentLoaded", () => {
  initThemeToggle();
  initMobileDrawer();
  initCookieBanner();
  initLanguageSwitcher();
  initHomeToolSearchAndFilter();
  registerServiceWorker();
  initWebVitals();
});
