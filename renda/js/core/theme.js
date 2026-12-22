/* ==========================================================================
   theme.js - the list of available themes, and applying/saving the choice.
   The actual colours live in css/themes.css.
   ========================================================================== */

(function () {
  // To add a theme: add a block in themes.css, then add it here.
  var THEMES = [
    {
      id: "blush",
      name: "Blush",
      note: "Muted pink, beige and white",
      swatches: ["#faf5f0", "#f1dfdf", "#a55a67"]
    },
    {
      id: "mono",
      name: "Mono",
      note: "Neutral white and black",
      swatches: ["#ffffff", "#ececec", "#141414"]
    }
  ];

  var DEFAULT_THEME = "blush";

  function isValid(id) {
    return THEMES.some(function (t) { return t.id === id; });
  }

  function getCurrent() {
    var saved = Renda.storage.getSettings().theme;
    return isValid(saved) ? saved : DEFAULT_THEME;
  }

  // Switch the look immediately and remember the choice
  function apply(id) {
    if (!isValid(id)) id = DEFAULT_THEME;
    document.documentElement.setAttribute("data-theme", id);
    Renda.storage.updateSettings({ theme: id });
  }

  Renda.theme = {
    list: THEMES,
    getCurrent: getCurrent,
    apply: apply
  };
})();
