/* ==========================================================================
   ids.js - creates stable, unique IDs for habits, routines, completions...
   An ID never changes once created. That is what makes it safe to link
   records together (a completion points at a habit by its ID) and, later,
   to move data between devices without creating duplicates.
   ========================================================================== */

(function () {
  // make("habit") -> "habit_3f2c9a1e-...."
  function make(prefix) {
    var unique;
    if (window.crypto && typeof window.crypto.randomUUID === "function") {
      unique = window.crypto.randomUUID();
    } else {
      // Fallback for older browsers
      unique = Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 12);
    }
    return prefix + "_" + unique;
  }

  Renda.ids = { make: make };
})();
