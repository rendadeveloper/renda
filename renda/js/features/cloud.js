/* ==========================================================================
   cloud.js - optional accounts and sync through Supabase.

   Off unless js/config.js contains a project URL and key. When it is off,
   Renda never contacts the network and behaves as a pure guest app.

   HOW SYNC WORKS (simple on purpose)
   - One row per account holds the whole Renda data as JSON (see supabase/schema.sql).
   - Every local change is saved on this device first, then uploaded a moment
     later. If you are offline, the change waits and uploads when it can.
   - Before uploading, and whenever you come back to the tab, Renda checks whether
     the account has newer data from another device. It never overwrites
     silently: if both sides have changes, you choose which to keep.
   - Sign-in with email + password, or Google. Guest data on this device is
     offered for upload the first time you sign in.
   ========================================================================== */

(function () {
  var META_KEY = "renda:cloud";   // local sync bookkeeping (not part of your data)
  var LIB_URL = "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.45.4/dist/umd/supabase.js";
  var PUSH_DELAY = 1500;          // wait for edits to settle before uploading
  var RETRY_DELAY = 30000;        // try again after a failed upload
  var CHECK_THROTTLE = 60000;     // how often returning to the tab checks the cloud

  var client = null;
  var session = null;
  var applyingRemote = false;     // true while we copy cloud data in (so we don't echo it back)
  var reconciling = false;
  var pushTimer = null, retryTimer = null, lastCheck = 0;
  var state = { text: "", error: "", libError: "", recovery: false };
  var listeners = [];

  // ---------- small helpers ----------

  function isConfigured() {
    var c = Renda.config;
    return !!(c && c.supabaseUrl && c.supabaseAnonKey);
  }

  function readMeta() {
    try { return JSON.parse(localStorage.getItem(META_KEY) || "{}"); } catch (e) { return {}; }
  }
  function writeMeta(changes) {
    var m = Object.assign(readMeta(), changes);
    try { localStorage.setItem(META_KEY, JSON.stringify(m)); } catch (e) { /* ignore */ }
    return m;
  }

  function notify() { listeners.slice().forEach(function (fn) { fn(); }); }
  function onChange(fn) {
    listeners.push(fn);
    return function () { listeners = listeners.filter(function (x) { return x !== fn; }); };
  }
  function setStatus(text, error) { state.text = text || ""; state.error = error || ""; notify(); }

  function timeNow() {
    return new Date().toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" });
  }

  // Data that is the same on every device (the "already reminded" list stays local)
  function forCloud(data) {
    var copy = JSON.parse(JSON.stringify(data));
    delete copy.notified;
    return copy;
  }

  function isPristine(data) { return data.habits.length === 0 && data.completions.length === 0; }

  function newer(a, b) { return Date.parse(a) > Date.parse(b || 0); }

  function loadLibrary() {
    return new Promise(function (resolve, reject) {
      if (window.supabase && window.supabase.createClient) { resolve(); return; }
      var script = document.createElement("script");
      script.src = LIB_URL;
      script.onload = resolve;
      script.onerror = function () { reject(new Error("Couldn't load the sync library. Check your internet connection.")); };
      document.head.appendChild(script);
    });
  }

  // ---------- starting up ----------

  function init() {
    if (!isConfigured()) return Promise.resolve();
    return loadLibrary().then(function () {
      client = window.supabase.createClient(Renda.config.supabaseUrl, Renda.config.supabaseAnonKey, {
        auth: { flowType: "pkce", persistSession: true, autoRefreshToken: true, detectSessionInUrl: true }
      });
      client.auth.onAuthStateChange(function (event, s) {
        session = s;
        if (event === "PASSWORD_RECOVERY") {
          // The user followed the reset link in their email: take them to the new-password form
          state.recovery = true;
          window.location.hash = "#/settings";
          Renda.router.render();
        }
        if (event === "SIGNED_OUT") { state.recovery = false; setStatus("", ""); }
        else notify();
      });
      Renda.storage.afterSave = schedulePush;
      document.addEventListener("visibilitychange", function () {
        if (!document.hidden && session && Date.now() - lastCheck > CHECK_THROTTLE) reconcile();
      });
      window.addEventListener("online", function () { if (session && readMeta().dirty) pushNow(); });
      return client.auth.getSession();
    }).then(function (res) {
      session = res.data.session;
      notify();
      if (session) return reconcile();
    }).catch(function (e) {
      state.libError = e.message || "Cloud sync couldn't start.";
      notify();
    });
  }

  // ---------- talking to the database ----------

  function fetchRow() {
    return client.from("user_data").select("data, updated_at").eq("user_id", session.user.id).maybeSingle()
      .then(function (res) {
        if (res.error) throw res.error;
        return res.data;
      });
  }

  function pushNow() {
    if (!client || !session) return Promise.resolve(false);
    clearTimeout(pushTimer);
    var uid = session.user.id;
    setStatus("Syncing...", "");

    // Safety check: has another device saved something newer since we last synced?
    return fetchRow().then(function (row) {
      var meta = readMeta();
      if (row && meta.userId === uid && newer(row.updated_at, meta.lastSyncedAt)) {
        return reconcile().then(function () { return false; });
      }
      return client.from("user_data").upsert({ user_id: uid, data: forCloud(Renda.storage.getData()) })
        .select("updated_at").single().then(function (res) {
          if (res.error) throw res.error;
          writeMeta({ userId: uid, lastSyncedAt: res.data.updated_at, dirty: false });
          setStatus("Synced at " + timeNow(), "");
          return true;
        });
    }).catch(function () {
      writeMeta({ dirty: true });
      setStatus("", "Couldn't sync. Your changes are safe on this device and will upload when the connection is back.");
      clearTimeout(retryTimer);
      retryTimer = setTimeout(function () { if (session) pushNow(); }, RETRY_DELAY);
      return false;
    });
  }

  // Called after every local save
  function schedulePush() {
    if (applyingRemote || !client || !session) return;
    writeMeta({ dirty: true });
    clearTimeout(pushTimer);
    pushTimer = setTimeout(pushNow, PUSH_DELAY);
  }

  // Replace this device's data with the account's copy
  function applyCloud(row) {
    applyingRemote = true;
    var err = Renda.storage.replaceAll(row.data);
    if (!err) document.documentElement.setAttribute("data-theme", Renda.theme.getCurrent());
    applyingRemote = false;
    if (err) { setStatus("", err); return; }
    writeMeta({ userId: session.user.id, lastSyncedAt: row.updated_at, dirty: false });
    setStatus("Synced at " + timeNow(), "");
    Renda.router.render();
  }

  // Ask which copy to keep. Resolves "merge", "cloud", "local" or "later".
  function askWhichToKeep() {
    return new Promise(function (resolve) {
      var h = Renda.ui.h;
      var answered = false;
      var box = Renda.ui.openDialog("Which data should Renda keep?", function (close) {
        function pick(value) { answered = true; resolve(value); close(); }
        return h("div", null,
          h("p", { text: "This device and your account both have habits saved, and they're different. Renda won't overwrite either one without asking." }),
          h("p", { class: "hint", text: "Tip: you can download a backup from Settings before choosing." }),
          h("div", { class: "radio-list" },
            h("button", { type: "button", class: "btn btn-primary", text: "Merge both (keep everything from both)",
              onclick: function () { pick("merge"); } }),
            h("button", { type: "button", class: "btn", text: "Use my account's data (this device's habits are dropped)",
              onclick: function () { pick("cloud"); } }),
            h("button", { type: "button", class: "btn", text: "Keep this device's data (replaces the account's copy)",
              onclick: function () { pick("local"); } }),
            h("button", { type: "button", class: "btn btn-quiet", text: "Decide later (sync stays paused)",
              onclick: function () { pick("later"); } })));
      });
      box.el.addEventListener("close", function () { if (!answered) resolve("later"); });
    });
  }

  // Compare this device with the account and bring them together safely
  function reconcile() {
    if (!client || !session || reconciling) return Promise.resolve();
    reconciling = true;
    lastCheck = Date.now();
    var uid = session.user.id;
    return fetchRow().then(function (row) {
      var meta = readMeta();
      var local = Renda.storage.getData();
      var sameAccount = meta.userId === uid;

      if (!row) return pushNow();                                    // account is empty: upload this device's data

      var cloudIsNewer = !sameAccount || newer(row.updated_at, meta.lastSyncedAt);
      if (sameAccount && !cloudIsNewer) {                           // account has nothing new
        if (meta.dirty) return pushNow();
        setStatus("Synced at " + timeNow(), "");
        return null;
      }
      if (isPristine(local) || (sameAccount && !meta.dirty)) {      // nothing local to lose
        applyCloud(row);
        return null;
      }
      return askWhichToKeep().then(function (choice) {              // both sides have changes: ask
        if (choice === "cloud") applyCloud(row);
        else if (choice === "merge") {
          // Combine both, save the result here, then upload it
          var combined = Renda.merge.merge(row.data, Renda.storage.getData());
          applyCloud({ data: combined, updated_at: row.updated_at });
          writeMeta({ userId: uid, lastSyncedAt: row.updated_at, dirty: true });
          return pushNow();
        } else if (choice === "local") {
          writeMeta({ userId: uid, lastSyncedAt: row.updated_at, dirty: true });
          return pushNow();
        } else setStatus("", "Sync is paused until you choose which data to keep.");
        return null;
      });
    }).catch(function () {
      setStatus("", "Couldn't reach your account. Renda is working from this device's data.");
    }).then(function () { reconciling = false; });
  }

  // ---------- account actions (each resolves to { ok } or { error } or { message }) ----------

  function failure(res) { return { error: (res.error && res.error.message) || "Something went wrong." }; }

  function afterSignIn(res) {
    if (res.error) return failure(res);
    if (res.data && res.data.session) {
      session = res.data.session;
      notify();
      return reconcile().then(function () { return { ok: true }; });
    }
    return { message: "Almost there: check your email and open the link to confirm your account, then sign in." };
  }

  function signUp(email, password) {
    if (!client) return Promise.resolve({ error: "Sync isn't available." });
    return client.auth.signUp({ email: email, password: password }).then(afterSignIn)
      .catch(function () { return { error: "Couldn't reach the sync service." }; });
  }

  function signIn(email, password) {
    if (!client) return Promise.resolve({ error: "Sync isn't available." });
    return client.auth.signInWithPassword({ email: email, password: password }).then(afterSignIn)
      .catch(function () { return { error: "Couldn't reach the sync service." }; });
  }

  function signInWithGoogle() {
    if (!client) return Promise.resolve({ error: "Sync isn't available." });
    if (window.location.protocol === "file:") {
      return Promise.resolve({ error: "Google sign-in needs Renda to run through Live Server (an address starting with http://), not opened as a file." });
    }
    return client.auth.signInWithOAuth({
      provider: "google",
      options: { redirectTo: window.location.origin + window.location.pathname }
    }).then(function (res) { return res.error ? failure(res) : { ok: true }; })
      .catch(function () { return { error: "Couldn't reach the sync service." }; });
  }

  // Your data stays on this device after signing out
  function signOut() {
    if (!client) return Promise.resolve();
    clearTimeout(pushTimer); clearTimeout(retryTimer);
    return client.auth.signOut().then(function () { session = null; setStatus("", ""); });
  }

  // Sends a "choose a new password" email. The answer is deliberately the same
  // whether or not the address has an account.
  function resetPassword(email) {
    if (!client) return Promise.resolve({ error: "Sync isn't available." });
    if (window.location.protocol === "file:") {
      return Promise.resolve({ error: "Password reset links need Renda to run through Live Server (an address starting with http://), not opened as a file." });
    }
    return client.auth.resetPasswordForEmail(email, { redirectTo: window.location.origin + window.location.pathname })
      .then(function (res) {
        if (res.error) return failure(res);
        return { message: "If that email has an account, a reset link is on its way. Open it on this device." };
      }).catch(function () { return { error: "Couldn't reach the sync service." }; });
  }

  // For both "I followed the reset link" and "I want a new password while signed in"
  function changePassword(newPassword) {
    if (!client || !session) return Promise.resolve({ error: "You're not signed in." });
    if (!newPassword || newPassword.length < 6) return Promise.resolve({ error: "Use at least 6 characters." });
    return client.auth.updateUser({ password: newPassword }).then(function (res) {
      if (res.error) return failure(res);
      state.recovery = false;
      notify();
      return { ok: true };
    }).catch(function () { return { error: "Couldn't reach the sync service." }; });
  }

  // Permanently deletes the login AND its saved copy (needs the delete_my_account
  // function from supabase/schema.sql). Data on this device is kept.
  function deleteAccount() {
    if (!client || !session) return Promise.resolve({ error: "You're not signed in." });
    clearTimeout(pushTimer); clearTimeout(retryTimer);
    return client.rpc("delete_my_account").then(function (res) {
      if (res.error) {
        var missing = /function|schema cache|not exist/i.test(res.error.message || "");
        return { error: missing ? "Account deletion isn't set up in your Supabase project yet. Run supabase/schema.sql again." : res.error.message };
      }
      return client.auth.signOut().then(function () {
        session = null;
        writeMeta({ userId: "", lastSyncedAt: "", dirty: false });
        setStatus("", "");
        return { ok: true };
      });
    }).catch(function () { return { error: "Couldn't reach the sync service." }; });
  }

  function syncNow() { return session ? pushNow() : Promise.resolve(false); }

  // Removes this account's copy from the cloud. Data on this device is untouched.
  function deleteCloudData() {
    if (!client || !session) return Promise.resolve({ error: "You're not signed in." });
    clearTimeout(pushTimer);
    return client.from("user_data").delete().eq("user_id", session.user.id).then(function (res) {
      if (res.error) return failure(res);
      writeMeta({ lastSyncedAt: "", dirty: true });
      setStatus("Your cloud copy was removed. Changes will upload again while you stay signed in.", "");
      return { ok: true };
    }).catch(function () { return { error: "Couldn't reach the sync service." }; });
  }

  function getState() {
    return {
      configured: isConfigured(),
      ready: !!client,
      signedIn: !!session,
      email: session && session.user ? session.user.email : "",
      text: state.text,
      error: state.error,
      libError: state.libError,
      recovery: state.recovery
    };
  }

  Renda.cloud = {
    isConfigured: isConfigured, init: init, onChange: onChange, getState: getState,
    signUp: signUp, signIn: signIn, signInWithGoogle: signInWithGoogle, signOut: signOut,
    resetPassword: resetPassword, changePassword: changePassword, deleteAccount: deleteAccount,
    syncNow: syncNow, deleteCloudData: deleteCloudData
  };
})();
