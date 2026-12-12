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
  $("wTitle").textContent = it.title || t("untitled");
  $("wMeta").textContent = [
    it.year,
    tv ? `S${WATCH.season} · E${WATCH.episode}` : fmtRuntime(it.runtime),
  ].filter(Boolean).join("  ·  ");
  $("wOpen").href = WATCH.url;
  $("wProvider").value = getProvider(S.settings.provider).id;
  $("wNav").hidden = !tv;
  $("wPicker").hidden = !tv;
  if (tv) renderWatchPicker();

  const player = $("player");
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
  try {
    const url = buildEmbedUrl(WATCH.item, WATCH.season, WATCH.episode, id, WATCH.position);
    updateSettings({ provider: id });
    WATCH.url = url;
  } catch (e) {
    toast(errText(e));
  }
  renderWatch();
}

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
