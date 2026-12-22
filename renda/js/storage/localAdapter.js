/* ==========================================================================
   localAdapter.js - saves Renda's data in this browser (localStorage).
   This is the "guest" storage. An adapter is just an object with two
   functions, load() and save(data). A cloud adapter could be added later
   (only with your approval) without changing any screen.
   ========================================================================== */

(function () {
  var KEY = "renda:data";

  Renda.localAdapter = {
    // Returns the saved data object, or null if nothing is saved yet
    load: function () {
      try {
        var raw = localStorage.getItem(KEY);
        return raw ? JSON.parse(raw) : null;
      } catch (e) {
        return null;
      }
    },
    // Returns true if saved, false if the browser refused
    save: function (data) {
      try {
        localStorage.setItem(KEY, JSON.stringify(data));
        return true;
      } catch (e) {
        return false;
      }
    }
  };
})();
