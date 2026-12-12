"use strict";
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
  const includeAdult = genres.includes("Adult") ? "true" : "false";
  const realGenres = genres.filter((g) => g !== "Adult");
  types = types.filter((mt) => supported(mt, realGenres));
  if (!types.length) return { items: [], more: false, unsupported: true };
  const pool = [];
  let more = false;
  for (const mt of types) {
    let data;
    if (q) {
      data = await tmdbGet(`/search/${mt}`, language, { query: q, page, include_adult: includeAdult });
    } else {
      const params = { page, sort_by: "popularity.desc", include_adult: includeAdult };
      const ids = [...new Set(realGenres.map((g) => GENRE_IDS[g][mt]))].sort((a, b) => a - b);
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
    const need = realGenres.map((g) => GENRE_IDS[g][mt]);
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

/* IMDb ID (tt0133093) nebo odkaz na IMDb → konkrétní titul. Filtry se v tom případě neberou v úvahu. */
const IMDB_QUERY_RE = /^(?:(?:https?:\/\/)?(?:www\.|m\.)?imdb\.com\/(?:[a-z-]+\/)?title\/)?(tt\d{7,12})(?:[\/?#].*)?$/i;

async function findByImdb(id, language) {
  const d = await tmdbGet(`/find/${id}`, language, { external_source: "imdb_id" });
  const items = [
    ...(d.movie_results || []).map((r) => normalize(r, "movie")),
    ...(d.tv_results || []).map((r) => normalize(r, "tv")),
  ];
  const ep = (d.tv_episode_results || [])[0];   // ID jednoho dílu → ukáže celý seriál
  if (!items.length && ep) items.push(await titleDetails("tv", ep.show_id, language));
  return { items, next_page: 2, has_more: false, unsupported: false };
}

async function searchBatch(q, types, genres, minRating, page, language) {
  const imdb = q.match(IMDB_QUERY_RE);
  if (imdb) return findByImdb(imdb[1].toLowerCase(), language);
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
