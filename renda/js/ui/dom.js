/* ==========================================================================
   dom.js - small helpers for building screens, shared by every UI file.

     Renda.ui.h(tag, props, ...children)   build an element safely
     Renda.ui.openDialog(title, build)     pop-up window
     Renda.ui.confirm(message, options)    "Are you sure?" -> Promise<true|false>
     Renda.ui.toast(message)               short message at the bottom

   h() sets text with textContent, so anything a user types (a habit name,
   say) can never be run as code.
   ========================================================================== */

(function () {
  function append(el, child) {
    if (child === null || child === undefined || child === false) return;
    if (Array.isArray(child)) { child.forEach(function (c) { append(el, c); }); return; }
    el.appendChild(child.nodeType ? child : document.createTextNode(String(child)));
  }

  // h("button", { class: "btn", onclick: fn, text: "Save" })
  // h("div", { class: "card" }, h("h2", { text: "Title" }), "plain text")
  function h(tag, props) {
    var el = document.createElement(tag);
    props = props || {};
    Object.keys(props).forEach(function (key) {
      var val = props[key];
      if (val === null || val === undefined || val === false) return;
      if (key === "class") el.className = val;
      else if (key === "text") el.textContent = val;
      else if (key === "style") el.setAttribute("style", val);
      else if (key.indexOf("on") === 0 && typeof val === "function") el.addEventListener(key.slice(2), val);
      else if (key === "value" || key === "checked" || key === "disabled" || key === "selected") el[key] = val;
      else el.setAttribute(key, val === true ? "" : val);
    });
    for (var i = 2; i < arguments.length; i++) append(el, arguments[i]);
    return el;
  }

  var dialogCounter = 0;

  // build(close) must return an element. Returns { close, el }.
  function openDialog(title, build) {
    var titleId = "dialog-title-" + (++dialogCounter);
    var dlg = h("dialog", { class: "dialog", "aria-labelledby": titleId });
    function close() { if (dlg.open) dlg.close(); }

    dlg.appendChild(h("div", { class: "dialog-head" },
      h("h2", { id: titleId, text: title }),
      h("button", { type: "button", class: "btn btn-quiet", "aria-label": "Close", onclick: close, text: "✕" })
    ));
    dlg.appendChild(h("div", { class: "dialog-body" }, build(close)));
    dlg.addEventListener("close", function () { dlg.remove(); });
    document.body.appendChild(dlg);
    dlg.showModal();
    // Put the cursor where the user will want it: the first field, or else the first button
    // (the browser would otherwise focus the close button)
    var first = dlg.querySelector(".dialog-body input:not([type=hidden]):not(:disabled), .dialog-body select:not(:disabled), .dialog-body textarea") ||
                dlg.querySelector(".dialog-body button:not(:disabled)");
    if (first) first.focus();
    return { close: close, el: dlg };
  }

  // Resolves true if the user confirms, false if they cancel or close the box
  function confirmBox(message, options) {
    options = options || {};
    return new Promise(function (resolve) {
      var box = openDialog(options.title || "Are you sure?", function (close) {
        return h("div", null,
          h("p", { text: message }),
          h("div", { class: "btn-row" },
            h("button", { type: "button", class: "btn", text: options.cancelText || "Cancel",
              onclick: function () { resolve(false); close(); } }),
            h("button", { type: "button", class: "btn " + (options.danger ? "btn-danger" : "btn-primary"),
              text: options.confirmText || "Confirm",
              onclick: function () { resolve(true); close(); } })
          )
        );
      });
      box.el.addEventListener("close", function () { resolve(false); });   // closed with Esc or the X
    });
  }

  var toastTimer = null;
  function toast(message) {
    var el = document.getElementById("toast");
    if (!el) return;
    el.textContent = message;
    el.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.classList.remove("show"); }, 3800);
  }

  // A small coloured label showing a category's icon and name
  function categoryPill(category) {
    if (!category) return null;
    return h("span", { class: "pill", style: "background:" + category.color },
      h("span", { "aria-hidden": "true", text: category.icon }), " " + category.name);
  }

  Renda.ui = {
    h: h, openDialog: openDialog, confirm: confirmBox, toast: toast, categoryPill: categoryPill
  };
})();
