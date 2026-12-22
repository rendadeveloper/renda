/* ==========================================================================
   habitForm.js - the pop-up form to add or edit a habit.

     Renda.ui.habitForm.open({ habitId: "...", date: "YYYY-MM-DD", onSaved: fn })

   Leave habitId out to create a new habit. When editing, schedule and
   routine changes apply from today; past days stay exactly as they were.
   ========================================================================== */

(function () {
  var h = Renda.ui.h;
  var D = Renda.dates;

  var WEEKDAYS = [[1, "Mon"], [2, "Tue"], [3, "Wed"], [4, "Thu"], [5, "Fri"], [6, "Sat"], [0, "Sun"]];
  var SCHEDULE_TYPES = [
    ["daily", "Every day"],
    ["weekdays", "Specific weekdays"],
    ["everyX", "Every X days"],
    ["timesPerWeek", "A number of times per week"],
    ["monthly", "Monthly, on a day of the month"],
    ["custom", "Custom: every N weeks on chosen days"]
  ];
  var RELATIONSHIPS = [
    ["shared", "Shared", "The same habit appears in several routines."],
    ["transformed", "Different version per routine", "One habit, but a lighter or harder version in each routine (for example a walk, a workout, a gym session)."],
    ["independent", "Independent", "The habit exists in just one routine."]
  ];

  function defaultState(date) {
    var allRoutines = Renda.routines.list().map(function (r) { return r.id; });
    return {
      name: "", categoryId: Renda.categories.list()[0].id,
      startDate: date, endDate: "",
      schedule: { type: "daily", days: [], interval: 2, times: 3, day: 1, everyWeeks: 2 },
      relationship: "shared",
      routineIds: allRoutines, versionNames: {},
      reminderOn: false, reminderTime: "09:00"
    };
  }

  function stateFromHabit(habit) {
    var today = D.today();
    var state = defaultState(habit.startDate);
    state.name = habit.name;
    state.categoryId = habit.categoryId;
    state.endDate = habit.endDate || "";
    state.relationship = habit.relationship;
    var s = Renda.habits.currentSchedule(habit);
    state.schedule = Object.assign(state.schedule, s, { days: (s.days || []).slice() });
    state.reminderOn = !!habit.reminder;
    if (habit.reminder) state.reminderTime = habit.reminder.time;

    var active = Renda.versions.activeVersions(habit, today);
    state.routineIds = [];
    active.forEach(function (v) {
      v.routineIds.forEach(function (rid) {
        state.routineIds.push(rid);
        state.versionNames[rid] = v.name;
      });
    });
    return state;
  }

  function open(options) {
    options = options || {};
    var existing = options.habitId ? Renda.habits.getById(options.habitId) : null;
    var state = existing ? stateFromHabit(existing) : defaultState(options.date || D.today());
    var today = D.today();

    Renda.ui.openDialog(existing ? "Edit habit" : "New habit", function (close) {
      var errorBox = h("p", { class: "form-error", role: "alert", hidden: true, tabindex: "-1" });

      // ----- name -----
      var nameInput = h("input", { type: "text", id: "hf-name", maxlength: "60", autocomplete: "off",
        value: state.name, oninput: function () { state.name = nameInput.value; } });

      // ----- category -----
      var categorySelect = h("select", { id: "hf-category", onchange: function () { state.categoryId = categorySelect.value; } });
      function fillCategories() {
        categorySelect.innerHTML = "";
        Renda.categories.list().forEach(function (c) {
          categorySelect.appendChild(h("option", { value: c.id, text: c.icon + " " + c.name, selected: c.id === state.categoryId }));
        });
      }
      fillCategories();
      var newCatHolder = h("div", { hidden: true });
      newCatHolder.appendChild(Renda.ui.categoryForm.build(function (cat) {
        state.categoryId = cat.id;
        fillCategories();
        newCatHolder.hidden = true;
      }));
      var newCatButton = h("button", { type: "button", class: "btn btn-quiet", text: "+ New category",
        "aria-expanded": "false",
        onclick: function () {
          newCatHolder.hidden = !newCatHolder.hidden;
          newCatButton.setAttribute("aria-expanded", String(!newCatHolder.hidden));
        } });

      // ----- dates -----
      var startInput = h("input", { type: "date", id: "hf-start", value: state.startDate,
        onchange: function () { state.startDate = startInput.value; } });
      var endInput = h("input", { type: "date", id: "hf-end", value: state.endDate,
        onchange: function () { state.endDate = endInput.value; } });

      // ----- schedule -----
      var scheduleSelect = h("select", { id: "hf-schedule",
        onchange: function () { state.schedule.type = scheduleSelect.value; renderScheduleParams(); } },
        SCHEDULE_TYPES.map(function (t) { return h("option", { value: t[0], text: t[1], selected: t[0] === state.schedule.type }); }));
      var scheduleParams = h("div", { class: "schedule-params" });

      function weekdayChecks(idPrefix) {
        return h("div", { class: "check-row", role: "group", "aria-label": "Weekdays" },
          WEEKDAYS.map(function (d) {
            var box = h("input", { type: "checkbox", id: idPrefix + d[0], checked: state.schedule.days.indexOf(d[0]) !== -1,
              onchange: function () {
                var list = state.schedule.days.filter(function (x) { return x !== d[0]; });
                if (box.checked) list.push(d[0]);
                state.schedule.days = list;
              } });
            return h("label", { class: "check-chip", for: idPrefix + d[0] }, box, h("span", { text: d[1] }));
          }));
      }
      function numberField(id, label, key, min, max, hint) {
        var input = h("input", { type: "number", id: id, min: String(min), max: String(max), step: "1", value: state.schedule[key],
          oninput: function () { state.schedule[key] = input.value === "" ? NaN : Number(input.value); } });
        return h("div", { class: "field" }, h("label", { for: id, text: label }), input, hint ? h("p", { class: "hint", text: hint }) : null);
      }
      function renderScheduleParams() {
        scheduleParams.innerHTML = "";
        var type = state.schedule.type;
        if (type === "weekdays") scheduleParams.appendChild(h("div", { class: "field" }, h("span", { class: "label", text: "On these days" }), weekdayChecks("hf-wd-")));
        if (type === "everyX") scheduleParams.appendChild(numberField("hf-interval", "Repeat every how many days?", "interval", 1, 365, "Counting from the start date."));
        if (type === "timesPerWeek") scheduleParams.appendChild(numberField("hf-times", "How many times per week?", "times", 1, 7, "It is offered every day until you reach the number. A day without it is never counted as missed."));
        if (type === "monthly") scheduleParams.appendChild(numberField("hf-monthday", "Day of the month", "day", 1, 31, "Day 31 falls on the last day of shorter months."));
        if (type === "custom") {
          scheduleParams.appendChild(numberField("hf-everyweeks", "Repeat every how many weeks?", "everyWeeks", 1, 52, "Counting from the week of the start date."));
          scheduleParams.appendChild(h("div", { class: "field" }, h("span", { class: "label", text: "On these days" }), weekdayChecks("hf-cwd-")));
        }
      }
      renderScheduleParams();

      // ----- relationship + routines -----
      var relationshipBox = h("div", { class: "radio-list", role: "radiogroup", "aria-label": "How does this habit relate to your routines?" });
      var routineRows = h("div", { class: "routine-rows" });
      var relationshipHint = h("p", { class: "hint" });

      function renderRelationship() {
        relationshipBox.innerHTML = "";
        RELATIONSHIPS.forEach(function (r) {
          var radio = h("input", { type: "radio", name: "hf-relationship", id: "hf-rel-" + r[0], value: r[0], checked: state.relationship === r[0],
            onchange: function () {
              state.relationship = r[0];
              if (r[0] === "independent" && state.routineIds.length > 1) state.routineIds = [state.routineIds[0]];
              renderRelationship(); renderRoutines();
            } });
          relationshipBox.appendChild(h("label", { class: "radio-card", for: "hf-rel-" + r[0] }, radio,
            h("span", null, h("strong", { text: r[1] }), h("br"), h("span", { class: "hint", text: r[2] }))));
        });
      }

      function renderRoutines() {
        routineRows.innerHTML = "";
        var transformed = state.relationship === "transformed";
        var independent = state.relationship === "independent";
        relationshipHint.textContent = independent ? "Pick the one routine this habit belongs to."
          : transformed ? "Tick each routine and name the version you'd do there."
          : "Tick every routine this habit should appear in (at least two).";
        Renda.routines.list().forEach(function (r) {
          var checked = state.routineIds.indexOf(r.id) !== -1;
          var control = h("input", { type: independent ? "radio" : "checkbox", name: "hf-routine", id: "hf-r-" + r.id, checked: checked,
            onchange: function () {
              if (independent) state.routineIds = [r.id];
              else if (control.checked) state.routineIds.push(r.id);
              else state.routineIds = state.routineIds.filter(function (x) { return x !== r.id; });
              renderRoutines();
            } });
          var row = h("div", { class: "routine-row" },
            h("label", { class: "routine-check", for: "hf-r-" + r.id }, control, h("span", { text: r.name })));
          if (transformed && checked) {
            var nameField = h("input", { type: "text", maxlength: "60", "aria-label": "Version name in " + r.name,
              placeholder: state.name || "Version name", value: state.versionNames[r.id] || "",
              oninput: function () { state.versionNames[r.id] = nameField.value; } });
            row.appendChild(nameField);
          }
          routineRows.appendChild(row);
        });
      }
      renderRelationship();
      renderRoutines();

      // ----- reminder -----
      var reminderTime = h("input", { type: "time", id: "hf-remind-time", value: state.reminderTime, disabled: !state.reminderOn,
        "aria-label": "Reminder time", onchange: function () { state.reminderTime = reminderTime.value; } });
      var reminderBox = h("input", { type: "checkbox", id: "hf-remind", checked: state.reminderOn,
        onchange: function () { state.reminderOn = reminderBox.checked; reminderTime.disabled = !state.reminderOn; } });

      // ----- save -----
      function showError(text) {
        errorBox.textContent = text;
        errorBox.hidden = false;
        errorBox.focus();
      }

      function buildSpec() {
        var order = Renda.routines.list().map(function (r) { return r.id; });
        var chosen = order.filter(function (id) { return state.routineIds.indexOf(id) !== -1; });
        var name = state.name.trim();
        var existingActive = existing ? Renda.versions.activeVersions(existing, today) : [];
        var versions;
        if (state.relationship === "transformed") {
          var used = {};
          versions = chosen.map(function (rid) {
            var match = null;
            existingActive.forEach(function (v) { if (!match && !used[v.id] && v.routineIds.indexOf(rid) !== -1) match = v; });
            if (match) used[match.id] = true;
            return { id: match ? match.id : undefined, name: (state.versionNames[rid] || "").trim() || name, routineIds: [rid] };
          });
        } else {
          versions = [{ id: existingActive[0] ? existingActive[0].id : undefined, name: name, routineIds: chosen }];
        }
        return {
          name: name, categoryId: state.categoryId,
          startDate: state.startDate, endDate: state.endDate || null,
          schedule: JSON.parse(JSON.stringify(state.schedule)),
          relationship: state.relationship, versions: versions,
          reminder: { enabled: state.reminderOn, time: state.reminderTime }
        };
      }

      function save() {
        var spec = buildSpec();
        var result = existing ? Renda.habits.update(existing.id, spec) : Renda.habits.create(spec);
        if (result.error) { showError(result.error); return; }
        close();
        Renda.ui.toast(existing ? "Habit updated" : "Habit added");
        if (typeof options.onSaved === "function") options.onSaved(result.habit);
      }

      return h("form", { class: "form", novalidate: true, onsubmit: function (e) { e.preventDefault(); save(); } },
        errorBox,
        existing ? h("p", { class: "hint", text: "Changes to the schedule or routines apply from today. Your past days stay exactly as they were." }) : null,
        h("div", { class: "field" }, h("label", { for: "hf-name", text: "Habit name" }), nameInput),
        h("div", { class: "field" }, h("label", { for: "hf-category", text: "Category" }), categorySelect, newCatButton, newCatHolder),
        h("div", { class: "field-row" },
          h("div", { class: "field" }, h("label", { for: "hf-start", text: "Start date" }), startInput),
          h("div", { class: "field" }, h("label", { for: "hf-end", text: "End date (optional)" }), endInput)),
        h("div", { class: "field" }, h("label", { for: "hf-schedule", text: "How often?" }), scheduleSelect, scheduleParams),
        h("fieldset", { class: "field" },
          h("legend", { text: "Routines" }), relationshipBox, relationshipHint, routineRows),
        h("div", { class: "field" },
          h("label", { class: "inline-check", for: "hf-remind" }, reminderBox, h("span", { text: "Remind me" })),
          reminderTime,
          h("p", { class: "hint", text: "Reminders only appear while Renda is open in your browser. You can switch notifications on in Settings." })),
        h("div", { class: "btn-row" },
          h("button", { type: "button", class: "btn", text: "Cancel", onclick: close }),
          h("button", { type: "submit", class: "btn btn-primary", text: existing ? "Save changes" : "Add habit" }))
      );
    });
  }

  Renda.ui.habitForm = { open: open };
})();
