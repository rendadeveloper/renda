/* ==========================================================================
   statistics.js - progress numbers, built on the day views in daily.js.

   Three different things are always kept apart:
     completion %       completed expected habits / expected habits
     completed habits   how many were ticked off
     points             the scoring from scoring.js
   Unscheduled and paused days are never in the "expected" total, so they
   can never look like missed days.
   ========================================================================== */

(function () {
  var D = Renda.dates;
  var MAX_DAYS = 183;  // about 6 months: how far back the per-habit, category and routine views look

  function percentOf(done, total) { return total ? Math.round((done * 100) / total) : null; }

  // { date: dayView } for every date in the range
  function buildViews(from, to) {
    var views = {};
    D.range(from, to).forEach(function (d) { views[d] = Renda.daily.getDayView(d); });
    return views;
  }

  // Add up a range of days. Days after today are ignored.
  function rangeSummary(from, to, existingViews) {
    to = D.min(to, D.today());
    var done = 0, total = 0, points = 0, days = 0;
    D.range(from, to).forEach(function (d) {
      var v = existingViews && existingViews[d] ? existingViews[d] : Renda.daily.getDayView(d);
      done += v.done; total += v.total; points += v.points;
      if (v.total > 0) days++;
    });
    return { from: from, to: to, done: done, total: total, points: points, daysWithHabits: days, percent: percentOf(done, total) };
  }

  function firstDataDate() {
    var first = null;
    Renda.storage.getData().completions.forEach(function (c) {
      if (first === null || c.date < first) first = c.date;
    });
    return first;
  }

  // How many days of data exist (from the first completion until today)
  function dataDays() {
    var first = firstDataDate();
    return first ? D.diffDays(first, D.today()) + 1 : 0;
  }

  function allTime() {
    var completions = Renda.storage.getData().completions;
    var points = 0;
    completions.forEach(function (c) { points += c.points; });
    return { completed: completions.length, points: points };
  }

  // The window (up to 90 days) that per-habit / per-category / per-routine numbers use
  function windowRange() {
    var today = D.today();
    var earliest = today;
    Renda.habits.all().forEach(function (h) { if (h.startDate < earliest) earliest = h.startDate; });
    var first = firstDataDate();
    if (first && first < earliest) earliest = first;
    return { from: D.max(earliest, D.addDays(today, -(MAX_DAYS - 1))), to: today };
  }

  // Numbers for one habit, taken from the day views
  function habitStats(habit, views) {
    var today = D.today();
    var done = 0, total = 0;
    Object.keys(views).forEach(function (d) {
      views[d].items.forEach(function (it) {
        if (it.habit.id !== habit.id || !it.counted) return;
        total++;
        if (it.completion) done++;
      });
    });

    // Last 8 weeks, one bar per week (null = nothing expected that week)
    var weeks = [];
    var thisMonday = D.weekStart(today);
    for (var i = 7; i >= 0; i--) {
      var start = D.addDays(thisMonday, -7 * i);
      var wDone = 0, wTotal = 0;
      D.range(start, D.min(D.addDays(start, 6), today)).forEach(function (d) {
        if (!views[d]) return;
        views[d].items.forEach(function (it) {
          if (it.habit.id !== habit.id || !it.counted) return;
          wTotal++;
          if (it.completion) wDone++;
        });
      });
      weeks.push({ start: start, done: wDone, total: wTotal, percent: percentOf(wDone, wTotal) });
    }

    // Last 6 months, one bar per month (null = nothing expected that month)
    var months = [];
    var thisMonth = D.monthStart(today);
    for (var mi = 5; mi >= 0; mi--) {
      var mStart = D.addMonths(thisMonth, -mi);
      var mDone = 0, mTotal = 0;
      D.range(mStart, D.min(D.monthEnd(mStart), today)).forEach(function (d) {
        if (!views[d]) return;
        views[d].items.forEach(function (it) {
          if (it.habit.id !== habit.id || !it.counted) return;
          mTotal++;
          if (it.completion) mDone++;
        });
      });
      months.push({ start: mStart, done: mDone, total: mTotal, percent: percentOf(mDone, mTotal) });
    }

    // For "N times per week" habits: how many finished weeks hit the target?
    var weeksHit = null;
    if (Renda.scheduling.isFlex(habit, today)) {
      var dates = Renda.completions.datesForHabit(habit.id);
      var hit = 0, closed = 0;
      for (var w = 1; w <= 12; w++) {
        var ws = D.addDays(thisMonday, -7 * w);
        var p = Renda.scheduling.weekProgress(habit, ws, dates);
        if (p.target > 0) { closed++; if (p.done >= p.target) hit++; }
      }
      weeksHit = { hit: hit, closed: closed };
    }

    return {
      habit: habit,
      completedEver: Renda.completions.forHabit(habit.id).length,
      done: done, total: total, percent: percentOf(done, total),
      weeks: weeks, months: months, weeksHit: weeksHit
    };
  }

  // Per category: totals over the window, plus how this month compares with last month
  function categoryStats(views) {
    var today = D.today();
    var thisMonth = D.monthStart(today);
    var lastMonth = D.addMonths(thisMonth, -1);
    var map = {};
    Object.keys(views).forEach(function (d) {
      var monthKey = D.monthStart(d);
      views[d].items.forEach(function (it) {
        if (!it.counted) return;
        var id = it.habit.categoryId;
        var m = map[id] = map[id] || { done: 0, total: 0, points: 0, byMonth: {} };
        var bm = m.byMonth[monthKey] = m.byMonth[monthKey] || { done: 0, total: 0 };
        m.total++; bm.total++;
        if (it.completion) { m.done++; bm.done++; m.points += it.completion.points; }
      });
    });
    return Renda.categories.list().map(function (cat) {
      var m = map[cat.id] || { done: 0, total: 0, points: 0, byMonth: {} };
      var cur = m.byMonth[thisMonth], prev = m.byMonth[lastMonth];
      var curPct = cur && cur.total ? percentOf(cur.done, cur.total) : null;
      var prevPct = prev && prev.total ? percentOf(prev.done, prev.total) : null;
      return {
        category: cat, done: m.done, total: m.total, points: m.points, percent: percentOf(m.done, m.total),
        trend: { current: curPct, previous: prevPct, delta: curPct !== null && prevPct !== null ? curPct - prevPct : null }
      };
    }).filter(function (c) { return c.total > 0; });
  }

  // How often each routine was used, and how the days went with it
  function routineStats(views) {
    var explicit = Renda.storage.getData().dayRoutine;
    var map = {};
    Object.keys(views).forEach(function (d) {
      var v = views[d];
      if (!explicit[d] && v.done === 0) return;   // a day nobody used the app isn't a "routine day"
      var m = map[v.routineId] = map[v.routineId] || { days: 0, done: 0, total: 0 };
      m.days++; m.done += v.done; m.total += v.total;
    });
    return Renda.routines.list().map(function (r) {
      var m = map[r.id] || { days: 0, done: 0, total: 0 };
      return { routine: r, days: m.days, done: m.done, total: m.total, percent: percentOf(m.done, m.total) };
    });
  }

  // One month as a grid of cells. Weeks start on Monday.
  function monthCells(monthStartDate) {
    var today = D.today();
    var first = D.monthStart(monthStartDate);
    var last = D.monthEnd(monthStartDate);
    var cells = [];
    var lead = (D.weekday(first) + 6) % 7;   // empty cells before the 1st
    for (var i = 0; i < lead; i++) cells.push(null);
    D.range(first, last).forEach(function (d) {
      if (d > today) { cells.push({ date: d, future: true, status: "future", done: 0, total: 0, points: 0 }); return; }
      var v = Renda.daily.getDayView(d);
      cells.push({ date: d, future: false, status: v.status, done: v.done, total: v.total, points: v.points });
    });
    return cells;
  }

  Renda.statistics = {
    percentOf: percentOf,
    buildViews: buildViews, rangeSummary: rangeSummary,
    firstDataDate: firstDataDate, dataDays: dataDays, allTime: allTime,
    windowRange: windowRange,
    habitStats: habitStats, categoryStats: categoryStats, routineStats: routineStats,
    monthCells: monthCells
  };
})();
