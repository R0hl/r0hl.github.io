"use strict";
/* Kinotéka – statická verze (HTML + CSS + JS, bez serveru).
 * Host: seznam, rozkoukané tituly a nastavení jsou v localStorage prohlížeče.
 * Přihlášený: totéž v databázi (js/backend.js). TMDB se volá přímo z prohlížeče (klíč z config/config.js).
 * Soubory se načítají v pořadí z index.html a sdílejí globální rozsah (bez modulů, funguje i z file://). */
/* ── Překlady a směrování ───────────────────────────────── */
function applyI18n() {
  document.documentElement.lang = LANG === "en" ? "en" : "cs";
  document.querySelectorAll("[data-i18n]").forEach((n) => { n.textContent = t(n.dataset.i18n); });
  document.querySelectorAll("[data-i18n-ph]").forEach((n) => { n.placeholder = t(n.dataset.i18nPh); });
  updateGenreBtn();
  renderAccount();
}

/* Přepíše všechny texty v aktuálním jazyce bez přenačtení stránky. */
function refreshUI() {
  fillProviderOptions();
  applyI18n();
  buildGenres();
  buildRating();
  paneEmpty(PANES.search);
  paneEmpty(PANES.list);
  route();
}

function go(name) {
  location.hash = name;
  route();
}

function route() {
  let name = (location.hash || "").replace("#", "");
  if (!VIEWS.includes(name)) name = "search";
  for (const v of VIEWS) $(`view-${v}`).hidden = v !== name;
  document.querySelectorAll(".nav").forEach((a) => a.classList.toggle("active", a.dataset.view === name));

  if (name === "search") {
    if (!SEARCH.started) {
      SEARCH.started = true;
      searchReset();
    } else {
      renderSearchGrid();
    }
  } else if (name === "list") {
    renderLibrary();
  } else if (name === "watch") {
    renderWatch();
  } else {
    renderSettings();
  }
}

/* ── Inicializace ───────────────────────────────────────── */
function bindEvents() {
  window.addEventListener("hashchange", route);
  window.addEventListener("message", onPlayerMessage);

  $("q").addEventListener("input", scheduleSearch);
  $("q").addEventListener("keydown", (e) => { if (e.key === "Enter") searchReset(); });
  $("type").addEventListener("change", scheduleSearch);
  $("rating").addEventListener("change", scheduleSearch);
  $("reset").addEventListener("click", resetFilters);
  $("more").addEventListener("click", () => searchFetch());

  $("genreBtn").addEventListener("click", (e) => {
    e.stopPropagation();
    $("genrePanel").hidden = !$("genrePanel").hidden;
  });
  document.addEventListener("click", (e) => {
    if (!e.target.closest(".dropdown")) $("genrePanel").hidden = true;
  });
  document.addEventListener("keydown", (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "f") {
      e.preventDefault();
      go("search");
      $("q").focus();
      $("q").select();
    }
  });

  $("libMode").addEventListener("change", renderLibrary);
  $("libFilter").addEventListener("input", renderLibrary);

  $("setSave").addEventListener("click", saveSettingsForm);
  $("setClear").addEventListener("click", clearData);
  $("wProvider").addEventListener("change", (e) => switchProvider(e.target.value));
  $("wChangeMatch").addEventListener("click", changeMatch);
  bindAuthEvents();

  $("player").addEventListener("load", () => {
    clearTimeout(loadTimer);
    $("playerLoading").hidden = true;
  });
}

function init() {
  loadState();
  fillProviderOptions();
  bindEvents();
  applyI18n();
  buildGenres();
  buildRating();
  paneEmpty(PANES.search);
  paneEmpty(PANES.list);
  if (!TMDB_API_KEY) toast(t("err_nokey"));
  route();
  initAuth();
}

init();