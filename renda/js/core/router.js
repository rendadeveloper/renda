/* ==========================================================================
   router.js - shows the right screen for the current address.

   We use the "hash" part of the URL (index.html#/home, #/settings ...).
   It works when you simply open index.html from your disk, and the
   browser's Back button works for free.

   First-time visitors are sent to the welcome screen until they finish
   (or skip) the short setup.
   ========================================================================== */

(function () {
  var DEFAULT_ROUTE = "home";

  function currentRoute() {
    var name = window.location.hash.replace("#/", "");   // "#/statistics" -> "statistics"
    var onboarded = Renda.storage.getSettings().onboarded;
    if (!onboarded) return "welcome";
    if (name === "welcome" || !Renda.screens[name]) return DEFAULT_ROUTE;
    return name;
  }

  function render() {
    var name = currentRoute();
    var screen = Renda.screens[name];
    var container = document.getElementById("screen");

    document.body.classList.toggle("is-onboarding", name === "welcome");

    // Draw the screen. If something goes wrong, say so instead of showing a blank page.
    container.innerHTML = "";
    try {
      screen.render(container);
    } catch (e) {
      container.innerHTML = "";
      var box = document.createElement("div");
      box.className = "form-error";
      box.setAttribute("role", "alert");
      box.textContent = "Sorry, this screen hit a problem: " + e.message;
      container.appendChild(box);
      if (window.console) console.error(e);
    }

    // Highlight the matching navigation link
    document.querySelectorAll(".nav-link").forEach(function (link) {
      if (link.dataset.route === name) link.setAttribute("aria-current", "page");
      else link.removeAttribute("aria-current");
    });

    // Update the tab title, and move focus to the new screen (helps screen-reader users)
    document.title = screen.title + " - Renda";
    container.focus();
    window.scrollTo(0, 0);
  }

  function start() {
    window.addEventListener("hashchange", render);
    render();
  }

  Renda.router = { start: start, render: render };
})();
