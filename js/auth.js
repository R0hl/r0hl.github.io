"use strict";
/* Přihlášení: dialog, přechod host ↔ účet. S databází mluví jen přes KinotekaBackend (js/backend.js). */

const AUTH = { busy: false };

const backendOn = () => typeof KinotekaBackend === "object" && !!KinotekaBackend && !!KinotekaBackend.enabled;

/* Postranní panel a nastavení: stav účtu */
function renderAccount() {
  const on = backendOn();
  $("sideAccount").hidden = !on;
  $("setAccount").hidden = !on;
  $("dataNote").textContent = t(on && USER ? "data_note_acc" : "data_note");
  $("passForm").hidden = !USER;
  if (!on) return;
  const who = USER ? (USER.email || "").split("@")[0] : "Guest";
  $("sideAccBtn").textContent = `👤 ${who}`;
  $("accText").textContent = USER ? t("acc_user", { name: who }) : t("acc_guest");
  $("accLogin").hidden = !!USER;
  $("accLogout").hidden = !USER;
}

/* ── Dialog ─────────────────────────────────────────────── */
function authMessage(text, ok = false) {
  const n = $("authMsg");
  n.textContent = text;
  n.classList.toggle("ok", ok);
  n.hidden = !text;
}

function authErrText(e) {
  const key = "auth_err_" + ((e && e.code) || "");
  return I18N.cs[key] ? t(key) : t("auth_err_generic");
}

function openAuth() {
  if (!backendOn()) { toast(t("auth_err_not_configured")); return; }
  authMessage("");
  $("authPass").value = "";
  $("authPass").type = "password";
  $("authEmails").replaceChildren(...savedEmails().map((v) => el("option", { value: v })));
  if (!$("authDlg").open) $("authDlg").showModal();
  $("authEmail").focus();
}

function setAuthBusy(on) {
  AUTH.busy = on;
  ["authLogin", "authRegister", "authCancel"].forEach((id) => { $(id).disabled = on; });
}

async function authSubmit(mode) {
  if (AUTH.busy || !$("authForm").reportValidity()) return;
  const email = $("authEmail").value.trim();
  const pass = $("authPass").value;
  authMessage("");
  setAuthBusy(true);
  try {
    let res;
    if (mode === "register") {
      res = await KinotekaBackend.signUp(email, pass, $("authStay").checked);
      if (res.needsConfirm) { offerPasswordSave(email, pass); authMessage(t("acc_confirm_mail"), true); return; }
    } else {
      res = await KinotekaBackend.signIn(email, pass, $("authStay").checked);
    }
    rememberEmail(email);
    await offerPasswordSave(email, pass);
    $("authPass").value = "";
    $("authDlg").close();
    const r = await enterAccount(res.user);
    if (r.ok) toast(t(r.moved ? "acc_moved" : "acc_logged_in"));
  } catch (e) {
    authMessage(authErrText(e));
  } finally {
    setAuthBusy(false);
  }
}

const savedEmails = () => {
  const list = loadStore(EMAILS_KEY);
  return Array.isArray(list) ? list.filter((v) => typeof v === "string") : [];
};
const rememberEmail = (email) =>
  saveStore(EMAILS_KEY, [email, ...savedEmails().filter((v) => v !== email)].slice(0, 5));

/* Nabídne uložení hesla do správce hesel Chromu (jen na https nebo localhost). */
async function offerPasswordSave(email, password) {
  if (!window.PasswordCredential) return;
  try {
    await navigator.credentials.store(new PasswordCredential({ id: email, name: email, password }));
  } catch { /* uživatel nebo prohlížeč odmítl */ }
}

async function changePassword(e) {
  e.preventDefault();
  const btn = $("passBtn");
  btn.disabled = true;
  try {
    await KinotekaBackend.changePassword($("passOld").value, $("passNew").value);
    await offerPasswordSave(USER.email, $("passNew").value);
    $("passForm").reset();
    toast(t("pw_ok"));
  } catch (err) {
    toast(authErrText(err));
  } finally {
    btn.disabled = false;
  }
}

/* ── Přechod host → účet → host ─────────────────────────── */
function removeGuestLibrary() {
  [STORE_KEYS.watchlist, STORE_KEYS.progress].forEach((k) => {
    try { localStorage.removeItem(k); } catch { /* ignorovat */ }
  });
}

/* Načte data účtu a sloučí je s daty hosta z tohoto prohlížeče (nic se nepřepíše naslepo). */
async function enterAccount(user) {
  let cloud;
  try {
    cloud = await KinotekaBackend.load();
  } catch (e) {
    console.warn("Načtení dat z databáze selhalo:", e);
    toast(t("sync_err_load"));
    return { ok: false };
  }
  const has = isObj(cloud);
  const guest = {
    watchlist: parseWatchlist(loadStore(STORE_KEYS.watchlist)),
    progress: parseProgress(loadStore(STORE_KEYS.progress)),
  };
  const hadGuest = guest.watchlist.length > 0 || guest.progress.length > 0;
  const merged = mergeLibraries({
    watchlist: parseWatchlist(has ? cloud.watchlist : null),
    progress: parseProgress(has ? cloud.progress : null),
  }, guest);
  const langBefore = S.settings.lang;

  USER = user;
  S.settings = parseSettings(has && isObj(cloud.settings) ? cloud.settings : S.settings);
  S.watchlist = merged.watchlist;
  S.progress = merged.progress;
  LANG = uiLang(S.settings.lang);

  let moved = false;
  if (!has || hadGuest) {
    cloudDirty = true;
    if (await flushCloud() && hadGuest) {   // data hosta mažeme až po úspěšném uložení do účtu
      removeGuestLibrary();
      moved = true;
    }
  }
  afterAccountChange(S.settings.lang !== langBefore);
  return { ok: true, moved };
}

async function logout() {
  if (!USER) return;
  await flushCloud();
  await KinotekaBackend.signOut();
  USER = null;
  cloudDirty = false;
  $("passForm").reset();
  const langBefore = S.settings.lang;
  loadState();   // zpět data hosta z localStorage
  afterAccountChange(S.settings.lang !== langBefore);
  toast(t("acc_logged_out"));
}

function afterAccountChange(langChanged) {
  if (langChanged) {
    detailCache.clear();
    SEARCH.started = false;
  }
  WATCH.item = null;
  const pl = $("player");
  pl.removeAttribute("src");
  delete pl.dataset.url;
  refreshUI();
}

async function initAuth() {
  if (!backendOn()) return;
  try {
    const user = await KinotekaBackend.init();
    if (user) {
      const r = await enterAccount(user);
      if (r.ok && r.moved) toast(t("acc_moved"));
    }
  } catch (e) {
    console.warn("Obnovení přihlášení selhalo:", e);
  }
}

function bindAuthEvents() {
  $("passForm").addEventListener("submit", changePassword);
  document.querySelectorAll(".eye").forEach((b) => b.addEventListener("click", () => {
    const input = b.previousElementSibling;
    input.type = input.type === "password" ? "text" : "password";
    b.textContent = input.type === "password" ? "👁" : "🙈";
  }));
  $("sideAccBtn").addEventListener("click", () => (USER ? go("settings") : openAuth()));
  $("accLogin").addEventListener("click", openAuth);
  $("accLogout").addEventListener("click", logout);
  $("authForm").addEventListener("submit", (e) => { e.preventDefault(); authSubmit("login"); });
  $("authRegister").addEventListener("click", () => authSubmit("register"));
  $("authCancel").addEventListener("click", () => $("authDlg").close());
  document.addEventListener("visibilitychange", () => { if (!document.hidden) return;
    if (WATCH.item && WATCH.position) saveProgressNow(WATCH.finished);
    flushCloud();
  });
}
