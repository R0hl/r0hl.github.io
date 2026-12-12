"use strict";
/* ── Vyhledávání ────────────────────────────────────────── */
function updateGenreBtn() {
  const n = SEARCH.genres.size;
  $("genreBtn").textContent = n ? t("genres_btn_n", { n }) : t("genres_btn");
}

function buildGenres() {
  const host = $("genreList");
  host.replaceChildren();
  for (const g of META.genres) {
    const cb = el("input", { type: "checkbox", value: g.name });
    cb.checked = SEARCH.genres.has(g.name);
    cb.addEventListener("change", () => {
      if (cb.checked) SEARCH.genres.add(g.name);
      else SEARCH.genres.delete(g.name);
      updateGenreBtn();
      scheduleSearch();
    });
    host.append(el("label", { class: "gchk" }, cb, gname(g.name)));
  }
}

function buildRating() {
  const sel = $("rating");
  const cur = sel.value || "0";
  sel.replaceChildren(...META.ratings.map((v) =>
    el("option", { value: String(v), text: v === 0 ? t("rating_any") : `★ ${v}+` })));
  sel.value = cur;
}

function scheduleSearch() {
  clearTimeout(searchTimer);
  searchTimer = setTimeout(searchReset, 450);
}

function searchReset() {
  clearTimeout(searchTimer);
  SEARCH.token++;
  SEARCH.busy = false;
  SEARCH.items = [];
  SEARCH.page = 1;
  SEARCH.hasMore = false;
  $("more").hidden = true;
  $("notice").hidden = true;
  $("status").textContent = t("searching");
  paneEmpty(PANES.search);
  renderSearchGrid();
  searchFetch();
}

function resetFilters() {
  $("q").value = "";
  $("type").value = "movie,tv";
  $("rating").value = "0";
  SEARCH.genres.clear();
  document.querySelectorAll("#genreList input").forEach((c) => { c.checked = false; });
  updateGenreBtn();
  searchReset();
}

function statusText(unsupported, q, min) {
  const n = SEARCH.items.length;
  if (!n) return unsupported ? t("no_genre_combo") : t("no_results");
  let what;
  if (q) what = t("results_for", { q });
  else if (!SEARCH.genres.size && !min) what = t("popular");
  else what = t("by_filters");
  return `${what} · ${t("shown", { n: fmtNum(n) })}`;
}

function showNotice(e) {
  const box = $("notice");
  box.replaceChildren(el("p", { text: errText(e) }));
  box.hidden = false;
}

async function searchFetch() {
  if (SEARCH.busy) return;
  const tok = SEARCH.token;
  SEARCH.busy = true;
  $("more").disabled = true;

  const q = $("q").value.trim().slice(0, 100);
  const min = Number($("rating").value) || 0;
  const typesRaw = $("type").value.split(",").filter((x) => x === "movie" || x === "tv");
  const types = typesRaw.length ? [...new Set(typesRaw)] : ["movie", "tv"];
  const genres = [...SEARCH.genres];

  let data;
  try {
    data = await searchBatch(q, types, genres, min, SEARCH.page, lang());
  } catch (e) {
    if (tok !== SEARCH.token) return;
    SEARCH.busy = false;
    $("more").disabled = false;
    $("status").textContent = "";
    showNotice(e);
    return;
  }
  if (tok !== SEARCH.token) return;

  SEARCH.busy = false;
  $("more").disabled = false;
  const seen = new Set(SEARCH.items.map((i) => i.key));
  for (const it of data.items) {
    if (!seen.has(it.key)) {
      seen.add(it.key);
      SEARCH.items.push(it);
    }
  }
  SEARCH.page = data.next_page;
  SEARCH.hasMore = data.has_more;
  renderSearchGrid();
  $("more").hidden = !SEARCH.hasMore;
  $("status").textContent = statusText(data.unsupported, q, min);
}

function renderSearchGrid() {
  renderGrid(PANES.search.grid, SEARCH.items, PANES.search.selKey, (it) => paneOpen(PANES.search, it));
}
