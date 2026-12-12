"use strict";
/* ── Pomocné funkce ─────────────────────────────────────── */
const $ = (id) => document.getElementById(id);
const isObj = (v) => v !== null && typeof v === "object" && !Array.isArray(v);
const nowSec = () => Date.now() / 1000;
const round1 = (x) => Math.round(x * 10) / 10;
const isNum = (v) => typeof v === "number" && Number.isFinite(v);

function toInt(v, def, lo, hi) {
  const n = (v === null || v === undefined || typeof v === "boolean" || v === "") ? NaN : Math.trunc(Number(v));
  return Math.max(lo, Math.min(hi, Number.isFinite(n) ? n : def));
}

function toFloat(v, def, lo, hi) {
  const n = (v === null || v === undefined || typeof v === "boolean" || v === "") ? NaN : Number(v);
  return Math.max(lo, Math.min(hi, Number.isFinite(n) ? n : def));
}

function txt(v, limit) {
  return typeof v === "string" ? v.trim().slice(0, limit) : "";
}

function year(v) {
  const s = String(v || "").slice(0, 4);
  return /^\d+$/.test(s) ? s : "";
}

const imdbId = (v) => (typeof v === "string" && IMDB_RE.test(v) ? v : "");
const posterPath = (p) => (typeof p === "string" && POSTER_RE.test(p) ? p : null);

function el(tag, attrs, ...kids) {
  const node = document.createElement(tag);
  if (attrs) {
    for (const [k, v] of Object.entries(attrs)) {
      if (v === undefined || v === null || v === false) continue;
      if (k === "text") node.textContent = String(v);
      else if (k === "class") node.className = v;
      else if (k.startsWith("on")) node.addEventListener(k.slice(2), v);
      else node.setAttribute(k, v === true ? "" : String(v));
    }
  }
  for (const kid of kids.flat()) {
    if (kid === undefined || kid === null || kid === false) continue;
    node.append(kid instanceof Node ? kid : document.createTextNode(String(kid)));
  }
  return node;
}

let LANG = "cs";

function t(key, vars) {
  let s = (I18N[LANG] && I18N[LANG][key]) ?? I18N.cs[key] ?? key;
  if (vars) for (const [k, v] of Object.entries(vars)) s = s.split(`{${k}}`).join(String(v));
  return s;
}

function uiLang(value) {
  return String(value || "").toLowerCase().startsWith("en") ? "en" : "cs";
}

function fmtNum(n) {
  const s = String(Math.round(n));
  return s.replace(/\B(?=(\d{3})+(?!\d))/g, LANG === "cs" ? " " : ",");
}

function plural(name, n) {
  let form;
  if (LANG === "en") form = n === 1 ? 1 : 5;
  else form = n === 1 ? 1 : (n >= 2 && n <= 4 ? 2 : 5);
  return t(`${name}_${form}`, { n: fmtNum(n) });
}

function fmtRuntime(min) {
  if (!min) return "";
  const h = Math.floor(min / 60), m = min % 60;
  return h ? `${h} h ${m} min` : `${m} min`;
}

const gname = (name) => (LANG === "en" ? GENRE_EN[name] || name : name);
const posterUrl = (path, size) => (path ? TMDB_IMG + size + path : "");
const lang = () => S.settings.lang;

function toast(msg) {
  const n = $("toast");
  n.textContent = msg;
  n.classList.add("show");
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => n.classList.remove("show"), 2800);
}
