/* ==========================================================================
   storage.js - the data layer the rest of the app talks to.

   Screens and features never touch localStorage directly. They use:
     Renda.storage.getData()   the whole data object (kept in memory)
     Renda.storage.save()      write it to the active adapter
   The adapter (localAdapter.js) decides WHERE it is stored. If a cloud
   adapter is ever added, only this layer changes.
   ========================================================================== */

(function () {
  var adapter = null;
  var data = null;
  var rev = 0;   // goes up on every save, so caches know when to refresh

  // Make sure older/partial data has every expected part
  function ensureShape() {
    var fresh = Renda.seed.create();
    Object.keys(fresh).forEach(function (key) {
      if (data[key] === undefined) data[key] = fresh[key];
    });
    Object.keys(fresh.settings).forEach(function (key) {
      if (data.settings[key] === undefined) data.settings[key] = fresh.settings[key];
    });
    if (!data.settings.notifications) data.settings.notifications = fresh.settings.notifications;
  }

  // Call once at start-up. Pass another adapter for tests.
  function init(customAdapter) {
    adapter = customAdapter || Renda.localAdapter;
    var loaded = adapter.load();
    data = loaded || Renda.seed.create();
    ensureShape();
    if (!loaded) adapter.save(data);
    rev++;
  }

  function getData() { return data; }
  function getRev() { return rev; }

  function save() {
    rev++;
    var ok = adapter.save(data);
    if (!ok && typeof Renda.storage.onError === "function") Renda.storage.onError();
    if (typeof Renda.storage.afterSave === "function") Renda.storage.afterSave();   // cloud.js listens here
    return ok;
  }

  // Start over with a fresh, empty Renda
  function reset() {
    data = Renda.seed.create();
    save();
  }

  // Replace everything (used by "Import backup"). Returns an error text or null.
  function replaceAll(newData) {
    if (!newData || typeof newData !== "object" ||
        !Array.isArray(newData.habits) || !Array.isArray(newData.routines) ||
        !Array.isArray(newData.completions) || !Array.isArray(newData.categories) ||
        !newData.settings) {
      return "This file doesn't look like a Renda backup.";
    }
    data = newData;
    ensureShape();
    save();
    return null;
  }

  // Settings shortcuts
  function getSettings() { return data.settings; }
  function updateSettings(changes) {
    Object.keys(changes).forEach(function (k) { data.settings[k] = changes[k]; });
    return save();
  }

  Renda.storage = {
    init: init,
    getData: getData,
    getRev: getRev,
    save: save,
    reset: reset,
    replaceAll: replaceAll,
    getSettings: getSettings,
    updateSettings: updateSettings,
    onError: null,    // app.js sets this to show a message if saving fails
    afterSave: null   // cloud.js sets this so changes can be uploaded when you're signed in
  };
})();
