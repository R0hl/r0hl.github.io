/* Servery přehrávače – sem přidáváš další.
 *
 * Nový server = zkopíruj blok, změň id, name a odkazy. Pořadí = pořadí v nabídce
 * (nastavení i přehrávač), první server je výchozí.
 *
 *   id     krátký název bez mezer (písmena, čísla, - a _), musí být unikátní
 *   name   co uvidí uživatel v nabídce
 *   movie  odkaz na přehrávač filmu
 *   tv     odkaz na přehrávač seriálu (můžeš vynechat, pokud server seriály neumí)
 *
 * V odkazech se nahrazují zástupné znaky:
 *   {imdb_id}  např. tt0133093      {tmdb_id}  číslo z TMDB
 *   {season}   číslo série          {episode}  číslo dílu
 *   {time}     kde jsi skončil, v celých sekundách (0 = od začátku)
 *              Název parametru zjistíš v dokumentaci serveru, např. ...?t={time}
 * Odkazy musí začínat https://.
 */

async function searchAniListId(query) {
  const gql = `query ($q: String) {
    Page(page: 1, perPage: 8) {
      media(search: $q, type: ANIME) {
        id
        title { romaji english }
        seasonYear
        format
        episodes
        coverImage { medium }
      }
    }
  }`;
  const r = await fetch("https://graphql.anilist.co", {
    method: "POST",
    headers: { "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify({ query: gql, variables: { q: query } }),
  });
  if (!r.ok) throw new Error("HTTP " + r.status);
  const d = await r.json();
  const list = (d.data && d.data.Page && d.data.Page.media) || [];
  return list.map((x) => ({
    id: String(x.id),
    title: (x.title && (x.title.english || x.title.romaji)) || "Bez názvu",
    year: x.seasonYear ? String(x.seasonYear) : "",
    subtitle: [x.format, x.episodes ? x.episodes + " ep" : ""].filter(Boolean).join(" · "),
    poster: (x.coverImage && x.coverImage.medium) || "",
  }));
}

window.KINOTEKA_PROVIDERS = [
  {
    id: "vidsrc",
    name: "VidSrc",
    movie: "https://vidsrc.mov/embed/movie/{imdb_id}",
    tv: "https://vidsrc.mov/embed/tv/{imdb_id}/{season}/{episode}",
  },
  {
    id: "bingeapi",
    name: "BingeAPI",
    movie: "https://bingeapi.st/embed/movie/{imdb_id}",
    tv: "https://bingeapi.st/embed/tv/{imdb_id}/{season}/{episode}",
  },
  {
    id: "vidfast",
    name: "VidFast",
    movie: "https://vidfast.pro/movie/{imdb_id}",
    tv: "https://vidfast.pro/tv/{imdb_id}/{season}/{episode}",
  },
  {
    id: "2embed",
    name: "2Embed",
    movie: "https://www.2embed.cc/embed/{imdb_id}",
    tv: "https://www.2embed.cc/embedtv/{imdb_id}&s={season}&e={episode}",
  },
  {
    id: "ep-ova",
    name: "EPfind (Experimental)",
    authOnly: true,
    limit: 20,
    search: async (query) => {
      const q = /\bhentai\b/i.test(query) ? query : query + " hentai";
      const url = "https://www.eporner.com/api/v2/video/search/?query="
        + encodeURIComponent(q) + "&per_page=20&format=json&thumbs=default";
      const r = await fetch(url);
      if (!r.ok) throw new Error("HTTP " + r.status);
      const d = await r.json();
      const list = Array.isArray(d.videos) ? d.videos : [];
      return list.map((x) => {
        const poster = (x.default_thumb && x.default_thumb.src) || "";
        return {
          id: String(x.id),
          title: x.title || "Bez názvu",
          year: String(x.added || "").slice(0, 4),
          subtitle: x.length_min ? String(x.length_min) : "",
          poster: typeof poster === "string" && poster.startsWith("https://") ? poster : "",
        };
      });
    },
    movie: "https://www.eporner.com/embed/{id}/",
    tv: "https://www.eporner.com/embed/{id}/",
  },
];

  // Příklad dalšího serveru (odkomentuj a uprav):
  // {
  //   id: "muj-server",
  //   name: "Můj server",
  //   movie: "https://example.com/embed/movie/{tmdb_id}",
  //   tv: "https://example.com/embed/tv/{tmdb_id}/{season}/{episode}",
  // },
