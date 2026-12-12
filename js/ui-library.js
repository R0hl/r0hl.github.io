"use strict";
/* ── Můj seznam ─────────────────────────────────────────── */
function libItems() {
  const saved = new Map(S.watchlist.map((i) => [i.key, i]));
  const out = [];
  const seen = new Set();
  for (const r of S.progress) {
    if (isDone(r)) continue;
    out.push({ ...r.item, _watching: true });
    seen.add(r.item.key);
  }
  for (const [key, it] of saved) {
    if (!seen.has(key)) out.push({ ...it, _watching: false });
  }
  return out;
}

function renderLibrary() {
  const all = libItems();
  const mode = $("libMode").value;
  const needle = $("libFilter").value.trim().toLowerCase();
  const shown = all.filter((i) =>
    (mode === "all" || (mode === "want" && !i._watching) || (mode === "watching" && i._watching)) &&
    (!needle || (i.title || "").toLowerCase().includes(needle) ||
      (i.original_title || "").toLowerCase().includes(needle)));

  $("libTitle").textContent = all.length ? t("lib_title_n", { n: all.length }) : t("lib_title");
  const empty = $("libEmpty");
  if (!all.length) empty.textContent = t("lib_empty");
  else if (!shown.length) empty.textContent = t("lib_no_match");
  const showEmpty = !shown.length;
  empty.hidden = !showEmpty;
  $("libGrid").hidden = showEmpty;

  renderGrid(PANES.list.grid, shown, PANES.list.selKey, (it) => paneOpen(PANES.list, it));
  if (PANES.list.selKey && !all.some((i) => i.key === PANES.list.selKey)) paneEmpty(PANES.list);
}

function saveItem(it) {
  try {
    addToWatchlist(it);
    toast(t("saved_toast"));
    renderPane(PANES.search);
    renderSearchGrid();
  } catch (e) {
    toast(errText(e));
  }
}

function removeItem(it) {
  removeFromLibrary(it.key);
  toast(t("removed_toast"));
  paneEmpty(PANES.list);
  renderLibrary();
}
