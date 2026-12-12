"use strict";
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
