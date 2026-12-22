/* ==========================================================================
   versions.js - helpers for the "versions" of a habit.

   One underlying habit (e.g. "Workout") can have several versions that
   live in different routines:
     Low = 15-minute walk, Normal = 30-minute workout, High = gym session.
   Completion and statistics always belong to the underlying habit.

   Each version remembers which routines it belongs to, with a history,
   so changing routine assignments today never rewrites past days.
     version = { id, name, routineIds: [...current...], history: [{from, routineIds}] }
   ========================================================================== */

(function () {
  // Which routines was this version in on that date?
  function effectiveRoutineIds(version, date) {
    var ids = [];
    version.history.forEach(function (entry) {
      if (entry.from <= date) ids = entry.routineIds;
    });
    return ids;
  }

  // The versions that are in use on that date
  function activeVersions(habit, date) {
    return habit.versions.filter(function (v) {
      return effectiveRoutineIds(v, date).length > 0;
    });
  }

  // The version shown in a given routine on that date (or null)
  function versionForRoutine(habit, routineId, date) {
    for (var i = 0; i < habit.versions.length; i++) {
      if (effectiveRoutineIds(habit.versions[i], date).indexOf(routineId) !== -1) {
        return habit.versions[i];
      }
    }
    return null;
  }

  // How demanding is a version? The LOWEST energy level among its routines
  // (higher number = more energy). 0 if it is in no known routine.
  function intensity(version, date, routines) {
    var ranks = [];
    effectiveRoutineIds(version, date).forEach(function (id) {
      routines.forEach(function (r) { if (r.id === id) ranks.push(r.rank); });
    });
    return ranks.length ? Math.min.apply(null, ranks) : 0;
  }

  // The "expected" version: the one in the default routine (Normal by default).
  // If the habit has none there, the lightest version counts as expected.
  function baseline(habit, defaultRoutineId, date, routines) {
    var versions = activeVersions(habit, date);
    if (!versions.length) return null;
    var inDefault = versionForRoutine(habit, defaultRoutineId, date);
    if (inDefault) return inDefault;
    var lightest = versions[0];
    versions.forEach(function (v) {
      if (intensity(v, date, routines) < intensity(lightest, date, routines)) lightest = v;
    });
    return lightest;
  }

  // "higher", "expected" or "lighter" compared with the expected version
  function levelOf(habit, version, defaultRoutineId, date, routines) {
    var base = baseline(habit, defaultRoutineId, date, routines);
    if (!base || base.id === version.id) return "expected";
    var a = intensity(version, date, routines), b = intensity(base, date, routines);
    return a > b ? "higher" : a < b ? "lighter" : "expected";
  }

  Renda.versions = {
    effectiveRoutineIds: effectiveRoutineIds,
    activeVersions: activeVersions,
    versionForRoutine: versionForRoutine,
    intensity: intensity,
    baseline: baseline,
    levelOf: levelOf
  };
})();
