"use strict";
/* ── Operace nad stavem (náhrada za endpointy /api/*) ───── */
function addToWatchlist(raw) {
  const item = cleanItem(raw);
  if (!item) throw new AppError("bad_request", 400);
  if (!savedKeys().has(item.key) && S.watchlist.length >= MAX_WATCHLIST) throw new AppError("full", 400);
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
  const snap = cleanItem(item);
  const prev = progressRow(snap.key);
  const same = !!prev && !prev.finished && prev.season === season && prev.episode === episode;
  const position = same ? prev.position : 0;
  const duration = same ? prev.duration : 0;
  const start = S.settings.auto_resume ? position : 0;
  const target = watchTarget(item, season, episode, S.settings.provider, start);
  const rows = S.progress.filter((r) => r.item.key !== snap.key);
  rows.unshift({
    item: snap, season, episode, position, duration, finished: false, updated_at: nowSec(),
  });
  S.progress = rows.slice(0, MAX_PROGRESS);
  persistProgress();
  return {
    url: target.url, needsMatch: target.needsMatch, match: target.match,
    item, season, episode, position: start, duration,
  };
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
  if (typeof body.provider === "string") st.provider = getProvider(body.provider).id;
  S.settings = st;
  LANG = uiLang(S.settings.lang);
  persistSettings();
}
