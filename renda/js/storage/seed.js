/* ==========================================================================
   seed.js - what a brand-new Renda looks like: default categories,
   the three suggested routines and default settings.
   ========================================================================== */

(function () {
  // [name, icon, subtle colour]
  var DEFAULT_CATEGORIES = [
    ["Wellness",        "🌿", "#dfe8d8"],
    ["Physical Health", "💪", "#f0d9d2"],
    ["Hygiene",         "🫧", "#d8e6ea"],
    ["Work",            "💼", "#e4dfd3"],
    ["Learning",        "📚", "#e0dcec"],
    ["Self-Care",       "🌸", "#f2dce0"],
    ["Social",          "💬", "#f3e6cf"],
    ["Hobbies",         "🎨", "#e8dbea"],
    ["Finance",         "💰", "#e2e8d0"],
    ["Personal Growth", "🌱", "#d6e9df"]
  ];

  function create() {
    var categories = DEFAULT_CATEGORIES.map(function (c) {
      return { id: Renda.ids.make("cat"), name: c[0], icon: c[1], color: c[2], builtin: true };
    });

    // rank = energy level: higher number = more energy
    var high = { id: Renda.ids.make("routine"), name: "High Energy", rank: 3, description: "I feel strong and focused." };
    var normal = { id: Renda.ids.make("routine"), name: "Normal Energy", rank: 2, description: "A regular day." };
    var low = { id: Renda.ids.make("routine"), name: "Low Energy", rank: 1, description: "Keep it light and gentle." };

    return {
      schemaVersion: 1,
      settings: {
        onboarded: false,
        theme: "blush",
        defaultRoutineId: normal.id,
        notifications: { enabled: false, checkinEnabled: false, checkinTime: "08:00" }
      },
      categories: categories,
      routines: [high, normal, low],
      habits: [],
      completions: [],
      dayRoutine: {},   // { "2026-11-17": routineId }  the routine chosen for that day
      checkins: {},     // { "2026-11-17": { status: "done"|"dismissed", routineId } }
      notified: { date: "", keys: {} }   // which reminders already fired today
    };
  }

  Renda.seed = { create: create };
})();
