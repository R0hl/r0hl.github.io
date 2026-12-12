"use strict";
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
    noimdb: "err_noimdb", noprovider: "err_noprovider", bad_request: "err_bad", full: "err_full",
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
