/* ==========================================================================
   scheduling.js - THE one place that decides "is this habit expected on
   this date?". Every screen and every statistic calls these functions;
   nothing else is allowed to work this out on its own.

   A schedule is a small object, one of:
     { type: "daily" }
     { type: "weekdays",     days: [1,3,5] }            (0 = Sunday ... 6 = Saturday)
     { type: "everyX",       interval: 3, anchor: "2026-03-01" }
     { type: "timesPerWeek", times: 4 }
     { type: "monthly",      day: 15 }                  (day 31 = last day in short months)
     { type: "custom",       everyWeeks: 2, days: [1,4], anchor: "2026-03-01" }

   Habits keep a scheduleHistory, so editing a schedule only affects days
   from the edit onward - the past is never rewritten.
   ========================================================================== */

(function () {
  var D = Renda.dates;
  var NEVER = "0000-01-01";   // "from the beginning of time"

  // Which schedule was in force on a given date?
  function scheduleOn(habit, date) {
    var chosen = habit.scheduleHistory[0].schedule;
    habit.scheduleHistory.forEach(function (entry) {
      if (entry.from <= date) chosen = entry.schedule;
    });
    return chosen;
  }

  // Is the habit "alive" on this date? (started, not ended, not paused/archived/deleted)
  function isActiveOn(habit, date) {
    if (date < habit.startDate) return false;
    if (habit.endDate && date > habit.endDate) return false;
    return inactiveKind(habit, date) === null;
  }

  // Returns "pause", "archive", "deleted" if the habit is switched off on that date, else null
  function inactiveKind(habit, date) {
    var found = null;
    habit.inactive.forEach(function (p) {
      var covers = p.from <= date && (p.to === null || date <= p.to);
      if (!covers) return;
      if (found === null || p.kind === "archive" || p.kind === "deleted") found = p.kind;
    });
    return found;
  }

  function isFlex(habit, date) {
    return scheduleOn(habit, date).type === "timesPerWeek";
  }

  // Fixed schedules: is the habit due on exactly this date?
  function isFixedDue(habit, date) {
    if (!isActiveOn(habit, date)) return false;
    var s = scheduleOn(habit, date);
    switch (s.type) {
      case "daily":
        return true;
      case "weekdays":
        return s.days.indexOf(D.weekday(date)) !== -1;
      case "everyX": {
        var diff = D.diffDays(s.anchor, date);
        return diff >= 0 && diff % s.interval === 0;
      }
      case "monthly": {
        // Day 31 in a 30-day month happens on the 30th, and so on.
        var target = Math.min(s.day, D.daysInMonth(date));
        return D.dayOfMonth(date) === target;
      }
      case "custom": {
        var weeks = Math.floor(D.diffDays(D.weekStart(s.anchor), D.weekStart(date)) / 7);
        return weeks >= 0 && weeks % s.everyWeeks === 0 && s.days.indexOf(D.weekday(date)) !== -1;
      }
      default:
        return false;   // timesPerWeek has no fixed days
    }
  }

  // For "N times per week" habits: how is this week going?
  //   done      completions so far this week
  //   target    the goal (never more than the number of days the habit is active that week)
  //   remaining how many more are needed
  //   daysLeft  active days left in the week, counting `date`
  function weekProgress(habit, date, completionDates) {
    var start = D.weekStart(date);
    var end = D.addDays(start, 6);
    var done = completionDates.filter(function (d) { return d >= start && d <= end; }).length;
    var activeDays = 0, daysLeft = 0;
    for (var i = 0; i < 7; i++) {
      var day = D.addDays(start, i);
      if (isActiveOn(habit, day)) {
        activeDays++;
        if (day >= date) daysLeft++;
      }
    }
    var times = scheduleOn(habit, date).times || 0;
    var target = Math.min(times, activeDays);
    return { done: done, target: target, remaining: Math.max(0, target - done), daysLeft: daysLeft };
  }

  // Should the habit be offered on this date?
  //  - Fixed schedules: only on their due days.
  //  - Times-per-week: every day of the week until the weekly target is met
  //    (plus the day(s) it was completed, so ticks stay visible).
  function isExpectedOn(habit, date, completionDates) {
    if (!isActiveOn(habit, date)) return false;
    if (isFlex(habit, date)) {
      var p = weekProgress(habit, date, completionDates);
      return p.done < p.target || completionDates.indexOf(date) !== -1;
    }
    return isFixedDue(habit, date);
  }

  // ---- Helpers for forms and lists ----

  var DAY_NAMES = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

  function describe(s) {
    switch (s.type) {
      case "daily": return "Every day";
      case "weekdays": return s.days.slice().sort(function (a, b) { return ((a + 6) % 7) - ((b + 6) % 7); })
        .map(function (d) { return DAY_NAMES[d]; }).join(", ");
      case "everyX": return "Every " + s.interval + " days";
      case "timesPerWeek": return s.times + (s.times === 1 ? " time" : " times") + " per week";
      case "monthly": return "Monthly, on day " + s.day;
      case "custom": return "Every " + s.everyWeeks + " weeks: " + s.days.slice()
        .sort(function (a, b) { return ((a + 6) % 7) - ((b + 6) % 7); })
        .map(function (d) { return DAY_NAMES[d]; }).join(", ");
      default: return "";
    }
  }

  // Returns an error message, or null if the schedule is fine
  function validate(s) {
    if (!s || !s.type) return "Choose a schedule.";
    var int = function (n) { return typeof n === "number" && Math.floor(n) === n; };
    switch (s.type) {
      case "daily": return null;
      case "weekdays":
        return s.days && s.days.length ? null : "Pick at least one weekday.";
      case "everyX":
        return int(s.interval) && s.interval >= 1 && s.interval <= 365 ? null : "\"Every X days\" needs a whole number from 1 to 365.";
      case "timesPerWeek":
        return int(s.times) && s.times >= 1 && s.times <= 7 ? null : "Times per week must be between 1 and 7.";
      case "monthly":
        return int(s.day) && s.day >= 1 && s.day <= 31 ? null : "Pick a day of the month from 1 to 31.";
      case "custom":
        if (!(int(s.everyWeeks) && s.everyWeeks >= 1 && s.everyWeeks <= 52)) return "\"Every N weeks\" needs a whole number from 1 to 52.";
        return s.days && s.days.length ? null : "Pick at least one weekday.";
      default: return "Unknown schedule type.";
    }
  }

  // Cleans a schedule from the form and adds the anchor date where needed
  function normalize(s, startDate) {
    switch (s.type) {
      case "weekdays": return { type: "weekdays", days: s.days.slice().sort() };
      case "everyX": return { type: "everyX", interval: s.interval, anchor: startDate };
      case "timesPerWeek": return { type: "timesPerWeek", times: s.times };
      case "monthly": return { type: "monthly", day: s.day };
      case "custom": return { type: "custom", everyWeeks: s.everyWeeks, days: s.days.slice().sort(), anchor: startDate };
      default: return { type: "daily" };
    }
  }

  Renda.scheduling = {
    NEVER: NEVER,
    scheduleOn: scheduleOn,
    isActiveOn: isActiveOn,
    inactiveKind: inactiveKind,
    isFlex: isFlex,
    isFixedDue: isFixedDue,
    weekProgress: weekProgress,
    isExpectedOn: isExpectedOn,
    describe: describe,
    validate: validate,
    normalize: normalize
  };
})();
