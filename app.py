#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
Kinotéka – webová verze (Flask).

• Seznam „Chci se podívat“, rozkoukané tituly a nastavení jsou uložené v COOKIES prohlížeče
  (komprimované JSON rozdělené do více cookies). Na serveru se o uživateli nic neukládá.
• TMDB API klíč je na serveru (proměnná prostředí TMDB_API_KEY) – do prohlížeče se nikdy neposílá.
• Přehrávač (embed) se zobrazuje přímo na stránce v záložce „Sledování“.

Spuštění lokálně:
    pip install -r requirements.txt
    export TMDB_API_KEY=xxxx        (Windows PowerShell: $env:TMDB_API_KEY="xxxx")
    python app.py                   -> http://127.0.0.1:5000
"""
from __future__ import annotations

import base64
import json
import math
import os
import re
import threading
import time
import zlib
from typing import Any

import requests
from flask import Flask, jsonify, render_template, request
from werkzeug.exceptions import HTTPException

TMDB_BASE = "https://api.themoviedb.org/3"
TMDB_IMG = "https://image.tmdb.org/t/p/"
TMDB_TIMEOUT = 15
CACHE_TTL = 600           # sekundy
CACHE_MAX = 2000

# Adresy přehrávačů. Proměnné: {imdb_id}, {tmdb_id}, {type}, {season}, {episode}
EMBED_MOVIE = "https://vidsrc.mov/embed/movie/{imdb_id}"
EMBED_TV = "https://vidsrc.mov/embed/tv/{imdb_id}/{season}/{episode}"

TMDB_API_KEY = os.environ.get("TMDB_API_KEY", "eyJhbGciOiJIUzI1NiJ9.eyJhdWQiOiIxN2IwOGUzZWE2OWVmM2RkYzNmNGY4ZGMxN2IzNTdjNSIsIm5iZiI6MTc5NTk3MDE4NC4xOTUwMDAyLCJzdWIiOiI2YjBjNTQ4ODE4NTMwODkxMTllMmU2ZmIiLCJzY29wZXMiOlsiYXBpX3JlYWQiXSwidmVyc2lvbiI6MX0.YGRizyvaDoyEJpj-8P6kBMrWp5gj0O-CWIE3Ukp2eo8").strip()
COOKIE_SECURE = os.environ.get("COOKIE_SECURE", "0") == "1"   # na HTTPS produkci nastav 1
COOKIE_MAX_AGE = 60 * 60 * 24 * 365
MAX_WATCHLIST = 300
MAX_PROGRESS = 150

# (interní název, id žánru pro filmy, id žánru pro seriály) – None = typ žánr nemá
GENRES = [
    ("Akční", 28, 10759), ("Dobrodružný", 12, 10759), ("Animovaný", 16, 16),
    ("Komedie", 35, 35), ("Krimi", 80, 80), ("Dokumentární", 99, 99), ("Drama", 18, 18),
    ("Rodinný", 10751, 10751), ("Fantasy", 14, 10765), ("Historický", 36, None),
    ("Horor", 27, None), ("Hudební", 10402, None), ("Mysteriózní", 9648, 9648),
    ("Romantický", 10749, None), ("Sci-Fi", 878, 10765), ("Thriller", 53, None),
    ("Válečný", 10752, 10768), ("Western", 37, 37), ("Pro děti", None, 10762),
    ("Reality show", None, 10764),
]
GENRE_IDS = {name: {"movie": m, "tv": t} for name, m, t in GENRES}
RATING_VALUES = [0, 5, 6, 6.5, 7, 7.5, 8, 8.5, 9]
LANGS = ("cs-CZ", "en-US")
DEFAULT_LANG = "cs-CZ"

POSTER_RE = re.compile(r"^/[A-Za-z0-9_\-]{1,100}\.(?:jpg|png)$")
IMDB_RE = re.compile(r"^tt\d{1,12}$")


class ApiError(Exception):
    """Chyba pro API – převádí se na JSON {"error": code, ...} se správným HTTP stavem."""

    def __init__(self, code: str, status: int = 400, **extra: Any):
        super().__init__(code)
        self.code = code
        self.status = status
        self.extra = extra


# ──────────────────────────────────────────────────────────────────────────────
# Cookies: JSON → zlib → base64url → rozdělené do cookies name0, name1, …
# ──────────────────────────────────────────────────────────────────────────────
def set_cookie(resp, name: str, value: str, max_age: int = COOKIE_MAX_AGE) -> None:
    resp.set_cookie(name, value, max_age=max_age, path="/", samesite="Lax",
                    secure=COOKIE_SECURE, httponly=True)


def delete_cookie(resp, name: str) -> None:
    set_cookie(resp, name, "", max_age=0)


class CookieBox:
    CHUNK = 3500          # znaky na jednu cookie (limit prohlížeče je ~4096 B včetně názvu a atributů)
    MAX_CHUNKS = 12       # celkem ~42 kB base64 před kompresí

    def __init__(self, name: str):
        self.name = name

    def names(self) -> list[str]:
        return [f"{self.name}{i}" for i in range(self.MAX_CHUNKS)]

    def read(self) -> Any:
        parts = []
        for n in self.names():
            v = request.cookies.get(n)
            if v is None:
                break
            parts.append(v)
        if not parts:
            return None
        try:
            blob = "".join(parts)
            blob += "=" * (-len(blob) % 4)
            return json.loads(zlib.decompress(base64.urlsafe_b64decode(blob)).decode("utf-8"))
        except (ValueError, zlib.error, UnicodeDecodeError):
            return None   # poškozená nebo cizí cookie – ignorujeme

    def encode(self, data: Any) -> list[str] | None:
        raw = json.dumps(data, ensure_ascii=False, separators=(",", ":")).encode("utf-8")
        blob = base64.urlsafe_b64encode(zlib.compress(raw, 9)).decode("ascii").rstrip("=")
        chunks = [blob[i:i + self.CHUNK] for i in range(0, len(blob), self.CHUNK)] or [""]
        return chunks if len(chunks) <= self.MAX_CHUNKS else None

    def write(self, resp, chunks: list[str]) -> None:
        for i, n in enumerate(self.names()):
            if i < len(chunks):
                set_cookie(resp, n, chunks[i])
            elif n in request.cookies:
                delete_cookie(resp, n)

    def clear(self, resp) -> None:
        for n in self.names():
            if n in request.cookies:
                delete_cookie(resp, n)


BOX_SETTINGS = CookieBox("kt_st")
BOX_WATCH = CookieBox("kt_wl")
BOX_PROGRESS = CookieBox("kt_pg")


def fit(box: CookieBox, rows: list) -> tuple[list, list[str]]:
    """Seznamy jsou řazené od nejnovějšího – když se nevejdou do cookies, odřízne se nejstarší."""
    rows = list(rows)
    while True:
        chunks = box.encode(rows)
        if chunks is not None:
            return rows, chunks
        rows.pop()


# ──────────────────────────────────────────────────────────────────────────────
# Validace a normalizace dat
# ──────────────────────────────────────────────────────────────────────────────
def _int(v: Any, default: int, lo: int, hi: int) -> int:
    try:
        n = int(v)
    except (TypeError, ValueError):
        n = default
    return max(lo, min(hi, n))


def _float(v: Any, default: float, lo: float, hi: float) -> float:
    try:
        n = float(v)
    except (TypeError, ValueError):
        return float(default)
    if not math.isfinite(n):
        return float(default)
    return max(float(lo), min(float(hi), n))


def _txt(v: Any, limit: int) -> str:
    return v.strip()[:limit] if isinstance(v, str) else ""


def _year(v: Any) -> str:
    s = str(v or "")[:4]
    return s if s.isdigit() else ""


def _imdb(v: Any) -> str:
    return v if isinstance(v, str) and IMDB_RE.match(v) else ""


def clean_poster(p: Any) -> str | None:
    return p if isinstance(p, str) and POSTER_RE.match(p) else None


def clean_item(raw: Any) -> dict | None:
    """Vyčistí záznam titulu (z klienta i z cookies) na bezpečný minimální tvar."""
    if not isinstance(raw, dict):
        return None
    mt, tid = raw.get("media_type"), raw.get("tmdb_id")
    if mt not in ("movie", "tv") or isinstance(tid, bool) or not isinstance(tid, int) \
            or not 0 < tid < 10 ** 10:
        return None
    seasons = []
    for s in raw.get("season_list") or []:
        if isinstance(s, dict):
            n = _int(s.get("n"), 0, 0, 999)
            if n > 0:
                seasons.append({"n": n, "episodes": _int(s.get("episodes"), 0, 0, 10000)})
    return {
        "key": f"{mt}:{tid}",
        "media_type": mt,
        "tmdb_id": tid,
        "title": _txt(raw.get("title"), 200),
        "original_title": _txt(raw.get("original_title"), 200),
        "year": _year(raw.get("year")),
        "poster_path": clean_poster(raw.get("poster_path")),
        "rating": round(_float(raw.get("rating"), 0.0, 0, 10), 1),
        "imdb_id": _imdb(raw.get("imdb_id")),
        "season_list": seasons[:100],
    }


def normalize(raw: dict, mt: str) -> dict:
    date = raw.get("release_date") or raw.get("first_air_date") or ""
    return {
        "key": f"{mt}:{raw['id']}",
        "media_type": mt,
        "tmdb_id": raw["id"],
        "title": _txt(raw.get("title") or raw.get("name"), 200),
        "original_title": _txt(raw.get("original_title") or raw.get("original_name"), 200),
        "year": _year(date),
        "poster_path": clean_poster(raw.get("poster_path")),
        "overview": _txt(raw.get("overview"), 3000),
        "tagline": _txt(raw.get("tagline"), 300),
        "rating": round(_float(raw.get("vote_average"), 0.0, 0, 10), 1),
        "votes": _int(raw.get("vote_count"), 0, 0, 10 ** 9),
        "genres": [],
        "imdb_id": "",
        "runtime": 0,
        "seasons": 0,
        "episodes": 0,
        "season_list": [],
        "detailed": False,
    }


# ──────────────────────────────────────────────────────────────────────────────
# TMDB klient s krátkou cache v paměti
# ──────────────────────────────────────────────────────────────────────────────
_cache: dict[Any, tuple[float, Any]] = {}
_cache_lock = threading.Lock()


def cache_get(k):
    with _cache_lock:
        hit = _cache.get(k)
        if hit and hit[0] > time.time():
            return hit[1]
        _cache.pop(k, None)
        return None


def cache_put(k, v) -> None:
    with _cache_lock:
        if len(_cache) >= CACHE_MAX:
            _cache.clear()
        _cache[k] = (time.time() + CACHE_TTL, v)


def tmdb_get(path: str, lang: str, **params: Any) -> dict:
    if not TMDB_API_KEY:
        raise ApiError("nokey", 503)
    params["language"] = lang
    cache_key = (path, tuple(sorted((k, str(v)) for k, v in params.items())))
    cached = cache_get(cache_key)
    if cached is not None:
        return cached
    headers = {}
    if TMDB_API_KEY.startswith("eyJ") or len(TMDB_API_KEY) > 40:
        headers["Authorization"] = f"Bearer {TMDB_API_KEY}"   # Read Access Token
    else:
        params["api_key"] = TMDB_API_KEY                       # klasický v3 klíč
    try:
        r = requests.get(TMDB_BASE + path, params=params, headers=headers, timeout=TMDB_TIMEOUT)
    except requests.RequestException as exc:
        raise ApiError("net", 502) from exc
    if r.status_code == 401:
        raise ApiError("badkey", 502)
    if r.status_code == 404:
        raise ApiError("notfound", 404)
    if not r.ok:
        raise ApiError("http", 502, http_status=r.status_code)
    try:
        data = r.json()
    except ValueError as exc:
        raise ApiError("http", 502, http_status=r.status_code) from exc
    cache_put(cache_key, data)
    return data


def supported(mt: str, genres: list[str]) -> bool:
    return all(GENRE_IDS[g][mt] is not None for g in genres)


def search_once(q: str, types: list[str], genres: list[str], min_rating: float,
                page: int, lang: str) -> tuple[list[dict], bool, bool]:
    """Jedna stránka výsledků pro dané typy. Vrací (položky, existuje_další_stránka, nepodporováno)."""
    types = [t for t in types if supported(t, genres)]
    if not types:
        return [], False, True
    pool, more = [], False
    for mt in types:
        if q:
            data = tmdb_get(f"/search/{mt}", lang, query=q, page=page, include_adult="false")
        else:
            params: dict[str, Any] = {"page": page, "sort_by": "popularity.desc",
                                      "include_adult": "false"}
            ids = sorted({GENRE_IDS[g][mt] for g in genres})
            if ids:
                params["with_genres"] = ",".join(str(i) for i in ids)
            if min_rating > 0:
                params["vote_average.gte"] = min_rating
                params["vote_count.gte"] = 150
            else:
                params["vote_count.gte"] = 20
            data = tmdb_get(f"/discover/{mt}", lang, **params)
        total = _int(data.get("total_pages"), 1, 1, 500)
        more = more or page < total
        need = {GENRE_IDS[g][mt] for g in genres}
        for raw in data.get("results") or []:
            if not isinstance(raw, dict) or "id" not in raw:
                continue
            if q:   # u textového hledání TMDB nefiltruje – dofiltrujeme sami
                if min_rating and _float(raw.get("vote_average"), 0, 0, 10) < min_rating:
                    continue
                if need and not need.issubset(set(raw.get("genre_ids") or [])):
                    continue
            pool.append((_float(raw.get("popularity"), 0, 0, 1e9), normalize(raw, mt)))
    pool.sort(key=lambda x: x[0], reverse=True)
    return [it for _, it in pool], more, False


def search_batch(q: str, types: list[str], genres: list[str], min_rating: float,
                 page: int, lang: str) -> dict:
    out: list[dict] = []
    cur, more, unsupported = page, False, False
    for _ in range(3):   # při filtrování může být stránka prázdná – zkusíme pár dalších
        items, more, unsupported = search_once(q, types, genres, min_rating, cur, lang)
        out.extend(items)
        cur += 1
        if unsupported or not more or len(out) >= 8:
            break
    return {
        "items": out,
        "next_page": cur,
        "has_more": bool(more and not unsupported and cur <= 500),
        "unsupported": unsupported,
    }


def title_details(mt: str, tid: int, lang: str) -> dict:
    if mt == "movie":
        d = tmdb_get(f"/movie/{tid}", lang)
    else:
        d = tmdb_get(f"/tv/{tid}", lang, append_to_response="external_ids")
    item = normalize(d, mt)
    item["genres"] = [g["name"] for g in d.get("genres") or []
                      if isinstance(g, dict) and g.get("name")]
    item["overview"] = _txt(d.get("overview"), 3000)
    item["tagline"] = _txt(d.get("tagline"), 300)
    if not item["overview"] and lang != "en-US":
        try:
            item["overview"] = _txt(tmdb_get(f"/{mt}/{tid}", "en-US").get("overview"), 3000)
        except ApiError:
            pass
    item["rating"] = round(_float(d.get("vote_average") or item["rating"], 0, 0, 10), 1)
    item["votes"] = _int(d.get("vote_count") or item["votes"], 0, 0, 10 ** 9)
    if mt == "movie":
        item["imdb_id"] = _imdb(d.get("imdb_id"))
        item["runtime"] = _int(d.get("runtime"), 0, 0, 100000)
    else:
        item["imdb_id"] = _imdb((d.get("external_ids") or {}).get("imdb_id"))
        rt = d.get("episode_run_time") or []
        item["runtime"] = _int(rt[0], 0, 0, 100000) if rt else 0
        item["seasons"] = _int(d.get("number_of_seasons"), 0, 0, 1000)
        item["episodes"] = _int(d.get("number_of_episodes"), 0, 0, 100000)
        seasons = []
        for s in d.get("seasons") or []:
            n = _int(s.get("season_number") if isinstance(s, dict) else None, 0, 0, 1000)
            if n > 0:
                seasons.append({"n": n, "episodes": _int(s.get("episode_count"), 0, 0, 10000)})
        item["season_list"] = seasons
    item["detailed"] = True
    return item


def build_embed_url(item: dict, season: int, episode: int) -> str:
    tmpl = EMBED_TV if item["media_type"] == "tv" else EMBED_MOVIE
    values = {
        "imdb_id": item.get("imdb_id") or "",
        "tmdb_id": str(item["tmdb_id"]),
        "type": item["media_type"],
        "season": str(season),
        "episode": str(episode),
    }
    url = tmpl
    for k, v in values.items():
        url = url.replace("{" + k + "}", v)
    return url


# ──────────────────────────────────────────────────────────────────────────────
# Načítání stavu z cookies
# ──────────────────────────────────────────────────────────────────────────────
def load_settings() -> dict:
    raw = BOX_SETTINGS.read()
    raw = raw if isinstance(raw, dict) else {}
    lang = raw.get("lang")
    return {
        "lang": lang if lang in LANGS else DEFAULT_LANG,
        "auto_resume": bool(raw.get("auto_resume", True)),
    }


def load_watchlist() -> list[dict]:
    raw = BOX_WATCH.read()
    out, seen = [], set()
    if isinstance(raw, list):
        for r in raw[:MAX_WATCHLIST]:
            it = clean_item(r)
            if it and it["key"] not in seen:
                seen.add(it["key"])
                it["added_at"] = _float(r.get("added_at"), 0.0, 0, 1e13)
                out.append(it)
    return out


def load_progress() -> list[dict]:
    raw = BOX_PROGRESS.read()
    out, seen = [], set()
    if isinstance(raw, list):
        for r in raw[:MAX_PROGRESS]:
            if not isinstance(r, dict):
                continue
            it = clean_item(r.get("item"))
            if not it or it["key"] in seen:
                continue
            seen.add(it["key"])
            out.append({
                "item": it,
                "season": _int(r.get("season"), 0, 0, 999),
                "episode": _int(r.get("episode"), 0, 0, 9999),
                "position": _float(r.get("position"), 0, 0, 1e7),
                "duration": _float(r.get("duration"), 0, 0, 1e7),
                "finished": bool(r.get("finished")),
                "updated_at": _float(r.get("updated_at"), 0, 0, 1e13),
            })
    return out


def _payload(watchlist=None, progress=None, settings=None) -> dict:
    return {
        "settings": load_settings() if settings is None else settings,
        "watchlist": load_watchlist() if watchlist is None else watchlist,
        "progress": load_progress() if progress is None else progress,
    }


def request_lang() -> str:
    return load_settings()["lang"]


def _json_body() -> dict:
    body = request.get_json(silent=True)
    if not isinstance(body, dict):
        raise ApiError("bad_request", 400)
    return body


# ──────────────────────────────────────────────────────────────────────────────
# Flask aplikace
# ──────────────────────────────────────────────────────────────────────────────
app = Flask(__name__)
app.config["MAX_CONTENT_LENGTH"] = 64 * 1024


def _origin(url: str) -> str:
    m = re.match(r"^(https?://[^/]+)", url)
    return m.group(1) if m else ""


EMBED_ORIGINS = sorted({o for o in (_origin(EMBED_MOVIE), _origin(EMBED_TV)) if o})
CSP = ("default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; "
       "img-src 'self' https://image.tmdb.org data:; "
       f"frame-src {' '.join(EMBED_ORIGINS) or chr(39) + 'none' + chr(39)}; "
       "connect-src 'self'; object-src 'none'; base-uri 'self'; frame-ancestors 'self'")


@app.after_request
def _security_headers(resp):
    resp.headers.setdefault("Content-Security-Policy", CSP)
    resp.headers.setdefault("X-Content-Type-Options", "nosniff")
    resp.headers.setdefault("Referrer-Policy", "strict-origin-when-cross-origin")
    resp.headers.setdefault("X-Frame-Options", "SAMEORIGIN")
    if request.path.startswith("/api/"):
        resp.headers["Cache-Control"] = "no-store"
    return resp


@app.errorhandler(ApiError)
def _api_error(exc: ApiError):
    return jsonify({"error": exc.code, **exc.extra}), exc.status


@app.errorhandler(HTTPException)
def _http_error(exc: HTTPException):
    if request.path.startswith("/api/"):
        return jsonify({"error": "bad_request" if exc.code == 400 else "server"}), exc.code
    return exc.get_response()


@app.errorhandler(Exception)
def _unexpected(exc: Exception):
    app.logger.exception("Neočekávaná chyba: %s", exc)
    return jsonify({"error": "server"}), 500


@app.get("/")
def index():
    lang = request_lang()
    return render_template("index.html", html_lang="en" if lang.startswith("en") else "cs")


@app.get("/api/meta")
def api_meta():
    return jsonify({
        "genres": [{"name": n, "movie": m is not None, "tv": t is not None} for n, m, t in GENRES],
        "ratings": RATING_VALUES,
    })


@app.get("/api/state")
def api_state():
    return jsonify(_payload())


@app.get("/api/search")
def api_search():
    lang = request_lang()
    q = (request.args.get("q") or "").strip()[:100]
    types = [t for t in (request.args.get("types") or "movie,tv").split(",")
             if t in ("movie", "tv")]
    types = list(dict.fromkeys(types)) or ["movie", "tv"]
    genres = [g for g in dict.fromkeys(request.args.getlist("genre")) if g in GENRE_IDS]
    min_rating = _float(request.args.get("min"), 0, 0, 10)
    page = _int(request.args.get("page"), 1, 1, 500)
    return jsonify(search_batch(q, types, genres, min_rating, page, lang))


@app.get("/api/title/<mt>/<int:tid>")
def api_title(mt: str, tid: int):
    if mt not in ("movie", "tv") or tid <= 0:
        raise ApiError("bad_request", 400)
    return jsonify(title_details(mt, tid, request_lang()))


@app.post("/api/watch")
def api_watch():
    """Připraví přehrávání: ověří titul, sestaví embed adresu a uloží průběh (jako původní _launch)."""
    body = _json_body()
    mt, tid = body.get("media_type"), body.get("tmdb_id")
    if mt not in ("movie", "tv") or isinstance(tid, bool) or not isinstance(tid, int) or tid <= 0:
        raise ApiError("bad_request", 400)
    item = title_details(mt, tid, request_lang())
    if not item["imdb_id"]:
        raise ApiError("noimdb", 404)

    season = episode = 0
    if mt == "tv":
        counts = {s["n"]: s["episodes"] for s in item["season_list"] if s["episodes"]}
        season = _int(body.get("season"), 1, 1, 999)
        episode = _int(body.get("episode"), 1, 1, 9999)
        if counts:
            if season not in counts:
                season = min(counts)
            if episode > counts[season]:
                episode = 1
    url = build_embed_url(item, season, episode)

    snap = clean_item(item)
    rows = [r for r in load_progress() if r["item"]["key"] != snap["key"]]
    rows.insert(0, {"item": snap, "season": season, "episode": episode, "position": 0.0,
                    "duration": 0.0, "finished": False, "updated_at": time.time()})
    rows, chunks = fit(BOX_PROGRESS, rows)
    resp = jsonify({"url": url, "item": item, "season": season, "episode": episode})
    BOX_PROGRESS.write(resp, chunks)
    return resp


@app.post("/api/progress")
def api_progress():
    """Průběh z přehrávače (čas, délka, dokončeno). Záznam musí existovat – vzniká přes /api/watch."""
    body = _json_body()
    key = str(body.get("key") or "")
    rows = load_progress()
    idx = next((i for i, r in enumerate(rows) if r["item"]["key"] == key), None)
    if idx is None:
        raise ApiError("notfound", 404)
    row = rows.pop(idx)
    if row["item"]["media_type"] == "tv":
        row["season"] = _int(body.get("season"), row["season"], 1, 999)
        row["episode"] = _int(body.get("episode"), row["episode"], 1, 9999)
    else:
        row["season"] = row["episode"] = 0
    row["position"] = _float(body.get("position"), row["position"], 0, 1e7)
    row["duration"] = _float(body.get("duration"), row["duration"], 0, 1e7)
    row["finished"] = bool(body.get("finished"))
    row["updated_at"] = time.time()
    rows, chunks = fit(BOX_PROGRESS, [row] + rows)
    resp = jsonify({"ok": True})
    BOX_PROGRESS.write(resp, chunks)
    return resp


@app.post("/api/watchlist")
def api_watchlist():
    body = _json_body()
    items = load_watchlist()
    action = body.get("action")
    if action == "add":
        item = clean_item(body.get("item"))
        if item is None:
            raise ApiError("bad_request", 400)
        items = [i for i in items if i["key"] != item["key"]]
        item["added_at"] = time.time()
        items.insert(0, item)
    elif action == "remove":
        key = str(body.get("key") or "")
        items = [i for i in items if i["key"] != key]
    else:
        raise ApiError("bad_request", 400)
    items, chunks = fit(BOX_WATCH, items)
    resp = jsonify(_payload(watchlist=items))
    BOX_WATCH.write(resp, chunks)
    return resp


@app.post("/api/library/remove")
def api_library_remove():
    """Odebere titul ze seznamu i z rozkoukaných (jako původní _remove)."""
    body = _json_body()
    key = str(body.get("key") or "")
    wl, chunks_w = fit(BOX_WATCH, [i for i in load_watchlist() if i["key"] != key])
    pg, chunks_p = fit(BOX_PROGRESS, [r for r in load_progress() if r["item"]["key"] != key])
    resp = jsonify(_payload(watchlist=wl, progress=pg))
    BOX_WATCH.write(resp, chunks_w)
    BOX_PROGRESS.write(resp, chunks_p)
    return resp


@app.post("/api/settings")
def api_settings():
    body = _json_body()
    st = load_settings()
    if body.get("lang") in LANGS:
        st["lang"] = body["lang"]
    if "auto_resume" in body:
        st["auto_resume"] = bool(body["auto_resume"])
    chunks = BOX_SETTINGS.encode(st)
    resp = jsonify(_payload(settings=st))
    BOX_SETTINGS.write(resp, chunks)
    return resp


@app.post("/api/clear")
def api_clear():
    _json_body()
    resp = jsonify({"ok": True})
    for box in (BOX_SETTINGS, BOX_WATCH, BOX_PROGRESS):
        box.clear(resp)
    return resp


if __name__ == "__main__":
    if not TMDB_API_KEY:
        print("VAROVÁNÍ: chybí proměnná prostředí TMDB_API_KEY – vyhledávání nebude fungovat.")
    app.run(host="127.0.0.1", port=5000, debug=False)