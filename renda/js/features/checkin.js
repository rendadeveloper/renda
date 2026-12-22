/* ==========================================================================
   checkin.js - the optional morning energy check-in.

   - Shown at most once per day, and only until you answer or skip it.
   - It never blocks Home and never forces a routine change.
   - Skipping leaves the default (Normal) routine active.
   ========================================================================== */

(function () {
  function data() { return Renda.storage.getData(); }

  // True if today's check-in hasn't been answered or dismissed yet
  function isDue() {
    return !data().checkins[Renda.dates.today()];
  }

  function complete(routineId) {
    data().checkins[Renda.dates.today()] = { status: "done", routineId: routineId };
    Renda.storage.save();
  }

  function dismiss() {
    data().checkins[Renda.dates.today()] = { status: "dismissed", routineId: null };
    Renda.storage.save();
  }

  Renda.checkin = { isDue: isDue, complete: complete, dismiss: dismiss };
})();
