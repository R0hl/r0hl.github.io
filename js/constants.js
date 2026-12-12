"use strict";
/* Konstanty aplikace. */
const CFG = window.KINOTEKA_CONFIG || {};
const TMDB_API_KEY = String(CFG.TMDB_API_KEY || "").trim();
const TMDB_BASE = "https://api.themoviedb.org/3";
const TMDB_IMG = "https://image.tmdb.org/t/p/";
const TMDB_TIMEOUT_MS = 15000;
const CACHE_TTL_MS = 600000;
const CACHE_MAX = 2000;
const MAX_WATCHLIST = 50;   // limit uložených titulů na účet / prohlížeč
const MAX_PROGRESS = 150;
const STORE_KEYS = { settings: "kinoteka.settings", watchlist: "kinoteka.watchlist", progress: "kinoteka.progress", matches: "kinoteka.matches" };

// (interní název, id žánru pro filmy, id žánru pro seriály) – null = typ žánr nemá
const GENRES = [
  ["Akční", 28, 10759], ["Dobrodružný", 12, 10759], ["Animovaný", 16, 16],
  ["Komedie", 35, 35], ["Krimi", 80, 80], ["Dokumentární", 99, 99], ["Drama", 18, 18],
  ["Rodinný", 10751, 10751], ["Fantasy", 14, 10765], ["Historický", 36, null],
  ["Horor", 27, null], ["Hudební", 10402, null], ["Mysteriózní", 9648, 9648],
  ["Romantický", 10749, null], ["Sci-Fi", 878, 10765], ["Thriller", 53, null],
  ["Válečný", 10752, 10768], ["Western", 37, 37], ["Pro děti", null, 10762],
  ["Reality show", null, 10764], ["Adult", "adult", "adult"],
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
  "Reality show": "Reality", "Dospělé": "Adult",
};
const EMAILS_KEY = "kinoteka.emails";
const SYNC_DELAY_MS = 800;   // prodleva před uložením do databáze
