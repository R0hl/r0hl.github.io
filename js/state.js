"use strict";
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
  settings: { lang: DEFAULT_LANG, auto_resume: true, provider: "" },
  watchlist: [],
  progress: [],
};
let META = { genres: GENRES.map(([name, m, tv]) => ({ name, movie: m != null, tv: tv != null })), ratings: RATING_VALUES };

const SEARCH = { token: 0, busy: false, started: false, items: [], page: 1, hasMore: false, genres: new Set() };
const WATCH = { item: null, season: 0, episode: 0, url: "", position: 0, duration: 0, lastSave: 0 };
const MATCH = { token: 0, busy: false, key: null, query: "", results: null, error: "" };
const MATCH_MAX = 300;
const detailCache = new Map();
let searchTimer = null;
let playing = false;
let loadTimer = null;

/* ── Načtení nastavení a dat hosta (localStorage) ───────── */
let USER = null;   // přihlášený uživatel { id, email }, jinak null = host

function parseSettings(raw) {
  const o = isObj(raw) ? raw : {};
  return {
    lang: LANGS.includes(o.lang) ? o.lang : DEFAULT_LANG,
    auto_resume: o.auto_resume === undefined ? true : !!o.auto_resume,
    provider: getProvider(o.provider).id,
  };
}

function loadState() {
  S.settings = parseSettings(loadStore(STORE_KEYS.settings));
  S.watchlist = parseWatchlist(loadStore(STORE_KEYS.watchlist));
  S.progress = parseProgress(loadStore(STORE_KEYS.progress));
  LANG = uiLang(S.settings.lang);
}

const snapshot = () => ({ settings: S.settings, watchlist: S.watchlist, progress: S.progress });

/* ── Ukládání: host → localStorage, přihlášený → databáze ── */
let cloudTimer = null;
let cloudDirty = false;
let cloudErrShown = false;
let cloudChain = Promise.resolve(true);

function persist(kind) {
  if (USER) scheduleCloudSave();
  else saveStore(STORE_KEYS[kind], S[kind]);
}

const persistSettings = () => persist("settings");
const persistWatchlist = () => persist("watchlist");
const persistProgress = () => persist("progress");

function scheduleCloudSave() {
  cloudDirty = true;
  clearTimeout(cloudTimer);
  cloudTimer = setTimeout(flushCloud, SYNC_DELAY_MS);
}

/* Uloží čekající změny do databáze. Volání se řadí za sebe; vrací true při úspěchu. */
function flushCloud() {
  clearTimeout(cloudTimer);
  cloudChain = cloudChain.then(doCloudSave);
  return cloudChain;
}

async function doCloudSave() {
  if (!USER || !cloudDirty) return true;
  cloudDirty = false;
  try {
    await KinotekaBackend.save(snapshot());
    cloudErrShown = false;
    return true;
  } catch (e) {
    console.warn("Uložení do databáze selhalo:", e);
    cloudDirty = true;   // zkusí se znovu při další změně
    if (!cloudErrShown) {
      cloudErrShown = true;
      toast(t("sync_err_save"));
    }
    return false;
  }
}

/* Sloučení dvou knihoven (účet + data hosta): vyhrává novější záznam. */
function mergeLibraries(a, b) {
  const wl = new Map();
  for (const it of [...a.watchlist, ...b.watchlist]) {
    const cur = wl.get(it.key);
    if (!cur || (it.added_at || 0) > (cur.added_at || 0)) wl.set(it.key, it);
  }
  const pr = new Map();
  for (const r of [...a.progress, ...b.progress]) {
    const cur = pr.get(r.item.key);
    if (!cur || r.updated_at > cur.updated_at) pr.set(r.item.key, r);
  }
  return {
    watchlist: [...wl.values()].sort((x, y) => (y.added_at || 0) - (x.added_at || 0)).slice(0, MAX_WATCHLIST),
    progress: [...pr.values()].sort((x, y) => y.updated_at - x.updated_at).slice(0, MAX_PROGRESS),
  };
}

/* ── Vybrané tituly na serverech se hledáním (jen v tomto prohlížeči) ── */
const matchKey = (prov, key) => `${prov}|${key}`;

function getMatch(prov, key) {
  const store = loadStore(STORE_KEYS.matches);
  const v = isObj(store) ? store[matchKey(prov, key)] : null;
  return cleanMatches([v], 1)[0] || null;
}

function setMatch(prov, key, m) {
  const store = loadStore(STORE_KEYS.matches);
  const obj = isObj(store) ? store : {};
  obj[matchKey(prov, key)] = { id: m.id, title: m.title, year: m.year, poster: m.poster, t: Date.now() };
  const kept = Object.entries(obj)
    .filter(([, v]) => isObj(v))
    .sort((a, b) => (b[1].t || 0) - (a[1].t || 0))
    .slice(0, MATCH_MAX);
  saveStore(STORE_KEYS.matches, Object.fromEntries(kept));
}

function clearMatch(prov, key) {
  const store = loadStore(STORE_KEYS.matches);
  if (!isObj(store)) return;
  delete store[matchKey(prov, key)];
  saveStore(STORE_KEYS.matches, store);
}