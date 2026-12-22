/* ==========================================================================
   completions.js - ticking habits off, undoing, and the one-per-day rule.

   A completion is stored separately from the habit:
     { id, habitId, versionId, date, timestamp, points, bonus, sourceRoutineId }
   There can only ever be ONE completion per habit per day, no matter
   how many routines the habit appears in or which routine you switch to.
   ========================================================================== */

(function () {
  var D = Renda.dates;
  var cache = { rev: -1, byDate: {}, byHabit: {} };

  // Lookup tables, rebuilt only when the data has changed
  function index() {
    if (cache.rev === Renda.storage.getRev()) return cache;
    cache = { rev: Renda.storage.getRev(), byDate: {}, byHabit: {} };
    Renda.storage.getData().completions.forEach(function (c) {
      (cache.byDate[c.date] = cache.byDate[c.date] || []).push(c);
      (cache.byHabit[c.habitId] = cache.byHabit[c.habitId] || []).push(c);
    });
    return cache;
  }

  function forDate(date) { return index().byDate[date] || []; }
  function forHabit(habitId) { return index().byHabit[habitId] || []; }

  function get(habitId, date) {
    var list = forHabit(habitId);
    for (var i = 0; i < list.length; i++) if (list[i].date === date) return list[i];
    return null;
  }

  function datesForHabit(habitId) {
    return forHabit(habitId).map(function (c) { return c.date; });
  }

  function findVersion(habit, versionId) {
    for (var i = 0; i < habit.versions.length; i++) if (habit.versions[i].id === versionId) return habit.versions[i];
    return null;
  }

  // Returns { completion } or { error }
  function complete(habitId, versionId, date, sourceRoutineId) {
    var habit = Renda.habits.getById(habitId);
    if (!habit) return { error: "Habit not found." };
    var version = findVersion(habit, versionId);
    if (!version) return { error: "Version not found." };
    if (date > D.today()) return { error: "You can't complete a habit in the future." };
    if (get(habitId, date)) return { error: "This habit is already completed for that day." };

    var points = Renda.scoring.calc(habit, version, date, Renda.routines.list(), Renda.routines.getDefaultId());
    var completion = {
      id: Renda.ids.make("done"),
      habitId: habitId,
      versionId: versionId,
      date: date,
      timestamp: D.nowIso(),
      points: points.total,
      bonus: points.bonus,
      sourceRoutineId: sourceRoutineId || null
    };
    Renda.storage.getData().completions.push(completion);
    Renda.storage.save();
    return { completion: completion };
  }

  // Un-complete a habit. Its points disappear with it, and statistics follow.
  function undo(habitId, date) {
    var data = Renda.storage.getData();
    var before = data.completions.length;
    data.completions = data.completions.filter(function (c) {
      return !(c.habitId === habitId && c.date === date);
    });
    if (data.completions.length !== before) Renda.storage.save();
  }

  // Change which version was done, keeping a single completion and re-scoring it
  function changeVersion(habitId, date, versionId) {
    var c = get(habitId, date);
    var habit = Renda.habits.getById(habitId);
    if (!c || !habit) return { error: "Completion not found." };
    var version = findVersion(habit, versionId);
    if (!version) return { error: "Version not found." };
    var points = Renda.scoring.calc(habit, version, date, Renda.routines.list(), Renda.routines.getDefaultId());
    c.versionId = versionId;
    c.points = points.total;
    c.bonus = points.bonus;
    Renda.storage.save();
    return { completion: c };
  }

  function totalCount() { return Renda.storage.getData().completions.length; }

  Renda.completions = {
    forDate: forDate, forHabit: forHabit, get: get, datesForHabit: datesForHabit,
    complete: complete, undo: undo, changeVersion: changeVersion,
    totalCount: totalCount
  };
})();
