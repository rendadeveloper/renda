/* ==========================================================================
   settings.js - Settings: theme, routine preferences, categories,
   notifications, and your data (backup, restore, reset).
   ========================================================================== */

(function () {
  var h = Renda.ui.h;
  var D = Renda.dates;

  function render(container) { draw(container); }

  function draw(container) {
    container.innerHTML = "";
    var redraw = function () { draw(container); };
    container.appendChild(h("h1", { text: "Settings" }));
    container.appendChild(h("p", { class: "page-intro", text: "Make Renda feel right for you." }));
    container.appendChild(themeSection());
    container.appendChild(routineSection(redraw));
    container.appendChild(categorySection(redraw));
    container.appendChild(notificationSection(redraw));
    container.appendChild(accountSection());
    container.appendChild(dataSection(redraw));
  }

  function card(titleId, title) {
    return h("section", { class: "card settings-card", "aria-labelledby": titleId }, h("h2", { id: titleId, text: title }));
  }

  // ======================= Theme =======================

  function themeSection() {
    var section = card("set-theme", "Theme");
    var group = h("div", { class: "option-group" });

    function mark() {
      var current = Renda.theme.getCurrent();
      group.querySelectorAll(".option-button").forEach(function (b) {
        b.setAttribute("aria-pressed", b.dataset.themeId === current ? "true" : "false");
      });
    }

    Renda.theme.list.forEach(function (theme) {
      var swatches = h("span", { class: "swatches", "aria-hidden": "true" },
        theme.swatches.map(function (color) { return h("span", { class: "swatch", style: "background:" + color }); }));
      group.appendChild(h("button", { type: "button", class: "option-button", "data-theme-id": theme.id,
        onclick: function () { Renda.theme.apply(theme.id); mark(); } },
        swatches, h("span", { class: "option-name", text: theme.name }), h("span", { class: "option-note", text: theme.note })));
    });
    section.appendChild(group);
    mark();
    return section;
  }

  // ======================= Routine preferences =======================

  function routineSection(redraw) {
    var section = card("set-routines", "Routine preferences");
    var defaultId = Renda.routines.getDefaultId();

    var select = h("select", { id: "set-default",
      onchange: function () { Renda.routines.setDefault(select.value); Renda.ui.toast("Default routine updated"); redraw(); } },
      Renda.routines.list().map(function (r) { return h("option", { value: r.id, text: r.name, selected: r.id === defaultId }); }));
    section.appendChild(h("div", { class: "field" },
      h("label", { for: "set-default", text: "Default routine for every new day" }), select));

    section.appendChild(h("p", { class: "label", text: "What each energy level means to you" }));
    Renda.routines.list().forEach(function (r) {
      var input = h("input", { type: "text", id: "set-desc-" + r.id, maxlength: "80", value: r.description || "",
        onchange: function () {
          var err = Renda.routines.update(r.id, { description: input.value });
          Renda.ui.toast(err || "Saved");
        } });
      section.appendChild(h("div", { class: "field" }, h("label", { for: "set-desc-" + r.id, text: r.name }), input));
    });
    section.appendChild(h("p", { class: "hint", text: "To rename routines or add new ones, go to the Routines screen." }));
    return section;
  }

  // ======================= Categories =======================

  function categorySection(redraw) {
    var section = card("set-categories", "Categories");
    var list = h("ul", { class: "plain-list cat-list" });
    Renda.categories.list().forEach(function (cat) {
      var inUse = Renda.categories.isInUse(cat.id);
      var item = h("li", { class: "cat-item" }, Renda.ui.categoryPill(cat));
      if (cat.builtin) {
        item.appendChild(h("span", { class: "hint", text: "Built in" }));
      } else if (inUse) {
        item.appendChild(h("span", { class: "hint", text: "In use by a habit" }));
      } else {
        item.appendChild(h("button", { type: "button", class: "btn btn-quiet", text: "Remove", "aria-label": "Remove category " + cat.name,
          onclick: function () {
            var err = Renda.categories.remove(cat.id);
            Renda.ui.toast(err || "Category removed");
            redraw();
          } }));
      }
      list.appendChild(item);
    });
    section.appendChild(list);
    section.appendChild(h("h3", { text: "Add your own" }));
    section.appendChild(Renda.ui.categoryForm.build(redraw));
    return section;
  }

  // ======================= Notifications =======================

  function notificationSection(redraw) {
    var section = card("set-notifications", "Notifications");
    var prefs = Renda.storage.getSettings().notifications;
    var permission = Renda.notifications.permission();

    function savePrefs(changes) {
      Renda.storage.updateSettings({ notifications: Object.assign({}, prefs, changes) });
    }

    section.appendChild(h("p", { class: "hint", text: "Renda can remind you about habits and send a daily energy check-in. Because Renda is a website, reminders only appear while it is open in your browser. Nothing is sent when the browser or tab is closed." }));

    if (permission === "unsupported") {
      section.appendChild(h("p", { text: "This browser doesn't support notifications." }));
      return section;
    }

    if (permission === "denied") {
      section.appendChild(h("p", { text: "Notifications are blocked for this site. To use them, allow notifications for this site in your browser's settings. Renda won't ask again." }));
      return section;
    }

    if (permission === "default") {
      section.appendChild(h("button", { type: "button", class: "btn btn-primary", text: "Turn on reminders",
        onclick: function () {
          Renda.notifications.requestPermission().then(function (result) {
            if (result === "granted") { savePrefs({ enabled: true }); Renda.ui.toast("Reminders are on"); }
            redraw();
          });
        } }));
      return section;
    }

    // permission === "granted"
    var enabled = h("input", { type: "checkbox", id: "set-notif-on", checked: !!prefs.enabled,
      onchange: function () { savePrefs({ enabled: enabled.checked }); redraw(); } });
    section.appendChild(h("label", { class: "inline-check", for: "set-notif-on" }, enabled, h("span", { text: "Reminders on" })));

    var checkin = h("input", { type: "checkbox", id: "set-checkin-on", checked: !!prefs.checkinEnabled, disabled: !prefs.enabled,
      onchange: function () { savePrefs({ checkinEnabled: checkin.checked }); redraw(); } });
    var time = h("input", { type: "time", id: "set-checkin-time", value: prefs.checkinTime || "08:00", disabled: !prefs.enabled || !prefs.checkinEnabled,
      "aria-label": "Check-in reminder time",
      onchange: function () { if (time.value) savePrefs({ checkinTime: time.value }); } });
    section.appendChild(h("label", { class: "inline-check", for: "set-checkin-on" }, checkin, h("span", { text: "Daily energy check-in reminder" })));
    section.appendChild(h("div", { class: "field narrow" }, time));
    section.appendChild(h("p", { class: "hint", text: "Habit reminder times are set on each habit." }));

    section.appendChild(h("button", { type: "button", class: "btn", text: "Send a test notification",
      onclick: function () {
        var shown = Renda.notifications.show("Renda", "Notifications are working.", "renda-test");
        Renda.ui.toast(shown ? "Test sent" : "Couldn't show a notification");
      } }));
    return section;
  }


  // ======================= Account and sync =======================

  function accountSection() {
    var section = card("set-account", "Account and sync");
    var body = h("div");
    section.appendChild(body);

    function fill() {
      body.innerHTML = "";
      var s = Renda.cloud.getState();

      if (!s.configured) {
        body.appendChild(h("p", { text: "Accounts and syncing across devices are optional and not switched on. Renda works fully without them." }));
        body.appendChild(h("p", { class: "hint", text: "To switch them on, follow SETUP-SUPABASE.md in the Renda folder, then add your project details to js/config.js." }));
        return;
      }
      if (s.libError) {
        body.appendChild(h("p", { class: "form-error", role: "alert", text: s.libError }));
        return;
      }
      if (!s.ready) {
        body.appendChild(h("p", { class: "hint", text: "Connecting..." }));
        return;
      }
      if (s.signedIn && s.recovery) { fillRecovery(); return; }
      if (s.signedIn) { fillSignedIn(s); return; }
      fillSignedOut();
    }

    // A form to choose a new password (used after a reset link, and from "Change password")
    function passwordForm(onDone) {
      var error = h("p", { class: "form-error", role: "alert", hidden: true });
      var input = h("input", { type: "password", id: "acc-newpw", autocomplete: "new-password", minlength: "6" });
      return h("form", { class: "form", novalidate: true,
        onsubmit: function (e) {
          e.preventDefault();
          Renda.cloud.changePassword(input.value).then(function (r) {
            if (r.error) { error.textContent = r.error; error.hidden = false; return; }
            Renda.ui.toast("Password updated");
            onDone();
          });
        } },
        error,
        h("div", { class: "field" }, h("label", { for: "acc-newpw", text: "New password (at least 6 characters)" }), input),
        h("div", { class: "btn-row start" }, h("button", { type: "submit", class: "btn btn-primary", text: "Save new password" })));
    }

    function fillRecovery() {
      body.appendChild(h("h3", { text: "Choose a new password" }));
      body.appendChild(h("p", { class: "hint", text: "You opened a password reset link. Pick a new password to finish." }));
      body.appendChild(passwordForm(function () { fill(); }));
    }

    function fillSignedOut() {
      var message = h("p", { class: "hint", role: "status", "aria-live": "polite" });
      var error = h("p", { class: "form-error", role: "alert", hidden: true });
      var email = h("input", { type: "email", id: "acc-email", autocomplete: "email", required: true });
      var password = h("input", { type: "password", id: "acc-password", autocomplete: "current-password", minlength: "6" });
      var buttons = [];

      function run(action) {
        error.hidden = true; message.textContent = "";
        if (!email.value.trim() || password.value.length < 6) {
          error.textContent = "Enter your email and a password of at least 6 characters.";
          error.hidden = false;
          return;
        }
        buttons.forEach(function (b) { b.disabled = true; });
        action(email.value.trim(), password.value).then(function (result) {
          buttons.forEach(function (b) { b.disabled = false; });
          if (result.error) { error.textContent = result.error; error.hidden = false; }
          else if (result.message) { message.textContent = result.message; }
        });
      }

      var signInBtn = h("button", { type: "submit", class: "btn btn-primary", text: "Sign in" });
      var signUpBtn = h("button", { type: "button", class: "btn", text: "Create account", onclick: function () { run(Renda.cloud.signUp); } });
      var googleBtn = h("button", { type: "button", class: "btn", text: "Continue with Google",
        onclick: function () {
          error.hidden = true;
          Renda.cloud.signInWithGoogle().then(function (r) { if (r.error) { error.textContent = r.error; error.hidden = false; } });
        } });
      var forgotBtn = h("button", { type: "button", class: "btn btn-quiet", text: "Forgot password?",
        onclick: function () {
          error.hidden = true; message.textContent = "";
          if (!email.value.trim()) { error.textContent = "Type your email above first, then press \"Forgot password?\"."; error.hidden = false; return; }
          Renda.cloud.resetPassword(email.value.trim()).then(function (r) {
            if (r.error) { error.textContent = r.error; error.hidden = false; } else message.textContent = r.message;
          });
        } });
      buttons = [signInBtn, signUpBtn, googleBtn, forgotBtn];

      body.appendChild(h("p", { text: "Sign in to keep your habits safe and in sync across your devices. It's optional. Habits already on this device can be uploaded to your account the first time you sign in." }));
      body.appendChild(h("form", { class: "form", novalidate: true, onsubmit: function (e) { e.preventDefault(); run(Renda.cloud.signIn); } },
        error,
        h("div", { class: "field" }, h("label", { for: "acc-email", text: "Email" }), email),
        h("div", { class: "field" }, h("label", { for: "acc-password", text: "Password" }), password),
        h("div", { class: "btn-row start" }, signInBtn, signUpBtn, forgotBtn),
        message));
      body.appendChild(h("div", { class: "btn-row start" }, googleBtn));
    }

    function fillSignedIn(s) {
      body.appendChild(h("p", null, "Signed in as ", h("strong", { text: s.email })));
      body.appendChild(h("p", { class: "hint", role: "status", "aria-live": "polite", text: s.text || "Your changes are saved to your account automatically." }));
      if (s.error) body.appendChild(h("p", { class: "form-error", role: "alert", text: s.error }));

      body.appendChild(h("div", { class: "btn-row start" },
        h("button", { type: "button", class: "btn", text: "Sync now", onclick: function () { Renda.cloud.syncNow(); } }),
        h("button", { type: "button", class: "btn", text: "Sign out",
          onclick: function () {
            Renda.ui.confirm("Your habits stay on this device, but changes you make after signing out won't sync.",
              { title: "Sign out?", confirmText: "Sign out" }).then(function (yes) { if (yes) Renda.cloud.signOut(); });
          } })));
      var pwHolder = h("div", { hidden: true });
      body.appendChild(h("div", { class: "btn-row start" },
        h("button", { type: "button", class: "btn btn-quiet", text: "Change password", "aria-expanded": "false",
          onclick: function (e) {
            if (!pwHolder.firstChild) pwHolder.appendChild(passwordForm(function () { pwHolder.hidden = true; pwHolder.innerHTML = ""; }));
            pwHolder.hidden = !pwHolder.hidden;
            e.currentTarget.setAttribute("aria-expanded", String(!pwHolder.hidden));
            if (!pwHolder.hidden) document.getElementById("acc-newpw").focus();
          } })));
      body.appendChild(pwHolder);
      body.appendChild(h("div", { class: "btn-row start" },
        h("button", { type: "button", class: "btn btn-quiet", text: "Remove my data from the cloud",
          onclick: function () {
            Renda.ui.confirm("This deletes your account's saved copy from the cloud. Your data on this device stays. Because you're still signed in, it will upload again unless you sign out.",
              { title: "Remove cloud data?", confirmText: "Remove", danger: true }).then(function (yes) {
              if (!yes) return;
              Renda.cloud.deleteCloudData().then(function (r) { Renda.ui.toast(r.error || "Cloud copy removed"); });
            });
          } })));
      addDeleteAccount();
    }

    function addDeleteAccount() {
      body.appendChild(h("div", { class: "btn-row start" },
        h("button", { type: "button", class: "btn btn-danger", text: "Delete my account",
          onclick: function () {
            Renda.ui.confirm("This permanently deletes your login and everything saved in your account. It can't be undone. The habits on this device stay, and you can keep using Renda as a guest.",
              { title: "Delete your account?", confirmText: "Delete my account", danger: true }).then(function (yes) {
              if (!yes) return;
              Renda.cloud.deleteAccount().then(function (r) {
                Renda.ui.toast(r.error || "Your account was deleted");
              });
            });
          } })));
    }

    var stop = Renda.cloud.onChange(function () {
      if (!document.body.contains(section)) { stop(); return; }   // left this screen
      fill();
    });
    fill();
    return section;
  }

  // ======================= Your data =======================

  function dataSection(redraw) {
    var section = card("set-data", "Your data");
    var signedIn = Renda.cloud.getState().signedIn;
    section.appendChild(h("p", { text: signedIn
      ? "Your data is saved on this device and synced to your account. A backup file is still a good safety net."
      : "You're using Renda as a guest. Your data is saved only in this browser on this device. If you clear your browser data it will be gone, so download a backup now and then." +
        (Renda.cloud.isConfigured() ? " You can sign in under Account and sync to keep it safe in the cloud." : " Accounts and syncing across devices are optional and not switched on.") }));

    // Export
    section.appendChild(h("div", { class: "btn-row start" },
      h("button", { type: "button", class: "btn btn-primary", text: "Download a backup",
        onclick: function () {
          var json = JSON.stringify(Renda.storage.getData(), null, 2);
          var url = URL.createObjectURL(new Blob([json], { type: "application/json" }));
          var link = h("a", { href: url, download: "renda-backup-" + D.today() + ".json" });
          document.body.appendChild(link);
          link.click();
          link.remove();
          setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
          Renda.ui.toast("Backup downloaded");
        } })));

    // Import
    var file = h("input", { type: "file", id: "set-import", accept: ".json,application/json", class: "visually-hidden",
      onchange: function () {
        var chosen = file.files[0];
        file.value = "";
        if (!chosen) return;
        var reader = new FileReader();
        reader.onload = function () {
          var parsed;
          try { parsed = JSON.parse(reader.result); } catch (e) { Renda.ui.toast("That file isn't a valid backup."); return; }
          Renda.ui.confirm("Replace everything in Renda with this backup? Your current data will be overwritten.",
            { title: "Restore backup", confirmText: "Replace my data", danger: true }).then(function (yes) {
            if (!yes) return;
            var err = Renda.storage.replaceAll(parsed);
            if (err) { Renda.ui.toast(err); return; }
            Renda.theme.apply(Renda.theme.getCurrent());
            Renda.ui.toast("Backup restored");
            redraw();
          });
        };
        reader.readAsText(chosen);
      } });
    section.appendChild(h("div", { class: "btn-row start" },
      file,
      h("label", { class: "btn", for: "set-import", tabindex: "0", role: "button", text: "Restore from a backup",
        onkeydown: function (e) { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); file.click(); } } })));

    // Reset
    section.appendChild(h("div", { class: "btn-row start" },
      h("button", { type: "button", class: "btn btn-danger", text: "Erase all data",
        onclick: function () {
          Renda.ui.confirm("This permanently deletes all your habits, routines and history from this browser." +
            (Renda.cloud.getState().signedIn ? " You're signed in, so your account's copy will be erased too." : "") +
            " Download a backup first if you might want it back.",
            { title: "Erase everything?", confirmText: "Erase everything", danger: true }).then(function (yes) {
            if (!yes) return;
            Renda.storage.reset();
            Renda.theme.apply(Renda.theme.getCurrent());
            window.location.hash = "#/welcome";
            Renda.router.render();
          });
        } })));

    section.appendChild(h("p", { class: "hint", text: signedIn
      ? "Privacy: your data is stored in your own account on Supabase and is readable only by you. Nothing else leaves this browser."
      : "Privacy: while you're a guest, nothing you enter leaves this browser." }));
    return section;
  }

  Renda.screens.settings = { title: "Settings", render: render };
})();
