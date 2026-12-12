"use strict";
/* Servery přehrávače: načtení a kontrola seznamu z config/providers.js.
 * Dva typy serverů:
 *  1) standardní – odkazy s {imdb_id} nebo {tmdb_id}; přehrávač se načte rovnou.
 *  2) se search (má funkci search) – uživatel nejdřív vybere titul z výsledků hledání
 *     na serveru a až pak se načte přehrávač s {id} z vybraného výsledku. */

const DEFAULT_PROVIDERS = [{
  id: "vidsrc", name: "VidSrc",
  movie: "https://vidsrc.mov/embed/movie/{imdb_id}",
  tv: "https://vidsrc.mov/embed/tv/{imdb_id}/{season}/{episode}",
}];

function cleanTemplate(v) {
  const s = typeof v === "string" ? v.trim() : "";
  return /^https:\/\/\S+$/.test(s) ? s : "";
}

const httpsUrl = (v) => (typeof v === "string" && /^https:\/\/\S+$/.test(v.trim()) ? v.trim() : "");

function loadProviders() {
  const raw = Array.isArray(window.KINOTEKA_PROVIDERS) ? window.KINOTEKA_PROVIDERS : [];
  const out = [], seen = new Set();
  for (const p of raw) {
    if (!isObj(p)) continue;
    const id = txt(p.id, 40), name = txt(p.name, 60);
    const movie = cleanTemplate(p.movie), tv = cleanTemplate(p.tv);
    const search = typeof p.search === "function" ? p.search : null;
    if (!/^[A-Za-z0-9_-]+$/.test(id) || !name || seen.has(id) || (!movie && !tv)) {
      console.warn("Server v config/providers.js byl přeskočen (neplatný nebo duplicitní):", p);
      continue;
    }
    if (p.search !== undefined && !search) {
      console.warn("Pole search u serveru musí být funkce, server", id, "bude bez hledání.");
    }
    seen.add(id);
    out.push({ id, name, movie, tv, search, limit: toInt(p.limit, 8, 1, 20), authOnly: !!p.authOnly });
  }
  return out.length ? out : DEFAULT_PROVIDERS;
}

const PROVIDERS = loadProviders();

function availableProviders() {
  const loggedIn = typeof USER !== "undefined" && !!USER;
  const list = PROVIDERS.filter((p) => !p.authOnly || loggedIn);
  return list.length ? list : DEFAULT_PROVIDERS;
}

const getProvider = (id) => {
  const list = availableProviders();
  return list.find((p) => p.id === id) || list[0];
};

/* Sestaví odkaz na přehrávač. matchId = ID vybrané u serveru se search (nahrazuje {id}). */
function buildEmbedUrl(item, season, episode, providerId, time, matchId) {
  const prov = getProvider(providerId || S.settings.provider);
  const tmpl = item.media_type === "tv" ? prov.tv : prov.movie;
  if (!tmpl) throw new AppError("noprovider", 400);
  if (tmpl.includes("{imdb_id}") && !item.imdb_id) throw new AppError("noimdb", 404);
  const hasId = matchId !== undefined && matchId !== null && matchId !== "";
  if (tmpl.includes("{id}") && !hasId) throw new AppError("noprovider", 400);
  const values = {
    imdb_id: item.imdb_id || "",
    tmdb_id: String(item.tmdb_id),
    type: item.media_type,
    season: String(season),
    episode: String(episode),
    time: String(Math.floor(time || 0)),
    id: hasId ? encodeURIComponent(String(matchId)) : "",
  };
  let url = tmpl;
  for (const [k, v] of Object.entries(values)) url = url.split("{" + k + "}").join(v);
  return url;
}

/* Vyčistí výsledky z funkce search (cizí data nikdy nedůvěřujeme). */
function cleanMatches(list, limit = 8) {
  const out = [], seen = new Set();
  if (!Array.isArray(list)) return out;
  for (const r of list) {
    if (!isObj(r)) continue;
    const id = (typeof r.id === "string" || typeof r.id === "number") ? String(r.id).trim().slice(0, 200) : "";
    if (!id || seen.has(id)) continue;
    seen.add(id);
    out.push({
      id,
      title: txt(r.title, 200),
      year: year(r.year),
      subtitle: txt(r.subtitle, 120),
      poster: httpsUrl(r.poster),
    });
    if (out.length >= limit) break;
  }
  return out;
}

/* Co se má pro titul přehrát: { url, needsMatch, match }.
 * U serveru se search bez vybraného titulu vrátí needsMatch = true a prázdné url. */
function watchTarget(item, season, episode, providerId, time) {
  const prov = getProvider(providerId || S.settings.provider);
  const tmpl = item.media_type === "tv" ? prov.tv : prov.movie;
  if (!tmpl) throw new AppError("noprovider", 400);
  if (!prov.search) {
    return { url: buildEmbedUrl(item, season, episode, prov.id, time), needsMatch: false, match: null };
  }
  const match = getMatch(prov.id, item.key);
  if (!match) return { url: "", needsMatch: true, match: null };
  return {
    url: buildEmbedUrl(item, season, episode, prov.id, time, match.id),
    needsMatch: false,
    match,
  };
}
