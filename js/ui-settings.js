"use strict";
/* ── Nastavení ──────────────────────────────────────────── */
/* Naplní výběr serveru v nastavení i v přehrávači ze seznamu PROVIDERS (config/providers.js). */
function fillProviderOptions() {
  for (const id of ["setProvider", "wProvider"]) {
    $(id).replaceChildren(...PROVIDERS.map((p) => el("option", { value: p.id, text: p.name })));
  }
  const many = PROVIDERS.length > 1;
  $("wProviderBox").hidden = !many;   // rychlé přepínání při sledování stačí ukázat, až je z čeho vybírat
}

function renderSettings() {
  $("setLang").value = S.settings.lang;
  $("setResume").checked = !!S.settings.auto_resume;
  $("setProvider").value = getProvider(S.settings.provider).id;
}

function saveSettingsForm() {
  const before = S.settings.lang;
  updateSettings({
    lang: $("setLang").value,
    auto_resume: $("setResume").checked,
    provider: $("setProvider").value,
  });
  if (S.settings.lang !== before) {
    detailCache.clear();
    SEARCH.started = false;   // výsledky se při další návštěvě načtou v novém jazyce
  }
  refreshUI();
  toast(t("settings_saved"));
}

async function clearData() {
  if (!confirm(t(USER ? "clear_confirm_acc" : "clear_confirm"))) return;
  if (USER) {   // smaže data v účtu (přihlášení zůstane)
    const prev = snapshot();
    S.settings = parseSettings(null);
    S.watchlist = [];
    S.progress = [];
    cloudDirty = true;
    if (await flushCloud()) location.reload();
    else Object.assign(S, prev);
    return;
  }
  [...Object.values(STORE_KEYS), EMAILS_KEY].forEach((k) => {
    try { localStorage.removeItem(k); } catch { /* ignorovat */ }
  });
  location.reload();
}
