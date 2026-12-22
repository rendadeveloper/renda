/* ==========================================================================
   habits.js - create, edit, reorder, pause, resume, archive and delete habits.

   A habit looks like:
     { id, name, categoryId, startDate, endDate, relationship,
       reminder: { enabled, time } | null, order,
       scheduleHistory: [ { from, schedule } ],        (editing never rewrites the past)
       inactive: [ { kind: "pause"|"archive"|"deleted", from, to } ],
       deleted: false,
       versions: [ { id, name, routineIds, history } ] }

   relationship:
     "independent"  one version, one routine
     "shared"       the same version in several routines
     "transformed"  a different version in each routine, all linked to this one habit
   ========================================================================== */

(function () {
  var D = Renda.dates;

  function data() { return Renda.storage.getData(); }

  // ---------- Reading ----------

  function all() { return data().habits; }

  function getById(id) {
    for (var i = 0; i < data().habits.length; i++) {
      if (data().habits[i].id === id) return data().habits[i];
    }
    return null;
  }

  // Habits that haven't been deleted, in the user's order
  function ordered() {
    return data().habits.filter(function (h) { return !h.deleted; })
      .sort(function (a, b) { return a.order - b.order; });
  }

  // "active", "paused", "archived", "upcoming", "ended" or "deleted" on a date
  function statusOn(habit, date) {
    if (habit.deleted) return "deleted";
    var kind = Renda.scheduling.inactiveKind(habit, date);
    if (kind === "archive") return "archived";
    if (kind === "pause") return "paused";
    if (date < habit.startDate) return "upcoming";
    if (habit.endDate && date > habit.endDate) return "ended";
    return "active";
  }

  function currentSchedule(habit) {
    return habit.scheduleHistory[habit.scheduleHistory.length - 1].schedule;
  }

  // ---------- Validation ----------

  // Returns an error text, or null if the spec is fine
  function validate(spec) {
    if (!spec.name || !spec.name.trim()) return "Give the habit a name.";
    if (!Renda.categories.getById(spec.categoryId)) return "Choose a category.";
    if (!D.isValid(spec.startDate)) return "Choose a valid start date.";
    if (spec.endDate && !D.isValid(spec.endDate)) return "The end date isn't valid.";
    if (spec.endDate && spec.endDate < spec.startDate) return "The end date must be on or after the start date.";
    var schedErr = Renda.scheduling.validate(spec.schedule);
    if (schedErr) return schedErr;
    if (spec.reminder && spec.reminder.enabled && !/^\d{2}:\d{2}$/.test(spec.reminder.time || "")) {
      return "Choose a reminder time.";
    }

    var versions = spec.versions || [];
    if (!versions.length) return "Choose at least one routine for this habit.";
    var seen = {};
    for (var i = 0; i < versions.length; i++) {
      var v = versions[i];
      if (!v.name || !v.name.trim()) return "Every version needs a name.";
      if (!v.routineIds || !v.routineIds.length) return "Every version must belong to a routine.";
      for (var j = 0; j < v.routineIds.length; j++) {
        if (!Renda.routines.getById(v.routineIds[j])) return "A selected routine no longer exists.";
        if (seen[v.routineIds[j]]) return "A routine can only have one version of a habit.";
        seen[v.routineIds[j]] = true;
      }
    }
    if (spec.relationship === "independent" && (versions.length !== 1 || versions[0].routineIds.length !== 1)) {
      return "An independent habit belongs to exactly one routine.";
    }
    if (spec.relationship === "shared" && (versions.length !== 1 || versions[0].routineIds.length < 2)) {
      return "A shared habit needs at least two routines. Choose \"Independent\" for just one.";
    }
    if (spec.relationship === "transformed" && versions.length < 2) {
      return "A transformed habit needs a version in at least two routines.";
    }
    if (["independent", "shared", "transformed"].indexOf(spec.relationship) === -1) return "Choose how the habit relates to routines.";
    return null;
  }

  // ---------- Versions ----------

  function makeVersion(name, routineIds, from) {
    return {
      id: Renda.ids.make("ver"),
      name: name.trim(),
      routineIds: routineIds.slice(),
      history: [{ from: from, routineIds: routineIds.slice() }]
    };
  }

  // Change which routines a version is in, from `from` onward (past stays as it was)
  function setVersionRoutines(version, routineIds, from) {
    if (JSON.stringify(version.routineIds) === JSON.stringify(routineIds)) return;
    var last = version.history[version.history.length - 1];
    if (last.from === from) last.routineIds = routineIds.slice();
    else version.history.push({ from: from, routineIds: routineIds.slice() });
    version.routineIds = routineIds.slice();
  }

  // ---------- Create / edit ----------

  // Returns { habit } or { error }
  function create(spec) {
    var err = validate(spec);
    if (err) return { error: err };

    var maxOrder = 0;
    data().habits.forEach(function (h) { if (h.order > maxOrder) maxOrder = h.order; });

    var habit = {
      id: Renda.ids.make("habit"),
      name: spec.name.trim(),
      categoryId: spec.categoryId,
      startDate: spec.startDate,
      endDate: spec.endDate || null,
      relationship: spec.relationship,
      reminder: spec.reminder && spec.reminder.enabled ? { enabled: true, time: spec.reminder.time } : null,
      order: maxOrder + 1,
      createdAt: D.nowIso(),
      scheduleHistory: [{ from: Renda.scheduling.NEVER, schedule: Renda.scheduling.normalize(spec.schedule, spec.startDate) }],
      inactive: [],
      deleted: false,
      versions: spec.versions.map(function (v) { return makeVersion(v.name, v.routineIds, spec.startDate); })
    };
    data().habits.push(habit);
    Renda.storage.save();
    return { habit: habit };
  }

  // Edit a habit. Schedule and routine changes take effect from TODAY, so
  // past days and completions are left exactly as they were.
  // spec.versions entries may carry an `id` to keep an existing version.
  function update(id, spec) {
    var h = getById(id);
    if (!h || h.deleted) return { error: "Habit not found." };
    var err = validate(spec);
    if (err) return { error: err };
    var today = D.today();

    h.name = spec.name.trim();
    h.categoryId = spec.categoryId;
    h.startDate = spec.startDate;
    h.endDate = spec.endDate || null;
    h.relationship = spec.relationship;
    h.reminder = spec.reminder && spec.reminder.enabled ? { enabled: true, time: spec.reminder.time } : null;

    // Schedule: add a new entry effective today if it changed
    var newSchedule = Renda.scheduling.normalize(spec.schedule, spec.startDate);
    if (JSON.stringify(currentSchedule(h)) !== JSON.stringify(newSchedule)) {
      var last = h.scheduleHistory[h.scheduleHistory.length - 1];
      if (last.from === today) last.schedule = newSchedule;
      else h.scheduleHistory.push({ from: today, schedule: newSchedule });
    }

    // Versions: update kept ones, add new ones, retire removed ones
    var kept = {};
    spec.versions.forEach(function (sv) {
      var existing = null;
      if (sv.id) {
        h.versions.forEach(function (v) { if (v.id === sv.id) existing = v; });
      }
      if (existing) {
        existing.name = sv.name.trim();
        setVersionRoutines(existing, sv.routineIds, today);
        kept[existing.id] = true;
      } else {
        var created = makeVersion(sv.name, sv.routineIds, today);
        h.versions.push(created);
        kept[created.id] = true;
      }
    });
    h.versions.forEach(function (v) {
      if (!kept[v.id] && v.routineIds.length) setVersionRoutines(v, [], today);
    });

    Renda.storage.save();
    return { habit: h };
  }

  // ---------- Pause / resume ----------

  // to = null means "until I resume". Returns an error text or null.
  function pause(id, from, to) {
    var h = getById(id);
    if (!h) return "Habit not found.";
    from = from || D.today();
    if (!D.isValid(from) || (to && !D.isValid(to))) return "Choose valid dates.";
    if (to && to < from) return "The end date must be on or after the start date.";
    h.inactive.push({ kind: "pause", from: from, to: to || null });
    Renda.storage.save();
    return null;
  }

  // Ends any current or upcoming pause. History before today is untouched.
  function resume(id) {
    var h = getById(id);
    if (!h) return;
    var today = D.today();
    var yesterday = D.addDays(today, -1);
    h.inactive = h.inactive.filter(function (p) {
      if (p.kind !== "pause") return true;
      if (p.to !== null && p.to < today) return true;       // an old pause: keep it
      if (p.from >= today) return false;                      // not started yet: drop it
      p.to = yesterday;                                       // running now: end it yesterday
      return true;
    });
    Renda.storage.save();
  }

  // ---------- Archive / delete ----------

  function archive(id) {
    var h = getById(id);
    if (!h) return;
    var already = h.inactive.some(function (p) { return p.kind === "archive" && p.to === null; });
    if (!already) h.inactive.push({ kind: "archive", from: D.today(), to: null });
    Renda.storage.save();
  }

  function unarchive(id) {
    var h = getById(id);
    if (!h) return;
    var today = D.today();
    var yesterday = D.addDays(today, -1);
    h.inactive = h.inactive.filter(function (p) {
      if (p.kind !== "archive" || p.to !== null) return true;
      if (p.from >= today) return false;
      p.to = yesterday;
      return true;
    });
    Renda.storage.save();
  }

  // Soft delete: the habit disappears from the app, but its past completions
  // stay in your history and statistics.
  function softDelete(id) {
    var h = getById(id);
    if (!h) return;
    h.deleted = true;
    h.inactive.push({ kind: "deleted", from: D.today(), to: null });
    Renda.storage.save();
  }

  // ---------- Reorder ----------

  // direction: -1 = up, +1 = down. Moves within habits that have the same status today.
  function reorder(id, direction) {
    var today = D.today();
    var h = getById(id);
    if (!h) return;
    var group = ordered().filter(function (x) { return statusOn(x, today) === statusOn(h, today); });
    var index = group.indexOf(h);
    var other = group[index + direction];
    if (!other) return;
    var tmp = h.order; h.order = other.order; other.order = tmp;
    Renda.storage.save();
  }

  // ---------- Text for lists ----------

  function routineNames(ids) {
    return ids.map(function (id) {
      var r = Renda.routines.getById(id);
      return r ? r.name : "(removed routine)";
    });
  }

  function describeRelationship(habit) {
    var versions = habit.versions.filter(function (v) { return v.routineIds.length > 0; });
    if (!versions.length) return "Not in any routine";
    var names = [];
    versions.forEach(function (v) { names = names.concat(routineNames(v.routineIds)); });
    var label = habit.relationship === "transformed" ? "Different version in: "
      : habit.relationship === "shared" ? "Shared across: " : "Only in: ";
    return label + names.join(", ");
  }

  Renda.habits = {
    all: all, getById: getById, ordered: ordered,
    statusOn: statusOn, currentSchedule: currentSchedule,
    validate: validate,
    create: create, update: update,
    pause: pause, resume: resume,
    archive: archive, unarchive: unarchive, softDelete: softDelete,
    reorder: reorder,
    setVersionRoutines: setVersionRoutines,
    describeRelationship: describeRelationship
  };
})();
