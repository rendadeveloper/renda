/* ==========================================================================
   notifications.js - browser notifications for the energy check-in and
   for individual habit reminders.

   HONEST LIMITATION: a plain website can only show these while Renda is
   open in a browser tab (or the browser is running with the tab open).
   Reliable reminders with the browser closed would need a service worker /
   installed web app, which is not built yet.

   Permission is only requested when you press a button in Settings, and
   never again after you deny it.
   ========================================================================== */

(function () {
  var D = Renda.dates;
  var timer = null;
  var WINDOW_MINUTES = 30;   // if the tab was busy, still remind within 30 min of the set time

  function supported() { return "Notification" in window; }
  function permission() { return supported() ? Notification.permission : "unsupported"; }

  function data() { return Renda.storage.getData(); }
  function prefs() { return data().settings.notifications; }

  // Ask the browser for permission. Call this only from a button click.
  // Resolves with "granted", "denied", "default" or "unsupported".
  function requestPermission() {
    if (!supported()) return Promise.resolve("unsupported");
    if (Notification.permission !== "default") return Promise.resolve(Notification.permission);   // never re-prompt
    return Promise.resolve(Notification.requestPermission());
  }

  function show(title, body, tag) {
    if (permission() !== "granted") return false;
    try {
      var n = new Notification(title, { body: body, tag: tag });
      n.onclick = function () { window.focus(); window.location.hash = "#/home"; n.close(); };
      return true;
    } catch (e) {
      return false;
    }
  }

  function minutesOf(hhmm) {
    var p = hhmm.split(":");
    return Number(p[0]) * 60 + Number(p[1]);
  }

  // Runs every 30 seconds while Renda is open
  function tick() {
    var p = prefs();
    if (!p || !p.enabled || permission() !== "granted") return;

    var now = new Date();
    var nowMinutes = now.getHours() * 60 + now.getMinutes();
    var today = D.today();

    var n = data().notified;
    if (n.date !== today) { n.date = today; n.keys = {}; }

    function due(hhmm) {
      var diff = nowMinutes - minutesOf(hhmm);
      return diff >= 0 && diff <= WINDOW_MINUTES;
    }
    function fire(key, title, body) {
      if (n.keys[key]) return;
      n.keys[key] = true;
      Renda.storage.save();
      show(title, body, key);
    }

    // Daily energy check-in
    if (p.checkinEnabled && p.checkinTime && due(p.checkinTime) && Renda.checkin.isDue()) {
      fire("checkin", "How's your energy today?", "Open Renda to pick the routine that fits your day.");
    }

    // Habit reminders: only for habits actually expected today and not done yet.
    // isExpectedOn already respects schedules, pauses, archiving and end dates.
    Renda.habits.ordered().forEach(function (habit) {
      if (!habit.reminder || !habit.reminder.enabled || !due(habit.reminder.time)) return;
      var dates = Renda.completions.datesForHabit(habit.id);
      if (dates.indexOf(today) !== -1) return;
      if (!Renda.scheduling.isExpectedOn(habit, today, dates)) return;
      fire("habit:" + habit.id, habit.name, "A gentle reminder from Renda.");
    });
  }

  function start() {
    if (timer) clearInterval(timer);
    timer = setInterval(tick, 30000);
    tick();
  }

  Renda.notifications = {
    supported: supported, permission: permission,
    requestPermission: requestPermission,
    show: show, tick: tick, start: start
  };
})();
