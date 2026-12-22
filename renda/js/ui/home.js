/* ==========================================================================
   home.js - the Home screen: pick a day, see its habits, tick them off.

   - Today is editable. Past days are read-only until you press
     "Edit this day", so you can't change history by accident.
   - The optional energy check-in appears at the top of today, once.
   - A habit with different versions per routine has a "Versions" button
     (or press and hold the habit) to choose which version you did.
   ========================================================================== */

(function () {
  var h = Renda.ui.h;
  var D = Renda.dates;

  // Remembered while you move between screens (reset when the page reloads)
  var state = { date: null, daysBack: 30, editing: false };

  var LEVEL_TEXT = { higher: "Higher intensity", expected: "Expected version", lighter: "Lighter version" };

  function render(container) {
    var today = D.today();
    if (!state.date || state.date > today) state.date = today;
    draw(container);
  }

  function draw(container) {
    var today = D.today();
    var date = state.date;
    var isToday = date === today;
    var readOnly = !isToday && !state.editing;
    var view = Renda.daily.getDayView(date);

    container.innerHTML = "";
    var redraw = function () { draw(container); };

    // ----- heading -----
    container.appendChild(h("h1", { text: isToday ? "Today" : D.formatLong(date) }));
    container.appendChild(h("p", { class: "page-intro", text: isToday ? D.formatLong(date) : "Looking back at this day" }));

    container.appendChild(dateStrip(date, today, redraw));

    // ----- past-day banner -----
    if (!isToday) {
      container.appendChild(state.editing
        ? h("div", { class: "notice" },
            h("span", { text: "You're editing a past day." }),
            h("button", { type: "button", class: "btn btn-quiet", text: "Done editing",
              onclick: function () { state.editing = false; redraw(); } }))
        : h("div", { class: "notice" },
            h("span", { text: "This day is locked so history can't change by accident." }),
            h("button", { type: "button", class: "btn btn-quiet", text: "Edit this day",
              onclick: function () {
                Renda.ui.confirm("Change what you completed on " + D.formatLong(date) + "?",
                  { title: "Edit a past day", confirmText: "Yes, edit" }).then(function (yes) {
                  if (yes) { state.editing = true; redraw(); }
                });
              } })));
    }

    // ----- energy check-in (today only) -----
    if (isToday && Renda.checkin.isDue()) container.appendChild(checkinCard(redraw));

    // ----- routine -----
    container.appendChild(routineSelector(date, readOnly, redraw));

    // ----- progress + points -----
    container.appendChild(progressCard(view, date));

    // ----- habits -----
    if (view.items.length) {
      var list = h("ul", { class: "habit-list" });
      view.items.forEach(function (item) { list.appendChild(habitRow(item, date, readOnly, redraw)); });
      container.appendChild(list);
    } else {
      container.appendChild(emptyState(view, isToday));
    }

    // ----- add habit -----
    if (isToday) {
      container.appendChild(h("div", { class: "btn-row start" },
        h("button", { type: "button", class: "btn btn-primary", text: "+ Add habit",
          onclick: function () { Renda.ui.habitForm.open({ date: today, onSaved: redraw }); } })));
    }
  }

  // ---------- Date strip ----------

  function dateStrip(selected, today, redraw) {
    var start = D.min(D.addDays(today, -state.daysBack), D.addDays(selected, -3));
    var strip = h("div", { class: "date-strip", role: "group", "aria-label": "Choose a day" });
    var selectedButton = null;

    strip.appendChild(h("button", { type: "button", class: "date-more", text: "Earlier",
      onclick: function () { state.daysBack += 30; redraw(); } }));

    D.range(start, today).forEach(function (d) {
      var status = Renda.daily.getDayView(d).status;
      var button = h("button", { type: "button", class: "date-chip status-" + status + (d === today ? " is-today" : ""),
        "aria-pressed": d === selected ? "true" : "false",
        "aria-label": D.formatLong(d) + (d === today ? " (today)" : "") + ", " + statusWords(status),
        onclick: function () { state.date = d; state.editing = false; redraw(); } },
        h("span", { class: "date-wd", text: D.weekdayShort(d) }),
        h("span", { class: "date-num", text: String(D.dayOfMonth(d)) }),
        h("span", { class: "date-dot", "aria-hidden": "true" }));
      if (d === selected) selectedButton = button;
      strip.appendChild(button);
    });

    var picker = h("input", { type: "date", id: "home-date-picker", max: today, value: selected,
      onchange: function () {
        var v = picker.value;
        if (D.isValid(v) && v <= today) { state.date = v; state.editing = false; redraw(); }
      } });

    var wrap = h("div", { class: "date-nav" }, strip,
      h("div", { class: "date-jump" }, h("label", { for: "home-date-picker", text: "Go to date" }), picker));

    // Scroll the chosen day into view (only sideways, never the page)
    setTimeout(function () {
      if (selectedButton) strip.scrollLeft = selectedButton.offsetLeft - strip.clientWidth / 2 + selectedButton.offsetWidth / 2;
    }, 0);
    return wrap;
  }

  function statusWords(status) {
    return status === "full" ? "all done" : status === "partial" ? "partly done"
      : status === "incomplete" ? "nothing done yet" : "nothing scheduled";
  }

  // ---------- Check-in ----------

  function checkinCard(redraw) {
    var routines = Renda.routines.list();
    var defaultId = Renda.routines.getDefaultId();
    var chosen = defaultId;
    var card = h("section", { class: "card checkin", "aria-labelledby": "checkin-title" });

    function showChoices() {
      card.innerHTML = "";
      card.appendChild(h("h2", { id: "checkin-title", text: "How's your energy today?" }));
      card.appendChild(h("p", { class: "hint", text: "Optional. Pick what fits and Renda will suggest the matching routine." }));
      var group = h("div", { class: "radio-list", role: "radiogroup", "aria-labelledby": "checkin-title" });
      routines.forEach(function (r) {
        var radio = h("input", { type: "radio", name: "checkin-level", id: "ck-" + r.id, value: r.id, checked: r.id === chosen,
          onchange: function () { chosen = r.id; } });
        group.appendChild(h("label", { class: "radio-card", for: "ck-" + r.id }, radio,
          h("span", null, h("strong", { text: r.name }), r.description ? h("br") : null,
            r.description ? h("span", { class: "hint", text: r.description }) : null)));
      });
      card.appendChild(group);
      card.appendChild(h("div", { class: "btn-row start" },
        h("button", { type: "button", class: "btn btn-primary", text: "Continue", onclick: confirmChoice }),
        h("button", { type: "button", class: "btn btn-quiet", text: "Skip for today",
          onclick: function () { Renda.checkin.dismiss(); redraw(); } })));
    }

    function confirmChoice() {
      var current = Renda.routines.getActiveRoutineId(D.today());
      if (chosen === current) { Renda.checkin.complete(chosen); redraw(); return; }
      var target = Renda.routines.getById(chosen);
      var now = Renda.routines.getById(current);
      card.innerHTML = "";
      card.appendChild(h("h2", { id: "checkin-title", text: "Switch to " + target.name + "?" }));
      card.appendChild(h("p", { text: "That matches how you feel. Switch from " + now.name + " to " + target.name + " for today? Anything you've already completed stays completed." }));
      card.appendChild(h("div", { class: "btn-row start" },
        h("button", { type: "button", class: "btn btn-primary", text: "Switch to " + target.name,
          onclick: function () { Renda.routines.setActive(D.today(), chosen); Renda.checkin.complete(chosen); redraw(); } }),
        h("button", { type: "button", class: "btn", text: "Keep " + now.name,
          onclick: function () { Renda.checkin.complete(current); redraw(); } })));
      card.querySelector("h2").setAttribute("tabindex", "-1");
      card.querySelector("h2").focus();
    }

    showChoices();
    return card;
  }

  // ---------- Routine selector ----------

  function routineSelector(date, readOnly, redraw) {
    var activeId = Renda.routines.getActiveRoutineId(date);
    var active = Renda.routines.getById(activeId);
    var wrap = h("section", { class: "routine-picker", "aria-label": "Routine for this day" });

    if (readOnly) {
      wrap.appendChild(h("p", { class: "hint" }, "Routine that day: ", h("strong", { text: active ? active.name : "" })));
      return wrap;
    }
    wrap.appendChild(h("span", { class: "label", id: "routine-label", text: "Routine for this day" }));
    var chips = h("div", { class: "chip-row", role: "group", "aria-labelledby": "routine-label" });
    Renda.routines.list().forEach(function (r) {
      chips.appendChild(h("button", { type: "button", class: "chip", "aria-pressed": r.id === activeId ? "true" : "false", text: r.name,
        onclick: function () { Renda.routines.setActive(date, r.id); redraw(); } }));
    });
    wrap.appendChild(chips);
    return wrap;
  }

  // ---------- Progress + points ----------

  function progressCard(view, date) {
    var card = h("section", { class: "card", "aria-label": "Progress" });

    if (view.total === 0 && view.done === 0) {
      card.appendChild(h("p", { class: "progress-line", text: "Nothing scheduled in this routine." }));
    } else {
      card.appendChild(h("p", { class: "progress-line" },
        h("strong", { text: view.done + " of " + view.total }), " habits done · ", h("strong", { text: view.percent + "%" })));
      card.appendChild(h("div", { class: "progress-bar", role: "progressbar", "aria-valuemin": "0", "aria-valuemax": "100",
        "aria-valuenow": String(view.percent), "aria-label": "Completion" },
        h("div", { class: "progress-fill", style: "width:" + view.percent + "%" })));
    }

    var week = Renda.statistics.rangeSummary(D.weekStart(date), D.addDays(D.weekStart(date), 6));
    var month = Renda.statistics.rangeSummary(D.monthStart(date), D.monthEnd(date));
    card.appendChild(h("p", { class: "points-line" },
      h("strong", { text: view.points + (view.points === 1 ? " point" : " points") }), " today · " +
      week.points + " this week · " + month.points + " this month"));

    var done = view.items.filter(function (i) { return i.completion; });
    if (done.length) {
      var list = h("ul", { class: "points-list" });
      done.forEach(function (i) {
        list.appendChild(h("li", null, h("strong", { text: i.habit.name }), ": " + Renda.scoring.explain(i.completion)));
      });
      card.appendChild(h("details", { class: "points-details" }, h("summary", { text: "How points were earned" }), list));
    }
    return card;
  }

  // ---------- Habit rows ----------

  function habitRow(item, date, readOnly, redraw) {
    var habit = item.habit;
    var done = !!item.completion;
    var routineId = Renda.routines.getActiveRoutineId(date);
    var title = item.version ? item.version.name : habit.name;
    var versionCount = Renda.versions.activeVersions(habit, date).length;
    var hasVersions = habit.relationship === "transformed" && versionCount > 1;

    var check = h("button", { type: "button", class: "check", "aria-pressed": done ? "true" : "false",
      disabled: readOnly,
      "aria-label": (done ? "Undo: " : "Mark done: ") + title,
      onclick: function () {
        if (done) { Renda.completions.undo(habit.id, date); redraw(); return; }
        var result = Renda.completions.complete(habit.id, item.version.id, date, routineId);
        if (result.error) { Renda.ui.toast(result.error); return; }
        if (result.completion.bonus) Renda.ui.toast("Nice — higher-intensity version. +1 bonus point.");
        redraw();
      } });
    // The tick icon (static, fixed markup, no user text)
    check.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>';

    // Meta line under the title
    var meta = [];
    if (habit.relationship === "transformed" && item.version && item.version.name !== habit.name) meta.push(habit.name);
    if (item.flex && item.week) {
      meta.push(item.week.done + " of " + item.week.target + " this week" +
        (!done && item.week.daysLeft ? " · " + item.week.daysLeft + (item.week.daysLeft === 1 ? " day" : " days") + " left" : ""));
    }
    if (item.level && item.level !== "expected") meta.push(LEVEL_TEXT[item.level]);

    var main = h("div", { class: "habit-main" },
      h("span", { class: "habit-title", text: title }),
      meta.length ? h("span", { class: "habit-meta", text: meta.join(" · ") }) : null,
      Renda.ui.categoryPill(Renda.categories.getById(habit.categoryId)));

    // Long-press on a habit with versions opens the versions window
    if (hasVersions && !readOnly) {
      var timer = null, pressed = false;
      var cancel = function () { clearTimeout(timer); };
      main.addEventListener("pointerdown", function () {
        pressed = false;
        timer = setTimeout(function () { pressed = true; openVersions(item, date, routineId, redraw); }, 550);
      });
      ["pointerup", "pointerleave", "pointercancel"].forEach(function (ev) { main.addEventListener(ev, cancel); });
      main.addEventListener("contextmenu", function (e) { e.preventDefault(); });
      main.addEventListener("click", function (e) { if (pressed) { e.preventDefault(); pressed = false; } });
    }

    var actions = h("div", { class: "habit-actions" });
    if (done) actions.appendChild(h("span", { class: "points-chip", text: "+" + item.completion.points }));
    if (hasVersions) {
      actions.appendChild(h("button", { type: "button", class: "btn btn-quiet", text: "Versions", disabled: readOnly,
        "aria-label": "Choose a version of " + habit.name,
        onclick: function () { openVersions(item, date, routineId, redraw); } }));
    }
    if (!readOnly) {
      actions.appendChild(h("button", { type: "button", class: "btn btn-quiet", text: "Edit", "aria-label": "Edit " + habit.name,
        onclick: function () { Renda.ui.habitForm.open({ habitId: habit.id, onSaved: redraw }); } }));
    }

    return h("li", { class: "habit-row" + (done ? " is-done" : "") }, check, main, actions);
  }

  // The window for choosing which version of a habit you did
  function openVersions(item, date, routineId, redraw) {
    var habit = item.habit;
    var routines = Renda.routines.list();
    var defaultId = Renda.routines.getDefaultId();
    var versions = Renda.versions.activeVersions(habit, date);
    var current = item.completion ? item.completion.versionId : null;

    Renda.ui.openDialog(habit.name, function (close) {
      var list = h("ul", { class: "version-list" });
      versions.forEach(function (v) {
        var level = Renda.versions.levelOf(habit, v, defaultId, date, routines);
        var where = Renda.versions.effectiveRoutineIds(v, date).map(function (id) {
          var r = Renda.routines.getById(id); return r ? r.name : "";
        }).join(", ");
        var isCurrent = v.id === current;
        var label = isCurrent ? "Completed ✓" : current ? "Switch to this version" : "Complete this version";
        list.appendChild(h("li", { class: "version-item" },
          h("div", null, h("strong", { text: v.name }), h("br"),
            h("span", { class: "hint", text: where + " · " + LEVEL_TEXT[level] + (level === "higher" ? " (+1 bonus)" : "") })),
          h("button", { type: "button", class: "btn " + (isCurrent ? "" : "btn-primary"), disabled: isCurrent, text: label,
            onclick: function () {
              var result = current ? Renda.completions.changeVersion(habit.id, date, v.id)
                                   : Renda.completions.complete(habit.id, v.id, date, routineId);
              if (result.error) { Renda.ui.toast(result.error); return; }
              if (result.completion.bonus) Renda.ui.toast("Nice — higher-intensity version. +1 bonus point.");
              close(); redraw();
            } })));
      });
      return list;
    });
  }

  function emptyState(view, isToday) {
    var anyHabits = Renda.habits.ordered().length > 0;
    return h("div", { class: "coming-soon empty" },
      h("strong", { text: anyHabits ? "Nothing scheduled here." : "No habits yet." }),
      " ",
      anyHabits
        ? "A day with nothing scheduled isn't a missed day. Try another routine, or add a habit."
        : (isToday ? "Add your first habit to get started." : "Nothing was set up for this day."));
  }

  // Used by the Statistics calendar: open Home on a particular day
  function goTo(date) {
    state.date = date;
    state.editing = false;
    window.location.hash = "#/home";
  }

  // Called when midnight passes while Renda stays open: if you were looking at
  // "today", move to the new today
  function rollover(previousToday) {
    if (state.date === previousToday) { state.date = D.today(); state.editing = false; }
  }

  Renda.screens.home = { title: "Home", render: render, goTo: goTo, rollover: rollover };
})();
