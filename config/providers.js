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
];

  // Příklad dalšího serveru (odkomentuj a uprav):
  // {
  //   id: "muj-server",
  //   name: "Můj server",
  //   movie: "https://example.com/embed/movie/{tmdb_id}",
  //   tv: "https://example.com/embed/tv/{tmdb_id}/{season}/{episode}",
  // },
