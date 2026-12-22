/* ==========================================================================
   onboarding.js - the short first-run setup (it can be skipped at any step):
     1. What Renda is about
     2. Your routines (names, which one is the default)
     3. A few starter habits
     4. Where your data lives
   ========================================================================== */

(function () {
  var h = Renda.ui.h;

  var MAX_ROUTINES = 6;

  function render(container) {
    var step = 1;
    // Working copy of the routines list, highest energy first
    var rows = Renda.routines.list().map(function (r) { return { id: r.id, name: r.name }; });
    var defaultIndex = 0;
    var defaultId = Renda.routines.getDefaultId();
    rows.forEach(function (row, i) { if (row.id === defaultId) defaultIndex = i; });
    var addedHabits = [];

    function draw() {
      container.innerHTML = "";
      var wrap = h("div", { class: "welcome" });
      wrap.appendChild(h("p", { class: "step-label", text: "Step " + step + " of 4" }));
      if (step === 1) stepIntro(wrap);
      if (step === 2) stepRoutines(wrap);
      if (step === 3) stepHabits(wrap);
      if (step === 4) stepDone(wrap);
      if (step < 4) {
        wrap.appendChild(h("p", null, h("button", { type: "button", class: "btn btn-quiet", text: "Skip setup", onclick: finish })));
      }
      container.appendChild(wrap);
      var heading = wrap.querySelector("h1");
      heading.setAttribute("tabindex", "-1");
      heading.focus();
    }

    function finish() {
      Renda.storage.updateSettings({ onboarded: true });
      window.location.hash = "#/home";
      Renda.router.render();
    }

    // ----- step 1 -----
    function stepIntro(wrap) {
      wrap.appendChild(h("h1", { text: "Welcome to Renda" }));
      wrap.appendChild(h("p", { text: "Some days you have lots of energy and some days you don't. Renda lets your habits flex with you, so a low-energy day is a lighter day, never a failed one." }));
      wrap.appendChild(h("div", { class: "card" },
        h("h2", { text: "How it works" }),
        h("p", { text: "You pick a routine for the day, like High, Normal or Low energy. A habit such as \"Workout\" can look different in each one:" }),
        h("ul", null,
          h("li", { text: "Low: a 15-minute walk" }),
          h("li", { text: "Normal: a 30-minute workout" }),
          h("li", { text: "High: a gym session" })),
        h("p", { class: "hint", text: "It is still one habit, so you can never complete it twice in a day. Doing the lighter version earns full points, and the harder version earns a small bonus." })));
      wrap.appendChild(h("p", { class: "hint", text: "No account needed. You'll start as a guest, and your habits stay in this browser. You can sign in later from Settings if sync is switched on." }));
      wrap.appendChild(h("div", { class: "btn-row start" },
        h("button", { type: "button", class: "btn btn-primary", text: "Continue as guest", onclick: function () { step = 2; draw(); } })));
    }

    // ----- step 2 -----
    function stepRoutines(wrap) {
      wrap.appendChild(h("h1", { text: "Your routines" }));
      wrap.appendChild(h("p", { text: "These match your energy. Rename them, add more, or remove ones you don't want. The default is what every new day starts with." }));
      var error = h("p", { class: "form-error", role: "alert", hidden: true, tabindex: "-1" });
      wrap.appendChild(error);

      var list = h("ul", { class: "plain-list" });
      rows.forEach(function (row, index) {
        var input = h("input", { type: "text", maxlength: "30", value: row.name, "aria-label": "Routine " + (index + 1) + " name",
          oninput: function () { row.name = input.value; } });
        var radio = h("input", { type: "radio", name: "ob-default", id: "ob-def-" + index, checked: index === defaultIndex,
          onchange: function () { defaultIndex = index; } });
        list.appendChild(h("li", { class: "ob-row" },
          input,
          h("label", { class: "inline-check", for: "ob-def-" + index }, radio, h("span", { text: "Default" })),
          h("button", { type: "button", class: "btn btn-quiet", text: "Remove", disabled: rows.length <= 1, "aria-label": "Remove " + (row.name || "routine"),
            onclick: function () {
              rows.splice(index, 1);
              if (defaultIndex === index) defaultIndex = 0; else if (defaultIndex > index) defaultIndex--;
              draw();
            } })));
      });
      wrap.appendChild(list);
      wrap.appendChild(h("p", { class: "hint", text: "List them from the most energy at the top to the least at the bottom." }));
      wrap.appendChild(h("button", { type: "button", class: "btn", text: "+ Add a routine", disabled: rows.length >= MAX_ROUTINES,
        onclick: function () { rows.push({ id: null, name: "" }); draw(); } }));

      wrap.appendChild(h("div", { class: "btn-row start" },
        h("button", { type: "button", class: "btn", text: "Back", onclick: function () { step = 1; draw(); } }),
        h("button", { type: "button", class: "btn btn-primary", text: "Next",
          onclick: function () {
            var message = applyRoutines();
            if (message) { error.textContent = message; error.hidden = false; error.focus(); return; }
            step = 3; draw();
          } })));
    }

    // Saves the routines as edited. Returns an error text or null.
    function applyRoutines() {
      var names = rows.map(function (r) { return r.name.trim(); });
      if (names.some(function (n) { return !n; })) return "Every routine needs a name.";
      var lower = names.map(function (n) { return n.toLowerCase(); });
      if (lower.some(function (n, i) { return lower.indexOf(n) !== i; })) return "Routine names must be different from each other.";

      var count = rows.length;
      var keepIds = {};
      rows.forEach(function (r) { if (r.id) keepIds[r.id] = true; });

      // First give every existing routine a temporary name so renames can't clash
      rows.forEach(function (r, i) {
        if (r.id) Renda.routines.update(r.id, { name: "~tmp" + i + "-" + r.id });
      });
      // Create the new ones, then set final names and energy levels (first row = most energy)
      for (var i = 0; i < rows.length; i++) {
        var rank = count - i;
        if (!rows[i].id) {
          var created = Renda.routines.create(names[i], rank, "");
          if (created.error) return created.error;
          rows[i].id = created.routine.id;
        } else {
          var err = Renda.routines.update(rows[i].id, { name: names[i], rank: rank });
          if (err) return err;
        }
      }
      Renda.routines.setDefault(rows[defaultIndex].id);
      // Remove routines the user took out of the list
      Renda.routines.list().forEach(function (r) {
        if (!keepIds[r.id] && !rows.some(function (row) { return row.id === r.id; })) Renda.routines.remove(r.id);
      });
      return null;
    }

    // ----- step 3 -----
    function stepHabits(wrap) {
      wrap.appendChild(h("h1", { text: "A few starter habits" }));
      wrap.appendChild(h("p", { text: "Add any habits you already have in mind. They'll be daily and appear in every routine. You can fine-tune schedules and versions later in Routines." }));
      var error = h("p", { class: "form-error", role: "alert", hidden: true, tabindex: "-1" });
      var name = h("input", { type: "text", id: "ob-habit", maxlength: "60", autocomplete: "off" });
      var category = h("select", { id: "ob-cat" },
        Renda.categories.list().map(function (c) { return h("option", { value: c.id, text: c.icon + " " + c.name }); }));

      function add() {
        var ids = Renda.routines.list().map(function (r) { return r.id; });
        var result = Renda.habits.create({
          name: name.value, categoryId: category.value, startDate: Renda.dates.today(), endDate: null,
          schedule: { type: "daily" }, relationship: ids.length > 1 ? "shared" : "independent", reminder: null,
          versions: [{ name: name.value, routineIds: ids }]
        });
        if (result.error) { error.textContent = result.error; error.hidden = false; error.focus(); return; }
        addedHabits.push(result.habit.name);
        draw();
        var again = document.getElementById("ob-habit");
        if (again) again.focus();
      }

      wrap.appendChild(error);
      wrap.appendChild(h("form", { class: "form", novalidate: true, onsubmit: function (e) { e.preventDefault(); add(); } },
        h("div", { class: "field" }, h("label", { for: "ob-habit", text: "Habit name" }), name),
        h("div", { class: "field" }, h("label", { for: "ob-cat", text: "Category" }), category),
        h("div", { class: "btn-row start" }, h("button", { type: "submit", class: "btn", text: "Add this habit" }))));

      if (addedHabits.length) {
        wrap.appendChild(h("p", { class: "label", text: "Added so far" }));
        wrap.appendChild(h("ul", null, addedHabits.map(function (n) { return h("li", { text: n }); })));
      }
      wrap.appendChild(h("div", { class: "btn-row start" },
        h("button", { type: "button", class: "btn", text: "Back", onclick: function () { step = 2; draw(); } }),
        h("button", { type: "button", class: "btn btn-primary", text: addedHabits.length ? "Next" : "Skip for now", onclick: function () { step = 4; draw(); } })));
    }

    // ----- step 4 -----
    function stepDone(wrap) {
      wrap.appendChild(h("h1", { text: "You're all set" }));
      wrap.appendChild(h("div", { class: "card" },
        h("h2", { text: "Using Renda as a guest" }),
        h("p", { text: "Your data is saved only in this browser on this device. If you clear your browser data it will be gone, so download a backup from Settings now and then. " + (Renda.cloud.isConfigured() ? "You can sign in from Settings to sync across devices." : "Accounts and syncing across devices are optional and not switched on.") + "" })));
      wrap.appendChild(h("div", { class: "btn-row start" },
        h("button", { type: "button", class: "btn btn-primary", text: "Go to Home", onclick: finish })));
    }

    draw();
  }

  Renda.screens.welcome = { title: "Welcome", render: render };
})();
