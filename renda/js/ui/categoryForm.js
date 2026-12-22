/* ==========================================================================
   categoryForm.js - a small "new category" form (name, icon, colour).
   Used inside the habit form now and in Settings later.
   ========================================================================== */

(function () {
  var h = Renda.ui.h;

  // onCreated(category) is called after a category is saved
  function build(onCreated) {
    var chosenColor = Renda.categories.COLORS[0];
    var message = h("p", { class: "form-error", role: "alert", hidden: true });

    var nameInput = h("input", { type: "text", id: "newcat-name", maxlength: "30", autocomplete: "off" });
    var iconSelect = h("select", { id: "newcat-icon" },
      Renda.categories.ICONS.map(function (icon) { return h("option", { value: icon, text: icon }); }));

    var swatches = h("div", { class: "swatch-row", role: "radiogroup", "aria-label": "Colour" });
    Renda.categories.COLORS.forEach(function (color, index) {
      var radio = h("input", { type: "radio", name: "newcat-color", value: color, class: "visually-hidden",
        id: "newcat-color-" + index, checked: index === 0,
        onchange: function () { chosenColor = color; } });
      swatches.appendChild(h("label", { class: "swatch-choice", for: "newcat-color-" + index, title: "Colour " + (index + 1) },
        radio, h("span", { class: "swatch-dot", style: "background:" + color })));
    });

    function save() {
      var result = Renda.categories.create(nameInput.value, iconSelect.value, chosenColor);
      if (result.error) {
        message.textContent = result.error;
        message.hidden = false;
        return;
      }
      message.hidden = true;
      nameInput.value = "";
      Renda.ui.toast("Category added");
      onCreated(result.category);
    }

    return h("div", { class: "subform" },
      h("div", { class: "field" }, h("label", { for: "newcat-name", text: "Category name" }), nameInput),
      h("div", { class: "field" }, h("label", { for: "newcat-icon", text: "Icon" }), iconSelect),
      h("div", { class: "field" }, h("span", { class: "label", text: "Colour" }), swatches),
      message,
      h("button", { type: "button", class: "btn btn-primary", text: "Add category", onclick: save })
    );
  }

  Renda.ui.categoryForm = { build: build };
})();
