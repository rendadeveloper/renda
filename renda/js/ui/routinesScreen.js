/* ==========================================================================
   routinesScreen.js - manage your routines and your habits.

   Routines: rename, change energy level, set the default, add, delete.
   Habits:   edit, reorder, pause, resume, archive, restore, delete.
   Nothing here rewrites history: pausing, archiving and deleting only
   affect days from today onward.
   ========================================================================== */

(function () {
  var h = Renda.ui.h;
  var D = Renda.dates;
  var focusKey = null;   // remembers which button to re-focus after the screen redraws

  function render(container) { draw(container); }

  function draw(container) {
    container.innerHTML = "";
    var redraw = function () { draw(container); };
    container.appendChild(h("h1", { text: "Routines" }));
    container.appendChild(h("p", { class: "page-intro", text: "Routines match your energy. A habit can live in one routine or several." }));
    container.appendChild(routinesSection(redraw));
    container.appendChild(habitsSection(redraw));
    if (focusKey) {
      var el = container.querySelector('[data-focus="' + focusKey + '"]');
      // If that arrow is now disabled (the habit reached the top or bottom), use the other arrow
      if (el && el.disabled) {
        var other = focusKey.indexOf("up-") === 0 ? "down-" + focusKey.slice(3) : "up-" + focusKey.slice(5);
        el = container.querySelector('[data-focus="' + other + '"]') || el;
      }
      if (el && !el.disabled) el.focus();
      focusKey = null;
    }
  }

  // ======================= Routines =======================

  function routinesSection(redraw) {
    var defaultId = Renda.routines.getDefaultId();
    var section = h("section", { class: "section", "aria-labelledby": "routines-title" });
    section.appendChild(h("div", { class: "section-head" },
      h("h2", { id: "routines-title", text: "Your routines" }),
      h("button", { type: "button", class: "btn btn-primary", text: "+ Add routine",
        onclick: function () { routineDialog(null, redraw); } })));

    var list = h("ul", { class: "plain-list" });
    Renda.routines.list().forEach(function (r) {
      var isDefault = r.id === defaultId;
      list.appendChild(h("li", { class: "card manage-card" },
        h("div", { class: "manage-main" },
          h("div", { class: "manage-title" }, h("strong", { text: r.name }),
            isDefault ? h("span", { class: "badge", text: "Default" }) : null),
          h("p", { class: "hint", text: "Energy level " + r.rank + (r.description ? " · " + r.description : "") })),
        h("div", { class: "manage-actions" },
          h("button", { type: "button", class: "btn btn-quiet", text: "Edit", "aria-label": "Edit " + r.name,
            onclick: function () { routineDialog(r, redraw); } }),
          isDefault ? null : h("button", { type: "button", class: "btn btn-quiet", text: "Make default", "aria-label": "Make " + r.name + " the default",
            onclick: function () { Renda.routines.setDefault(r.id); Renda.ui.toast(r.name + " is now your default"); redraw(); } }),
          isDefault ? null : h("button", { type: "button", class: "btn btn-quiet", text: "Delete", "aria-label": "Delete " + r.name,
            onclick: function () {
              Renda.ui.confirm("Delete \"" + r.name + "\"? Habits in it stay, but will no longer appear in this routine from today on. Past days are not changed.",
                { title: "Delete routine", confirmText: "Delete", danger: true }).then(function (yes) {
                if (!yes) return;
                var err = Renda.routines.remove(r.id);
                if (err) Renda.ui.toast(err); else Renda.ui.toast("Routine deleted");
                redraw();
              });
            } }))));
    });
    section.appendChild(list);
    section.appendChild(h("p", { class: "hint", text: "The default routine is used at the start of every new day. A higher energy level number means more energy, and decides which version of a habit counts as the higher-intensity one." }));
    return section;
  }

  function routineDialog(routine, redraw) {
    Renda.ui.openDialog(routine ? "Edit routine" : "New routine", function (close) {
      var error = h("p", { class: "form-error", role: "alert", hidden: true, tabindex: "-1" });
      var name = h("input", { type: "text", id: "rt-name", maxlength: "30", value: routine ? routine.name : "" });
      var rank = h("input", { type: "number", id: "rt-rank", min: "1", max: "9", step: "1", value: routine ? routine.rank : 2 });
      var desc = h("input", { type: "text", id: "rt-desc", maxlength: "80", value: routine ? routine.description : "" });

      function save() {
        var rankValue = Number(rank.value);
        var message = null;
        if (routine) {
          message = Renda.routines.update(routine.id, { name: name.value, rank: rankValue, description: desc.value });
        } else {
          var result = Renda.routines.create(name.value, rankValue, desc.value);
          message = result.error || null;
        }
        if (message) { error.textContent = message; error.hidden = false; error.focus(); return; }
        close();
        Renda.ui.toast(routine ? "Routine updated" : "Routine added");
        redraw();
      }

      return h("form", { class: "form", novalidate: true, onsubmit: function (e) { e.preventDefault(); save(); } },
        error,
        h("div", { class: "field" }, h("label", { for: "rt-name", text: "Name" }), name),
        h("div", { class: "field" }, h("label", { for: "rt-rank", text: "Energy level (1 = lowest, 9 = highest)" }), rank),
        h("div", { class: "field" }, h("label", { for: "rt-desc", text: "Short description (optional)" }), desc),
        h("div", { class: "btn-row" },
          h("button", { type: "button", class: "btn", text: "Cancel", onclick: close }),
          h("button", { type: "submit", class: "btn btn-primary", text: "Save" })));
    });
  }

  // ======================= Habits =======================

  function habitsSection(redraw) {
    var today = D.today();
    var section = h("section", { class: "section", "aria-labelledby": "habits-title" });
    section.appendChild(h("div", { class: "section-head" },
      h("h2", { id: "habits-title", text: "Your habits" }),
      h("button", { type: "button", class: "btn btn-primary", text: "+ Add habit",
        onclick: function () { Renda.ui.habitForm.open({ date: today, onSaved: redraw }); } })));

    var all = Renda.habits.ordered();
    if (!all.length) {
      section.appendChild(h("div", { class: "coming-soon" }, h("strong", { text: "No habits yet." }), " Add your first one to get started."));
      return section;
    }

    var groups = [
      { title: "Active", test: function (s) { return s === "active" || s === "upcoming" || s === "ended"; } },
      { title: "Paused", test: function (s) { return s === "paused"; } },
      { title: "Archived", test: function (s) { return s === "archived"; } }
    ];
    groups.forEach(function (g) {
      var members = all.filter(function (hb) { return g.test(Renda.habits.statusOn(hb, today)); });
      if (!members.length) return;
      section.appendChild(h("h3", { class: "group-title", text: g.title + " (" + members.length + ")" }));
      var list = h("ul", { class: "plain-list" });
      members.forEach(function (habit, index) {
        list.appendChild(habitItem(habit, index, members.length, redraw));
      });
      section.appendChild(list);
    });
    return section;
  }

  function pauseNotes(habit, today) {
    return habit.inactive.filter(function (p) {
      return p.kind === "pause" && (p.to === null || p.to >= today);
    }).map(function (p) {
      return "Pause: " + (p.from > today ? "from " + D.formatShort(p.from) : "since " + D.formatShort(p.from)) +
        (p.to ? " until " + D.formatShort(p.to) : ", until you resume");
    });
  }

  function habitItem(habit, index, count, redraw) {
    var today = D.today();
    var status = Renda.habits.statusOn(habit, today);
    var pauses = pauseNotes(habit, today);
    var notes = [Renda.scheduling.describe(Renda.habits.currentSchedule(habit)), Renda.habits.describeRelationship(habit)];
    if (status === "upcoming") notes.push("Starts " + D.formatShort(habit.startDate));
    if (status === "ended") notes.push("Ended " + D.formatShort(habit.endDate));
    notes = notes.concat(pauses);

    function move(direction) {
      Renda.habits.reorder(habit.id, direction);
      focusKey = (direction < 0 ? "up-" : "down-") + habit.id;
      redraw();
    }

    var actions = h("div", { class: "manage-actions" });
    actions.appendChild(h("button", { type: "button", class: "btn btn-quiet", text: "↑", disabled: index === 0,
      "aria-label": "Move " + habit.name + " up", "data-focus": "up-" + habit.id, onclick: function () { move(-1); } }));
    actions.appendChild(h("button", { type: "button", class: "btn btn-quiet", text: "↓", disabled: index === count - 1,
      "aria-label": "Move " + habit.name + " down", "data-focus": "down-" + habit.id, onclick: function () { move(1); } }));
    actions.appendChild(h("button", { type: "button", class: "btn btn-quiet", text: "Edit", "aria-label": "Edit " + habit.name,
      onclick: function () { Renda.ui.habitForm.open({ habitId: habit.id, onSaved: redraw }); } }));

    if (status === "archived") {
      actions.appendChild(h("button", { type: "button", class: "btn btn-quiet", text: "Restore", "aria-label": "Restore " + habit.name,
        onclick: function () { Renda.habits.unarchive(habit.id); Renda.ui.toast("Habit restored"); redraw(); } }));
    } else {
      if (status === "paused" || pauses.length) {
        actions.appendChild(h("button", { type: "button", class: "btn btn-quiet", text: status === "paused" ? "Resume" : "Cancel pause",
          "aria-label": (status === "paused" ? "Resume " : "Cancel the pause of ") + habit.name,
          onclick: function () { Renda.habits.resume(habit.id); Renda.ui.toast(status === "paused" ? "Habit resumed" : "Pause cancelled"); redraw(); } }));
      }
      if (status !== "paused") {
        actions.appendChild(h("button", { type: "button", class: "btn btn-quiet", text: "Pause", "aria-label": "Pause " + habit.name,
          onclick: function () { pauseDialog(habit, redraw); } }));
      }
      actions.appendChild(h("button", { type: "button", class: "btn btn-quiet", text: "Archive", "aria-label": "Archive " + habit.name,
        onclick: function () { Renda.habits.archive(habit.id); Renda.ui.toast("Habit archived. You can restore it any time."); redraw(); } }));
    }
    actions.appendChild(h("button", { type: "button", class: "btn btn-quiet", text: "Delete", "aria-label": "Delete " + habit.name,
      onclick: function () {
        Renda.ui.confirm("Delete \"" + habit.name + "\"? It disappears from Renda, but what you already completed stays in your history and statistics.",
          { title: "Delete habit", confirmText: "Delete", danger: true }).then(function (yes) {
          if (!yes) return;
          Renda.habits.softDelete(habit.id);
          Renda.ui.toast("Habit deleted");
          redraw();
        });
      } }));

    return h("li", { class: "card manage-card" },
      h("div", { class: "manage-main" },
        h("div", { class: "manage-title" }, h("strong", { text: habit.name }), Renda.ui.categoryPill(Renda.categories.getById(habit.categoryId))),
        h("p", { class: "hint", text: notes.join(" · ") })),
      actions);
  }

  function pauseDialog(habit, redraw) {
    Renda.ui.openDialog("Pause " + habit.name, function (close) {
      var error = h("p", { class: "form-error", role: "alert", hidden: true, tabindex: "-1" });
      var from = h("input", { type: "date", id: "ps-from", value: D.today() });
      var to = h("input", { type: "date", id: "ps-to", value: "" });
      function save() {
        var message = Renda.habits.pause(habit.id, from.value, to.value || null);
        if (message) { error.textContent = message; error.hidden = false; error.focus(); return; }
        close(); Renda.ui.toast("Habit paused"); redraw();
      }
      return h("form", { class: "form", novalidate: true, onsubmit: function (e) { e.preventDefault(); save(); } },
        error,
        h("p", { class: "hint", text: "While paused, the habit is hidden and is never counted as missed. Your history stays." }),
        h("div", { class: "field" }, h("label", { for: "ps-from", text: "Pause from" }), from),
        h("div", { class: "field" }, h("label", { for: "ps-to", text: "Until (leave empty to pause until you resume)" }), to),
        h("div", { class: "btn-row" },
          h("button", { type: "button", class: "btn", text: "Cancel", onclick: close }),
          h("button", { type: "submit", class: "btn btn-primary", text: "Pause habit" })));
    });
  }

  Renda.screens.routines = { title: "Routines", render: render };
})();
