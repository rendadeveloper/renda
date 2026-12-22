/* ==========================================================================
   daily.js - builds the "day view": everything about one date.

   Used by Home (to draw the day) AND by Statistics (to add days up), so
   both always agree on what was expected and what was done.

   Rules:
   - A habit is expected only if it is scheduled that day, active (not paused,
     archived, ended or deleted) and part of that day's routine.
   - Habits completed that day always show and count, even if you later
     switched routine - switching never erases a completion.
   - Habits with a "times per week" target are offered every day until the
     week's target is met, but count towards the day's percentage only when
     completed (a day without one is never treated as missed).
   - Days with nothing scheduled are "none", never "missed".
   ========================================================================== */

(function () {
  function getDayView(date) {
    var routineId = Renda.routines.getActiveRoutineId(date);
    var routines = Renda.routines.list();
    var items = [];
    var done = 0, total = 0, points = 0;

    Renda.habits.all().slice().sort(function (a, b) { return a.order - b.order; }).forEach(function (habit) {
      var completion = Renda.completions.get(habit.id, date);
      var dates = Renda.completions.datesForHabit(habit.id);
      var versionInRoutine = Renda.versions.versionForRoutine(habit, routineId, date);
      var expected = !!versionInRoutine && Renda.scheduling.isExpectedOn(habit, date, dates);
      if (!completion && !expected) return;

      var version = null;
      if (completion) {
        habit.versions.forEach(function (v) { if (v.id === completion.versionId) version = v; });
      } else {
        version = versionInRoutine;
      }

      var flex = Renda.scheduling.isFlex(habit, date);
      var week = flex ? Renda.scheduling.weekProgress(habit, date, dates) : null;
      var counted = !!completion || (expected && !flex);

      if (counted) total++;
      if (completion) { done++; points += completion.points; }

      items.push({
        habit: habit,
        version: version,
        completion: completion,
        flex: flex,
        week: week,
        counted: counted,
        level: version && completion
          ? Renda.versions.levelOf(habit, version, Renda.routines.getDefaultId(), date, routines)
          : null
      });
    });

    return {
      date: date,
      routineId: routineId,
      items: items,
      done: done,
      total: total,
      points: points,
      percent: total ? Math.round((done * 100) / total) : null,
      status: statusFor(done, total)
    };
  }

  // "none" = nothing scheduled, "full", "partial", or "incomplete" (scheduled, none done yet)
  function statusFor(done, total) {
    if (total === 0) return "none";
    if (done >= total) return "full";
    if (done > 0) return "partial";
    return "incomplete";
  }

  Renda.daily = { getDayView: getDayView, statusFor: statusFor };
})();
