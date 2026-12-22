/* ==========================================================================
   routines.js - energy routines (High / Normal / Low by default, but you
   can rename them and add as many more as you like).

   "rank" is the energy level: a higher number means more energy. It is
   what decides which version of a habit counts as the higher-intensity one.
   ========================================================================== */

(function () {
  function D() { return Renda.storage.getData(); }

  // Highest energy first
  function list() {
    return D().routines.slice().sort(function (a, b) {
      return b.rank - a.rank || a.name.localeCompare(b.name);
    });
  }

  function getById(id) {
    for (var i = 0; i < D().routines.length; i++) {
      if (D().routines[i].id === id) return D().routines[i];
    }
    return null;
  }

  function getDefaultId() {
    var id = D().settings.defaultRoutineId;
    if (getById(id)) return id;
    // The default was lost somehow: fall back to the middle routine
    var sorted = list();
    return sorted.length ? sorted[Math.floor((sorted.length - 1) / 2)].id : null;
  }

  function setDefault(id) {
    if (!getById(id)) return "Routine not found.";
    Renda.storage.updateSettings({ defaultRoutineId: id });
    return null;
  }

  function validateFields(name, rank, ignoreId) {
    name = (name || "").trim();
    if (!name) return "Give the routine a name.";
    if (!(Number.isInteger(rank) && rank >= 1 && rank <= 9)) return "Energy level must be a whole number from 1 to 9.";
    var clash = D().routines.some(function (r) { return r.id !== ignoreId && r.name.toLowerCase() === name.toLowerCase(); });
    if (clash) return "You already have a routine with that name.";
    return null;
  }

  // Returns { routine } or { error }
  function create(name, rank, description) {
    var err = validateFields(name, rank, null);
    if (err) return { error: err };
    var routine = { id: Renda.ids.make("routine"), name: name.trim(), rank: rank, description: (description || "").trim() };
    D().routines.push(routine);
    Renda.storage.save();
    return { routine: routine };
  }

  // changes can contain name, rank, description. Returns an error text or null.
  function update(id, changes) {
    var r = getById(id);
    if (!r) return "Routine not found.";
    var name = changes.name !== undefined ? changes.name : r.name;
    var rank = changes.rank !== undefined ? changes.rank : r.rank;
    var err = validateFields(name, rank, id);
    if (err) return err;
    r.name = name.trim();
    r.rank = rank;
    if (changes.description !== undefined) r.description = String(changes.description).trim();
    Renda.storage.save();
    return null;
  }

  // Returns an error text or null
  function remove(id) {
    if (!getById(id)) return "Routine not found.";
    if (id === getDefaultId()) return "This is your default routine. Choose another default first.";
    if (D().routines.length <= 1) return "You need at least one routine.";
    var today = Renda.dates.today();
    // Take the routine out of every habit version, from today onward
    D().habits.forEach(function (h) {
      h.versions.forEach(function (v) {
        if (v.routineIds.indexOf(id) !== -1) {
          Renda.habits.setVersionRoutines(v, v.routineIds.filter(function (x) { return x !== id; }), today);
        }
      });
    });
    D().routines = D().routines.filter(function (r) { return r.id !== id; });
    Renda.storage.save();
    return null;
  }

  // The routine active on a date: the one chosen that day, otherwise the default.
  // Because the default is used for every new day, yesterday's choice never carries over.
  function getActiveRoutineId(date) {
    var chosen = D().dayRoutine[date];
    return chosen && getById(chosen) ? chosen : getDefaultId();
  }

  function setActive(date, routineId) {
    if (!getById(routineId)) return;
    D().dayRoutine[date] = routineId;
    Renda.storage.save();
  }

  Renda.routines = {
    list: list, getById: getById,
    getDefaultId: getDefaultId, setDefault: setDefault,
    create: create, update: update, remove: remove,
    getActiveRoutineId: getActiveRoutineId, setActive: setActive
  };
})();
