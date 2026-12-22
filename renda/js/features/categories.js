/* ==========================================================================
   categories.js - habit categories (name, icon, subtle colour).
   ========================================================================== */

(function () {
  var ICONS = ["🌿", "💪", "🫧", "💼", "📚", "🌸", "💬", "🎨", "💰", "🌱",
               "🍎", "🧘", "🏃", "🎵", "🏠", "✈️", "🐾", "☕", "🌙", "✨"];
  var COLORS = ["#dfe8d8", "#f0d9d2", "#d8e6ea", "#e4dfd3", "#e0dcec",
                "#f2dce0", "#f3e6cf", "#e8dbea", "#e2e8d0", "#d6e9df"];

  function D() { return Renda.storage.getData(); }

  function list() { return D().categories; }

  function getById(id) {
    for (var i = 0; i < D().categories.length; i++) {
      if (D().categories[i].id === id) return D().categories[i];
    }
    return null;
  }

  // Returns { category } or { error }
  function create(name, icon, color) {
    name = (name || "").trim();
    if (!name) return { error: "Give the category a name." };
    var taken = D().categories.some(function (c) { return c.name.toLowerCase() === name.toLowerCase(); });
    if (taken) return { error: "A category with that name already exists." };
    var cat = { id: Renda.ids.make("cat"), name: name, icon: icon || ICONS[0], color: color || COLORS[0], builtin: false };
    D().categories.push(cat);
    Renda.storage.save();
    return { category: cat };
  }

  function isInUse(id) {
    return D().habits.some(function (h) { return !h.deleted && h.categoryId === id; });
  }

  // Only your own categories that no habit uses can be removed. Returns an error text or null.
  function remove(id) {
    var cat = getById(id);
    if (!cat) return "Category not found.";
    if (cat.builtin) return "Built-in categories can't be removed.";
    if (isInUse(id)) return "Some habits still use this category.";
    D().categories = D().categories.filter(function (c) { return c.id !== id; });
    Renda.storage.save();
    return null;
  }

  Renda.categories = { ICONS: ICONS, COLORS: COLORS, list: list, getById: getById, create: create, isInUse: isInUse, remove: remove };
})();
