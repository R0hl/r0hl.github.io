"use strict";
/* ═══════════════════════════════════════════════════════════════════════
 *  ★ JEDINÝ SOUBOR, KTERÝ MUSÍŠ UPRAVIT PRO NAPOJENÍ DATABÁZE ★
 *
 *  Zbytek aplikace s databází mluví jen přes objekt window.KinotekaBackend
 *  (rozhraní je dole). Dokud níže nevyplníš adresu a klíč, je přihlášení
 *  vypnuté a aplikace se chová jako dřív (vše v localStorage).
 *
 *  Tahle verze je hotová pro SUPABASE (zdarma, e-mail + heslo, bez SDK):
 *   1) Na supabase.com založ projekt.
 *   2) V SQL editoru spusť:
 *
 *      create table public.kinoteka_data (
 *        user_id    uuid primary key references auth.users(id) on delete cascade,
 *        data       jsonb not null default '{}'::jsonb,
 *        updated_at timestamptz not null default now()
 *      );
 *      alter table public.kinoteka_data enable row level security;
 *      create policy "own row" on public.kinoteka_data
 *        for all to authenticated
 *        using (auth.uid() = user_id) with check (auth.uid() = user_id);
 *
 *   3) Project Settings → API: zkopíruj "Project URL" a "anon public" klíč níže.
 *      (Anon klíč je určený pro veřejný kód; data chrání pravidlo výše.)
 *   4) Authentication → Providers → Email: pokud chceš registraci bez
 *      potvrzování e-mailem, vypni "Confirm email".
 *
 *  Chceš jinou databázi (Firebase, vlastní server…)? Přepiš funkce dole
 *  a zachovej jejich vstupy a výstupy. V index.html pak do Content-Security-Policy
 *  (connect-src) přidej adresu své databáze – pro Supabase už tam je *.supabase.co.
 * ═══════════════════════════════════════════════════════════════════════ */
(function () {
  const SUPABASE_URL = "https://vzucxsxmdqkacdbvdaci.supabase.co";        // např. "https://abcdxyz.supabase.co"
  const SUPABASE_ANON_KEY = "sb_publishable_uONux2WeQYfuwkcpMkJBvw_gjrHa7P-";   // veřejný "anon" klíč
  const TABLE = "kinoteka_data";
  const SESSION_KEY = "kinoteka.session";

  const BASE = SUPABASE_URL.trim().replace(/\/+$/, "");
  const KEY = SUPABASE_ANON_KEY.trim();
  let remember = true;  // false = relace jen do zavření prohlížeče/záložky
  let session = null;   // { access_token, refresh_token, expires_at, user: { id, email } }

  /* ── Pomocné funkce ──────────────────────────────────── */
  function fail(code, status) {
    const e = new Error(code);
    e.code = code;
    e.status = status || 0;
    return e;
  }

  function mapError(status, d) {
    const c = String((d && (d.error_code || d.code || d.error)) || "").toLowerCase();
    const m = String((d && (d.msg || d.message || d.error_description)) || "").toLowerCase();
    let code = "http";
    if (c === "invalid_credentials" || c === "invalid_grant" || m.includes("invalid login")) code = "invalid_credentials";
    else if (c === "email_not_confirmed" || m.includes("not confirmed")) code = "email_not_confirmed";
    else if (c === "same_password") code = "same_password";
    else if (c === "weak_password" || m.includes("password should")) code = "weak_password";
    else if (c === "user_already_exists" || m.includes("already registered")) code = "user_exists";
    else if (c.includes("email") || m.includes("email address") || m.includes("unable to validate email")) code = "invalid_email";
    return fail(code, status);
  }

  async function call(path, { method = "GET", body, token, headers, keepalive } = {}) {
    let r;
    try {
      r = await fetch(BASE + path, {
        method,
        keepalive,
        headers: {
          apikey: KEY,
          Authorization: "Bearer " + (token || KEY),
          "Content-Type": "application/json",
          ...headers,
        },
        body: body === undefined ? undefined : JSON.stringify(body),
      });
    } catch {
      throw fail("network");
    }
    const text = await r.text();
    let data = null;
    if (text) { try { data = JSON.parse(text); } catch { data = null; } }
    if (!r.ok) throw mapError(r.status, data);
    return data;
  }

  function readSession() {
    try {
      const temp = sessionStorage.getItem(SESSION_KEY);
      remember = !temp;
      const s = JSON.parse(temp || localStorage.getItem(SESSION_KEY));
      return s && s.access_token && s.refresh_token && s.user ? s : null;
    } catch { return null; }
  }

  function setSession(s) {
    session = s;
    try {
      localStorage.removeItem(SESSION_KEY);
      sessionStorage.removeItem(SESSION_KEY);
      if (s) (remember ? localStorage : sessionStorage).setItem(SESSION_KEY, JSON.stringify(s));
    } catch { /* ignorovat */ }
  }

  function storeSession(d) {
    setSession({
      access_token: d.access_token,
      refresh_token: d.refresh_token,
      expires_at: d.expires_at || Math.floor(Date.now() / 1000) + (d.expires_in || 3600),
      user: { id: (d.user || session.user).id, email: (d.user || session.user).email || "" },
    });
  }

  async function freshToken() {
    if (!session) throw fail("unauthorized");
    if (session.expires_at - 60 > Date.now() / 1000) return session.access_token;
    try {
      storeSession(await call("/auth/v1/token?grant_type=refresh_token",
        { method: "POST", body: { refresh_token: session.refresh_token } }));
    } catch (e) {
      if (e.status >= 400 && e.status < 500) setSession(null);   // platnost relace vypršela
      throw e;
    }
    return session.access_token;
  }

  /* ── Rozhraní pro aplikaci ───────────────────────────── */
  window.KinotekaBackend = {
    /* true = přihlášení a ukládání do databáze je zapnuté */
    get enabled() { return !!(BASE && KEY); },

    /* Při startu: obnoví uloženou relaci. Vrátí { id, email } nebo null. */
    async init() {
      session = readSession();
      if (!session) return null;
      try { await freshToken(); } catch { /* bez sítě nechá relaci být */ }
      return session ? session.user : null;
    },

    /* Registrace. Vrátí { user, needsConfirm } (needsConfirm = čeká se na potvrzení e-mailu). */
    async signUp(email, password, stay = true) {
      remember = stay;
      const d = await call("/auth/v1/signup", { method: "POST", body: { email, password } });
      if (d && d.access_token) {
        storeSession(d);
        return { user: session.user, needsConfirm: false };
      }
      if (d && Array.isArray(d.identities) && d.identities.length === 0) throw fail("user_exists");
      return { user: null, needsConfirm: true };
    },

    /* Přihlášení. Vrátí { user: { id, email } }. */
    async signIn(email, password, stay = remember) {
      remember = stay;
      storeSession(await call("/auth/v1/token?grant_type=password",
        { method: "POST", body: { email, password } }));
      return { user: session.user };
    },

    /* Změna hesla: nejdřív ověří současné přihlášením, pak nastaví nové. */
    async changePassword(oldPassword, newPassword) {
      if (!session) throw fail("unauthorized");
      await this.signIn(session.user.email, oldPassword);
      await call("/auth/v1/user", {
        method: "PUT", token: session.access_token,
        body: { password: newPassword, current_password: oldPassword },
      });
    },

    async signOut() {
      const s = session;
      setSession(null);
      if (!s) return;
      try { await call("/auth/v1/logout", { method: "POST", token: s.access_token }); } catch { /* ignorovat */ }
    },

    /* Načte data uživatele: { settings, watchlist, progress } nebo null, pokud ještě nejsou. */
    async load() {
      const token = await freshToken();
      const rows = await call(
        `/rest/v1/${TABLE}?select=data&user_id=eq.${encodeURIComponent(session.user.id)}&limit=1`, { token });
      return Array.isArray(rows) && rows[0] && rows[0].data ? rows[0].data : null;
    },

    /* Uloží data uživatele: { settings, watchlist, progress } (přepíše celý záznam). */
    async save(data) {
      const token = await freshToken();
      await call(`/rest/v1/${TABLE}?on_conflict=user_id`, {
        method: "POST",
        token,
        keepalive: JSON.stringify(data).length < 60000,   // doběhne i při zavírání stránky
        headers: { Prefer: "resolution=merge-duplicates,return=minimal" },
        body: { user_id: session.user.id, data, updated_at: new Date().toISOString() },
      });
    },
  };
})();
