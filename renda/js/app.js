/* ==========================================================================
   app.js - the starting point. Loaded last, once everything else exists.
   ========================================================================== */

(function () {
  // 1. Load saved data (or create a fresh Renda for a first visit)
  Renda.storage.init();
  Renda.storage.onError = function () {
    Renda.ui.toast("Couldn't save. Your browser may be blocking storage.");
  };

  // 2. Apply the saved theme
  Renda.theme.apply(Renda.theme.getCurrent());

  // 3. Show the first screen and start listening for navigation
  Renda.router.start();

  // 4. Optional cloud sync (does nothing unless js/config.js is filled in)
  Renda.cloud.init();

  // 5. Reminder checks (they only do anything once enabled in Settings)
  Renda.notifications.start();

  // 6. If Renda stays open past midnight, move on to the new day.
  //    Only Home and Statistics are redrawn, so nothing you're typing elsewhere is lost.
  var lastToday = Renda.dates.today();
  function checkNewDay() {
    var now = Renda.dates.today();
    if (now === lastToday) return;
    var previous = lastToday;
    lastToday = now;
    Renda.screens.home.rollover(previous);
    var route = window.location.hash.replace("#/", "");
    if (route === "" || route === "home" || route === "statistics") Renda.router.render();
  }
  setInterval(checkNewDay, 30000);
  document.addEventListener("visibilitychange", function () { if (!document.hidden) checkNewDay(); });
})();
