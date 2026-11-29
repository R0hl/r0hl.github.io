"use strict";

/* ==========================================================================
   KONFIGURACE
   ========================================================================== */

// TMDB klíč (v3 API key nebo Read Access Token). Můžeš ho sem vložit natvrdo,
// nebo ho zadat v Nastavení (uloží se do localStorage prohlížeče).
const DEFAULT_TMDB_KEY = "";

const TMDB_BASE = "https://api.themoviedb.org/3";
const TMDB_IMG = "https://image.tmdb.org/t/p/";

// Adresy přehrávačů – otevírají se v nové záložce.
// Proměnné: {imdb_id}, {tmdb_id}, {type}, {season}, {episode}
const EMBED_MOVIE = "https://vidsrc.mov/embed/movie/{imdb_id}";
const EMBED_TV = "https://vidsrc.mov/embed/tv/{imdb_id}/{season}/{episode}";

const APP_NAME = "Kinoteka";
const SETTINGS_KEY = "kinoteka.settings";
const DB_KEY = "kinoteka.db";
const FALLBACK_SEASONS = 10;
const FALLBACK_EPISODES = 30;
const RATING_VALUES = [0, 5, 6, 6.5, 7, 7.5, 8, 8.5, 9];

// (název, id žánru pro filmy, id žánru pro seriály) – null = typ žánr nemá
const GENRES = [
  ["Akční", 28, 10759], ["Dobrodružný", 12, 10759], ["Animovaný", 16, 16],
  ["Komedie", 35, 35], ["Krimi", 80, 80], ["Dokumentární", 99, 99], ["Drama", 18, 18],
  ["Rodinný", 10751, 10751], ["Fantasy", 14, 10765], ["Historický", 36, null],
  ["Horor", 27, null], ["Hudební", 10402, null], ["Mysteriózní", 9648, 9648],
  ["Romantický", 10749, null], ["Sci-Fi", 878, 10765], ["Thriller", 53, null],
  ["Válečný", 10752, 10768], ["Western", 37, 37], ["Pro děti", null, 10762],
  ["Reality show", null, 10764],
];
const GENRE_IDS = Object.fromEntries(GENRES.map(([n, m, t]) => [n, { movie: m, tv: t }]));
const GENRE_EN = {
  "Akční": "Action", "Dobrodružný": "Adventure", "Animovaný": "Animation",
  "Komedie": "Comedy", "Krimi": "Crime", "Dokumentární": "Documentary", "Drama": "Drama",
  "Rodinný": "Family", "Fantasy": "Fantasy", "Historický": "History", "Horor": "Horror",
  "Hudební": "Music", "Mysteriózní": "Mystery", "Romantický": "Romance", "Sci-Fi": "Sci-Fi",
  "Thriller": "Thriller", "Válečný": "War", "Western": "Western", "Pro děti": "Kids",
  "Reality show": "Reality",
};

/* ==========================================================================
   PŘEKLADY
   ========================================================================== */
const STR = {
  cs: {
    err_nokey: "Chybí TMDB API klíč. Přidej ho v Nastavení (je zdarma).",
    err_net: "Nepodařilo se spojit s TMDB. Zkontroluj připojení k internetu.",
    err_badkey: "TMDB odmítl API klíč. Zkontroluj ho v Nastavení.",
    err_notfound: "Titul nebyl nalezen.",
    err_http: "TMDB vrátilo chybu {code}.",
    untitled: "Bez názvu",
    badge_tv: "SERIÁL",
    badge_watching: "▶ Rozkoukáno",
    no_image: "bez obrázku",
    nav_search: "🔎   Vyhledávání",
    nav_list: "🔖   Můj seznam",
    nav_settings: "⚙   Nastavení",
    credit_side: "Data a plakáty: TMDB",
    detail_empty: "Vyber film nebo seriál\nvlevo a tady se zobrazí jeho detail.",
    detail_save: "＋  Uložit na později",
    detail_saved: "✓  Uloženo",
    detail_remove: "✓  Odebrat (dokoukáno)",
    btn_watch: "▶  Zhlédnout",
    btn_continue: "▶  Pokračovat",
    no_overview: "Popis není k dispozici.",
    loading: "načítám…",
    imdb_label: "IMDb: {id}",
    per_ep_min: "~{n} min / díl",
    season_1: "{n} série", season_2: "{n} série", season_5: "{n} sérií",
    episode_1: "{n} díl", episode_2: "{n} díly", episode_5: "{n} dílů",
    vote_1: "{n} hlas", vote_2: "{n} hlasy", vote_5: "{n} hlasů",
    picker_note_new: "Vyber sérii a díl.",
    picker_note_resume: "Pokračuješ tam, kde jsi naposledy skončil. Můžeš zvolit jiný díl.",
    picker_note_unknown: "Seznam dílů se nepodařilo načíst, zobrazen obecný rozsah.",
    picker_season: "Série",
    picker_episode: "Díl",
    picker_play: "▶  Přehrát · S{s} E{e}",
    search_ph: "Hledat film nebo seriál…  (prázdné = populární tituly)",
    type_all: "Filmy i seriály",
    type_movies: "Filmy",
    type_tv: "Seriály",
    genres_btn: "Žánry  ▾",
    genres_btn_n: "Žánry ({n})  ▾",
    reset_filters: "Zrušit filtry",
    rating_any: "Libovolné hodnocení",
    notice_open_settings: "Otevřít nastavení",
    err_title: "<b>Něco se nepovedlo.</b><br>{msg}",
    err_nokey_html: "<b>Pro vyhledávání je potřeba TMDB API klíč.</b><br>Je zdarma – zaregistruj se na themoviedb.org, v Nastavení účtu → API si vygeneruj klíč a vlož ho v nastavení Kinotéky.",
    searching: "Hledám…",
    no_results: "Nic jsme nenašli. Zkus upravit hledání nebo filtry.",
    no_genre_combo: "Vybraná kombinace žánrů pro tento typ titulů neexistuje.",
    results_for: "Výsledky pro „{q}“",
    popular: "Populární tituly",
    by_filters: "Podle filtrů",
    shown: "zobrazeno {n}",
    load_more: "Načíst další výsledky",
    genre_hint: "U seriálů nejsou všechny žánry – seriály\ns nepodporovaným žánrem se přeskočí.",
    lib_title: "Můj seznam",
    lib_title_n: "Můj seznam  ·  {n}",
    lib_all: "Vše",
    lib_want: "Chci vidět",
    lib_watching: "Rozkoukané",
    lib_filter_ph: "Filtrovat podle názvu…",
    lib_empty: "Zatím tu nic není.\nUlož si tituly ve Vyhledávání nebo něco začni sledovat.",
    lib_no_match: "Žádný titul neodpovídá filtru.",
    settings_title: "Nastavení",
    lbl_api_key: "TMDB API klíč",
    api_key_ph: "TMDB API klíč (v3) nebo Read Access Token",
    show_key: "zobrazit",
    lbl_lang: "Jazyk aplikace",
    lang_cs: "Čeština",
    lang_en: "Angličtina",
    lbl_watching: "Sledování",
    resume_opt: "Pokračovat tam, kde jsem skončil",
    resume_tip: "Výběr dílu u seriálů se nabídne od naposledy otevřeného dílu.",
    btn_export: "Exportovat data (JSON)",
    btn_import: "Importovat data",
    import_err_title: "Import se nezdařil",
    import_err: "Soubor se nepodařilo načíst. Zkontroluj, že jde o export Kinotéky.",
    storage_path: "localStorage tohoto prohlížeče",
    data_where: "Data: {path}",
    credit_text: "Metadata a plakáty poskytuje TMDB. Tato aplikace není TMDB ani IMDb schválená ani certifikovaná.",
    settings_save: "Uložit",
    cancel: "Zrušit",
    url_missing_title: "Adresa není nastavená",
    url_missing: "Vyplň EMBED_MOVIE nebo EMBED_TV nahoře v souboru app.js.",
    url_invalid_title: "Neplatná adresa",
    url_invalid: "Adresa embedu musí začínat https:// nebo http://.",
    ok: "OK",
  },
  en: {
    err_nokey: "Missing TMDB API key. Add it in Settings (it's free).",
    err_net: "Could not connect to TMDB. Check your internet connection.",
    err_badkey: "TMDB rejected the API key. Check it in Settings.",
    err_notfound: "Title not found.",
    err_http: "TMDB returned error {code}.",
    untitled: "Untitled",
    badge_tv: "SERIES",
    badge_watching: "▶ In progress",
    no_image: "no image",
    nav_search: "🔎   Search",
    nav_list: "🔖   My list",
    nav_settings: "⚙   Settings",
    credit_side: "Data and posters: TMDB",
    detail_empty: "Pick a movie or series\non the left to see its details here.",
    detail_save: "＋  Save for later",
    detail_saved: "✓  Saved",
    detail_remove: "✓  Remove (finished)",
    btn_watch: "▶  Watch",
    btn_continue: "▶  Continue",
    no_overview: "No description available.",
    loading: "loading…",
    imdb_label: "IMDb: {id}",
    per_ep_min: "~{n} min / episode",
    season_1: "{n} season", season_5: "{n} seasons",
    episode_1: "{n} episode", episode_5: "{n} episodes",
    vote_1: "{n} vote", vote_5: "{n} votes",
    picker_note_new: "Pick a season and episode.",
    picker_note_resume: "You're continuing where you left off. You can pick another episode.",
    picker_note_unknown: "Couldn't load the episode list, showing a generic range.",
    picker_season: "Season",
    picker_episode: "Episode",
    picker_play: "▶  Play · S{s} E{e}",
    search_ph: "Search for a movie or series…  (empty = popular titles)",
    type_all: "Movies & series",
    type_movies: "Movies",
    type_tv: "Series",
    genres_btn: "Genres  ▾",
    genres_btn_n: "Genres ({n})  ▾",
    reset_filters: "Clear filters",
    rating_any: "Any rating",
    notice_open_settings: "Open settings",
    err_title: "<b>Something went wrong.</b><br>{msg}",
    err_nokey_html: "<b>A TMDB API key is required for search.</b><br>It's free – sign up at themoviedb.org, generate a key under Account Settings → API and paste it into Kinotéka's settings.",
    searching: "Searching…",
    no_results: "Nothing found. Try changing the search or filters.",
    no_genre_combo: "The selected genre combination doesn't exist for this type of title.",
    results_for: "Results for “{q}”",
    popular: "Popular titles",
    by_filters: "By filters",
    shown: "showing {n}",
    load_more: "Load more results",
    genre_hint: "Not all genres exist for series –\nseries with an unsupported genre are skipped.",
    lib_title: "My list",
    lib_title_n: "My list  ·  {n}",
    lib_all: "All",
    lib_want: "Want to watch",
    lib_watching: "In progress",
    lib_filter_ph: "Filter by title…",
    lib_empty: "Nothing here yet.\nSave titles from Search or start watching something.",
    lib_no_match: "No title matches the filter.",
    settings_title: "Settings",
    lbl_api_key: "TMDB API key",
    api_key_ph: "TMDB API key (v3) or Read Access Token",
    show_key: "show",
    lbl_lang: "App language",
    lang_cs: "Čeština",
    lang_en: "English",
    lbl_watching: "Watching",
    resume_opt: "Continue where I left off",
    resume_tip: "The episode picker for series starts at the last opened episode.",
    btn_export: "Export data (JSON)",
    btn_import: "Import data",
    import_err_title: "Import failed",
    import_err: "The file could not be read. Make sure it is an export from Kinoteka.",
    storage_path: "localStorage of this browser",
    data_where: "Data: {path}",
    credit_text: "Metadata and posters are provided by TMDB. This app is not endorsed or certified by TMDB or IMDb.",
    settings_save: "Save",
    cancel: "Cancel",
    url_missing_title: "Address not set",
    url_missing: "Fill in EMBED_MOVIE or EMBED_TV at the top of app.js.",
    url_invalid_title: "Invalid address",
    url_invalid: "The embed address must start with https:// or http://.",
    ok: "OK",
  },
};

let UI = "cs";

function uiCode(v) { return String(v || "").toLowerCase().startsWith("en") ? "en" : "cs"; }
function normalizeLang(v) { return uiCode(v) === "en" ? "en-US" : "cs-CZ"; }

function T(key, vars = {}) {
  let s = STR[UI][key];
  if (s === undefined) s = STR.cs[key];
  if (s === undefined) s = key;
  return s.replace(/\{(\w+)\}/g, (m, k) => (k in vars ? String(vars[k]) : m));
}

function fmtNum(n) {
  return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, UI === "cs" ? " " : ",");
}

// Skloňování: name_1 / name_2 / name_5 (en: name_1 / name_5)
function npl(name, n) {
  let form;
  if (UI === "en") form = n === 1 ? 1 : 5;
  else form = n === 1 ? 1 : (n >= 2 && n <= 4 ? 2 : 5);
  return T(`${name}_${form}`, { n: fmtNum(n) });
}

function gname(name) { return UI === "en" ? (GENRE_EN[name] || name) : name; }

/* ==========================================================================
   ÚLOŽIŠTĚ (localStorage)
   ========================================================================== */
const DEFAULT_SETTINGS = { tmdb_key: "", lang: "cs-CZ", auto_resume: true };

function loadSettings() {
  try {
    return { ...DEFAULT_SETTINGS, ...JSON.parse(localStorage.getItem(SETTINGS_KEY) || "{}") };
  } catch (_) {
    return { ...DEFAULT_SETTINGS };
  }
}
function saveSettings() {
  try { localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings)); } catch (_) { /* plná paměť */ }
}

function loadDb() {
  try {
    const d = JSON.parse(localStorage.getItem(DB_KEY) || "null");
    if (d && typeof d === "object") {
      return { watchlist: d.watchlist || {}, progress: d.progress || {} };
    }
  } catch (_) { /* poškozená data – začneme znovu */ }
  return { watchlist: {}, progress: {} };
}
function saveDb() {
  try { localStorage.setItem(DB_KEY, JSON.stringify(db)); } catch (_) { /* plná paměť */ }
}

const settings = loadSettings();
settings.lang = normalizeLang(settings.lang);
const db = loadDb();

const nowSec = () => Date.now() / 1000;

function stripItem(item) {
  const out = {};
  for (const [k, v] of Object.entries(item)) if (!k.startsWith("_")) out[k] = v;
  return out;
}

const store = {
  wlAdd(item) {
    const prev = db.watchlist[item.key];
    db.watchlist[item.key] = { item: stripItem(item), added_at: prev ? prev.added_at : nowSec() };
    saveDb();
  },
  wlRemove(key) { delete db.watchlist[key]; saveDb(); },
  wlHas(key) { return Object.prototype.hasOwnProperty.call(db.watchlist, key); },
  wlKeys() { return new Set(Object.keys(db.watchlist)); },
  wlAll() {
    return Object.values(db.watchlist)
      .sort((a, b) => b.added_at - a.added_at)
      .map(r => r.item);
  },
  saveProgress(item, season, episode, position, duration, finished) {
    db.progress[item.key] = {
      item: stripItem(item), season, episode, position, duration,
      finished: finished ? 1 : 0, updated_at: nowSec(),
    };
    saveDb();
  },
  getProgress(key) { return db.progress[key] || null; },
  removeProgress(key) { delete db.progress[key]; saveDb(); },
  recent(limit) {
    return Object.entries(db.progress)
      .map(([key, r]) => ({ ...r, key }))
      .sort((a, b) => b.updated_at - a.updated_at)
      .slice(0, limit);
  },
};

/* ==========================================================================
   POMOCNÉ FUNKCE
   ========================================================================== */
function el(tag, props = {}, ...children) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (v === null || v === undefined || v === false) continue;
    if (k === "class") node.className = v;
    else if (k === "text") node.textContent = v;
    else if (k === "value") node.value = v;
    else if (k.startsWith("on")) node.addEventListener(k.slice(2), v);
    else if (typeof v === "boolean") node[k] = v;
    else node.setAttribute(k, v);
  }
  for (const c of children.flat()) {
    if (c === null || c === undefined || c === false) continue;
    node.append(c instanceof Node ? c : document.createTextNode(String(c)));
  }
  return node;
}

function setVis(node, text) {
  node.textContent = text || "";
  node.hidden = !text;
}

function fillSelect(sel, opts) {
  const idx = Math.max(0, sel.selectedIndex);
  sel.replaceChildren(...opts.map((o, i) =>
    el("option", { value: o.value ?? String(i), text: o.label })));
  sel.selectedIndex = idx;
}

const imgUrl = (path, size) => (path ? TMDB_IMG + size + path : "");
const round1 = x => Math.round(x * 10) / 10;

function fmtRuntime(min) {
  if (!min) return "";
  const h = Math.floor(min / 60), m = min % 60;
  return h ? `${h} h ${m} min` : `${m} min`;
}

function episodeCounts(item) {
  const out = {};
  for (const s of item.season_list || []) if (s.episodes) out[s.n] = s.episodes;
  return out;
}

function buildEmbedUrl(item, season, episode) {
  const tmpl = ((item.media_type === "tv" ? EMBED_TV : EMBED_MOVIE) || "").trim();
  return tmpl
    .replaceAll("{imdb_id}", item.imdb_id || "")
    .replaceAll("{tmdb_id}", String(item.tmdb_id || ""))
    .replaceAll("{type}", item.media_type)
    .replaceAll("{season}", String(season))
    .replaceAll("{episode}", String(episode));
}

function showMessage(title, text) {
  ui.msgTitle.textContent = title;
  ui.msgText.textContent = text;
  ui.msgDlg.showModal();
}

/* ==========================================================================
   TMDB KLIENT
   ========================================================================== */
class TmdbError extends Error {
  constructor(message, code = "other") {
    super(message);
    this.code = code;
  }
}

function supported(mediaType, genres) {
  return genres.every(g => GENRE_IDS[g][mediaType] != null);
}

async function tmdbGet(path, params = {}) {
  const key = (settings.tmdb_key || DEFAULT_TMDB_KEY || "").trim();
  if (!key) throw new TmdbError(T("err_nokey"), "nokey");

  const headers = {};
  const q = { language: settings.lang, ...params };
  if (key.startsWith("eyJ") || key.length > 40) headers.Authorization = `Bearer ${key}`;
  else q.api_key = key;

  const qs = new URLSearchParams();
  for (const [k, v] of Object.entries(q)) {
    if (v !== undefined && v !== null && v !== "") qs.set(k, String(v));
  }

  let r;
  try {
    r = await fetch(`${TMDB_BASE}${path}?${qs}`, { headers });
  } catch (_) {
    throw new TmdbError(T("err_net"), "net");
  }
  if (r.status === 401) throw new TmdbError(T("err_badkey"), "badkey");
  if (r.status === 404) throw new TmdbError(T("err_notfound"), "notfound");
  if (!r.ok) throw new TmdbError(T("err_http", { code: r.status }), "other");
  return r.json();
}

function normalize(raw, mt) {
  const date = raw.release_date || raw.first_air_date || "";
  return {
    key: `${mt}:${raw.id}`,
    media_type: mt,
    tmdb_id: raw.id,
    title: raw.title || raw.name || T("untitled"),
    original_title: raw.original_title || raw.original_name || "",
    year: date.slice(0, 4),
    poster_path: raw.poster_path || null,
    overview: raw.overview || "",
    rating: round1(raw.vote_average || 0),
    votes: raw.vote_count || 0,
    genres: [],
    imdb_id: "",
    runtime: 0,
    seasons: 0,
    episodes: 0,
    season_list: [],
    detailed: false,
  };
}

async function queryTmdb(mt, st, page) {
  const ids = [...new Set(st.genres.map(g => GENRE_IDS[g][mt]))].sort((a, b) => a - b);
  if (st.query) {
    return tmdbGet(`/search/${mt}`, { query: st.query, page, include_adult: "false" });
  }
  const params = { page, sort_by: "popularity.desc", include_adult: "false" };
  if (ids.length) params.with_genres = ids.join(",");
  if (st.min > 0) {
    params["vote_average.gte"] = st.min;
    params["vote_count.gte"] = 150;
  } else {
    params["vote_count.gte"] = 20;
  }
  return tmdbGet(`/discover/${mt}`, params);
}

// Načte další dávku výsledků. Stav `st` se mění (číslo stránky, konec seznamu).
async function searchBatch(st) {
  const types = st.types.filter(t => supported(t, st.genres));
  const out = [];
  if (!types.length) { st.done = true; return out; }

  let tries = 0;
  while (tries < 4 && out.length < 12 && !st.done) {
    const page = st.page;
    const batch = [];
    let more = false;

    for (const t of types) {
      const maxp = st.maxpages[t] ?? 1e6;
      if (page > maxp) continue;
      const data = await queryTmdb(t, st, page);
      st.maxpages[t] = Math.min(Number(data.total_pages || 1), 500);
      more = more || page < st.maxpages[t];

      const need = new Set(st.genres.map(g => GENRE_IDS[g][t]));
      for (const raw of data.results || []) {
        if (st.query) { // u textového hledání API nefiltruje – dofiltrujeme sami
          if (st.min && (raw.vote_average || 0) < st.min) continue;
          const have = raw.genre_ids || [];
          if (need.size && ![...need].every(id => have.includes(id))) continue;
        }
        batch.push([raw.popularity || 0, normalize(raw, t)]);
      }
    }

    batch.sort((a, b) => b[0] - a[0]);
    for (const [, it] of batch) out.push(it);
    st.page++;
    tries++;
    if (!more) st.done = true;
  }
  return out;
}

async function fetchDetails(item) {
  const mt = item.media_type, tid = item.tmdb_id;
  const d = mt === "movie"
    ? await tmdbGet(`/movie/${tid}`)
    : await tmdbGet(`/tv/${tid}`, { append_to_response: "external_ids" });

  const out = { ...item };
  out.genres = (d.genres || []).map(g => g.name);
  out.overview = d.overview || "";
  if (!out.overview && settings.lang !== "en-US") {
    try {
      out.overview = (await tmdbGet(`/${mt}/${tid}`, { language: "en-US" })).overview || "";
    } catch (_) { /* necháme prázdné */ }
  }
  out.tagline = d.tagline || "";
  out.rating = round1(d.vote_average || item.rating || 0);
  out.votes = d.vote_count || item.votes || 0;

  if (mt === "movie") {
    out.imdb_id = d.imdb_id || "";
    out.runtime = d.runtime || 0;
  } else {
    out.imdb_id = (d.external_ids || {}).imdb_id || "";
    const rt = d.episode_run_time || [];
    out.runtime = rt[0] || 0;
    out.seasons = d.number_of_seasons || 0;
    out.episodes = d.number_of_episodes || 0;
    out.season_list = (d.seasons || [])
      .filter(s => (s.season_number || 0) > 0)
      .map(s => ({ n: s.season_number, episodes: s.episode_count || 0 }));
  }
  out.detailed = true;
  return out;
}

/* ==========================================================================
   VÝBĚR SÉRIE A DÍLU (tlačítka v detailu)
   ========================================================================== */
class EpisodePicker {
  constructor(onChange) {
    this.onChange = onChange;
    this.counts = {};
    this.season = 1;
    this.episode = 1;
    this.seasonBtns = new Map();
    this.epBtns = new Map();

    this.note = el("div", { class: "muted small" });
    this.seasonLbl = el("div", { class: "muted small" });
    this.seasonGrid = el("div", { class: "chips" });
    this.epLbl = el("div", { class: "muted small" });
    this.epGrid = el("div", { class: "chips" });

    this.root = el("div", { class: "picker", hidden: true },
      this.note,
      this.seasonLbl,
      el("div", { class: "chips-wrap s" }, this.seasonGrid),
      this.epLbl,
      el("div", { class: "chips-wrap e" }, this.epGrid));
  }

  applyStrings() {
    this.seasonLbl.textContent = T("picker_season");
    this.epLbl.textContent = T("picker_episode");
  }

  // season / episode = null → zachovat aktuální výběr
  configure(counts, note, season = null, episode = null) {
    const hasCounts = counts && Object.keys(counts).length > 0;
    this.counts = hasCounts
      ? { ...counts }
      : Object.fromEntries(Array.from({ length: FALLBACK_SEASONS }, (_, i) => [i + 1, FALLBACK_EPISODES]));

    const seasons = Object.keys(this.counts).map(Number).sort((a, b) => a - b);
    let s = season ?? this.season;
    let e = episode ?? this.episode;
    if (!(s in this.counts)) s = seasons[0];
    if (!(e >= 1 && e <= this.counts[s])) e = 1;

    this.note.textContent = note;
    this.seasonGrid.replaceChildren();
    this.seasonBtns.clear();
    for (const n of seasons) {
      const b = el("button", { type: "button", class: "chip", text: String(n),
        onclick: () => this.buildEpisodes(n, 1) });
      this.seasonBtns.set(n, b);
      this.seasonGrid.append(b);
    }
    this.buildEpisodes(s, e);
  }

  buildEpisodes(season, episode) {
    this.season = season;
    this.episode = episode;
    this.epGrid.replaceChildren();
    this.epBtns.clear();
    const n = this.counts[season] || 0;
    for (let e = 1; e <= n; e++) {
      const b = el("button", { type: "button", class: "chip", text: String(e),
        onclick: () => this.pickEpisode(e) });
      this.epBtns.set(e, b);
      this.epGrid.append(b);
    }
    this.highlight();
    this.onChange();
  }

  highlight() {
    for (const [n, b] of this.seasonBtns) b.classList.toggle("on", n === this.season);
    for (const [n, b] of this.epBtns) b.classList.toggle("on", n === this.episode);
  }

  pickEpisode(e) {
    this.episode = e;
    this.highlight();
    this.onChange();
  }
}

/* ==========================================================================
   DETAIL VPRAVO
   ========================================================================== */
class DetailPanel {
  constructor(mode, host, handlers) {
    this.mode = mode;          // "search" | "library"
    this.h = handlers;         // { onSave | onRemove, onWatch }
    this.item = null;
    this.tok = 0;
    this.loadFailed = false;

    this.emptyEl = el("div", { class: "detail-empty" });
    this.poster = el("div", { class: "poster" });
    this.title = el("h2", { class: "title" });
    this.orig = el("div", { class: "muted" });
    this.meta = el("div", { class: "muted" });
    this.rating = el("div");
    this.genres = el("div", { class: "muted" });
    this.imdb = el("div", { class: "muted" });
    this.tagline = el("div", { class: "tagline" });
    this.overview = el("p", { class: "overview" });

    this.body = el("div", { class: "detail-body" },
      this.poster, this.title, this.orig, this.meta, this.rating,
      this.genres, this.imdb, this.tagline, this.overview);

    this.picker = new EpisodePicker(() => this.updateWatchText());

    this.bFirst = el("button", { type: "button", class: mode === "search" ? "btn" : "btn danger",
      onclick: () => this.onFirst() });
    this.bWatch = el("button", { type: "button", class: "btn primary",
      onclick: () => this.onWatch() });

    this.content = el("div", { class: "detail-content", hidden: true },
      this.body,
      this.picker.root,
      el("div", { class: "detail-actions" }, this.bFirst, this.bWatch));

    host.replaceChildren(this.emptyEl, this.content);
    this.applyStrings();
    this.clear();
  }

  applyStrings() {
    this.emptyEl.textContent = T("detail_empty");
    this.picker.applyStrings();
    this.bFirst.textContent = this.mode === "search" ? T("detail_save") : T("detail_remove");
    if (this.item) {
      if (this.item.media_type === "tv") this.configurePicker(true);
      this.render();
    }
  }

  clear() {
    this.item = null;
    this.tok++;
    this.content.hidden = true;
    this.emptyEl.hidden = false;
  }

  show(item) {
    this.item = { ...item };
    const tok = ++this.tok;
    this.loadFailed = false;
    this.emptyEl.hidden = true;
    this.content.hidden = false;
    this.body.scrollTop = 0;
    this.setPoster(item.poster_path);
    this.configurePicker(false);
    this.render();

    if (!item.detailed && item.tmdb_id) {
      fetchDetails(this.item)
        .then(d => {
          if (tok !== this.tok) return;
          this.item = d;
          this.configurePicker(true);
          this.render();
        })
        .catch(() => {
          if (tok !== this.tok) return;
          this.loadFailed = true;
          this.configurePicker(true);
          this.render();
        });
    }
  }

  // Obnoví zobrazení (např. po změně uložení)
  refresh() { if (this.item) this.render(); }

  setPoster(path) {
    this.poster.replaceChildren();
    if (path) this.poster.append(el("img", { src: imgUrl(path, "w500"), alt: "" }));
    else this.poster.append(el("span", { class: "muted", text: T("no_image") }));
  }

  configurePicker(keep) {
    const it = this.item;
    if (!it || it.media_type !== "tv") { this.picker.root.hidden = true; return; }

    const counts = episodeCounts(it);
    const last = settings.auto_resume ? store.getProgress(it.key) : null;
    let note = last ? T("picker_note_resume") : T("picker_note_new");
    if (!Object.keys(counts).length && this.loadFailed) note = T("picker_note_unknown");

    let s0 = null, e0 = null;
    if (!keep) {
      s0 = last ? Math.max(1, Number(last.season) || 1) : 1;
      e0 = last ? Math.max(1, Number(last.episode) || 1) : 1;
    }
    this.picker.configure(counts, note, s0, e0);
    this.picker.root.hidden = false;
  }

  onFirst() {
    if (!this.item) return;
    if (this.mode === "search") this.h.onSave(this.item);
    else this.h.onRemove(this.item);
  }

  onWatch() {
    const it = this.item;
    if (!it) return;
    // Okno se otevře hned v rámci kliknutí (kvůli blokování popup oken); URL se doplní později.
    const win = window.open("", "_blank");
    if (it.media_type === "movie") this.h.onWatch(it, 0, 0, win);
    else this.h.onWatch(it, this.picker.season, this.picker.episode, win);
  }

  updateWatchText() {
    const it = this.item;
    if (!it) return;
    if (it.media_type === "tv") {
      this.bWatch.textContent = T("picker_play", { s: this.picker.season, e: this.picker.episode });
    } else {
      this.bWatch.textContent = it._watching ? T("btn_continue") : T("btn_watch");
    }
  }

  render() {
    const it = this.item;
    if (!it) return;

    this.title.textContent = it.title;
    setVis(this.orig, it.original_title && it.original_title !== it.title ? it.original_title : "");

    const parts = [it.year || ""];
    if (it.media_type === "movie") {
      parts.push(fmtRuntime(it.runtime));
    } else {
      if (it.seasons) parts.push(npl("season", it.seasons));
      if (it.episodes) parts.push(npl("episode", it.episodes));
      else if (!it.detailed) parts.push(T("loading"));
      if (it.runtime) parts.push(T("per_ep_min", { n: it.runtime }));
    }
    setVis(this.meta, parts.filter(Boolean).join("  ·  "));

    this.rating.replaceChildren();
    if (it.rating) {
      const votes = it.votes ? ` (${npl("vote", it.votes)})` : "";
      this.rating.append(
        el("span", { style: "color: var(--star); font-weight: 600", text: `★ ${it.rating.toFixed(1)}` }),
        el("span", { class: "muted", text: ` TMDB${votes}` }));
    }
    this.rating.hidden = !it.rating;

    setVis(this.genres, (it.genres || []).join(", "));
    setVis(this.imdb, it.imdb_id ? T("imdb_label", { id: it.imdb_id }) : "");
    setVis(this.tagline, it.tagline || "");
    this.overview.textContent = it.overview || T("no_overview");

    if (this.mode === "search") {
      const saved = store.wlHas(it.key);
      this.bFirst.textContent = saved ? T("detail_saved") : T("detail_save");
      this.bFirst.disabled = saved;
    } else {
      this.bFirst.textContent = T("detail_remove");
    }
    this.updateWatchText();
  }
}

/* ==========================================================================
   MŘÍŽKA KARET
   ========================================================================== */
class PosterGrid {
  constructor(host, onSelect) {
    this.host = host;
    this.onSelect = onSelect;
    this.items = [];
    this.byKey = new Map();
    this.selectedKey = null;
    this.saved = new Set();
  }

  clear() {
    this.items = [];
    this.byKey.clear();
    this.selectedKey = null;
    this.host.replaceChildren();
  }

  add(items) {
    const cards = [];
    for (const it of items) {
      if (this.byKey.has(it.key)) continue;
      this.items.push(it);
      this.byKey.set(it.key, it);
      cards.push(this.makeCard(it));
    }
    this.host.append(...cards);
  }

  rerender() {
    const sel = this.selectedKey;
    this.host.replaceChildren(...this.items.map(it => this.makeCard(it)));
    this.markSelected(sel);
  }

  refreshSaved(set) {
    this.saved = set;
    for (const card of this.host.children) {
      card.querySelector(".pill-saved").hidden = !set.has(card.dataset.key);
    }
  }

  makeCard(it) {
    const pw = el("div", { class: "poster-wrap" });
    if (it.poster_path) pw.append(el("img", { src: imgUrl(it.poster_path, "w342"), alt: "", loading: "lazy" }));
    else pw.append(el("div", { class: "no-img muted", text: T("no_image") }));
    if (it.media_type === "tv") pw.append(el("span", { class: "pill pill-tv", text: T("badge_tv") }));
    if (it.rating) pw.append(el("span", { class: "pill pill-rating", text: `★ ${it.rating.toFixed(1)}` }));
    if (it._watching) pw.append(el("span", { class: "pill pill-watch", text: T("badge_watching") }));
    pw.append(el("span", { class: "pill pill-saved", text: "✓", hidden: !this.saved.has(it.key) }));

    const card = el("div", {
      class: "card", tabindex: "0", role: "button",
      title: `${it.title} (${it.year || "—"})`,
      onclick: () => this.select(it.key),
      onkeydown: e => {
        if (e.key === "Enter" || e.key === " ") { e.preventDefault(); this.select(it.key); }
      },
    }, pw,
      el("div", { class: "card-title", text: it.title }),
      el("div", { class: "card-year muted", text: it.year || "—" }));
    card.dataset.key = it.key;
    return card;
  }

  markSelected(key) {
    this.selectedKey = key ?? null;
    for (const c of this.host.children) c.classList.toggle("selected", c.dataset.key === key);
  }

  select(key) {
    if (key === this.selectedKey) return;
    this.markSelected(key);
    this.onSelect(this.byKey.get(key) || null);
  }
}

/* ==========================================================================
   STAV APLIKACE
   ========================================================================== */
const ui = {};
let searchGrid, libGrid, searchDetail, libDetail;
const genreBoxes = new Map();   // název žánru → checkbox
const genreLabels = new Map();  // název žánru → span s textem
const lib = { items: [] };
const search = { token: 0, state: null, busy: false, timer: 0 };

function cacheUi() {
  const ids = [
    "navSearch", "navList", "navSettings", "creditSide",
    "pageSearch", "pageList",
    "q", "typeSel", "genreBtn", "ratingSel", "resetBtn",
    "searchStatus", "searchNotice", "noticeText", "noticeBtn",
    "searchGrid", "moreBtn", "searchDetail",
    "libTitle", "libMode", "libFilter", "libGrid", "libEmpty", "libDetail",
    "genrePopup", "settingsDlg", "setTitle", "lblKey", "setKey", "setShowKey", "lblShowKey",
    "lblLang", "setLang", "lblWatch", "setResume", "lblResume",
    "btnExport", "btnImport", "importFile", "dataWhere", "creditText",
    "setCancel", "setSave", "msgDlg", "msgTitle", "msgText", "msgOk",
  ];
  for (const id of ids) ui[id] = document.getElementById(id);
}

/* ==========================================================================
   PŘEHRÁVÁNÍ – otevře embed v nové záložce
   ========================================================================== */
async function watchItem(item, season, episode, win) {
  if (item.media_type === "movie" && item.tmdb_id && !item.detailed) {
    try { item = await fetchDetails(item); } catch (_) { /* použije se původní položka */ }
  }
  launch(item, season, episode, win);
}

function launch(item, season, episode, win) {
  const close = () => { try { if (win) win.close(); } catch (_) { /* ignorovat */ } };
  const url = buildEmbedUrl(item, season, episode);

  if (!url) {
    close();
    showMessage(T("url_missing_title"), T("url_missing"));
    return;
  }
  if (!/^https?:\/\//i.test(url)) {
    close();
    showMessage(T("url_invalid_title"), T("url_invalid"));
    return;
  }

  store.saveProgress(item, season, episode, 0, 0, false);

  if (win) {
    win.opener = null;          // ochrana: přehrávač nemá přístup k této stránce
    win.location.href = url;
  } else {
    window.open(url, "_blank", "noopener");
  }
}

/* ==========================================================================
   ZÁLOŽKA 1: VYHLEDÁVÁNÍ
   ========================================================================== */
function selectedGenres() {
  return GENRES.map(g => g[0]).filter(n => genreBoxes.get(n)?.checked);
}

function updateGenreBtn() {
  const n = selectedGenres().length;
  ui.genreBtn.textContent = n ? T("genres_btn_n", { n }) : T("genres_btn");
}

function onGenresChanged() {
  updateGenreBtn();
  scheduleSearch();
}

function toggleGenrePopup(e) {
  e.stopPropagation();
  const pop = ui.genrePopup;
  if (!pop.hidden) { pop.hidden = true; return; }
  const r = ui.genreBtn.getBoundingClientRect();
  pop.style.left = `${r.left}px`;
  pop.style.top = `${r.bottom + 4}px`;
  pop.hidden = false;
}

function scheduleSearch() {
  clearTimeout(search.timer);
  search.timer = setTimeout(runSearch, 450);
}

function runSearch() {
  clearTimeout(search.timer);
  search.token++;
  search.busy = false;
  const types = [["movie", "tv"], ["movie"], ["tv"]][ui.typeSel.selectedIndex] || ["movie", "tv"];
  search.state = {
    query: ui.q.value.trim(),
    types,
    genres: selectedGenres(),
    min: Number(ui.ratingSel.value) || 0,
    page: 1,
    done: false,
    maxpages: {},
  };
  searchGrid.clear();
  searchDetail.clear();
  ui.moreBtn.hidden = true;
  ui.searchNotice.hidden = true;
  ui.searchStatus.textContent = T("searching");
  fetchMore(search.token);
}

async function fetchMore(tok) {
  if (search.busy || tok !== search.token) return;
  search.busy = true;
  ui.moreBtn.disabled = true;
  const st = search.state;
  try {
    const items = await searchBatch(st);
    if (tok !== search.token) return;
    search.busy = false;
    searchGrid.add(items);
    showSearchStatus(st);
  } catch (exc) {
    if (tok !== search.token) return;
    search.busy = false;
    ui.searchStatus.textContent = "";
    showSearchError(exc);
  } finally {
    if (tok === search.token) ui.moreBtn.disabled = false;
  }
}

function showSearchStatus(st) {
  const n = searchGrid.items.length;
  if (!n) {
    const skipped = st.types.filter(t => !supported(t, st.genres));
    const combo = skipped.length && skipped.length === st.types.length;
    ui.searchStatus.textContent = combo ? T("no_genre_combo") : T("no_results");
  } else {
    let what;
    if (st.query) what = T("results_for", { q: st.query });
    else if (!st.genres.length && !st.min) what = T("popular");
    else what = T("by_filters");
    ui.searchStatus.textContent = `${what} · ${T("shown", { n })}`;
  }
  ui.moreBtn.hidden = st.done;
}

function showSearchError(exc) {
  const code = exc.code || "";
  if (code === "nokey") ui.noticeText.innerHTML = T("err_nokey_html");
  else ui.noticeText.innerHTML = T("err_title", { msg: escapeHtml(exc.message || String(exc)) });
  ui.noticeBtn.hidden = !(code === "nokey" || code === "badkey");
  ui.searchNotice.hidden = false;
}

function escapeHtml(s) {
  return s.replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}

function resetFilters() {
  ui.q.value = "";
  ui.typeSel.selectedIndex = 0;
  ui.ratingSel.selectedIndex = 0;
  for (const cb of genreBoxes.values()) cb.checked = false;
  updateGenreBtn();
  runSearch();
}

function refreshSearchSaved() {
  searchGrid.refreshSaved(store.wlKeys());
  searchDetail.refresh();
}

/* ==========================================================================
   ZÁLOŽKA 2: MŮJ SEZNAM
   ========================================================================== */
function nextEpisode(item, s, e) {
  const counts = episodeCounts(item);
  const keys = Object.keys(counts);
  if (!keys.length) return [s, e + 1];
  if (e < (counts[s] ?? 1e6)) return [s, e + 1];
  const later = keys.map(Number).filter(n => n > s).sort((a, b) => a - b);
  return later.length ? [later[0], 1] : null;
}

function isDone(row) {
  if (!row.finished) return false;
  if (row.item.media_type === "movie") return true;
  return nextEpisode(row.item, row.season, row.episode) === null;
}

function reloadLibrary() {
  const savedList = store.wlAll();
  const savedKeys = new Set(savedList.map(i => i.key));
  const items = [];
  const seen = new Set();

  for (const r of store.recent(500)) {
    if (isDone(r)) continue;
    items.push({ ...r.item, _watching: true, _saved: savedKeys.has(r.item.key) });
    seen.add(r.item.key);
  }
  for (const it of savedList) {
    if (!seen.has(it.key)) items.push({ ...it, _watching: false, _saved: true });
  }
  lib.items = items;
  applyLibFilter();
}

function updateLibTitle(n) {
  ui.libTitle.textContent = n ? T("lib_title_n", { n }) : T("lib_title");
}

function applyLibFilter() {
  const needle = ui.libFilter.value.trim().toLowerCase();
  const m = ui.libMode.selectedIndex;
  const shown = lib.items.filter(i =>
    (m === 0 || (m === 1 && !i._watching) || (m === 2 && i._watching)) &&
    (!needle || i.title.toLowerCase().includes(needle) ||
      (i.original_title || "").toLowerCase().includes(needle)));

  libGrid.clear();
  libDetail.clear();
  libGrid.add(shown);
  updateLibTitle(lib.items.length);

  if (!lib.items.length) {
    ui.libEmpty.textContent = T("lib_empty");
    ui.libEmpty.hidden = false;
    ui.libGrid.hidden = true;
  } else if (!shown.length) {
    ui.libEmpty.textContent = T("lib_no_match");
    ui.libEmpty.hidden = false;
    ui.libGrid.hidden = true;
  } else {
    ui.libEmpty.hidden = true;
    ui.libGrid.hidden = false;
  }
}

function removeFromLibrary(item) {
  store.wlRemove(item.key);
  store.removeProgress(item.key);
  lib.items = lib.items.filter(i => i.key !== item.key);
  applyLibFilter();
  refreshSearchSaved();
}

/* ==========================================================================
   NASTAVENÍ, DATA, JAZYK
   ========================================================================== */
function openSettings() {
  ui.setKey.value = settings.tmdb_key || "";
  ui.setKey.type = "password";
  ui.setShowKey.checked = false;
  fillSelect(ui.setLang, [
    { value: "cs-CZ", label: T("lang_cs") },
    { value: "en-US", label: T("lang_en") },
  ]);
  ui.setLang.value = normalizeLang(settings.lang);
  ui.setResume.checked = !!settings.auto_resume;
  ui.dataWhere.textContent = T("data_where", { path: T("storage_path") });
  ui.settingsDlg.showModal();
}

function saveSettingsFromDialog() {
  const oldLang = settings.lang;
  settings.tmdb_key = ui.setKey.value.trim();
  settings.lang = normalizeLang(ui.setLang.value);
  settings.auto_resume = ui.setResume.checked;
  saveSettings();
  ui.settingsDlg.close();
  if (settings.lang !== oldLang) applyLanguage();
  else runSearch();
}

function applyLanguage() {
  UI = uiCode(settings.lang);
  applyStrings();
  refreshSearchSaved();
  reloadLibrary();
  runSearch();
}

function applyStrings() {
  document.documentElement.lang = UI;
  ui.navSearch.textContent = T("nav_search");
  ui.navList.textContent = T("nav_list");
  ui.navSettings.textContent = T("nav_settings");
  ui.creditSide.textContent = T("credit_side");

  ui.q.placeholder = T("search_ph");
  ui.resetBtn.textContent = T("reset_filters");
  ui.noticeBtn.textContent = T("notice_open_settings");
  ui.moreBtn.textContent = T("load_more");
  fillSelect(ui.typeSel, [T("type_all"), T("type_movies"), T("type_tv")].map(label => ({ label })));
  fillSelect(ui.ratingSel, RATING_VALUES.map(v => ({
    value: String(v), label: v === 0 ? T("rating_any") : `★ ${v}+`,
  })));
  updateGenreBtn();
  for (const [name, span] of genreLabels) span.textContent = gname(name);
  ui.genreHint.textContent = T("genre_hint");

  fillSelect(ui.libMode, [T("lib_all"), T("lib_want"), T("lib_watching")].map(label => ({ label })));
  ui.libFilter.placeholder = T("lib_filter_ph");
  updateLibTitle(lib.items.length);

  ui.setTitle.textContent = T("settings_title");
  ui.lblKey.textContent = T("lbl_api_key");
  ui.setKey.placeholder = T("api_key_ph");
  ui.lblShowKey.textContent = T("show_key");
  ui.lblLang.textContent = T("lbl_lang");
  ui.lblWatch.textContent = T("lbl_watching");
  ui.lblResume.textContent = T("resume_opt");
  ui.setResume.parentElement.title = T("resume_tip");
  ui.btnExport.textContent = T("btn_export");
  ui.btnImport.textContent = T("btn_import");
  ui.creditText.textContent = T("credit_text");
  ui.setCancel.textContent = T("cancel");
  ui.setSave.textContent = T("settings_save");
  ui.msgOk.textContent = T("ok");

  searchGrid.rerender();
  libGrid.rerender();
  searchDetail.applyStrings();
  libDetail.applyStrings();
}

function exportData() {
  const data = {
    app: APP_NAME, version: 1, exported_at: new Date().toISOString(),
    settings, db: { watchlist: db.watchlist, progress: db.progress },
  };
  const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: "application/json" }));
  const a = el("a", { href: url, download: "kinoteka-data.json" });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

async function importData() {
  const f = ui.importFile.files[0];
  ui.importFile.value = "";
  if (!f) return;
  try {
    const d = JSON.parse(await f.text());
    if (!d || !d.db || typeof d.db !== "object") throw new Error("invalid");
    db.watchlist = d.db.watchlist || {};
    db.progress = d.db.progress || {};
    saveDb();
    if (d.settings && typeof d.settings === "object") {
      Object.assign(settings, {
        tmdb_key: d.settings.tmdb_key ?? settings.tmdb_key,
        lang: normalizeLang(d.settings.lang ?? settings.lang),
        auto_resume: d.settings.auto_resume ?? settings.auto_resume,
      });
      saveSettings();
    }
    applyLanguage();
  } catch (_) {
    showMessage(T("import_err_title"), T("import_err"));
  }
}

/* ==========================================================================
   NAVIGACE A START
   ========================================================================== */
function showPage(name) {
  for (const b of document.querySelectorAll(".nav[data-page]")) {
    b.classList.toggle("active", b.dataset.page === name);
  }
  ui.pageSearch.classList.toggle("active", name === "search");
  ui.pageList.classList.toggle("active", name === "list");
  if (name === "list") reloadLibrary();
  else refreshSearchSaved();
}

function buildGenrePopup() {
  const grid = el("div", { class: "popup-grid" });
  for (const [name] of GENRES) {
    const cb = el("input", { type: "checkbox", onchange: onGenresChanged });
    const span = el("span");
    genreBoxes.set(name, cb);
    genreLabels.set(name, span);
    grid.append(el("label", {}, cb, span));
  }
  ui.genreHint = el("div", { class: "muted small genre-hint" });
  ui.genrePopup.replaceChildren(grid, ui.genreHint);
}

function init() {
  cacheUi();

  searchDetail = new DetailPanel("search", ui.searchDetail, {
    onSave: item => { store.wlAdd(item); refreshSearchSaved(); },
    onWatch: (item, s, e, win) => watchItem(item, s, e, win),
  });
  libDetail = new DetailPanel("library", ui.libDetail, {
    onRemove: item => removeFromLibrary(item),
    onWatch: (item, s, e, win) => watchItem(item, s, e, win),
  });
  searchGrid = new PosterGrid(ui.searchGrid, it => (it ? searchDetail.show(it) : searchDetail.clear()));
  libGrid = new PosterGrid(ui.libGrid, it => (it ? libDetail.show(it) : libDetail.clear()));

  buildGenrePopup();

  ui.navSearch.onclick = () => showPage("search");
  ui.navList.onclick = () => showPage("list");
  ui.navSettings.onclick = openSettings;

  ui.q.addEventListener("input", scheduleSearch);
  ui.q.addEventListener("keydown", e => { if (e.key === "Enter") runSearch(); });
  ui.typeSel.addEventListener("change", scheduleSearch);
  ui.ratingSel.addEventListener("change", scheduleSearch);
  ui.genreBtn.addEventListener("click", toggleGenrePopup);
  ui.resetBtn.onclick = resetFilters;
  ui.moreBtn.onclick = () => fetchMore(search.token);
  ui.noticeBtn.onclick = openSettings;

  ui.libMode.addEventListener("change", applyLibFilter);
  ui.libFilter.addEventListener("input", applyLibFilter);

  ui.setShowKey.onchange = () => { ui.setKey.type = ui.setShowKey.checked ? "text" : "password"; };
  ui.setCancel.onclick = () => ui.settingsDlg.close();
  ui.setSave.onclick = saveSettingsFromDialog;
  ui.btnExport.onclick = exportData;
  ui.btnImport.onclick = () => ui.importFile.click();
  ui.importFile.onchange = importData;
  ui.msgOk.onclick = () => ui.msgDlg.close();

  // Zavření popupu žánrů kliknutím mimo něj
  document.addEventListener("mousedown", e => {
    if (!ui.genrePopup.hidden && !ui.genrePopup.contains(e.target) && e.target !== ui.genreBtn) {
      ui.genrePopup.hidden = true;
    }
  });

  // Ctrl+F → vyhledávání
  document.addEventListener("keydown", e => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "f") {
      e.preventDefault();
      showPage("search");
      ui.q.focus();
      ui.q.select();
    }
  });

  applyStrings();
  searchGrid.refreshSaved(store.wlKeys());
  showPage("search");
  setTimeout(runSearch, 150);
}

document.addEventListener("DOMContentLoaded", init);