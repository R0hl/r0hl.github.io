"use strict";
/* ── Sledování ──────────────────────────────────────────── */
async function playItem(it, season, episode) {
  if (playing) return;
  playing = true;
  if (WATCH.item && WATCH.position) saveProgressNow(WATCH.finished);
  try {
    const d = await prepareWatch({ media_type: it.media_type, tmdb_id: it.tmdb_id, season, episode });
    Object.assign(WATCH, {
      item: d.item, season: d.season, episode: d.episode, url: d.url,
      position: d.position, duration: d.duration, lastSave: Date.now(), finished: false, ended: false,
      needsMatch: d.needsMatch, match: d.match,
    });
    go("watch");
  } catch (e) {
    toast(errText(e));
  } finally {
    playing = false;
  }
}

function renderWatchPicker() {
  const it = WATCH.item;
  const counts = pickerCounts(it);
  const { season, episode } = WATCH;
  fillPicker($("wSeasons"), $("wEps"), counts, season, episode, (s, e) => playItem(it, s, e));

  const prev = prevEpisode(counts, season, episode);
  const next = nextEpisode(counts, season, episode);
  const bp = $("wPrev");
  const bn = $("wNext");
  bp.disabled = !prev;
  bn.disabled = !next;
  bp.onclick = prev ? () => playItem(it, prev[0], prev[1]) : null;
  bn.onclick = next ? () => playItem(it, next[0], next[1]) : null;
}

function renderContinue() {
  const host = $("continueGrid");
  const rows = S.progress.filter((r) => !isDone(r));
  if (!rows.length) {
    host.replaceChildren(el("div", { class: "empty", text: t("continue_empty") }));
    return;
  }
  const saved = savedKeys();
  host.replaceChildren(...rows.map((r) => {
    const card = makeCard(r.item, { watching: true, saved: saved.has(r.item.key) });
    card.addEventListener("click", () => playItem(r.item, r.season, r.episode));
    return card;
  }));
}

function renderWatch() {
  const has = !!WATCH.item;
  $("watchHome").hidden = has;
  $("watchBody").hidden = !has;
  if (!has) {
    renderContinue();
    return;
  }
  const it = WATCH.item;
  const tv = it.media_type === "tv";
  const prov = getProvider(S.settings.provider);
  const needs = !!WATCH.needsMatch;
  $("wTitle").textContent = it.title || t("untitled");
  $("wMeta").textContent = [
    it.year,
    tv ? `S${WATCH.season} · E${WATCH.episode}` : fmtRuntime(it.runtime),
  ].filter(Boolean).join("  ·  ");
  $("wOpen").href = needs ? "" : WATCH.url;
  $("wOpen").hidden = needs;
  $("wProvider").value = prov.id;
  $("wNav").hidden = !tv;
  $("wPicker").hidden = !tv;
  $("wChangeMatch").hidden = !prov.search || needs;
  $("playerBox").hidden = needs;
  if (tv) renderWatchPicker();
  renderMatchBox();

  const player = $("player");
  if (needs) {
    clearTimeout(loadTimer);
    $("playerLoading").hidden = true;
    delete player.dataset.url;
    player.removeAttribute("src");
    return;
  }
  if (player.dataset.url !== WATCH.url) {
    player.dataset.url = WATCH.url;
    $("playerLoading").hidden = false;
    clearTimeout(loadTimer);
    loadTimer = setTimeout(() => { $("playerLoading").hidden = true; }, LOADING_TIMEOUT_MS);
    player.src = WATCH.url;
  }
}

/* Rychlé přepnutí serveru přímo při sledování (uloží se i do nastavení). */
function switchProvider(id) {
  if (!WATCH.item) return;
  let tg;
  try {
    tg = watchTarget(WATCH.item, WATCH.season, WATCH.episode, id, WATCH.position);
  } catch (e) {
    toast(errText(e));
    renderWatch();
    return;
  }
  updateSettings({ provider: id });
  Object.assign(WATCH, { url: tg.url, needsMatch: tg.needsMatch, match: tg.match });
  resetMatch();
  renderWatch();
}

/* ── Výběr titulu u serveru se hledáním ─────────────────── */
function resetMatch() {
  MATCH.token++;
  Object.assign(MATCH, { key: null, busy: false, results: null, error: "" });
}

function defaultQuery(it) {
  return it.title || it.original_title || "";
}

function renderMatchBox() {
  const host = $("wMatch");
  const it = WATCH.item;
  host.hidden = !(it && WATCH.needsMatch);
  if (host.hidden) {
    host.replaceChildren();
    return;
  }
  const prov = getProvider(S.settings.provider);
  const key = matchKey(prov.id, it.key);
  if (MATCH.key !== key) {
    matchSearch(defaultQuery(it));   // matchSearch si vykreslí sám
    return;
  }
  paintMatch(host, prov);
}

async function matchSearch(query) {
  const it = WATCH.item;
  const prov = getProvider(S.settings.provider);
  if (!it || !prov.search) return;
  const tok = ++MATCH.token;
  Object.assign(MATCH, { key: matchKey(prov.id, it.key), query, busy: true, error: "", results: null });
  renderMatchBox();
  try {
    const list = cleanMatches(await prov.search(query, it.media_type, lang()), prov.limit);
    if (tok !== MATCH.token) return;
    Object.assign(MATCH, { busy: false, results: list });
  } catch (e) {
    if (tok !== MATCH.token) return;
    console.warn("Vyhledávání na serveru selhalo:", e);
    Object.assign(MATCH, { busy: false, error: t("match_err") });
  }
  renderMatchBox();
}

function paintMatch(host, prov) {
  const input = el("input", {
    type: "search", maxlength: "100", autocomplete: "off",
    placeholder: t("match_ph"), "aria-label": t("match_ph"),
  });
  input.value = MATCH.query || "";
  const submit = () => {
    const q = input.value.trim().slice(0, 100);
    if (q) matchSearch(q);
  };
  input.addEventListener("keydown", (e) => { if (e.key === "Enter") submit(); });

  const body = [];
  if (MATCH.busy) body.push(el("p", { class: "muted", text: t("searching") }));
  else if (MATCH.error) body.push(el("p", { class: "auth-msg", text: MATCH.error }));
  else if (MATCH.results && !MATCH.results.length) body.push(el("p", { class: "muted", text: t("match_none") }));
  else if (MATCH.results) body.push(el("div", { class: "match-list" }, ...MATCH.results.map(matchButton)));

  host.replaceChildren(
    el("div", { class: "match-title", text: t("match_title", { server: prov.name }) }),
    el("p", { class: "muted small", text: t("match_hint") }),
    el("div", { class: "match-search"},
      input,
      el("button", { class: "btn primary", type: "button", text: t("match_search"), onclick: submit })),
    ...body,
  );
}

function matchButton(m) {
  const img = m.poster
    ? el("img", { src: m.poster, alt: "", loading: "lazy", decoding: "async", referrerpolicy: "no-referrer" })
    : el("div", { class: "noimg", text: t("no_image") });
  return el("button", {
    class: "card", type: "button", title: m.title || "", onclick: () => chooseMatch(m),
  },
    el("div", { class: "poster" }, img),
    el("div", { class: "ctitle", text: m.title || t("untitled") }),
    el("div", { class: "cyear", text: [m.year, m.subtitle].filter(Boolean).join(" · ") || "—" }));
}

function chooseMatch(m) {
  const it = WATCH.item;
  if (!it) return;
  const prov = getProvider(S.settings.provider);
  try {
    WATCH.url = buildEmbedUrl(it, WATCH.season, WATCH.episode, prov.id, WATCH.position, m.id);
  } catch (e) {
    toast(errText(e));
    return;
  }
  setMatch(prov.id, it.key, m);
  Object.assign(WATCH, { match: m, needsMatch: false });
  resetMatch();
  renderWatch();
}

function changeMatch() {
  const it = WATCH.item;
  if (!it) return;
  const prov = getProvider(S.settings.provider);
  clearMatch(prov.id, it.key);
  Object.assign(WATCH, { match: null, needsMatch: true, url: "" });
  resetMatch();
  renderWatch();
}

/* ── Přehrávač a průběh ─────────────────────────────────── */
function parsePlayerMessage(raw) {
  let d = raw;
  if (typeof d === "string") {
    try { d = JSON.parse(d); } catch { return null; }
  }
  if (!d || typeof d !== "object") return null;
  const objs = [d, d.data, d.payload].filter((o) => o && typeof o === "object");
  const out = { position: undefined, duration: undefined, finished: false, ended: false };
  for (const o of objs) {
    if (out.position === undefined) {
      for (const k of ["currentTime", "position", "time"]) {
        if (isNum(o[k])) { out.position = o[k]; break; }
      }
    }
    if (out.duration === undefined && isNum(o.duration)) out.duration = o.duration;
    const ev = String(o.event ?? "").toLowerCase();
    if (ev === "ended" || ev === "complete" || o.ended === true || o.finished === true) out.finished = out.ended = true;
  }
  if (out.position === undefined && !out.finished) return null;
  if (out.duration && out.position >= out.duration - 2) out.ended = out.finished = true;
  if (out.position !== undefined && out.duration && out.position / out.duration >= DONE_RATIO) {
    out.finished = true;
  }
  return out;
}

function onPlayerMessage(e) {
  const player = $("player");
  if (!WATCH.item || !player.contentWindow || e.source !== player.contentWindow) return;
  let origin;
  try { origin = new URL(player.src).origin; } catch { return; }
  if (e.origin !== origin) return;

  if (localStorage.getItem("kinoteka.debug")) console.log("player:", e.data);
  const info = parsePlayerMessage(e.data);
  if (!info) return;
  if (info.position !== undefined) WATCH.position = Math.max(0, info.position);
  if (info.duration !== undefined) WATCH.duration = Math.max(0, info.duration);
  const newlyDone = info.finished && !WATCH.finished;
  WATCH.finished = info.finished;
  if (newlyDone || info.ended || Date.now() - WATCH.lastSave > PROGRESS_SAVE_MS) saveProgressNow(info.finished);
  if (info.ended && !WATCH.ended) {
    WATCH.ended = true;
    playNextInSeason();
  }
}

/* Po dokoukání pustí další díl, ale jen v rámci stejné série. */
function playNextInSeason() {
  const { item, season, episode } = WATCH;
  if (item.media_type !== "tv" || $("view-watch").hidden) return;
  if (episode < (episodeCounts(item).get(season) || 0)) playItem(item, season, episode + 1);
}

function saveProgressNow(finished) {
  const w = WATCH;
  if (!w.item) return;
  w.lastSave = Date.now();
  try {
    updateProgress({
      key: w.item.key, season: w.season, episode: w.episode,
      position: w.position, duration: w.duration, finished: !!finished,
    });
  } catch {
    /* záznam už neexistuje – nic neukládáme */
  }
}