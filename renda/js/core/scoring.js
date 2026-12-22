/* ==========================================================================
   scoring.js - the points rules, in one place.

     - Completing the expected version, or a lighter one: 3 points.
     - Completing a higher-intensity version:             4 points (3 + 1 bonus).
     - Missed, unscheduled or paused habits: 0 points, and nothing is deducted.
     - Only one award per habit per day (enforced in completions.js).
   ========================================================================== */

(function () {
  var BASE_POINTS = 3;
  var BONUS_POINTS = 1;

  // Points for completing `version` of `habit` on `date`
  function calc(habit, version, date, routines, defaultRoutineId) {
    var level = Renda.versions.levelOf(habit, version, defaultRoutineId, date, routines);
    var bonus = level === "higher" ? BONUS_POINTS : 0;
    return { base: BASE_POINTS, bonus: bonus, total: BASE_POINTS + bonus };
  }

  // Plain-language reason, shown to the user so scoring stays transparent
  function explain(completion) {
    if (completion.bonus) {
      return BASE_POINTS + " points for completing it + " + completion.bonus + " bonus for the higher-intensity version";
    }
    return BASE_POINTS + " points for completing it";
  }

  Renda.scoring = {
    BASE_POINTS: BASE_POINTS,
    BONUS_POINTS: BONUS_POINTS,
    calc: calc,
    explain: explain
  };
})();
