/* ==========================================================================
   dates.js - all date helpers live here.

   DATE STRATEGY (important):
   - A calendar day is always a plain text "YYYY-MM-DD" in the user's LOCAL
     time zone, e.g. "2026-11-17". We never use UTC for "which day is it",
     so a habit done at 23:30 counts for that evening, not tomorrow.
   - Exact moments (when you ticked a habit) are stored as ISO timestamps
     like "2026-11-17T22:30:12.000Z", which are unambiguous.
   - Weeks start on Monday.
   ========================================================================== */

(function () {
  function pad(n) { return n < 10 ? "0" + n : "" + n; }

  // Date object -> "YYYY-MM-DD" (local time)
  function fromDate(d) {
    return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate());
  }

  // "YYYY-MM-DD" -> Date object at 12:00 local time (noon avoids daylight-saving surprises)
  function parse(s) {
    var p = s.split("-");
    return new Date(Number(p[0]), Number(p[1]) - 1, Number(p[2]), 12, 0, 0);
  }

  function isValid(s) {
    if (typeof s !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
    return fromDate(parse(s)) === s;   // rejects things like 2026-02-31
  }

  function today() { return fromDate(new Date()); }
  function nowIso() { return new Date().toISOString(); }

  function addDays(s, n) {
    var d = parse(s);
    d.setDate(d.getDate() + n);
    return fromDate(d);
  }

  // Number of days from a to b (b - a). Negative if b is earlier.
  function diffDays(a, b) {
    var pa = a.split("-"), pb = b.split("-");
    var ua = Date.UTC(Number(pa[0]), Number(pa[1]) - 1, Number(pa[2]));
    var ub = Date.UTC(Number(pb[0]), Number(pb[1]) - 1, Number(pb[2]));
    return Math.round((ub - ua) / 86400000);
  }

  // 0 = Sunday ... 6 = Saturday
  function weekday(s) { return parse(s).getDay(); }

  // The Monday of the week containing s
  function weekStart(s) { return addDays(s, -((weekday(s) + 6) % 7)); }

  function dayOfMonth(s) { return Number(s.slice(8, 10)); }

  function daysInMonth(s) {
    var p = s.split("-");
    return new Date(Number(p[0]), Number(p[1]), 0).getDate();
  }

  function monthStart(s) { return s.slice(0, 8) + "01"; }
  function monthEnd(s) { return s.slice(0, 8) + pad(daysInMonth(s)); }

  // Move a date's month forward/back and return the 1st of that month
  function addMonths(s, n) {
    var d = parse(monthStart(s));
    d.setMonth(d.getMonth() + n);
    return fromDate(d);
  }

  // Every date from `from` to `to`, inclusive
  function range(from, to) {
    var out = [];
    var cur = from;
    while (cur <= to) { out.push(cur); cur = addDays(cur, 1); }
    return out;
  }

  function min(a, b) { return a < b ? a : b; }
  function max(a, b) { return a > b ? a : b; }

  // ---- Display formatting ----
  function formatLong(s) {
    return parse(s).toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "long" });
  }
  function formatShort(s) {
    return parse(s).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" });
  }
  function formatMonth(s) {
    return parse(s).toLocaleDateString(undefined, { month: "long", year: "numeric" });
  }
  function weekdayShort(s) {
    return parse(s).toLocaleDateString(undefined, { weekday: "short" });
  }

  Renda.dates = {
    fromDate: fromDate, parse: parse, isValid: isValid,
    today: today, nowIso: nowIso,
    addDays: addDays, diffDays: diffDays,
    weekday: weekday, weekStart: weekStart,
    dayOfMonth: dayOfMonth, daysInMonth: daysInMonth,
    monthStart: monthStart, monthEnd: monthEnd, addMonths: addMonths,
    range: range, min: min, max: max,
    formatLong: formatLong, formatShort: formatShort,
    formatMonth: formatMonth, weekdayShort: weekdayShort
  };
})();
