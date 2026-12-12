"use strict";
function newPane(mode, host, grid) {
  return { mode, host, grid, item: null, selKey: null, token: 0, pick: { season: 1, episode: 1 }, resume: false, failed: false };
}
const PANES = {
  search: newPane("search", $("searchDetail"), $("grid")),
  list: newPane("library", $("libDetail"), $("libGrid")),
};

/* ── Karty a mřížka ─────────────────────────────────────── */
function makeCard(it, { selected = false, watching = false, saved = false } = {}) {
  const url = posterUrl(it.poster_path, "w342");
  const poster = el("div", { class: "poster" },
    url ? el("img", { src: url, alt: "", loading: "lazy", decoding: "async" })
        : el("div", { class: "noimg", text: t("no_image") }),
    it.media_type === "tv" ? el("span", { class: "pill tv", text: t("badge_tv") }) : null,
    saved ? el("span", { class: "pill saved", text: "✓" }) : null,
    watching ? el("span", { class: "pill watch", text: t("badge_watching") }) : null,
    it.rating ? el("span", { class: "pill rate", text: `★ ${Number(it.rating).toFixed(1)}` }) : null,
  );
  return el("button", {
    class: "card" + (selected ? " selected" : ""), type: "button", "data-key": it.key,
    title: `${it.title || ""} (${it.year || "—"})`,
  }, poster,
    el("div", { class: "ctitle", text: it.title || t("untitled") }),
    el("div", { class: "cyear", text: it.year || "—" }));
}

function renderGrid(host, items, selKey, onPick) {
  const saved = savedKeys();
  host.replaceChildren(...items.map((it) => {
    const card = makeCard(it, {
      selected: it.key === selKey, saved: saved.has(it.key), watching: watchingKey(it.key),
    });
    card.addEventListener("click", () => onPick(it));
    return card;
  }));
}

function markSelected(p) {
  if (!p.grid) return;
  p.grid.querySelectorAll(".card").forEach((c) => c.classList.toggle("selected", c.dataset.key === p.selKey));
}

function chip(label, on, onClick) {
  return el("button", { class: on ? "chip on" : "chip", type: "button", text: label, onclick: onClick });
}

function fillPicker(seasonsEl, episodesEl, counts, season, episode, onPick) {
  seasonsEl.replaceChildren(...[...counts.keys()].map((s) => chip(String(s), s === season, () => onPick(s, 1))));
  const n = counts.get(season) || 0;
  const eps = [];
  for (let e = 1; e <= n; e++) eps.push(chip(String(e), e === episode, () => onPick(season, e)));
  episodesEl.replaceChildren(...eps);
}

/* ── Detail (panel vpravo) ──────────────────────────────── */
function initPick(p) {
  const it = p.item;
  p.resume = false;
  p.pick = { season: 1, episode: 1 };
  if (it.media_type !== "tv") return;
  const row = S.settings.auto_resume ? progressRow(it.key) : null;
  if (row) {
    p.resume = true;
    p.pick = { season: row.season || 1, episode: row.episode || 1 };
  }
}

function normalizePick(p) {
  const counts = pickerCounts(p.item);
  let { season, episode } = p.pick;
  if (!counts.has(season)) season = Math.min(...counts.keys());
  if (!(episode >= 1 && episode <= counts.get(season))) episode = 1;
  p.pick = { season, episode };
}

function buildPickerBlock(p) {
  const it = p.item;
  const sEl = el("div", { class: "chips" });
  const eEl = el("div", { class: "chips" });
  const note = p.failed && !episodeCounts(it).size
    ? t("picker_note_unknown")
    : t(p.resume ? "picker_note_resume" : "picker_note_new");
  fillPicker(sEl, eEl, pickerCounts(it), p.pick.season, p.pick.episode, (s, e) => {
    p.pick = { season: s, episode: e };
    renderPane(p);
  });
  return el("div", { class: "picker" },
    el("div", { class: "muted small", text: note }),
    el("div", { class: "label", text: t("picker_season") }), sEl,
    el("div", { class: "label", text: t("picker_episode") }), eEl);
}

function renderPane(p) {
  const host = p.host;
  const oldScroll = host.querySelector(".d-scroll");
  const scrollTop = oldScroll ? oldScroll.scrollTop : 0;
  host.replaceChildren();
  const it = p.item;
  host.classList.toggle("open", !!it);   // na mobilu se detail otevře přes obrazovku
  if (!it) {
    host.append(el("div", { class: "d-empty", text: t("detail_empty") }));
    return;
  }
  const tv = it.media_type === "tv";
  if (tv) normalizePick(p);
  const saved = savedKeys().has(it.key);
  const watching = watchingKey(it.key);
  const poster = posterUrl(it.poster_path, "w342");

  const head = el("div", { class: "d-head" },
    el("div", { class: "d-poster" },
      poster ? el("img", { src: poster, alt: "" }) : el("div", { class: "noimg", text: t("no_image") })),
    el("div", { class: "d-info" },
      el("h2", { class: "d-title", text: it.title || t("untitled") }),
      it.original_title && it.original_title !== it.title
        ? el("div", { class: "d-orig muted", text: it.original_title }) : null,
      el("div", { class: "d-meta muted", text: metaLine(it) }),
      it.rating ? el("div", { class: "d-rating" },
        el("span", { class: "star", text: `★ ${Number(it.rating).toFixed(1)}` }), " ",
        el("span", { class: "muted", text: `TMDB${it.votes ? ` (${plural("vote", it.votes)})` : ""}` })) : null,
      it.genres && it.genres.length ? el("div", { class: "muted small", text: it.genres.map(gname).join(", ") }) : null,
      it.imdb_id ? el("div", { class: "muted small", text: t("imdb_label", { id: it.imdb_id }) }) : null,
      it.tagline ? el("div", { class: "d-tagline", text: it.tagline }) : null,
    ),
  );

  const picker = tv ? buildPickerBlock(p) : null;

  const first = p.mode === "library"
    ? el("button", { class: "btn danger", type: "button", text: t("detail_remove"), onclick: () => removeItem(it) })
    : el("button", {
        class: "btn", type: "button", disabled: saved,
        text: saved ? t("detail_saved") : t("detail_save"), onclick: () => saveItem(it),
      });
  const watchLabel = tv
    ? t("picker_play", { s: p.pick.season, e: p.pick.episode })
    : t(watching ? "btn_continue" : "btn_watch");
  const watchBtn = el("button", {
    class: "btn primary", type: "button", text: watchLabel,
    onclick: () => (tv ? playItem(it, p.pick.season, p.pick.episode) : playItem(it, 0, 0)),
  });
  const actions = el("div", { class: "d-actions" }, first, watchBtn);

  const overview = el("div", { class: "d-scroll" },
    el("p", { class: "d-overview", text: it.overview || t("no_overview") }));

  host.append(el("button", { class: "d-close", type: "button", text: "✕", "aria-label": "close",
    onclick: () => paneEmpty(p) }));
  host.append(el("div", { class: "detail" }, head, picker, actions, overview));
  const newScroll = host.querySelector(".d-scroll");
  if (newScroll) newScroll.scrollTop = scrollTop;
}

function paneEmpty(p) {
  p.item = null;
  p.selKey = null;
  p.failed = false;
  p.token++;
  renderPane(p);
  markSelected(p);
}

function paneOpen(p, item) {
  p.token++;
  const tok = p.token;
  p.selKey = item.key;
  p.failed = false;
  p.item = { ...(detailCache.get(item.key) || item) };
  p.host.scrollTop = 0;
  initPick(p);
  renderPane(p);
  markSelected(p);

  if (!p.item.detailed && item.tmdb_id) {
    titleDetails(item.media_type, item.tmdb_id, lang())
      .then((d) => {
        detailCache.set(item.key, d);
        if (tok !== p.token) return;
        p.item = d;
        normalizePick(p);
        renderPane(p);
      })
      .catch(() => {
        if (tok !== p.token) return;
        p.failed = true;
        renderPane(p);
      });
  }
}
