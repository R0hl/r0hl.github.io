/* Kinotéka – statická verze (HTML + CSS + JS, bez serveru).
 * Seznam, rozkoukané tituly a nastavení jsou v localStorage tohoto prohlížeče.
 * TMDB se volá přímo z prohlížeče (klíč z config.js). */
"use strict";

/* ── Konstanty ──────────────────────────────────────────── */
const CFG = window.KINOTEKA_CONFIG || {};
const TMDB_API_KEY = String(CFG.TMDB_API_KEY || "").trim();
const TMDB_BASE = "https://api.themoviedb.org/3";
const TMDB_IMG = "https://image.tmdb.org/t/p/";
const TMDB_TIMEOUT_MS = 15000;
const CACHE_TTL_MS = 600000;
const CACHE_MAX = 2000;
const EMBED_MOVIE = "https://vidsrc.mov/embed/movie/{imdb_id}";
const EMBED_TV = "https://vidsrc.mov/embed/tv/{imdb_id}/{season}/{episode}";
const MAX_WATCHLIST = 300;
const MAX_PROGRESS = 150;
const STORE_KEYS = { settings: "kinoteka.settings", watchlist: "kinoteka.watchlist", progress: "kinoteka.progress" };

// (interní název, id žánru pro filmy, id žánru pro seriály) – null = typ žánr nemá
const GENRES = [
  ["Akční", 28, 10759], ["Dobrodružný", 12, 10759], ["Animovaný", 16, 16],
  ["Komedie", 35, 35], ["Krimi", 80, 80], ["Dokumentární", 99, 99], ["Drama", 18, 18],
  ["Rodinný", 10751, 10751], ["Fantasy", 14, 10765], ["Historický", 36, null],
  ["Horor", 27, null], ["Hudební", 10402, null], ["Mysteriózní", 9648, 9648],
  ["Romantický", 10749, null], ["Sci-Fi", 878, 10765], ["Thriller", 53, null],
  ["Válečný", 10752, 10768], ["Western", 37, 37], ["Pro děti", null, 10762],
  ["Reality show", null, 10764],
];
const GENRE_IDS = Object.fromEntries(GENRES.map(([name, m, t]) => [name, { movie: m, tv: t }]));
const RATING_VALUES = [0, 5, 6, 6.5, 7, 7.5, 8, 8.5, 9];
const LANGS = ["cs-CZ", "en-US"];
const DEFAULT_LANG = "cs-CZ";
const POSTER_RE = /^\/[A-Za-z0-9_\-]{1,100}\.(?:jpg|png)$/;
const IMDB_RE = /^tt\d{1,12}$/;

const FALLBACK_SEASONS = 10;
const FALLBACK_EPISODES = 30;
const PROGRESS_SAVE_MS = 15000;
const DONE_RATIO = 0.92;
const LOADING_TIMEOUT_MS = 15000;
const VIEWS = ["search", "list", "watch", "settings"];

const GENRE_EN = {
  "Akční": "Action", "Dobrodružný": "Adventure", "Animovaný": "Animation",
  "Komedie": "Comedy", "Krimi": "Crime", "Dokumentární": "Documentary", "Drama": "Drama",
  "Rodinný": "Family", "Fantasy": "Fantasy", "Historický": "History", "Horor": "Horror",
  "Hudební": "Music", "Mysteriózní": "Mystery", "Romantický": "Romance", "Sci-Fi": "Sci-Fi",
  "Thriller": "Thriller", "Válečný": "War", "Western": "Western", "Pro děti": "Kids",
  "Reality show": "Reality",
};

/* ── Překlady ───────────────────────────────────────────── */
const I18N = {
  cs: {
    nav_search: "Vyhledávání", nav_list: "Můj seznam", nav_watch: "Sledování", nav_settings: "Nastavení",
    credit_side: "Data a plakáty: TMDB",
    search_ph: "Hledat film nebo seriál… (prázdné = populární tituly)",
    type_all: "Filmy i seriály", type_movies: "Filmy", type_tv: "Seriály",
    genres_btn: "Žánry ▾", genres_btn_n: "Žánry ({n}) ▾",
    genre_hint: "U seriálů nejsou všechny žánry – seriály s nepodporovaným žánrem se přeskočí.",
    reset_filters: "Zrušit filtry", rating_any: "Libovolné hodnocení", load_more: "Načíst další výsledky",
    searching: "Hledám…",
    no_results: "Nic jsme nenašli. Zkus upravit hledání nebo filtry.",
    no_genre_combo: "Vybraná kombinace žánrů pro tento typ titulů neexistuje.",
    results_for: "Výsledky pro „{q}“", popular: "Populární tituly", by_filters: "Podle filtrů",
    shown: "zobrazeno {n}",
    detail_empty: "Vyber film nebo seriál vlevo a tady se zobrazí jeho detail.",
    detail_save: "＋  Uložit na později", detail_saved: "✓  Uloženo", detail_remove: "✓  Odebrat (dokoukáno)",
    btn_watch: "▶  Zhlédnout", btn_continue: "▶  Pokračovat", picker_play: "▶  Přehrát · S{s} E{e}",
    picker_season: "Série", picker_episode: "Díl",
    picker_note_new: "Vyber sérii a díl.",
    picker_note_resume: "Pokračuješ tam, kde jsi naposledy skončil. Můžeš zvolit jiný díl.",
    picker_note_unknown: "Seznam dílů se nepodařilo načíst, zobrazen obecný rozsah.",
    no_overview: "Popis není k dispozici.", loading: "načítám…", imdb_label: "IMDb: {id}",
    per_ep_min: "~{n} min / díl",
    season_1: "{n} série", season_2: "{n} série", season_5: "{n} sérií",
    episode_1: "{n} díl", episode_2: "{n} díly", episode_5: "{n} dílů",
    vote_1: "{n} hlas", vote_2: "{n} hlasy", vote_5: "{n} hlasů",
    badge_tv: "SERIÁL", badge_watching: "▶ Rozkoukáno", no_image: "bez obrázku", untitled: "Bez názvu",
    lib_title: "Můj seznam", lib_title_n: "Můj seznam · {n}", lib_all: "Vše", lib_want: "Chci vidět",
    lib_watching: "Rozkoukané", lib_filter_ph: "Filtrovat podle názvu…",
    lib_empty: "Zatím tu nic není.\nUlož si tituly ve Vyhledávání nebo něco začni sledovat.",
    lib_no_match: "Žádný titul neodpovídá filtru.",
    watch_title: "Sledování",
    watch_home: "Pokračuj v rozkoukaném nebo otevři titul z vyhledávání či seznamu.",
    continue_title: "Rozkoukáno", continue_empty: "Zatím nic rozkoukaného.",
    open_new_tab: "Otevřít v nové záložce", player_loading: "Načítám přehrávač…",
    prev_ep: "← Předchozí díl", next_ep: "Další díl →",
    player_note: "Přehrávač je externí embed. Když se nezobrazí, zkus „Otevřít v nové záložce“.",
    settings_title: "Nastavení", lbl_lang: "Jazyk aplikace", lang_cs: "Čeština", lang_en: "Angličtina",
    resume_opt: "Pokračovat tam, kde jsem skončil",
    resume_tip: "Výběr dílu u seriálů se nabídne od naposledy otevřeného dílu.",
    btn_save: "Uložit", btn_clear: "Smazat všechna data",
    data_note: "Seznam, rozkoukané tituly a nastavení jsou uložené v úložišti tohoto prohlížeče.",
    credit_text: "Metadata a plakáty poskytuje TMDB. Tato aplikace není TMDB ani IMDb schválená ani certifikovaná.",
    saved_toast: "Uloženo na později.", removed_toast: "Odebráno.", settings_saved: "Nastavení uloženo.",
    clear_confirm: "Opravdu smazat všechna data v tomto prohlížeči?",
    err_nokey: "Chybí TMDB API klíč (soubor config.js).",
    err_badkey: "TMDB odmítl API klíč. Zkontroluj TMDB_API_KEY v config.js.",
    err_net: "Nepodařilo se spojit s TMDB. Zkontroluj připojení.",
    err_notfound: "Titul nebyl nalezen.",
    err_http: "TMDB vrátilo chybu {code}.",
    err_noimdb: "U tohoto titulu chybí IMDb ID, přehrávač ho nemůže najít.",
    err_bad: "Neplatný požadavek.",
    err_server: "Nastala chyba.",
  },
  en: {
    nav_search: "Search", nav_list: "My list", nav_watch: "Watch", nav_settings: "Settings",
    credit_side: "Data and posters: TMDB",
    search_ph: "Search for a movie or series… (empty = popular titles)",
    type_all: "Movies & series", type_movies: "Movies", type_tv: "Series",
    genres_btn: "Genres ▾", genres_btn_n: "Genres ({n}) ▾",
    genre_hint: "Not all genres exist for series – series with an unsupported genre are skipped.",
    reset_filters: "Clear filters", rating_any: "Any rating", load_more: "Load more results",
    searching: "Searching…",
    no_results: "Nothing found. Try changing the search or filters.",
    no_genre_combo: "The selected genre combination doesn't exist for this type of title.",
    results_for: "Results for “{q}”", popular: "Popular titles", by_filters: "By filters",
    shown: "showing {n}",
    detail_empty: "Pick a movie or series on the left to see its details here.",
    detail_save: "＋  Save for later", detail_saved: "✓  Saved", detail_remove: "✓  Remove (finished)",
    btn_watch: "▶  Watch", btn_continue: "▶  Continue", picker_play: "▶  Play · S{s} E{e}",
    picker_season: "Season", picker_episode: "Episode",
    picker_note_new: "Pick a season and episode.",
    picker_note_resume: "You're continuing where you left off. You can pick another episode.",
    picker_note_unknown: "Couldn't load the episode list, showing a generic range.",
    no_overview: "No description available.", loading: "loading…", imdb_label: "IMDb: {id}",
    per_ep_min: "~{n} min / episode",
    season_1: "{n} season", season_2: "{n} seasons", season_5: "{n} seasons",
    episode_1: "{n} episode", episode_2: "{n} episodes", episode_5: "{n} episodes",
    vote_1: "{n} vote", vote_2: "{n} votes", vote_5: "{n} votes",
    badge_tv: "SERIES", badge_watching: "▶ In progress", no_image: "no image", untitled: "Untitled",
    lib_title: "My list", lib_title_n: "My list · {n}", lib_all: "All", lib_want: "Want to watch",
    lib_watching: "In progress", lib_filter_ph: "Filter by title…",
    lib_empty: "Nothing here yet.\nSave titles from Search or start watching something.",
    lib_no_match: "No title matches the filter.",
    watch_title: "Watching",
    watch_home: "Continue something you started, or open a title from Search or your list.",
    continue_title: "In progress", continue_empty: "Nothing in progress yet.",
    open_new_tab: "Open in new tab", player_loading: "Loading player…",
    prev_ep: "← Previous episode", next_ep: "Next episode →",
    player_note: "The player is a third-party embed. If it doesn't show, try “Open in new tab”.",
    settings_title: "Settings", lbl_lang: "App language", lang_cs: "Čeština", lang_en: "English",
    resume_opt: "Continue where I left off",
    resume_tip: "The episode picker for series starts at the last opened episode.",
    btn_save: "Save", btn_clear: "Delete all data",
    data_note: "Your list, in-progress titles and settings are stored in this browser's local storage.",
    credit_text: "Metadata and posters are provided by TMDB. This app is not endorsed or certified by TMDB or IMDb.",
    saved_toast: "Saved for later.", removed_toast: "Removed.", settings_saved: "Settings saved.",
    clear_confirm: "Really delete all data stored in this browser?",
    err_nokey: "The TMDB API key is missing (config.js).",
    err_badkey: "TMDB rejected the API key. Check TMDB_API_KEY in config.js.",
    err_net: "Could not reach TMDB. Check your connection.",
    err_notfound: "Title not found.",
    err_http: "TMDB returned error {code}.",
    err_noimdb: "This title has no IMDb ID, so the player can't find it.",
    err_bad: "Invalid request.",
    err_server: "Something went wrong.",
  },
};

/* ── Pomocné funkce ─────────────────────────────────────── */
const $ = (id) => document.getElementById(id);
const isObj = (v) => v !== null && typeof v === "object" && !Array.isArray(v);
const nowSec = () => Date.now() / 1000;
const round1 = (x) => Math.round(x * 10) / 10;
const isNum = (v) => typeof v === "number" && Number.isFinite(v);

function toInt(v, def, lo, hi) {
  const n = (v === null || v === undefined || typeof v === "boolean" || v === "") ? NaN : Math.trunc(Number(v));
  return Math.max(lo, Math.min(hi, Number.isFinite(n) ? n : def));
}

function toFloat(v, def, lo, hi) {
  const n = (v === null || v === undefined || typeof v === "boolean" || v === "") ? NaN : Number(v);
  return Math.max(lo, Math.min(hi, Number.isFinite(n) ? n : def));
}

function txt(v, limit) {
  return typeof v === "string" ? v.trim().slice(0, limit) : "";
}

function year(v) {
  const s = String(v || "").slice(0, 4);
  return /^\d+$/.test(s) ? s : "";
}

const imdbId = (v) => (typeof v === "string" && IMDB_RE.test(v) ? v : "");
const posterPath = (p) => (typeof p === "string" && POSTER_RE.test(p) ? p : null);

function el(tag, attrs, ...kids) {
  const node = document.createElement(tag);
  if (attrs) {
    for (const [k, v] of Object.entries(attrs)) {
      if (v === undefined || v === null || v === false) continue;
      if (k === "text") node.textContent = String(v);
      else if (k === "class") node.className = v;
      else if (k.startsWith("on")) node.addEventListener(k.slice(2), v);
      else node.setAttribute(k, v === true ? "" : String(v));
    }
  }
  for (const kid of kids.flat()) {
    if (kid === undefined || kid === null || kid === false) continue;
    node.append(kid instanceof Node ? kid : document.createTextNode(String(kid)));
  }
  return node;
}

let LANG = "cs";

function t(key, vars) {
  let s = (I18N[LANG] && I18N[LANG][key]) ?? I18N.cs[key] ?? key;
  if (vars) for (const [k, v] of Object.entries(vars)) s = s.split(`{${k}}`).join(String(v));
  return s;
}

function uiLang(value) {
  return String(value || "").toLowerCase().startsWith("en") ? "en" : "cs";
}

function fmtNum(n) {
  const s = String(Math.round(n));
  return s.replace(/\B(?=(\d{3})+(?!\d))/g, LANG === "cs" ? " " : ",");
}

function plural(name, n) {
  let form;
  if (LANG === "en") form = n === 1 ? 1 : 5;
  else form = n === 1 ? 1 : (n >= 2 && n <= 4 ? 2 : 5);
  return t(`${name}_${form}`, { n: fmtNum(n) });
}

function fmtRuntime(min) {
  if (!min) return "";
  const h = Math.floor(min / 60), m = min % 60;
  return h ? `${h} h ${m} min` : `${m} min`;
}

const gname = (name) => (LANG === "en" ? GENRE_EN[name] || name : name);
const posterUrl = (path, size) => (path ? TMDB_IMG + size + path : "");
const lang = () => S.settings.lang;

function toast(msg) {
  const n = $("toast");
  n.textContent = msg;
  n.classList.add("show");
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => n.classList.remove("show"), 2800);
}

/* ── Chyby ──────────────────────────────────────────────── */
class AppError extends Error {
  constructor(code, status = 400, extra = {}) {
    super(code);
    this.code = code;
    this.status = status;
    this.extra = extra;
  }
}

function errText(e) {
  const code = (e && e.code) || "server";
  if (code === "http") return t("err_http", { code: (e.extra && e.extra.http_status) || "?" });
  const map = {
    nokey: "err_nokey", badkey: "err_badkey", net: "err_net", notfound: "err_notfound",
    noimdb: "err_noimdb", bad_request: "err_bad",
  };
  return t(map[code] || "err_server");
}

/* ── Čištění dat (zrcadlí původní app.py) ───────────────── */
function cleanItem(raw) {
  if (!isObj(raw)) return null;
  const mt = raw.media_type, tid = raw.tmdb_id;
  if ((mt !== "movie" && mt !== "tv") || typeof tid !== "number" || !Number.isInteger(tid) ||
      tid <= 0 || tid >= 1e10) return null;
  const seasons = [];
  if (Array.isArray(raw.season_list)) {
    for (const s of raw.season_list) {
      if (!isObj(s)) continue;
      const n = toInt(s.n, 0, 0, 999);
      if (n > 0) seasons.push({ n, episodes: toInt(s.episodes, 0, 0, 10000) });
    }
  }
  return {
    key: `${mt}:${tid}`,
    media_type: mt,
    tmdb_id: tid,
    title: txt(raw.title, 200),
    original_title: txt(raw.original_title, 200),
    year: year(raw.year),
    poster_path: posterPath(raw.poster_path),
    rating: round1(toFloat(raw.rating, 0, 0, 10)),
    imdb_id: imdbId(raw.imdb_id),
    season_list: seasons.slice(0, 100),
  };
}

function normalize(raw, mt) {
  const date = raw.release_date || raw.first_air_date || "";
  return {
    key: `${mt}:${raw.id}`,
    media_type: mt,
    tmdb_id: raw.id,
    title: txt(raw.title || raw.name, 200),
    original_title: txt(raw.original_title || raw.original_name, 200),
    year: year(date),
    poster_path: posterPath(raw.poster_path),
    overview: txt(raw.overview, 3000),
    tagline: txt(raw.tagline, 300),
    rating: round1(toFloat(raw.vote_average, 0, 0, 10)),
    votes: toInt(raw.vote_count, 0, 0, 1e9),
    genres: [],
    imdb_id: "",
    runtime: 0,
    seasons: 0,
    episodes: 0,
    season_list: [],
    detailed: false,
  };
}

/* ── TMDB klient s cache v paměti ───────────────────────── */
const tmdbCache = new Map();

function cacheGet(k) {
  const hit = tmdbCache.get(k);
  if (hit && hit.exp > Date.now()) return hit.v;
  tmdbCache.delete(k);
  return undefined;
}

function cachePut(k, v) {
  if (tmdbCache.size >= CACHE_MAX) tmdbCache.clear();
  tmdbCache.set(k, { exp: Date.now() + CACHE_TTL_MS, v });
}

async function tmdbGet(path, lang, params = {}) {
  if (!TMDB_API_KEY) throw new AppError("nokey", 503);
  const all = { ...params, language: lang };
  const cacheKey = path + "?" + new URLSearchParams(
    Object.keys(all).sort().map((k) => [k, String(all[k])])).toString();
  const hit = cacheGet(cacheKey);
  if (hit !== undefined) return hit;

  const qs = new URLSearchParams();
  for (const [k, v] of Object.entries(all)) qs.set(k, String(v));
  const headers = { Accept: "application/json" };
  if (TMDB_API_KEY.startsWith("eyJ") || TMDB_API_KEY.length > 40) {
    headers.Authorization = `Bearer ${TMDB_API_KEY}`;     // Read Access Token
  } else {
    qs.set("api_key", TMDB_API_KEY);                      // klasický v3 klíč
  }

  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), TMDB_TIMEOUT_MS);
  let r;
  try {
    r = await fetch(`${TMDB_BASE}${path}?${qs.toString()}`, {
      headers, signal: ctl.signal, cache: "no-store",
    });
  } catch {
    throw new AppError("net", 502);
  } finally {
    clearTimeout(timer);
  }
  if (r.status === 401) throw new AppError("badkey", 502);
  if (r.status === 404) throw new AppError("notfound", 404);
  if (!r.ok) throw new AppError("http", 502, { http_status: r.status });
  let data;
  try {
    data = await r.json();
  } catch {
    throw new AppError("http", 502, { http_status: r.status });
  }
  cachePut(cacheKey, data);
  return data;
}

/* ── Vyhledávání a detail (port původních funkcí z app.py) ── */
function supported(mt, genres) {
  return genres.every((g) => GENRE_IDS[g][mt] != null);
}

async function searchOnce(q, types, genres, minRating, page, language) {
  types = types.filter((mt) => supported(mt, genres));
  if (!types.length) return { items: [], more: false, unsupported: true };
  const pool = [];
  let more = false;
  for (const mt of types) {
    let data;
    if (q) {
      data = await tmdbGet(`/search/${mt}`, language, { query: q, page, include_adult: "false" });
    } else {
      const params = { page, sort_by: "popularity.desc", include_adult: "false" };
      const ids = [...new Set(genres.map((g) => GENRE_IDS[g][mt]))].sort((a, b) => a - b);
      if (ids.length) params.with_genres = ids.join(",");
      if (minRating > 0) {
        params["vote_average.gte"] = minRating;
        params["vote_count.gte"] = 150;
      } else {
        params["vote_count.gte"] = 20;
      }
      data = await tmdbGet(`/discover/${mt}`, language, params);
    }
    const total = toInt(data.total_pages, 1, 1, 500);
    more = more || page < total;
    const need = genres.map((g) => GENRE_IDS[g][mt]);
    for (const raw of Array.isArray(data.results) ? data.results : []) {
      if (!isObj(raw) || !("id" in raw)) continue;
      if (q) {   // u textového hledání TMDB nefiltruje – dofiltrujeme sami
        if (minRating && toFloat(raw.vote_average, 0, 0, 10) < minRating) continue;
        const ids = Array.isArray(raw.genre_ids) ? raw.genre_ids : [];
        if (need.length && !need.every((x) => ids.includes(x))) continue;
      }
      pool.push([toFloat(raw.popularity, 0, 0, 1e9), normalize(raw, mt)]);
    }
  }
  pool.sort((a, b) => b[0] - a[0]);
  return { items: pool.map((x) => x[1]), more, unsupported: false };
}

async function searchBatch(q, types, genres, minRating, page, language) {
  const out = [];
  let cur = page, more = false, unsupported = false;
  for (let i = 0; i < 3; i++) {
    const r = await searchOnce(q, types, genres, minRating, cur, language);
    out.push(...r.items);
    more = r.more;
    unsupported = r.unsupported;
    cur++;
    if (unsupported || !more || out.length >= 8) break;
  }
  return {
    items: out,
    next_page: cur,
    has_more: !!(more && !unsupported && cur <= 500),
    unsupported,
  };
}

async function titleDetails(mt, tid, language) {
  const d = mt === "movie"
    ? await tmdbGet(`/movie/${tid}`, language)
    : await tmdbGet(`/tv/${tid}`, language, { append_to_response: "external_ids" });
  const item = normalize(d, mt);
  item.genres = (Array.isArray(d.genres) ? d.genres : [])
    .filter((g) => isObj(g) && g.name).map((g) => g.name);
  item.overview = txt(d.overview, 3000);
  item.tagline = txt(d.tagline, 300);
  if (!item.overview && language !== "en-US") {
    try {
      item.overview = txt((await tmdbGet(`/${mt}/${tid}`, "en-US")).overview, 3000);
    } catch (e) {
      if (!(e instanceof AppError)) throw e;
    }
  }
  item.rating = round1(toFloat(d.vote_average || item.rating, 0, 0, 10));
  item.votes = toInt(d.vote_count || item.votes, 0, 0, 1e9);
  if (mt === "movie") {
    item.imdb_id = imdbId(d.imdb_id);
    item.runtime = toInt(d.runtime, 0, 0, 100000);
  } else {
    item.imdb_id = imdbId(d.external_ids && d.external_ids.imdb_id);
    const rt = Array.isArray(d.episode_run_time) ? d.episode_run_time : [];
    item.runtime = rt.length ? toInt(rt[0], 0, 0, 100000) : 0;
    item.seasons = toInt(d.number_of_seasons, 0, 0, 1000);
    item.episodes = toInt(d.number_of_episodes, 0, 0, 100000);
    item.season_list = [];
    for (const s of Array.isArray(d.seasons) ? d.seasons : []) {
      const n = toInt(isObj(s) ? s.season_number : null, 0, 0, 1000);
      if (n > 0) item.season_list.push({ n, episodes: toInt(s.episode_count, 0, 0, 10000) });
    }
  }
  item.detailed = true;
  return item;
}

function buildEmbedUrl(item, season, episode) {
  const tmpl = item.media_type === "tv" ? EMBED_TV : EMBED_MOVIE;
  const values = {
    imdb_id: item.imdb_id || "",
    tmdb_id: String(item.tmdb_id),
    type: item.media_type,
    season: String(season),
    episode: String(episode),
  };
  let url = tmpl;
  for (const [k, v] of Object.entries(values)) url = url.split("{" + k + "}").join(v);
  return url;
}

/* ── Úložiště (localStorage) ────────────────────────────── */
function loadStore(key) {
  try { return JSON.parse(localStorage.getItem(key)); } catch { return null; }
}

function saveStore(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch (e) {
    console.warn("Uložení selhalo:", e);
  }
}

function parseWatchlist(raw) {
  const out = [], seen = new Set();
  if (Array.isArray(raw)) {
    for (const r of raw.slice(0, MAX_WATCHLIST)) {
      const it = cleanItem(r);
      if (it && !seen.has(it.key)) {
        seen.add(it.key);
        it.added_at = toFloat(r.added_at, 0, 0, 1e13);
        out.push(it);
      }
    }
  }
  return out;
}

function parseProgress(raw) {
  const out = [], seen = new Set();
  if (Array.isArray(raw)) {
    for (const r of raw.slice(0, MAX_PROGRESS)) {
      if (!isObj(r)) continue;
      const it = cleanItem(r.item);
      if (!it || seen.has(it.key)) continue;
      seen.add(it.key);
      out.push({
        item: it,
        season: toInt(r.season, 0, 0, 999),
        episode: toInt(r.episode, 0, 0, 9999),
        position: toFloat(r.position, 0, 0, 1e7),
        duration: toFloat(r.duration, 0, 0, 1e7),
        finished: !!r.finished,
        updated_at: toFloat(r.updated_at, 0, 0, 1e13),
      });
    }
  }
  return out;
}

/* ── Stav ───────────────────────────────────────────────── */
const S = {
  settings: { lang: DEFAULT_LANG, auto_resume: true },
  watchlist: [],
  progress: [],
};
let META = { genres: GENRES.map(([name, m, tv]) => ({ name, movie: m != null, tv: tv != null })), ratings: RATING_VALUES };

const SEARCH = { token: 0, busy: false, started: false, items: [], page: 1, hasMore: false, genres: new Set() };
const WATCH = { item: null, season: 0, episode: 0, url: "", position: 0, duration: 0, lastSave: 0 };
const detailCache = new Map();
let searchTimer = null;
let playing = false;
let loadTimer = null;

function newPane(mode, host, grid) {
  return { mode, host, grid, item: null, selKey: null, token: 0, pick: { season: 1, episode: 1 }, resume: false, failed: false };
}
const PANES = {
  search: newPane("search", $("searchDetail"), $("grid")),
  list: newPane("library", $("libDetail"), $("libGrid")),
};

function loadState() {
  const st = loadStore(STORE_KEYS.settings);
  const o = isObj(st) ? st : {};
  S.settings = {
    lang: LANGS.includes(o.lang) ? o.lang : DEFAULT_LANG,
    auto_resume: o.auto_resume === undefined ? true : !!o.auto_resume,
  };
  S.watchlist = parseWatchlist(loadStore(STORE_KEYS.watchlist));
  S.progress = parseProgress(loadStore(STORE_KEYS.progress));
  LANG = uiLang(S.settings.lang);
}

const persistSettings = () => saveStore(STORE_KEYS.settings, S.settings);
const persistWatchlist = () => saveStore(STORE_KEYS.watchlist, S.watchlist);
const persistProgress = () => saveStore(STORE_KEYS.progress, S.progress);

/* ── Operace nad stavem (náhrada za endpointy /api/*) ───── */
function addToWatchlist(raw) {
  const item = cleanItem(raw);
  if (!item) throw new AppError("bad_request", 400);
  item.added_at = nowSec();
  S.watchlist = [item, ...S.watchlist.filter((i) => i.key !== item.key)].slice(0, MAX_WATCHLIST);
  persistWatchlist();
}

function removeFromLibrary(key) {
  S.watchlist = S.watchlist.filter((i) => i.key !== key);
  S.progress = S.progress.filter((r) => r.item.key !== key);
  persistWatchlist();
  persistProgress();
}

async function prepareWatch(body) {
  const mt = body.media_type, tid = body.tmdb_id;
  if ((mt !== "movie" && mt !== "tv") || typeof tid !== "number" || !Number.isInteger(tid) || tid <= 0) {
    throw new AppError("bad_request", 400);
  }
  const item = await titleDetails(mt, tid, lang());
  if (!item.imdb_id) throw new AppError("noimdb", 404);

  let season = 0, episode = 0;
  if (mt === "tv") {
    const counts = new Map(item.season_list.filter((s) => s.episodes).map((s) => [s.n, s.episodes]));
    season = toInt(body.season, 1, 1, 999);
    episode = toInt(body.episode, 1, 1, 9999);
    if (counts.size) {
      if (!counts.has(season)) season = Math.min(...counts.keys());
      if (episode > counts.get(season)) episode = 1;
    }
  }
  const url = buildEmbedUrl(item, season, episode);
  const snap = cleanItem(item);
  const rows = S.progress.filter((r) => r.item.key !== snap.key);
  rows.unshift({
    item: snap, season, episode, position: 0, duration: 0, finished: false, updated_at: nowSec(),
  });
  S.progress = rows.slice(0, MAX_PROGRESS);
  persistProgress();
  return { url, item, season, episode };
}

function updateProgress(body) {
  const key = String(body.key || "");
  const idx = S.progress.findIndex((r) => r.item.key === key);
  if (idx < 0) throw new AppError("notfound", 404);
  const row = { ...S.progress[idx] };
  const rest = S.progress.filter((_, i) => i !== idx);
  if (row.item.media_type === "tv") {
    row.season = toInt(body.season, row.season, 1, 999);
    row.episode = toInt(body.episode, row.episode, 1, 9999);
  } else {
    row.season = 0;
    row.episode = 0;
  }
  row.position = toFloat(body.position, row.position, 0, 1e7);
  row.duration = toFloat(body.duration, row.duration, 0, 1e7);
  row.finished = !!body.finished;
  row.updated_at = nowSec();
  S.progress = [row, ...rest].slice(0, MAX_PROGRESS);
  persistProgress();
}

function updateSettings(body) {
  const st = { ...S.settings };
  if (LANGS.includes(body.lang)) st.lang = body.lang;
  if ("auto_resume" in body) st.auto_resume = !!body.auto_resume;
  S.settings = st;
  LANG = uiLang(S.settings.lang);
  persistSettings();
}

/* ── Pomocné logiky seriálů ─────────────────────────────── */
function episodeCounts(item) {
  return new Map((item.season_list || []).filter((s) => s.episodes > 0).map((s) => [s.n, s.episodes]));
}

function fallbackCounts() {
  const m = new Map();
  for (let s = 1; s <= FALLBACK_SEASONS; s++) m.set(s, FALLBACK_EPISODES);
  return m;
}

function pickerCounts(item) {
  const c = episodeCounts(item);
  return c.size ? c : fallbackCounts();
}

function nextEpisode(counts, s, e) {
  if (!counts.size) return [s, e + 1];
  const max = counts.has(s) ? counts.get(s) : Infinity;
  if (e < max) return [s, e + 1];
  const later = [...counts.keys()].filter((n) => n > s).sort((a, b) => a - b);
  return later.length ? [later[0], 1] : null;
}

function prevEpisode(counts, s, e) {
  if (e > 1) return [s, e - 1];
  const earlier = [...counts.keys()].filter((n) => n < s).sort((a, b) => b - a);
  return earlier.length ? [earlier[0], counts.get(earlier[0])] : null;
}

function isDone(row) {
  if (!row.finished) return false;
  if (row.item.media_type === "movie") return true;
  return nextEpisode(episodeCounts(row.item), row.season, row.episode) === null;
}

const progressRow = (key) => S.progress.find((r) => r.item.key === key) || null;
const watchingKey = (key) => {
  const r = progressRow(key);
  return !!r && !isDone(r);
};
const savedKeys = () => new Set(S.watchlist.map((i) => i.key));

function metaLine(it) {
  const parts = [it.year || ""];
  if (it.media_type === "movie") {
    parts.push(fmtRuntime(it.runtime));
  } else {
    if (it.seasons) parts.push(plural("season", it.seasons));
    if (it.episodes) parts.push(plural("episode", it.episodes));
    else if (!it.detailed) parts.push(t("loading"));
    if (it.runtime) parts.push(t("per_ep_min", { n: it.runtime }));
  }
  return parts.filter(Boolean).join("  ·  ");
}

/* ── Karty a mřížka ─────────────────────────────────────── */
function makeCard(it, { selected = false, watching = false, saved = false } = {}) {
  const url = posterUrl(it.poster_path, "w342");
  const poster = el("div", { class: "poster" },
    url ? el("img", { src: url, alt: "", loading: "lazy", decoding: "async" })
        : el("div", { class: "noimg", text: t("no_image") }),
    it.media_type === "tv" ? el("span", { class: "pill tv", text: t("badge_tv") }) : null,
    saved ? el("span", { class: "pill saved", text: "✓" }) : null,
    watching ? el("span", { class: "pill watch", text: t("badge_watching") }) : null,
    it.rating ? el("span", { class: "pill rate", text: `★ ${Number(it.rating).toFixed(1)}` }) : null,
  );
  return el("button", {
    class: "card" + (selected ? " selected" : ""), type: "button", "data-key": it.key,
    title: `${it.title || ""} (${it.year || "—"})`,
  }, poster,
    el("div", { class: "ctitle", text: it.title || t("untitled") }),
    el("div", { class: "cyear", text: it.year || "—" }));
}

function renderGrid(host, items, selKey, onPick) {
  const saved = savedKeys();
  host.replaceChildren(...items.map((it) => {
    const card = makeCard(it, {
      selected: it.key === selKey, saved: saved.has(it.key), watching: watchingKey(it.key),
    });
    card.addEventListener("click", () => onPick(it));
    return card;
  }));
}

function markSelected(p) {
  if (!p.grid) return;
  p.grid.querySelectorAll(".card").forEach((c) => c.classList.toggle("selected", c.dataset.key === p.selKey));
}

function chip(label, on, onClick) {
  return el("button", { class: on ? "chip on" : "chip", type: "button", text: label, onclick: onClick });
}

function fillPicker(seasonsEl, episodesEl, counts, season, episode, onPick) {
  seasonsEl.replaceChildren(...[...counts.keys()].map((s) => chip(String(s), s === season, () => onPick(s, 1))));
  const n = counts.get(season) || 0;
  const eps = [];
  for (let e = 1; e <= n; e++) eps.push(chip(String(e), e === episode, () => onPick(season, e)));
  episodesEl.replaceChildren(...eps);
}

/* ── Detail (panel vpravo) ──────────────────────────────── */
function initPick(p) {
  const it = p.item;
  p.resume = false;
  p.pick = { season: 1, episode: 1 };
  if (it.media_type !== "tv") return;
  const row = S.settings.auto_resume ? progressRow(it.key) : null;
  if (row) {
    p.resume = true;
    p.pick = { season: row.season || 1, episode: row.episode || 1 };
  }
}

function normalizePick(p) {
  const counts = pickerCounts(p.item);
  let { season, episode } = p.pick;
  if (!counts.has(season)) season = Math.min(...counts.keys());
  if (!(episode >= 1 && episode <= counts.get(season))) episode = 1;
  p.pick = { season, episode };
}

function buildPickerBlock(p) {
  const it = p.item;
  const sEl = el("div", { class: "chips" });
  const eEl = el("div", { class: "chips" });
  const note = p.failed && !episodeCounts(it).size
    ? t("picker_note_unknown")
    : t(p.resume ? "picker_note_resume" : "picker_note_new");
  fillPicker(sEl, eEl, pickerCounts(it), p.pick.season, p.pick.episode, (s, e) => {
    p.pick = { season: s, episode: e };
    renderPane(p);
  });
  return el("div", { class: "picker" },
    el("div", { class: "muted small", text: note }),
    el("div", { class: "label", text: t("picker_season") }), sEl,
    el("div", { class: "label", text: t("picker_episode") }), eEl);
}

function renderPane(p) {
  const host = p.host;
  const oldScroll = host.querySelector(".d-scroll");
  const scrollTop = oldScroll ? oldScroll.scrollTop : 0;
  host.replaceChildren();
  const it = p.item;
  if (!it) {
    host.append(el("div", { class: "d-empty", text: t("detail_empty") }));
    return;
  }
  const tv = it.media_type === "tv";
  if (tv) normalizePick(p);
  const saved = savedKeys().has(it.key);
  const watching = watchingKey(it.key);
  const poster = posterUrl(it.poster_path, "w342");

  const head = el("div", { class: "d-head" },
    el("div", { class: "d-poster" },
      poster ? el("img", { src: poster, alt: "" }) : el("div", { class: "noimg", text: t("no_image") })),
    el("div", { class: "d-info" },
      el("h2", { class: "d-title", text: it.title || t("untitled") }),
      it.original_title && it.original_title !== it.title
        ? el("div", { class: "d-orig muted", text: it.original_title }) : null,
      el("div", { class: "d-meta muted", text: metaLine(it) }),
      it.rating ? el("div", { class: "d-rating" },
        el("span", { class: "star", text: `★ ${Number(it.rating).toFixed(1)}` }), " ",
        el("span", { class: "muted", text: `TMDB${it.votes ? ` (${plural("vote", it.votes)})` : ""}` })) : null,
      it.genres && it.genres.length ? el("div", { class: "muted small", text: it.genres.map(gname).join(", ") }) : null,
      it.imdb_id ? el("div", { class: "muted small", text: t("imdb_label", { id: it.imdb_id }) }) : null,
      it.tagline ? el("div", { class: "d-tagline", text: it.tagline }) : null,
    ),
  );

  const picker = tv ? buildPickerBlock(p) : null;

  const first = p.mode === "library"
    ? el("button", { class: "btn danger", type: "button", text: t("detail_remove"), onclick: () => removeItem(it) })
    : el("button", {
        class: "btn", type: "button", disabled: saved,
        text: saved ? t("detail_saved") : t("detail_save"), onclick: () => saveItem(it),
      });
  const watchLabel = tv
    ? t("picker_play", { s: p.pick.season, e: p.pick.episode })
    : t(watching ? "btn_continue" : "btn_watch");
  const watchBtn = el("button", {
    class: "btn primary", type: "button", text: watchLabel,
    onclick: () => (tv ? playItem(it, p.pick.season, p.pick.episode) : playItem(it, 0, 0)),
  });
  const actions = el("div", { class: "d-actions" }, first, watchBtn);

  const overview = el("div", { class: "d-scroll" },
    el("p", { class: "d-overview", text: it.overview || t("no_overview") }));

  host.append(el("div", { class: "detail" }, head, picker, actions, overview));
  const newScroll = host.querySelector(".d-scroll");
  if (newScroll) newScroll.scrollTop = scrollTop;
}

function paneEmpty(p) {
  p.item = null;
  p.selKey = null;
  p.failed = false;
  p.token++;
  renderPane(p);
  markSelected(p);
}

function paneOpen(p, item) {
  p.token++;
  const tok = p.token;
  p.selKey = item.key;
  p.failed = false;
  p.item = { ...(detailCache.get(item.key) || item) };
  initPick(p);
  renderPane(p);
  markSelected(p);

  if (!p.item.detailed && item.tmdb_id) {
    titleDetails(item.media_type, item.tmdb_id, lang())
      .then((d) => {
        detailCache.set(item.key, d);
        if (tok !== p.token) return;
        p.item = d;
        normalizePick(p);
        renderPane(p);
      })
      .catch(() => {
        if (tok !== p.token) return;
        p.failed = true;
        renderPane(p);
      });
  }
}

/* ── Vyhledávání ────────────────────────────────────────── */
function updateGenreBtn() {
  const n = SEARCH.genres.size;
  $("genreBtn").textContent = n ? t("genres_btn_n", { n }) : t("genres_btn");
}

function buildGenres() {
  const host = $("genreList");
  host.replaceChildren();
  for (const g of META.genres) {
    const cb = el("input", { type: "checkbox", value: g.name });
    cb.checked = SEARCH.genres.has(g.name);
    cb.addEventListener("change", () => {
      if (cb.checked) SEARCH.genres.add(g.name);
      else SEARCH.genres.delete(g.name);
      updateGenreBtn();
      scheduleSearch();
    });
    host.append(el("label", { class: "gchk" }, cb, gname(g.name)));
  }
}

function buildRating() {
  const sel = $("rating");
  const cur = sel.value || "0";
  sel.replaceChildren(...META.ratings.map((v) =>
    el("option", { value: String(v), text: v === 0 ? t("rating_any") : `★ ${v}+` })));
  sel.value = cur;
}

function scheduleSearch() {
  clearTimeout(searchTimer);
  searchTimer = setTimeout(searchReset, 450);
}

function searchReset() {
  clearTimeout(searchTimer);
  SEARCH.token++;
  SEARCH.busy = false;
  SEARCH.items = [];
  SEARCH.page = 1;
  SEARCH.hasMore = false;
  $("more").hidden = true;
  $("notice").hidden = true;
  $("status").textContent = t("searching");
  paneEmpty(PANES.search);
  renderSearchGrid();
  searchFetch();
}

function resetFilters() {
  $("q").value = "";
  $("type").value = "movie,tv";
  $("rating").value = "0";
  SEARCH.genres.clear();
  document.querySelectorAll("#genreList input").forEach((c) => { c.checked = false; });
  updateGenreBtn();
  searchReset();
}

function statusText(unsupported, q, min) {
  const n = SEARCH.items.length;
  if (!n) return unsupported ? t("no_genre_combo") : t("no_results");
  let what;
  if (q) what = t("results_for", { q });
  else if (!SEARCH.genres.size && !min) what = t("popular");
  else what = t("by_filters");
  return `${what} · ${t("shown", { n: fmtNum(n) })}`;
}

function showNotice(e) {
  const box = $("notice");
  box.replaceChildren(el("p", { text: errText(e) }));
  box.hidden = false;
}

async function searchFetch() {
  if (SEARCH.busy) return;
  const tok = SEARCH.token;
  SEARCH.busy = true;
  $("more").disabled = true;

  const q = $("q").value.trim().slice(0, 100);
  const min = Number($("rating").value) || 0;
  const typesRaw = $("type").value.split(",").filter((x) => x === "movie" || x === "tv");
  const types = typesRaw.length ? [...new Set(typesRaw)] : ["movie", "tv"];
  const genres = [...SEARCH.genres];

  let data;
  try {
    data = await searchBatch(q, types, genres, min, SEARCH.page, lang());
  } catch (e) {
    if (tok !== SEARCH.token) return;
    SEARCH.busy = false;
    $("more").disabled = false;
    $("status").textContent = "";
    showNotice(e);
    return;
  }
  if (tok !== SEARCH.token) return;

  SEARCH.busy = false;
  $("more").disabled = false;
  const seen = new Set(SEARCH.items.map((i) => i.key));
  for (const it of data.items) {
    if (!seen.has(it.key)) {
      seen.add(it.key);
      SEARCH.items.push(it);
    }
  }
  SEARCH.page = data.next_page;
  SEARCH.hasMore = data.has_more;
  renderSearchGrid();
  $("more").hidden = !SEARCH.hasMore;
  $("status").textContent = statusText(data.unsupported, q, min);
}

function renderSearchGrid() {
  renderGrid(PANES.search.grid, SEARCH.items, PANES.search.selKey, (it) => paneOpen(PANES.search, it));
}

/* ── Můj seznam ─────────────────────────────────────────── */
function libItems() {
  const saved = new Map(S.watchlist.map((i) => [i.key, i]));
  const out = [];
  const seen = new Set();
  for (const r of S.progress) {
    if (isDone(r)) continue;
    out.push({ ...r.item, _watching: true });
    seen.add(r.item.key);
  }
  for (const [key, it] of saved) {
    if (!seen.has(key)) out.push({ ...it, _watching: false });
  }
  return out;
}

function renderLibrary() {
  const all = libItems();
  const mode = $("libMode").value;
  const needle = $("libFilter").value.trim().toLowerCase();
  const shown = all.filter((i) =>
    (mode === "all" || (mode === "want" && !i._watching) || (mode === "watching" && i._watching)) &&
    (!needle || (i.title || "").toLowerCase().includes(needle) ||
      (i.original_title || "").toLowerCase().includes(needle)));

  $("libTitle").textContent = all.length ? t("lib_title_n", { n: all.length }) : t("lib_title");
  const empty = $("libEmpty");
  if (!all.length) empty.textContent = t("lib_empty");
  else if (!shown.length) empty.textContent = t("lib_no_match");
  const showEmpty = !shown.length;
  empty.hidden = !showEmpty;
  $("libGrid").hidden = showEmpty;

  renderGrid(PANES.list.grid, shown, PANES.list.selKey, (it) => paneOpen(PANES.list, it));
  if (PANES.list.selKey && !all.some((i) => i.key === PANES.list.selKey)) paneEmpty(PANES.list);
}

function saveItem(it) {
  try {
    addToWatchlist(it);
    toast(t("saved_toast"));
    renderPane(PANES.search);
    renderSearchGrid();
  } catch (e) {
    toast(errText(e));
  }
}

function removeItem(it) {
  removeFromLibrary(it.key);
  toast(t("removed_toast"));
  paneEmpty(PANES.list);
  renderLibrary();
}

/* ── Sledování ──────────────────────────────────────────── */
async function playItem(it, season, episode) {
  if (playing) return;
  playing = true;
  try {
    const d = await prepareWatch({ media_type: it.media_type, tmdb_id: it.tmdb_id, season, episode });
    Object.assign(WATCH, {
      item: d.item, season: d.season, episode: d.episode, url: d.url,
      position: 0, duration: 0, lastSave: 0,
    });
    go("watch");
  } catch (e) {
    toast(errText(e));
  } finally {
    playing = false;
  }
}

function renderWatchPicker() {
  const it = WATCH.item;
  const counts = pickerCounts(it);
  const { season, episode } = WATCH;
  fillPicker($("wSeasons"), $("wEps"), counts, season, episode, (s, e) => playItem(it, s, e));

  const prev = prevEpisode(counts, season, episode);
  const next = nextEpisode(counts, season, episode);
  const bp = $("wPrev");
  const bn = $("wNext");
  bp.disabled = !prev;
  bn.disabled = !next;
  bp.onclick = prev ? () => playItem(it, prev[0], prev[1]) : null;
  bn.onclick = next ? () => playItem(it, next[0], next[1]) : null;
}

function renderContinue() {
  const host = $("continueGrid");
  const rows = S.progress.filter((r) => !isDone(r));
  if (!rows.length) {
    host.replaceChildren(el("div", { class: "empty", text: t("continue_empty") }));
    return;
  }
  const saved = savedKeys();
  host.replaceChildren(...rows.map((r) => {
    const card = makeCard(r.item, { watching: true, saved: saved.has(r.item.key) });
    card.addEventListener("click", () => playItem(r.item, r.season, r.episode));
    return card;
  }));
}

function renderWatch() {
  const has = !!WATCH.item;
  $("watchHome").hidden = has;
  $("watchBody").hidden = !has;
  if (!has) {
    renderContinue();
    return;
  }
  const it = WATCH.item;
  const tv = it.media_type === "tv";
  $("wTitle").textContent = it.title || t("untitled");
  $("wMeta").textContent = [
    it.year,
    tv ? `S${WATCH.season} · E${WATCH.episode}` : fmtRuntime(it.runtime),
  ].filter(Boolean).join("  ·  ");
  $("wOpen").href = WATCH.url;
  $("wNav").hidden = !tv;
  $("wPicker").hidden = !tv;
  if (tv) renderWatchPicker();

  const player = $("player");
  if (player.dataset.url !== WATCH.url) {
    player.dataset.url = WATCH.url;
    $("playerLoading").hidden = false;
    clearTimeout(loadTimer);
    loadTimer = setTimeout(() => { $("playerLoading").hidden = true; }, LOADING_TIMEOUT_MS);
    player.src = WATCH.url;
  }
}

function parsePlayerMessage(raw) {
  let d = raw;
  if (typeof d === "string") {
    try { d = JSON.parse(d); } catch { return null; }
  }
  if (!d || typeof d !== "object") return null;
  const objs = [d, d.data, d.payload].filter((o) => o && typeof o === "object");
  const out = { position: undefined, duration: undefined, finished: false };
  for (const o of objs) {
    if (out.position === undefined) {
      for (const k of ["currentTime", "position", "time"]) {
        if (isNum(o[k])) { out.position = o[k]; break; }
      }
    }
    if (out.duration === undefined && isNum(o.duration)) out.duration = o.duration;
    const ev = String(o.event ?? "").toLowerCase();
    if (ev === "ended" || ev === "complete" || o.ended === true || o.finished === true) out.finished = true;
  }
  if (out.position === undefined && !out.finished) return null;
  if (out.position !== undefined && out.duration && out.position / out.duration >= DONE_RATIO) {
    out.finished = true;
  }
  return out;
}

function onPlayerMessage(e) {
  const player = $("player");
  if (!WATCH.item || !player.contentWindow || e.source !== player.contentWindow) return;
  let origin;
  try { origin = new URL(player.src).origin; } catch { return; }
  if (e.origin !== origin) return;

  const info = parsePlayerMessage(e.data);
  if (!info) return;
  if (info.position !== undefined) WATCH.position = Math.max(0, info.position);
  if (info.duration !== undefined) WATCH.duration = Math.max(0, info.duration);
  if (info.finished || Date.now() - WATCH.lastSave > PROGRESS_SAVE_MS) saveProgressNow(info.finished);
}

function saveProgressNow(finished) {
  const w = WATCH;
  if (!w.item) return;
  w.lastSave = Date.now();
  try {
    updateProgress({
      key: w.item.key, season: w.season, episode: w.episode,
      position: w.position, duration: w.duration, finished: !!finished,
    });
  } catch {
    /* záznam už neexistuje – nic neukládáme */
  }
}

/* ── Nastavení ──────────────────────────────────────────── */
function renderSettings() {
  $("setLang").value = S.settings.lang;
  $("setResume").checked = !!S.settings.auto_resume;
}

function saveSettingsForm() {
  const before = S.settings.lang;
  updateSettings({ lang: $("setLang").value, auto_resume: $("setResume").checked });
  if (S.settings.lang !== before) {
    detailCache.clear();
    SEARCH.started = false;   // výsledky se při další návštěvě načtou v novém jazyce
  }
  refreshUI();
  toast(t("settings_saved"));
}

function clearData() {
  if (!confirm(t("clear_confirm"))) return;
  Object.values(STORE_KEYS).forEach((k) => {
    try { localStorage.removeItem(k); } catch { /* ignorovat */ }
  });
  location.reload();
}

/* ── Překlady a směrování ───────────────────────────────── */
function applyI18n() {
  document.documentElement.lang = LANG === "en" ? "en" : "cs";
  document.querySelectorAll("[data-i18n]").forEach((n) => { n.textContent = t(n.dataset.i18n); });
  document.querySelectorAll("[data-i18n-ph]").forEach((n) => { n.placeholder = t(n.dataset.i18nPh); });
  updateGenreBtn();
}

/* Přepíše všechny texty v aktuálním jazyce bez přenačtení stránky. */
function refreshUI() {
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

  $("player").addEventListener("load", () => {
    clearTimeout(loadTimer);
    $("playerLoading").hidden = true;
  });
}

function init() {
  loadState();
  bindEvents();
  applyI18n();
  buildGenres();
  buildRating();
  paneEmpty(PANES.search);
  paneEmpty(PANES.list);
  if (!TMDB_API_KEY) toast(t("err_nokey"));
  route();
}

init();