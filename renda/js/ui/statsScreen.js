/* ==========================================================================
   statsScreen.js - Statistics.

   Three different things are shown separately and labelled clearly:
     completion %   done / expected habits
     habits done    how many were ticked
     points         the scoring rewards
   Days with nothing scheduled or paused habits never count as missed.
   Comparisons and trends wait until there are at least 7 days of data,
   so early numbers can't mislead.
   ========================================================================== */

(function () {
  var h = Renda.ui.h;
  var D = Renda.dates;
  var MIN_DAYS = 7;
  var state = { month: null };

  function statusWords(status) {
    return status === "full" ? "all done" : status === "partial" ? "partly done"
      : status === "incomplete" ? "nothing done yet" : status === "future" ? "not yet" : "nothing scheduled";
  }

  function render(container) {
    if (!state.month) state.month = D.monthStart(D.today());
    draw(container);
  }

  function draw(container) {
    var today = D.today();
    var redraw = function () { draw(container); };
    var days = Renda.statistics.dataDays();
    var enough = days >= MIN_DAYS;

    container.innerHTML = "";
    container.appendChild(h("h1", { text: "Statistics" }));
    container.appendChild(h("p", { class: "page-intro", text: "Completion, habits done and points are different measures, so they are shown separately." }));

    // ----- summary tiles -----
    var weekFrom = D.weekStart(today);
    var tiles = h("div", { class: "tiles" },
      tile("Today", Renda.statistics.rangeSummary(today, today)),
      tile("This week", Renda.statistics.rangeSummary(weekFrom, today)),
      tile("This month", Renda.statistics.rangeSummary(D.monthStart(today), today)));
    container.appendChild(tiles);

    var all = Renda.statistics.allTime();
    container.appendChild(h("p", { class: "hint all-time", text: "All time: " + all.completed + " habits completed · " + all.points + " points" }));

    if (!enough) {
      container.appendChild(h("div", { class: "notice" }, h("span", {
        text: days === 0
          ? "Complete your first habit and your insights will start to build. Trends and comparisons appear after " + MIN_DAYS + " days."
          : "You have " + days + (days === 1 ? " day" : " days") + " of data. Trends and comparisons appear after " + MIN_DAYS + " days, so they don't mislead you." })));
    }

    container.appendChild(monthSection(redraw));

    // The remaining sections use the last (up to) 6 months
    var win = Renda.statistics.windowRange();
    var views = Renda.statistics.buildViews(win.from, win.to);
    container.appendChild(habitsSection(views, enough));
    container.appendChild(categoriesSection(views, enough));
    container.appendChild(routinesSection(views, enough));
  }

  function tile(label, s) {
    return h("div", { class: "tile" },
      h("h2", { class: "tile-label", text: label }),
      h("p", { class: "tile-big", text: s.percent === null ? "–" : s.percent + "%" }),
      h("p", { class: "hint", text: s.total ? s.done + " of " + s.total + " habits" : "Nothing scheduled" }),
      h("p", { class: "hint", text: s.points + (s.points === 1 ? " point" : " points") }));
  }

  // ======================= Monthly calendar =======================

  function monthSection(redraw) {
    var today = D.today();
    var thisMonth = D.monthStart(today);
    var cells = Renda.statistics.monthCells(state.month);
    var summary = Renda.statistics.rangeSummary(state.month, D.monthEnd(state.month));

    var section = h("section", { class: "card", "aria-labelledby": "month-title" });
    section.appendChild(h("div", { class: "month-nav" },
      h("button", { type: "button", class: "btn btn-quiet", text: "‹ Previous", "aria-label": "Previous month",
        onclick: function () { state.month = D.addMonths(state.month, -1); redraw(); } }),
      h("h2", { id: "month-title", "aria-live": "polite", text: D.formatMonth(state.month) }),
      h("button", { type: "button", class: "btn btn-quiet", text: "Next ›", "aria-label": "Next month", disabled: state.month >= thisMonth,
        onclick: function () { state.month = D.addMonths(state.month, 1); redraw(); } })));

    var head = h("tr", null, ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map(function (d) { return h("th", { scope: "col", text: d }); }));
    var body = h("tbody");
    var padded = cells.slice();
    while (padded.length % 7 !== 0) padded.push(null);
    for (var i = 0; i < padded.length; i += 7) {
      var row = h("tr");
      padded.slice(i, i + 7).forEach(function (cell) {
        var td = h("td");
        if (cell) {
          var label = D.formatLong(cell.date) + ": " + statusWords(cell.status) +
            (cell.total ? ", " + cell.done + " of " + cell.total + " habits" : "");
          var content = h("span", { class: "cal-num", text: String(D.dayOfMonth(cell.date)) });
          var classes = "cal-cell cal-" + cell.status + (cell.date === today ? " is-today" : "");
          td.appendChild(cell.future
            ? h("div", { class: classes, "aria-label": label, role: "img" }, content)
            : h("button", { type: "button", class: classes, "aria-label": label + ". Open this day.",
                onclick: function () { Renda.screens.home.goTo(cell.date); } }, content));
        }
        row.appendChild(td);
      });
      body.appendChild(row);
    }
    section.appendChild(h("table", { class: "calendar" }, h("thead", null, head), body));

    section.appendChild(h("ul", { class: "legend", "aria-label": "Legend" },
      legendItem("full", "All done"), legendItem("partial", "Partly done"),
      legendItem("incomplete", "Nothing done"), legendItem("none", "Nothing scheduled")));

    section.appendChild(h("p", { class: "hint",
      text: summary.total
        ? D.formatMonth(state.month) + ": " + summary.done + " of " + summary.total + " habits · " + summary.percent + "% · " + summary.points + " points"
        : "No habits were scheduled this month." }));
    return section;
  }

  function legendItem(status, text) {
    return h("li", null, h("span", { class: "legend-swatch cal-cell cal-" + status, "aria-hidden": "true" }), " " + text);
  }

  // ======================= Habits =======================

  // A tiny bar chart. Each bucket is { percent } (null = nothing was expected then).
  function barChart(buckets, caption, extraClass) {
    var wrap = h("div", { class: "week-bars " + (extraClass || ""), role: "img",
      "aria-label": caption + ", oldest first: " + buckets.map(function (w) { return w.percent === null ? "nothing scheduled" : w.percent + "%"; }).join(", ") });
    buckets.forEach(function (w) {
      wrap.appendChild(h("span", { class: "wbar" + (w.percent === null ? " empty" : ""), "aria-hidden": "true",
        style: "height:" + (w.percent === null ? 10 : Math.max(10, w.percent)) + "%" }));
    });
    return h("div", { class: "chart" }, wrap, h("span", { class: "bars-caption", "aria-hidden": "true", text: caption }));
  }

  function habitsSection(views, enough) {
    var section = h("section", { class: "section", "aria-labelledby": "sh-title" });
    section.appendChild(h("h2", { id: "sh-title", text: "Individual habits" }));
    var habits = Renda.habits.ordered();
    if (!habits.length) {
      section.appendChild(h("p", { class: "hint", text: "Your habits will appear here." }));
      return section;
    }
    var list = h("ul", { class: "plain-list" });
    habits.forEach(function (habit) {
      var s = Renda.statistics.habitStats(habit, views);
      var line = s.completedEver + (s.completedEver === 1 ? " completion" : " completions") + " in total";
      if (enough && s.percent !== null) line += " · " + s.percent + "% of expected days (last 6 months)";
      if (enough && s.weeksHit && s.weeksHit.closed) line += " · weekly goal met in " + s.weeksHit.hit + " of " + s.weeksHit.closed + " recent weeks";
      list.appendChild(h("li", { class: "card manage-card" },
        h("div", { class: "manage-main" },
          h("div", { class: "manage-title" }, h("strong", { text: habit.name }), Renda.ui.categoryPill(Renda.categories.getById(habit.categoryId))),
          h("p", { class: "hint", text: line })),
        enough ? h("div", { class: "charts" }, barChart(s.weeks, "Last 8 weeks"), barChart(s.months, "Last 6 months", "months")) : null));
    });
    section.appendChild(list);
    return section;
  }

  // ======================= Categories and routines =======================

  function categoriesSection(views, enough) {
    var section = h("section", { class: "section", "aria-labelledby": "sc-title" });
    section.appendChild(h("h2", { id: "sc-title", text: "Categories" }));
    if (!enough) { section.appendChild(h("p", { class: "hint", text: "Category comparisons appear after " + MIN_DAYS + " days of data." })); return section; }
    var stats = Renda.statistics.categoryStats(views);
    if (!stats.length) { section.appendChild(h("p", { class: "hint", text: "Nothing scheduled in the last 6 months." })); return section; }
    var list = h("ul", { class: "plain-list" });
    stats.forEach(function (c) {
      list.appendChild(h("li", { class: "bar-row" },
        h("div", { class: "bar-label" }, Renda.ui.categoryPill(c.category)),
        h("div", { class: "hbar", role: "img", "aria-label": c.category.name + ": " + c.percent + "% completed" },
          h("div", { class: "hbar-fill", style: "width:" + c.percent + "%" })),
        h("span", { class: "bar-value", text: c.percent + "% · " + c.points + " pts" }),
        h("p", { class: "hint bar-trend", text: trendText(c.trend) })));
    });
    section.appendChild(list);
    return section;
  }

  // "Up 8 points from last month" (this month is counted so far)
  function trendText(t) {
    if (t.current === null) return "Nothing scheduled in this category yet this month.";
    if (t.previous === null) return "This month so far: " + t.current + "%. Last month had nothing to compare with.";
    if (t.delta === 0) return "Same as last month (" + t.current + "% so far this month).";
    return (t.delta > 0 ? "Up " : "Down ") + Math.abs(t.delta) + " points from last month (" + t.current + "% so far this month, " + t.previous + "% last month).";
  }

  function routinesSection(views, enough) {
    var section = h("section", { class: "section", "aria-labelledby": "sr-title" });
    section.appendChild(h("h2", { id: "sr-title", text: "Routines" }));
    if (!enough) { section.appendChild(h("p", { class: "hint", text: "Routine comparisons appear after " + MIN_DAYS + " days of data." })); return section; }
    var list = h("ul", { class: "plain-list" });
    Renda.statistics.routineStats(views).forEach(function (r) {
      list.appendChild(h("li", { class: "card manage-card" },
        h("div", { class: "manage-main" },
          h("strong", { text: r.routine.name }),
          h("p", { class: "hint", text: r.days
            ? "Used on " + r.days + (r.days === 1 ? " day" : " days") + (r.percent !== null ? " · " + r.percent + "% of habits completed on those days" : "")
            : "Not used in the last 6 months" }))));
    });
    section.appendChild(list);
    return section;
  }

  Renda.screens.statistics = { title: "Statistics", render: render };
})();
