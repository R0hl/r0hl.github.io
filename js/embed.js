"use strict";
/* Servery přehrávače: načtení a kontrola seznamu z config/providers.js.
 * Přidání dalšího serveru se dělá jen v config/providers.js, tady se nic nemění. */

const DEFAULT_PROVIDERS = [{
  id: "vidsrc", name: "VidSrc",
  movie: "https://vidsrc.mov/embed/movie/{imdb_id}",
  tv: "https://vidsrc.mov/embed/tv/{imdb_id}/{season}/{episode}",
}];

function cleanTemplate(v) {
  const s = typeof v === "string" ? v.trim() : "";
  return /^https:\/\/\S+$/.test(s) ? s : "";
}

function loadProviders() {
  const raw = Array.isArray(window.KINOTEKA_PROVIDERS) ? window.KINOTEKA_PROVIDERS : [];
  const out = [], seen = new Set();
  for (const p of raw) {
    if (!isObj(p)) continue;
    const id = txt(p.id, 40), name = txt(p.name, 60);
    const movie = cleanTemplate(p.movie), tv = cleanTemplate(p.tv);
    if (!/^[A-Za-z0-9_-]+$/.test(id) || !name || seen.has(id) || (!movie && !tv)) {
      console.warn("Server v config/providers.js byl přeskočen (neplatný nebo duplicitní):", p);
      continue;
    }
    seen.add(id);
    out.push({ id, name, movie, tv });
  }
  return out.length ? out : DEFAULT_PROVIDERS;
}

const PROVIDERS = loadProviders();
const getProvider = (id) => PROVIDERS.find((p) => p.id === id) || PROVIDERS[0];

function buildEmbedUrl(item, season, episode, providerId, time) {
  const prov = getProvider(providerId || S.settings.provider);
  const tmpl = item.media_type === "tv" ? prov.tv : prov.movie;
  if (!tmpl) throw new AppError("noprovider", 400);
  if (tmpl.includes("{imdb_id}") && !item.imdb_id) throw new AppError("noimdb", 404);
  const values = {
    imdb_id: item.imdb_id || "",
    tmdb_id: String(item.tmdb_id),
    type: item.media_type,
    season: String(season),
    episode: String(episode),
    time: String(Math.floor(time || 0)),
  };
  let url = tmpl;
  for (const [k, v] of Object.entries(values)) url = url.split("{" + k + "}").join(v);
  return url;
}
