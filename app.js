/* Dept 12 Dashboard — browser client (one IIFE).
   BUILT FILE: do not edit app.js. Edit the section files in src/js/ (one per
   ═══ banner below), then run `node build.js`; `node build.js --check` fails
   if app.js is out of date. Data access goes through api() in supabase-api.js. */
(function () {
"use strict";
/* ═══ 01-core ═══ */
var $ = function (s) { return document.querySelector(s); };
var $$ = function (s) { return [].slice.call(document.querySelectorAll(s)); };
/* Small inline-SVG icon set (D172, redline 05) — a dense toolbar was reading
   as pure text ("Sync mileage", "Sync delivery dates"), which reads
   correctly but scans slowly. Hand-drawn, not a webfont/icon library (D24
   dependency-free) — 12px, stroke-based, colored with currentColor so an
   icon inherits whatever color/state its button already has for free (no
   separate hover/disabled styling needed). Kept to the handful actually
   used in compact app controls; not a general-purpose icon system. */
var NAV_ICONS = {
  person: '<svg width="20" height="20" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round"><circle cx="8" cy="3.3" r="1.9"/><path d="M4.2 7.6c.4-1.3 1.7-1.9 3.8-1.9s3.4.6 3.8 1.9"/><circle cx="8" cy="11.2" r="4"/><circle cx="8" cy="11.2" r=".9"/><path d="M4.1 10.4l2.9.6M11.9 10.4L9 11M8 12.1v3.1"/></svg>',
  chat: '<svg width="19" height="19" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round"><path d="M2.5 3.5h11a1 1 0 0 1 1 1v6a1 1 0 0 1-1 1H7l-3 2.5v-2.5H2.5a1 1 0 0 1-1-1v-6a1 1 0 0 1 1-1z"/><path d="M4.5 6.5h7M4.5 8.8h4.5"/></svg>',
  sync: '<svg width="12" height="12" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"><path d="M2 8a6 6 0 0 1 10.2-4.2M14 8a6 6 0 0 1-10.2 4.2M12 2v3h-3M4 14v-3h3"/></svg>',
  calendar: '<svg width="12" height="12" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="3" width="12" height="11" rx="1.5"/><path d="M2 6.5h12M5 1.5v3M11 1.5v3"/></svg>',
  copy: '<svg width="11" height="11" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"><rect x="5" y="5" width="8" height="8" rx="1"/><path d="M3 11H2.5A1.5 1.5 0 0 1 1 9.5v-7A1.5 1.5 0 0 1 2.5 1h7A1.5 1.5 0 0 1 11 2.5V3"/></svg>',
  orderPanel: '<svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"><rect x="1.5" y="2" width="13" height="12" rx="1"/><path d="M10.5 2v12M5 8h4M7 6l2 2-2 2"/></svg>',
  pdf: '<svg width="15" height="18" viewBox="0 0 16 20" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round"><path d="M2 1.5h8L14 5.5V18.5H2z"/><path d="M10 1.5v4h4"/><path d="M4.6 15v-3.6h1.3a1 1 0 0 1 0 2H4.6M8 15v-3.6h.9a1.8 1.8 0 0 1 0 3.6zM11.6 15v-3.6h1.8M11.6 13h1.4" stroke-width="0.9"/></svg>',
  empty: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="18" height="18" rx="2"/><path d="M8 12h8"/></svg>'
};
function icon(name) {
  return '<span class="ico" aria-hidden="true">' + (NAV_ICONS[name] || "") + "</span>";
}
/* Designed empty state (D172, redline 07) — three specific spots that
   previously just rendered nothing (an empty Staging rail, a Database grid
   with zero rows, Billing's unmatched-documents queue at zero), not a
   general pattern sprinkled everywhere. One line of copy + a small glyph
   instead of blank space. */
function emptyStateHtml(text) {
  return '<div class="empty-state">' + icon("empty") + "<span>" + esc(text) + "</span></div>";
}
function esc(s) {
  return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
    return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
  });
}
/* Values that go into a style="" attribute come from the database, so they are checked before use: a color must be a real hex
   color (#rgb to #rrggbbaa), a font list may only hold letters, digits, spaces, commas, quotes and hyphens, a border style is one of
   four words. Anything else is dropped (the default look is used), so a stored value can never break out of the attribute. */
function isHex(c) { return typeof c === "string" && /^#([0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/i.test(c); }
function cssHex(c) { return isHex(c) ? c : ""; }
function cssFont(f) { f = String(f == null ? "" : f); return f.length <= 160 && /^[A-Za-z0-9 ,'-]*$/.test(f) ? f : ""; }
/* One CSV cell. A value that starts with = + - @ (or a tab / return) would run as a formula in Excel, so it gets a leading ' and
   is shown as text; a plain number (negative ones too) is left alone. Commas, quotes and line breaks are quoted as usual. */
function csvCell(v) {
  var c = v == null ? "" : String(v);
  if (/^[=+\-@\t\r]/.test(c) && !/^-?\d+(\.\d+)?$/.test(c)) c = "'" + c;
  return /[",\n\r]/.test(c) ? '"' + c.replace(/"/g, '""') + '"' : c;
}
function cssBorderStyle(s) { return /^(solid|dashed|dotted|double)$/.test(s) ? s : "solid"; }
/* Database/sheet cell display (D123): a cell whose ENTIRE trimmed value is a
   URL renders as a real clickable link (new tab, so it never steals the
   cell-select/type-to-edit click) instead of plain text. Only a whole-value
   match — no partial-sentence URL detection — so a note that happens to
   mention a URL mid-sentence stays plain text. Every render/repaint path
   that writes a data-field cell's body must go through this, not esc()
   directly or a bare .textContent write, or the link silently reverts to
   plain text the next time that cell repaints (fill, paste, live edit). */
var CELL_URL_RE = /^(https?:\/\/\S+|www\.\S+\.\S+)$/i;
function cellDisplayHtml(val) {
  var v = val == null ? "" : String(val), t = v.trim();
  if (!t || !CELL_URL_RE.test(t)) return esc(v);
  var href = /^https?:\/\//i.test(t) ? t : "https://" + t;
  return '<a class="cell-link" href="' + esc(href) + '" target="_blank" rel="noopener noreferrer">' + esc(v) + "</a>";
}
/* Readable text color on a filled swatch/chip (D66) — luminance threshold. */
function textOn(hex) {
  if (!hex || hex.charAt(0) !== "#" || hex.length < 7) return "";
  var r = parseInt(hex.slice(1, 3), 16), g = parseInt(hex.slice(3, 5), 16), b = parseInt(hex.slice(5, 7), 16);
  return (0.299 * r + 0.587 * g + 0.114 * b) > 150 ? "#1a1a1a" : "#ffffff";
}
/* CSS supports #RRGGBBAA, which keeps color and opacity together in existing
   text/JSON fields without a schema change. Older six-digit colors stay opaque. */
function colorBase(color) {
  return /^#[0-9a-f]{6}(?:[0-9a-f]{2})?$/i.test(color || "") ? color.slice(0, 7) : "#888888";
}
function colorOpacity(color) {
  if (!/^#[0-9a-f]{8}$/i.test(color || "")) return 100;
  return Math.round(parseInt(color.slice(7, 9), 16) * 100 / 255);
}
function colorWithOpacity(color, opacity) {
  var base = colorBase(color), pct = Math.max(0, Math.min(100, Number(opacity)));
  if (pct >= 100) return base;
  return base + Math.round(pct * 255 / 100).toString(16).padStart(2, "0");
}
function toast(m, bad) {
  var t = $("#toast"); t.textContent = m;
  t.className = "show" + (bad ? " bad" : "");
  clearTimeout(t._h); t._h = setTimeout(function () { t.className = ""; }, 3200);
}
/* api(path, body) — the one data-access choke point — now lives in
   supabase-api.js, which maps each old "/api/<path>" route onto Supabase
   (REST, RPC, Storage, or an Edge Function). Expose DB to it so it can
   label History events with the right section. */
window.DEPT12_DB = function () { return DB; };
function b64FromBytes(bytes) {
  var s = "", C = 0x8000;
  for (var i = 0; i < bytes.length; i += C) s += String.fromCharCode.apply(null, bytes.subarray(i, i + C));
  return btoa(s);
}
function bytesFromB64(b64) {
  var bin = atob(b64), a = new Uint8Array(bin.length);
  for (var i = 0; i < bin.length; i++) a[i] = bin.charCodeAt(i);
  return a;
}

/* YEAR is the year the Scheduler board, Internal Order Tracker, and External
   Order Tracker are showing (D117 added External). It's switchable (D52) so
   several years coexist — the eventual 2024→today backfill lands in the same
   UI. Defaults to the real current year (clamped into the available range).
   TODAY stays the real date; when the demo data year differs it's pinned so
   the "today" row still lands on data.

   The range always covers 2024 through real-current-year+1, but Nate wants
   direct control rather than waiting on the clock to roll over (D117) — +
   Add Year appends the next year explicitly and persists it per device
   (EXTRA_YEARS, localStorage), so it doesn't disappear on reload and doesn't
   need a server round trip (this only widens what the picker offers; the
   underlying order data was never restricted by it). */
var EXTRA_YEARS = (function () {
  try { var ys = JSON.parse(localStorage.getItem("extraYears") || "[]"); return Array.isArray(ys) ? ys : []; }
  catch (e) { return []; }
})();
function availableYears() {
  var now = +pacificToday().slice(0, 4), max = Math.max(now + 1, 2026);
  EXTRA_YEARS.forEach(function (y) { if (y > max) max = y; });
  var ys = [];
  for (var y = 2024; y <= max; y++) ys.push(y);
  return ys;
}
var YEAR = (function () {
  var now = +pacificToday().slice(0, 4), ys = availableYears();
  return ys.indexOf(now) >= 0 ? now : 2026;
})();
/* Today is the date in Oregon (Pacific time), not UTC: in UTC the date turns over at 4 or 5 PM here, and an evening ELD pull
   would then treat the day that is still running as finished. A tab left open overnight picks up the new date by itself. */
function pacificToday() {
  try { return new Date().toLocaleDateString("en-CA", { timeZone: "America/Los_Angeles" }); }
  catch (e) { var d = new Date(); return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0"); }
}
var TODAY = pacificToday();
/* One money format and one date format for the whole dashboard (DESIGN: Formats): $1,234.50 (always two decimals, -$ for a
   negative) and MM/DD/YYYY. isoToMdy() does the same for a stored YYYY-MM-DD date. */
function fmtMoney(n) {
  n = Number(n); if (!isFinite(n)) return "\u2014";
  return (n < 0 ? "-$" : "$") + Math.abs(n).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}
function fmtDate(d) { return String(d.getMonth() + 1).padStart(2, "0") + "/" + String(d.getDate()).padStart(2, "0") + "/" + d.getFullYear(); }
setInterval(function () {
  var t = pacificToday();
  if (t !== TODAY) { TODAY = t; if (typeof render === "function" && typeof DB !== "undefined" && DB) render(); }
}, 60000);
function addNextYear() {
  var ys = availableYears(), next = ys[ys.length - 1] + 1;
  EXTRA_YEARS.push(next);
  localStorage.setItem("extraYears", JSON.stringify(EXTRA_YEARS));
  YEAR = next;
  render();
}
/* A <select> of the available years, reused on the Scheduler, Internal
   Orders, and External Orders so switching year anywhere is consistent
   (same YEAR global). "+ Add Year" rides as the trailing option instead of
   a standing separate button (D117 follow-up) — Nate clicks it once a year,
   so it shouldn't sit next to the select the other 364 days. */
function yearPicker() {
  return '<select id="year-pick" class="btn" title="Year">' + availableYears().map(function (y) {
    return '<option value="' + y + '"' + (y === YEAR ? " selected" : "") + ">" + y + "</option>";
  }).join("") + '<option value="__add__">+ Add Year…</option></select>';
}
function orderYearCode(o) {
  if (o.order_period) return String(o.order_period).slice(2, 4);
  var m = String(o.rexius_order_no || "").match(/^..-(0[1-9]|1[0-2])(\d{2})-/);
  return m ? m[2] : null;
}
/* A copied/blank Bag Order has no order_period and no rexius_order_no yet
   (D30's Copy button deliberately leaves those unique-per-load fields
   blank, and api_copy_order sets no year field at all) — orderYearCode(o)
   returns null for it, which used to fail `=== yy` and silently vanish the
   row from every year's tracker until it got a real number (found live,
   D261: copying a Bag Order made the copy un-openable from the tracker —
   it still existed, still counted toward the nav badge, just had nowhere
   to click). Same missing safeguard `externalOrderInYear` already has for
   this exact scenario — a year filter shouldn't hide a live row just
   because it doesn't have a date/number yet. */
function internalOrderInYear(o, yy) {
  var code = orderYearCode(o);
  return !code || code === yy;
}
/* External's own order numbers are hand-typed from Solomon (D117), so there is
   no reliable year to parse out of them. Year filtering goes by order_date. An order
   with no order_date yet always shows regardless of the selected year — the
   existing "keep the live workflow independent of dates" rule
   (externalOrderCompare) already protects incomplete/live rows from being
   sorted away by date; a year filter shouldn't quietly hide them either. */
function externalOrderInYear(o, year) {
  return !o.order_date || +String(o.order_date).slice(0, 4) === year;
}

var DB = null, SEC = "dispatch", SUB = "sched", SEL = null, EDITING = null;
var schedNode = null, DRAG = null, Q = "", DRIVER_VIEW = null;
/* Outside-carrier Scheduler lane (D115) — a fixed, non-truck pseudo-column
   pinned to the far right, client-side only (never a real trucks row, never
   sent as a truck_id to the server). CARRIER_TID is just the cell-key
   identity that cellKey()/CELLS/schedCellHtml already work with generically. */
var CARRIER_TID = "carrier";
var STAGED = [], GROUP = [];
/* Excel-style row selection for the Database grids (D50): each grid tracks its
   selected row ids and a shift-range anchor. Selection is applied directly to
   the DOM (no re-render), so it survives cell edits within the same view. */
var ROWSEL = {}, ROWSEL_ANCHOR = {};
/* Click-and-drag range select across the numbered gutter (D193, Nate:
   "i cant drag and select mroe than one order in the orders tab i need
   that fixed") — mousedown on a plain (no-modifier) gutter cell arms
   ROWDRAG; mousemove into another gutter cell in the same grid extends the
   selection live, the same range math Shift+click already does. Shared by
   every numbered gutter (Database grids and all three order trackers) since
   they're all `[data-rowsel]`/`handleRowSel` under the hood. */
var ROWDRAG = null, ROWDRAG_MOVED = false, ROWSEL_SUPPRESS_CLICK = false;
/* Per-grid view sort (Nate's ask) — a toolbar "Sort" control, session-only
   (not persisted, doesn't touch sort_order). {fieldId, dir} keyed by grid
   key; a grid with no entry renders in its stored/manual order. */
var GRIDSORT = {};
/* Set by addLocationModal(name, target) when it's opened from a loccombo's
   "+Create" instead of Pick/Drop List's own toolbar — {oid, field} to also
   assign onto once the location is saved, or null for a bare add. */
var MODAL_LOC_TARGET = null;
var MODAL_CUST_TARGET = null;   // set by addCustomerModal(kind, target) when opened from an order's Customer / Broker box
/* The <input> a loccombo/partycombo suggestion panel is currently open for
   (see locSuggestPanel, 03-drawer-billing.js) — the panel itself is a
   single shared element parked in document.body, not a per-combo child,
   so pick handlers read this instead of DOM-walking up from the clicked
   option. */
var SUGGEST_INPUT = null;

/* Rolling driver handoff window (D98). This is deliberately separate from the
   old Monday-based cwDays preference: the new workflow starts on a chosen date,
   defaults to 3 visible delivery days, and skips empty weekends. */
var CW_DAYS = Math.max(1, Math.min(14, parseInt(localStorage.getItem("cwDaysRolling"), 10) || 3));
var CW_START = (function () {
  // A saved start that isn't a real day (like 2026-02-29) would break every
  // date calculation and the database request: fall back to today.
  var v = localStorage.getItem("cwStart"), m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(v || "");
  var d = m && new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]));
  var ok = d && d.getUTCFullYear() === +m[1] && d.getUTCMonth() === +m[2] - 1 && d.getUTCDate() === +m[3];
  if (!ok && v) localStorage.removeItem("cwStart");
  return ok ? v : TODAY;
})();
var WEEKEND_ON = (function () {
  try { return JSON.parse(localStorage.getItem("weekendActive") || "{}"); } catch (e) { return {}; }
})();
/* D170: the internal freight rate/minimum controls on the Orders toolbar
   collapse behind an arrow by default — Nate: "otherwise itll be annoying
   for me to look at." Per-device, like every other toolbar UI preference. */

/* ── UI preferences (D54) ────────────────────────────────────────────────────
   Persisted in localStorage until there's a per-user settings store (arrives
   with Supabase Auth). Applied to :root so the whole app follows. */
var DEFAULT_ACCENT = "#3F7D3A";
/* Ten curated accents are the first-choice experience. Every swatch passes
   the same light/dark contrast guard as a custom color, so switching themes
   later cannot make primary controls disappear. */
var ACCENT_PRESETS = [
  ["#3F7D3A", "Forest"], ["#6B8E23", "Moss"], ["#2F7F68", "Evergreen"],
  ["#118A8A", "Teal"], ["#3F72A8", "Lake"], ["#775FC0", "Violet"],
  ["#C2417B", "Berry"], ["#B34B40", "Brick"], ["#E2510B", "Ember"],
  ["#9B6A00", "Ochre"]
];
/* Font choices — all system-available stacks (no external fonts; the app is
   offline/CSP-locked). --mono is left alone so tabular/label text stays mono.
   Shared by Settings (whole-app --font) AND the toolbar's per-cell font picker
   (D78), so every stack must degrade gracefully across macOS/Windows. */
var FONTS = [
  ["", "System"],
  ["Arial,Helvetica,sans-serif", "Arial"],
  ["'Helvetica Neue',Helvetica,Arial,sans-serif", "Helvetica"],
  ["'Trebuchet MS',Verdana,sans-serif", "Trebuchet"],
  ["Verdana,Geneva,sans-serif", "Verdana"],
  ["Tahoma,Geneva,sans-serif", "Tahoma"],
  ["'Gill Sans','Gill Sans MT',Calibri,sans-serif", "Gill Sans"],
  ["Optima,Candara,'Segoe UI',sans-serif", "Optima"],
  ["Futura,'Century Gothic','Trebuchet MS',sans-serif", "Futura"],
  ["Avenir,'Avenir Next','Segoe UI',sans-serif", "Avenir"],
  ["Georgia,'Times New Roman',serif", "Georgia"],
  ["'Times New Roman',Times,serif", "Times"],
  ["'Palatino Linotype','Book Antiqua',Palatino,serif", "Palatino"],
  ["Baskerville,'Baskerville Old Face',Georgia,serif", "Baskerville"],
  ["Garamond,'EB Garamond','Apple Garamond',serif", "Garamond"],
  ["Didot,'Bodoni MT','Times New Roman',serif", "Didot"],
  ["'American Typewriter','Courier New',serif", "Typewriter"],
  ["Rockwell,'Rockwell Nova','Courier New',serif", "Rockwell"],
  ["'Courier New',Courier,monospace", "Courier"],
  ["ui-monospace,'SF Mono',Menlo,Consolas,monospace", "Monospace"],
  ["Menlo,Monaco,Consolas,monospace", "Menlo"],
  ["Impact,Haettenschweiler,'Arial Narrow Bold',sans-serif", "Impact"],
  ["'Comic Sans MS','Comic Sans',cursive", "Comic Sans"],
  ["'Brush Script MT','Segoe Script',cursive", "Brush Script"],
  ["'Chalkboard SE','Comic Sans MS',cursive", "Chalkboard"],
  ["Copperplate,'Copperplate Gothic Light',serif", "Copperplate"],
  ["Papyrus,fantasy", "Papyrus"]];
/* Labels, numbers and chips use --mono. Same stacks as above plus real monospace; "" keeps the stylesheet's own default. */
var MONO_FONTS = [["", "Default"], ["ui-monospace,'SF Mono','Cascadia Mono','Roboto Mono',Consolas,monospace", "System Mono"],
  ["-apple-system,BlinkMacSystemFont,'SF Pro Text','Segoe UI',system-ui,sans-serif", "System Sans"]]
  .concat(FONTS.filter(function (f) { return f[0] && f[1] !== "Monospace"; }));
/* Scheduler row height / truck-column width (D175) — Nate: chips were
   getting cut off at the old fixed 72px row height. Customizable per
   device like every other PREFS value; clamped so a stray localStorage
   value (or a future bad migration) can't collapse the grid to something
   unusable. Defaults: 84px row (was a hardcoded 72px), 150px column
   (unchanged default, now just adjustable). */
function clampInt(v, lo, hi, dflt) {
  var n = parseInt(v, 10);
  return isNaN(n) ? dflt : Math.max(lo, Math.min(hi, n));
}
var PREFS = {
  theme: localStorage.getItem("pref_theme") || "light",
  accent: localStorage.getItem("pref_accent") || DEFAULT_ACCENT,
  font: localStorage.getItem("pref_font") || "",
  monoFont: localStorage.getItem("pref_monoFont") || "",
  rowHeight: clampInt(localStorage.getItem("pref_rowHeight"), 56, 160, 96),
  colWidth: clampInt(localStorage.getItem("pref_colWidth"), 100, 320, 150)
};
/* Density used to tighten fixed scheduler cells. Scheduler dimensions are now
   directly adjustable, so comfortable is the only layout and the stale device
   preference is intentionally retired. */
localStorage.removeItem("pref_density");
function colorRgb(hex) {
  var n = parseInt(normalizeHex(hex).slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
function colorLuminance(hex) {
  var rgb = colorRgb(hex).map(function (v) {
    v /= 255;
    return v <= .04045 ? v / 12.92 : Math.pow((v + .055) / 1.055, 2.4);
  });
  return .2126 * rgb[0] + .7152 * rgb[1] + .0722 * rgb[2];
}
function contrastRatio(a, b) {
  var l1 = colorLuminance(a), l2 = colorLuminance(b);
  return (Math.max(l1, l2) + .05) / (Math.min(l1, l2) + .05);
}
/* Accent text and controls need to work in both app themes. Blocking colors
   that disappear into either panel avoids a saved accent becoming unreadable
   when the OS or the user switches theme later. */
function accentIsReadable(hex) {
  var v = normalizeHex(hex);
  return !!v && contrastRatio(v, "#FAF8F4") >= 3 && contrastRatio(v, "#1D2022") >= 3;
}
function accentInk(hex) {
  return contrastRatio(hex, "#FFFFFF") >= contrastRatio(hex, "#111315") ? "#FFFFFF" : "#111315";
}
if (!accentIsReadable(PREFS.accent)) {
  PREFS.accent = DEFAULT_ACCENT;
  localStorage.setItem("pref_accent", PREFS.accent);
}
function hexToSoft(hex) {
  var rgb = colorRgb(hex);
  return "rgba(" + rgb[0] + "," + rgb[1] + "," + rgb[2] + ",.14)";
}
function applyPrefs() {
  var root = document.documentElement;
  if (PREFS.theme === "light" || PREFS.theme === "dark") root.setAttribute("data-theme", PREFS.theme);
  else root.removeAttribute("data-theme");
  if (PREFS.accent) {
    root.style.setProperty("--brand", PREFS.accent);
    root.style.setProperty("--brand-soft", hexToSoft(PREFS.accent));
    root.style.setProperty("--brand-ink", accentInk(PREFS.accent));
  } else { root.style.removeProperty("--brand"); root.style.removeProperty("--brand-soft"); }
  if (PREFS.font) root.style.setProperty("--font", PREFS.font);
  else root.style.removeProperty("--font");
  if (PREFS.monoFont) root.style.setProperty("--mono", PREFS.monoFont);
  else root.style.removeProperty("--mono");
  root.style.setProperty("--row-h", PREFS.rowHeight + "px");
  root.style.setProperty("--col-w", PREFS.colWidth + "px");
}
function setPref(k, v) { PREFS[k] = v; localStorage.setItem("pref_" + k, v); applyPrefs(); }
function setAccentPref(v) {
  var hex = normalizeHex(v);
  if (!accentIsReadable(hex)) return false;
  setPref("accent", hex);
  return true;
}
function accentIsPreset(hex) {
  hex = normalizeHex(hex);
  return ACCENT_PRESETS.some(function (preset) { return normalizeHex(preset[0]) === hex; });
}
var SAVED_ACCENTS = (function () {
  try {
    var raw = JSON.parse(localStorage.getItem("pref_saved_accents") || "[]"), seen = {};
    return raw.map(normalizeHex).filter(function (hex) {
      if (!accentIsReadable(hex) || accentIsPreset(hex) || seen[hex]) return false;
      seen[hex] = true; return true;
    }).slice(0, 12);
  } catch (e) { return []; }
})();
function persistSavedAccents() {
  localStorage.setItem("pref_saved_accents", JSON.stringify(SAVED_ACCENTS));
}
function saveAccent(hex) {
  hex = normalizeHex(hex);
  if (!accentIsReadable(hex) || accentIsPreset(hex)) return false;
  if (SAVED_ACCENTS.indexOf(hex) < 0) SAVED_ACCENTS.unshift(hex);
  SAVED_ACCENTS = SAVED_ACCENTS.slice(0, 12); persistSavedAccents(); return true;
}
function forgetAccent(hex) {
  hex = normalizeHex(hex);
  SAVED_ACCENTS = SAVED_ACCENTS.filter(function (saved) { return saved !== hex; });
  persistSavedAccents();
}
applyPrefs();

/* Local profile (D58/D218) — a display name whose initials fill the sidebar-
   footer avatar, Outlook-style. Real sign-in/out arrives with Supabase Auth;
   this per-device placeholder keeps the avatar useful right now. */
var profileName = localStorage.getItem("profile_name") || "Nate Lee";
function initials(name) {
  var p = (name || "").trim().split(/\s+/).filter(Boolean);
  if (!p.length) return "?";
  return (p[0][0] + (p.length > 1 ? p[p.length - 1][0] : "")).toUpperCase();
}
function renderProfile() {
  var b = document.querySelector("#profile-btn"); if (!b) return;
  var avatar = b.querySelector(".nav-profile-avatar");
  if (avatar) avatar.textContent = initials(profileName);
}
renderProfile();
/* Sidebar-footer profile dropdown — sign-in/out home until Supabase. */
function openProfileMenu() {
  var m = document.querySelector("#profile-menu");
  if (m) { closeProfileMenu(); return; }  // toggle
  var accountLine = "Shared team login";  // TODO(AUTH): per-person accounts
  m = document.createElement("div"); m.id = "profile-menu";
  m.innerHTML = '<div class="pm-hd"><span class="avatar lg">' + esc(initials(profileName)) + "</span>" +
    '<div class="pm-who"><b>' + esc(profileName) + "</b><span>" + esc(accountLine) + "</span></div></div>" +
    '<div class="pm-actions"><button class="pm-item" data-profile="help"><b>Help &amp; FAQ</b><span>Guides and keyboard help</span></button>' +
    '<button class="pm-item danger" data-profile="signout"><b>Sign Out</b></button></div>';
  document.body.appendChild(m);
  var r = document.querySelector("#profile-btn").getBoundingClientRect();
  m.classList.add("from-nav");
  m.style.top = Math.max(8, r.top - m.offsetHeight - 7) + "px";
  m.style.left = Math.max(8, Math.min(r.left, window.innerWidth - m.offsetWidth - 8)) + "px";
}
function closeProfileMenu() {
  var m = document.querySelector("#profile-menu");
  if (!m || m.classList.contains("closing")) return;
  m.classList.add("closing");
  setTimeout(function () { if (m.parentNode) m.remove(); }, 130);
}

/* ── Sidebar nav (D200 → D202) — a persistent left grid column, not an
   overlay (Nate: "it needs to be persistent so i can toggle the open and
   close but if i choose to keep it open it looks like it matches the
   ui"). Replaces the retired top-level .sections/.subs bars. Normal section
   items carry data-navto="sec|sub". Database is deliberately one direct
   sidebar destination; its dynamic entity/sheet navigation lives in the
   in-page spreadsheet tab strip instead (D202).
   Collapsing (#navtoggle, persisted to localStorage like the Staging
   rail's own collapse, D199) switches the sidebar to a narrow icon rail —
   Nate: "i will need a way to navigate to each of the sub sections in
   collapsed mode though... an expandable sub menu underneath the icons to
   get there" — so collapsed mode isn't just clipped labels, it's a
   different render (navMenuCollapsedHtml): one icon per top-level section,
   click to expand that section's real subs directly beneath it (single-open
   accordion, NAV_OPEN_SEC), not a hover flyout. */
/* Hand-drawn, matching NAV_ICONS' stroke style (D172) — one per top-level
   section, shown in the collapsed icon rail (and could label the expanded
   section headers too, but Nate only asked for collapsed-mode icons). */
var NAV_SEC_ICONS = {
  dispatch: '<svg width="15" height="15" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round"><rect x="1" y="4" width="8" height="6"/><path d="M9 7h3l2 2v1h-2"/><circle cx="4" cy="12" r="1.3"/><circle cx="11.5" cy="12" r="1.3"/></svg>',
  orders: '<svg width="15" height="15" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round"><path d="M2 5l6-3 6 3-6 3-6-3z"/><path d="M2 5v6l6 3 6-3V5"/><path d="M8 8v6"/></svg>',
  billing: '<svg width="15" height="15" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="1.5" width="10" height="13" rx="1"/><path d="M5.5 5h5M5.5 8h5M5.5 11h3"/></svg>',
  database: '<svg width="15" height="15" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round"><rect x="1.5" y="2" width="13" height="12" rx="1"/><path d="M1.5 6h13M1.5 10h13M6 2v12M10.5 2v12"/></svg>',
  reports: '<svg width="15" height="15" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round"><path d="M2 14V9M6 14V5M10 14V7M14 14V2"/></svg>',
  motive: '<svg width="15" height="15" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round"><path d="M2.5 11.5a5.5 5.5 0 1 1 11 0"/><path d="M8 11.5l2.6-3.4"/><circle cx="8" cy="11.5" r=".8"/></svg>',
  settings: '<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.09a2 2 0 0 1 1 1.74v.5a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.38a2 2 0 0 0-.73-2.73l-.15-.09a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z"/><circle cx="12" cy="12" r="3"/></svg>'
};
function navSecIcon(k) { return '<span class="ico" aria-hidden="true">' + (NAV_SEC_ICONS[k] || "") + "</span>"; }
var NAV_COLLAPSED = localStorage.getItem("navCollapsed") === "1";
var NAV_OPEN_SEC = null;  // which section's accordion is open in collapsed mode
var MOBILE_NAV_OPEN = false;
var MOBILE_NAV_QUERY = window.matchMedia ? window.matchMedia("(max-width: 980px)") : null;
function mobileNavMode() { return !!(MOBILE_NAV_QUERY && MOBILE_NAV_QUERY.matches); }
function closeMobileNav() {
  if (!MOBILE_NAV_OPEN) return;
  MOBILE_NAV_OPEN = false;
  renderSideNav();
}
var LAST_DATABASE_SUB = null;
/* The badge beside Bag Orders, Internal Freight and External Orders: how many ACTIVE orders that page has, whether they still
   need placing, sit in Staging or are on the Scheduler. An order stops counting once it's done: delivered (Bag Orders,
   Internal Freight), delivered or billed (External), or cancelled. (It used to count only orders still to be placed, so a load
   dropped out of the count the moment it was staged or scheduled.) */
function orderActive(o) { return o.stage !== "cancelled" && !o.delivery_date && !(o.kind === "external" && !o.is_transfer && o.billed_date); }
function navUnplacedCounts() {
  return {
    unInt: orders().filter(function (o) { return o.kind === "internal" && !o.is_transfer && orderActive(o); }).length,
    unXfer: orders().filter(function (o) { return o.is_transfer && orderActive(o); }).length,
    unExt: orders().filter(function (o) { return o.kind === "external" && !o.is_transfer && orderActive(o); }).length
  };
}
function navOrderCountFor(subKey, counts) {
  return subKey === "int" ? counts.unInt :
    subKey === "xfer" ? counts.unXfer : subKey === "ext" ? counts.unExt : 0;
}
function navVisibleOrderTotal(counts) {
  return subsOf("orders").reduce(function (total, sub) {
    return total + navOrderCountFor(sub.k, counts);
  }, 0);
}
/* One subsection item, in either the expanded list or collapsed accordion. */
function navSubItemHtml(secKey, sub, ct, compact) {
  var on = SEC === secKey && SUB === sub.k;
  return '<button class="' + (compact ? "nm-citem" : "nm-item") + (on ? " on" : "") +
    '" data-navto="' + secKey + "|" + sub.k + '">' + esc(sub.t) +
    (ct ? '<span class="ct">' + ct + "</span>" : "") + "</button>";
}
function navSectionSubsHtml(secKey, compact, counts) {
  var visibleSubs = subsOf(secKey);
  if (!visibleSubs.length) return "";
  if (secKey === "orders" && !counts) counts = navUnplacedCounts();
  var html = "";
  visibleSubs.forEach(function (sub) {
    var ct = secKey === "orders" ? navOrderCountFor(sub.k, counts) : null;
    html += navSubItemHtml(secKey, sub, ct, compact);
  });
  return html;
}
function databaseLandingSub() {
  var dbSubs = subsOf("database");
  if (!dbSubs.length) return "";
  if (SEC === "database" && dbSubs.some(function (sub) { return sub.k === SUB; })) {
    LAST_DATABASE_SUB = SUB;
    return SUB;
  }
  if (LAST_DATABASE_SUB && dbSubs.some(function (sub) { return sub.k === LAST_DATABASE_SUB; })) {
    return LAST_DATABASE_SUB;
  }
  return dbSubs[0].k;
}
/* The collapsed section icon is a navigation target of its own (D207), while
   the adjacent vertical arrow only opens/closes that section's destination
   list. Re-enter the current visible subsection when possible; otherwise use
   the first destination the signed-in user can see. */
function navSectionLandingSub(secKey) {
  var visible = subsOf(secKey);
  if (!visible.length) return "";
  if (SEC === secKey && visible.some(function (sub) { return sub.k === SUB; })) return SUB;
  return visible[0].k;
}
// The old section-level "total active orders" badge (D51) was dropped in
// D201 because it did not reconcile with the actionable per-sub unplaced
// counts. D203 restores a collapsed-only badge using the sum of those same
// visible per-sub counts, so opening Orders always explains the total.
function navMenuHtml() {
  var html = "";
  NAV.forEach(function (s) {
    if (s.k === "database") {
      var dbLanding = databaseLandingSub(); if (!dbLanding) return;
      html += '<div class="nm-section-div"></div><button class="nm-dbentry' +
        (SEC === "database" ? " on" : "") + '" data-navto="database|' + dbLanding + '">' +
        navSecIcon("database") + '<span>Database</span></button>';
      return;
    }
    if (s.k === "motive") {
      html += '<button class="nm-dbentry' + (SEC === "motive" ? " on" : "") + '" data-navto="motive|motive">' + navSecIcon("motive") + "<span>ELD</span></button>";
      return;
    }
    var body = navSectionSubsHtml(s.k, false);
    if (!body) return;
    html += '<div class="nm-sec">' + navSecIcon(s.k) + esc(s.t) + "</div>" + body;
  });
  return html;
}
/* Collapsed icon rail — D207 splits navigation from disclosure. Clicking the
   icon opens that section's current/first visible destination; the separate
   vertical arrow only opens/closes its subsection list. The arrow still shows
   the direction the toggle will move (D201), not its current state. */
function navMenuCollapsedHtml() {
  var html = "";
  NAV.forEach(function (s) {
    if (s.k === "database") {
      var dbLanding = databaseLandingSub(); if (!dbLanding) return;
      html += '<div class="nm-section-div"></div><button class="nm-cicon nm-dbentry' +
        (SEC === "database" ? " on" : "") + '" data-navto="database|' + dbLanding +
        '" title="Database">' + navSecIcon("database") + "</button>";
      return;
    }
    if (s.k === "motive") {
      html += '<button class="nm-cicon nm-dbentry' + (SEC === "motive" ? " on" : "") + '" data-navto="motive|motive" title="ELD">' + navSecIcon("motive") + "</button>";
      return;
    }
    var orderCounts = s.k === "orders" ? navUnplacedCounts() : null;
    var body = navSectionSubsHtml(s.k, true, orderCounts);
    if (!body) return;
    var open = NAV_OPEN_SEC === s.k;
    var orderTotal = orderCounts ? navVisibleOrderTotal(orderCounts) : 0;
    var navLabel = s.t + (orderTotal ? ", " + orderTotal + " unplaced orders" : "");
    var landing = navSectionLandingSub(s.k); if (!landing) return;
    html += '<div class="nm-csec"><div class="nm-crow' + (SEC === s.k ? " on" : "") + '">' +
      '<button class="nm-cicon" data-navto="' + s.k + "|" + landing + '" title="Open ' + esc(s.t) +
      '" aria-label="' + esc(navLabel) + '">' + navSecIcon(s.k) +
      (orderTotal ? '<span class="ct" aria-hidden="true">' + orderTotal + "</span>" : "") + "</button>" +
      '<button class="nm-carrow" data-navsec="' + s.k + '" title="' + (open ? "Hide " : "Show ") + esc(s.t) +
      ' destinations" aria-label="' + (open ? "Hide " : "Show ") + esc(s.t) +
      ' destinations" aria-expanded="' + open + '">' + (open ? "&#8593;" : "&#8595;") + "</button></div>" +
      (open ? '<div class="nm-csub">' + body + "</div>" : "") + "</div>";
  });
  return html;
}
function navFooterHtml() {
  return '<div class="nav-footer-actions">' +
    '<button class="nav-footer-btn nav-settings-btn' + (SEC === "settings" ? " on" : "") +
      '" data-navto="settings|appearance" title="Settings" aria-label="Open Settings">' +
      navSecIcon("settings") + '<span>Settings</span></button>' +
    '<button class="nav-footer-btn nav-profile-btn" id="profile-btn" title="Profile" aria-label="Open profile">' +
      '<span class="nav-profile-avatar">' + esc(initials(profileName)) + '</span><span>Profile</span></button>' +
    '</div>';
}
function renderSideNav() {
  // Toggled on <body>, not #bodywrap — --nav-w lives there too (app.css) so
  // the nav header and fmtbar spacer inherit the same width the sidebar
  // column uses, with no separate JS wiring. The nav-header hamburger
  // (#navtoggle) is the only toggle (Nate: "get rid of the <> thing...
  // the hamburger is fine") — it never changes glyph.
  var mobile = mobileNavMode();
  document.body.classList.toggle("nav-collapsed", !mobile && NAV_COLLAPSED);
  document.body.classList.toggle("mobile-nav-open", mobile && MOBILE_NAV_OPEN);
  $("#sidenav-body").innerHTML = mobile ? navMenuHtml() : (NAV_COLLAPSED ? navMenuCollapsedHtml() : navMenuHtml());
  $("#sidenav-footer").innerHTML = navFooterHtml();
  renderProfile();
  var toggle = $("#navtoggle");
  if (toggle) {
    toggle.title = mobile ? (MOBILE_NAV_OPEN ? "Close menu" : "Open menu") : "Toggle menu";
    toggle.setAttribute("aria-label", toggle.title);
    toggle.setAttribute("aria-expanded", mobile ? String(MOBILE_NAV_OPEN) : String(!NAV_COLLAPSED));
  }
  var scrim = $("#nav-scrim");
  if (scrim) {
    var scrimOpen = mobile && MOBILE_NAV_OPEN;
    scrim.setAttribute("aria-hidden", scrimOpen ? "false" : "true");
    scrim.tabIndex = scrimOpen ? 0 : -1;
  }
  renderNavCycleControls();
}
/* Compact previous/next glyphs live in the toolbar spacer directly below the
   hamburger (D204/D205). They cycle the current section's visible subs without
   requiring its collapsed accordion to be opened, and intentionally have no
   button chrome so the collapsed rail can be dragged down to 44px. */
function renderNavCycleControls() {
  var host = $("#nav-cycle-controls"); if (!host) return;
  var subs = subsOf(SEC), current = -1;
  for (var i = 0; i < subs.length; i++) if (subs[i].k === SUB) current = i;
  [].forEach.call(host.querySelectorAll("[data-navcycle]"), function (btn) {
    var delta = parseInt(btn.dataset.navcycle, 10);
    var disabled = !NAV_COLLAPSED || subs.length < 2;
    btn.disabled = disabled;
    if (disabled) {
      btn.title = delta < 0 ? "No previous subsection" : "No next subsection";
      btn.setAttribute("aria-label", btn.title);
      return;
    }
    var targetIndex = current < 0 ? (delta < 0 ? subs.length - 1 : 0) :
      (current + delta + subs.length) % subs.length;
    var direction = delta < 0 ? "Previous" : "Next";
    btn.title = direction + ": " + subs[targetIndex].t;
    btn.setAttribute("aria-label", btn.title);
  });
}
function cycleNavSub(delta) {
  var subs = subsOf(SEC); if (subs.length < 2) return;
  var current = -1;
  for (var i = 0; i < subs.length; i++) if (subs[i].k === SUB) current = i;
  var next = current < 0 ? (delta < 0 ? subs.length - 1 : 0) :
    (current + delta + subs.length) % subs.length;
  SUB = subs[next].k; SEL = null; render();
}
// Sections a viewer can actually reach right now — mirrors navMenuHtml's own
// skip logic (a section with no visible subs, or Database with nowhere to
// land, doesn't render a nav entry and shouldn't be cyclable either).
function navVisibleSections() {
  return NAV.filter(function (s) {
    return s.k === "database" ? !!databaseLandingSub() : subsOf(s.k).length > 0;
  });
}
/* Up/Down section cycling (Nate: "if i go left right it uses those arrows
   but up and down takes me section to section") — same idea as cycleNavSub,
   one level up. Lands on each section's current/last-visited sub via the
   same helpers the sidebar's own collapsed-icon click uses
   (navSectionLandingSub/databaseLandingSub), so cycling into a section shows
   whatever you'd see clicking its icon, not always its first sub. */
function cycleNavSection(delta) {
  var sections = navVisibleSections(); if (sections.length < 2) return;
  var current = -1;
  for (var i = 0; i < sections.length; i++) if (sections[i].k === SEC) current = i;
  var next = current < 0 ? (delta < 0 ? sections.length - 1 : 0) :
    (current + delta + sections.length) % sections.length;
  var target = sections[next];
  var landing = target.k === "database" ? databaseLandingSub() : navSectionLandingSub(target.k);
  if (!landing) return;
  SEC = target.k; SUB = landing; SEL = null; render();
}
/* Shift+Up/Down reaches one more stop the plain cycler can't (Nate: "let me
   go through the nav in ways i normally can't... if i hold shift it'll
   actually take me to settings") — Settings lives outside NAV by design
   (D54, see subsOf's comment above) so the everyday cycler should keep
   skipping it, but a held Shift explicitly asks for the wider loop. Appends
   Settings as one extra stop after the normal visible sections; landing
   into it reuses navSectionLandingSub the same way any other section does,
   so it reopens on whichever settings tab was last open, not always
   "General". */
function cycleNavSectionWithSettings(delta) {
  var sections = navVisibleSections().slice();
  if (subsOf("settings").length) sections.push({ k: "settings" });
  if (sections.length < 2) return;
  var current = -1;
  for (var i = 0; i < sections.length; i++) if (sections[i].k === SEC) current = i;
  var next = current < 0 ? (delta < 0 ? sections.length - 1 : 0) :
    (current + delta + sections.length) % sections.length;
  var target = sections[next];
  var landing = target.k === "database" ? databaseLandingSub() : navSectionLandingSub(target.k);
  if (!landing) return;
  SEC = target.k; SUB = landing; SEL = null; render();
}
/* D209: bare Left/Right mirrors the nav cycler, Up/Down cycles sections
   (same trigger, one axis over) — both only fire when the workspace has no
   active selection or editing surface. Grid arrow movement, form controls,
   menus, overlays, and modified shortcuts all keep priority. Escape already
   clears cell/range/row selections in 06-modals-grids.js. `allowShift` lets
   the Shift+Up/Down section-extended cycler (above) through; every other
   caller keeps rejecting a held Shift so it never fights a real shifted
   shortcut or a shift-click/shift-select gesture elsewhere in the app.
   Settings counts as a valid "current section" for both axes now (D247) —
   it lives outside NAV, but once you've actually landed there (via Shift or
   the header gear) its own tab strip should cycle with plain Left/Right
   like Database's does, and Shift+Up/Down should still be able to cycle
   back out of it. */
function navArrowShortcutAvailable(e, axis, allowShift) {
  if (e.altKey || e.ctrlKey || e.metaKey || (e.shiftKey && !allowShift) || EDITING || DRAWER_OID || MOBILE_NAV_OPEN) return false;
  var combo = comboFromEvent(e);
  if (Object.keys(KEYMAP).some(function (id) { return KEYMAP[id] === combo; })) return false;
  if (SEL || (typeof SELSET !== "undefined" && SELSET.length)) return false;
  if (Object.keys(ROWSEL).some(function (grid) { return (ROWSEL[grid] || []).length; })) return false;
  var active = document.activeElement;
  if (active && (/^(INPUT|TEXTAREA|SELECT)$/.test(active.tagName) || active.isContentEditable)) return false;
  // Just left a box or dropdown (Enter / Esc / a redraw): an arrow press then was meant for that box, not to switch pages.
  if (Date.now() - FIELD_LEFT_AT < 2000) return false;
  if (document.querySelector("#modal.on,#viewer.on,#profile-menu,#palette,#ctxmenu,#rdx-add,#mot-cal,#sgn-pop,.act-pop")) return false;
  if (e.defaultPrevented || (typeof RDX !== "undefined" && RDX.drag)) return false;
  if (!NAV.some(function (section) { return section.k === SEC; }) && SEC !== "settings") return false;
  if (axis === "section-ext") return navVisibleSections().length + (subsOf("settings").length ? 1 : 0) >= 2;
  return axis === "section" ? navVisibleSections().length >= 2 : subsOf(SEC).length >= 2;
}
var FIELD_LEFT_AT = 0;
document.addEventListener("focusout", function (e) {
  if (e.target && /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)) FIELD_LEFT_AT = Date.now();
}, true);
document.addEventListener("keydown", function (e) {
  var horiz = e.key === "ArrowLeft" || e.key === "ArrowRight";
  var vert = e.key === "ArrowUp" || e.key === "ArrowDown";
  if (!horiz && !vert) return;
  if (e.shiftKey) {
    if (!vert || !navArrowShortcutAvailable(e, "section-ext", true)) return;
    e.preventDefault();
    cycleNavSectionWithSettings(e.key === "ArrowUp" ? -1 : 1);
    return;
  }
  if (!navArrowShortcutAvailable(e, horiz ? "sub" : "section")) return;
  e.preventDefault();
  if (horiz) cycleNavSub(e.key === "ArrowLeft" ? -1 : 1);
  else cycleNavSection(e.key === "ArrowUp" ? -1 : 1);
});
function toggleSideNav() {
  if (mobileNavMode()) {
    MOBILE_NAV_OPEN = !MOBILE_NAV_OPEN;
    renderSideNav();
    return;
  }
  NAV_COLLAPSED = !NAV_COLLAPSED;
  document.body.classList.add("shell-animating");
  clearTimeout(toggleSideNav._motionTimer);
  toggleSideNav._motionTimer = setTimeout(function () { document.body.classList.remove("shell-animating"); }, 260);
  localStorage.setItem("navCollapsed", NAV_COLLAPSED ? "1" : "0");
  renderSideNav();
  if (typeof applyNavWidth === "function") applyNavWidth();
}
if (MOBILE_NAV_QUERY) {
  var navModeChanged = function () {
    MOBILE_NAV_OPEN = false;
    if (DB) renderSideNav();
  };
  if (MOBILE_NAV_QUERY.addEventListener) MOBILE_NAV_QUERY.addEventListener("change", navModeChanged);
  else if (MOBILE_NAV_QUERY.addListener) MOBILE_NAV_QUERY.addListener(navModeChanged);
}
function toggleNavSection(secKey) {
  NAV_OPEN_SEC = NAV_OPEN_SEC === secKey ? null : secKey;
  renderSideNav();
}
/* Database is one sidebar destination but remains a spreadsheet workspace:
   entities and sheets are navigated, renamed, added, and removed from this
   in-page strip. Existing .sub-tab handlers preserve those behaviors. */
function databaseTabsHtml() {
  var dbSubs = subsOf("database");
  var entities = dbSubs.filter(function (s) { return s.k.indexOf("sheet:") !== 0; });
  var sheets = dbSubs.filter(function (s) { return s.k.indexOf("sheet:") === 0; });
  function tab(s) {
    return '<button class="sub-tab" data-sub="' + s.k + '" aria-selected="' + (SUB === s.k) +
      '" role="tab">' + esc(s.t) + "</button>";
  }
  return '<div class="db-tabs" id="database-tabs" role="tablist" aria-label="Database sheets">' +
    entities.map(tab).join("") +
    '<button class="sub-tab addsheet" data-adddb="1" title="Add Database" aria-label="Add Database">+</button>' +
    '<span class="sub-div" aria-hidden="true"></span>' +
    sheets.map(tab).join("") +
    '<button class="sub-tab addsheet" data-addsheet="1" title="Add Sheet" aria-label="Add Sheet">+</button>' +
    "</div>";
}
function settingsTabsHtml() {
  return '<div class="db-tabs settings-tabs" id="settings-tabs" role="tablist" aria-label="Settings pages">' +
    subsOf("settings").map(function (s) {
      return '<button class="sub-tab" data-sub="' + s.k + '" aria-selected="' + (SUB === s.k) +
        '" role="tab">' + esc(s.t) + '</button>';
    }).join("") + '</div>';
}

/* ── Keyboard shortcuts (D59, simplified D231) ──────────────────────────────
   Sensible defaults, fully customizable per-device (localStorage until Supabase
   accounts). Shortcuts fire only when you're not typing in a field or editing a
   grid cell; modifier combos (Alt/Ctrl/Cmd) fire even over a selected cell.
   One key per action, rebindable in place (Record/Reset) — no more "add an
   extra key combo for an action you can already rebind" (CUSTOM_SHORTCUTS,
   dropped D231): Nate found it pointless once every base action already has
   its own Record button — a second binding for the same action was never
   actually useful, it just remapped the same thing twice. */
var BASE_SHORTCUTS = [
  { id: "undo", label: "Undo last action", def: /Mac|iPhone|iPad/.test(navigator.platform || "") ? "Meta+Z" : "Ctrl+Z" },
  { id: "redo", label: "Redo last action", def: /Mac|iPhone|iPad/.test(navigator.platform || "") ? "Shift+Meta+Z" : "Ctrl+Shift+Z" },
  { id: "delete", label: "Delete selected / current item", def: "Delete" },
  { id: "search", label: "Focus search", def: "F3" },
  { id: "sched", label: "Go to Scheduler", def: "Alt+S" },
  { id: "cw", label: "Go to Current Week", def: "Alt+W" },
  { id: "orders", label: "Go to Orders", def: "Alt+O" },
  { id: "billing", label: "Go to Billing", def: "Alt+B" },
  { id: "database", label: "Go to Database", def: "Alt+D" },
  { id: "reports", label: "Go to Reports", def: "Alt+R" },
  { id: "today", label: "Jump to today (Scheduler)", def: "Alt+T" },
  { id: "neworder", label: "New external order", def: "Alt+N" },
  { id: "bagorder", label: "New Bag Order number", def: "Alt+I" },
  { id: "xferorder", label: "New Internal Freight order", def: "Alt+F" },
  { id: "settings", label: "Open settings", def: "Alt+," }
];
var SHORTCUTS = BASE_SHORTCUTS;
var KEYMAP = (function () {
  var m = {}; SHORTCUTS.forEach(function (s) { m[s.id] = s.def; });
  try { var saved = JSON.parse(localStorage.getItem("keymap") || "{}");
    Object.keys(saved).forEach(function (k) {
      if (SHORTCUTS.some(function (s) { return s.id === k; })) m[k] = saved[k];
    }); } catch (e) {}
  if (m.search === "/") m.search = "F3";   // D73: retired the old "/" default for search
  return m;
})();
function saveKeymap() { localStorage.setItem("keymap", JSON.stringify(KEYMAP)); }
var RECORDING = null;
/* A stable, display-independent combo string from a keydown. */
function comboFromEvent(e) {
  if (["Control", "Alt", "Shift", "Meta"].indexOf(e.key) >= 0) return null;
  var mods = [];
  if (e.ctrlKey) mods.push("Ctrl");
  if (e.altKey) mods.push("Alt");
  if (e.shiftKey) mods.push("Shift");
  if (e.metaKey) mods.push("Meta");
  var k = e.key;
  if (/^Key[A-Z]$/.test(e.code)) k = e.code.slice(3);
  else if (/^Digit[0-9]$/.test(e.code)) k = e.code.slice(5);
  else if (k === " ") k = "Space";
  else if (k === "Backspace") k = "Delete"; // Mac labels its backward-delete key “Delete”
  else if (k.length === 1) k = k.toUpperCase();
  return mods.concat([k]).join("+");
}
function keyLabel(combo) {
  if (!combo) return "—";
  return combo.replace(/Meta/g, "⌘").replace(/Alt/g, "⌥").replace(/Shift/g, "⇧").replace(/Ctrl/g, "⌃").replace(/\+/g, " ");
}
function gotoSec(sec, sub) { SEC = sec; SUB = sub; SEL = null; render(); }
/* Route one Delete action to the currently meaningful destructive control.
   The existing buttons still own confirmation/guards; the shortcut only
   activates them. A selected spreadsheet range keeps Sheets behavior and is
   cleared through the undoable deleteSelection() path. */
function contextualDelete() {
  // A highlighted row in the side window's Pickup / Drop table.
  if (typeof ROUTE_SEL !== "undefined" && ROUTE_SEL && DRAWER_OID && ROUTE_SEL.oid === DRAWER_OID) { routeDeleteSelected(); return true; }
  var focused = document.activeElement && document.activeElement.closest &&
    document.activeElement.closest("[data-delete-doc],[data-delrows],[data-orderdelrows]");
  if (focused && !focused.disabled) { focused.click(); return true; }
  // Order-tracker rows are deleted via the numbered-gutter multi-select now
  // (D159, replacing a per-row Delete button) — same "an enabled bulk-delete
  // button exists somewhere on screen" fallback the Database grids already use.
  var rowDelete = document.querySelector('[data-delrows]:not([disabled]),[data-orderdelrows]:not([disabled])');
  if (rowDelete) { rowDelete.click(); return true; }
  // A multi-cell marquee/shift-click range nulls SEL (setSel, 09-color.js) in
  // favor of SELSET — checking SEL alone here meant a selected RANGE fell
  // through to the "nothing to delete" toast below even though
  // deleteSelection() already handles SELSET correctly (D119 fix — caught
  // live: single-cell delete worked, a shift-click range didn't).
  var hasSel = SEL || (typeof SELSET !== "undefined" && SELSET.length);
  if (hasSel && typeof deleteSelection === "function") { deleteSelection(); return true; }
  toast("Select a row, cell, order, or document to delete", true);
  return false;
}
function runShortcut(id) {
  switch (id) {
    case "undo": histUndo(); break;
    case "redo": histRedo(); break;
    case "delete": contextualDelete(); break;
    case "search": var s = $("#gsearch"); if (s) { s.focus(); s.select(); } break;
    case "sched": gotoSec("dispatch", "sched"); break;
    case "cw": gotoSec("dispatch", "cw"); break;
    case "orders": gotoSec("orders", "int"); break;
    case "billing": gotoSec("billing", "bill"); break;
    case "database": gotoSec("database", "bagger"); break;
    case "reports": gotoSec("reports", "rep"); break;
    case "today": gotoSec("dispatch", "sched"); jumpTo(TODAY); break;
    case "settings": gotoSec("settings", "appearance"); break;
    case "neworder": newExternalBlank(); break;            // the same New External Order window as the header's New Order
    // The same start as each tracker's Add One Order button and the header's New Order (one process per order type).
    case "bagorder": newBagPanel(); break;                 // the same New Bag Order panel as the header's New Order
    case "xferorder": addTransferOrder(); break;
  }
}
document.addEventListener("keydown", function (e) {
  if (RECORDING) {
    if (["Control", "Alt", "Shift", "Meta"].indexOf(e.key) >= 0) return;  // wait for a real key
    e.preventDefault();
    if (e.key !== "Escape") {
      var c = comboFromEvent(e);
      if (c) {
        var conflict = Object.keys(KEYMAP).filter(function (id) { return KEYMAP[id] === c && id !== RECORDING; })[0];
        if (conflict) {
          delete KEYMAP[conflict];
          var oldAction = SHORTCUTS.filter(function (s) { return s.id === conflict; })[0];
          toast("Reassigned from " + (oldAction ? oldAction.label : conflict));
        }
        KEYMAP[RECORDING] = c; saveKeymap();
      }
    }
    RECORDING = null; render(); return;
  }
  var el = e.target;
  if (el && (/^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName) || el.isContentEditable)) return;
  if (document.querySelector("#modal.on, #viewer.on")) return;
  var combo = comboFromEvent(e); if (!combo) return;
  var hasMod = e.altKey || e.ctrlKey || e.metaKey;
  var isFn = /^F\d{1,2}$/.test(combo);      // function keys (F3 search) fire even over a selected cell
  var hasRange = typeof SELSET !== "undefined" && SELSET.length;
  if (!hasMod && !isFn && (EDITING || SEL || hasRange)) return;  // single-key shortcuts yield to the grid
  var actionId = Object.keys(KEYMAP).filter(function (k) { return KEYMAP[k] === combo; })[0];
  if (actionId) { e.preventDefault(); runShortcut(actionId); }
});

function orderNumberSettings() {
  return (DB && DB.order_number_settings) || {
    internal_pattern: "07-{MM}{YY}-{####}", internal_department: "07",
    external_pattern: "12-{MM}{YY}-{####}", external_department: "12"
  };
}
function formatOrderNumber(pattern, month, year, sequence) {
  var m = String(month).padStart(2, "0"), y = String(year), seq = /\{(#+)\}/.exec(pattern || "");
  var out = String(pattern || "").replace(/\{MM\}/g, m).replace(/\{YYYY\}/g, y).replace(/\{YY\}/g, y.slice(-2));
  return seq ? out.replace(seq[0], String(sequence).padStart(seq[1].length, "0")) : out;
}
function orderPatternExample(pattern) {
  return formatOrderNumber(pattern, TODAY.slice(5, 7), TODAY.slice(0, 4), 1);
}
/* Rexius order numbers always carry their dashes (12-1226-0026). The shape comes from the numbering settings
   (12-{MM}{YY}-{####} -> 99-9999-9999); typed digits are poured into it. Anything with letters, or the wrong
   number of digits, is left as typed. The database does the same on every save (orders_order_no_dashes). */
function orderNoShape(kind) {
  var s = orderNumberSettings(), ex = orderPatternExample(kind === "external" ? s.external_pattern : s.internal_pattern);
  return /^\d+(-\d+)+$/.test(ex) ? ex.replace(/\d/g, "9") : "99-9999-9999";
}
function fmtOrderNo(raw, kind) {
  var t = String(raw == null ? "" : raw).trim().toUpperCase(); if (!t) return t;
  var d = t.replace(/[\s._\u2013\u2014-]+/g, ""), shape = orderNoShape(kind), i = 0;
  if (!/^\d+$/.test(d) || d.length !== shape.replace(/-/g, "").length) return t;
  return shape.replace(/9/g, function () { return d[i++]; });
}
/* As you type: dashes go in by themselves. Deleting never re-adds one, so Backspace works normally. */
function orderNoTyping(inp, kind) {
  var v = inp.value, shape = orderNoShape(kind), max = shape.replace(/-/g, "").length;
  if (!/^[\d\s._\u2013\u2014-]*$/.test(v)) return;
  var d = v.replace(/\D/g, ""); if (d.length > max) return;
  var caret = inp.selectionStart == null ? v.length : inp.selectionStart, before = v.slice(0, caret).replace(/\D/g, "").length;
  var out = "", i = 0;
  for (var k = 0; k < shape.length && i < d.length; k++) out += shape[k] === "9" ? d[i++] : "-";
  if (/-$/.test(v) && caret === v.length && shape[out.length] === "-") out += "-";
  if (out === v) return;
  inp.value = out;
  var pos = 0, n = 0; while (pos < out.length && n < before) { if (/\d/.test(out[pos])) n++; pos++; }
  if (caret === v.length) pos = out.length;
  try { inp.setSelectionRange(pos, pos); } catch (e) {}
}
function externalOrderPlaceholder() { return orderPatternExample(orderNumberSettings().external_pattern); }
/* Pattern-aware "Starting #" prefill. The server repeats this check under a
   transaction lock, so simultaneous reservations cannot overlap. */
function nextInternalOrderStart(month, year) {
  var pattern = orderNumberSettings().internal_pattern || "07-{MM}{YY}-{####}";
  var seq = /\{(#+)\}/.exec(pattern); if (!seq) return 1;
  var marker = "__SEQ__", rendered = formatOrderNumber(pattern, month, year, marker);
  var escaped = rendered.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  var numberRe = new RegExp("^" + escaped.replace(marker, "(\\d+)") + "$", "i"), max = 0;
  orders().forEach(function (o) {
    var found = numberRe.exec(o.rexius_order_no || "");
    if (found && +found[1] > max) max = +found[1];
  });
  return max + 1;
}

var WIN = {
  early:     { t: "EARLY",      c: "var(--early)",     label: "Early Store" },
  afternoon: { t: "AFTERNOON",  c: "var(--anytime)",   label: "Afternoon" },
  anytime:   { t: "ANYTIME",    c: "var(--anytime)",   label: "Anytime" },
  earlyE:    { t: "EARLY EAST", c: "var(--early-e)",   label: "Early EAST" },
  anytimeE:  { t: "ANY EAST",   c: "var(--anytime-e)", label: "Anytime EAST" },
  ext:       { t: "BROKER",     c: "var(--ext)",       label: "External / Broker" }
};
/* ═══ 02-chips-extract ═══ */
/* ── Lookups ─────────────────────────────────────────────────────────────── */
/* order()/party()/locFor()/locById() were a linear scan per call — fine at a
   few hundred rows, genuinely slow (found live, 2026-09-12, after the full
   2025/2026 schedule import: ~3700 orders) once buildChip's per-cell lookups
   ran across a scheduler window with real chip density on every day instead
   of mostly-empty months. Indexed by id (rebuilt once per render alongside
   CELLS/CATCOLOR, not per lookup) the same way — id maps are exact
   (unique ids can't collide); locFor keeps first-match-wins on a party_id
   with more than one location, matching the old linear scan's array order,
   since which location "the" designation location is for a multi-address
   party is meaningful and shouldn't silently flip to whichever loaded last. */
var ORDERS_BY_ID = {}, PARTIES_BY_ID = {}, LOCS_BY_ID = {}, LOCS_BY_PARTY = {};
function reindexLookups() {
  ORDERS_BY_ID = {}; (DB.orders || []).forEach(function (o) { ORDERS_BY_ID[o.id] = o; });
  PARTIES_BY_ID = {}; (DB.parties || []).forEach(function (p) { PARTIES_BY_ID[p.id] = p; });
  LOCS_BY_ID = {}; LOCS_BY_PARTY = {};
  (DB.locations || []).forEach(function (l) {
    LOCS_BY_ID[l.id] = l;
    if (l.party_id && !(l.party_id in LOCS_BY_PARTY)) LOCS_BY_PARTY[l.party_id] = l;
  });
}
function orders() { return DB.orders; }
function order(id) { return ORDERS_BY_ID[id] || null; }
function party(id) { return PARTIES_BY_ID[id] || null; }
function locFor(pid) { return LOCS_BY_PARTY[pid] || null; }
function departmentById(id) { return (DB.departments || []).filter(function (d) { return d.id === id; })[0] || null; }
function departmentsForPicker(currentId) {
  return (DB.departments || []).filter(function (d) { return !d.archived_at || d.id === currentId; });
}
/* An order row's *_party_id/*_department_id fields are FKs; their matching
   display name (customer_name/broker_name/transfer_department_name) is a
   server-side JOIN in the bootstrap query, NOT a column /api/order/update's
   `returning *` includes — so patching an order in place with that raw row
   (the D84 pattern every inline order-field editor uses, to avoid a full
   reload blowing away whatever's being tabbed into) leaves the old,
   now-stale display name sitting there until the next full reload. Called
   after any such patch so the chip/tracker/drawer show the new name
   immediately, not just the raw id. */
function applyOrderFkDenorm(o, field, value) {
  if (!o) return;
  if (field === "customer_party_id") o.customer_name = value ? (party(value) || {}).name || null : null;
  else if (field === "broker_party_id") o.broker_name = value ? (party(value) || {}).name || null : null;
  else if (field === "transfer_department_id")
    o.transfer_department_name = value ? (departmentById(value) || {}).name || null : null;
}
/* An edit shows on the chips the moment the save comes back: the saved row goes into the page's copy of the order, the names that
   come from other tables are recomputed, and every chip for that order (Scheduler, Current Week, Driver Tabs, the drawer preview)
   is repainted. The full reload that still follows only catches what the server derives. */
function patchOrderLocal(oid, row) {
  var o = order(oid); if (!o) return null;
  if (row && lastPushMs()) {
    var edited = PUB_ORDER_FIELDS.some(function (f) { return f in row && String(o[f] == null ? "" : o[f]) !== String(row[f] == null ? "" : row[f]); }) ||
      (o.is_transfer && "notes" in row && String(o.notes || "") !== String(row.notes || ""));
    if (edited) PUB.dirty[oid] = Date.now();
  }
  if (row) {
    for (var k in row) o[k] = row[k];
    ["customer_party_id", "broker_party_id", "transfer_department_id"].forEach(function (f) { if (f in row) applyOrderFkDenorm(o, f, row[f]); });
  }
  Object.keys(CELLS || {}).forEach(function (key) { if (CELLS[key] && CELLS[key].oid === oid) repaintCell(key); });
  if (DRAWER_OID === oid && typeof refreshDrawerChipPreview === "function") refreshDrawerChipPreview();
  return o;
}
/* Every order currently sitting on the outside-carrier lane (D115), keyed by
   order id -> {carrierId, carrierCost}. Same one-map-per-render convention
   as placement(). Keyed off is_carrier (D122), not carrier_party_id — a
   freshly-dropped load sits here before it has a carrier name, and both the
   tracker's Carrier pill and the drawer's collapsible section need to know
   it's on the lane at all, not just once it's named. */
function carrierMap() {
  var m = {};
  DB.loads.forEach(function (l) {
    if (!l.is_carrier) return;
    (l.order_ids || []).forEach(function (oid) {
      m[oid] = { carrierId: l.carrier_party_id, carrierCost: l.carrier_cost };
    });
  });
  return m;
}
function locById(id) { return id ? (LOCS_BY_ID[id] || null) : null; }
/* Category color index (D72) — the editable legend, keyed by id. */
var CATCOLOR = {};
function buildCatColor() { CATCOLOR = {}; (DB.categories || []).forEach(function (c) { CATCOLOR[c.id] = c.color; }); }
/* Custom Database sheets (D74). */
function sheetById(id) { for (var i = 0; i < (DB.sheets || []).length; i++) if (DB.sheets[i].id === id) return DB.sheets[i]; return null; }
var SHEETCELLS = {};   // sheet_id -> { "r|c": {value,fmt} }
/* Change one sheet cell here in the app: both the working map and the loaded data it is rebuilt from on every redraw
   (otherwise a redraw put back the last loaded value). sc null removes the cell. */
function sheetCellPut(sid, r, c, sc) {
  var m = SHEETCELLS[sid] = SHEETCELLS[sid] || {}, key = r + "|" + c, list = DB.sheet_cells = DB.sheet_cells || [];
  for (var i = list.length - 1; i >= 0; i--) if (list[i].sheet_id === sid && +list[i].r === +r && +list[i].c === +c) list.splice(i, 1);
  if (!sc || ((sc.value == null || sc.value === "") && !Object.keys(sc.fmt || {}).length)) { delete m[key]; return; }
  m[key] = { value: sc.value == null || sc.value === "" ? null : sc.value, fmt: sc.fmt || {} };
  list.push({ sheet_id: sid, r: +r, c: +c, value: m[key].value, fmt: m[key].fmt });
}
function buildSheetCells() {
  SHEETCELLS = {};
  (DB.sheet_cells || []).forEach(function (sc) {
    (SHEETCELLS[sc.sheet_id] = SHEETCELLS[sc.sheet_id] || {})[sc.r + "|" + sc.c] = { value: sc.value, fmt: sc.fmt || {} };
  });
}
/* Spreadsheet column label: 0->A, 25->Z, 26->AA … */
function colLetter(n) { var s = ""; n = +n; do { s = String.fromCharCode(65 + (n % 26)) + s; n = Math.floor(n / 26) - 1; } while (n >= 0); return s; }
/* Per-cell formatting on the built-in Database grids (D76), keyed table|id|field. */
var GRIDFMT = {};
function buildGridFmt() {
  GRIDFMT = {};
  (DB.grid_cell_fmt || []).forEach(function (g) { GRIDFMT[g.table_name + "|" + g.row_id + "|" + g.field] = g.fmt || {}; });
}
function gridFmtOf(table, id, field) { return GRIDFMT[table + "|" + id + "|" + field] || {}; }
/* Conditional chip color for internal/bagger loads (D72): the fill comes LIVE
   from the bagger customer's designation, never the per-load stamp. An internal
   order names its bagger customer via `customer_party_id` (D65) — resolve that
   party to its location and read `category_id`. External orders return "" so the
   manual fmt/category path in chipHtml still applies. */
function designationColor(o) {
  if (!o || o.kind !== "internal") return "";
  var loc = o.customer_party_id ? locFor(o.customer_party_id) : null;
  var cid = loc && loc.category_id;
  return designationRuleColor(cid);
}
/* Internal Freight chip color: the load's own color when one is picked (Color in its side window, or Color Selected on the
   Internal Freight page; saved on the order as custom.color), otherwise its department's color (departments.color, set in
   Database → Internal Freight). Neither set: no fill. Drivers get the same color (Publish sends it). */
function transferOwnColor(o) { var c = o && o.custom && o.custom.color; return isHex(c) ? c : ""; }
function transferChipColor(o) {
  var own = transferOwnColor(o); if (own) return own;
  var dept = o && o.transfer_department_id ? departmentById(o.transfer_department_id) : null;
  return (dept && isHex(dept.color)) ? dept.color : "";
}
// The side window's Color swatch, redrawn in place (a department picked: its color shows at once).
function refreshXferSwatch(o) {
  var sw = document.querySelector('#drawer [data-xfercolor="' + (o && o.id) + '"]'); if (!sw) return;
  var own = transferOwnColor(o), c = transferChipColor(o);
  sw.style.background = c || ""; sw.style.color = c ? textOn(c) : "";
  sw.textContent = own ? "This Load’s Color" : c ? "Department Color" : "No Color";
}
// Set (hex) or clear ("" = back to the department color) the color of these Internal Freight loads, with Undo.
function setTransferColors(ids, hex, quiet) {
  ids = ids.filter(function (id) { var o = order(id); return o && o.is_transfer; });
  if (!ids.length) return Promise.resolve();
  var before = {}; ids.forEach(function (id) { before[id] = transferOwnColor(order(id)); });
  function apply(map) {
    return ids.reduce(function (p, id) {
      return p.then(function () {
        var v = map[id] || null;
        return api("row/custom", { table: "orders", id: id, key: "color", value: v }).then(function (row) {
          var o = order(id); if (!o) return;
          o.custom = (row && row.custom) || Object.assign({}, o.custom || {});
          if (!v) delete o.custom.color;
        });
      });
    }, Promise.resolve()).then(function () {
      render(); if (DRAWER_OID && ids.indexOf(DRAWER_OID) >= 0) openOrder(DRAWER_OID); else refreshDrawerChipPreview();
    });
  }
  var after = {}; ids.forEach(function (id) { after[id] = hex || ""; });
  return apply(after).then(function () {
    histPush(ids.length > 1 ? "color " + ids.length + " loads" : "load color", function () { return apply(before); }, function () { return apply(after); });
    if (!quiet) toast(hex ? (ids.length > 1 ? ids.length + " loads colored" : "Load colored") : (ids.length > 1 ? ids.length + " loads back to their department color" : "Back to the department color"));
  }).catch(function (err) { toast(err.message, true); });
}
function driver(id) { for (var i = 0; i < DB.drivers.length; i++) if (DB.drivers[i].id === id) return DB.drivers[i]; return null; }
/* Names are kept in full; the app shows the first name. Two active drivers with the same first name get a last initial (Matt S.). */
function dFirst(full) {
  var parts = String(full || "").trim().split(/\s+/); if (!parts[0]) return "";
  var first = parts[0].toLowerCase(), same = (DB.drivers || []).filter(function (d) { return d.active !== false && String(d.full_name || "").trim().split(/\s+/)[0].toLowerCase() === first; });
  if (same.length > 1 && parts.length > 1) return parts[0] + " " + parts[parts.length - 1].charAt(0).toUpperCase() + ".";
  return parts[0];
}
function truckById(id) { for (var i = 0; i < DB.trucks.length; i++) if (DB.trucks[i].id === id) return DB.trucks[i]; return null; }
/* External push-coloring (D85 Phase 2): once a load's pushed_at is set (the
   driver-tab push, D37), its chip follows the truck's CURRENT driver color —
   reassignment-aware, not frozen at push time — instead of the pre-push
   fmt/category color. Internal stays purely designation-driven (D72). */
function pushColorFor(o, v) {
  if (!o || o.kind !== "external" || !v || !v.pushedAt || !v.truckId) return "";
  var t = truckById(v.truckId);
  return (t && t.driver_id && isHex(t.driver_color)) ? t.driver_color : "";
}
function docsFor(oid) {
  // Driver scans are in DB.documents too; they're shown through DRIVER scans below
  // so "Bill with" decides which load they count for.
  return DB.documents.filter(function (d) { return d.order_id === oid && !DRIVER_SCAN_IDS[d.id]; })
    .concat(PROTO_SCANS.filter(function (d) { return d.order_id === oid; }));
}
/* Driver activity from Supabase (api_driver_activity): notes, POD/BOL scans and
   when each truck last opened Current Week / its own tab. Refreshed every minute
   while the dashboard is open. A scan always stays on file on the load it was
   scanned on; "Bill with" says which load it bills with (or none). */
var PROTO_SCANS = [], PROTO_SCAN_RECS = [];
var DRIVER_NOTES = {}, DRIVER_VIEWS = {}, DRIVER_SCAN_IDS = {}, LAST_PUBLISH_MS = 0, DRIVER_SIG = "";
// Which load a driver scan bills with: the load it was scanned on unless
// dispatch moved it (bill_order_id) or took it out of billing (null).
function scanBillOrder(r) { return r.bill_order_id === undefined ? r.order_id : r.bill_order_id; }
// Driver notes and scans as one newest-first list (the activity menu and its Date Range view).
function actItemsFrom(res) {
  return (res.notes || []).map(function (n) {
    return { id: n.id, k: "note", at: n.created_at, driver: n.driver_name, truck: n.truck_number, oid: n.order_id, text: n.body };
  }).concat((res.scans || []).filter(function (x) { return x.order_id; }).map(function (x) {
    return { id: x.id, k: "scan", at: x.created_at, driver: x.driver, truck: x.truck, oid: x.order_id, pages: x.pages || 1 };
  })).sort(function (a, b) { return a.at < b.at ? 1 : -1; });
}
function loadDriverActivity() {
  if (typeof api !== "function" || !DB || !DB.orders) return Promise.resolve();
  return api("driver/activity").then(function (res) {
    var notes = res.notes || [], scans = res.scans || [], views = res.views || [];
    var sig = [notes.length, notes[0] && notes[0].created_at, scans.length,
      scans.map(function (x) { return x.id + ":" + x.bill_decided + ":" + x.bill_order_id; }).join(",")].join("|");
    DRIVER_NOTES = {};
    notes.forEach(function (n) {
      (DRIVER_NOTES[n.order_id] = DRIVER_NOTES[n.order_id] || []).push(
        { id: n.id, at: n.created_at, driver: n.driver_name, truck: n.truck_number, text: n.body });
    });
    DRIVER_VIEWS = {};
    views.forEach(function (v) {
      var r = DRIVER_VIEWS[String(v.truck_number)] = DRIVER_VIEWS[String(v.truck_number)] || {};
      if (v.driver_name) r.name = v.driver_name;
      r[v.kind] = v.viewed_at;
    });
    LAST_PUBLISH_MS = res.last_publish ? Date.parse(res.last_publish) || 0 : 0;
    adoptPublishedWindow(res.last_publish, res.last_window);
    DRIVER_SCAN_IDS = {};
    scans.forEach(function (x) { DRIVER_SCAN_IDS[x.id] = true; });
    ACT_ITEMS = actItemsFrom(res);
    (res.read || []).forEach(function (id) { ACT_READ[id] = true; });
    PROTO_SCAN_RECS = scans.filter(function (x) { return x.order_id; }).map(function (x) {
      return { id: x.id, order_id: x.order_id, at: x.created_at, pages: x.pages || 1, driver: x.driver, truck: x.truck,
               storage_path: "driver-scan:" + x.storage_path,
               bill_order_id: x.bill_decided ? x.bill_order_id : undefined };
    });
    // A scan the driver named keeps that name ("Signed BOL Walmart.pdf", carried in the stored file's name); the rest are "<order #> scan1", "scan2" ... in the order they came in.
    var scanSeq = {};
    PROTO_SCAN_RECS.slice().sort(function (a, b) { return a.at < b.at ? -1 : 1; }).forEach(function (r) {
      var m = /\/\d+__([^/]+)\.pdf$/.exec(String(r.storage_path || ""));
      if (m) { r.name = m[1].replace(/_/g, " ") + ".pdf"; return; }
      var o = order(r.order_id), n = scanSeq[r.order_id] = (scanSeq[r.order_id] || 0) + 1;
      r.name = ((o && (o.rexius_order_no || o.broker_load_no)) || "Scan") + " scan" + n + ".pdf";
    });
    PROTO_SCANS = PROTO_SCAN_RECS.filter(function (r) { return scanBillOrder(r); }).map(function (r) {
      return { id: "scan-" + r.id, order_id: scanBillOrder(r), doc_type: "pod", created_at: r.at, proto: true,
        storage_path: r.storage_path, matched_by: "driver_scan",
        original_filename: r.name };
    });
    try { repaintSeen(); } catch (e) { /* header not drawn yet */ }
    if (sig === DRIVER_SIG) return;
    // In a text box: leave it for the next check (the signature is only kept once the screen shows it), so nothing is dropped.
    var a = document.activeElement;
    if (a && /^(INPUT|TEXTAREA)$/.test(a.tagName) && a.type !== "checkbox" && a.type !== "radio") return;
    var first = DRIVER_SIG === "";
    DRIVER_SIG = sig;
    if (DRAWER_OID) {
      var nEl = $("#dw-drvnotes"), sEl = $("#dw-drvscans");
      if (nEl) nEl.outerHTML = driverNotesHtml(DRAWER_OID);
      if (sEl) sEl.outerHTML = driverScansHtml(DRAWER_OID);
    }
    if (!first) { try { render(); } catch (e) { /* mid-load */ } }
  }).catch(function () { /* offline or not signed in yet: try again next minute */ });
}
/* Two dispatchers, one window. Drivers See From and Days are kept on each computer, so a publish from the other dispatcher left
   this dashboard's Current Week and Driver Tabs on a different window than the drivers got. When a newer publish shows up (from
   anyone), this dashboard takes the window it was published with. Changing the boxes yourself still works until the next publish. */
function adoptPublishedWindow(at, w) {
  if (!at || !w || !/^\d{4}-\d{2}-\d{2}$/.test(String(w.start_date || ""))) return;
  var seen = null; try { seen = localStorage.getItem("cwAdoptedAt"); } catch (e) { /* private mode */ }
  if (seen === at) return;
  var days = Math.max(1, Math.min(14, parseInt(w.days, 10) || 3));
  var same = CW_START === w.start_date && CW_DAYS === days;
  if (!same && typeof liveBusy === "function" && liveBusy()) return;   // in the middle of something: the next check (15s) takes it
  try { localStorage.setItem("cwAdoptedAt", at); } catch (e) { /* private mode */ }
  if (same) return;
  CW_START = w.start_date; CW_DAYS = days;
  try { localStorage.setItem("cwStart", CW_START); localStorage.setItem("cwDaysRolling", String(CW_DAYS)); } catch (e) { /* private mode */ }
  if (DB && DB.orders) { try { render(); } catch (e) { /* mid-load */ } }
}
// Every 15 seconds while the dashboard is in front, and right away when you come back to it.
var ACT_BUSY = false;
function actPoll() { if (document.hidden || ACT_BUSY) return; ACT_BUSY = true; loadDriverActivity().then(function () { ACT_BUSY = false; }, function () { ACT_BUSY = false; }); }
setInterval(actPoll, 15000);

/* ── Live updates (two dispatchers on one dashboard) ─────────────────────────────────────────────────────
   Every few seconds the dashboard asks Supabase what changed since its last fetch (the same History-log call a normal save uses).
   If someone else changed something, it redraws from the merged copy, but only when you are not in the middle of something
   (typing, a drag, a popup): a waiting update is applied the moment you are idle. The order open in the side window is refreshed
   too, or closed if someone deleted it. */
var LIVE = { busy: false, pending: false, ids: {}, drag: false, ms: 4000 };
var RELOADING = 0;
document.addEventListener("dragstart", function () { LIVE.drag = true; }, true);
document.addEventListener("dragend", function () { LIVE.drag = false; }, true);
document.addEventListener("drop", function () { setTimeout(function () { LIVE.drag = false; }, 0); }, true);
/* When you last clicked or typed: a box or dropdown you're working in is not redrawn under you (a redraw closes an open
   dropdown and drops the cursor, and the arrow keys then switch pages). Updates wait until you've been idle in it 20s. */
var LIVE_TOUCH = 0;
document.addEventListener("pointerdown", function () { LIVE_TOUCH = Date.now(); }, true);
document.addEventListener("keydown", function () { LIVE_TOUCH = Date.now(); }, true);
function liveBusy() {
  var a = document.activeElement;
  if (a && a.tagName === "SELECT") return true;
  if (a && /^(INPUT|TEXTAREA)$/.test(a.tagName) && !/^(checkbox|radio|button|submit)$/.test(a.type) && Date.now() - LIVE_TOUCH < 20000) return true;
  // A text box with something typed in it that isn't saved yet is off limits; one you only clicked into is not.
  if (a && /^(INPUT|TEXTAREA)$/.test(a.tagName) && a.type !== "checkbox" && a.type !== "radio" && a.type !== "button" && a.type !== "submit" &&
      (a.value !== a.defaultValue || a.classList.contains("cell-input"))) return true;
  if (a && a.isContentEditable) return true;
  if (LIVE.drag) return true;
  if (typeof EDITING !== "undefined" && EDITING) return true;
  if ((typeof MARQ !== "undefined" && MARQ) || (typeof FILL !== "undefined" && FILL) || (typeof NOTEDRAG !== "undefined" && NOTEDRAG) ||
      (typeof ROWDRAG !== "undefined" && ROWDRAG) || (typeof BDRAG !== "undefined" && BDRAG)) return true;
  var m = document.getElementById("modal"); if (m && m.classList.contains("on")) return true;
  if (typeof PN_OPEN !== "undefined" && PN_OPEN) return true;
  return false;
}
function liveApply() {
  var ids = LIVE.ids; LIVE.pending = false; LIVE.ids = {};
  AUTOSTAGE_OFF = true;          // other people's new orders are not staged on this screen
  return reload().then(function () {
    if (!DRAWER_OID) return;
    if (!order(DRAWER_OID)) { closeDrawer(); toast("That order was deleted by someone else", true); return; }
    if (ids[DRAWER_OID] || ids.__all) openOrder(DRAWER_OID);
  });
}
function livePoll() {
  if (LIVE.busy || document.hidden || typeof DB === "undefined" || !DB || !DB.orders) return;
  if (API_WRITES.open || RELOADING) return;      // one of your own saves is still going: let it finish and redraw first
  LIVE.busy = true;
  var seq = API_WRITES.seq;
  api("bootstrap/poll").then(function (r) {
    if (r && r.changed) { LIVE.pending = true; if (r.all) LIVE.ids.__all = true; (r.orders || []).forEach(function (id) { LIVE.ids[id] = true; }); }
    // If you saved something while this check was running, your own redraw owns the screen; the next check applies the rest.
    if (seq !== API_WRITES.seq || API_WRITES.open || RELOADING) return;
    if (LIVE.pending && !liveBusy()) return liveApply();
  }).catch(function () { /* offline or signed out: try again next time */ }).then(function () { LIVE.busy = false; });
}
setInterval(livePoll, LIVE.ms);
document.addEventListener("visibilitychange", function () { if (!document.hidden) livePoll(); });
window.addEventListener("focus", livePoll);

document.addEventListener("visibilitychange", actPoll);
window.addEventListener("focus", actPoll);
/* Driver scans section in the order drawer. A scan always stays on file on
   the load it was scanned on; dispatch picks whether it bills, and with
   which load (a BOL scanned on the wrong load, paperwork you don't bill). */
function orderLabel(o) { return (o.rexius_order_no || o.broker_load_no || "no #") + " · " + buildChip(o).title; }
function driverScansHtml(oid) {
  var recs = PROTO_SCAN_RECS.filter(function (r) { return r.order_id === oid || scanBillOrder(r) === oid; });
  var h = '<div id="dw-drvscans"><div class="sec-h">Driver scans — ' + recs.length + "</div>";
  if (!recs.length) return h + '<p class="drvnote-empty">No POD / BOL scans from the driver yet.</p></div>';
  var choices = orders().filter(function (o) { return isExt(o) && !o.is_transfer && !o.billed_date && !isHistorical(o); });
  return h + '<div class="drvnote-list">' + recs.map(function (r) {
    var d = new Date(r.at), bill = scanBillOrder(r), here = r.order_id === oid, src = order(r.order_id);
    var opts = [["", "Not for billing (keep on file)"]], seen = {};
    [r.order_id, bill].concat(choices.map(function (o) { return o.id; })).forEach(function (id) {
      var o = id && order(id); if (!o || seen[id]) return; seen[id] = 1;
      opts.push([id, (id === r.order_id ? "Scanned on · " : "") + orderLabel(o)]);
    });
    var status = !bill ? "Not used for billing" : bill === oid ? (here ? "Billing with this load" : "Moved here from " + (src ? orderLabel(src) : "another load"))
      : "Billing with " + (order(bill) ? orderLabel(order(bill)) : "another load");
    return '<div class="drvnote dscan"><div class="drvnote-hd"><b>' + esc(r.driver || "Driver") + "</b><span>" +
      esc(fmtDate(d) + " " +
        d.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" }) + " · " + r.pages + " page" + (r.pages > 1 ? "s" : "")) + "</span></div>" +
      '<div class="dscan-row"><span class="dscan-st' + (bill ? "" : " off") + '">' + esc(status) + "</span>" +
      '<button class="btn sm" data-viewpath="' + esc(r.storage_path) + '" data-viewname="POD scan">View</button></div>' +
      '<label class="dscan-bill">Bill with <select data-scan-bill="' + esc(r.id) + '">' + opts.map(function (op) {
        return '<option value="' + esc(op[0]) + '"' + ((op[0] || null) === (bill || null) ? " selected" : "") + ">" + esc(op[1]) + "</option>";
      }).join("") + "</select></label></div>";
  }).join("") + "</div></div>";
}
document.addEventListener("change", function (e) {
  var sel = e.target.closest && e.target.closest("[data-scan-bill]");
  if (!sel) return;
  var id = sel.getAttribute("data-scan-bill"), val = sel.value || null;
  api("driver/scan-bill", { id: id, bill_order_id: val }).then(function () {
    toast(val ? "Scan will bill with " + orderLabel(order(val)) : "Scan kept on file, not billed");
    DRIVER_SIG = "x"; return loadDriverActivity();
  }).catch(function (err) { toast(err.message, true); });
});
function isExt(o) { return o && o.kind === "external"; }
/* Backfilled 2025 rows (D65) — real on the Scheduler and in Reports, but kept
   out of the working Orders grids and the biller queue so history doesn't flood
   the live workflow. */
function isHistorical(o) { return !!(o && o.custom && o.custom.source === "sheet2025"); }
/* Any sheet-imported order (2025 or the 2026 YTD backfill, D220) — used only
   for chip rendering (buildChip below). 2026 rows are NOT isHistorical: Nate
   wants them visible in Orders/Billing and eventually document-matched/
   billed like normal orders, unlike 2025's permanent read-only history. They
   still land with no broker/customer/pickup/delivery set though, so the
   chip needs the same raw-lane-text fallback 2025 already has, or it'd show
   a broken-looking "(no customer)" / "? -> ?" instead of anything useful. */
function isSheetImport(o) { return !!(o && o.custom && /^sheet20\d\d$/.test(o.custom.source || "")); }
/* A sheet-imported row that reconciliation has since resolved to a real
   broker (external) or customer (internal) — D221 continued, found live
   2026-09-12: buildChip's raw-lane-text fallback below keyed purely off
   isSheetImport, so a row reconcile_external_orders.py/reconcile_internal_
   orders.py had already matched still rendered its original raw note
   forever instead of a real chip, because reconciliation never clears
   custom.source. A transfer is excluded here — it already gets its own
   "Internal Freight · <department>" line further down and was never
   raw-text to begin with once reclassified. */
function sheetImportUnresolved(o) {
  if (!isSheetImport(o) || o.is_transfer) return false;
  return isExt(o) ? !o.broker_party_id : !o.customer_party_id;
}
/* Truck-off lookup, keyed "truck|date" -> note (D65). */
var OFFDAYS = {};
function buildOffDays() {
  OFFDAYS = {};
  (DB.truck_off_days || []).forEach(function (o) {
    OFFDAYS[o.truck_id + "|" + String(o.off_date).slice(0, 10)] = o.note || "Off";
  });
}
/* Day-note lookup, keyed by date -> {id, text} (D230). A dispatcher-only
   annotation on the date itself, not a truck/slot — never confuse with
   OFFDAYS (per-truck) or CELLS' schedule_notes (per-cell). */
var DAY_NOTES = {};
function buildDayNotes() {
  DAY_NOTES = {};
  (DB.day_notes || []).forEach(function (n) {
    DAY_NOTES[String(n.note_date).slice(0, 10)] = n;
  });
}
function dayNote(ds) { return DAY_NOTES[ds] || null; }
function cellKey(d, dt, s) { return d + "|" + dt + "|" + s; }

/* Where every order currently sits on the board. Keyed by truck (D32) — a
   truck has the permanent Scheduler spot, the driver riding it is whoever
   driver_truck_assignments currently says. */
function placement() {
  var map = {};
  DB.loads.forEach(function (l) {
    if (!l.scheduled_date || !l.slot) return;
    // Carrier-lane loads (D115) have no truck_id by design (loads_driver_
    // xor_carrier) — CARRIER_TID is their cell-key identity instead. Keyed
    // off is_carrier (D122), not carrier_party_id, so an unnamed carrier
    // load still renders on the lane instead of vanishing.
    var tid = l.is_carrier ? CARRIER_TID : l.truck_id;
    if (!tid) return;
    (l.order_ids || []).forEach(function (oid) {
      map[oid] = cellKey(tid, String(l.scheduled_date).slice(0, 10), l.slot);
    });
  });
  return map;
}
/* DAYSLOT: how many load-rows a given date needs (max slot used across trucks),
   so a day can grow past the default 3 when a truck has more loads (D65). */
var DAYSLOT = {};
/* Extra rows a day shows beyond its loads (D68) — "add a row to this day" for
   the rare 4th+ load on a truck. Right-click the date. */
var DAYADD = {}; // date -> explicit displayed slot count above the required minimum
/* DAYREAL: dates with a load or a typed (or OFF) cell on them. Only these open a weekend by themselves; a cell that is only colored
   or formatted doesn't, so coloring a big selection never opens a weekend, and a weekend opened by mistake can be collapsed. */
var DAYREAL = {};
function weekendOpen(ds) { return !!(WEEKEND_ON[ds] || DAYREAL[ds]); }
function cellContents() {
  var m = {}; DAYSLOT = {}; DAYREAL = {};
  function bump(ds, slot) { if (slot > (DAYSLOT[ds] || 0)) DAYSLOT[ds] = slot; }
  DB.loads.forEach(function (l) {
    if (!l.scheduled_date || !l.slot) return;
    var tid = l.is_carrier ? CARRIER_TID : l.truck_id;
    if (!tid) return;
    var ds = String(l.scheduled_date).slice(0, 10);
    var k = cellKey(tid, ds, l.slot);
    if ((l.order_ids || []).length) {
      m[k] = { oid: l.order_ids[0], cat: l.cat_color || "",
               catId: l.category_id || "", fmt: l.fmt || {}, truckId: l.truck_id, pushedAt: l.pushed_at,
               carrierId: l.carrier_party_id, carrierCost: l.carrier_cost };
      bump(ds, l.slot); DAYREAL[ds] = true;
    }
  });
  DB.notes.forEach(function (n) {
    var ds = String(n.scheduled_date).slice(0, 10);
    m[cellKey(n.truck_id, ds, n.slot)] = { text: n.body, cat: n.cat_color || "", catId: n.category_id || "", fmt: n.fmt || {} };
    bump(ds, n.slot);
    if (String(n.body || "").trim() || (n.fmt && n.fmt.off)) DAYREAL[ds] = true;
  });
  return m;
}
var CELLS = {};
/* A cell entry with no .oid is a plain schedule_notes row (text and/or fmt/
   category, no real load) — distinct from a real placed load. Drag/drop
   (D250) treats only a real load as "occupied"; a text-only cell is a valid
   drop target that gets replaced. */
function cellHasLoad(key) { return !!(CELLS[key] && CELLS[key].oid); }

/* Appointments are plain text now: whatever is typed under a pick or drop goes to the driver tab as typed.
   A normal (one pick, one drop) order keeps them on the order (pick_appt_text / drop_appt_text); stops of a
   multi-stop route keep theirs in the stop's own note. */
var APPT_TEXT = { pick: "pick_appt_text", drop: "drop_appt_text" };
function apptGet(oid, which) {
  var o = order(oid); if (!o) return "";
  var t = o[APPT_TEXT[which]];
  return t ? String(t) : "";
}
function apptSet(oid, which, text) {
  var body = { id: oid }; body[APPT_TEXT[which]] = text || "";
  return api("order/update", body).then(function (row) {
    patchOrderLocal(oid, row);
    return row;
  });
}
// Any appointment on this load, on the order or on one of its stops.
function apptHas(oid) {
  var o = order(oid);
  if (apptGet(oid, "pick") || apptGet(oid, "drop")) return true;
  return !!(o && o.route_mode === "custom" && orderStops(oid).some(function (s) { return s.notes; }));
}
/* Little notepad for the note line on external chips. */
var NOTEPAD_ICON = '<svg class="notepad" width="10" height="10" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3.5 2h9v12h-9zM6 5.5h4M6 8h4M6 10.5h2.5"/></svg> ';
/* ── Chip construction — built, never stored ─────────────────────────────── */
function buildChip(o) {
  var flags = [], notes = [], pnote = "", win = "anytime", title, line, route, nums;
  /* Backfilled sheet rows (D65, extended D220) carry the raw sheet lane text
     and no broker/order number — show the lane text plainly, the way the old
     sheet read, instead of "(no broker) / NO ORDER #". */
  if (sheetImportUnresolved(o)) {
    return { title: o.notes || "(load)", line: o.customer_name || "",
             win: isExt(o) ? "ext" : "anytime", flags: [], note: "", needsNumber: false };
  }
  if (isExt(o) && o.is_transfer) {
    win = "ext";
    title = o.notes || "(no load info)";
    line = "Internal Freight · " + (o.transfer_department_name || "(no department)");
  } else if (isExt(o)) {
    win = "ext";
    title = o.broker_name || "(no customer)";
    /* City → City is the single most-scanned field on an external chip
       (Nate, dashboard-only — this never reaches Sheets/drivers) — it gets
       its own bold, slightly-larger line plus the state, and the load#/
       order# pair moves to a second line so neither one gets cut off
       squeezed onto a single joined string (chipHtml's meta-2line-route
       branch below renders route/nums as two real lines). */
    var origin = locById(o.pickup_location_id), drop = locById(o.delivery_location_id);
    var originTxt = origin && origin.city ? origin.city + (origin.state ? ", " + origin.state : "") : "?";
    var dropTxt = drop && drop.city ? drop.city + (drop.state ? ", " + drop.state : "") : "?";
    route = originTxt + " → " + dropTxt;
    if (o.route_mode === "custom") route += " · " + routeCompactLabel(o);
    nums = (o.broker_load_no || "no load #") + " / " + (o.rexius_order_no || "no order #");
    line = route + " · " + nums;
    if (o.tarp) flags.push("TARP");
    if (o.curtain_van) flags.push("CURTAIN VAN");
    if (o.backhaul) flags.push("BACKHAUL");   // dispatcher-only: never published to drivers or the bag plant
    pnote = o.notes || "";   // the private note: boxed on the chip so it can't be missed
  } else {
    title = o.customer_name || "(no customer)";
    line = (o.pallet_count ? o.pallet_count + " PAL · " : "") + (o.rexius_order_no || "no order #");
    var loc = o.customer_party_id ? locFor(o.customer_party_id) : null;
    if (loc) {
      // EAST/Umatilla is a separate is_umatilla boolean (D36), NOT a timing_window
      // value — the old `=== "umatilla"` check never matched, so EAST cells lost
      // their color (D82). timing_window is early/anytime only.
      var east = loc.is_umatilla;
      win = loc.timing_window === "early" ? (east ? "earlyE" : "early") : (east ? "anytimeE" : "anytime");
      if (loc.timing_window) flags.push(String(loc.timing_window).toUpperCase());
      /* Color/designation already communicates the lane. The equipment badge
         says only what the driver needs: forklift, Spyder, or no forklift. */
      if (loc.forklift) {
        var fork = String(loc.forklift).trim().toLowerCase();
        if (fork === "nf" || fork === "none" || fork === "no" || fork === "no forklift") flags.push("NO FORKLIFT");
        else if (fork.indexOf("spyder") >= 0) flags.push("SPYDER");
        else flags.push("FORKLIFT");
      }
      if (loc.notes) notes.push(loc.notes);
    }
    pnote = o.notes || ""; // this dispatch's own private note, from the drawer — D34
  }
  return { title: title, line: line, route: route, nums: nums, win: win, flags: flags, pnote: pnote,
           note: notes.join(" · "), needsNumber: !o.rexius_order_no && !o.is_transfer };
}
function chipHtml(o, drag, extra, catColor, fmt, pushColor, pushed) {
  // Changed since its load was last published (a full publish or Publish one driver): back to the plain look until published again.
  // `pushed` is the load's published time; PUB.dirty holds when the order was last edited.
  var ed = PUB.dirty[o.id];
  if (pushed && ed && (ed === true || typeof pushed !== "string" || ed > Date.parse(pushed))) pushed = false;
  var ch = buildChip(o), w = WIN[ch.win] || WIN.anytime;
  fmt = fmt || {};
  // Driver tab note (D140) — the one note that's actually pushed to the
  // driver's Sheets tab, same field on every order kind. o.notes ("Load
  // Info") is the separate dispatcher-private note (ch.note above) and
  // never shows here.
  var dispatchNote = o.driver_note || "";
  /* Fill precedence: internal/bagger loads are PURELY designation-driven (D72) —
     the delivery customer's designation color wins and the per-load fmt/category
     is ignored. Internal Freight transfers (D127 follow-up #2) are purely their
     department's static color (departments.color, per-department, same tier as
     designation) — no push/fmt/category override. External loads: once pushed,
     the truck's current driver color wins (D85 Phase 2); pre-push keeps the D67
     rule — hand-painted fmt.fill, else the per-load category color, else the
     derived timing edge. */
  var dsg = designationColor(o);
  var fill = (o && o.is_transfer) ? transferChipColor(o)
           : dsg ? dsg
           : (o && o.kind === "internal") ? ""   // internal, no designation set yet
           : (isHex(pushColor)) ? pushColor
           : (isHex(fmt.fill)) ? fmt.fill
           : (isHex(catColor)) ? catColor : "";
  /* External loads only (Nate): before a load is pushed to the drivers the
     chip is plain — white with a thick edge in its color. Once pushed, it
     takes a soft tint of the truck's driver color, edge unchanged. Text stays
     the normal ink either way. Bag (07-) orders and Internal Freight keep the
     original solid fill. */
  var plainExt = isExt(o) && !o.is_transfer;
  var filled = !plainExt && !!fill;
  var tinted = plainExt && !!fill && !!pushed;
  var edge = fill || w.c;
  var textc = (isHex(fmt.text)) ? fmt.text : (filled ? textOn(fill) : "");
  var ws = "";
  if (textc) ws += "color:" + textc + ";";
  if (fmt.bold) ws += "font-weight:800;";
  if (fmt.italic) ws += "font-style:italic;";
  if (fmt.size) { var _fs = parseInt(fmt.size, 10); if (_fs > 0) ws += "font-size:" + _fs + "px;"; }
  var bg = filled ? ";background:" + fill + (textc ? ";color:" + textc : "")
         : tinted ? ";background:color-mix(in srgb," + fill + " 17%,var(--panel))" : "";
  var chipTitle = [ch.title, ch.line].concat(ch.flags || []).concat(ch.pnote ? [ch.pnote] : []).concat(ch.note ? [ch.note] : [])
    .concat(dispatchNote ? [dispatchNote] : []).filter(Boolean).join(" · ");
  /* Timing (EARLY/ANYTIME) uses the same high-contrast callout as EAST,
     forklift, and tarp. A timing-colored badge disappeared into a filled
     designation chip when the two colors were close. */
  var f = ch.flags.map(function (x) {
    return '<span class="flag">' + esc(x) + "</span>";
  }).join("");
  if (ch.needsNumber) f += '<span class="flag warn" title="No Rexius order number">NO ORDER #</span>';
  /* Internal (Bag Orders) chips: PAL count and Solomon # on their own lines,
     not joined into one "24 PAL · 07-0826-0100" string (Nate, live) — the
     joined form let the browser's default line-breaking treat the order
     number's hyphens as break points, splitting it mid-string when the
     chip ran narrow. .meta-2line stacks unconditionally (not a width-
     dependent wrap) and .nowrap keeps the order number itself atomic, so
     it always moves to its own line whole, never splits. Scoped to
     kind==='internal' only — Internal Freight transfers keep the single
     joined .meta line (they don't have a real pickup/delivery route).
     External (non-transfer) chips get their own two-line layout (dashboard
     only, never Sheets/drivers, Nate: "city to city is one of the most
     important things im looking at as i scan") — city/state route on its
     own bold, slightly-larger line via .meta-route, load#/order# below it
     on the normal small line so neither gets cut off squeezed into one
     joined string. */
  var metaHtml = (o.kind === "internal" && !o.is_transfer)
    ? '<div class="meta meta-2line">' +
        (o.pallet_count ? "<span>" + esc(o.pallet_count) + " PAL</span>" : "") +
        '<span class="nowrap">' + esc(o.rexius_order_no || "no order #") + "</span></div>"
    : (isExt(o) && !o.is_transfer)
    ? '<div class="meta meta-2line meta-route"><span class="route-line">' + esc(ch.route) + "</span>" +
        '<span class="numln"><i>Load #:</i> <b class="nowrap">' + esc(o.broker_load_no || "none") + "</b></span>" +
        '<span class="numln"><i>Rexius Order:</i> <b class="nowrap">' + esc(o.rexius_order_no || "none") + "</b></span></div>"
    : '<div class="meta"><span>' + esc(ch.line) + "</span></div>";
  var hasAppt = plainExt && apptHas(o.id);
  return '<div class="chip' + (filled ? " filled" : "") + (plainExt ? " xchip" : "") + (o.is_transfer ? " xfer" : "") + (tinted ? " tinted" : "") + (hasAppt ? " has-appt" : "") + '" style="--edge:' + edge + bg + '" draggable="' + (drag ? "true" : "false") +
    '" data-oid="' + o.id + '" title="' + esc(chipTitle) + '" ' + (extra || "") + ">" +
    (hasAppt ? '<span class="appt-ind" title="This load has an appointment">APPT</span>' : "") +
    '<div class="who"' + (ws ? ' style="' + ws + '"' : "") + ">" + esc(ch.title) + "</div>" +
    metaHtml +
    (f ? '<div class="flags">' + f + "</div>" : "") +
    (ch.pnote ? '<div class="note pnote" title="Private note: only you see this">' + NOTEPAD_ICON + esc(ch.pnote) + "</div>" : "") +
    (ch.note ? '<div class="note">' + NOTEPAD_ICON + esc(ch.note) + "</div>" : "") +
    /* Driver tab note (D140) — the pushed note, distinct from ch.note above
       (dispatcher-private, customer/location-derived, never pushed). */
    (dispatchNote ? '<div class="dnote">&#9998; ' + esc(dispatchNote) + "</div>" : "") + "</div>";
}

/* ── Dates ───────────────────────────────────────────────────────────────── */
var DOW = ["SUN", "MON", "TUE", "WED", "THU", "FRI", "SAT"];
var MON = ["JANUARY","FEBRUARY","MARCH","APRIL","MAY","JUNE","JULY","AUGUST","SEPTEMBER","OCTOBER","NOVEMBER","DECEMBER"];
function iso(d) { return d.toISOString().slice(0, 10); }
function addDays(d, n) { var r = new Date(d); r.setUTCDate(r.getUTCDate() + n); return r; }
/* MM/DD/YYYY display <-> ISO, for the smart date-range inputs (D151). */
function isoToMdy(iso) {
  if (!iso || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) return "";
  var p = iso.split("-");
  return p[1] + "/" + p[2] + "/" + p[0];
}

/* ── PDF libraries, loaded on first use ───────────────────────────────────
   pdf.js (read PDFs), Tesseract (OCR) and pdf-lib (write/merge PDFs) are about
   900 KB together, so the page doesn't load them at startup: the first feature
   that needs one calls loadVendor(...).then(...). Each file loads once; a
   failed load can be retried by the next use. */
var VENDOR = {
  pdfjs:  { src: "vendor/pdf.min.js",       global: "pdfjsLib" },
  tess:   { src: "vendor/tesseract.min.js", global: "Tesseract" },
  pdflib: { src: "vendor/pdf-lib.min.js",   global: "PDFLib" }
}, VENDOR_LOADING = {};
function loadVendor() {
  return Promise.all(Array.prototype.map.call(arguments, function (name) {
    var v = VENDOR[name];
    if (window[v.global]) return Promise.resolve();
    return VENDOR_LOADING[name] || (VENDOR_LOADING[name] = new Promise(function (res, rej) {
      var s = document.createElement("script");
      s.src = v.src;
      s.onload = function () {
        if (name === "pdfjs") pdfjsLib.GlobalWorkerOptions.workerSrc = "vendor/pdf.worker.min.js";
        res();
      };
      s.onerror = function () { delete VENDOR_LOADING[name]; s.remove(); rej(new Error("Couldn't load " + v.src)); };
      document.head.appendChild(s);
    }));
  }));
}

/* ── PDF extraction — ported from legacy/invoicing-local ─────────────────── */
function pdfText(b64) {
  return loadVendor("pdfjs").then(function () {
    return pdfjsLib.getDocument({ data: bytesFromB64(b64) }).promise;
  }).then(function (pdf) {
    var jobs = [];
    for (var p = 1; p <= pdf.numPages; p++) jobs.push(pdf.getPage(p).then(function (pg) {
      return pg.getTextContent().then(function (c) { return c.items.map(function (i) { return i.str; }).join(" "); });
    }));
    return Promise.all(jobs).then(function (a) { return a.join("\n"); });
  }).catch(function () { return ""; });
}

/* ── OCR fallback for scanned rate cons (Phase 4, D27) ──────────────────────
   Scanned PDFs have no text layer at all — pdf.js returns nothing, as it does
   on fixtures/Rosboro 884895.pdf (D6). Vendored the same way as pdf.js: a
   Tesseract.js worker running fully client-side against the vendored English
   model, so this works offline and needs no server or cloud OCR account. */
var OCR_WORKER = null, OCR_WARMED = false;
function getOcrWorker() {
  if (!OCR_WORKER) {
    OCR_WORKER = loadVendor("tess").then(function () {
      var base = new URL("vendor/", location.href).href; // must be absolute — the worker's own base URL is a blob:, so relative paths don't resolve. Relative to the page so a sub-path static host works.
      return Tesseract.createWorker("eng", 1, {
        workerPath: base + "worker.min.js",
        corePath: base + "tesseract-core.wasm.js",
        langPath: base.slice(0, -1),
        gzip: true
      });
    });
    OCR_WORKER.catch(function () { OCR_WORKER = null; });   // let the next use try again
  }
  return OCR_WORKER;
}
function pdfPageImage(pdf, pageNum) {
  return pdf.getPage(pageNum).then(function (page) {
    var viewport = page.getViewport({ scale: 2.5 }); // upscaled for OCR legibility
    var canvas = document.createElement("canvas");
    canvas.width = viewport.width; canvas.height = viewport.height;
    return page.render({ canvasContext: canvas.getContext("2d"), viewport: viewport }).promise
      .then(function () { return canvas.toDataURL("image/png"); });
  });
}
function ocrPdf(b64, onProgress, opts) {
  opts = opts || {};
  return loadVendor("pdfjs").then(function () {
    return pdfjsLib.getDocument({ data: bytesFromB64(b64) }).promise;
  }).then(function (pdf) {
    return getOcrWorker().then(function (worker) {
      var last = opts.maxPages ? Math.min(pdf.numPages, opts.maxPages) : pdf.numPages;
      var pages = []; for (var i = 1; i <= last; i++) pages.push(i);
      var finished = false;
      return pages.reduce(function (chain, n) {
        return chain.then(function (acc) {
          if (finished) return acc;
          if (onProgress) onProgress(n, last);
          return pdfPageImage(pdf, n).then(function (dataUrl) {
            return worker.recognize(dataUrl).then(function (r) {
              var all = acc + "\n" + (r.data.text || "");
              if (opts.enough && opts.enough(all)) finished = true;   // everything we need is already on the pages read
              return all;
            });
          });
        });
      }, Promise.resolve(""));
    });
  }).catch(function (e) { console.error("OCR failed", e); return ""; });
}

/* normBroker — legacy/invoicing-local/index.html:1500 */
var STRIP_WORDS = /\b(INC|LLC|CO|CORP|LTD|INCORPORATED|COMPANY|COMPANIES|INDUSTRIES|INDUSTRY|TRANSPORTATION|TRANSPORT|LOGISTICS|LOGISTIC|FREIGHT|TRUCKING|TRUCK|SERVICES|SERVICE|GROUP|INTERNATIONAL|INTL|SUPPLY|ENTERPRISES|ENTERPRISE|BROKER|BROKERS|BROKERAGE|CARRIER|CARRIERS|DISTRIBUTION|WAREHOUSING|HOLDINGS)\b/g;
function normBroker(s) {
  return (s || "").toUpperCase().replace(/\+\+.*$/, "").replace(/[^A-Z0-9\s]/g, " ")
    .replace(/\b\d+\b/g, " ").replace(STRIP_WORDS, " ").replace(/\s+/g, " ").trim();
}
/* The legacy app matched against the whole "outside customer list" tab, which is
   the AP-billing directory — it holds mills and direct customers, not just
   brokers. Rate con filenames are often the MILL ("Rosboro 884895"), so
   filtering to is_broker only would miss them. Match the same population. */
function brokerList() {
  return DB.parties.filter(function (p) {
    return (p.is_broker && !p.broker_archived_at) ||
      (p.is_customer && !p.customer_archived_at);
  });
}
function findBroker(raw) {                       // Jaccard, threshold 0.45
  var inv = normBroker(raw); if (!inv) return null;
  var best = null, bestScore = 0;
  brokerList().forEach(function (b) {
    var br = normBroker(b.name); if (!br) return;
    var score;
    if (inv === br) score = 1;
    else if (inv.indexOf(br) !== -1 || br.indexOf(inv) !== -1) score = 0.9;
    else {
      var iw = {}, bw = {}, inter = 0, union = 0;
      inv.split(/\s+/).forEach(function (w) { if (w) iw[w] = 1; });
      br.split(/\s+/).forEach(function (w) { if (w) bw[w] = 1; });
      Object.keys(iw).forEach(function (w) { union++; if (bw[w]) inter++; });
      Object.keys(bw).forEach(function (w) { if (!iw[w]) union++; });
      score = union > 0 ? inter / union : 0;
    }
    if (score > bestScore) { bestScore = score; best = b; }
  });
  return bestScore >= 0.45 ? { broker: best, score: bestScore } : null;
}
var SOLOMON = /\d{2}-\d{4}-\d{4}/;              /* legacy tms Code.js:517, :876 */

/* parseRateCon — reads a rate con (OCR text, a PDF text layer, or a pasted email) with the reader in
   ratecon-parser.js, which knows each broker's layout, and returns the shape the rest of the app uses.
     broker / broker_id   the matched customer or broker (only when it matches one on file)
     load_no, solomon, po, rate
     pickup, delivery     { name, address, city, state, zip, appt, conf }, conf "ok" or "check"
     rc                   the reader's full answer: .family, .conf (per field), .missing, .stops */
function parseRateCon(text, filename) {
  var RC = window.Dept12RateCon;
  var rc = RC.parse(text, { filename: filename, brokers: brokerList().map(function (b) { return b.name; }) });
  var f = rc.fields;
  var out = { broker: "", load_no: f.load_no || "", solomon: fmtOrderNo(f.rexius_order_no || "", "external"), po: f.po || "", delivery_number: f.delivery_number || "",
              rate: f.rate == null ? null : f.rate, source: [], rc: rc, family: rc.family };
  if (f.broker) {
    var exact = brokerList().filter(function (b) { return b.name === f.broker; })[0];
    var hit = exact ? { broker: exact } : findBroker(f.broker);
    if (hit && hit.broker) { out.broker = hit.broker.name; out.broker_id = hit.broker.id; out.broker_conf = exact ? rc.conf.broker : "check"; }
    else out.broker_guess = f.broker;
  }
  function shape(s) { return s ? { name: s.name, address: s.address, city: s.city, state: s.state, zip: s.zip, appt: s.appt, conf: s.conf } : null; }
  out.pickup = shape(rc.pickup); out.delivery = shape(rc.delivery);
  out.stops = rc.stops.map(function (s) { var x = shape(s); x.stop_type = s.type; return x; });
  if (out.load_no) out.source.push("load #");
  if (out.po) out.source.push("PO");
  if (out.rate != null) out.source.push("rate");
  if (out.broker) out.source.push("broker");
  if (out.pickup) out.source.push("pickup");
  if (out.delivery) out.source.push("delivery");
  return out;
}

/* Reading a scanned Rexius invoice. Reading the whole page as one block misses the small boxes: on 428 real scans
   the full-page read found the invoice number 72% of the time and the Rexius order number almost never (the table
   cell is shaded and the number prints with no dashes). The form is the same every time, so read just the two boxes
   that matter, each on its own: the top right (invoice date, invoice no., customer no.) and the order table (order no.).
   Tested on those 428 scans: invoice number 99%, order number 99%, and every order number matched the delivery
   receipt in the same file. Smaller pictures also make it faster than reading the whole page. */
var INVOICE_BANDS = {
  head:  { box: [0.60, 0.0, 1.0, 0.22],    zoom: 2 },     // invoice date, invoice no., customer no.
  table: { box: [0.0, 0.295, 1.0, 0.37],   zoom: 2 },     // the order table: Rexius order no.
  row:   { box: [0.0, 0.312, 1.0, 0.352],  zoom: 3 },     // its one data row: customer order no. (the broker's load #), truck, terms
  sold:  { box: [0.0, 0.18, 1.0, 0.30],    zoom: 2 }      // Sold To / Shipped To: names and street addresses
};
function loadImageEl(src) {
  return new Promise(function (res, rej) { var im = new Image(); im.onload = function () { res(im); }; im.onerror = rej; im.src = src; });
}
function readInvoiceBands(b64) {
  return loadVendor("pdfjs").then(function () {
    return pdfjsLib.getDocument({ data: bytesFromB64(b64) }).promise;
  }).then(function (pdf) {
    return pdfPageImage(pdf, 1);
  }).then(loadImageEl).then(function (img) {
    return getOcrWorker().then(function (worker) {
      function crop(band) {
        var b = band.box, z = band.zoom, w = img.width, h = img.height, x = Math.floor(w * b[0]), y = Math.floor(h * b[1]),
            cw = Math.floor(w * (b[2] - b[0])), ch = Math.floor(h * (b[3] - b[1]));
        var c = document.createElement("canvas"); c.width = cw * z; c.height = ch * z;
        c.getContext("2d").drawImage(img, x, y, cw, ch, 0, 0, cw * z, ch * z);
        return c.toDataURL("image/png");
      }
      var out = {}, chain = worker.setParameters({ tessedit_pageseg_mode: "11" });   // sparse text: finds numbers floating in boxes
      Object.keys(INVOICE_BANDS).forEach(function (k) {
        chain = chain.then(function () { return worker.recognize(crop(INVOICE_BANDS[k])); }).then(function (r) { out[k] = r.data.text || ""; });
      });
      return chain.then(function () { return worker.setParameters({ tessedit_pageseg_mode: "3" }); }).then(function () { return out; });
    });
  }).then(function (o) {
    if (!o) return null;
    var inv = (o.head.match(/\b\d{6}\b/g) || []).filter(function (x) { return x.indexOf("1200") !== 0; })[0] || null;
    var ordRe = /\b(12)(\d{2})(\d{2})(\d{4})\b/g;
    var on = ((o.table + "\n" + o.row).match(ordRe) || []).filter(function (x) { var m = +x.slice(2, 4); return m >= 1 && m <= 12; })[0];
    var solomon = on ? on.slice(0, 2) + "-" + on.slice(2, 6) + "-" + on.slice(6) : null;
    // customer order no. (the broker's load #): whatever else in the table row looks like a number or code
    var toks = (o.row + "\n" + o.table).split(/\n+/).map(function (x) { return x.replace(/[^A-Za-z0-9\-]/g, "").toUpperCase(); })
      .filter(function (x) { return x.length >= 4 && /\d/.test(x) && !/^12\d{8}$/.test(x) && !/^00\d{2}$/.test(x); });
    var keys = o.sold.split(/\n/).map(afStreetKey).filter(Boolean);
    return { invoiceNum: inv, solomon: solomon,
      text: o.head + "\n" + o.table + "\n" + o.row + (solomon ? "\n " + solomon + " " : ""),
      feat: { rowToks: toks, soldKeys: keys, soldText: o.sold.toLowerCase().replace(/[^a-z0-9 ]+/g, " ") } };
  }).catch(function (e) { console.error("Invoice band read failed", e); return null; });
}
/* Who an invoice could belong to. Scores every load still waiting to bill against what was read off the invoice:
   the Rexius order # (certain), the broker's load #, PO or delivery # in the order table, the delivery street (from the
   load's own route or its rate con), and the Bill To name. Tested on 194 real invoices against their own rate cons: a best
   score of 5 or more with a 3-point lead picked the right load 102 times and the wrong one twice; the rest were
   repeat lanes (same broker, same drop) that only a load # tells apart. So a match from this is a suggestion to confirm,
   never attached on its own. */
function invoiceCandidates(info) {
  var f = info.feat || {}, toks = f.rowToks || [], keys = f.soldKeys || [], soldText = f.soldText || "", out = [];
  function compact(v) { return String(v || "").toUpperCase().replace(/[^A-Z0-9]/g, ""); }
  queueOrders().forEach(function (o) {
    var sc = 0, why = [];
    if (info.solomon && o.rexius_order_no === info.solomon) { sc += 20; why.push("Order # " + info.solomon); }
    var ids = [["Load #", o.broker_load_no], ["PO #", o.po_number], ["Delivery #", o.delivery_number]];
    for (var i = 0; i < ids.length && !why.some(function (w) { return /#/.test(w) && w !== "Order # " + info.solomon; }); i++) {
      var k = compact(ids[i][1]);
      if (k.length >= 4 && toks.some(function (t) { t = compact(t); return t === k || (k.length >= 5 && t.indexOf(k) >= 0); })) { sc += 6; why.push(ids[i][0] + " " + ids[i][1]); }
    }
    var addrs = [], loc = o.delivery_location_id ? locById(o.delivery_location_id) : null;
    if (loc && loc.address) addrs.push(loc.address);
    docsFor(o.id).forEach(function (d) { var ef = d.doc_type === "rate_con" && d.extracted_fields; if (ef && ef.delivery && ef.delivery.address) addrs.push(ef.delivery.address); });
    if (addrs.some(function (a) { var key = afStreetKey(a); return key && keys.indexOf(key) >= 0; })) { sc += 3; why.push("Delivery address"); }
    var title = buildChip(o).title, words = normBroker(title).toLowerCase().match(/[a-z]{4,}/g) || [];
    if (words.some(function (w) { return soldText.indexOf(w) >= 0; })) { sc += 2; why.push("Bill To " + title); }
    if (loc && loc.city && soldText.indexOf(String(loc.city).toLowerCase()) >= 0) sc += 1;
    if (sc >= 3) out.push({ order_id: o.id, score: sc, why: why });
  });
  out.sort(function (a, b) { return b.score - a.score; });
  return out;
}
/* extractInvoiceInfo — legacy :1738, position-aware then regex fallback.
   Real invoice batches (D225's 326 already-matched fixtures, tested
   2026-09-18) are scanned/faxed pages with NO embedded text layer at
   all — pdf.js's getTextContent() found nothing on every single one,
   so this always fell through to a blank "Invoice N" pill needing 100%
   manual drag-to-match. Same OCR fallback ingestRateCon already has
   (D7/D27): a thin text layer triggers ocrPdf(), then the same
   invoice#/solomon regexes run again against the OCR'd text — the
   position-aware item-coordinate pass only makes sense against a real
   text layer, so it's skipped on the OCR path. */
function extractInvoiceInfo(b64) {
  return loadVendor("pdfjs").then(function () {
    return pdfjsLib.getDocument({ data: bytesFromB64(b64) }).promise;
  }).then(function (pdf) {
    return pdf.getPage(1).then(function (page) {
      return page.getTextContent().then(function (content) {
        var items = content.items, W = page.view[2], H = page.view[3];
        var str = function (i) { return (i.str || "").trim(); };
        var invoiceNum = null, i, j;
        for (i = 0; i < items.length; i++) {
          if (/invoice\s*no\.?/i.test(str(items[i]))) {
            var same = str(items[i]).match(/invoice\s*no\.?\s*([0-9]{4,10})/i);
            if (same) { invoiceNum = same[1]; break; }
            for (j = i + 1; j < Math.min(i + 5, items.length); j++) {
              if (/^[0-9]{4,10}$/.test(str(items[j]))) { invoiceNum = str(items[j]); break; }
            }
            if (invoiceNum) break;
          }
        }
        if (!invoiceNum) {
          var c = [];
          items.forEach(function (it) {
            var s = str(it);
            if (/^[0-9]{5,8}$/.test(s) && it.transform[4] > W * 0.5 && it.transform[5] > H * 0.65)
              c.push({ num: s, x: it.transform[4], y: it.transform[5] });
          });
          c.sort(function (a, b) { return b.y - a.y || b.x - a.x; });
          if (c.length) invoiceNum = c[0].num;
        }
        var full = items.map(function (i2) { return i2.str; }).join(" ");
        if (!invoiceNum) {
          var fm = full.match(/Invoice\s*(?:No\.?|#|Number)\s*[:\s]\s*([0-9]{4,10})/i);
          if (fm) invoiceNum = fm[1];
        }
        var sm = full.match(SOLOMON);
        var thin = full.replace(/\s/g, "").length < 40;
        if (thin) {
          return readInvoiceBands(b64).then(function (bands) {
            if (bands && (bands.invoiceNum || bands.solomon)) return { invoiceNum: bands.invoiceNum, solomon: bands.solomon, text: bands.text, feat: bands.feat };
            return ocrPdf(b64);
          }).then(function (ocrText) {
            if (ocrText && typeof ocrText === "object") return ocrText;
            if (ocrText.replace(/\s/g, "").length < 20) return { invoiceNum: invoiceNum, solomon: sm ? sm[0] : null, text: full };
            var ocrInv = ocrText.match(/Invoice\s*(?:No\.?|#|Number)\s*[:\s]\s*([0-9]{4,10})/i);
            var ocrSol = ocrText.match(SOLOMON);
            return { invoiceNum: invoiceNum || (ocrInv ? ocrInv[1] : null), solomon: (sm && sm[0]) || (ocrSol ? ocrSol[0] : null), text: ocrText };
          });
        }
        return { invoiceNum: invoiceNum, solomon: sm ? sm[0] : null, text: full };
      });
    });
  }).catch(function () { return { invoiceNum: null, solomon: null, text: "" }; });
}
function mergePdfs(b64s) {
  return loadVendor("pdflib").then(function () {
    return PDFLib.PDFDocument.create();
  }).then(function (out) {
    return b64s.reduce(function (p, b) {
      return p.then(function () {
        return PDFLib.PDFDocument.load(bytesFromB64(b)).then(function (src) {
          return out.copyPages(src, src.getPageIndices()).then(function (pgs) {
            pgs.forEach(function (pg) { out.addPage(pg); });
          });
        });
      });
    }, Promise.resolve()).then(function () { return out.save(); }).then(b64FromBytes);
  });
}
function saveBlob(name, bytes, type) {
  var b = new Blob([bytes], { type: type || "application/pdf" });
  var u = URL.createObjectURL(b), a = document.createElement("a");
  a.href = u; a.download = name; a.click();
  setTimeout(function () { URL.revokeObjectURL(u); }, 4000);
}
function fileB64(file) {
  return file.arrayBuffer().then(function (buf) { return b64FromBytes(new Uint8Array(buf)); });
}
/* ═══ 03-drawer-billing ═══ */
/* ── Order drawer ────────────────────────────────────────────────────────── */
var DRAWER_OID = null;
var DRAWER_SAVE = Promise.resolve();
/* Serialize drawer blur saves so a fast edit/refocus cannot let an older HTTP
   response land after the newer value. */
function queueDrawerSave(work) {
  DRAWER_SAVE = DRAWER_SAVE.catch(function () {}).then(work);
  return DRAWER_SAVE;
}
/* The most recent OTHER order this customer has, if any (D34) — shown at the
   bottom of the internal drawer so Nate can see order history without
   leaving the screen. */
function lastOrderDate(customerId, excludeId) {
  var dates = DB.orders.filter(function (o2) {
    return o2.customer_party_id === customerId && o2.id !== excludeId && o2.order_date;
  }).map(function (o2) { return String(o2.order_date).slice(0, 10); });
  if (!dates.length) return null;
  dates.sort();
  return dates[dates.length - 1];
}
/* A label+value row reusing the same data-table/data-id/data-field cell the
   Database tables already use — clicking and typing here edits the same
   underlying party/location row, no new editing mechanism needed. */
function dcellRow(label, table, id, field, val) {
  return '<tr><td style="padding:4px 8px;color:var(--ink-3);font-size:var(--fs-label);white-space:nowrap">' +
    esc(label) + "</td>" + (id
      ? '<td data-key="' + table + "-" + id + "-" + field + '" data-table="' + table + '" data-id="' + id +
        '" data-field="' + field + '"><div class="cell">' + esc(val == null ? "" : val) + "</div></td>"
      : '<td><div class="cell" style="color:var(--ink-3)">—</div></td>') + "</tr>";
}
/* Internal orders get a deliberately simpler drawer (D34): pallets and a
   note, then everything on file for the customer (from Bagger Customers),
   then when Nate last ordered from them. No Load #/PO/dates section — those
   already live in the Internal Orders table itself. */
/* Where an order sits on the board — the date of the cell it occupies, or null
   if it's not placed (D55). */
function schedValueForOrder(oid) {
  for (var k in CELLS) { var v = CELLS[k]; if (v && v.oid === oid) return { key: k, value: v }; }
  return null;
}
function schedDateForOrder(oid) {
  var found = schedValueForOrder(oid);
  return found ? found.key.split("|")[1] : null;
}
/* The exact scheduler chip, including its placement note and external pushed
   color when present. Used at the top of both order drawers. */
function drawerChipMarkup(o) {
  var found = schedValueForOrder(o.id), v = found && found.value;
  return chipHtml(o, false, "", v && v.cat,
    (v && v.fmt) || {}, pushColorFor(o, v), (v && v.pushedAt) || false);
}
/* Outside-carrier section (D115/D122) — only renders once an order is
   actually sitting on the carrier lane (is_carrier, before or after it has a
   name); nothing to show/edit before that. Same section in both drawers
   since Nate wants this available for internal and external alike. A
   collapsible <details> (matching the drawer's Customer section convention)
   instead of a blocking modal at drop time — name/cost autosave on blur
   like every other drawer field. */
function carrierSectionHtml(oid) {
  var c = carrierMap()[oid]; if (!c) return "";
  var cp = c.carrierId ? party(c.carrierId) : null;
  return '<details><summary class="sec-h" id="dw-carrier-summary">Outside carrier' +
    (cp ? " — " + esc(cp.name) : "") + '</summary>' +
    '<div class="fields">' +
      '<label>Carrier name</label><input data-carrier="name" data-oid="' + oid +
        '" value="' + esc(cp ? cp.name : "") + '" placeholder="Who’s hauling it">' +
      '<label>What you paid ($)</label><input data-carrier="cost" data-oid="' + oid +
        '" value="' + esc(c.carrierCost != null ? c.carrierCost : "") + '" placeholder="0.00">' +
    "</div></details>";
}
/* Patches just the collapsible summary text after a carrier field save,
   instead of the full openOrder() rebuild every other drawer field uses —
   tabbing straight from Carrier name into Cost fast enough for a full
   drawer rebuild to land mid-keystroke would otherwise tear out the cost
   input and silently drop what was typed into it (D122). */
function refreshCarrierSummary(oid) {
  var s = $("#dw-carrier-summary"); if (!s) return;
  var c = carrierMap()[oid] || {}, cp = c.carrierId ? party(c.carrierId) : null;
  s.textContent = "Outside carrier" + (cp ? " — " + cp.name : "");
}
/* Patches just the drawer's <h2> title (any of the three drawer types all
   carry id="dw-title") after a field save — same narrow-patch pattern as
   refreshCarrierSummary, generalized from the transfer-only version (D127)
   once the same class of bug turned up on plain text fields too (see
   refreshOrderDrawerAfterSave below). */
function refreshDrawerTitle(oid) {
  var t = $("#dw-title"); if (!t || DRAWER_OID !== oid) return;
  var o = order(oid); if (!o) return;
  t.textContent = buildChip(o).title;
}
function drawerChipPreview(o) {
  return '<div><div class="sec-h">Load chip / driver-visible summary</div>' +
    '<div class="dw-chip-preview" id="dw-chip-preview">' + drawerChipMarkup(o) + "</div></div>";
}
function refreshDrawerChipPreview() {
  var host = $("#dw-chip-preview"), o = DRAWER_OID && order(DRAWER_OID);
  if (!host || !o) return;
  // The card can gain or lose a line (a note): scroll by the same amount so the boxes below don't jump under the mouse.
  var body = host.closest(".dw-body"), h0 = host.offsetHeight;
  host.innerHTML = drawerChipMarkup(o);
  var dh = host.offsetHeight - h0;
  if (body && dh) body.scrollTop += dh;
}
/* Every drawer field's blur handler saves, then wants the drawer to reflect
   the (possibly server-recomputed, e.g. a denormalized name) fresh value.
   A full openOrder(oid) rebuild does that reliably — but if the user has
   since moved on to typing in ANOTHER drawer field, that rebuild tears the
   new field out from under them mid-keystroke and silently drops it (the
   same D122/D127 race, confirmed live on ordinary text-field pairs too:
   Notes → Miles, Miles → Transfer $, not just the transfer department
   picker). Skip the full rebuild whenever focus is still on an editable
   drawer field when the save resolves — a narrow chip/title patch is
   enough there, since the field the user is CURRENTLY in already shows
   what they typed and doesn't need touching. */
function refreshOrderDrawerAfterSave(saveOid) {
  if (DRAWER_OID !== saveOid) return;
  var ae = document.activeElement;
  var stillEditing = ae && ae.closest && ae.closest("#drawer") &&
    ae.closest("[data-of],[data-fr],[data-frorder],[data-transferdept],input[data-cust],[data-carrier]");
  if (stillEditing) { refreshDrawerChipPreview(); refreshDrawerTitle(saveOid); return; }
  openOrder(saveOid);
}
/* Drawer status strip — shares the same lifecycle pill as the order grids'
   leftmost Stage column (stagePill(), 04-views.js) so the two never drift,
   plus a jump-to-scheduler button once it's actually placed on a date.
   Cancel/Delete used to live here too; retired (D159) in favor of the
   order trackers' numbered-gutter multi-select, which covers a single
   order the same way (select one row) plus real multi-select. */
function orderPageBtn(oid) { return '<button class="btn sm" data-showorder="' + oid + '">Show On Order Page &rarr;</button>'; }
// Top row of the side window: the order's status box, Show On Scheduler (when it is on a date), Show On Order Page, and Delete on the right. No other text.
function schedBar(oid) {
  var o = order(oid); if (!o) return "";
  var ds = schedDateForOrder(oid), controls = stageControls(o, !!ds, false), canDel = canDeleteOrder(o);
  return '<div class="dw-sched">' + controls +
    (ds ? '<button class="btn sm" data-showsched="' + oid + '" data-schedds="' + ds + '">Show On Scheduler &rarr;</button>' : "") + orderPageBtn(oid) +
    '<span style="flex:1"></span><button class="btn sm" data-copy-order="' + oid + '" title="A new order with the same details, everything but the order number">Copy</button>' +
    '<button class="btn del sm" data-delorder="' + oid + '"' + (canDel ? "" : ' disabled title="Billed external orders and delivered bag orders with an order number stay on file"') + ">Delete</button></div>";
}
/* Delete from the side window: asks first, and offers Cancel Order instead, which keeps the order on file (off the Scheduler, Staging
   and every report) so it can be restored later. */
function delOrderModal(oid) {
  var o = order(oid); if (!o) return;
  if (!canDeleteOrder(o)) { toast("That order stays on file: it can't be deleted", true); return; }
  var name = o.rexius_order_no || o.broker_load_no || buildChip(o).title || "this order", canCx = canCancelOrder(o);
  openModal('<div class="modal-hd"><h2>Delete this order?</h2></div><div class="modal-body">' +
    '<p style="line-height:1.5;margin:0 0 10px">Deleting <b>' + esc(name) + "</b> permanently removes it, its place on the Scheduler, and its documents. This cannot be undone.</p>" +
    (canCx ? '<p style="line-height:1.5;margin:0;color:var(--ink-2)">Want to keep the data? <b>Cancel the order</b> instead: it stays on file, comes off the Scheduler and Staging, is not counted in any report, and can be restored later.</p>' : "") +
    '</div><div class="modal-ft"><button class="btn" id="modal-cancel">Never Mind</button>' +
    (canCx ? '<button class="btn bad" id="del-order-cx" data-oid="' + oid + '">Cancel Order</button>' : "") +
    '<button class="btn del" id="del-order-go" data-oid="' + oid + '">Delete Order</button></div>');
}
document.addEventListener("click", function (e) {
  var b = e.target.closest("[data-delorder],#del-order-cx,#del-order-go"); if (!b) return;
  if (b.hasAttribute("data-delorder")) { if (!b.disabled) delOrderModal(b.getAttribute("data-delorder")); return; }
  var oid = b.getAttribute("data-oid"); b.disabled = true;
  if (b.id === "del-order-cx") {
    api("order/cancel", { id: oid, cancelled: true }).then(function () {
      STAGED = STAGED.filter(function (x) { return x !== oid; }); closeModal(); return reload();
    }).then(function () { if (DRAWER_OID === oid) openOrder(oid); toast("Order cancelled. It stays on file."); })
      .catch(function (err) { toast(err.message, true); b.disabled = false; });
  } else {
    api("order/delete", { id: oid }).then(function () {
      STAGED = STAGED.filter(function (x) { return x !== oid; }); closeModal(); closeDrawer(); return reload();
    }).then(function () { toast("Order deleted"); })
      .catch(function (err) { toast(err.message, true); b.disabled = false; });
  }
});
function openInternalOrder(o) {
  var ch = buildChip(o), ds = docsFor(o.id);
  var have = {}; ds.forEach(function (d) { have[d.doc_type] = 1; });
  var cust = o.customer_party_id ? party(o.customer_party_id) : null;
  var loc = o.customer_party_id ? locFor(o.customer_party_id) : null;

  var h = '<div class="dw-hd"><div style="flex:1"><h2 id="dw-title">' + esc(ch.title) + "</h2>" +
    '<div class="sub">' + esc(o.rexius_order_no || "— no order # —") + "</div></div>" +
    '<button class="btn" id="dw-close">Close</button></div><div class="dw-body">';
  h += schedBar(o.id);

  /* Lead with the exact scheduler chip: this is the dispatch summary and the
     quickest way to confirm what the driver-facing workflow is carrying. */
  h += drawerChipPreview(o);
  h += carrierSectionHtml(o.id);

  /* Editable tracker fields lead the body now (Nate's ask) — the day-to-day
     dispatch fields come before the customer reference lookup, not after. */
  // Customer first: the same search as the Bag Orders page's Customer column, with "+ Add New Customer" for one not on file.
  h += '<div><div class="sec-h">Order details</div><div class="fields">' +
    "<label>Customer</label>" + partyCombo(o.id, "customer_party_id", o.customer_party_id, "Search customers") +
    fld("pallet_count", "PAL", o.pallet_count, "") +
    fld("order_date", "Ordered", o.order_date && String(o.order_date).slice(0, 10), "", "date") +
    fld("delivery_date", "Delivered", o.delivery_date && String(o.delivery_date).slice(0, 10), "", "date") +
    fld("notes", "Private notes", o.notes, "Only you can see this") +
    "</div></div>";

  /* Two notes, every order kind (D140): Notes above is dispatcher-private,
     never pushed. Driver tab note is the one thing that reaches the
     driver's Sheets tab — same field/pattern Internal Freight transfers
     already had (D130), now universal. */
  h += '<div><div class="fields">' +
    fld("driver_note", "Dispatch Note", o.driver_note, "Note to driver") +
    "</div></div>";
  h += loadMapsHtml(o);           // the store's map on file, if any

  /* Freight to the bag plant (D38) — actual miles and the hand-entered
     internal charge, saved on the ORDER via /api/freight (D103) — editable as
     soon as the order exists, no staging required. Aggregated weekly per
     truck in v_freight_transfer_weekly once the order is on a load. */
  h += '<div><div class="sec-h">Mileage / transfer cost</div><div class="fields">' +
    frFld("miles", "Miles", o.miles, "") +
    frFld("freight_amount", "Transfer $", o.internal_freight_amount, "") + trfStatusHtml(o.id) +
    "</div></div>";

  /* Customer reference is collapsed by default (Nate's ask) — it's lookup
     detail, not something edited on every visit; a <details> keeps it one
     click away without new toggle state to track. */
  h += '<details><summary class="sec-h">Customer' + (cust ? " — " + esc(cust.name) : "") + "</summary>";
  if (cust) {
    h += '<table class="data" style="width:100%"><tbody>' +
      dcellRow(fieldLabel("bagger", "address", "Address"), "locations", loc && loc.id, "address", loc && loc.address) +
      dcellRow(fieldLabel("bagger", "city", "City"), "locations", loc && loc.id, "city", loc && loc.city) +
      '<tr><th>' + esc(fieldLabel("bagger", "category_id", "Time Window")) + '</th>' + designationSelect(loc) + '</tr>' +
      dcellRow(fieldLabel("bagger", "forklift", "Forklift"), "locations", loc && loc.id, "forklift", loc && loc.forklift) +
      dcellRow(fieldLabel("bagger", "standard_miles", "Miles"), "locations", loc && loc.id, "standard_miles", loc && loc.standard_miles) +
      dcellRow(fieldLabel("bagger", "phone", "Phone"), "parties", cust.id, "phone", cust.phone) +
      dcellRow(fieldLabel("bagger", "manager_name", "Manager"), "parties", cust.id, "manager_name", cust.manager_name) +
      dcellRow(fieldLabel("bagger", "notes", "Customer notes"), "locations", loc && loc.id, "notes", loc && loc.notes) +
      "</tbody></table>";
    var last = lastOrderDate(cust.id, o.id);
    h += '<div class="note-bar" style="margin-top:8px">Last order: ' + (last ? esc(isoToMdy(String(last).slice(0, 10)) || last) : "none found") + "</div>";
  }
  h += "</details>";

  // What the driver sent in (notes, POD/BOL scans), right above Documents.
  h += driverNotesHtml(o.id) + driverScansHtml(o.id);
  h += '<div><div class="sec-h">Documents — ' + ds.length + "</div>" +
    '<div class="doclist" id="dw-docs">';
  ds.forEach(function (d) { h += docRowHtml(d); });
  h += '</div><div class="drop" id="dw-drop" style="margin-top:9px"><b>Drop documents here</b>' +
       "Delivery receipt, signed POD, invoice — stays linked to this order.</div></div>";

  h += "</div>";
  setDrawerHtml(h);
  $("#drawer").classList.add("on"); $("#scrim").classList.add("on");
  $("#drawer").setAttribute("aria-hidden", "false");
  docPrefetchAll();
}
/* ── Pickup/Delivery type-ahead combo (D42) ──────────────────────────────────
   As Nate types it autofills from the Pick/Drop List (locations); picking one
   sets the order's pickup/delivery, and a non-matching name can be created on
   the spot (never auto-created silently — his call). A dropped rate con
   pre-fills the box as a suggestion, which he confirms or overrides. */
function orderStops(oid) {
  return (DB.order_stops || []).filter(function (s) { return s.order_id === oid; })
    .sort(function (a, b) { return a.sequence - b.sequence; });
}
function routeCounts(oid) {
  var out = { pickup: 0, delivery: 0 };
  orderStops(oid).forEach(function (s) { if (out[s.stop_type] != null) out[s.stop_type]++; });
  return out;
}
function routeStopLabel(stop) {
  var loc = stop && stop.location_id ? locById(stop.location_id) : null;
  return loc ? [loc.name, loc.city, loc.state].filter(Boolean).join(", ") : "— location needed —";
}
function routeCompactLabel(o) {
  var c = routeCounts(o.id);
  return c.pickup + " pick" + (c.pickup === 1 ? "" : "s") + " · " +
    c.delivery + " drop" + (c.delivery === 1 ? "" : "s");
}
function rateConSuggest(oid) {
  var d = docsFor(oid).filter(function (x) { return x.doc_type === "rate_con" && x.extracted_fields; })[0];
  var ef = (d && d.extracted_fields) || {};
  return { pickup: ef.pickup || null, delivery: ef.delivery || null, stops: ef.stops || [] };
}

/* A rate con or pasted load is reviewed in a window first (afReview), then filled into blank boxes only. orders.autofill is also where the shared Staging list lives (_staged). */
// Street number + first street word, so "4227 W 6TH AVE" and "4227 West 6th Avenue" agree.
function afStreetKey(a) {
  var m = /^(\d{1,6})(?:-\d+)?\s+(?:(?:N|S|E|W|NE|NW|SE|SW|NORTH|SOUTH|EAST|WEST)\.?\s+)?([A-Za-z0-9]+)/i.exec(String(a || "").trim());
  return m ? m[1] + "|" + m[2].toLowerCase() : "";
}
function afNameTokens(n) {
  return String(n || "").toLowerCase().replace(/[^a-z0-9 ]+/g, " ").split(/\s+/).filter(function (w) {
    return w && !/^(inc|llc|co|corp|company|the|of|and|ltd)$/.test(w);
  });
}
// An existing Pick/Drop List entry for a parsed stop: same street address first, then same name in the same city.
function afMatchLocation(s) {
  var locs = DB.locations || [], key = afStreetKey(s.address), city = String(s.city || "").toLowerCase(), hit;
  if (key) {
    hit = locs.filter(function (l) { return afStreetKey(l.address) === key && (!city || !l.city || String(l.city).toLowerCase() === city); })[0];
    if (hit) return { id: hit.id, by: "address" };
  }
  var t = afNameTokens(s.name);
  if (!t.length) return null;
  hit = locs.filter(function (l) {
    var lt = afNameTokens(l.name); if (!lt.length) return false;
    if (city && l.city && String(l.city).toLowerCase() !== city) return false;
    var inter = t.filter(function (w) { return lt.indexOf(w) !== -1; }).length;
    return inter === t.length || inter === lt.length;
  })[0];
  return hit ? { id: hit.id, by: "name" } : null;
}
// -> { id, conf } for a parsed stop: an existing location, or a new one when the reader was sure of it; else null.
function afResolveStop(s) {
  if (s && s.location_id) return Promise.resolve({ id: s.location_id, conf: "ok" });       // picked from the Pick/Drop List in the review
  if (!s || !(s.name || s.address)) return Promise.resolve(null);
  if (s.isNew) {
    // "+ Add New Location" in the review: added the same way the Add Location form adds one (state in capitals)
    var m0 = afMatchLocation(s); if (m0) return Promise.resolve({ id: m0.id, conf: "ok" });
    if (!s.name || !s.city) return Promise.resolve(null);
    var st = String(s.state || "").trim();
    return api("location", { name: s.name.trim(), address: s.address || null, city: s.city.trim(), state: /^[a-z]{2}$/i.test(st) ? st.toUpperCase() : (st || null), postal_code: s.zip || null, phone: s.phone || null })
      .then(function (loc) { return { id: loc.id, conf: "ok" }; });
  }
  var m = afMatchLocation(s);
  if (m) return Promise.resolve({ id: m.id, conf: s.conf === "ok" || m.by === "address" ? "ok" : "check" });
  if (s.conf !== "ok" || !s.name || !s.city) return Promise.resolve(null);
  return api("location", { name: s.name, address: s.address || null, city: s.city, state: s.state || null, postal_code: s.zip || null, phone: s.phone || null })
    .then(function (loc) { return { id: loc.id, conf: "check" }; });
}
/* Fill the blank boxes of an order from a (reviewed) rate con. Boxes that already hold something are never changed. */
function afApply(o, p) {
  var body = {};
  function simple(key, val) { if (o[key] != null && o[key] !== "") return; if (val == null || val === "") return; body[key] = val; }
  simple("broker_load_no", p.load_no);
  simple("po_number", p.po);
  simple("delivery_number", p.delivery_number);
  simple("rexius_order_no", p.solomon);
  if (!o.broker_party_id && p.broker_id) body.broker_party_id = p.broker_id;
  if ((o.external_rate == null || o.external_rate === "") && p.rate != null) {
    body.external_rate = p.rate; body.external_rate_source = "rate_con"; body.external_rate_original = p.rate;
  }
  var work = [];
  [["pickup", "pickup_location_id", "pick_appt_text"], ["delivery", "delivery_location_id", "drop_appt_text"]].forEach(function (k) {
    var stop = p[k[0]];
    if (!o[k[1]]) work.push(afResolveStop(stop).then(function (r) { if (r) body[k[1]] = r.id; }).catch(function () { /* leave it blank */ }));
    if (stop && stop.appt && !o[k[2]]) body[k[2]] = stop.appt;
  });
  return Promise.all(work).then(function () {
    return Object.keys(body).length ? api("order/update", Object.assign({ id: o.id }, body)) : null;
  }).then(function (row) { return { o: Object.assign(o, row || {}), n: {} }; });
}
/* A name typed in a Pick/Drop box that wasn't picked from the list or added yet. Redraws used to wipe it silently (or it sat
   there looking set when it wasn't): it now stays in the box, outlined, with a "not set" line in the side window, until you
   pick a place, add it with + Add New Location, or empty the box. Kept for this page only (oid|field -> text). */
var LOC_TYPED = {};
function locTyped(oid, field, currentId) {
  var t = LOC_TYPED[oid + "|" + field], cur = currentId ? locById(currentId) : null;
  if (t == null || !String(t).trim() || (cur && String(t).trim().toLowerCase() === String(cur.name || "").trim().toLowerCase())) return null;
  return t;
}
// show: which part of the place the box holds — "name" (the default), "address" or "phone". Every box searches the whole
// Pick/Drop List (name, address, city, phone), so a stop can be found by any of them; only the name box remembers typing that
// wasn't picked (the others go back to the place's own value).
function locCombo(oid, field, currentId, suggest, show) {
  show = show || "name";
  var cur = currentId ? locById(currentId) : null, typed = show === "name" ? locTyped(oid, field, currentId) : null;
  var own = !cur ? "" : show === "address" ? routeAddr(cur) : show === "phone" ? String(cur.phone || "").trim() : cur.name;
  var val = typed != null ? typed : cur ? own : (show === "name" && suggest ? [suggest.name, suggest.city].filter(Boolean).join(", ") : "");
  var ph = show === "address" ? "Search by address" : show === "phone" ? "Search by phone" : "Search Picks and Drops";
  return '<div class="loccombo"><input class="cell-i loc-in' + (show !== "name" ? " loc-" + show : "") + (typed != null ? " loc-unsaved" : "") + '"' +
    (typed != null ? ' title="Not set yet: pick it from the list, or + Add New Location"' : "") + ' data-loccombo="' + field + '" data-oid="' + oid +
    '" data-locid="' + (currentId || "") + '"' + (show !== "name" ? ' data-locshow="' + show + '"' : "") + (!currentId && val ? ' data-suggested="1"' : "") +
    ' value="' + esc(val) + '" placeholder="' + ph + '" autocomplete="off"></div>';
}
/* ONE shared panel parked directly on <body>, not a child of whichever
   .loccombo is open (D228 follow-up) — a tracker grid's loccombo lives
   inside #main, and #main's own CSS `zoom` (the spreadsheet zoom control)
   turns out to make itself the containing block for any `position:fixed`
   descendant AND re-scale that descendant's offset by the zoom factor a
   second time. A panel rendered as a .loccombo child inherited that
   double-scaling and landed down-and-right of the input at any zoom other
   than 100% (found live, Nate: "the dropdown is like down and off to the
   right"). Parking it on body sidesteps the whole quirk instead of trying
   to out-math it — position math here is always plain viewport pixels,
   at every zoom level, because the panel is never inside the zoomed
   subtree. SUGGEST_INPUT (01-core.js) tracks which combo it's currently
   serving, since pick handlers can no longer find the input by walking up
   from the clicked option (the panel isn't a DOM descendant of it). */
// Clicking an option keeps the cursor in the box (it would blur to nothing), so after the pick it moves on to that row's
// Appointment like Tab does, instead of the next Tab starting over at Close.
document.addEventListener("mousedown", function (e) {
  var o = e.target.closest && e.target.closest("#loc-suggest-portal .loc-opt");
  if (o) e.preventDefault();
}, true);
function locSuggestPanel() {
  var p = document.getElementById("loc-suggest-portal");
  if (!p) {
    p = document.createElement("div");
    p.id = "loc-suggest-portal";
    p.className = "loc-suggest";
    p.style.display = "none";
    document.body.appendChild(p);
  }
  return p;
}
function positionLocSuggest(inp, panel) {
  var r = inp.getBoundingClientRect();
  panel.style.left = r.left + "px";
  panel.style.top = r.bottom + "px";
  panel.style.width = r.width + "px";
}
function renderLocSuggest(inp, force) {
  var panel = locSuggestPanel();
  var wasOpen = panel.style.display !== "none" && SUGGEST_INPUT === inp;
  SUGGEST_INPUT = inp;
  var qv = inp.value.trim().toLowerCase();
  /* Match against ANY field on the location, not just the name (Nate's ask) —
     address, city, state, phone, notes all count, so typing a street or town
     finds the row even when he doesn't remember the company name. */
  // A number matches with or without its dashes, spaces or dots (5415550142 finds 541-555-0142).
  var qd = /\d/.test(qv) ? qv.replace(/[\s\-.()\/]+/g, "") : "";
  if (qd.length < 3) qd = "";
  var matches = !qv ? [] : DB.locations.filter(function (l) {
    var hay = [l.name, l.address, l.city, l.state, l.postal_code, l.phone, l.notes].filter(Boolean).join(" ").toLowerCase();
    return hay.indexOf(qv) >= 0 || (qd && hay.replace(/[\s\-.()\/]+/g, "").indexOf(qd) >= 0);
  }).slice(0, 8);
  var html = matches.map(function (l) {
    var sub = routeAddr(l);
    return '<div class="loc-opt" data-locpick="' + l.id + '"><b>' + esc(l.name) + "</b>" +
      (sub ? '<span class="c">' + esc(sub) + "</span>" : "") + "</div>";
  }).join("");
  /* "+ Add New Location" is always offered once something is typed, at the top so it never scrolls away under the matches
     (Nate: a new place with a name like one already on the list kept getting the old one). Nothing is pre-selected unless a
     place has exactly the typed name: Enter / Tab only take a place you picked with the arrows (or that exact one), so a
     similar name can't fill in the old place by accident. Clicking works as always. */
  var exactId = (matches.filter(function (l) { return (l.name || "").trim().toLowerCase() === qv; })[0] || {}).id;
  if (qv)
    html = '<div class="loc-opt create" data-loccreate="' + esc(inp.value.trim()) + '">+ Add New Location<span class="c">' +
      esc(inp.value.trim()) + "</span></div>" + html;
  panel.innerHTML = html;
  panel.style.display = html ? "block" : "none";
  // getBoundingClientRect() forces a synchronous layout — on a 1000+ row
  // tracker that's a real, felt cost paid on every keystroke if it runs
  // every render. The input's own on-screen position doesn't move while
  // the user types, so skip it for a same-input re-render already showing
  // — but a fresh `focus` always passes force=true (07-events.js), so
  // refocusing the same field after the page scrolled/zoomed/reflowed
  // elsewhere never leaves the panel showing a stale position (found
  // live: changing zoom while a panel from an earlier focus was still
  // open left it exactly where the old zoom had put it).
  if (html) {
    if (exactId) { var ex = panel.querySelector('[data-locpick="' + exactId + '"]'); if (ex) ex.classList.add("on"); }
    if (!wasOpen || force) positionLocSuggest(inp, panel);
  }
}
function handleLocPick(opt) {
  var inp = SUGGEST_INPUT;
  var oid = inp.dataset.oid, field = inp.dataset.loccombo;
  locSuggestPanel().style.display = "none";
  var body = { id: oid };
  if (opt.dataset.locpick) {
    delete LOC_TYPED[oid + "|" + field];
    var l = locById(opt.dataset.locpick);
    // the box shows what it holds: the place's name, or (an Address / Phone search box) its address or phone
    var shw = inp.dataset.locshow;
    inp.value = !l ? "" : shw === "address" ? routeAddr(l) : shw === "phone" ? String(l.phone || "") : l.name; inp.dataset.locid = opt.dataset.locpick;
    if (/^stop:/.test(field)) { drawerStopPick(oid, field, opt.dataset.locpick); return; }
    body[field] = opt.dataset.locpick;
    api("order/update", body).then(function (row) { patchOrderLocal(oid, row); }).then(reload).then(function () { if (DRAWER_OID === oid) routeReopen(oid); }).catch(function (e) { toast(e.message, true); });
  } else {
    // A real fill-out form, not a guessed comma-split (Nate: "add locations
    // to my pick and drop list right then and there") — same popup the
    // Pick/Drop List's own "+ Add Location" uses, just pre-named and wired
    // to finish this pick once saved.
    addLocationModal(opt.dataset.loccreate, { oid: oid, field: field });
  }
}

/* Order-tracker Customer/Broker picker (D148) — Nate: "the order trackers
   dropdowns need to be more sensitive to typing... if im typing in the
   customer box 607 then the stores with 607 need to populate." Bag Orders'
   Customer and External Orders' Broker/Customer columns were both a plain
   <select> over the FULL party list (272+ rows) — a native select's
   type-to-jump only matches the START of an option's text, so typing "607"
   never found "BI-MART #607". Reuses the exact loccombo/.loc-suggest UI
   (D42) rather than building a second combo widget — same type-ahead
   panel, click-to-pick, positioned-under-input mechanics — just searching
   parties instead of locations. A name that isn't on file offers "+ Add New Customer" / "+ Add New Broker" at the top: it
   never creates anything by itself, it opens the full Add Customer form (which refuses a name already on file) with the
   name filled in, and saving it puts the new customer on this order. It is never highlighted on its own, so Tab / Enter
   can't open it by accident. (Before, there was no way to add one from an order: a combo that
   could silently create one was judged a second, easier-to-fat-finger path to
   the same duplicate-party risk locCombo's create option doesn't have to
   worry about, since a location has no separate identity to collide with). */
function partySubsetFor(field) {
  if (field === "customer_party_id") return (DB.parties || []).filter(function (p) {
    return p.is_customer && !p.customer_archived_at;
  });
  if (field === "broker_party_id") return (DB.parties || []).filter(function (p) {
    return p.is_broker && !p.broker_archived_at;
  });
  return [];
}
function partyCombo(oid, field, currentId, placeholder, disabled) {
  var cur = currentId ? party(currentId) : null;
  return '<div class="loccombo"><input class="cell-i loc-in" data-partycombo="' + field + '" data-oid="' + oid +
    '" data-partyid="' + (currentId || "") + '" value="' + esc(cur ? cur.name : "") +
    '" placeholder="' + esc(placeholder) + '" autocomplete="off"' + (disabled ? " disabled" : "") + '></div>';
}
function renderPartySuggest(inp, force) {
  var panel = locSuggestPanel();
  var wasOpen = panel.style.display !== "none" && SUGGEST_INPUT === inp;
  SUGGEST_INPUT = inp;
  var qv = inp.value.trim().toLowerCase();
  var pool = partySubsetFor(inp.dataset.partycombo);
  // Substring match anywhere, not just a leading match — "607" finding
  // "BI-MART #607" is the whole point (a native <select> only jumps to an
  // option whose text STARTS with what you type).
  var matches = !qv ? [] : pool.filter(function (p) {
    return (p.name || "").toLowerCase().indexOf(qv) >= 0;
  }).slice(0, 8);
  var exact = (DB.parties || []).some(function (p) { return (p.name || "").trim().toLowerCase().replace(/\s+/g, " ") === qv.replace(/\s+/g, " "); });
  var add = qv && !exact && !inp.disabled ? '<div class="loc-opt create" data-partycreate="' + esc(inp.value.trim()) + '">+ Add New ' +
    (inp.dataset.partycombo === "broker_party_id" ? "Broker" : "Customer") + '<span class="c">' + esc(inp.value.trim()) + "</span></div>" : "";
  var html = add + matches.map(function (p) {
    return '<div class="loc-opt" data-partypick="' + p.id + '">' + esc(p.name) + "</div>";
  }).join("");
  panel.innerHTML = html;
  panel.style.display = html ? "block" : "none";
  if (html) {
    var firstPick = panel.querySelector("[data-partypick]"); if (firstPick) firstPick.classList.add("on");   // the best match, never "+ Add New"
    if (!wasOpen || force) positionLocSuggest(inp, panel);
  }
}
// "+ Add New Customer / Broker": the Add Customer form, named, and finishing the pick on this order when saved.
function handlePartyCreate(opt) {
  var inp = SUGGEST_INPUT; if (!inp) return;
  locSuggestPanel().style.display = "none";
  var field = inp.dataset.partycombo;
  addCustomerModal(field === "broker_party_id" ? "external" : "bagger", { name: opt.dataset.partycreate, oid: inp.dataset.oid, field: field });
}
function handlePartyPick(opt) {
  var inp = SUGGEST_INPUT;
  var oid = inp.dataset.oid, field = inp.dataset.partycombo;
  locSuggestPanel().style.display = "none";
  var pid = opt.dataset.partypick, p = party(pid);
  inp.value = p ? p.name : ""; inp.dataset.partyid = pid;
  var body = { id: oid }; body[field] = pid;
  api("order/update", body).then(function (row) { patchOrderLocal(oid, row); }).then(reload).catch(function (e) { toast(e.message, true); });
}

/* Internal Freight drawer (D127) — mirrors openInternalOrder's simpler shape
   (schedBar, chip preview, carrier section, mileage/transfer-$ fields) but
   swaps Customer for a Department picker and drops Documents entirely
   (transfers never get rate-con paperwork matched — no solomon/broker_load_no
   for the matching cascade to key off). */
function openTransferOrder(o) {
  var ch = buildChip(o);
  var h = '<div class="dw-hd"><div style="flex:1"><h2 id="dw-title">' + esc(ch.title) + "</h2>" +
    '<div class="sub">' + (o.transfer_no ? '<b class="if-no">' + esc(o.transfer_no) + "</b> · " : "") + "Internal Freight</div></div>" +
    '<button class="btn" id="dw-close">Close</button></div><div class="dw-body">';
  h += schedBar(o.id);
  h += drawerChipPreview(o);
  h += carrierSectionHtml(o.id);

  /* Department uses its own save path (data-transferdept), not the generic
     data-of full-drawer rebuild — picking a department then immediately
     typing the route note below it is the natural fill-out order for a new
     transfer, and a full rebuild landing mid-keystroke would tear the note
     input out and silently drop what was typed (same race D122 fixed for
     the carrier name→cost sequence; the generic data-of/data-fr handlers
     now guard against it too via refreshOrderDrawerAfterSave). Patches
     just the title + chip preview instead (refreshDrawerTitle). */
  // The IF number first, plain to see: two loads with the same Load info ("Bag Plant to Umatilla Yard # 47") are told apart by it.
  h += '<div><div class="sec-h">Transfer details</div><div class="fields">' +
    '<label>IF #</label><div class="if-no dw-if-no">' + esc(o.transfer_no || "—") + "</div>" +
    '<label>Department</label><select data-transferdept="' + o.id + '">' +
    '<option value="">— pick department —</option>' +
    departmentsForPicker(o.transfer_department_id).map(function (dpt) {
      return '<option value="' + dpt.id + '"' + (dpt.id === o.transfer_department_id ? " selected" : "") + ">" +
        esc(dpt.name) + "</option>";
    }).join("") + "</select>" +
    // The chip color: the department's unless this load has its own.
    '<label>Color</label><div class="xfer-color">' + (function () {
      var own = transferOwnColor(o), c = transferChipColor(o);
      return '<button class="colorchip xfer-swatch" type="button" data-xfercolor="' + o.id + '" title="Pick a color for this load" style="' +
        (c ? "background:" + c + ";color:" + textOn(c) : "") + '">' + (own ? "This Load’s Color" : c ? "Department Color" : "No Color") + "</button>";
    })() + "</div>" +
    fld("notes", "Load info", o.notes, "e.g. Bag Plant to Umatilla Yard # 23") +
    fld("order_date", "Date", o.order_date && String(o.order_date).slice(0, 10), "", "date") +
    fld("delivery_date", "Delivered", o.delivery_date && String(o.delivery_date).slice(0, 10), "", "date") +
    "</div></div>";

  // Pickup and Drop from the Pick/Drop List (optional); a location's Map picture shows as a button here and on the driver's chip.
  var maps = dvStoreMapBtn(o);
  h += '<div><div class="sec-h">Pickup / Drop</div><div class="fields xfer-pd">' +
    "<label>Pickup</label>" + locCombo(o.id, "pickup_location_id", o.pickup_location_id, null) +
    "<label>Drop</label>" + locCombo(o.id, "delivery_location_id", o.delivery_location_id, null) +
    (maps ? '<label>Maps</label><div class="xfer-maps">' + maps + "</div>" : "") +
    "</div></div>";

  /* Load info stays dispatcher-facing only (drives the chip title, never
     pushed). driver_note is the separate field that actually reaches the
     driver's Sheets tab — D130. */
  h += '<div><div class="fields">' +
    fld("driver_note", "Dispatch Note", o.driver_note, "Note to driver") +
    "</div></div>";

  h += '<div><div class="sec-h">Mileage / transfer cost</div><div class="fields">' +
    frFld("miles", "Miles", o.miles, "") +
    frFld("freight_amount", "Transfer $", o.internal_freight_amount, "") + trfStatusHtml(o.id) +
    "</div></div>";

  // No Documents section on transfers — driver notes/scans go last.
  h += driverNotesHtml(o.id) + driverScansHtml(o.id);
  h += "</div>";
  setDrawerHtml(h);
  $("#drawer").classList.add("on"); $("#scrim").classList.add("on");
  $("#drawer").setAttribute("aria-hidden", "false");
  docPrefetchAll();
}
function openOrder(oid) {
  var o = order(oid); if (!o) return;
  DRAWER_OID = oid;
  if (o.is_transfer) return openTransferOrder(o);
  if (!isExt(o)) return openInternalOrder(o);
  var ch = buildChip(o), ds = docsFor(oid);
  var need = ["rate_con", "pod", "invoice"];
  var have = {}; ds.forEach(function (d) { have[d.doc_type] = 1; });
  var pkgLabel = "rate con + POD/BOL + invoice";

  var h = '<div class="dw-hd"><div style="flex:1"><h2 id="dw-title">' + esc(ch.title) + "</h2>" +
    '<div class="sub">' + esc(o.rexius_order_no || "— no order # —") +
    (o.broker_load_no ? " · load " + esc(o.broker_load_no) : "") + "</div></div>" +
    '<button class="btn" id="dw-close">Close</button></div><div class="dw-body">';
  h += schedBar(oid);
  h += drawerChipPreview(o);
  h += carrierSectionHtml(oid);

  if (!o.rexius_order_no)
    h += '<div class="note-bar"><b>Needs a Rexius order number</b> — can\'t bill out without it.</div>';

  h += '<div><div class="sec-h">Order</div><div class="fields">' +
    "<label>Broker</label>" + partyCombo(oid, "broker_party_id", o.broker_party_id, "Search brokers") +
    fld("rexius_order_no", "Rexius Order #", o.rexius_order_no, externalOrderPlaceholder()) +
    fld("broker_load_no", "Load #", o.broker_load_no, "") +
    fld("po_number", "PU / PO", o.po_number, "") +
    fld("delivery_number", "Delivery #", o.delivery_number, "") +
    "<label>Rate</label>" + rateInputHtml(o, "") +
    fld("order_date", "Ordered", o.order_date && String(o.order_date).slice(0, 10), "", "date") +
    fld("delivery_date", "Delivered", o.delivery_date && String(o.delivery_date).slice(0, 10), "", "date") +
    fld("notes", "Private notes", o.notes, "Only you can see this") +
    "</div><div style=\"display:flex;align-items:center;gap:18px;flex-wrap:wrap;margin-top:8px\">" +
    "<label style=\"display:flex;align-items:center;gap:6px;font-size:var(--fs-body-sm);color:var(--ink-2)\">" +
    '<input type="checkbox" data-oedit="' + oid + '" data-field="tarp"' + (o.tarp ? " checked" : "") +
    "> Tarp load</label>" +
    // A load that rides in a curtain van, so it's told apart from one that must be tarped (it won't fit in a curtain van).
    "<label style=\"display:flex;align-items:center;gap:6px;font-size:var(--fs-body-sm);color:var(--ink-2)\">" +
    '<input type="checkbox" data-oedit="' + oid + '" data-field="curtain_van"' + (o.curtain_van ? " checked" : "") +
    "> Curtain van</label>" +
    "<label title=\"Only you see this. It never goes to drivers or the bag plant.\" style=\"display:flex;align-items:center;gap:6px;font-size:var(--fs-body-sm);color:var(--ink-2)\">" +
    '<input type="checkbox" data-oedit="' + oid + '" data-field="backhaul"' + (o.backhaul ? " checked" : "") +
    "> Backhaul</label></div></div>";

  /* Two notes, every order kind (D140): Notes above is dispatcher-private,
     never pushed. Driver tab note is the one thing that reaches the
     driver's Sheets tab — same field/pattern Internal Freight transfers
     already had (D130), now universal. */
  h += '<div><div class="fields">' +
    fld("driver_note", "Dispatch Note", o.driver_note, "Note to driver") +
    "</div></div>";

  /* Pickup / Delivery (D42) — type-ahead against the Pick/Drop List, pre-filled
     from the rate con when it extracted something. */
  var sug = rateConSuggest(oid);
  var routeLocked = !!(o.delivery_date || o.billed_date);
  h += '<div><div class="sec-h">Pickup / Drop</div>' + routeSectionHtml(o, sug, routeLocked) + "</div>";
  h += loadMapsHtml(o);           // the pick and drop places' maps on file, if any
  h += pnSectionHtml(o);

  // What the driver sent in (notes, POD/BOL scans), right above Documents.
  h += driverNotesHtml(o.id) + driverScansHtml(o.id);
  h += '<div><div class="sec-h">Documents — ' + ds.length + "</div>" +
    '<div class="doclist" id="dw-docs">';
  ds.forEach(function (d) { h += docRowHtml(d); });
  h += "</div>";
  var missing = need.filter(function (t) { return !have[t]; });
  if (o.route_mode === "custom") {
    var deliveryCount = routeCounts(o.id).delivery;
    h += '<div class="note-bar" style="margin-top:7px">' + deliveryCount + ' delivery stop' +
      (deliveryCount === 1 ? "" : "s") + ' — one combined POD or stop-specific PODs are both accepted.</div>';
  }
  h += '<div class="dw-pw"><span class="dw-pw-l">Paperwork</span><div class="bill-pw" role="img" aria-label="' +
    (missing.length ? "Missing " + missing.map(function (m) { return m.replace("_", " "); }).join(", ") : "Rate con, POD and invoice on file") + '">' + paperworkBars(have) + "</div></div>";
  h += '<div class="drop" id="dw-drop" style="margin-top:9px"><b>Drop documents here</b>' +
       "Anything — POD, BOL, invoice, signed paperwork. Stays linked to this order.</div></div>";

  /* Outlook drafting lives only in the Biller app now (D55) — the order drawer
     just produces the package files. */
  h += '<div><div class="sec-h">Billing package</div>' +
    '<p style="font-size:var(--fs-label);color:var(--ink-3);margin-bottom:8px">' + esc(pkgLabel) + "</p>" +
    '<div style="display:flex;gap:6px;flex-wrap:wrap">' +
    '<button class="btn pri" data-pkg="merged">Download Merged</button>' +
    '<button class="btn" data-pkg="individual">Download Individually</button></div></div>';

  h += "</div>";
  setDrawerHtml(h);
  $("#drawer").classList.add("on"); $("#scrim").classList.add("on");
  $("#drawer").setAttribute("aria-hidden", "false");
  docPrefetchAll();
}
/* ── Filing a note to a customer or a location ────────────────────────────────────────────────────────────
   The + beside Private notes, Dispatch Note and each Note From Driver adds that text, stamped with today's date and
   this order's number, to the Notes column that already exists on the customer (external orders) or on the location
   (picks, drops, and a bag customer's "Customer notes"). Nothing new is stored: it is the same text you can edit in the
   Database. A bag customer's notes ride to the driver's tab, so a Private note can't be filed there. */
function pnKindLabel(k) { return { private: "Private note", dispatch: "Dispatch note", driver: "Note from driver" }[k] || "Note"; }
function pnTargets(o) {
  var out = [], seen = {};
  function party(id, label) {
    if (!id || seen["p" + id]) return;
    var p = DB.parties.filter(function (x) { return x.id === id; })[0]; if (!p) return;
    seen["p" + id] = 1; out.push({ table: "parties", id: id, label: label + ": " + p.name, row: p });
  }
  function loc(id, label, driverSees) {
    if (!id || seen["l" + id]) return;
    var l = locById(id); if (!l) return;
    seen["l" + id] = 1; out.push({ table: "locations", id: id, label: label + ": " + (l.name || "Location") + (l.city ? ", " + l.city : ""), row: l, driverSees: !!driverSees });
  }
  if (isExt(o)) {
    party(o.broker_party_id, "Customer notes"); party(o.customer_party_id, "Customer notes");
    loc(o.pickup_location_id, "Pick notes"); loc(o.delivery_location_id, "Drop notes");
    if (o.route_mode === "custom") orderStops(o.id).forEach(function (st) { loc(st.location_id, st.stop_type === "pickup" ? "Pick notes" : "Drop notes"); });
  } else {
    var cl = o.customer_party_id ? locFor(o.customer_party_id) : null;
    if (cl) loc(cl.id, "Customer notes", true);
    loc(o.pickup_location_id, "Pick notes"); loc(o.delivery_location_id, "Drop notes");
  }
  return out;
}
function pnLine(o, kind, text) {
  var ds = isoToMdy(pacificToday());
  return ds + " · from " + (o.rexius_order_no || o.broker_load_no || "an order with no number") + " · " + pnKindLabel(kind) + ": " + String(text).replace(/\s*\n+\s*/g, " ").trim();
}
var PN_OPEN = null;
function pnClose() { var p = $("#pn-pop"); if (p) p.remove(); PN_OPEN = null; }
function pnOpen(btn, text, kind) {
  pnClose();
  var o = DRAWER_OID ? order(DRAWER_OID) : null; if (!o) return;
  var targets = pnTargets(o), firstOk = -1;
  targets.forEach(function (t, i) { if (firstOk < 0 && !(kind === "private" && t.driverSees)) firstOk = i; });
  var h = '<div class="pn-pop" id="pn-pop" role="dialog" aria-label="Add this note"><div class="pn-hd">Add this note to</div>';
  if (!targets.length) h += '<p class="pn-none">This load has no customer or location to add it to yet.</p>';
  targets.forEach(function (t, i) {
    var blocked = kind === "private" && t.driverSees;
    h += '<label class="pn-opt' + (blocked ? " off" : "") + '"><input type="checkbox" data-pni="' + i + '"' + (blocked ? " disabled" : i === firstOk ? " checked" : "") + "><span>" + esc(t.label) +
      (t.driverSees ? '<small>' + (blocked ? "Drivers see this one, so a private note can't go here" : "Drivers see this one") + "</small>" : "") + "</span></label>";
  });
  h += '<div class="pn-hint">Added to the Notes column with today\'s date and this order\'s number.</div><div class="pn-ft"><button type="button" class="btn sm" data-pn-cancel>Cancel</button>' +
    (targets.length ? '<button type="button" class="btn sm pri" data-pn-go>Add Note</button>' : "") + "</div></div>";
  document.body.insertAdjacentHTML("beforeend", h);
  var p = $("#pn-pop"), r = btn.getBoundingClientRect();
  p.style.left = Math.max(8, Math.min(window.innerWidth - p.offsetWidth - 8, r.right - p.offsetWidth)) + "px";
  p.style.top = Math.max(8, Math.min(window.innerHeight - p.offsetHeight - 8, r.bottom + 6)) + "px";
  PN_OPEN = { oid: o.id, text: text, kind: kind, targets: targets };
}
function pnGo() {
  var P = PN_OPEN; if (!P) return;
  var o = order(P.oid), picked = [].slice.call(document.querySelectorAll("#pn-pop input[data-pni]:checked")).map(function (i) { return P.targets[+i.getAttribute("data-pni")]; });
  if (!picked.length) { toast("Pick where to add it", true); return; }
  var line = pnLine(o, P.kind, P.text), go = $("#pn-pop [data-pn-go]"); if (go) go.disabled = true;
  Promise.all(picked.map(function (t) {
    var cur = String(t.row.notes || "").replace(/\s+$/, "");
    return gridCellSet(t.table, t.id, "notes", cur ? cur + " | " + line : line);   // one line per cell, entries split by " | "
  })).then(function () {
    pnClose(); toast("Note added to " + picked.length + " place" + (picked.length > 1 ? "s" : ""));
    if (DRAWER_OID === P.oid) openOrder(P.oid);
  }).catch(function (err) { toast(err.message, true); if (go) go.disabled = false; });
}
// What is already written in the Notes column of this load's customer and locations, read-only here.
function pnSectionHtml(o) {
  var rows = pnTargets(o).filter(function (t) { return t.row.notes && String(t.row.notes).trim(); });
  if (!rows.length) return "";
  return '<details class="pn-file"><summary class="sec-h">Notes on file — ' + rows.length + "</summary>" + rows.map(function (t) {
    return '<div class="pn-grp"><b>' + esc(t.label) + '</b><div class="pn-txt">' + esc(String(t.row.notes).split(" | ").join("\n")) + "</div></div>";
  }).join("") + "</details>";
}
document.addEventListener("click", function (e) {
  var b = e.target.closest("[data-pnfield],[data-pndn]");
  if (b) {
    e.preventDefault();
    if (PN_OPEN && $("#pn-pop")) { pnClose(); return; }
    if (b.hasAttribute("data-pnfield")) {
      var f = b.getAttribute("data-pnfield"), inp = $('#drawer [data-of="' + f + '"]'), v = inp ? inp.value.trim() : "";
      if (v) pnOpen(b, v, f === "notes" ? "private" : "dispatch");
    } else {
      var id = b.getAttribute("data-pndn"), n = (DRIVER_NOTES[DRAWER_OID] || []).filter(function (x) { return String(x.id) === id; })[0];
      if (n) pnOpen(b, n.text, "driver");
    }
    return;
  }
  if (e.target.closest("[data-pn-go]")) { pnGo(); return; }
  if (e.target.closest("[data-pn-cancel]")) { pnClose(); return; }
  if (PN_OPEN && !e.target.closest("#pn-pop")) pnClose();
});
// Escape closes one layer at a time: the add-note popover first, the side window on the next press.
document.addEventListener("keydown", function (e) { if (e.key === "Escape" && PN_OPEN) { pnClose(); e.stopImmediatePropagation(); } });
document.addEventListener("input", function (e) {
  var t = e.target; if (!t.matches || !t.matches('[data-of="notes"],[data-of="driver_note"]')) return;
  var b = t.parentNode && t.parentNode.querySelector(".pn-plus"); if (b) b.disabled = !t.value.trim();
});
/* Driver notes — what a driver wrote about this load from the Flatbed
   Schedule page (driver/): a long wait, a bad site, anything dispatch
   should know. Read from Supabase (driver_notes), refreshed every minute. */
function driverNotesHtml(oid) {
  var list = (DRIVER_NOTES[oid] || []).slice().sort(function (a, b) { return a.at < b.at ? 1 : -1; });
  var h = '<div id="dw-drvnotes"><div class="sec-h">Note From Driver — ' + list.length + "</div>";
  if (!list.length) return h + '<p class="drvnote-empty">Note from driver</p></div>';
  return h + '<div class="drvnote-list">' + list.map(function (n) {
    var d = new Date(n.at);
    var po = order(oid), plus = po && !po.is_transfer ? '<button type="button" class="pn-plus" tabindex="-1" data-pndn="' + esc(n.id) +
      '" title="Add this note to a customer or location" aria-label="Add this note to a customer or location">+</button>' : "";
    return '<div class="drvnote"><div class="drvnote-hd"><b>' + esc(n.driver || "Driver") + "</b><span>" +
      esc((n.truck ? n.truck + " · " : "") + fmtDate(d) + " " +
      d.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })) + "</span>" + plus + "</div>" + esc(n.text) + "</div>";
  }).join("") + "</div></div>";
}
/* External rate: what the broker pays for the order. Typed as dollars ("1850", "$1,850.50"); saves as typed
   (source "typed"). The rate con's own number, when it has been read, stays in external_rate_original. */
function rateText(v) {
  var n = v === null || v === undefined || v === "" ? null : Number(v);
  return n === null || isNaN(n) ? "" : fmtMoney(n);
}
function rateInputHtml(o, cls) {
  var orig = o.external_rate_original != null && o.external_rate_original !== "" && Number(o.external_rate_original) !== Number(o.external_rate);
  return '<input' + (cls ? ' class="' + cls + '"' : "") + ' type="text" inputmode="decimal" data-rate="' + o.id + '" placeholder="$0.00" value="' + esc(rateText(o.external_rate)) + '"' +
    (orig ? ' title="Rate con said ' + esc(rateText(o.external_rate_original)) + '"' : "") + ">";
}
document.addEventListener("change", function (e) {
  var el = e.target.closest && e.target.closest("[data-rate]"); if (!el) return;
  var oid = el.dataset.rate, o = order(oid); if (!o) return;
  var t = String(el.value || "").replace(/[$,\s]/g, ""), n = t === "" ? null : Number(t);
  if (n !== null && (isNaN(n) || n < 0)) { toast("Rate must be a dollar amount, like 1850 or $1,850.50", true); el.value = rateText(o.external_rate); return; }
  if (n !== null) n = Math.round(n * 100) / 100;
  var prev = o.external_rate === null || o.external_rate === undefined || o.external_rate === "" ? null : Number(o.external_rate);
  if (prev === n) { el.value = rateText(n); return; }
  api("order/update", { id: oid, external_rate: n === null ? "" : n, external_rate_source: n === null ? "" : "typed" }).then(function (row) {
    if (row) for (var k in row) o[k] = row[k];
    patchOrderLocal(oid, null);
    [].forEach.call(document.querySelectorAll('[data-rate="' + oid + '"]'), function (x) { x.value = rateText(o.external_rate); });
    histPush("edit rate",
      function () { return api("order/update", { id: oid, external_rate: prev === null ? "" : prev, external_rate_source: prev === null ? "" : "typed" }).then(function (r2) { if (r2) for (var k2 in r2) o[k2] = r2[k2]; render(); }); },
      function () { return api("order/update", { id: oid, external_rate: n === null ? "" : n, external_rate_source: n === null ? "" : "typed" }).then(function (r3) { if (r3) for (var k3 in r3) o[k3] = r3[k3]; render(); }); });
  }).catch(function (err) { toast(err.message, true); el.value = rateText(o.external_rate); });
});
function fld(name, label, val, ph, type) {
  // Every date field in the app is a smart date input now (D152) — same
  // typing behavior everywhere, not just Reports/Current Week.
  if (type === "date") {
    return "<label>" + esc(label) + '</label><input data-of="' + name +
      '" type="text" inputmode="numeric" data-smartdate data-last-iso="' + esc(val || "") +
      '" value="' + esc(isoToMdy(val)) + '" placeholder="MM/DD/YYYY">';
  }
  var o = DRAWER_OID ? order(DRAWER_OID) : null;
  var inp = '<input data-of="' + name + '" type="' + (type || "text") +
    '" value="' + esc(val == null ? "" : val) + '" placeholder="' + esc(ph || "") + '">';
  // Private notes and Dispatch Note get a + that files the note to the customer or a location (not on one-off transfers).
  if (o && !o.is_transfer && (name === "driver_note" || (name === "notes" && label === "Private notes")))
    inp = '<span class="fld-pn">' + inp + '<button type="button" class="pn-plus" tabindex="-1" data-pnfield="' + name + '"' + (val ? "" : " disabled") +
      ' title="Add this note to a customer or location" aria-label="Add this note to a customer or location">+</button></span>';
  return "<label>" + esc(label) + "</label>" + inp;
}
/* Like fld() but saves via /api/freight (D38/D103) instead of /api/order. */
function frFld(name, label, val, ph) {
  return "<label>" + esc(label) + '</label><input data-fr="' + name + '" type="number" step="0.1"' +
    ' value="' + esc(val == null ? "" : val) + '" placeholder="' + esc(ph || "") + '">';
}
/* Redrawing the drawer for the order already open (a save, + Add Drop, a
   Bill With change…) keeps its scroll position instead of jumping to the top. */
var DRAWER_SHOWN = null;
/* Every side window redraw goes through here (after a save, the 4-second live refresh, a route change...). Redrawing replaces
   the boxes, so on the same order the cursor is put back in the same box, at the same spot, with anything typed there and not
   saved yet: Tab keeps going to the next box (not back to Close) and typing is never cut off. */
function drawerFocusKey(el, root) {
  if (!el || el === document.body || !root.contains(el) || !/^(INPUT|TEXTAREA|SELECT|BUTTON)$/.test(el.tagName) && !el.isContentEditable) return null;
  var sel = el.tagName.toLowerCase();
  if (el.id) sel = "#" + CSS.escape(el.id);
  else {
    // Only what says WHICH box it is: what the box remembers while you type (the value it started with, a parsed date, the
    // place picked from a list...) changes, and the redrawn box wouldn't be found by it.
    [].forEach.call(el.attributes, function (a) {
      if ((/^data-/.test(a.name) && !/^data-(undo|last|locid|partyid|af$|sel|on$|open|dirty|pick|date-typed)/.test(a.name)) || a.name === "name")
        sel += "[" + a.name + '="' + CSS.escape(a.value) + '"]';
    });
    if (el.tagName === "INPUT" && el.getAttribute("type")) sel += '[type="' + CSS.escape(el.getAttribute("type")) + '"]';
  }
  var same = [].slice.call(root.querySelectorAll(sel));
  var typing = el.tagName !== "SELECT" && el.type !== "checkbox" && el.type !== "radio" && "value" in el && el.value !== el.defaultValue;
  var pos = null; try { pos = [el.selectionStart, el.selectionEnd]; } catch (x) {}
  // What the box held when you entered it (undo, and "did it change?" on save) and a typed date's parsed value carry over too,
  // or the redrawn box would think nothing changed and skip the save.
  var ds = {}; ["undoPrev", "undoPrevIso", "lastIso"].forEach(function (k) { if (el.dataset && el.dataset[k] != null) ds[k] = el.dataset[k]; });
  return { sel: sel, i: Math.max(0, same.indexOf(el)), typed: typing ? el.value : null, pos: pos, ds: ds };
}
function setDrawerHtml(h) {
  var d = $("#drawer"), body = d.querySelector(".dw-body");
  var same = d.classList.contains("on") && DRAWER_SHOWN === DRAWER_OID;
  var top = same && body ? body.scrollTop : 0;
  var keep = same ? drawerFocusKey(document.activeElement, d) : null;
  // Where the box you're in sits on screen: after the redraw it's put back there (a line more or less above it, like the
  // order-number bar going away, used to move every box under the mouse).
  var anchorY = keep && document.activeElement ? document.activeElement.getBoundingClientRect().top : null;
  d.innerHTML = h; DRAWER_SHOWN = DRAWER_OID;
  if (top) { var nb = d.querySelector(".dw-body"); if (nb) nb.scrollTop = top; }
  if (keep) {
    var el = d.querySelectorAll(keep.sel)[keep.i];
    if (el) {
      if (keep.typed != null) el.value = keep.typed;          // unsaved typing wins; it saves when you leave the box, as before
      quietFocus(el);
      if (anchorY != null) { var b2 = d.querySelector(".dw-body"), dy = el.getBoundingClientRect().top - anchorY; if (b2 && Math.abs(dy) > 1) b2.scrollTop += dy; }
      if (keep.typed != null) Object.keys(keep.ds).forEach(function (k) { el.dataset[k] = keep.ds[k]; });
      else if (keep.ds.undoPrev != null && el.value === keep.ds.undoPrev) el.dataset.undoPrev = keep.ds.undoPrev;
      if (keep.pos && keep.pos[0] != null) { try { el.setSelectionRange(keep.pos[0], keep.pos[1]); } catch (x) {} }
    }
  }
}
function closeDrawer() {
  $("#drawer").classList.remove("on"); $("#scrim").classList.remove("on");
  $("#drawer").setAttribute("aria-hidden", "true"); DRAWER_OID = null; DRAWER_SHOWN = null; ROUTE_SEL = null;
  var sug = document.getElementById("loc-suggest-portal"); if (sug) sug.style.display = "none";
}
function packageDocs(oid) {
  var o = order(oid), ds = docsFor(oid);
  var wanted = isExt(o) ? ["rate_con", "pod", "invoice"] : ["pod", "invoice"];
  var out = [];
  wanted.forEach(function (t) { ds.forEach(function (d) { if (d.doc_type === t) out.push(d); }); });
  // A signed copy takes the place of the document it was made from (both stay in the Documents list).
  var replaced = {};
  out.forEach(function (d) { var ef = d.extracted_fields; if (ef && ef.signed && ef.of_name) replaced[d.doc_type + "|" + ef.of_name] = 1; });
  return out.filter(function (d) { return !replaced[d.doc_type + "|" + (d.original_filename || "")]; });
}
function fetchDocB64(d) {
  return fetchStoredFile(d.storage_path).then(function (r) { return r.arrayBuffer(); })
    .then(function (b) { return b64FromBytes(new Uint8Array(b)); });
}
function doPackage(oid, mode) {
  var o = order(oid), ds = packageDocs(oid);
  if (!ds.length) { toast("No documents attached to package", true); var none = new Error("no docs"); none.shown = true; return Promise.reject(none); }
  var base = (buildChip(o).title || "package").replace(/[^A-Za-z0-9]+/g, "") + "_" +
             (o.rexius_order_no || o.broker_load_no || "pkg");
  if (mode === "individual") {
    return Promise.all(ds.map(function (d) {
      return fetchDocB64(d).then(function (b) { saveBlob(d.original_filename || (base + ".pdf"), bytesFromB64(b)); });
    })).then(function () { toast("Downloaded " + ds.length + " file" + (ds.length === 1 ? "" : "s")); });
  }
  return Promise.all(ds.map(fetchDocB64)).then(mergePdfs).then(function (merged) {
    // Outlook billing drafts were removed in the Supabase port (out of
    // scope: no Microsoft Graph, no outbound email). "merged" is the only
    // packaged mode left; "individual" is handled above.
    saveBlob(base + ".pdf", bytesFromB64(merged)); toast("Merged package downloaded");
  });
}
// A failed package download says so (the "no documents" case has already shown its own message).
function pkgFailed(err) { if (!err || !err.shown) toast((err && err.message) || "Download failed", true); }
/* Billing completion (D62) — mark an external order billed (out of the queue)
   or reopen it. */
function billOrder(oid, billed) {
  return api("order/bill", { id: oid, billed: billed !== false }).then(function () {
    var o = order(oid); if (o) o.billed_date = billed === false ? null : new Date().toISOString();
  });
}
function isFulfilled(oid) {
  var have = {}; docsFor(oid).forEach(function (d) { have[d.doc_type] = 1; });
  return !!(have.pod && have.invoice);
}
function billDone(oid) {
  if (!isFulfilled(oid)) {
    confirmModal("This load doesn't have both a POD and an invoice yet. Mark it billed anyway?", function () { markBilled(oid); }, "Mark Billed Anyway", true);
    return;
  }
  markBilled(oid);
}
/* Mark every ticked load in the Billing queue billed in one go. Loads missing a POD or invoice ask first (once for all of them). */
function billDoneMany() {
  var ids = GROUP.filter(function (id) { var o = order(id); return o && isExt(o) && !o.is_transfer && !o.billed_date; });
  if (!ids.length) { toast("Tick the loads to mark billed first", true); return; }
  var incomplete = ids.filter(function (id) { return !isFulfilled(id); }).length;
  var run = function () {
    var btn = $("#bill-done-sel"); if (btn) btn.disabled = true;
    Promise.all(ids.map(function (id) { return billOrder(id, true); })).then(function () {
      GROUP = GROUP.filter(function (id) { return ids.indexOf(id) < 0; });
      return reload();
    }).then(function () {
      toast(ids.length + " load" + (ids.length === 1 ? "" : "s") + " billed out");
      histPush("bill out " + ids.length,
        function () { return Promise.all(ids.map(function (id) { return billOrder(id, false); })).then(reload); },
        function () { return Promise.all(ids.map(function (id) { return billOrder(id, true); })).then(reload); });
    }).catch(function (e) { toast(e.message, true); reload(); });
  };
  var n = ids.length, msg = n === 1 ? "This load doesn't have both a POD and an invoice yet. Mark it billed anyway?"
    : incomplete === n ? "None of the " + n + " selected loads has both a POD and an invoice yet. Mark all " + n + " billed anyway?"
    : incomplete + " of the " + n + " selected loads " + (incomplete === 1 ? "doesn't" : "don't") + " have both a POD and an invoice yet. Mark all " + n + " billed anyway?";
  if (incomplete) confirmModal(msg, run, "Mark Billed Anyway", true);
  else run();
}
function markBilled(oid) {
  billOrder(oid, true).then(reload).then(function () {
    toast("Billed out");
    histPush("bill out",
      function () { return billOrder(oid, false).then(reload); },
      function () { return billOrder(oid, true).then(reload); });
  }).catch(function (e) { toast(e.message, true); });
}
/* After a download: offer to mark those loads billed in one go, so a
   package you already have doesn't need a second trip to Mark Billed. */
function askMarkBilled(ids) {
  ids = ids.filter(function (id) { var o = order(id); return o && isExt(o) && !o.billed_date; });
  if (!ids.length) return;
  var one = ids.length === 1, o1 = order(ids[0]);
  openModal('<div class="modal-hd"><h2>Mark ' + (one ? "This Load" : ids.length + " Loads") + " Billed?</h2></div>" +
    '<div class="modal-body"><p style="line-height:1.5;margin:0">' +
    (one ? esc(orderLabel(o1)) + " downloaded." : ids.length + " packages downloaded.") +
    " Mark " + (one ? "it" : "them") + " billed to take " + (one ? "it" : "them") + " out of the queue?</p></div>" +
    '<div class="modal-ft"><button class="btn" id="modal-cancel">Cancel</button>' +
    '<button class="btn pri" id="modal-confirm">Mark Billed</button></div>');
  $("#modal-confirm").addEventListener("click", function () {
    closeModal();
    Promise.all(ids.map(function (id) { return billOrder(id, true); })).then(function () { GROUP = []; return reload(); })
      .then(function () {
        toast((one ? "1 load" : ids.length + " loads") + " marked billed");
        histPush("bill out",
          function () { return Promise.all(ids.map(function (id) { return billOrder(id, false); })).then(reload); },
          function () { return Promise.all(ids.map(function (id) { return billOrder(id, true); })).then(reload); });
      }).catch(function (e) { toast(e.message, true); });
  });
}
/* Download Selected: each ticked load's merged package, one file per load.
   Downloading never marks anything billed — that's Mark Billed. */
function billBatch() {
  var ids = GROUP.filter(function (id) { var o = order(id); return o && isExt(o) && packageDocs(id).length; });
  if (!ids.length) { toast("Tick loads that have documents first.", true); return; }
  var chain = Promise.resolve();
  ids.forEach(function (id) { chain = chain.then(function () { return doPackage(id, "merged"); }); });
  chain.then(function () { toast(ids.length + " package" + (ids.length > 1 ? "s" : "") + " downloaded"); askMarkBilled(ids); })
    .catch(pkgFailed);
}
/* ═══ 04-views ═══ */
/* ── Views ───────────────────────────────────────────────────────────────── */
/* Truck is the Scheduler column's identity (D32); driver is the current
   occupant, shown secondary and tinted with their color if set. */
// The column header takes the driver's color (a tint with a thick line along the bottom), see .has-dc in app.css.
// A saved driver color can carry see-through (8 digit hex); the header line and tint use the solid color.
function dcSolid(c) { c = String(c || ""); return /^#[0-9a-f]{8}$/i.test(c) ? c.slice(0, 7) : c; }
function dcClass(t) { return isHex(t.driver_color) ? " has-dc" : ""; }
function dcStyle(t) { return isHex(t.driver_color) ? "--dc:" + dcSolid(t.driver_color) + ";" : ""; }
function truckColHeader(t) {
  var dc = isHex(t.driver_color) ? ' style="--dc:' + t.driver_color + '"' : "";
  return '<span class="drv"' + dc + '>' + esc(dFirst(t.driver_name) || "Unassigned") + "</span>" +
    '<span class="trk">' + esc(t.number) + " " + esc(t.eq || "") + "</span>";
}
/* Outside-carrier lane header (D115) — pinned to the far right of the main
   Scheduler only (not Current Week/push-driver-tabs, which stay real-fleet
   only by construction: a carrier load's truck_id is always null so it never
   matches a real truck's column there). Deliberately not driven off DB.trucks
   — it's not a truck. */
function carrierColHeader() {
  return '<span class="drv">Outside Carrier</span><span class="trk">brokered loads</span>';
}
/* Drag-and-drop truck column reorder (Nate's ask). Cell keys are truck_id-
   keyed (D32), not column-index-keyed, so reordering DB.trucks is purely a
   display change — no CELLS/loads rewiring needed. Current Week renders from
   the same DB.trucks array (vCurrentWeek, no separate copy), so it mirrors
   automatically once DB.trucks is reordered here. Persists trucks.sort_order
   via the existing generic /api/row updater (D85-era pattern); re-renders
   immediately and lets the network calls land in the background. */
function reorderTrucks(draggedId, targetId) {
  if (draggedId === targetId) return;
  var from = DB.trucks.findIndex(function (t) { return t.id === draggedId; });
  var to = DB.trucks.findIndex(function (t) { return t.id === targetId; });
  if (from < 0 || to < 0) return;
  var moved = DB.trucks.splice(from, 1)[0];
  DB.trucks.splice(to, 0, moved);
  schedNode = null; render();
  Promise.all(DB.trucks.map(function (t, i) {
    return api("row", { table: "trucks", id: t.id, values: { sort_order: i } });
  })).catch(function (err) { toast(err.message, true); reload(); });
}
/* Row drag-reorder for every Database grid. It writes the same grid-specific
   order used by “Save as row order”, so a party shared by Bagger and External
   Customers can occupy a different position in each database. */
function reorderGridRow(grid, draggedId, targetId) {
  if (draggedId === targetId) return;
  var ent = entityForGrid(grid); if (!ent) return;
  var rows = storedOrderRows(ent.kind === "custom" ? recordRows(ent.id) : builtinRows(ent.slug), grid, ent);
  var from = rows.findIndex(function (row) { return rowIdForEntity(row, ent) === draggedId; });
  var to = rows.findIndex(function (row) { return rowIdForEntity(row, ent) === targetId; });
  if (from < 0 || to < 0) return;
  var moved = rows.splice(from, 1)[0]; rows.splice(to, 0, moved);
  var ids = rows.map(function (row) { return rowIdForEntity(row, ent); });
  DB.grid_row_orders = (DB.grid_row_orders || []).filter(function (r) {
    if (r.grid !== grid) return true;
    if (!archiveConfigForGrid(grid)) return false;
    return databaseRowIsArchived(grid, r.row_id) !== archiveViewForGrid(grid);
  });
  ids.forEach(function (id, i) { DB.grid_row_orders.push({ grid: grid, row_id: id, sort_order: (i + 1) * 10 }); });
  render();
  api("grid/row/reorder", { grid: grid, row_ids: ids,
    archived_view: archiveViewForGrid(grid) })
    .catch(function (err) { toast(err.message, true); reload(); });
}
/* Spreadsheet-style Database column drag. Metadata fields and the older JSON
   custom columns share the visible sequence; each keeps its own update API. */
function applyDatabaseColumnOrder(grid, refs) {
  var ent = entityForGrid(grid); if (!ent) return Promise.reject(new Error("database not found"));
  var cols = databaseColumns(ent, grid), byRef = {};
  cols.forEach(function (c) { byRef[c.kind + ":" + c.id] = c; });
  cols = refs.map(function (ref) { return byRef[ref]; }).filter(Boolean);
  if (!cols.length) return Promise.resolve();
  cols.forEach(function (c, i) { c.obj.sort_order = (i + 1) * 10; });
  render();
  return Promise.all(cols.map(function (c) {
    var endpoint = c.kind === "field" ? "field/update" : "grid/column/update";
    return api(endpoint, { id: c.id, sort_order: c.obj.sort_order });
  }));
}
function reorderDatabaseColumns(grid, draggedRef, targetRef) {
  if (draggedRef === targetRef) return;
  var ent = entityForGrid(grid); if (!ent) return;
  var cols = databaseColumns(ent, grid), before = cols.map(function (c) { return c.kind + ":" + c.id; });
  var from = cols.findIndex(function (c) { return c.kind + ":" + c.id === draggedRef; });
  var to = cols.findIndex(function (c) { return c.kind + ":" + c.id === targetRef; });
  if (from < 0 || to < 0) return;
  var moved = cols.splice(from, 1)[0]; cols.splice(to, 0, moved);
  var after = cols.map(function (c) { return c.kind + ":" + c.id; });
  applyDatabaseColumnOrder(grid, after).then(function () {
    histPush("reorder columns",
      function () { return applyDatabaseColumnOrder(grid, before); },
      function () { return applyDatabaseColumnOrder(grid, after); });
  }).catch(function (err) { toast(err.message, true); reload(); });
}
/* OFF day: the truck's cells are red-striped (td.offday) and one bold "OFF"
   sits in the middle slot of that day, centered — the same OFF on every
   screen (Scheduler, Current Week, the drivers' and bag plant pages). */
function offLabelFor(key) {
  var p = key.split("|"), ds = p[1], slot = +p[2];
  if (!OFFDAYS[p[0] + "|" + ds]) return "";
  var n = Math.max(3, DAYSLOT[ds] || 0, DAYADD[ds] || 0);
  return slot === Math.ceil(n / 2) ? '<div class="off-label">OFF</div>' : "";
}
/* One cell marked off (a partial day off): fmt.off on that cell's own schedule note, set from the right-click menu.
   It gets the same stripes and OFF word as a whole day off, in that cell only, and publishes that way. */
function cellIsOff(key) { var v = CELLS[key]; return !!(v && !v.oid && v.fmt && v.fmt.off); }
function cellInner(key, drv) {
  var v = CELLS[key];
  if (!v) return offLabelFor(key);
  if (v.oid) { var o = order(v.oid); if (o) return drv ? drvCwChipHtml(o, key) : chipHtml(o, true, 'data-from="' + key + '"', v.cat, v.fmt, pushColorFor(o, v), v.pushedAt || false); }
  if (v.fmt && v.fmt.off) return '<div class="off-label">' + esc((v.text || "").trim() || "OFF") + "</div>";
  var fill = effFill(v), fm = v.fmt || {};
  var st = "";
  if (isHex(fm.text)) st += "color:" + fm.text + ";";
  else if (fill) st += "color:" + textOn(fill) + ";";
  if (fm.bold) st += "font-weight:800;";
  if (fm.italic) st += "font-style:italic;";
  if (fm.size) { var _fs = parseInt(fm.size, 10); if (_fs > 0) st += "font-size:" + _fs + "px;"; }
  if (cssFont(fm.font)) st += "font-family:" + cssFont(fm.font) + ";";
  return '<div class="txt"' + (st ? ' style="' + st + '"' : "") + ">" + esc(v.text || "") + "</div>" + noteNumsHtml(fm, st);
}
// PO / PU # and Delivery # on a note (right-click > Add numbers): a small line under the text. The driver's tab shows them like a load's.
function noteNumsHtml(fm, st) {
  // "PU" / "Del" in front only of a bare number (one typed as "PU 5521" keeps its own label)
  var tag = function (lbl, v) { v = String(v || "").trim(); return !v ? "" : /^\d/.test(v) ? lbl + " " + v : v; };
  var parts = [tag("PU", fm && fm.pu), tag("Del", fm && fm.del)].filter(Boolean);
  return parts.length ? '<div class="note-nums"' + (st ? ' style="' + st.replace(/font-size:[^;]*;/, "") + '"' : "") + ">" + esc(parts.join(" · ")) + "</div>" : "";
}
/* Effective fill for a non-chip cell: manual fmt.fill wins over the category/
   conditional color (D67). */
function effFill(v) {
  var f = (v && v.fmt && v.fmt.fill) || (v && v.cat) || "";
  return isHex(f) ? f : "";
}
/* Per-side cell borders (D73; style+width D79) — real CSS borders on the inner
   `.cell` (box-sizing:border-box, fills the td) so they never shift the grid and
   sit inside the td's own 1px grid line / 3px day separator. Real borders (unlike
   the old inset box-shadow) render solid/dashed/dotted at any width.
   fmt.border = { t,b,l,r : "#hex", s: style, w: px }, any subset of sides. */
function cellBorderCss(cv) {
  var b = cv && cv.fmt && cv.fmt.border; if (!b) return "";
  var st = cssBorderStyle(b.s), w = Math.min(8, Math.max(1, parseInt(b.w, 10) || 1)) + "px ", out = "";
  if (isHex(b.t)) out += "border-top:" + w + st + " " + b.t + ";";
  if (isHex(b.b)) out += "border-bottom:" + w + st + " " + b.b + ";";
  if (isHex(b.l)) out += "border-left:" + w + st + " " + b.l + ";";
  if (isHex(b.r)) out += "border-right:" + w + st + " " + b.r + ";";
  return out;
}
/* One scheduler/Current-Week cell — used by the initial build AND Current Week so
   fills + borders render identically in both (D73). `off` is the truck-off note. */
function schedCellHtml(key, off, firstRow, cls, drv) {
  var cellOff = cellIsOff(key);
  var cv = CELLS[key], fill = (cv && !cv.oid && !cellOff) ? effFill(cv) : "", bd = cellBorderCss(cv);
  var cn = [cls, off || cellOff ? "offday" : ""].filter(Boolean).join(" ");
  return '<td data-key="' + key + '"' +
    (cn ? ' class="' + cn + '"' : "") + (off ? ' title="' + esc(off) + '"' : "") +
    (fill ? ' style="background-color:' + fill + '"' : "") +   // not shorthand: keeps CSS background-clip (D73)
    '><div class="cell"' + (bd ? ' style="' + bd + '"' : "") + ">" + cellInner(key, drv) + "</div></td>";
}
/* Current Week shows each load exactly as the drivers' page draws it (driver/driver.js: dashChipHtml for an external load,
   the published chip lines for a bag order or internal freight): no private notes, no load / order numbers on external
   loads, no timing tags. Only what's inside the chip differs from the Scheduler: it's the same draggable chip (open it,
   drag it, right-click it), and every edit goes to the same load, so it shows everywhere. */
function drvCwChipHtml(o, key) {
  var truck = truckById(String(key).split("|")[0]), dcolor = truck && truck.driver_color ? String(truck.driver_color).slice(0, 7) : "";
  var cs = function (city, state) { return city ? city + (state ? ", " + state : "") : "?"; };
  var wrap = function (cls, style, inner) {
    return '<div class="chip' + cls + '" style="' + style + '" draggable="true" data-oid="' + o.id + '" data-from="' + key + '" title="' +
      esc(buildChip(o).title) + '">' + inner + "</div>";
  };
  var note = o.driver_note && !(o.is_transfer && !o.notes) ? '<div class="dnote">&#9998; ' + esc(o.driver_note) + "</div>" : "";
  if (isExt(o) && !o.is_transfer) {
    var stops = o.route_mode === "custom" ? orderStops(o.id) : null, route;
    if (stops && stops.length) {
      var first = locById(stops[0].location_id) || {}, lastD = stops.slice().reverse().filter(function (x) { return x.stop_type === "delivery"; })[0] || stops[stops.length - 1];
      var ld = locById(lastD.location_id) || {};
      route = cs(first.city, first.state) + " → " + cs(ld.city, ld.state) + " · " + stops.length + " stops";
    } else {
      var pl = locById(o.pickup_location_id) || {}, dl = locById(o.delivery_location_id) || {};
      route = cs(pl.city, pl.state) + " → " + cs(dl.city, dl.state);
    }
    var appt = apptHas(o.id), edge = dcolor || "var(--ext)";
    return wrap(" xchip" + (dcolor ? " tinted" : "") + (appt ? " has-appt" : ""),
      "--edge:" + edge + (dcolor ? ";background:color-mix(in srgb," + dcolor + " 17%,var(--panel))" : ""),
      (appt ? '<span class="appt-ind">APPT</span>' : "") + '<div class="who">' + esc(o.broker_name || "(no customer)") + "</div>" +
      '<div class="meta meta-2line meta-route"><span class="route-line">' + esc(route) + "</span></div>" + note);
  }
  // Bag orders and internal freight: the published chip's lines (customer / city and forklift / order and pallets, or the
  // Load Info text), the forklift boxes, in the designation or department color, like the drivers' page.
  var d = dvChip(o, null, truck, null), fill = isHex(d.color) ? d.color : "";
  var lines = o.is_transfer ? ([o.notes, o.driver_note].filter(Boolean).join("\n") || "(no load info)").split("\n")
    : [o.customer_name || "(no customer)"].concat((function () {
        var loc = o.customer_party_id ? locFor(o.customer_party_id) : null, cst = loc ? [loc.city, loc.state].filter(Boolean).join(" ") : "";
        return [(cst + (loc && loc.forklift ? " - " + loc.forklift : "")).trim(), (o.rexius_order_no || "(no order #)") + (o.pallet_count ? " - " + o.pallet_count + " PAL" : "")];
      })());
  lines = lines.filter(function (x) { return String(x).trim(); });
  var flags = "";
  if (o.kind === "internal" && !o.is_transfer) {
    var loc2 = o.customer_party_id ? locFor(o.customer_party_id) : null, fk = String((loc2 && loc2.forklift) || "").trim().toLowerCase();
    if (fk) flags = '<div class="flags"><span class="flag">' + (fk === "nf" || fk === "none" || fk === "no" || fk === "no forklift" ? "NO FORKLIFT" : fk.indexOf("spyder") >= 0 ? "SPYDER" : "FORKLIFT") + "</span></div>";
  }
  return wrap(fill ? " filled" : "", fill ? "--edge:" + fill + ";background:" + fill + ";color:" + textOn(fill) : "--edge:var(--rule-2)",
    '<div class="who">' + esc(lines[0] || "") + "</div>" + lines.slice(1).map(function (x) { return '<div class="dnote">' + esc(x) + "</div>"; }).join("") + flags);
}
/* ── Rolling calendar (D53) ──────────────────────────────────────────────────
   The Scheduler is no longer one fixed year — it renders a moving window of
   months and grows as you scroll (append the next month at the bottom, prepend
   the previous one at the top). Cells are keyed by real date, so any range
   works and the board can span as many years as the business lasts. */
function monthStart(d) { return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1)); }
function addMonths(d, n) { return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + n, 1)); }
var SCHED_WIN = null, schedNeedsScroll = false, schedBusy = false, schedScrollTop = 0;
function schedWinInit() {
  var t = new Date(TODAY + "T00:00:00Z");
  /* One month of history above today, five ahead — today lands near the top. */
  SCHED_WIN = { start: addMonths(monthStart(t), -1), end: addMonths(monthStart(t), 5) };
}
/* HTML for one month's rows (a month header + its day/slot rows). */
function schedMonthHtml(mStart) {
  var y = mStart.getUTCFullYear(), mo = mStart.getUTCMonth(), cols = DB.trucks.length + 1;
  var h = '<tr class="monthrow"><td colspan="' + (cols + 1) + '">' + MON[mo] + " " + y + "</td></tr>";
  var d = new Date(Date.UTC(y, mo, 1));
  while (d.getUTCMonth() === mo) {
    var ds = iso(d), dow = d.getUTCDay(), isWeekend = dow === 0 || dow === 6;
    /* Saturday/Sunday are compact gray rows until activated or a load / typed note is on them (weekendOpen). A closed
       weekend is one row, whatever colors are on its cells. */
    var wkOpen = isWeekend && weekendOpen(ds), collapsed = isWeekend && !wkOpen;
    var slots = collapsed ? Math.max(1, DAYADD[ds] || 0) : Math.max(3, DAYSLOT[ds] || 0, DAYADD[ds] || 0);
    for (var s = 1; s <= slots; s++) {
      h += '<tr class="' + (ds === TODAY ? "today " : "") + (ds < TODAY ? "past " : "") +
        (collapsed ? "weekend-collapsed" : "slotrow") + (s === 1 ? " dstart" : "") + '">';
      if (s === 1) { var dn = dayNote(ds); h += '<td class="rowhd' + (dn ? " has-daynote" : "") +
        '" rowspan="' + slots + '" id="row-' + ds + '"' + (dn ? ' title="' + esc(dn.text) + '"' : "") +
        '><span class="dwk">' + DOW[dow] + '</span><br><span class="dnum">' + ds.slice(8) +
        '</span><br><span class="trk">' + isoToMdy(ds) + "</span>" +
        (dn ? '<div class="daynote-txt">' + esc(dn.text) + '</div>' : "") + "</td>"; }
      DB.trucks.forEach(function (t) {
        var key = cellKey(t.id, ds, s), off = OFFDAYS[t.id + "|" + ds];
        h += schedCellHtml(key, off);
      });
      h += schedCellHtml(cellKey(CARRIER_TID, ds, s), null, false, "carriercell");
      h += "</tr>";
    }
    d.setUTCDate(d.getUTCDate() + 1);
  }
  return h;
}
/* Months resident in the DOM at once before the far edge gets pruned. The
   window only ever grew before this (found live, 2026-09-12): scrolling
   through the full 2025/2026 import — now real chip-dense every day,
   not the mostly-empty months this was written against — left every month
   ever scrolled past still sitting in the DOM, and the resulting page-wide
   slowdown was exactly what made dragging a load "in the past" feel laggy
   and occasionally drop the drag entirely (a big enough DOM/reflow can make
   a browser miss the native dragstart). 8 gives a few months of buffer past
   the 6 the initial window loads (schedWinInit) before pruning kicks in. */
var SCHED_MAX_MONTHS = 8;
function schedMonthCount() {
  var n = 0;
  for (var m = new Date(SCHED_WIN.start); m < SCHED_WIN.end; m = addMonths(m, 1)) n++;
  return n;
}
/* Removes the oldest resident month (the top of the DOM) and returns its
   pixel height so the caller can hold scrollTop steady — removing rows
   above the viewport shifts everything below them up by that much. */
function pruneSchedTop(body) {
  var rows = body.querySelectorAll(".monthrow");
  if (rows.length < 2) return 0;
  var first = rows[0], second = rows[1];
  var removed = second.getBoundingClientRect().top - first.getBoundingClientRect().top;
  for (var node = first; node && node !== second;) { var next = node.nextElementSibling; node.remove(); node = next; }
  SCHED_WIN.start = addMonths(SCHED_WIN.start, 1);
  return removed;
}
/* Removes the newest resident month (the bottom of the DOM) — below the
   viewport already, so no scroll compensation is needed. */
function pruneSchedBottom(body) {
  var rows = body.querySelectorAll(".monthrow");
  if (rows.length < 2) return;
  for (var node = rows[rows.length - 1]; node;) { var next = node.nextElementSibling; node.remove(); node = next; }
  SCHED_WIN.end = addMonths(SCHED_WIN.end, -1);
}
function onSchedScroll(e) {
  var el = e.currentTarget, body = el.querySelector("#sched-body");
  if (!body || schedBusy) return;
  if (el.scrollTop + el.clientHeight > el.scrollHeight - 500) {
    schedBusy = true;
    body.insertAdjacentHTML("beforeend", schedMonthHtml(SCHED_WIN.end));
    SCHED_WIN.end = addMonths(SCHED_WIN.end, 1);
    if (schedMonthCount() > SCHED_MAX_MONTHS) el.scrollTop -= pruneSchedTop(body);
    schedBusy = false;
  } else if (el.scrollTop < 500) {
    schedBusy = true;
    var prev = addMonths(SCHED_WIN.start, -1), before = el.scrollHeight;
    if (needsHistory(iso(prev)) && !HISTORY_FETCH) ensureHistory().then(function (got) { if (got) applyHistory(); });
    body.insertAdjacentHTML("afterbegin", schedMonthHtml(prev));
    SCHED_WIN.start = prev;
    el.scrollTop += el.scrollHeight - before;  // hold the viewport steady
    if (schedMonthCount() > SCHED_MAX_MONTHS) pruneSchedBottom(body);
    schedBusy = false;
  }
}
function buildScheduler() {
  if (!SCHED_WIN) schedWinInit();
  var cols = DB.trucks.length + 1;
  var h = '<table class="grid" id="sched-table" style="width:' + (88 + cols * PREFS.colWidth) + 'px"><thead><tr>' +
       '<th class="corner"><span class="lbl">Date</span></th>';
  DB.trucks.forEach(function (t) {
    h += '<th class="trkcol' + dcClass(t) + '" draggable="true" data-truckid="' + t.id + '" style="' + dcStyle(t) + 'width:var(--col-w,150px)">' +
      truckColHeader(t) + "</th>";
  });
  // Outside-carrier lane (D115) is always last, not part of DB.trucks and
  // not draggable — it's not a real truck to reorder among the fleet.
  h += '<th class="trkcol carriercol" style="width:var(--col-w,150px)">' + carrierColHeader() + "</th>";
  h += '</tr></thead><tbody id="sched-body">';
  for (var m = new Date(SCHED_WIN.start); m < SCHED_WIN.end; m = addMonths(m, 1)) h += schedMonthHtml(m);
  h += "</tbody></table>";
  var wrap = document.createElement("div");
  wrap.className = "grid-wrap"; wrap.id = "sched-wrap"; wrap.innerHTML = h;
  wrap.addEventListener("scroll", onSchedScroll);
  schedNeedsScroll = true;  // render() scrolls this to today once it's in the DOM
  return wrap;
}
/* The scheduler node is detached while another section is showing, so search it
   directly — querying the document silently finds nothing. */
function repaintCell(key) {
  /* A cell key can appear in two places at once now that Current Week is an
     editable portal onto the same board (D56) — the detached scheduler node and
     the visible Current Week grid. Repaint every copy. */
  var sel = '[data-key="' + CSS.escape(key) + '"]', tds = [];
  if (schedNode) tds = tds.concat([].slice.call(schedNode.querySelectorAll(sel)));
  tds = tds.concat([].slice.call(document.querySelectorAll(sel)));
  tds.forEach(function (td) {
    // Driver Tabs' load cell (D137/D140/D147) has no nested .cell and no
    // offday/fill styling of its own — a full 5-cell slot repaint (Load,
    // Notes, Pickup, Drop, Store Maps together), not a narrower innerHTML
    // patch, since all five depend on which order (if any) now occupies
    // the slot. Must run for an EMPTY slot too (dataset.oid unset), not
    // just one that already has a chip — that was the actual bug: dropping
    // a load onto a previously-empty Driver Tabs cell, or dragging one out
    // of a Driver Tabs cell, needed a full page reload to show correctly.
    if (td.classList.contains("dv-cell")) { repaintDvSlot(key); return; }
    var c = td.querySelector(".cell");
    if (c) { c.innerHTML = cellInner(key, !!td.closest(".cw-drv")); c.style.cssText = cellBorderCss(CELLS[key]); }
    var p = key.split("|"), cv = CELLS[key], off = OFFDAYS[p[0] + "|" + p[1]];
    var cellOff = cellIsOff(key);
    var fill = (cv && !cv.oid && !cellOff) ? effFill(cv) : "";
    td.classList.toggle("offday", !!off || cellOff);
    if (off) td.setAttribute("title", off); else td.removeAttribute("title");
    td.style.background = "";                    // clear any prior shorthand
    td.style.backgroundColor = fill || "";       // background-color keeps CSS background-clip (D73)
  });
}
/* Older history — 2025 spreadsheet loads/orders and Scheduler notes from
   before DB.history_cutoff (~90 days back) — isn't part of the first load, to
   keep it fast. supabase-api.js fetches it the first time someone scrolls,
   jumps or searches back that far; after that it's loaded like everything
   else for the rest of the session. */
var HISTORY_FETCH = null;
function needsHistory(ds) { return !!(DB && DB.history_cutoff && ds && ds < DB.history_cutoff); }
function ensureHistory() {
  if (!DB || !DB.history_cutoff || !window.dept12LoadHistory) return Promise.resolve(false);
  // Already have the older dates: nothing to load, so no "Loading…" message
  // (it used to pop up again on every redraw of an older week).
  if (window.dept12HistoryLoaded && window.dept12HistoryLoaded()) return Promise.resolve(false);
  if (!HISTORY_FETCH) {
    toast("Loading earlier dates…");
    HISTORY_FETCH = window.dept12LoadHistory()
      .then(function (got) { return got ? api("bootstrap").then(function (d) { DB = d; return true; }) : false; })
      .catch(function (err) { toast(err.message, true); return false; })
      .then(function (got) { HISTORY_FETCH = null; return got; });
  }
  return HISTORY_FETCH;
}
/* The date of the first day row visible at the top of the Scheduler. */
function schedTopDate() {
  if (!schedNode) return null;
  var top = schedNode.getBoundingClientRect().top, rows = schedNode.querySelectorAll(".rowhd");
  for (var i = 0; i < rows.length; i++) if (rows[i].getBoundingClientRect().bottom > top + 40) return rows[i].id.slice(4);
  return null;
}
/* Pick up history that just arrived: rebuild the Scheduler in place (same
   months, same day at the top) if it's showing, else just refresh lookups. */
function applyHistory() {
  if (SUB === "sched" && schedNode && schedNode.parentNode) {
    var anchor = schedTopDate();
    schedNode = null; render();
    requestAnimationFrame(function () {
      var el = anchor && document.getElementById("row-" + anchor);
      if (el) el.scrollIntoView({ block: "start" });
    });
  } else {
    reindexLookups(); CELLS = cellContents(); buildOffDays(); buildDayNotes(); buildCatColor();
    schedNode = null;
  }
}
function jumpTo(ds) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(ds)) return;
  if (needsHistory(ds)) {
    // Fetch the older history first, then rebuild the board around that day.
    ensureHistory().then(function (got) { if (got) { schedNode = null; SCHED_WIN = null; jumpTo(ds); } });
    return;
  }
  /* Re-center the rolling window on the target month if it isn't loaded (D53),
     then scroll to the day. */
  var ms = monthStart(new Date(ds + "T00:00:00Z"));
  if (!SCHED_WIN || ms < SCHED_WIN.start || ms >= SCHED_WIN.end) {
    SCHED_WIN = { start: addMonths(ms, -1), end: addMonths(ms, 2) };
    schedNode = null; render();
  }
  var el = document.getElementById("row-" + ds);
  if (el) el.scrollIntoView({ block: "center" });
}

/* Shared toolbar contract (D172) — Nate: "make sure the design is unified
   across the dashboard... if buttons persist they are in the same spots
   where it makes sense, that's the overall polish I'm looking for." Every
   list-style toolbar now reads the same way, left to right: title, then
   optional context controls (date pickers, a year picker, ...), then a
   flexible spacer, then secondary/bulk actions, then exactly one primary
   action, always rightmost. `plain` matches the borderless variant Orders
   trackers and Database grids use (a heading row inside the scrollable
   .pad, not a sticky bar) — a real layout difference, not part of the
   button-order fix, so it stays a caller choice rather than being folded away. */
function toolbarHtml(title, opts) {
  opts = opts || {};
  return '<div class="toolbar' + (opts.className ? " " + opts.className : "") + '"' +
    (opts.plain ? ' style="border:0;background:none;padding:0 0 8px"' : "") + '>' +
    (title ? "<h2>" + esc(title) + "</h2>" : "") +
    (opts.context || "") +
    '<span style="flex:1"></span>' +
    (opts.secondary || "") +
    (opts.primary || "") +
    "</div>";
}
/* Driver read receipts (PROTOTYPE) — when each driver last looked at
   Current Week and at their own tab on the Flatbed Schedule page (driver/),
   measured against the last Publish Schedule. Read from Supabase
   (driver_views), refreshed every minute. */
function driverViews() { return DRIVER_VIEWS; }
function lastPushMs() {
  // The last full Publish Schedule (Publish one driver doesn't count: it is left out of LAST_PUBLISH_MS). Loads' own stamps
  // are only the fallback before that time is known.
  if (LAST_PUBLISH_MS) return LAST_PUBLISH_MS;
  var ms = 0;
  (DB.loads || []).forEach(function (l) { var t = l.pushed_at ? Date.parse(l.pushed_at) : 0; if (t > ms) ms = t; });
  return ms;
}
function seenWhen(ms) {
  var d = new Date(ms), t = d.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
  return d.toDateString() === new Date().toDateString() ? t : fmtDate(d) + " " + t;
}
// {cls, txt} for one driver + one view ("cw" or "own"): seen since the last
// push, only before it, or never.
function seenState(truck, kind, push) {
  var v = driverViews()[String(truck.number)] || {}, at = v[kind] ? Date.parse(v[kind]) : 0;
  if (!at) return { cls: "none", txt: "Not opened" };
  if (push && at < push) return { cls: "stale", txt: "Old · " + seenWhen(at) };
  return { cls: "ok", txt: "Seen " + seenWhen(at) };
}
/* Driver activity menu — the person icon at the far right of the header, on every page.
   Badge = driver notes and scans not yet looked at. The list says who did what and a click opens
   that order; the table under it says who has seen the schedule. The menu stays open until the icon
   is clicked again, so it is still there (behind the order drawer) after an order is closed.
   Read marks live in Supabase (driver_activity_reads); until that SQL is run they are kept in this browser. */
var ACT_ITEMS = [], ACT_READ = {}, ACT_OPEN = false, ACT_ANIM = false, ACT_DAYS = 7;
// The menu lists the last 7 days (and anything still unread); Expand opens the whole history in its own window (ACTW).
// Driver messages are not activity: they have their own Messages button and window (14-driver-inbox.js).
var ACTW = { open: false, items: null, q: "", err: "" };

try { JSON.parse(localStorage.getItem("actRead") || "[]").forEach(function (id) { ACT_READ[id] = true; }); } catch (e) { /* no storage */ }
function actUnread() { return ACT_ITEMS.filter(function (x) { return !ACT_READ[x.id] && order(x.oid); }); }
function msgUnreadCount() { return DINBOX.uploads.length; }      // drivers' new messages (the Messages button's badge)
function actMarkRead(ids) {
  ids = ids.filter(function (id) { return !ACT_READ[id]; });
  if (!ids.length) return;
  ids.forEach(function (id) { ACT_READ[id] = true; });
  try { localStorage.setItem("actRead", JSON.stringify(Object.keys(ACT_READ).slice(-500))); } catch (e) { /* no storage */ }
  api("driver/read", { ids: ids }).catch(function () { /* SQL not run yet: the browser copy still holds */ });
  repaintSeen();
}
function actRowHtml(x) {
  var o = order(x.oid); if (!o) return "";
  var ch = buildChip(o), un = !ACT_READ[x.id];
  var who = '<b>' + esc(x.driver || "A driver") + "</b>" + (x.truck ? ' <span class="trk">' + esc(x.truck) + "</span>" : "");
  return '<div class="act-row' + (un ? " un" : "") + '" data-act="' + x.id + '" tabindex="0"><span class="act-dot"></span><div>' +
    '<div class="act-t">' + who + (x.k === "note" ? " added a note to " : " scanned " + x.pages + " page" + (x.pages > 1 ? "s" : "") + " for ") +
    "order <b>" + esc(o.rexius_order_no || "(no order #)") + "</b></div>" +
    '<div class="act-m">' + esc(ch.title) + " · " + esc(seenWhen(Date.parse(x.at))) + "</div>" +
    (x.k === "note" ? '<div class="act-q">' + esc(x.text) + "</div>" : "") + "</div></div>";
}
function seenHtml() {
  var push = lastPushMs(), drivers = DB.trucks.filter(function (t) { return t.driver_name; });
  var nm = msgUnreadCount(), un = actUnread(), n = un.length, pri = inboxCount();
  // A driver's Pick/Drop change or delete suggestion waiting for an OK turns the badge amber and is counted first.
  var bn = pri || n;
  // Messages has its own button, left of the driver activity icon; its badge = drivers' new messages.
  var h = '<span class="seen-wrap" id="seen-wrap"><button class="hbtn act-btn" data-msgopen aria-label="Messages' + (nm ? ", " + nm + " new" : "") + '" title="Messages">' + icon("chat") +
    (nm ? '<span class="act-badge pri">' + (nm > 99 ? "99+" : nm) + "</span>" : "") + "</button>" +
    '<button class="hbtn act-btn" id="seen-btn" aria-expanded="' + ACT_OPEN +
    '" aria-label="Driver activity' + (pri ? ", " + pri + " waiting for your OK" : "") + (n ? ", " + n + " unread" : "") + '" title="Driver activity">' + icon("person") +
    (bn ? '<span class="act-badge' + (pri ? " pri" : "") + '">' + (bn > 99 ? "99+" : bn) + "</span>" : "") + "</button>";
  if (ACT_OPEN) {
    var since = Date.now() - ACT_DAYS * 864e5;
    var rows = ACT_ITEMS.filter(function (x) { return order(x.oid) && (!ACT_READ[x.id] || Date.parse(x.at) >= since); }).slice(0, 300);
    h += '<div class="seen-pop act-pop' + (ACT_ANIM ? " pop-in" : "") + '" role="dialog" aria-label="Driver activity">' +
      '<div class="act-hd"><b>Driver activity</b><span style="flex:1"></span>' +
      '<button class="btn sm" id="act-expand">Expand</button>' +
      '<button class="btn sm" id="act-all"' + (un.length ? "" : " disabled") + ">Mark All Read</button></div>" +
      inboxPopHtml() +
      '<div class="act-list">' + (rows.length ? rows.map(actRowHtml).join("") : emptyStateHtml("Nothing in the last 7 days.")) + "</div>" +
      '<div class="seen-grid"><span class="lbl">Driver</span><span class="lbl">Current Week</span><span class="lbl">Their Tab</span>' +
      drivers.map(function (t) {
        var a = seenState(t, "cw", push), b = seenState(t, "own", push);
        return "<b>" + esc(dFirst(t.driver_name)) + '<span class="trk"> ' + esc(t.number) + "</span></b>" +
          '<span class="seen-st ' + a.cls + '">' + esc(a.txt) + '</span><span class="seen-st ' + b.cls + '">' + esc(b.txt) + "</span>";
      }).join("") + "</div>" +
      '<div class="seen-ft">Click an item to open its order. It is marked read when you open it.</div></div>';
  }
  return h + "</span>";
}
// The icon lives at the far right of the app header on every page.
function syncHeaderSeen() {
  var host = $("#hdr-seen");
  if (!host) { var r = $(".hdr-right"); if (!r) return; host = document.createElement("span"); host.id = "hdr-seen"; r.appendChild(host); }
  host.innerHTML = seenHtml();
  pubPaint(); pubRefresh();
}
/* Publish indicator, left of the driver icon: when the schedule was last published and how many
   schedule edits (loads placed or moved, truck days off, notes, driver-visible order fields) came after it.
   Counted from the edit history; Publish Schedule itself does not count as a change. */
var PUB = { n: null, at: 0, base: -1, busy: false, dirty: {} };
var PUB_ORDER_FIELDS = ["pickup_location_id", "delivery_location_id", "pallet_count", "driver_note", "po_number", "delivery_number", "route_mode",
  "pick_appt_text", "drop_appt_text", "pick_appt_date", "pick_appt_from", "pick_appt_to", "drop_appt_date", "drop_appt_from", "drop_appt_to",
  "customer_party_id", "broker_party_id", "rexius_order_no", "broker_load_no", "tarp", "curtain_van"];
// An order edit counts when it touches something drivers see. A transfer's "Load info" (notes) is published; other orders' private notes are not.
function pubOrderEdit(c) {
  var f = c.changed_fields || [];
  if (f.some(function (x) { return PUB_ORDER_FIELDS.indexOf(x) >= 0; })) return true;
  if (f.indexOf("notes") >= 0) { var o = order((c.primary_key || {}).id); return !!(o && o.is_transfer); }
  return false;
}
// Paperwork switched on / off for the driver (Show To Driver): the order id when this change flips the switch on a document.
function pubDocFlip(c) {
  var b = c.before_data || {}, a = c.after_data || {};
  var on = function (r) { return !!(r && r.extracted_fields && r.extracted_fields.driver_visible === true); };
  if (on(a) === on(b)) return null;
  // The log keeps only the changed columns, so the order comes from the document itself.
  var id = (c.primary_key || {}).id, doc = id ? (DB.documents || []).filter(function (x) { return x.id === id; })[0] : null;
  return a.order_id || b.order_id || (doc && doc.order_id) || null;
}
function pubCounts(ev, since) {
  if (!ev || new Date(ev.occurred_at).getTime() <= since + 8000) return false;
  return (ev.changes || []).some(function (c) {
    var f = c.changed_fields || [], t = c.table_name;
    if (t === "loads") return f.some(function (x) { return x !== "pushed_at" && x !== "updated_at"; });
    if (t === "load_orders" || t === "load_stops" || t === "schedule_notes" || t === "truck_off_days") return true;
    if (t === "trucks") return f.indexOf("driver_id") >= 0;
    if (t === "orders") return pubOrderEdit(c);
    if (t === "documents") return !!pubDocFlip(c);
    return false;
  });
}
// Which orders an event changed (for the chips that need publishing again).
function pubOrderIds(ev, since) {
  var ids = [];
  if (!ev || new Date(ev.occurred_at).getTime() <= since + 8000) return ids;
  (ev.changes || []).forEach(function (c) {
    var f = c.changed_fields || [], t = c.table_name, pk = c.primary_key || {};
    if (t === "orders") { if (pubOrderEdit(c)) ids.push(pk.id); }
    else if (t === "load_orders") ids.push(pk.order_id);
    else if (t === "loads") {
      if (!f.some(function (x) { return x !== "pushed_at" && x !== "updated_at"; })) return;
      (DB.loads || []).filter(function (l) { return l.id === pk.id; }).forEach(function (l) { (l.order_ids || []).forEach(function (id) { ids.push(id); }); });
    } else if (t === "documents") {
      var did = pubDocFlip(c); if (did) ids.push(did);
    } else if (t === "load_stops" || t === "order_stops") {
      var d = c.after_data || c.before_data || {}; if (d.order_id) ids.push(d.order_id);
    }
  });
  return ids.filter(Boolean);
}
// Orders edited since the last publish: their external chips drop back to the unpublished look (white, colored edge) until you publish again.
function pubSetDirty(nd) {
  var changed = [];
  Object.keys(nd).forEach(function (id) { if (!PUB.dirty[id]) changed.push(id); });
  Object.keys(PUB.dirty).forEach(function (id) { if (!nd[id]) changed.push(id); });
  PUB.dirty = nd;
  if (changed.length) pubRepaintChips(changed);
}
function pubRepaintChips(oids) {
  var want = {}; oids.forEach(function (id) { want[id] = true; });
  Object.keys(CELLS || {}).forEach(function (key) { var v = CELLS[key]; if (v && v.oid && want[v.oid]) repaintCell(key); });
}
function pubRefresh(force) {
  var base = lastPushMs();
  if (PUB.busy || (!force && PUB.base === base && Date.now() - PUB.at < 6000)) return;
  if (!base) { PUB.base = base; PUB.n = null; pubPaint(); return; }
  PUB.busy = true;
  api("history?limit=100", {}).then(function (r) {
    var evs = (r && r.events) || [], n = evs.filter(function (e) { return pubCounts(e, base); }).length;
    // order id -> time of its latest edit since the last full publish (a chip compares it with its own load's published time)
    var nd = {}; evs.forEach(function (e) { var t = new Date(e.occurred_at).getTime(); pubOrderIds(e, base).forEach(function (id) { if (!(nd[id] >= t)) nd[id] = t; }); });
    pubSetDirty(nd);
    var oldest = evs.length ? new Date(evs[evs.length - 1].occurred_at).getTime() : 0;
    PUB.n = n; PUB.more = !!(r && r.has_more) && oldest > base;
  }, function () {}).then(function () { PUB.busy = false; PUB.at = Date.now(); PUB.base = base; pubPaint(); });
}
function pubPaint() {
  var r = $(".hdr-right"); if (!r) return;
  var el = $("#hdr-pub");
  if (!el) { el = document.createElement("span"); el.id = "hdr-pub"; el.className = "hdr-pub"; r.insertBefore(el, $("#hdr-seen") || null); }
  var base = lastPushMs();
  el.title = base ? "Schedule last published " + new Date(base).toLocaleString() : "The schedule has not been published yet";
  var ch = PUB.n == null ? "" : PUB.n ? '<b class="pub-n">' + PUB.n + (PUB.more ? "+" : "") + " change" + (PUB.n === 1 && !PUB.more ? "" : "s") + "</b>" : '<span class="pub-ok">Up to date</span>';
  el.innerHTML = 'Published <span class="pub-when">' + (base ? esc(seenWhen(base)) : "never") + "</span>" + (ch ? " · " + ch : "");
  el.classList.toggle("stale", !!PUB.n || !base);
}
/* ── Expand: the whole driver activity history in its own window, newest first, with a search box ── */
function actWinOpen() {
  ACTW.open = true; ACTW.items = null; ACTW.err = ""; ACT_OPEN = false; repaintSeen();
  actWinDraw();
  api("driver/activity", { days: 3650 }).then(function (r) {
    ACTW.items = actItemsFrom(r);
    actWinDraw();
  }, function (er) { ACTW.err = er.message; actWinDraw(); });
}
function actWinClose() { var w = $("#actwin"); if (w) w.classList.remove("on"); ACTW.open = false; }
function actSearchText(x) {
  var o = x.oid ? order(x.oid) : null;
  return [x.driver, x.truck, x.text, x.k === "scan" ? "scan scanned" : "note",
          o && o.rexius_order_no, o && o.broker_load_no, o && buildChip(o).title, seenWhen(Date.parse(x.at))].join(" ").toLowerCase();
}
function actWinRows() {
  var q = ACTW.q.trim().toLowerCase();
  var rows = (ACTW.items || []).filter(function (x) { return order(x.oid) && (!q || actSearchText(x).indexOf(q) >= 0); });
  return rows.length ? rows.map(actRowHtml).join("") : emptyStateHtml(q ? "Nothing matches." : "No driver activity yet.");
}
function actWinDraw() {
  if (!ACTW.open) return;
  var w = $("#actwin");
  if (!w) { w = document.createElement("aside"); w.id = "actwin"; w.className = "locwin actwin"; w.setAttribute("aria-label", "Driver activity"); document.body.appendChild(w); }
  if (!w.querySelector("#actw-q")) {
    w.innerHTML = '<div class="lw-top"><b>Driver Activity</b><span style="flex:1"></span><button class="btn sm" data-actwclose>Close</button></div>' +
      '<div class="actw-search"><input id="actw-q" type="search" placeholder="Search driver, order #, customer, note" autocomplete="off"></div><div class="act-list actw-list"></div>';
  }
  w.querySelector("#actw-q").value = ACTW.q;
  w.querySelector(".actw-list").innerHTML = ACTW.items === null ? '<div class="act-m act-pad">' + (ACTW.err ? esc(ACTW.err) : "Loading…") + "</div>" : actWinRows();
  w.classList.add("on");
}
document.addEventListener("input", function (e) {
  if (e.target.id !== "actw-q") return;
  ACTW.q = e.target.value;
  var l = $("#actwin .actw-list"); if (l && ACTW.items) l.innerHTML = actWinRows();
});
// A row in the menu or the Expand window: a note or scan opens its order (and is marked read).
function actOpenRow(t) {
  var id = t.getAttribute("data-act"), it = ACT_ITEMS.concat(ACTW.items || []).filter(function (x) { return x.id === id; })[0];
  if (!it || !order(it.oid)) return;
  actMarkRead([id]);
  if (ACTW.open) actWinDraw();
  openOrder(it.oid);
  var el = it.k === "note" ? $("#dw-drvnotes") : $("#dw-drvscans");
  if (el && el.scrollIntoView) el.scrollIntoView({ block: "start" });
}
document.addEventListener("click", function (e) {
  if (!e.target.closest("#actwin")) return;
  if (e.target.closest("[data-actwclose]")) { actWinClose(); return; }
  var r = e.target.closest("[data-act]"); if (r) actOpenRow(r);
});
document.addEventListener("keydown", function (e) {
  if (e.key !== "Escape" || !ACTW.open || MSGW.open || LOCWIN.id) return;
  if (document.querySelector("#modal.on,#viewer.on,#drawer.on,#ctxmenu")) return;
  actWinClose();
});
function actPopClose() {
  var apop = document.querySelector(".act-pop"); if (!ACT_OPEN) return;
  if (apop) { apop.classList.add("closing"); setTimeout(function () { ACT_OPEN = false; repaintSeen(); }, 130); } else { ACT_OPEN = false; repaintSeen(); }
}
// Escape closes the Driver activity popover (one layer at a time: a popup or viewer on top closes first).
document.addEventListener("keydown", function (e) {
  if (e.key !== "Escape" || !ACT_OPEN || document.querySelector("#modal.on,#viewer.on")) return;
  e.preventDefault(); e.stopPropagation(); actPopClose();
}, true);
function repaintSeen() {
  var w = $("#seen-wrap"); if (!w) return;
  var l = w.querySelector(".act-list"), top = l ? l.scrollTop : 0;
  w.outerHTML = seenHtml();
  l = $("#seen-wrap .act-list"); if (l && top) l.scrollTop = top;
}
document.addEventListener("click", function (e) {
  if (e.target.closest("#seen-btn")) {
    var apop = ACT_OPEN && document.querySelector(".act-pop");
    if (apop) { apop.classList.add("closing"); setTimeout(function () { ACT_OPEN = false; repaintSeen(); }, 130); return; }
    ACT_OPEN = !ACT_OPEN; ACT_ANIM = ACT_OPEN; repaintSeen(); ACT_ANIM = false; return;
  }
  if (!e.target.closest(".act-pop")) { if (ACT_OPEN) actPopClose(); return; }   // a click anywhere else closes it
  if (e.target.closest("#act-expand")) { actWinOpen(); return; }
  if (e.target.closest("#act-all")) { actMarkRead(actUnread().map(function (x) { return x.id; })); return; }
  var r = e.target.closest("[data-act]");
  if (r) actOpenRow(r);
});
var IFR_OPEN = (function () { try { return localStorage.getItem("ifrOpen") !== "0"; } catch (e) { return true; } })();   // the Internal Rate box on the main toolbar
/* Sync Delivery Dates: a daily job, so it sits on the page bar of the six places it matters
   (Scheduler, Current Week, Driver Tabs and the three order pages). */
function syncDatesBtnHtml() {
  return '<button class="btn sm" id="sync-all" type="button" aria-label="Sync Delivery Dates" title="Pull delivery dates from the schedule (yesterday and older), then add miles and cost to the delivered orders">' +
    icon("sync") + '<span class="sync-lbl">Sync <span class="lbl-long">Delivery </span>Dates</span></button>';
}
function vScheduler() {
  return toolbarHtml("Scheduler", {
    className: "home-base-bar sched-bar",
    context: '<input type="text" inputmode="numeric" placeholder="MM/DD/YYYY" data-smartdate id="jump" data-last-iso="' + TODAY +
      '" value="' + esc(isoToMdy(TODAY)) + '">' +
      '<button class="btn" id="jump-btn">Go</button><button class="btn" id="today-jump">Today</button>',
    secondary: syncDatesBtnHtml()
  });
}
/* Current Week — an editable window onto the Scheduler (D56, was read-only D28).
   It shows the next CW_DAYS from this Monday with the *same* data-key cells as
   the board, so typing, drag/drop, and chip-clicks all work and write straight
   through to the same data — edit here or on the Scheduler, both stay in sync.
   This is the slice that mirrors to the driver-facing sheet (legacy Code.js:774
   updateDriverTabs). */
/* The banner on the drivers' page and on the bag plant page: two boxes on this bar, up to 40 characters each, empty = nothing shows. No Save button: leaving
   a box (or Enter) sends it. The pages pick it up when they refresh (the bag plant checks every 2 minutes). */
var TICKER = null;
function tickerBoxesHtml() {
  var t = TICKER || { drivers: "", bagger: "" };
  return '<span class="cw-ticks"><input class="cw-tick" data-tick="drivers" maxlength="40" value="' + esc(t.drivers) + '" placeholder="Drivers page banner (40 max)" aria-label="Banner on the drivers\' page">' +
    '<input class="cw-tick" data-tick="bagger" maxlength="40" value="' + esc(t.bagger) + '" placeholder="Bag plant banner (40 max)" aria-label="Banner on the bag plant page"></span>';
}
function tickerLoadBoxes() {
  if (TICKER) return;
  api("ticker/get", {}).then(function (t) {
    TICKER = { drivers: (t && t.drivers) || "", bagger: (t && t.bagger) || "" };
    [].forEach.call(document.querySelectorAll("[data-tick]"), function (i) { if (document.activeElement !== i) i.value = TICKER[i.dataset.tick] || ""; });
  }, function () { TICKER = { drivers: "", bagger: "" }; /* the banner SQL has not been run yet: the boxes stay empty, and it is not asked for again on every redraw */ });
}
document.addEventListener("change", function (e) {
  var i = e.target.closest && e.target.closest("[data-tick]"); if (!i) return;
  var v = i.value.trim().slice(0, 40); i.value = v;
  var body = {}; body[i.dataset.tick] = v;
  api("ticker", body).then(function (t) {
    TICKER = { drivers: (t && t.drivers) || "", bagger: (t && t.bagger) || "" };
    toast(v ? "Banner set. The page shows it the next time it refreshes." : "Banner cleared.");
  }).catch(function (err) { toast(err.message, true); });
});
function vCurrentWeek() {
  setTimeout(tickerLoadBoxes, 0);
  var h = toolbarHtml("Current Week", {
    className: "cw-toolbar",
    context: tickerBoxesHtml(),
    secondary: syncDatesBtnHtml()
  });
  var dates = currentWeekDates();
  // A truck with no driver assigned is not shown here (assign a driver to put it back).
  var cwTrucks = DB.trucks.filter(function (t) { return t.driver_id; });
  h += '<div class="grid-wrap"><table class="grid cw-drv" style="width:' +
    (88 + cwTrucks.length * PREFS.colWidth) + 'px"><thead><tr><th class="corner"><span class="lbl">Date</span></th>';
  cwTrucks.forEach(function (t) {
    h += '<th class="' + dcClass(t).trim() + '" style="' + dcStyle(t) + 'width:var(--col-w,150px)">' + truckColHeader(t) + "</th>";
  });
  h += "</tr></thead><tbody>";
  for (var i = 0; i < dates.length; i++) {
    var day = dates[i], ds = iso(day), dow = day.getUTCDay(), isWeekend = dow === 0 || dow === 6;
    var slots = Math.max(3, DAYSLOT[ds] || 0, DAYADD[ds] || 0);      // same count as the Scheduler, so OFF lands on a row that is drawn
    for (var s = 1; s <= slots; s++) {
      h += '<tr class="' + (ds === TODAY ? "today " : "") + (isWeekend ? "weekend-active " : "") + 'slotrow">';
      if (s === 1) h += '<td class="rowhd" rowspan="' + slots + '"><span class="dwk">' + DOW[dow] +
        '</span><br><span class="dnum">' + ds.slice(8) + "</span></td>";
      cwTrucks.forEach(function (t) {
        var key = cellKey(t.id, ds, s);
        h += schedCellHtml(key, OFFDAYS[t.id + "|" + ds], false, "", true);
      });
      h += "</tr>";
    }
  }
  return h + "</tbody></table></div>";
}
/* The next N driver-visible dates from the chosen start. Weekdays always count;
   Saturday/Sunday count only when schedule data exists on that date. */
function currentWeekDates() {
  var out = [], d = new Date(CW_START + "T00:00:00Z"), guard = 0;
  while (out.length < CW_DAYS && guard++ < 45) {
    var ds = iso(d), dow = d.getUTCDay(), weekend = dow === 0 || dow === 6;
    var hasLoad = (DB.loads || []).some(function (l) {
      return String(l.scheduled_date || "").slice(0, 10) === ds && (l.order_ids || []).length;
    });
    if (!weekend || hasLoad) out.push(new Date(d));
    d.setUTCDate(d.getUTCDate() + 1);
  }
  return out;
}
/* The 7 non-date cells of one Driver Tabs slot (Load/Notes/PO-PU#/
   Delivery#/Store Maps/Pickup/Drop, D185 — column order now matches the
   real pushed sheet's B:I layout letter-for-letter, not just Date/Load/
   Notes/Pickup/Drop/Store Maps like before) — factored out of
   vDriverView's render loop (D147) so a drag-drop move can repaint a slot
   exactly the way the initial render built it, instead of the narrower
   innerHTML-only patch repaintCell() used to do (which only ever touched
   the Load cell, and even then only when dropping onto a cell that
   already had a chip — an empty slot receiving a drag, or a slot a load
   was dragged OUT of, still needed a full page reload to show correctly).
   Every caller must emit exactly 7 sibling elements in this order —
   repaintDvSlot() below walks siblings by position, there's no other way
   to address them (the .dv grid has no per-row wrapper, D137). */
/* Driver Tabs mirrors what a driver sees on the Flatbed Schedule page
   (driver/driver.js): same columns, same load chip text, same scan button
   spot. Keep the two in step when either changes. The Dispatch Notes, PO/PU #
   and Delivery # boxes stay editable here; everything else is read-only. */
var DV_LEGEND = { "early|false": "#D9EAD3", "anytime|false": "#FFF2CC", "early|true": "#F1C232", "anytime|true": "#783F04" };
function dvLighten(hex) {
  var x = String(hex || "").replace(/^#+/, "");
  if (x.length === 8) x = x.slice(0, 6);
  if (x.length !== 6) return null;
  return "#" + [0, 2, 4].map(function (i) {
    var v = parseInt(x.slice(i, i + 2), 16);
    return Math.round(v + (255 - v) * 0.78).toString(16).toUpperCase().padStart(2, "0");
  }).join("");
}
function dvPlace(l) {
  return l ? [l.name, l.address, [l.city, l.state].filter(Boolean).join(" ")].filter(Boolean).join(", ") : "";
}
// A stop's phone at the end of its PICK / DROP line, the same as drivers get (driver.js placePhone): the place's phone.
function dvPhone(o, locId) { var ph = locId ? stopPhone(o, locId) : ""; return ph ? ", " + esc(ph) : ""; }
/* The chip text and fill a driver gets for one slot. */
function dvChip(o, v, truck, day) {
  if (!o) return { html: v && v.text ? esc(v.text) : "", color: v && v.fmt && v.fmt.fill || (v && v.cat) || null };
  if (o.is_transfer) {
    // the Pickup and Drop (when either is set) print the same way as on an external load
    var pd = o.pickup_location_id || o.delivery_location_id ? "\n\n<b>PICK:</b> " + esc(dvPlace(locById(o.pickup_location_id))) + dvPhone(o, o.pickup_location_id) +
      "\n\n<b>DROP:</b> " + esc(dvPlace(locById(o.delivery_location_id))) + dvPhone(o, o.delivery_location_id) : "";
    return { html: esc([o.notes, o.driver_note].filter(Boolean).join("\n") || "(no load info)") + pd,
             color: transferChipColor(o) || null };
  }
  if (isExt(o)) {
    var tag = function (t) { return t ? ' <span class="appt">APPT ' + esc(t) + "</span>" : ""; };
    var lines = ["<b>Broker/Customer:</b> " + esc(o.broker_name || "—")];
    var cs = o.route_mode === "custom" ? orderStops(o.id) : null;
    if (cs && cs.length) {
      var nPick = cs.filter(function (s) { return s.stop_type === "pickup"; }).length, nDrop = cs.length - nPick, cp = 0, cd = 0;
      cs.forEach(function (s) {
        var isP = s.stop_type === "pickup", n = isP ? ++cp : ++cd, tot = isP ? nPick : nDrop;
        lines.push("", "<b>" + (isP ? "PICK" : "DROP") + (tot > 1 ? " " + n : "") + ":</b> " + esc(dvPlace(locById(s.location_id))) + dvPhone(o, s.location_id) + tag(s.notes));
      });
    } else {
      lines.push("", "<b>PICK:</b> " + esc(dvPlace(locById(o.pickup_location_id))) + dvPhone(o, o.pickup_location_id) + tag(apptGet(o.id, "pick")),
        "", "<b>DROP:</b> " + esc(dvPlace(locById(o.delivery_location_id))) + dvPhone(o, o.delivery_location_id) + tag(apptGet(o.id, "drop")));
    }
    return { html: lines.join("\n"),
      color: truck && truck.driver_color ? dvLighten(truck.driver_color) : null };
  }
  var loc = o.customer_party_id ? locFor(o.customer_party_id) : null;
  var citystate = loc ? [loc.city, loc.state].filter(Boolean).join(" ") : "";
  var info = (citystate + (loc && loc.forklift ? " - " + loc.forklift : "")).trim();
  var orderLine = (o.rexius_order_no || "(no order #)") + (o.pallet_count ? " - " + o.pallet_count + " PAL" : "");
  var text = [o.customer_name || "(no customer)", info, orderLine].filter(Boolean).join("\n");
  var flags = [];
  var fk = String((loc && loc.forklift) || "").trim().toLowerCase();
  if (fk) flags.push(fk === "nf" || fk === "none" || fk === "no" || fk === "no forklift" ? "NO FORKLIFT" : fk.indexOf("spyder") >= 0 ? "SPYDER" : "FORKLIFT");
  var flagHtml = flags.length ? '<div class="flags" style="margin-top:6px">' + flags.map(function (x) { return '<span class="flag">' + esc(x) + "</span>"; }).join("") + "</div>" : "";
  return { html: esc(text).replace(/(\b07-\d{4}-\d{4}\b)/g, "<b>$1</b>") + flagHtml,
    color: loc ? (DV_LEGEND[(loc.timing_window || "") + "|" + !!loc.is_umatilla] || null) : null };
}
/* What the driver has put on a load, read-only (drivers add these on their page). */
function dvDriverNotesHtml(oid) {
  var list = (DRIVER_NOTES[oid] || []).slice().sort(function (a, b) { return a.at < b.at ? 1 : -1; });
  return list.map(function (n) {
    var d = new Date(n.at);
    return '<div class="drv-note-item"><span>' + esc(d.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })) + "</span>" + esc(n.text) + "</div>";
  }).join("");
}
function dvScanStatusHtml(oid) {
  var rec = PROTO_SCAN_RECS.filter(function (r) { return r.order_id === oid; })[0];
  if (!rec) return "";
  var d = new Date(rec.at);
  return '<span class="drv-scanned"><span><b>Scanned</b> · ' + rec.pages + " page" + (rec.pages > 1 ? "s" : "") + " · " +
    esc(d.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })) + '</span></span>' +
    '<button class="btn sm" data-viewpath="' + esc(rec.storage_path) + '" data-viewname="POD scan">View PDF</button>';
}
/* Maps: the picture saved on a location (Map / Store Map in the Database). A bag order shows its store's;
   internal freight shows its Pickup's and Drop's. Same buttons and full-screen viewer a driver gets.
   Picture links only; a button shows only when its location has one. */
// a map is an https:// address of a picture; anything else (a javascript: link, a page) is not shown
function dvMapImg(u) { u = String(u || ""); return /^https:\/\/[^\s"'<>]+$/i.test(u) && /\.(png|jpe?g|webp|gif)(\?|#|$)/i.test(u) ? u : ""; }
function dvMaps(o) {
  if (!o) return [];
  if (o.is_transfer) return [["pick", "Pickup Map", o.pickup_location_id], ["drop", "Drop Map", o.delivery_location_id]].map(function (m) {
    var l = m[2] ? locById(m[2]) : null; return { k: m[0], label: m[1], url: dvMapImg(l && l.map_url), name: l ? l.name : "" }; })
    .filter(function (m) { return m.url; });
  var loc = !isExt(o) && o.customer_party_id ? locFor(o.customer_party_id) : null, u = dvMapImg(loc && loc.map_url);
  return u ? [{ k: "store", label: "Store Map", url: u, name: o.customer_name || "Store" }] : [];
}
/* Every map on file for a load's places, for the side window: each pickup and drop of an external load (every stop of a
   multi-stop route) or internal freight, and a bag order's store. Same full-screen viewer as the drivers' Store Map. */
function loadMapsAll(o) {
  if (!o) return [];
  var out = [], seen = {}, add = function (lid, label) {
    var l = lid ? locById(lid) : null, u = l ? dvMapImg(l.map_url) : "";
    if (u && !seen[lid]) { seen[lid] = 1; out.push({ id: lid, label: label, name: l.name || label }); }
  };
  if (!isExt(o) && !o.is_transfer) { var sl = o.customer_party_id ? locFor(o.customer_party_id) : null; if (sl) add(sl.id, "Store Map"); return out; }
  var stops = o.route_mode === "custom" ? orderStops(o.id) : null;
  if (stops && stops.length) {
    var np = 0, nd = 0, tp = stops.filter(function (x) { return x.stop_type === "pickup"; }).length, td = stops.length - tp;
    stops.forEach(function (x) { var isP = x.stop_type === "pickup", n = isP ? ++np : ++nd; add(x.location_id, (isP ? "Pickup" : "Drop") + ((isP ? tp : td) > 1 ? " " + n : "") + " Map"); });
  } else { add(o.pickup_location_id, "Pickup Map"); add(o.delivery_location_id, "Drop Map"); }
  return out;
}
function loadMapsHtml(o) {
  var ms = loadMapsAll(o);
  return ms.length ? '<div><div class="sec-h">Maps</div><div class="dw-maps">' + ms.map(function (m) {
    return '<button class="btn sm" data-smap-loc="' + m.id + '" data-smap-label="' + esc(m.label) + '" title="' + esc(m.name) + '">' + esc(m.label) + "</button>";
  }).join("") + "</div></div>" : "";
}
document.addEventListener("click", function (e) {
  var b = e.target.closest && e.target.closest("[data-smap-loc]"); if (!b) return;
  e.stopPropagation();
  var l = locById(b.getAttribute("data-smap-loc")), u = l ? dvMapImg(l.map_url) : "", label = b.getAttribute("data-smap-label") || "Map";
  if (!u || document.querySelector(".smap")) return;
  var el = document.createElement("div");
  el.className = "smap"; el.setAttribute("role", "dialog"); el.setAttribute("aria-label", label);
  el.innerHTML = '<div class="smap-top"><button class="btn" data-smap-close>Close</button>' +
    '<div class="smap-title"><b>' + esc(l.name || "") + "</b><span>" + esc(label) + "</span></div>" +
    '<a class="btn" href="' + esc(u) + '" target="_blank" rel="noopener">Open Full Size</a></div>' +
    '<div class="smap-body"><img src="' + esc(u) + '" alt="' + esc(label + " for " + (l.name || "")) + '"></div>';
  document.body.appendChild(el);
  document.body.style.overflow = "hidden";
}, true);
function dvStoreMapBtn(o) {
  return dvMaps(o).map(function (m) { return '<button class="btn sm" data-smap-dv="' + o.id + '" data-smap-k="' + m.k + '">' + m.label + "</button>"; }).join("");
}
function closeDvStoreMap() {
  var el = document.querySelector(".smap");
  if (el) { el.remove(); document.body.style.overflow = ""; }
}
document.addEventListener("click", function (e) {
  var b = e.target.closest && e.target.closest("[data-smap-dv]");
  if (b) {
    e.stopPropagation();
    var o = order(b.getAttribute("data-smap-dv")), k = b.getAttribute("data-smap-k") || "store";
    var m = dvMaps(o).filter(function (x) { return x.k === k; })[0];
    if (!m || document.querySelector(".smap")) return;
    var el = document.createElement("div");
    el.className = "smap"; el.setAttribute("role", "dialog"); el.setAttribute("aria-label", m.label);
    el.innerHTML = '<div class="smap-top"><button class="btn" data-smap-close>Close</button>' +
      '<div class="smap-title"><b>' + esc(m.name) + "</b><span>" + esc(m.label) + "</span></div>" +
      '<a class="btn" href="' + esc(m.url) + '" target="_blank" rel="noopener">Open Full Size</a></div>' +
      '<div class="smap-body"><img src="' + esc(m.url) + '" alt="' + esc(m.label + " for " + m.name) + '"></div>';
    document.body.appendChild(el);
    document.body.style.overflow = "hidden";
    return;
  }
  if (e.target.closest && e.target.closest("[data-smap-close]")) { e.stopPropagation(); closeDvStoreMap(); }
}, true);
document.addEventListener("keydown", function (e) { if (e.key === "Escape") closeDvStoreMap(); });
function dvNum(o, val) {
  return '<div class="dv-cell dv-num mono" data-oid="' + o.id + '" title="Open this load to edit">' + esc(val || "") + "</div>";
}
function dvSlotCellsHtml(key) {
  var v = CELLS[key], o = v && v.oid ? order(v.oid) : null, truck = truckById(key.split("|")[0]);
  var ch = dvChip(o, v, truck, key.split("|")[1]);
  var chipBody = ch.html ? '<div class="load-txt' + (ch.color ? "" : " unfilled") + '"' +
    (isHex(ch.color) ? ' style="background:' + ch.color + ";color:" + textOn(ch.color) + '"' : "") + ">" + ch.html +
    (o && o.is_transfer && dvMaps(o).length ? '<div class="chip-scan">' + dvStoreMapBtn(o) + "</div>" : "") +
    (o && !o.is_transfer ? '<div class="chip-scan">' + dvStoreMapBtn(o) + '<button class="btn sm dv-dead" tabindex="-1" title="Drivers use this on their own page">Scan POD</button>' +
      dvScanStatusHtml(o.id) + "</div>" : "") + "</div>" : "";
  if (cellIsOff(key)) {
    // one slot marked off: a striped row with OFF, the way the driver's own page shows it
    return '<div class="dv-cell dv-typed off-hatch" data-key="' + key + '"><div class="off-label">' + esc((v.text || "").trim() || "OFF") + "</div></div>" +
      '<div class="off-hatch"></div><div class="off-hatch"></div><div class="off-hatch"></div><div class="off-hatch"></div><div class="off-hatch"></div><div class="off-hatch"></div>';
  }
  if (!o) {
    // A typed or empty slot is edited right in the chip cell (click it), the
    // same text the Scheduler and Current Week edit.
    return '<div class="dv-cell dv-typed" data-key="' + key + '" title="Click to write a note">' + chipBody + "</div>" +
      "<div></div><div></div><div></div><div></div><div></div><div></div>";
  }
  var driverNoteInput = '<textarea class="dv-note" data-notekey="' + key + '" data-oid="' + o.id +
    '" placeholder="Note">' + esc(o.driver_note || "") + "</textarea>";
  // Exactly the driver's columns: Dispatch Notes is the order's note to the driver only (customer notes never go out),
  // and Driver Notes lists what the driver sent (they have no Add Note button any more).
  var dnotes = dvDriverNotesHtml(o.id);
  return '<div class="dv-cell" data-key="' + key + '" draggable="true" data-oid="' + o.id + '" data-from="' + key +
    '" style="cursor:grab">' + chipBody + "</div>" +
    // The numbers come from the load itself: click one to open the load's side
    // window, where they're edited (and reach drivers on the next push).
    dvNum(o, o.rexius_order_no) +
    '<div class="dv-cell">' + driverNoteInput + "</div>" +
    dvNum(o, isExt(o) ? o.po_number : "") +
    dvNum(o, isExt(o) ? o.delivery_number : "") +
    dvNum(o, isExt(o) ? o.broker_load_no : "") +
    '<div class="dv-cell">' + dnotes + "</div>";
}
/* Repaints one Driver Tabs slot in place after its data changes (drag-drop
   move, note save) — finds the slot's Load cell by data-key, then swaps it
   and its 6 known siblings (Notes/PO-PU#/Delivery#/Store Maps/Pickup/Drop,
   in that fixed order, D185) for freshly built ones. Returns false if the
   slot isn't currently on screen (a different truck tab is showing), so
   callers can fall back. */
function repaintDvSlot(key) {
  var loadEl = document.querySelector('.dv-cell[data-key="' + CSS.escape(key) + '"]');
  if (!loadEl) return false;
  var temp = document.createElement("div");
  temp.innerHTML = dvSlotCellsHtml(key);
  var newEls = [].slice.call(temp.children);
  var oldEls = [loadEl], cur = loadEl;
  for (var i = 1; i < newEls.length; i++) { cur = cur.nextElementSibling; if (!cur) return false; oldEls.push(cur); }
  oldEls.forEach(function (old, idx) { old.replaceWith(newEls[idx]); });
  return true;
}
/* Driver Tabs — an editable view onto a single driver's real Google Sheets
   tab (D137), column-for-column: DATE | {driver name} | NOTES | PO/PU# |
   DELIVERY# | STORE MAPS | PICKUP | DROP, matching push-driver-tabs' own
   B:I layout letter-for-letter (D185 — Nate: "whatever i edit inside of
   the driver tabs on the dash i can just directly push to the sheet and
   its perfect all of its in the same spots"; the view had drifted out of
   sync with D178–D183's column changes — PO#/Delivery# didn't exist here
   at all, and Pickup/Drop sat where PO#/Delivery# now live on the real
   sheet). The Load column renders the actual scheduler chip (D140 — was
   raw ported text before, which looked and read nothing like the same
   load's chip everywhere else in the app); Notes edits the order's
   driver_note, the one note that's actually pushed to the driver's Sheets
   tab (D140 — was the load's own notes field before, a third,
   since-retired note concept nobody could tell apart from the other two).
   PO/PU# and Delivery# edit the same `po_number`/`delivery_number` fields
   `_driver_week_payload` reads for columns E/F — external orders only,
   same gate the payload itself uses. Bypasses .pad (05-settings-nav-
   search.js) the same way Current Week does, so the header is pixel-
   identical between the two views. */
function vDriverView() {
  /* Truck picker (D116), not driver — one tab per truck (Fleet's sort_order),
     linked to the same entity the Scheduler and the real Google Sheets driver
     tabs use. Used to be keyed by DB.drivers: an unassigned truck (no current
     driver) got no tab at all, and the tab count silently drifted from the
     fleet's real size. DRIVER_VIEW now holds a truck id. */
  if (!DRIVER_VIEW && DB.trucks.length) DRIVER_VIEW = DB.trucks[0].id;
  // Same CW_START/CW_DAYS window Current Week shows and push-driver-tabs
  // pushes (D139) — Driver Tabs used to iterate its own hardcoded Monday+5
  // days, unrelated to what a push would actually send; editing a "day 6"
  // slot here that a 5-day push window would never touch, or not realizing
  // a push overwrites a totally different range than what's on screen, was
  // the real risk. #cw-start/#cw-days/data-cw-step already update these
  // globals from anywhere (07-events.js) — reusing the exact same ids here
  // means the two views' controls are the same control, not a synced copy.
  var dvT = DB.trucks.filter(function (x) { return x.id === DRIVER_VIEW; })[0];
  var h = toolbarHtml("Driver Tabs", {
    className: "cw-toolbar",
    context: "",
    primary: dvT ? '<button class="btn sm" type="button" data-pub-truck="' + dvT.id + '" title="Send just this driver\'s tab (and their Current Week column); everyone else keeps what they have">' +
      icon("sync") + "Publish " + esc(dFirst(dvT.driver_name) || "Truck " + dvT.number) + " Only</button>" : "",
    secondary: syncDatesBtnHtml()
  });
  h += '<div style="flex:1;min-height:0;overflow:auto;padding:10px 14px 14px">';
  // The same big tabs a driver sees on their page, one per truck.
  h += '<div class="driver-app dv-tabs-wrap"><nav class="db-tabs" role="tablist" aria-label="Driver tabs">' +
    DB.trucks.map(function (t) {
      return '<button class="sub-tab" role="tab" data-dvpick="' + t.id + '" aria-selected="' + (t.id === DRIVER_VIEW) + '">' +
        esc(dFirst(t.driver_name) || "Unassigned") + '<span class="trk">' + esc(t.number) + "</span></button>";
    }).join("") + "</nav></div>";
  var dvTruck = truckById(DRIVER_VIEW);
  // The same columns, in the same order, as a driver's own tab.
  h += '<div class="driver-app dv-embed"><div class="dv">' +
    '<div class="hd">' + esc((dvTruck && dFirst(dvTruck.driver_name)) || "Load") + '</div><div class="hd">Rexius Order #</div>' +
    '<div class="hd">Dispatch Notes</div><div class="hd">PO / PU #</div><div class="hd">Delivery #</div>' +
    '<div class="hd">Load #</div><div class="hd">Driver Notes</div>';
  if (!dvTruck) return h + "</div></div></div>";
  var dates = currentWeekDates();
  // Every slot renders (an empty slot is still a drop target), with a day bar
  // between days exactly like the driver's page.
  for (var i = 0; i < dates.length; i++) {
    var day = dates[i], ds = iso(day);
    h += '<div class="day-bar' + (ds === TODAY ? " today" : "") + '" id="d-' + ds + '"><span class="dwk">' + DOW[day.getUTCDay()] +
      '</span><span class="dnum">' + isoToMdy(ds) + "</span>" + (ds === TODAY ? '<span class="today-tag">Today</span>' : "") + "</div>";
    if (OFFDAYS[dvTruck.id + "|" + ds]) { h += '<div class="off-cell off-hatch"><div class="off-label">OFF</div></div>'; continue; }
    // 3 rows, or as many as the day has on the Scheduler (a 4th row shows here and on the driver's own page).
    for (var s = 1, nS = Math.max(3, DAYSLOT[ds] || 0); s <= nS; s++) h += dvSlotCellsHtml(cellKey(dvTruck.id, ds, s));
  }
  h += "</div></div></div>";
  return h;
}
/* External Orders (D33) — full parity with the legacy External Order
   Tracker's columns: Order #, Load #, Broker/Customer, PU/PO, Delivery #,
   Notes/Appointment info, Pickup Address, Delivery Address. Two ways in:
   drop a rate con (auto-detected) or "+ New Order" and type it by hand —
   every column here is inline-editable either way. Pickup/Delivery Address
   dropdown from the Pick/Drop List (D33, `DB.locations`, not tied to a
   party). No whole-row click-to-open (unlike before) — inline `<select>`s
   need real clicks of their own, so opening the drawer is now an explicit
   "Open" action instead of fighting event bubbling. */
/* D86: real lifecycle stages for the leftmost Stage column, replacing the old
   ad-hoc on-board/staged pills. Computed, not stored — mirrors how "on board"
   already worked via placement(); orders.stage (the order_stage enum) is left
   alone except for the existing cancelled<->ordered "No delivery" toggle.
   "Billed" reads the real orders.billed_date (the Billing page's own biller-
   queue toggle, D62/api_bill_order) — not a guess, the actual field Billing
   already uses to mean "left the queue".
   Internal: No delivery > Delivered > Scheduled > Staging (default).
   External: Billed > Delivered > Scheduled > Staging (default). */
function stagePill(o, on) {
  var label = "Staging", cls = "staging";
  if (o.stage === "cancelled") { label = "Cancelled"; cls = "bad"; }
  else if (o.kind === "external" && o.billed_date) { label = "Billed"; cls = "billed"; }
  else if (o.delivery_date) { label = "Delivered"; cls = "on"; }
  else if (on) { label = "Scheduled"; cls = "mid"; }
  return '<span class="tracker-state ' + cls + '"><span>' + label + "</span></span>";
}
/* The "Stage →" action only makes sense while an order is still in the
   default Staging bucket — hide it once scheduled/delivered/billed/
   cancelled or already sitting in the STAGED rail. */
function canStageOrder(o, on) {
  if (o.stage === "cancelled") return false;
  if (o.kind === "external" && o.billed_date) return false;
  if (o.delivery_date || on) return false;
  return STAGED.indexOf(o.id) < 0;
}
function canCancelOrder(o) {
  return o.stage !== "cancelled" && !o.delivery_date && !o.billed_date;
}
/* What can be deleted: internal freight, always. A bag order, unless it has an order number and is delivered.
   An external order, unless it is billed. Those that cannot be deleted stay on file under Delivered / Billed. */
function canDeleteOrder(o) {
  if (o.is_transfer) return true;
  if (o.kind === "internal") return !(o.rexius_order_no && o.delivery_date);
  return !o.billed_date;
}
function trackerOpenTh() {
  return '<th class="tracker-open-col"><span class="tracker-open-head" role="img" aria-label="Open order panel" title="Open order panel">' +
    icon("orderPanel") + "</span></th>";
}
function trackerOpenTd(o) {
  return '<td class="tracker-open-col"><button class="tracker-open" data-open="' + o.id +
    '" title="Open order panel" aria-label="Open order panel">' + icon("orderPanel") + "</button></td>";
}
/* Positive workflow actions live in the fixed joined control beside the
   dedicated Open column (D211). Cancel/Delete used to have their own
   far-right per-row buttons (destructiveOrderControls) plus a drawer-level
   Cancel (schedBar); both were retired in favor of the numbered-gutter
   multi-select's bulk Cancel/Delete (D159) — select one row and it's a
   single-order cancel/delete same as before, just through the toolbar
   instead of a per-row button. */
function stageControls(o, on, includeCopy) {
  var h = stagePill(o, on);
  if (includeCopy) h += '<button class="tracker-action tracker-copy" data-copy-order="' + o.id + '" title="' +
    (o.is_transfer ? "Same department and route, a fresh instance to fill in" :
      (o.kind === "internal" ? "Same customer and details, a fresh order to number" : "Same pick/drop, new rate from the broker")) +
    '">' + icon("copy") + "Copy</button>";
  // Stage/Restore owns the final segment so it can fold away without leaving
  // a reserved slot. Status and Copy never shift when that end segment goes.
  if (canStageOrder(o, on)) h += '<button class="tracker-action tracker-stage" data-stage="' + o.id + '">Stage &rarr;</button>';
  if (o.stage === "cancelled") h += '<button class="tracker-action tracker-stage" data-restore-order="' + o.id + '">Restore</button>';
  return '<div class="stage-actions">' + h + '</div>';
}
/* Keep the live external workflow above billed history, independent of dates.
   Within each bucket, Solomon order numbers are newest-first. A rate con can
   create an order before Solomon assigns its number, so numberless live rows
   stay at the very top where they cannot be overlooked. */
function externalOrderCompare(a, b) {
  var billed = Number(!!a.billed_date) - Number(!!b.billed_date);
  if (billed) return billed;

  var an = String(a.rexius_order_no || "").trim();
  var bn = String(b.rexius_order_no || "").trim();
  if (!an && bn) return a.billed_date ? 1 : -1;
  if (an && !bn) return b.billed_date ? -1 : 1;
  return bn.localeCompare(an, undefined, { numeric: true, sensitivity: "base" });
}
/* Collapsed "already handled" section on an order tracker (D232) — Nate:
   billed External Orders / delivered Internal Freight rows are done, he
   doesn't need them on screen day to day, only when he's actually looking
   for one ("once i search it i'll find it" — this only hides table rows,
   it never filters `orders()`/global search/drawer-open-by-id, so nothing
   about finding a specific order changes). Closed by default each render,
   in-memory only like GRIDSORT — no localStorage. Mirrors the
   History panel's day-header disclosure exactly (13-history.js, D135): one
   ▸ arrow that rotates via CSS on `[aria-expanded="true"]`, not a swapped
   glyph, same class-naming formula under a tracker-scoped prefix. */
var TRACKER_COLLAPSED_OPEN = {};
/* Click a column name to sort the page by it: the open orders and the Delivered / Billed list under them (each list sorted on
   its own). In-memory only, like GRIDSORT. One click (or a double-click) sorts ascending, another click flips it, and a third
   puts both lists back to their normal order. */
var TSORT = {};   // { "ext-billed": {key, dir} }
var TSORT_GROUP = { ext: "ext-billed", int: "int-delivered", xfer: "xfer-delivered" };
function tsortTh(grid, key, label, width, cls) {
  var s = TSORT[TSORT_GROUP[grid]], on = s && s.key === key;
  return '<th class="tsortable' + (cls ? " " + cls : "") + '" style="width:' + width + 'px" data-tsort="' + grid + "|" + key +
    '" title="Sort by this column (click again to flip it, a third time to clear)"' +
    (on ? ' aria-sort="' + (s.dir > 0 ? "ascending" : "descending") + '"' : "") + ">" + label +
    (on ? '<span class="tsort-arrow">' + (s.dir > 0 ? "&uarr;" : "&darr;") + "</span>" : "") + "</th>";
}
function tsortValue(o, key) {
  var loc = function (id) { var l = id ? locById(id) : null; return l ? l.name || "" : ""; };
  switch (key) {
    case "order": return o.rexius_order_no || "";
    case "load": return o.broker_load_no || "";
    case "broker": return o.broker_name || (o.broker_party_id && party(o.broker_party_id) ? party(o.broker_party_id).name : "") || "";
    case "po": return o.po_number || "";
    case "delnum": return o.delivery_number || "";
    case "rate": return o.external_rate == null || o.external_rate === "" ? null : Number(o.external_rate);
    case "notes": return o.notes || "";
    // checkbox columns: the first click puts the ticked ones on top
    case "tarp": return o.tarp ? 0 : 1;
    case "curtain": return o.curtain_van ? 0 : 1;
    case "backhaul": return o.backhaul ? 0 : 1;
    case "pickup": return loc(o.pickup_location_id);
    case "drop": return loc(o.delivery_location_id);
    case "ordered": return String(o.order_date || "").slice(0, 10);
    case "delivered": return String(o.delivery_date || "").slice(0, 10);
    case "docs": return docsFor(o.id).length;
    case "pal": return o.pallet_count == null ? null : +o.pallet_count;
    case "customer": return o.customer_name || (o.customer_party_id && party(o.customer_party_id) ? party(o.customer_party_id).name : "") || "";
    case "window": var l = o.customer_party_id ? locFor(o.customer_party_id) : null; return l ? (l.timing_window || "") + (l.is_umatilla ? "E" : "") : "";
    case "truck": return o.truck_number || "";
    case "miles": return o.miles == null ? null : +o.miles;
    case "freight": return o.internal_freight_amount == null ? null : +o.internal_freight_amount;
    case "dept": return o.transfer_department_name || "";
    case "ifno": var im = /^IF-(\d+)-(\d+)$/.exec(o.transfer_no || ""); return im ? +im[1] * 10000 + +im[2] : null;
  }
  return "";
}
function tsortRows(group, rows) {
  var s = TSORT[group]; if (!s) return rows;
  return rows.slice().sort(function (a, b) {
    var x = tsortValue(a, s.key), y = tsortValue(b, s.key);
    if (x === null || x === "") { if (y === null || y === "") return 0; return 1; }   // blanks always last
    if (y === null || y === "") return -1;
    return compareGridValues(x, y) * s.dir;
  });
}

/* Opening or closing a tracker group: the arrow turns and the rows fade, instead of the table snapping. */
function motionCollapse(btn, key, wasOpen) {
  var after = function (b) {
    var out = [], tr = b && b.closest("tr"), n = tr && tr.nextElementSibling;
    while (n && !n.classList.contains("tracker-collapse-row")) { out.push(n); n = n.nextElementSibling; }
    return out;
  };
  if (wasOpen) {
    btn.setAttribute("aria-expanded", "false");
    var rs = after(btn); rs.slice(0, 40).forEach(function (r) { r.classList.add("row-out"); });
    setTimeout(render, rs.length ? 140 : 0);
    return;
  }
  render();
  var nb = document.querySelector('[data-tracker-collapse="' + key + '"]');
  if (!nb) return;
  nb.setAttribute("aria-expanded", "false");
  after(nb).slice(0, 40).forEach(function (r, i) { r.style.animationDelay = Math.min(i, 10) * 14 + "ms"; r.classList.add("row-in"); });
  requestAnimationFrame(function () { requestAnimationFrame(function () { nb.setAttribute("aria-expanded", "true"); }); });
}
function trackerCollapseToggleRow(key, label, count, colspan) {
  var open = !!TRACKER_COLLAPSED_OPEN[key];
  return '<tr class="tracker-collapse-row"><td colspan="' + colspan + '">' +
    '<button class="tracker-collapse-hd" data-tracker-collapse="' + esc(key) + '" aria-expanded="' + open + '">' +
    '<span><span class="tracker-collapse-arrow">&darr;</span>' + esc(label) + '</span>' +
    '<span class="tracker-collapse-ct">' + count + '</span></button></td></tr>';
}
/* Paged rendering inside an expanded collapse group (D235) — Nate: "it lags
   the app when i scroll on the delivered or billed orders in the order
   trackers." External's Billed group alone is 1,000+ real rows; rendering
   all of them into the DOM the moment the group opens is the same class of
   problem D222 already fixed for the Scheduler (too many live DOM nodes =
   janky scroll/paint, independent of any actual re-render on scroll) — the
   fix here is the same idea at flat-list scale: render a bounded page,
   with a "Show more" row to pull in another page on demand, instead of
   paying for the whole group up front. Collapsing the group again clears
   the shown-count back to one page, so reopening it later doesn't
   silently show a stale, unbounded amount. */
var TRACKER_COLLAPSED_SHOWN = {};
var TRACKER_COLLAPSE_PAGE = 150;
function trackerCollapseMoreRow(key, shown, total, colspan) {
  var remaining = total - shown;
  if (remaining <= 0) return "";
  var next = Math.min(remaining, TRACKER_COLLAPSE_PAGE);
  return '<tr class="tracker-collapse-more-row"><td colspan="' + colspan + '">' +
    '<button class="tracker-collapse-more" data-tracker-collapse-more="' + esc(key) + '">Show ' + next +
    ' more (' + remaining + ' left)</button></td></tr>';
}
/* Renders up to a page of `rows` (continuing the numbered gutter from
   `startIndex`) via `rowFn`, followed by a Show-more row if there's more
   than one page — the one place this paging logic lives, called from each
   tracker's collapsed-group branch. */
function trackerCollapsedRowsHtml(key, rows, startIndex, rowFn, colspan) {
  var shown = Math.min(TRACKER_COLLAPSED_SHOWN[key] || TRACKER_COLLAPSE_PAGE, rows.length);
  var h = "";
  for (var i = 0; i < shown; i++) h += rowFn(rows[i], startIndex + i);
  return h + trackerCollapseMoreRow(key, shown, rows.length, colspan);
}
/* One External Orders row. `i` is the numbered-gutter row number — callers
   keep it continuous across the live/billed split so the gutter still
   reads as one sequence when the Billed group is expanded. */
function extOrderRowHtml(o, i, pm) {
  var nd = docsFor(o.id).length, on = pm[o.id], customRoute = o.route_mode === "custom";
  var routeStops = customRoute ? orderStops(o.id) : [];
  var firstPick = routeStops.filter(function (s) { return s.stop_type === "pickup"; })[0];
  var drops = routeStops.filter(function (s) { return s.stop_type === "delivery"; });
  var lastDrop = drops.length ? drops[drops.length - 1] : null;
  return '<tr data-roworder="' + o.id + '">' +
    trackerSelTd("ext", o.id, i + 1) +
    trackerOpenTd(o) +
    '<td class="order-actions-col"><div class="cell">' + stageControls(o, on, true) + "</div></td>" +
    '<td><div class="cell"><input class="cell-i n" data-oedit="' + o.id + '" data-field="rexius_order_no" value="' +
      esc(o.rexius_order_no || "") + '"></div></td>' +
    '<td><div class="cell"><input class="cell-i n" data-oedit="' + o.id + '" data-field="broker_load_no" value="' +
      esc(o.broker_load_no || "") + '"></div></td>' +
    '<td><div class="cell" style="padding:0">' +
      partyCombo(o.id, "broker_party_id", o.broker_party_id, "Search brokers") + "</div></td>" +
    '<td><div class="cell">' + (customRoute ? '<span class="n">' + esc((firstPick && firstPick.reference_number) || "") + '</span>' :
      '<input class="cell-i n" data-oedit="' + o.id + '" data-field="po_number" value="' + esc(o.po_number || "") + '">') + '</div></td>' +
    '<td><div class="cell">' + (customRoute ? '<span class="n">' + esc((lastDrop && lastDrop.reference_number) || "") + '</span>' :
      '<input class="cell-i n" data-oedit="' + o.id + '" data-field="delivery_number" value="' + esc(o.delivery_number || "") + '">') + '</div></td>' +
    '<td><div class="cell">' + rateInputHtml(o, "cell-i n") + '</div></td>' +
    '<td><div class="cell"><input class="cell-i" data-oedit="' + o.id + '" data-field="notes" value="' +
      esc(o.notes || "") + '"></div></td>' +
    '<td><div class="cell" style="text-align:center"><input type="checkbox" data-oedit="' + o.id +
      '" data-field="tarp"' + (o.tarp ? " checked" : "") + '></div></td>' +
    '<td><div class="cell" style="text-align:center"><input type="checkbox" data-oedit="' + o.id +
      '" data-field="curtain_van"' + (o.curtain_van ? " checked" : "") + '></div></td>' +
    '<td><div class="cell" style="text-align:center"><input type="checkbox" data-oedit="' + o.id +
      '" data-field="backhaul"' + (o.backhaul ? " checked" : "") + '></div></td>' +
    '<td><div class="cell">' + (customRoute ? '<button class="route-cell" data-route-edit="' + o.id + '">' +
      esc(routeStopLabel(firstPick)) + '<small>' + esc(routeCompactLabel(o)) + '</small></button>' :
      locCombo(o.id, "pickup_location_id", o.pickup_location_id, null)) + "</div></td>" +
    '<td><div class="cell">' + (customRoute ? '<button class="route-cell" data-route-edit="' + o.id + '">' +
      esc(routeStopLabel(lastDrop)) + '<small>Open full route</small></button>' :
      locCombo(o.id, "delivery_location_id", o.delivery_location_id, null)) + "</div></td>" +
    dateOeditCell(o.id, "order_date", o.order_date && String(o.order_date).slice(0, 10)) +
    dateOeditCell(o.id, "delivery_date", o.delivery_date && String(o.delivery_date).slice(0, 10)) +
    '<td><div class="cell n">' + nd + "</div></td></tr>";
}
var EXT_TRACKER_COLS = 18;  // keep in sync with vOrders' <thead> — colspan for the Billed toggle row
function vOrders(kind) {
  var pm = placement();
  var rows = orders().filter(function (o) {
    return o.kind === "external" && !o.is_transfer && !isHistorical(o) && externalOrderInYear(o, YEAR);
  }).sort(externalOrderCompare);
  var liveRows = rows.filter(function (o) { return !o.billed_date; });
  var billedRows = rows.filter(function (o) { return o.billed_date; });
  if (!OCR_WORKER && !OCR_WARMED) {   // load the PDF reader and OCR engine now so the first rate con doesn't wait for them
    OCR_WARMED = true;
    setTimeout(function () { loadVendor("pdfjs").catch(function () {}); getOcrWorker().catch(function () {}); }, 1500);
  }
  var h = toolbarHtml("External Orders", {
    className: "orders-toolbar", context: yearPicker(),
    secondary: syncDatesBtnHtml() + trackerBulkButtonsHtml("ext"),
    primary: '<button class="btn pri sm orders-primary-btn" id="new-order">New Order</button>'
  });
  h += '<div class="drop" id="rc-drop" style="margin:8px 14px 10px"><b>Drop a rate con here</b> or click for a new external order</div>';
  h += '<div class="grid-wrap tracker-scroll"><table class="data order-tracker external-tracker" style="width:2228px"><thead><tr>' +
    trackerSelTh("ext") +
    trackerOpenTh() +
    '<th class="order-actions-col" style="width:220px">Status / Stage</th>' +
    tsortTh("ext", "order", "Order #", 120) + tsortTh("ext", "load", "Load #", 96) +
    tsortTh("ext", "broker", "Broker / Customer", 190) + tsortTh("ext", "po", "PO / PU #", 100) +
    tsortTh("ext", "delnum", "Delivery #", 100) + tsortTh("ext", "rate", "Rate", 100) + tsortTh("ext", "notes", "Private notes", 200) +
    tsortTh("ext", "tarp", "Tarp", 56) + tsortTh("ext", "curtain", "Curtain Van", 96) + tsortTh("ext", "backhaul", "Backhaul", 84) +
    tsortTh("ext", "pickup", "Pickup", 180) + tsortTh("ext", "drop", "Drop", 180) +
    tsortTh("ext", "ordered", "Ordered", 112) + tsortTh("ext", "delivered", "Delivered", 112) +
    tsortTh("ext", "docs", "Docs", 64) +
    "</tr></thead><tbody>";
  tsortRows("ext-billed", liveRows).forEach(function (o, i) { h += extOrderRowHtml(o, i, pm); });
  if (billedRows.length) {
    h += trackerCollapseToggleRow("ext-billed", "Billed", billedRows.length, EXT_TRACKER_COLS);
    if (TRACKER_COLLAPSED_OPEN["ext-billed"])
      h += trackerCollapsedRowsHtml("ext-billed", tsortRows("ext-billed", billedRows), liveRows.length,
        function (o, i) { return extOrderRowHtml(o, i, pm); }, EXT_TRACKER_COLS);
  }
  return h + "</tbody></table></div>";
}
/* Internal Order Tracker (D30/D31/D217) — month-grouped, matching the legacy
   sheet's JAN–JUL / OFF SZN blocks. Bag Order numbers are generated from the
   current workspace pattern and remain type-overable. External numbers are
   entered by hand when the order is built in Solomon (D21).
   Customer here is a dropdown against Bagger Customers since every internal
   order matches one. */
/* Order-tracker Ordered/Delivered date cell (D152) — every date field in
   the app is a smart date input now, not just Reports/Current Week.
   Saves through the existing generic data-oedit change handler
   (07-events.js), which already knows to read data-last-iso for a
   smart-date field instead of .value. */
function dateOeditCell(oid, field, isoVal, disabled) {
  return '<td><div class="cell"><input class="cell-i n" type="text" inputmode="numeric" placeholder="MM/DD/YYYY"' +
    ' data-smartdate data-oedit="' + oid + '" data-field="' + field + '" data-last-iso="' + esc(isoVal || "") +
    '" value="' + esc(isoToMdy(isoVal)) + '"' + (disabled ? " disabled" : "") + "></div></td>";
}
/* Truck display on Bag Orders/Internal Freight (D239) — plain read-only
   text, not another data-oedit field: it's sourced from orders.truck_id,
   stamped by "Sync Delivery Dates" from whichever load the order last
   scheduled onto, so a manual override here would misrepresent which
   truck actually ran it. Sits directly before Miles per Nate's ask
   ("keep miles and $ next to each other but we need truck"). */
function truckCell(o) {
  return '<td><div class="cell n">' + esc(o.truck_number || "") + "</div></td>";
}
/* Miles / Transfer-$ cells on Internal Orders (D48) — live on the order
   itself (D103), editable the moment the order exists, no staging required.
   Miles pre-fill from Motive once a load exists; an "adj" badge + reset (↺)
   appear once typed over. Both save via api_freight by order id. */
function milesCell(o) {
  return '<td data-frcell="1"><div class="cell freight-cell">' +
    '<input class="cell-i n" type="number" step="0.1" data-frorder="' + o.id + '" data-frfield="miles" value="' +
      (o.miles == null ? "" : o.miles) + '">' +
    (o.miles_adjusted
      ? '<span class="pill mid" title="Typed over">adj</span>' +
        '<button class="btn sm" data-frreset="' + o.id + '" title="Reset to ELD miles">&#8635;</button>'
      : (o.motive_miles != null ? '<span class="pill on" title="From the ELD">ELD</span>' : "")) +
    "</div></td>";
}
function freightCell(o) {
  if (!TRF.loaded && !TRF.loading) trfLoad();
  var tb = TRF.amt[o.id];
  return '<td data-frcell="1"><div class="cell freight-cell"><input class="cell-i n" data-frorder="' + o.id +
    '" data-frfield="freight_amount" value="' + (o.internal_freight_amount == null ? "" : o.internal_freight_amount) +
    '">' + (tb ? '<span class="pill on trf-pill" title="Transferred ' + esc(trfMoney(tb.amount)) + (tb.batch_no ? " in batch " + esc(tb.batch_no) : "") + '">' + (tb.batch_no ? "#" + esc(tb.batch_no) : "Sent") + "</span>" : "") + "</div></td>";
}
// The drawer's line under Miles / Transfer $: which transfer this order went out in.
function trfStatusHtml(oid) {
  if (!TRF.loaded && !TRF.loading) trfLoad();
  var tb = TRF.amt[oid]; if (!tb) return "";
  return '<label>Transferred</label><span class="trf-stamp">' + (tb.batch_no ? "Batch " + esc(tb.batch_no) + " · " : "") + trfMoney(tb.amount) + (TRF.adj[oid] ? " (" + trfSigned(TRF.adj[oid]) + " since)" : "") + "</span>";
}
/* Swaps just one Miles/Transfer-$ <td> in place after a save (D186) — a
   full reload() there used to scroll the whole tracker back to the top
   every time (Nate, live: typing a mileage number reset the view back to
   the front of the table), the same class of bug D84/D122/D128 fixed for
   other order-tracker/drawer fields. Returns false if the cell isn't
   currently on screen (a different month/year is showing). */
function repaintFreightCell(oid, field) {
  var o = order(oid); if (!o) return false;
  var inp = document.querySelector('input[data-frorder="' + CSS.escape(oid) + '"][data-frfield="' + field + '"]');
  var td = inp && inp.closest("td");
  if (!td) return false;
  td.outerHTML = field === "miles" ? milesCell(o) : freightCell(o);
  return true;
}
/* Bag Orders' order # is type-overable (D156), same as External's
   rexius_order_no — so the grid must live-resort as a number is edited
   (Nate: "auto sort by the order number so its always sorted and live
   updated as i edit order numbers"). A full render() on every blur would
   rebuild the row the user just tabbed INTO and break tab-through (the same
   D84 bug fixed for the broker/customer combos) — so this moves just the
   one <tr> DOM node to its new sorted position instead of rebuilding the
   table. If the edited number no longer belongs in the currently viewed
   year, there's no lightweight repositioning possible — fall back to a
   full render(). Newest-to-oldest, same numeric compare as
   externalOrderCompare (D233 dropped the monthly breakout — flat,
   year-scoped, delivered orders collapsed the same way as External's
   Billed group). A number edit never itself changes delivery_date, so the
   row stays within whichever bucket (live/delivered) it was already in —
   reposition only within that bucket, anchored on the collapse toggle row
   (if the row is moving to the end of the live bucket) or the tbody's own
   end otherwise. If the row isn't in the DOM at all (its bucket is
   currently collapsed), there's nothing to reposition — no-op. */
function bagOrderCompare(a, b) {
  var an = String(a.rexius_order_no || "").trim();
  var bn = String(b.rexius_order_no || "").trim();
  if (!an && bn) return -1;
  if (an && !bn) return 1;
  return bn.localeCompare(an, undefined, { numeric: true, sensitivity: "base" });
}
function resortInternalTrackerRow(oid) {
  var tbody = document.querySelector("table.internal-tracker tbody");
  if (!tbody) return;
  var tr = tbody.querySelector('tr[data-roworder="' + oid + '"]');
  var o = order(oid);
  if (!tr || !o) return;
  var yy = String(YEAR).slice(2);
  if (o.kind !== "internal" || !internalOrderInYear(o, yy)) { render(); return; }
  var bucket = orders().filter(function (x) {
    return x.kind === "internal" && internalOrderInYear(x, yy) && !!x.delivery_date === !!o.delivery_date;
  }).sort(bagOrderCompare);
  var idx = bucket.indexOf(o);
  var hasNextInBucket = idx >= 0 && idx + 1 < bucket.length;
  var nextInBucket = hasNextInBucket ? tbody.querySelector('tr[data-roworder="' + bucket[idx + 1].id + '"]') : null;
  // A real next bucket-mate exists but isn't rendered (D235 paging — it's
  // past the currently shown page of a collapsed group) — no reliable local
  // anchor to reposition against, fall back to a full render() rather than
  // guessing a spot.
  if (hasNextInBucket && !nextInBucket) { render(); return; }
  var anchor = nextInBucket || (!o.delivery_date ? tbody.querySelector(".tracker-collapse-row") : null);
  if (anchor) tbody.insertBefore(tr, anchor); else tbody.appendChild(tr);
  // The numbered gutter (D159) is just a positional index, not a stable id —
  // renumber it after the move so it doesn't go stale until a real render().
  [].forEach.call(tbody.querySelectorAll(".rowgut"), function (td, i) { td.textContent = i + 1; });
}
/* One Bag Orders row (D233, same split as ext/xfer — extOrderRowHtml /
   xferOrderRowHtml just above). */
function bagOrderRowHtml(o, i, pm) {
  var dead = o.stage === "cancelled";
  var loc = o.customer_party_id ? locFor(o.customer_party_id) : null;
  // EAST is is_umatilla (D36), not a timing_window value (D82).
  var winKey = null;
  if (loc) {
    if (loc.timing_window === "early") winKey = loc.is_umatilla ? "earlyE" : "early";
    else if (loc.timing_window) winKey = loc.is_umatilla ? "anytimeE" : "anytime";
    else if (loc.is_umatilla) winKey = "anytimeE";
  }
  var win = winKey ? WIN[winKey] : null;
  var on = pm[o.id];
  return '<tr class="' + (dead ? "row-dead" : "") + '" data-roworder="' + o.id + '">' +
    trackerSelTd("int", o.id, i + 1) +
    trackerOpenTd(o) +
    '<td class="order-actions-col"><div class="cell">' + stageControls(o, on, true) + "</div></td>" +
    '<td><div class="cell"><input class="cell-i n" data-oedit="' + o.id + '" data-field="rexius_order_no" value="' +
      esc(o.rexius_order_no || "") + '"' + (dead ? " disabled" : "") + '></div></td>' +
    '<td><div class="cell"><input class="cell-i n" type="number" min="0" data-oedit="' + o.id +
      '" data-field="pallet_count" value="' + (o.pallet_count == null ? "" : o.pallet_count) + '"' +
      (dead ? " disabled" : "") + "></div></td>" +
    '<td><div class="cell" style="padding:0">' +
      partyCombo(o.id, "customer_party_id", o.customer_party_id, "Search customers", dead) + "</div></td>" +
    '<td><div class="cell">' + (win ? '<span class="flag w" style="--fc:' + win.c + '">' + esc(win.t) +
      "</span>" : "") + "</div></td>" +
    dateOeditCell(o.id, "order_date", o.order_date && String(o.order_date).slice(0, 10), dead) +
    dateOeditCell(o.id, "delivery_date", o.delivery_date && String(o.delivery_date).slice(0, 10), dead) +
    '<td><div class="cell"><input class="cell-i" data-oedit="' + o.id + '" data-field="notes" value="' +
      esc(o.notes || "") + '"' + (dead ? " disabled" : "") + "></div></td>" +
    truckCell(o) + milesCell(o) + freightCell(o) + "</tr>";
}
var INT_TRACKER_COLS = 13;  // keep in sync with vInternal's <thead> — colspan for the Delivered toggle row
function vInternal() {
  var pm = placement();
  var yy = String(YEAR).slice(2);
  var rows = orders().filter(function (o) {
    return o.kind === "internal" && internalOrderInYear(o, yy);
  }).sort(bagOrderCompare);
  var liveRows = rows.filter(function (o) { return !o.delivery_date; });
  var deliveredRows = rows.filter(function (o) { return o.delivery_date; });

  var h = toolbarHtml("Bag Orders", {
    className: "orders-toolbar", context: yearPicker(),
    secondary: syncDatesBtnHtml() + '<button class="btn sm" id="int-add" title="Add a bag order (the next free number is filled in)">Add One Order</button>' + trackerBulkButtonsHtml("int"),
    primary: '<button class="btn pri sm orders-primary-btn" id="int-bulk">Add Orders</button>'
  });

  h += '<div class="grid-wrap tracker-scroll"><table class="data order-tracker internal-tracker" style="width:1606px"><thead><tr>' +
    trackerSelTh("int") +
    trackerOpenTh() +
    '<th class="order-actions-col" style="width:220px">Status / Stage</th>' +
    tsortTh("int", "order", "Order #", 130) + tsortTh("int", "pal", "PAL", 64) +
    tsortTh("int", "customer", esc(fieldLabel("bagger", "name", "Customer")), 220) +
    tsortTh("int", "window", esc(fieldLabel("bagger", "category_id", "Time Window")), 100) +
    tsortTh("int", "ordered", "Ordered", 112) + tsortTh("int", "delivered", "Delivered", 112) +
    tsortTh("int", "notes", "Notes", 240) + tsortTh("int", "truck", "Truck", 80) + tsortTh("int", "miles", "Miles", 150) +
    tsortTh("int", "freight", "Transfer $", 100) + '</tr></thead><tbody>';

  tsortRows("int-delivered", liveRows).forEach(function (o, i) { h += bagOrderRowHtml(o, i, pm); });
  if (deliveredRows.length) {
    h += trackerCollapseToggleRow("int-delivered", "Delivered", deliveredRows.length, INT_TRACKER_COLS);
    if (TRACKER_COLLAPSED_OPEN["int-delivered"])
      h += trackerCollapsedRowsHtml("int-delivered", tsortRows("int-delivered", deliveredRows), liveRows.length,
        function (o, i) { return bagOrderRowHtml(o, i, pm); }, INT_TRACKER_COLS);
  }
  h += "</tbody></table></div>";
  return h;
}
/* Internal Freight tracker (D127) — dept-to-dept mileage/$ transfers with no
   customer at all (e.g. "Bag Plant to Umatilla Yard"). Stays kind='external'
   under the hood (is_transfer=true) so scheduling/chip placement need no
   changes, but is its own tracker: no broker/PO/documents fields, just a
   department, a route note, an optional Pickup and Drop from the Pick/Drop
   List (their maps show on the driver's chip), and the same actual-miles + $
   transfer figure Bag Orders already have (milesCell/freightCell, D103).
   Flat and date-sorted like External Orders — no month-block reservation,
   since transfers are never Solomon-numbered (never invoiced). */
/* One Internal Freight row (D232, split out of vInternalFreight the same
   way extOrderRowHtml was — see that comment for `i`). */
function xferOrderRowHtml(o, i, pm) {
  var on = (pm || placement())[o.id];
  return '<tr data-roworder="' + o.id + '">' +
    trackerSelTd("xfer", o.id, i + 1) +
    trackerOpenTd(o) +
    '<td class="order-actions-col"><div class="cell">' + stageControls(o, on, true) + "</div></td>" +
    '<td><div class="cell n if-no" title="Set automatically, can\'t be changed">' + esc(o.transfer_no || "") + "</div></td>" +
    '<td><div class="cell"><input class="cell-i" data-oedit="' + o.id + '" data-field="notes" value="' +
      esc(o.notes || "") + '"></div></td>' +
    '<td><div class="cell"><select class="cell-i" data-oedit="' + o.id + '" data-field="transfer_department_id">' +
      '<option value="">— pick department —</option>' +
      departmentsForPicker(o.transfer_department_id).map(function (dpt) {
        return '<option value="' + dpt.id + '"' + (dpt.id === o.transfer_department_id ? " selected" : "") + ">" +
          esc(dpt.name) + "</option>";
      }).join("") + "</select></div></td>" +
    '<td><div class="cell">' + locCombo(o.id, "pickup_location_id", o.pickup_location_id, null) + "</div></td>" +
    '<td><div class="cell">' + locCombo(o.id, "delivery_location_id", o.delivery_location_id, null) + "</div></td>" +
    dateOeditCell(o.id, "order_date", o.order_date && String(o.order_date).slice(0, 10)) +
    dateOeditCell(o.id, "delivery_date", o.delivery_date && String(o.delivery_date).slice(0, 10)) +
    truckCell(o) + milesCell(o) + freightCell(o) + "</tr>";
}
var XFER_TRACKER_COLS = 13;  // keep in sync with vInternalFreight's <thead> — colspan for the Delivered toggle row
function vInternalFreight() {
  /* Transfers are never treated as "2025 historical" (D221 continued,
     2026-09-12) — that read-only-history concept is for the old bag/external
     import backlog; this tracker always shows a transfer under its real
     delivered-date year via the ordinary Year picker, no separate season
     concept (Nate: the year picker already does that job). */
  var rows = orders().filter(function (o) {
    return o.is_transfer && externalOrderInYear(o, YEAR);
  }).sort(function (a, b) { return String(b.order_date || "").localeCompare(String(a.order_date || "")); });
  // Transfers are never billed (no solomon #, no customer/broker, ever —
  // orders_transfer_shape) so "handled" here reads delivery_date instead of
  // billed_date, unlike External Orders' Billed group (Nate: "same with
  // internal freight if its delivered collapse it").
  var liveRows = rows.filter(function (o) { return !o.delivery_date; });
  var deliveredRows = rows.filter(function (o) { return o.delivery_date; });
  var depts = departmentsForPicker(null);
  var h = toolbarHtml("Internal Freight", {
    className: "orders-toolbar", context: yearPicker(),
    secondary: syncDatesBtnHtml() + '<button class="btn sm" id="xfer-add" title="Add one internal freight load">Add One Order</button>' + trackerBulkButtonsHtml("xfer"),
    primary: '<button class="btn pri sm orders-primary-btn" id="xfer-bulk">Add Orders</button>'
  });
  h += '<div class="grid-wrap tracker-scroll"><table class="data order-tracker" style="width:1916px"><thead><tr>' +
    trackerSelTh("xfer") +
    trackerOpenTh() +
    '<th class="order-actions-col" style="width:220px">Status / Stage</th>' +
    tsortTh("xfer", "ifno", "IF #", 96) + tsortTh("xfer", "notes", "Load Info", 300) + tsortTh("xfer", "dept", "Department", 200) +
    tsortTh("xfer", "pickup", "Pickup", 180) + tsortTh("xfer", "drop", "Drop", 180) +
    tsortTh("xfer", "ordered", "Ordered", 112) + tsortTh("xfer", "delivered", "Delivered", 112) +
    tsortTh("xfer", "truck", "Truck", 80) + tsortTh("xfer", "miles", "Miles", 150) +
    tsortTh("xfer", "freight", "Transfer $", 100) + '</tr></thead><tbody>';
  var pm = placement();          // worked out once for the whole table, not once per row
  tsortRows("xfer-delivered", liveRows).forEach(function (o, i) { h += xferOrderRowHtml(o, i, pm); });
  if (deliveredRows.length) {
    h += trackerCollapseToggleRow("xfer-delivered", "Delivered", deliveredRows.length, XFER_TRACKER_COLS);
    if (TRACKER_COLLAPSED_OPEN["xfer-delivered"])
      h += trackerCollapsedRowsHtml("xfer-delivered", tsortRows("xfer-delivered", deliveredRows), liveRows.length,
        function (o, i) { return xferOrderRowHtml(o, i, pm); }, XFER_TRACKER_COLS);
  }
  h += "</tbody></table></div>";
  if (!depts.length)
    h += '<div class="note-bar" style="margin-top:8px">No departments yet — add one from Database → Departments.</div>';
  return h;
}
/* Billing: documents on the left that still need a load, loads waiting to bill on the right. An invoice that fits a load
   comes with a suggestion to confirm; anything else can be dragged onto the right load, or picked from the list. */
function billDocCardHtml(d, exts) {
  var ef = d.extracted_fields || {}, type = (d.doc_type || "other").replace("_", " ");
  var sug = (ef.suggested || []).filter(function (c) { var o = order(c.order_id); return o && !o.billed_date; });
  var title = d.doc_type === "invoice" && ef.invoiceNum ? "Invoice #" + ef.invoiceNum : (d.original_filename || "(file)");
  var h = '<div class="bill-doc" draggable="true" data-dragdoc="' + d.id + '" title="Drag onto a load in the Billing Queue">' +
    '<div class="bill-doc-hd"><span class="pill">' + esc(type) + "</span><b>" + esc(title) + "</b>" +
    '<span class="bill-doc-acts"><a class="btn sm" href="#" data-filepath="' + esc(d.storage_path) + '" data-filename="' + esc(d.original_filename || "") + '" data-filemode="open">Open</a>' +
    '<button class="btn sm del" data-delete-doc="' + d.id + '">Delete</button></span></div>';
  if (sug.length) {
    var top = sug[0], o = order(top.order_id), strong = top.score >= 9;
    h += '<div class="bill-sug"><span class="af ' + (strong ? "af-ok" : "af-check") + '">' + (strong ? "Likely" : "Possible") + "</span>" +
      "<b>" + esc(orderLabel(o)) + "</b>" + (top.why.length ? '<span class="bill-why">' + esc(top.why.join(" · ")) + "</span>" : "") +
      '<button class="btn sm" data-confirm-doc="' + d.id + "|" + o.id + '">Confirm</button></div>';
    sug.slice(1).forEach(function (c) {
      var o2 = order(c.order_id);
      h += '<div class="bill-sug alt"><span class="bill-why">Or</span><b>' + esc(orderLabel(o2)) + "</b>" +
        (c.why.length ? '<span class="bill-why">' + esc(c.why.join(" · ")) + "</span>" : "") +
        '<button class="btn sm" data-confirm-doc="' + d.id + "|" + o2.id + '">Use This</button></div>';
    });
  } else if (d.doc_type === "invoice") {
    h += '<div class="bill-sug none"><span class="bill-why">' + (ef.read_order_no ? "Order # " + esc(ef.read_order_no) + " is not on any load. " : "") + "No load fits yet. Drag it onto one, or pick below.</span></div>";
  }
  h += '<select class="cell-i" data-attach-doc="' + d.id + '"><option value="">Attach to a load…</option>' +
    exts.map(function (o) { return '<option value="' + o.id + '">' + esc(orderLabel(o)) + "</option>"; }).join("") + "</select></div>";
  return h;
}
// The RC / POD / INV dashes: filled when that paperwork is on file. Same in the Billing queue and the order side window.
function paperworkBars(have) {
  return [["rate_con", "RC"], ["pod", "POD"], ["invoice", "INV"]].map(function (t) {
    return '<span class="' + (have[t[0]] ? "y" : "") + '" title="' + (have[t[0]] ? "On file" : "Missing") + '"><em>' + t[1] + "</em><b></b></span>";
  }).join("");
}
function vBilling() {
  var queue = orders().filter(function (o) { return isExt(o) && !o.is_transfer && !o.billed_date && o.stage !== "cancelled" && !isHistorical(o); });
  var haveOf = function (o) { var have = {}; docsFor(o.id).forEach(function (d) { have[d.doc_type] = d; }); return have; };
  var readyN = queue.filter(function (o) { var hv = haveOf(o); return hv.pod && hv.invoice; }).length;
  var shown = queue;   // always everything: no filter
  var h = toolbarHtml("Billing", {
    secondary: '<button class="btn sm" id="bill-done-sel" title="Mark every ticked load billed">Mark Billed (' + GROUP.length + ")</button>" +
      '<button class="btn sm" id="bill-dl-sel">Download Selected (' + GROUP.length + ")</button>",
    primary: '<button class="btn pri sm" id="bill-combine-sel">Combine Into One PDF (' + GROUP.length + ")</button>"
  });
  h += '<div class="grid-wrap bill-page">';
  h += '<div class="bill-drops"><div class="drop" id="batch-drop"><b>Drop a Rexius invoice batch here</b> or click to choose</div>' +
    '<div class="drop" id="loose-drop"><b>Drop a POD or loose document here</b> or click to choose</div></div>';
  if (BATCH_REVIEW) h += '<div class="bill-progress"><span class="spin" aria-hidden="true"></span>Reading invoice ' + Math.min(BATCH_REVIEW.done + 1, BATCH_REVIEW.total) + " of " + BATCH_REVIEW.total + " from " + esc(BATCH_REVIEW.name) + "</div>";

  var unmatched = DB.documents.filter(function (d) {
    return d.matched_by === "unmatched" && !d.order_id && !d.load_id && !d.load_stop_id;
  });
  var exts = orders().filter(function (o) { return isExt(o) && !o.is_transfer && !isHistorical(o); });
  var tm = '<section class="bill-col"><div class="sec-h">To Match <span class="ct">' + unmatched.length + "</span></div>";
  tm += unmatched.length ? '<div class="bill-docs">' + unmatched.map(function (d) { return billDocCardHtml(d, exts); }).join("") + "</div>"
    : emptyStateHtml("Nothing unmatched right now");
  tm += "</section>";
  h += '<div class="bill-board"><section class="bill-col"><div class="sec-h">Billing Queue <span class="ct">' + queue.length + "</span>" +
    (readyN ? '<span class="bill-ready">' + readyN + " ready</span>" : "") + "</div>";
  h += '<div class="grid-wrap"><table class="data order-tracker billing-tracker"><thead><tr>' +
    '<th style="width:36px"></th>' + trackerOpenTh() +
    '<th style="width:124px">Order #</th><th>Broker / Customer</th><th style="width:128px">Paperwork</th>' +
    '<th style="width:150px">Invoice #</th><th style="width:184px"></th></tr></thead><tbody>';
  shown.forEach(function (o) {
    var have = haveOf(o), ready = have.pod && have.invoice;
    var bars = paperworkBars(have);
    var inv = have.invoice, ief = inv && inv.extracted_fields || {};
    var invCell = !inv ? "—" :
      (ief.invoiceNum ? "#" + esc(ief.invoiceNum) : "On file") +
      (inv.matched_by && inv.matched_by !== "manual" ? '<span class="auto-tag" title="Matched by the invoice reader">Auto</span>' : "") +
      '<button class="bill-x" data-unmatch-doc="' + inv.id + '" title="Not this load: send the invoice back to To Match" aria-label="Unmatch invoice">&times;</button>';
    h += '<tr class="bill-row ' + (ready ? "bill-ready" : "bill-wait") + '" data-bill="' + o.id + '" data-roworder="' + o.id + '">' +
      '<td><div class="cell"><input type="checkbox" data-group="' + o.id + '"' + (GROUP.indexOf(o.id) >= 0 ? " checked" : "") + "></div></td>" +
      trackerOpenTd(o) +
      '<td><div class="cell n">' + esc(o.rexius_order_no || "—") + "</div></td>" +
      '<td><div class="cell bill-name" title="' + esc(buildChip(o).title) + '">' + esc(buildChip(o).title) + "</div></td>" +
      '<td><div class="cell"><div class="bill-pw" role="img" aria-label="' + (ready ? "POD and invoice on file" : "Paperwork missing") + '">' + bars + "</div></div></td>" +
      '<td><div class="cell bill-invcell n">' + invCell + "</div></td>" +
      '<td><div class="cell" style="display:flex;gap:4px"><button class="btn sm" data-bill-dl="' + o.id + '"' + (packageDocs(o.id).length ? "" : " disabled") + ">Download</button>" +
      '<button class="btn sm" data-bill-done="' + o.id + '">Mark Billed</button></div></td></tr>';
  });
  h += "</tbody></table></div></section>" + tm + "</div></div>";
  return h;
}
/* ── Metadata-driven Database grids (D85) ─────────────────────────────────────
   The four built-in databases are now described by `entities`/`fields` metadata
   and rendered by ONE generic renderer, so columns can be renamed/reordered/
   resized/retyped and conditional-formatted like a spreadsheet — while keeping
   their real backing tables and special cells (designation, equipment, driver,
   color). Custom columns still ride the grid_columns machinery (customTh/Td). */
function entityBySlug(slug) { return (DB.entities || []).filter(function (e) { return e.slug === slug; })[0]; }
function entityById(id) { return (DB.entities || []).filter(function (e) { return e.id === id; })[0]; }
/* Custom entities (D85 Phase 2) have no slug — addressed as "custom:<id>" in
   SUB/data-sub, same convention as sheets' "sheet:<id>". */
function entityByKey(key) {
  if (!key) return null;
  return key.indexOf("custom:") === 0 ? entityById(key.slice(7)) : entityBySlug(key);
}
function entityKey(ent) { return ent.slug || ("custom:" + ent.id); }
/* External Customers keeps the legacy grid key "external" for custom-column
   and row-selection APIs, but its stable metadata slug is "brokers". */
function entityForGrid(key) { return entityByKey(key === "external" ? "brokers" : key); }
function fieldBySlugKey(slug, key) {
  var ent = entityBySlug(slug);
  if (!ent) return null;
  return (DB.fields || []).filter(function (x) { return x.entity_id === ent.id && x.key === key; })[0] || null;
}
/* D85 Phase 3: lets UI outside the Database grid (drawer, etc.) show a field's
   current admin-set label instead of a hardcoded string, so a rename in
   Database → <entity> propagates everywhere that field is shown. Falls back
   to the literal if the entity/field isn't in metadata (defensive — can't
   blank a label). */
function fieldLabel(slug, key, fallback) {
  var f = fieldBySlugKey(slug, key);
  return f ? f.label : fallback;
}
function fieldsVisible(ent) {
  return (DB.fields || []).filter(function (f) { return f.entity_id === ent.id && !f.hidden; })
    .sort(function (a, b) { return a.sort_order - b.sort_order; });
}
/* The custom-column / selection "grid" key (external ≠ its slug 'brokers'). */
function gridKey(slug) { return slug === "brokers" ? "external" : slug; }
/* The three reusable directories archive rather than delete (D191/D192).
   Which half is visible is browser/session-local; the timestamps themselves
   are shared database state returned by bootstrap. */
var ARCHIVE_DATABASE_VIEW = { bagger: false, external: false, departments: false };
var ARCHIVE_DATABASE_CONFIG = {
  bagger: { singular: "Bagger Customer", plural: "customers", field: "customer_archived_at" },
  external: { singular: "External Customer", plural: "customers", field: "broker_archived_at" },
  departments: { singular: "Internal Freight department", plural: "departments", field: "archived_at" }
};
function archiveConfigForGrid(grid) { return ARCHIVE_DATABASE_CONFIG[grid] || null; }
function archiveViewForGrid(grid) { return !!ARCHIVE_DATABASE_VIEW[grid]; }
function databaseRowIsArchived(grid, id) {
  if (grid === "bagger" || grid === "external") {
    var p = party(id), cfg = archiveConfigForGrid(grid);
    return !!(p && p[cfg.field]);
  }
  if (grid === "departments") {
    var dpt = departmentById(id);
    return !!(dpt && dpt.archived_at);
  }
  return false;
}
/* Per-record context: for each backing table, the {id,obj} of this row. Bagger
   joins a party to its location; fleet's color/driver live on the truck row. */
function builtinRows(slug) {
  if (slug === "bagger") return DB.parties.filter(function (p) {
    return p.is_customer && (!!p.customer_archived_at === archiveViewForGrid("bagger"));
  })
    .map(function (p) { var l = locFor(p.id) || {}; return { parties: { id: p.id, obj: p }, locations: { id: l.id, obj: l } }; });
  if (slug === "brokers") return DB.parties.filter(function (p) {
    return p.is_broker && (!!p.broker_archived_at === archiveViewForGrid("external"));
  })
    .map(function (p) { return { parties: { id: p.id, obj: p } }; });
  if (slug === "pickdrop") return DB.locations.map(function (l) { return { locations: { id: l.id, obj: l } }; });
  if (slug === "fleet") return DB.trucks.map(function (t) { return { trucks: { id: t.id, obj: t } }; });
  if (slug === "departments") return DB.departments.filter(function (dpt) {
    return !!dpt.archived_at === archiveViewForGrid("departments");
  }).map(function (dpt) { return { departments: { id: dpt.id, obj: dpt } }; });
  return [];
}
/* Rows for a custom entity (D85 Phase 2) — generic `records`, sorted by
   sort_order, one per row context (no real backing table). */
function recordRows(entId) {
  return (DB.records || []).filter(function (r) { return r.entity_id === entId; })
    .sort(function (a, b) { return a.sort_order - b.sort_order; })
    .map(function (r) { return { records: { id: r.id, obj: r } }; });
}
/* A field cell backed by a custom entity's record jsonb (storage='json'),
   keyed by the field's stable id so a rename never orphans data. Mirrors
   customTd's type dispatch (text/number/date/select/checkbox). */
function jsonCell(f, ctx) {
  var rec = ctx.records;
  if (!rec) return '<td><div class="cell" style="color:var(--ink-3)">—</div></td>';
  var val = (rec.obj.data || {})[f.id], a = 'data-recfield="' + rec.id + "|" + f.id + '"';
  if (f.type === "select") {
    return '<td><div class="cell"><select class="cell-i" ' + a + '><option value=""></option>' +
      (f.options || []).map(function (o) {
        return "<option" + (String(val) === String(o) ? " selected" : "") + ">" + esc(o) + "</option>";
      }).join("") + "</select></div></td>";
  }
  if (f.type === "checkbox")
    return '<td><div class="cell"><input type="checkbox" ' + a + (val === "true" ? " checked" : "") + "></div></td>";
  if (f.type === "date")
    return '<td><div class="cell"><input class="cell-i" type="date" ' + a + ' value="' + esc(val == null ? "" : val) + '"></div></td>';
  // Text and number columns are ordinary spreadsheet cells, same as the built-in tabs: click to select,
  // double-click or type to edit, copy / paste / drag-fill / Delete / undo (gridCellSet "records").
  return dcell("records", rec.id, f.id, val == null ? "" : val, f.bold, condFmtColor(f, val));
}
/* Database header click sorts (temporary, this browser only, same as the order trackers); right-click
   has "Select column". The Sort button's dialog still has "Save as row order" for everyone. */
function dbSortFieldId(colref) {
  var p = String(colref).split(":");
  return p[0] === "custom" ? "gridcol:" + p[1] : p[1];
}
function dbSortArrow(grid, colref) {
  var s = GRIDSORT[grid];
  return s && s.fieldId === dbSortFieldId(colref)
    ? '<span class="tsort-arrow">' + (s.dir === "asc" ? "&uarr;" : "&darr;") + "</span>" : "";
}
function dbSortAttr(grid, colref) {
  var s = GRIDSORT[grid];
  return s && s.fieldId === dbSortFieldId(colref) ? ' aria-sort="' + (s.dir === "asc" ? "ascending" : "descending") + '"' : "";
}
function fieldTh(f, grid) {
  // Right-click for conditional formatting / hide / delete (D85 Phase 2) —
  // no inline menu button, keeps headers clean.
  return '<th draggable="true" data-colgrid="' + grid + '" data-colref="field:' + f.id + '" data-fieldid="' + f.id + '"' +
    (f.width ? ' style="width:' + f.width + 'px;white-space:nowrap"' : ' style="white-space:nowrap"') +
    dbSortAttr(grid, "field:" + f.id) +
    ' title="Click to sort · Right-click to select the column or for options · Drag to reorder">' + esc(f.label) +
    dbSortArrow(grid, "field:" + f.id) + '<span class="col-resize"></span></th>';
}
/* Per-column conditional formatting (D85 Phase 1 remaining item #2). `fields.
   conditional_format` is [{op,value,color}]; the first matching rule wins, top
   to bottom. A manual cell fmt.fill (gridFmtOf) always wins over this — same
   precedence as fmt.fill > category color elsewhere (CLAUDE.md). */
function matchCondRule(r, val) {
  var v = val == null ? "" : String(val), rv = r.value == null ? "" : String(r.value);
  switch (r.op) {
    case "eq": return v.toLowerCase() === rv.toLowerCase();
    case "neq": return v.toLowerCase() !== rv.toLowerCase();
    case "contains": return rv !== "" && v.toLowerCase().indexOf(rv.toLowerCase()) >= 0;
    case "empty": return v === "";
    case "not_empty": return v !== "";
    case "gt": return v !== "" && rv !== "" && parseFloat(v) > parseFloat(rv);
    case "lt": return v !== "" && rv !== "" && parseFloat(v) < parseFloat(rv);
    default: return false;
  }
}
function condFmtColor(f, val) {
  var rules = f.conditional_format || [];
  for (var i = 0; i < rules.length; i++) if (matchCondRule(rules[i], val)) return rules[i].color;
  return null;
}
/* Designation color is now the Bagger Designation column's conditional-format
   rule. This one source drives both the Database cell and Dispatch chip. */
function designationRuleColor(categoryId) {
  var cat = categoryId ? catById(categoryId) : null;
  if (!cat) return "";
  var field = fieldBySlugKey("bagger", "category_id");
  var color = field ? condFmtColor(field, cat.name) : null;
  if (!color) color = CATCOLOR[categoryId]; // defensive during an unmigrated bootstrap
  return isHex(color) ? color : "";
}
/* Employee numbers (drivers.employee_no). Not part of the normal bootstrap: read on demand through api_driver_employee_nos and
   kept in EMP.by {driver_id: number}. EMP.ok is false when that SQL has not been run yet (the column then says so). */
var EMP = { by: {}, phone: {}, at: 0, loading: false, ok: null, err: "", pending: false };
function empEnsure() {
  if (EMP.loading || EMP.ok === false || (EMP.at && Date.now() - EMP.at < 60000)) return;
  EMP.loading = true;
  api("driver/employee-nos").then(function (list) {
    EMP.by = {}; EMP.phone = {};
    (list || []).forEach(function (r) { if (r.employee_no) EMP.by[r.driver_id] = r.employee_no; if (r.phone) EMP.phone[r.driver_id] = r.phone; });
    EMP.ok = true; EMP.at = Date.now();
  }, function (e) { EMP.ok = false; EMP.err = e.message || ""; }).then(function () {
    EMP.loading = false;
    if (SEC === "database") render();       // render() itself waits while a number is being typed (empBusy)
  });
}
// kind "no" = the employee number box, "phone" = the phone box. Both belong to the driver, not the truck.
function empInput(driverId, kind) {
  if (EMP.ok === false) return '<span style="color:var(--ink-3)" title="Run the employee numbers SQL first">not set up</span>';
  var phone = kind === "phone", val = (phone ? EMP.phone : EMP.by)[driverId] || "";
  return '<input class="cell-i n" ' + (phone ? "data-empphone" : "data-empno") + '="' + esc(driverId) + '" data-was="' + esc(val) + '" placeholder="' + (phone ? "Phone" : "Employee #") +
    '" value="' + esc(val) + '" autocomplete="off"' + (phone ? ' inputmode="tel"' : "") + ">";
}
// A number or phone box is being typed in (focused, or holding text that is not saved yet): a redraw would wipe it, so render() waits.
function empBusy() {
  var ae = document.activeElement;
  if (ae && ae.dataset && (ae.dataset.empno != null || ae.dataset.empphone != null || ae.dataset.sparename != null || ae.dataset.truckdriver != null)) return true;
  return [].some.call(document.querySelectorAll("input[data-empno],input[data-empphone]"), function (i) { return i.value.trim() !== (i.dataset.was || ""); });
}
// Drivers with no truck right now (a spare driver) have no row in Fleet, so they get a small list of their own under it.
function spareDriversHtml() {
  empEnsure();
  var list = (DB.drivers || []).filter(function (d) { return d.active !== false && !d.truck; });
  if (!list.length || EMP.ok === false) return "";
  var open = (DB.trucks || []).filter(function (t) { return !t.driver_id; });
  return '<div class="fleet-spare"><h3>Drivers without a truck</h3>' +
    '<div class="row hdr"><span>Full Name</span><span>Employee #</span><span>Phone</span><span>Truck</span><span></span></div>' +
    list.map(function (d) {
      return '<div class="row"><input data-sparename="' + esc(d.id) + '" value="' + esc(d.full_name) + '" aria-label="Full name"><div>' + empInput(d.id, "no") + "</div><div>" + empInput(d.id, "phone") + "</div>" +
        '<select data-sparetruck="' + esc(d.id) + '" data-name="' + esc(d.full_name) + '" aria-label="Put on a truck"><option value="">No truck</option>' +
        open.map(function (t) { return '<option value="' + esc(t.id) + '">Truck ' + esc(t.number) + "</option>"; }).join("") + "</select>" +
        '<span class="btns"><button class="btn sm" type="button" data-driveractive="' + esc(d.id) + '" data-to="0" data-name="' + esc(d.full_name) + '">Make Inactive</button>' +
        '<button class="btn del sm" type="button" data-deldriver="' + esc(d.id) + '" data-name="' + esc(d.full_name) + '">Delete</button></span></div>';
    }).join("") + "</div>";
}
/* Former drivers: Active = false. They drop out of the normal load, so this list reads them separately. Their orders and Scheduler history stay on file; they
   can no longer open the driver page (the employee number check only finds active drivers). "Last day" is when their last truck assignment ended. */
var FORMER = { list: null, loading: false };
function formerEnsure() {
  if (FORMER.list || FORMER.loading) return;
  FORMER.loading = true;
  api("driver/former").then(function (l) { FORMER.list = l || []; }, function () { FORMER.list = []; }).then(function () {
    FORMER.loading = false; if (SEC === "database") render();
  });
}
function formerDriversHtml() {
  formerEnsure();
  if (!FORMER.list || !FORMER.list.length) return "";
  return '<div class="fleet-spare fleet-former"><h3>Former drivers</h3>' +
    '<div class="row hdr"><span>Full Name</span><span>Employee #</span><span>Phone</span><span>Last Day</span><span></span></div>' +
    FORMER.list.map(function (d) {
      return '<div class="row"><b>' + esc(d.full_name) + "</b><span>" + esc(d.employee_no || "—") + "</span><span>" + esc(d.phone || "—") + "</span>" +
        "<span>" + (d.last_day ? esc(prettyDate(String(d.last_day).slice(0, 10))) + (d.truck_id && truckById(d.truck_id) ? " · Truck " + esc(truckById(d.truck_id).number) : "") : "—") + "</span>" +
        '<span class="btns"><button class="btn sm" type="button" data-driveractive="' + esc(d.id) + '" data-to="1" data-name="' + esc(d.full_name) + '">Reinstate</button>' +
        '<button class="btn del sm" type="button" data-deldriver="' + esc(d.id) + '" data-name="' + esc(d.full_name) + '">Delete</button></span></div>';
    }).join("") + "</div>";
}
document.addEventListener("click", function (e) {
  var b = e.target.closest && e.target.closest("[data-driveractive]"); if (!b) return;
  var id = b.getAttribute("data-driveractive"), on = b.getAttribute("data-to") === "1", nm = b.getAttribute("data-name") || "This driver";
  var set = function (v) { return api("row", { table: "drivers", id: id, values: { active: v } }).then(function () { FORMER.list = null; EMP.at = 0; }).then(reload); };
  var go = function () {
    set(on).then(function () {
      toast(nm + (on ? " is back as a driver" : " is now a former driver"));
      histPush(on ? "reinstate driver" : "make driver inactive", function () { return set(!on); }, function () { return set(on); });
    }).catch(function (err) { toast(err.message, true); });
  };
  if (on) go(); else confirmModal("Make " + nm + " a former driver? Their orders and history stay, and they can no longer open the driver page. You can reinstate them any time.", go, "Make Inactive");
});
/* Spare driver rows: the name box renames the driver (one undo step); the Truck box puts them on an open truck. */
document.addEventListener("blur", function (e) {
  var i = e.target.closest && e.target.closest("[data-sparename]"); if (!i) return;
  var id = i.dataset.sparename, prev = i.defaultValue || "", next = i.value.trim();
  if (next === prev.trim()) { i.value = prev; return; }
  if (!next) { i.value = prev; toast("A driver needs a name", true); return; }
  var rename = function (n) { return api("row", { table: "drivers", id: id, values: { full_name: n } }); };
  rename(next).then(reload).then(function () {
    histPush("rename driver", function () { return rename(prev.trim()).then(reload); }, function () { return rename(next).then(reload); });
  }).catch(function (err) { i.value = prev; toast(err.message, true); });
}, true);
document.addEventListener("change", function (e) {
  var s = e.target.closest && e.target.closest("select[data-sparetruck]"); if (!s || !s.value) return;
  var tid = s.value, nm = s.dataset.name, truck = truckById(tid);
  api("truck/driver", { truck_id: tid, driver_name: nm }).then(reload).then(function () {
    toast(nm + " is on truck " + (truck ? truck.number : ""));
    histPush("put driver on truck",
      function () { return api("truck/driver", { truck_id: tid, driver_name: "" }).then(reload); },
      function () { return api("truck/driver", { truck_id: tid, driver_name: nm }).then(reload); });
  }).catch(function (err) { s.value = ""; toast(err.message, true); });
});
/* Delete a driver (the Drivers without a truck list). A driver who has never been on a Scheduler load goes completely; one who has can't be deleted without
   breaking the schedule history, so the answer offers Make Inactive, which hides them everywhere. */
document.addEventListener("click", function (e) {
  var b = e.target.closest && e.target.closest("[data-deldriver]"); if (!b) return;
  var id = b.getAttribute("data-deldriver"), nm = b.getAttribute("data-name") || "this driver";
  confirmModal("Delete " + nm + "? Their employee number, phone and truck history go with them. This can't be undone.", function () {
    api("driver/delete", { driver_id: id }).then(function () { FORMER.list = null; EMP.at = 0; }).then(reload).then(function () { toast(nm + " deleted"); }).catch(function (err) {
      var msg = (err && err.message) || "Couldn't delete.";
      if (/inactive instead/i.test(msg)) {
        setTimeout(function () {
          confirmModal(msg + " Make " + nm + " inactive?", function () {
            api("row", { table: "drivers", id: id, values: { active: false } }).then(function () { FORMER.list = null; }).then(reload).then(function () { toast(nm + " is now a former driver"); })
              .catch(function (e2) { toast(e2.message, true); });
          }, "Make Inactive");
        }, 0);
      } else toast(msg, true);
    });
  }, "Delete Driver");
});
/* One cell for a field in a record context — dispatches on the field's `ui`
   special-renderer, else a generic editable cell writing to its real column. */
function fieldCell(f, ctx) {
  if (f.ui === "designation") return designationSelect(ctx.locations ? ctx.locations.obj : null, true);
  if (f.ui === "equipment") { var t = ctx.trucks.obj; return '<td><div class="cell"><input class="cell-i" list="eqtypes" data-rowtable="trucks" data-rowid="' + ctx.trucks.id + '" data-rowfield="equipment_type" value="' + esc(t.eq || "") + '"></div></td>'; }
  if (f.ui === "employeeno") {
    // The number belongs to the DRIVER (reached through the truck's current driver), so a truck change never moves it.
    var t5 = ctx.trucks.obj; empEnsure();
    if (!t5.driver_id) return '<td><div class="cell" style="color:var(--ink-3)">—</div></td>';
    return '<td><div class="cell">' + empInput(t5.driver_id, "no") + "</div></td>";
  }
  if (f.ui === "driverphone") {
    var t6 = ctx.trucks.obj; empEnsure();
    if (!t6.driver_id) return '<td><div class="cell" style="color:var(--ink-3)">—</div></td>';
    return '<td><div class="cell">' + empInput(t6.driver_id, "phone") + "</div></td>";
  }
  if (f.ui === "truckdriver") { var t2 = ctx.trucks.obj; return '<td><div class="cell"><input class="cell-i" list="fleetdrivers" data-truckdriver="' + ctx.trucks.id + '" value="' + esc(t2.driver_name || "") + '"></div></td>'; }
  if (f.ui === "color") {
    // Fleet's driver color lives on `drivers`, reached through the truck's
    // CURRENT driver_id — the row context has no `ctx.drivers` slot, so this
    // one stays a special case instead of resolving through plain storage.
    if (f.storage === "column:drivers.color") {
      var t3 = ctx.trucks.obj;
      if (!t3.driver_id) return '<td><div class="cell" style="color:var(--ink-3)">—</div></td>';
      var col = (isHex(t3.driver_color)) ? t3.driver_color : "#888888";
      // A color chip that opens the toolbar's Sheets-style picker (D85), like the
      // internal designation cells — not a raw <input type=color>.
      return '<td><div class="cell" style="padding:0"><button class="colorchip" data-colorchip="' + t3.driver_id +
        '" style="background:' + col + ';color:' + textOn(col) + '">' + esc(col) + "</button></div></td>";
    }
    // Generic column-backed color field (D127 follow-up #2: per-department
    // Internal Freight chip color) — same Sheets-style picker, keyed by
    // table|id|field instead of Fleet's driver-id indirection, since the
    // color lives directly on the row here.
    var gparts = f.storage.indexOf("column:") === 0 ? f.storage.slice(7).split(".") : null;
    var gslot = gparts ? ctx[gparts[0]] : null;
    if (!gslot) return '<td><div class="cell" style="color:var(--ink-3)">—</div></td>';
    var gval = gslot.obj[gparts[1]];
    var gcol = (isHex(gval)) ? gval : "#888888";
    return '<td><div class="cell" style="padding:0"><button class="colorchip" data-colorchip-generic="' +
      gparts[0] + "|" + gslot.id + "|" + gparts[1] + '" style="background:' + gcol + ';color:' + textOn(gcol) +
      '">' + esc(gcol) + "</button></div></td>";
  }
  if (f.storage === "json") return jsonCell(f, ctx);
  var parts = f.storage.indexOf("column:") === 0 ? f.storage.slice(7).split(".") : null;
  if (!parts) return '<td><div class="cell" style="color:var(--ink-3)">—</div></td>';
  var slot = ctx[parts[0]], id = slot ? slot.id : null, val = (slot && slot.obj) ? slot.obj[parts[1]] : null;
  // A generic built-in field turned into a managed dropdown (D144) — options
  // Nate defines himself via the field's right-click menu, not a hardcoded
  // enum. Distinct from the `ui:'designation'` select above, which is its
  // own always-a-dropdown system tied to `categories`.
  if (f.type === "select") return selectFieldCell(parts[0], id, parts[1], val, f.options || []);
  return dcell(parts[0], id, parts[1], val, f.bold, condFmtColor(f, val));
}
/* A generic column-backed cell as a <select> instead of free-typed text —
   same td/data-table/data-id/data-field shape dcell() uses (so marquee
   select, copy/paste, and column sort all keep working on it unmodified).
   The <select> itself rides data-rowtable/data-rowid/data-rowfield — the
   existing generic "save one row field to /api/row" change handler
   (07-events.js, already used by Fleet's equipment picker and the
   designation select) — not a new save path. The row's current value is
   always offered even if it's since fallen off the configured option list
   (an old free-typed value, or an option since renamed/removed) —
   converting a field to a dropdown must never silently hide what's
   already there. */
function selectFieldCell(table, id, field, val, options) {
  if (!id) return '<td><div class="cell" style="color:var(--ink-3)">—</div></td>';
  var opts = options.slice();
  if (val && opts.indexOf(val) < 0) opts.push(val);
  return '<td data-key="' + table + "-" + id + "-" + field + '" data-table="' + table +
    '" data-id="' + id + '" data-field="' + field + '"><div class="cell" style="padding:0">' +
    '<select class="cell-i" data-rowtable="' + table + '" data-rowid="' + id + '" data-rowfield="' + field +
    '"><option value=""' + (!val ? " selected" : "") + ">—</option>" +
    opts.map(function (o) {
      return '<option value="' + esc(o) + '"' + (o === val ? " selected" : "") + ">" + esc(o) + "</option>";
    }).join("") + "</select></div></td>";
}
/* The same raw value fieldCell() would render, but as a comparable primitive
   instead of HTML — used to sort a grid by any visible field (Nate's ask),
   including the special `ui` renderers that don't ride plain column storage. */
function fieldRawValue(f, ctx) {
  if (f.customColumn) {
    var customSlot = ctx[f.backingTable];
    return customSlot && customSlot.obj ? (customSlot.obj.custom || {})[f.customKey] : "";
  }
  if (f.ui === "designation") {
    var loc = ctx.locations ? ctx.locations.obj : null;
    var cat = loc && loc.category_id ? catById(loc.category_id) : null;
    return cat ? cat.name : "";
  }
  if (f.ui === "truckdriver") return (ctx.trucks && ctx.trucks.obj.driver_name) || "";
  if (f.ui === "employeeno") return (ctx.trucks && EMP.by[ctx.trucks.obj.driver_id]) || "";
  if (f.ui === "driverphone") return (ctx.trucks && EMP.phone[ctx.trucks.obj.driver_id]) || "";
  if (f.ui === "color") {
    if (f.storage === "column:drivers.color") return (ctx.trucks && ctx.trucks.obj.driver_color) || "";
    var rparts = f.storage.indexOf("column:") === 0 ? f.storage.slice(7).split(".") : null;
    var rslot = rparts ? ctx[rparts[0]] : null;
    return (rslot && rslot.obj[rparts[1]]) || "";
  }
  if (f.ui === "equipment") return (ctx.trucks && ctx.trucks.obj.eq) || "";
  if (f.storage === "json") { var rec = ctx.records; return rec ? (rec.obj.data || {})[f.id] : ""; }
  var parts = f.storage.indexOf("column:") === 0 ? f.storage.slice(7).split(".") : null;
  if (!parts) return "";
  var slot = ctx[parts[0]];
  return (slot && slot.obj) ? slot.obj[parts[1]] : "";
}
function sortableFields(ent, gk) {
  var out = fieldsVisible(ent).slice();
  if (ent.kind !== "custom") gridCols(gk).forEach(function (c) {
    out.push({ id: "gridcol:" + c.id, label: c.label, type: c.type,
      customColumn: true, customKey: c.key, backingTable: ent.backing_table });
  });
  return out;
}
/* What a sort compares: what the cell shows. Extra spaces don't count (a name saved as "COASTAL FARM  WAREHOUSE" sorts like the
   one-space name on screen), a date typed as 1/4/2016 or 01/04/16 sorts as a date, and a number or amount kept as text ("1,250",
   "$4.15") sorts as a number. Used by the Database grids and the order pages. */
function sortKey(v) {
  if (v == null) return "";
  if (typeof v === "number" || typeof v === "boolean") return typeof v === "boolean" ? (v ? 1 : 0) : v;
  var s = String(v).replace(/\s+/g, " ").trim(), m;
  if ((m = /^(\d{1,2})\/(\d{1,2})\/(\d{2}|\d{4})$/.exec(s))) {
    var y = m[3].length === 2 ? "20" + m[3] : m[3];
    return y + "-" + ("0" + m[1]).slice(-2) + "-" + ("0" + m[2]).slice(-2);
  }
  if (/^-?\$?\s?\d{1,3}(,\d{3})*(\.\d+)?$|^-?\$?\s?\d+(\.\d+)?$/.test(s)) return Number(s.replace(/[$,\s]/g, ""));
  return s;
}
function compareGridValues(va, vb) {
  var a = sortKey(va), b = sortKey(vb);
  if (typeof a === "number" && typeof b === "number") return a - b;
  if (typeof a === "number") return -1;              // numbers before words in a mixed column
  if (typeof b === "number") return 1;
  return String(a).localeCompare(String(b), undefined, { numeric: true, sensitivity: "base" });
}
function sortRowsBy(rows, field, dir) {
  return rows.map(function (row, index) { return { row: row, index: index }; })
    .sort(function (a, b) {
      var va = fieldRawValue(field, a.row), vb = fieldRawValue(field, b.row);
      // Blank cells always go to the bottom, in either direction, like a spreadsheet.
      var ea = va == null || String(va).trim() === "", eb = vb == null || String(vb).trim() === "";
      if (ea !== eb) return ea ? 1 : -1;
      var cmp = compareGridValues(va, vb);
      return (dir === "desc" ? -cmp : cmp) || a.index - b.index;
    }).map(function (item) { return item.row; });
}
function rowIdForEntity(ctx, ent) {
  var slot = ctx[ent.kind === "custom" ? "records" : ent.backing_table];
  return slot && slot.id;
}
function storedOrderRows(rows, gk, ent) {
  var order = {}, found = false;
  (DB.grid_row_orders || []).forEach(function (r) {
    if (r.grid === gk) { order[r.row_id] = r.sort_order; found = true; }
  });
  if (!found) return rows;
  var placed = [], loose = [];
  rows.forEach(function (row) { (order[rowIdForEntity(row, ent)] == null ? loose : placed).push(row); });
  placed = placed.map(function (row, index) { return { row: row, index: index }; })
    .sort(function (a, b) { return order[rowIdForEntity(a.row, ent)] - order[rowIdForEntity(b.row, ent)] || a.index - b.index; })
    .map(function (item) { return item.row; });
  if (!loose.length || placed.length < 2) return placed.concat(loose);
  /* Rows with no saved position (a customer you just added) used to land at the bottom. If the saved order is a sort of one
     column (A to Z on Name, say), each new row goes where that sort puts it; a hand-dragged order has no rule, so they stay last. */
  var rule = savedOrderRule(placed, ent, gk);
  if (!rule) return placed.concat(loose);
  sortRowsBy(loose, rule.field, rule.dir).forEach(function (row) {
    var v = fieldRawValue(rule.field, row), at = placed.length;
    for (var i = 0; i < placed.length; i++) {
      var cmp = compareGridValues(v, fieldRawValue(rule.field, placed[i]));
      if ((rule.dir === "desc" ? -cmp : cmp) < 0) { at = i; break; }
    }
    placed.splice(at, 0, row);
  });
  return placed;
}
/* Which column (and direction) the saved row order is sorted by, if any. Checked in column order, so Name wins when several fit. */
function savedOrderRule(placed, ent, gk) {
  var flds = sortableFields(ent, gk);
  for (var fi = 0; fi < flds.length; fi++) {
    var vals = placed.map(function (r) { return fieldRawValue(flds[fi], r); });
    if (vals.every(function (v) { return v == null || v === ""; })) continue;
    var asc = true, desc = true;
    for (var i = 1; i < vals.length && (asc || desc); i++) {
      var c = compareGridValues(vals[i - 1], vals[i]);
      if (c > 0) asc = false;
      if (c < 0) desc = false;
    }
    if (asc || desc) return { field: flds[fi], dir: asc ? "asc" : "desc" };
  }
  return null;
}
function sortRows(rows, flds, gk) {
  var s = GRIDSORT[gk], f = s && flds.filter(function (x) { return x.id === s.fieldId; })[0];
  if (!f) return rows;
  return sortRowsBy(rows, f, s.dir);
}
function databaseColumns(ent, gk) {
  var cols = fieldsVisible(ent).map(function (f) {
    return { kind: "field", id: f.id, sort_order: f.sort_order, width: f.width || 120, obj: f };
  });
  if (ent.kind !== "custom") gridCols(gk).forEach(function (c) {
    cols.push({ kind: "custom", id: c.id, sort_order: c.sort_order, width: c.width || 140, obj: c });
  });
  return cols.sort(function (a, b) {
    return a.sort_order - b.sort_order || (a.kind === "field" ? -1 : 1);
  });
}
function vBuiltin(ent) {
  var custom = ent.kind === "custom", slug = ent.slug;
  var gk = custom ? entityKey(ent) : gridKey(slug), flds = fieldsVisible(ent);
  var sortFlds = sortableFields(ent, gk);
  var cols = databaseColumns(ent, gk);
  var baseRows = custom ? recordRows(ent.id) : builtinRows(slug);
  var rows = sortRows(storedOrderRows(baseRows, gk, ent), sortFlds, gk);
  var addBtn = custom ? '<button class="btn pri sm" data-addrow="' + gk + '">Add Row</button>' :
    { bagger: '<button class="btn pri sm" data-addcust="bagger">Add Customer</button>',
      brokers: '<button class="btn pri sm" data-addcust="external">Add Customer</button>',
      pickdrop: '<button class="btn pri sm" id="add-pickdrop">Add Location</button>',
      fleet: '<button class="btn sm" id="add-driver">Add Driver</button><button class="btn pri sm" id="add-truck">Add Truck</button>',
      departments: '<button class="btn pri sm" id="add-department">Add Department</button>' }[slug];
  // Fixed layout (via .gridfixed) so column drag-resize is pixel-precise; table
  // width is the exact sum of column widths so a column grows the table, not its
  // neighbours (D85). Custom-column widths default to 140. Custom entities
  // don't ride the legacy grid_columns system — their fields ARE `fields`.
  var locOpen = slug === "pickdrop";              // the Open column: the location's window (photos, files, drivers' changes)
  var tblW = 44 + (locOpen ? 44 : 0) + cols.reduce(function (s, c) { return s + c.width; }, 0) + 38;
  var srt = GRIDSORT[gk], srtFld = srt && sortFlds.filter(function (f) { return f.id === srt.fieldId; })[0];
  var selectedRows = (ROWSEL[gk] || []).length;
  var rowAction;
  var archiveViewButton = "";
  var archiveCfg = archiveConfigForGrid(gk), archivedView = archiveViewForGrid(gk);
  if (archiveCfg) {
    var backing = gk === "departments" ? DB.departments : DB.parties.filter(function (p) {
      return gk === "bagger" ? p.is_customer : p.is_broker;
    });
    var archiveCount = backing.filter(function (row) { return !!row[archiveCfg.field]; }).length;
    var activeCount = backing.length - archiveCount;
    archiveViewButton = '<button class="btn sm" data-archiveview="' + gk + '|' +
      (archivedView ? "active" : "archived") + '">' +
      (archivedView ? "Show Active (" + activeCount + ")" : "Show Archived (" + archiveCount + ")") +
      "</button>";
    rowAction = '<button class="btn sm" data-archiverows="' + gk + '" data-archive-mode="' +
      (archivedView ? "restore" : "archive") + '"' + (selectedRows ? "" : " disabled") + ">" +
      (archivedView ? "Restore Selected" : "Archive Selected") +
      (selectedRows ? " (" + selectedRows + ")" : "") + "</button>" +
      (archivedView ? '<button class="btn sm del" data-delarchived="' + gk + '"' + (selectedRows ? "" : " disabled") + ">" +
        (selectedRows ? "Delete Selected (" + selectedRows + ")" : "Delete Selected") + "</button>" : "");
  } else {
    rowAction = '<button class="btn sm del" data-delrows="' + gk + '"' + (selectedRows ? "" : " disabled") + ">" +
      (selectedRows ? "Delete Selected (" + selectedRows + ")" : "Delete Selected") + "</button>";
  }
  // Sort's highlight when a custom sort is active is a status indicator, not
  // a call to action — .active (outline, not fill) so it never competes with
  // the one real primary button (D172's "exactly one .btn.pri" contract).
  var h = toolbarHtml(ent.name, {
    secondary: (srtFld ? '<button class="btn sm active" data-sortsave="' + gk + '" title="Make this the saved row order for everyone">Save Order</button>' +
        '<button class="btn sm" data-sortclear="' + gk + '" title="Back to the normal order">Clear Sort</button>' : "") +
      archiveViewButton + rowAction,
    primary: addBtn
  });
  if (slug === "fleet") {
    var eqTypes = [];
    DB.trucks.forEach(function (t) { if (t.eq && eqTypes.indexOf(t.eq) < 0) eqTypes.push(t.eq); });
    ["F", "BT", "CV"].forEach(function (x) { if (eqTypes.indexOf(x) < 0) eqTypes.push(x); });
    h += '<datalist id="fleetdrivers">' + (DB.drivers || []).filter(function (d) { return d.active !== false; }).map(function (d) { return '<option value="' + esc(d.full_name) + '">'; }).join("") + "</datalist>";
    h += '<datalist id="eqtypes">' + eqTypes.map(function (x) { return '<option value="' + esc(x) + '">'; }).join("") + "</datalist>";
  }
  h += '<div class="grid-wrap"><table class="data gridfixed' + (locOpen ? " has-open" : "") + '" style="width:' + tblW + 'px"><thead><tr>' + selTh(gk) + (locOpen ? locOpenTh() : "") +
    cols.map(function (c) { return c.kind === "field" ? fieldTh(c.obj, gk) : customThCol(c.obj, gk); }).join("") +
    '<th class="col-plus-h" data-addcol="' + gk + '" title="Add ' + (custom ? "field" : "column") + '">+</th></tr></thead><tbody>';
  rows.forEach(function (ctx, i) {
    var base = custom ? ctx.records : (ctx[ent.backing_table] || {});
    h += '<tr' + (ent.backing_table ? ' data-histrow="' + ent.backing_table + "|" + base.id + '"' : "") + ">" +
      selTd(gk, base.id, i + 1) + (locOpen ? locOpenTd(base.id) : "") +
      cols.map(function (c) {
        return c.kind === "field" ? fieldCell(c.obj, ctx) :
          customTdCol(c.obj, ent.backing_table, base.id, base.obj && base.obj.custom);
      }).join("") + '<td class="col-plus-cell"></td></tr>';
  });
  h += "</tbody></table>";
  if (slug === "fleet") h += spareDriversHtml() + formerDriversHtml();
  if (!rows.length) h += emptyStateHtml(
    archiveCfg && archivedView ? "No archived " + archiveCfg.plural : "No rows yet");
  return h + "</div>";
}
function vDatabase(which) {
  if (which && which.indexOf("sheet:") === 0) return vSheet(which.slice(6));
  var ent = entityByKey(which);
  return ent ? vBuiltin(ent) : "";
}
/* Shared fmt → inline styles for a formatted cell (scheduler/sheet/grid). `bold`
   is the structural bold (e.g. name columns), kept unless fmt overrides it. */
function fmtStyles(fmt, bold) {
  fmt = fmt || {};
  var td = "", cell = "";
  if (isHex(fmt.fill)) td += "background-color:" + fmt.fill + ";";
  cell += cellBorderCss({ fmt: fmt });
  if (isHex(fmt.text)) cell += "color:" + fmt.text + ";";
  else if (isHex(fmt.fill)) cell += "color:" + textOn(fmt.fill) + ";";
  if (fmt.bold || bold) cell += "font-weight:" + (fmt.bold ? "700" : "600") + ";";
  if (fmt.italic) cell += "font-style:italic;";
  if (fmt.size) { var _fs = parseInt(fmt.size, 10); if (_fs > 0) cell += "font-size:" + _fs + "px;"; }
  if (cssFont(fmt.font)) cell += "font-family:" + cssFont(fmt.font) + ";";
  return { td: td, cell: cell };
}
function dcell(table, id, field, val, bold, condColor) {
  if (!id) return '<td><div class="cell" style="color:var(--ink-3)">—</div></td>';
  var fmt = gridFmtOf(table, id, field);
  if (condColor && !(fmt && fmt.fill)) { fmt = Object.assign({}, fmt, { fill: condColor }); }
  var st = fmtStyles(fmt, bold);
  return '<td data-key="' + table + "-" + id + "-" + field + '" data-table="' + table +
    '" data-id="' + id + '" data-field="' + field + '"' + (bold ? ' data-bold="1"' : "") +
    (st.td ? ' style="' + st.td + '"' : "") + '><div class="cell"' +
    (st.cell ? ' style="' + st.cell + '"' : "") + ">" + cellDisplayHtml(val) + "</div></td>";
}
/* In-place repaint of one built-in grid cell after a format change (D76). */
function repaintGridCell(table, id, field) {
  var td = document.querySelector('td[data-table="' + table + '"][data-id="' + id + '"][data-field="' + field + '"]');
  if (!td) return;
  var st = fmtStyles(gridFmtOf(table, id, field), td.dataset.bold === "1");
  td.style.cssText = st.td;
  var cell = td.querySelector(".cell");
  if (cell) { var txt = cell.textContent; cell.style.cssText = st.cell; cell.innerHTML = cellDisplayHtml(txt); }
}
/* A Bagger Customer's designation cell (D72) — a dropdown of the legend
   categories, tinted with the chosen color so the row shows the chip color it
   drives. Persists via the generic /api/row change handler (data-row*). */
function designationSelect(l, gridMode) {
  if (!l || !l.id) return '<td><div class="cell" style="color:var(--ink-3)">—</div></td>';
  var cur = l.category_id || "";
  var col = designationRuleColor(cur);
  var opts = '<option value="">—</option>' + (DB.categories || []).map(function (c) {
    return '<option value="' + c.id + '"' + (c.id === cur ? " selected" : "") + ">" + esc(c.name) + "</option>";
  }).join("");
  var st = "width:100%;border:0;" + (col ? "background:" + col + ";color:" + textOn(col) + ";" : "");
  // Same td/data-table/data-id/data-field shape selectFieldCell() uses
  // (D144/D145) — this predates that convention (D72) and was never
  // retrofitted, which meant it sat outside the generic marquee/select
  // system entirely: Tab from this select fell through to the browser's
  // native tab order instead of the app's own cell-to-cell navigation
  // (Nate, live — "two selected cells," Tab only ever cycling through
  // dropdowns). Adding the attributes joins it to the same system Fork/
  // equipment already use successfully. Gated by `gridMode` — the drawer's
  // customer-info table (03-drawer-billing.js) reuses this same renderer
  // outside any real grid, and mousedown's generic td[data-key] handler
  // isn't scoped to an actual grid ancestor, so an ungated data-key there
  // would let a drawer click paint a stray .sel ring with nothing to
  // navigate to (keyboard shortcuts are separately blocked by DRAWER_OID,
  // but the visual ring isn't).
  var gridAttrs = gridMode ? ' data-key="locations-' + l.id + '-category_id" data-table="locations" data-id="' +
    l.id + '" data-field="category_id"' : "";
  return '<td' + gridAttrs + '><div class="cell" style="padding:0">' +
    '<select class="cell-i" data-rowtable="locations" data-rowid="' + l.id +
    '" data-rowfield="category_id" style="' + st + '">' + opts + "</select></div></td>";
}
/* One sheet cell (D74/D75). Keeps the Database-grid attrs (data-table/id/field)
   so editing/selection work unchanged, PLUS data-sheet/r/c so the toolbar can
   target it for per-cell formatting, and renders its fmt (fill/text/bold/italic/
   size/border) like the scheduler. */
function sheetCellStyles(fmt) {
  fmt = fmt || {};
  var td = "", cell = "";
  if (isHex(fmt.fill)) td += "background-color:" + fmt.fill + ";";
  cell += cellBorderCss({ fmt: fmt });
  if (isHex(fmt.text)) cell += "color:" + fmt.text + ";";
  else if (isHex(fmt.fill)) cell += "color:" + textOn(fmt.fill) + ";";
  if (fmt.bold) cell += "font-weight:700;";
  if (fmt.italic) cell += "font-style:italic;";
  if (fmt.size) { var _fs = parseInt(fmt.size, 10); if (_fs > 0) cell += "font-size:" + _fs + "px;"; }
  if (cssFont(fmt.font)) cell += "font-family:" + cssFont(fmt.font) + ";";
  if (fmt.align === "left" || fmt.align === "center" || fmt.align === "right") cell += "text-align:" + fmt.align + ";";
  if (fmt.wrap) cell += "white-space:pre-wrap;overflow-wrap:anywhere;";
  return { td: td, cell: cell };
}
function sheetCellHtml(sid, r, c, cell) {
  var raw = cell ? cell.value : "", fx = sheetIsFormula(raw), val = sheetShown(sid, r, c), st = sheetCellStyles(cell && cell.fmt);
  return '<td data-key="sheet-' + sid + "-" + r + "|" + c + '" data-table="sheet" data-id="' + sid +
    '" data-field="' + r + "|" + c + '" data-sheet="' + sid + '" data-r="' + r + '" data-c="' + c + '"' +
    (fx ? ' class="sheet-fx' + (SHEET_ERRS.indexOf(val) >= 0 ? " sheet-err" : "") + '" title="' + esc(raw) + '"' : "") +
    (st.td ? ' style="' + st.td + '"' : "") + '><div class="cell"' + (st.cell ? ' style="' + st.cell + '"' : "") +
    ">" + cellDisplayHtml(val) + "</div></td>";
}
/* In-place repaint of one sheet cell so multi-cell formatting keeps the
   selection (replacing the <td> would drop .sel/.selrange and stale SELSET). */
function repaintSheetCell(sid, r, c) {
  var td = document.querySelector('td[data-sheet="' + sid + '"][data-r="' + r + '"][data-c="' + c + '"]');
  if (!td) return;
  var sc = (SHEETCELLS[sid] || {})[r + "|" + c] || { value: null, fmt: {} };
  var st = sheetCellStyles(sc.fmt);
  td.style.background = ""; td.style.cssText = st.td;
  var cell = td.querySelector(".cell");
  if (cell) { cell.style.cssText = st.cell; cell.innerHTML = cellDisplayHtml(sheetShown(sid, r, c)); }
}
/* A custom spreadsheet sheet (D74) — a blank grid the user grows at will. Cells
   reuse the Database grid machinery (data-key/table/id/field), so selection,
   arrow-key navigation, and type-to-edit all work for free; saves route through
   gridCellSet's `table==="sheet"` branch. */
function vSheet(id) {
  var sh = sheetById(id);
  if (!sh) return '<div class="card"><p>Sheet not found.</p></div>';
  var cells = SHEETCELLS[id] || {};
  SHEET_SHOWN[id] = sheetCompute(id);
  var h = '<div class="grid-wrap"><table class="data sheet" style="width:' + sheetTableWidth(sh) +
    'px"><thead><tr><th class="sheet-corner"></th>';
  // Each letter / number has a grab edge: drag to resize, double-click to fit (15-sheet-formulas.js).
  for (var c = 0; c < sh.n_cols; c++) h += '<th class="sheet-colh" data-sid="' + id + '" data-c="' + c + '" style="width:' + sheetColW(sh, c) + 'px">' + colLetter(c) +
    '<span class="sheet-rs sheet-rs-w" data-sid="' + id + '" data-axis="w" data-i="' + c + '" title="Drag to resize, double-click to fit"></span></th>';
  h += '<th class="sheet-plus" data-sheet-addcol="' + id + '" title="Add column">+</th>';
  h += "</tr></thead><tbody>";
  for (var r = 0; r < sh.n_rows; r++) {
    var rh = sheetRowH(sh, r);
    h += '<tr' + (rh ? ' style="height:' + rh + 'px"' : "") + '><td class="sheet-rowh" data-sid="' + id + '" data-r="' + r + '">' + (r + 1) +
      '<span class="sheet-rs sheet-rs-h" data-sid="' + id + '" data-axis="h" data-i="' + r + '" title="Drag to resize, double-click to reset"></span></td>';
    for (var cc = 0; cc < sh.n_cols; cc++) {
      var cell = cells[r + "|" + cc];
      h += sheetCellHtml(id, r, cc, cell);
    }
    h += '<td class="sheet-plusgap"></td></tr>';
  }
  h += '<tr><td class="sheet-plus" data-sheet-addrow="' + id + '" title="Add row">+</td>' +
    '<td colspan="' + (sh.n_cols + 1) + '"></td></tr>';
  return h + "</tbody></table></div>";
}
/* ── Reports: the data behind the dashboard, Transfers and the Scheduler bar ─────────────
   The rows are the same table "Export CSV" downloads: one row per order (route "report-rows" -> api_report_rows), plus a few
   calculated columns added here (order_type, party, delivered_month, days_to_deliver, internal_miles, revenue). They are read
   when Reports opens and again whenever the app reloads its own data (reload() calls rptOnReload, which live updates trigger),
   so the numbers follow every change. Revenue: bag orders and internal freight use internal_freight_amount; external uses the
   order's rate, else the invoice amount on its load (external_revenue_share). The cards themselves are rdxHtml, below. */
var REP = { per: "3m", from: "", to: "", saved: null, noSql: false, data: null, loading: false, stale: false, err: "" };
try { var _rp = localStorage.getItem("dept12RepPer"); if (_rp === "month" || _rp === "3m" || _rp === "ytd") REP.per = _rp; } catch (e) {}
var RPT_MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
function rptIso(d) { return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0"); }
function rptRange(per, from, to) {
  var t = new Date(TODAY + "T12:00:00"), s;
  if (per === "all") return { from: "0000-01-01", to: "9999-12-31" };
  if (per === "month") s = new Date(t.getFullYear(), t.getMonth(), 1);
  else if (per === "ytd") s = new Date(t.getFullYear(), 0, 1);
  else if (per === "custom" && from && to) return from <= to ? { from: from, to: to } : { from: to, to: from };
  // the day after the same date three months back; on a month end that date is clamped to the shorter month (May 31 -> from Mar 1)
  else s = new Date(t.getFullYear(), t.getMonth() - 3, Math.min(t.getDate(), new Date(t.getFullYear(), t.getMonth() - 2, 0).getDate()) + 1);
  return { from: rptIso(s), to: TODAY };
}
function rptDashRange() { return rptRange(REP.per, REP.from, REP.to); }
function rptNum(v) { if (v === null || v === undefined || v === "") return null; var n = Number(v); return isNaN(n) ? null : n; }
function rptMoney(n) { return fmtMoney(n); }
function rptEnrich(r) {
  var internal = r.kind === "internal" || r.is_transfer === true || r.is_transfer === "true";
  var xfer = r.is_transfer === true || r.is_transfer === "true";
  r.order_type = xfer ? "Internal Freight" : r.kind === "internal" ? "Bag Order" : "External";
  r.party = xfer ? "(internal freight)" : r.kind === "internal" ? (r.customer || "(no customer)") : (r.broker || r.customer || "(no broker)");
  r.delivered_month = r.delivery_date ? String(r.delivery_date).slice(0, 7) : null;
  var a = r.order_date && Date.parse(String(r.order_date).slice(0, 10) + "T12:00:00"), b = r.delivery_date && Date.parse(String(r.delivery_date).slice(0, 10) + "T12:00:00");
  var dd = a && b ? Math.round((b - a) / 86400000) : null;
  r.days_to_deliver = dd != null && dd >= 0 ? dd : null;
  r.internal_miles = internal ? (rptNum(r.miles) || 0) : 0;
  var rate = rptNum(r.external_rate);   // the order's own rate once it exists, else the invoice amount on its load
  r.revenue = internal ? (rptNum(r.internal_freight_amount) || 0) : (rate != null ? rate : (rptNum(r.external_revenue_share) || 0));
  return r;
}
function rptDataLoad() {
  if (REP.loading) { REP.again = true; return; }
  REP.loading = true; REP.stale = false; REP.err = "";
  api("report-rows", {}).then(function (j) {
    REP.data = ((j && j.rows) || []).map(rptEnrich);
  }, function (err) { REP.err = err.message || String(err); })
    .then(function () { REP.loading = false; if (REP.again) { REP.again = false; rptDataLoad(); return; }
      if (SEC === "reports" || SUB === "transfers") render(); });
}
function rptOnReload() { if ((SEC === "reports" || SUB === "transfers") && (REP.data || REP.loading)) rptDataLoad(); else REP.stale = true; }
function rptSavedLoad() {
  if (REP.saved !== null || REP.savedLoading) return;
  REP.savedLoading = true;
  api("saved-report/list", {}).then(function (rows) { REP.saved = rows || []; REP.noSql = false; }, function () { REP.saved = []; REP.noSql = true; })
    .then(function () { REP.savedLoading = false; if (SEC === "reports") render(); });
}
/* ── Motive (its own page, below Database): truck-days from Motive, read only ──────────────
   Pick the dates (Yesterday, This Week, Last Week, This Month, Last Month, or your own), and Pull From Motive fetches every finished day in them
   that isn't saved yet. The page shows the fleet's miles and hours, one row per truck (click it for its days), a truck-by-day grid, and external
   RPM by customer. Click any day to open that one day (odometers, first on / last off, the orders on each truck). Nothing here edits an order. */
var MOT_PER = [["yday", "Yesterday"], ["thiswk", "This Week"], ["lastwk", "Last Week"], ["month", "This Month"], ["lastmonth", "Last Month"], ["custom", "Custom"]];
function motPerRange() {
  var y = motYesterday(), mon = motMonday(TODAY), t = new Date(TODAY + "T12:00:00");
  if (MOT.per === "yday") return { from: y, to: y };
  if (MOT.per === "thiswk") return { from: mon, to: TODAY };
  if (MOT.per === "lastwk") return { from: motAddDays(mon, -7), to: motAddDays(mon, -1) };
  if (MOT.per === "month") return { from: TODAY.slice(0, 8) + "01", to: TODAY };
  if (MOT.per === "lastmonth") return { from: rptIso(new Date(t.getFullYear(), t.getMonth() - 1, 1)), to: rptIso(new Date(t.getFullYear(), t.getMonth(), 0)) };
  return { from: MOT.from || y, to: MOT.to || y };
}
function motViewRange() { if (!MOT.day) MOT.day = motYesterday(); return MOT.view === "day" ? { from: MOT.day, to: MOT.day } : motPerRange(); }
// Read the saved days for what is on screen (once per range; Pull and the date controls ask again).
function motEnsure2(r) {
  var key = r.from + "|" + r.to;
  if (MOT.loadedKey === key || MOT.loading) return;
  MOT.loading = true; MOT.err = "";
  // mark the range as tried even when the load fails, or the redraw below would ask again forever; Pull retries
  motLoad(r.from, r.to).then(function () { MOT.loadedKey = key; }, function (e) { MOT.loadedKey = key; MOT.err = "Couldn't read the saved ELD days: " + (e.message || String(e)); })
    .then(function () { MOT.loading = false; if (SUB === "motive") render(); });
}
function motTrucks() {
  var list = (DB.trucks || []).filter(function (t) { return t.active !== false; }).map(function (t) { return String(t.number); });
  Object.keys(MOT.rows).forEach(function (k) { var t = k.split("|")[0]; if (list.indexOf(t) < 0) list.push(t); });
  return list;
}
function motBarHtml(b) {
  var t = b.total || 0; if (!t) return "";
  var seg = [["b", b.bag], ["i", b.intf], ["x", b.ext || 0]].map(function (s) { return '<b class="' + s[0] + '" style="width:' + (Math.max(0, s[1]) / t * 100) + '%"></b>'; }).join("");
  return '<div class="mot-bar" title="Bag ' + Math.round(b.bag) + " · Internal " + Math.round(b.intf) + " · External " + Math.round(b.ext || 0) + '">' + seg + "</div>";
}
function motDayStateText(day) {
  if (day > motYesterday()) return "Today isn't finished yet";
  return MOT.pulled[day] ? "" : "Not pulled yet";
}
function motTilesHtml(t) {
  return '<div class="mot-tiles mot-tiles6">' +
    '<div class="mot-tile"><i>Fleet miles</i><b>' + Math.round(t.tot).toLocaleString() + "</b><small>" + esc(t.note) + "</small></div>" +
    '<div class="mot-tile"><i class="b">Bag orders</i><b>' + Math.round(t.bag).toLocaleString() + "</b><small>" + motPct(t.bag, t.tot) + "</small></div>" +
    '<div class="mot-tile"><i class="i">Internal freight</i><b>' + Math.round(t.intf).toLocaleString() + "</b><small>" + motPct(t.intf, t.tot) + "</small></div>" +
    '<div class="mot-tile"><i class="x">External</i><b>' + Math.round(t.ext).toLocaleString() + "</b><small>" + motPct(t.ext, t.tot) + "</small></div>" +
    '<div class="mot-tile"><i>Hours</i><b>' + (Math.round(t.hours * 10) / 10).toLocaleString() + "</b></div>" +
    '<div class="mot-tile"><i>Trucks ran</i><b>' + t.ran + "</b><small>" + (t.truckDays != null ? t.truckDays + " truck-days" : "of " + motTrucks().length) + "</small></div></div>";
}
function motPct(x, of) { return of > 0 ? Math.round(x / of * 100) + "% of the miles" : ""; }
/* --- the date range: totals, a row per truck, a truck-by-day grid, external RPM --- */
function motRangeHtml(r) {
  var last = motYesterday(), days = motDaysBetween(r.from, r.to), done = days.filter(function (d) { return d <= last; });
  var missing = done.filter(function (d) { return !MOT.pulled[d]; }), trucks = motTrucks(), per = {}, T = { tot: 0, bag: 0, intf: 0, ext: 0, hours: 0, ran: 0, truckDays: 0 };
  trucks.forEach(function (t) {
    var x = per[t] = { days: 0, miles: 0, hours: 0, bag: 0, intf: 0, ext: 0, over: 0 };
    done.forEach(function (d) {
      var row = motRow(t, d), b = motBuckets(t, d); if (!row || b.total == null) return;
      x.days++; x.miles += b.total; x.bag += b.bag; x.intf += b.intf; x.ext += b.ext || 0; x.over += b.over; x.hours += motNum(row.hours) || 0;
    });
    if (x.days) { T.ran++; T.truckDays += x.days; T.tot += x.miles; T.bag += x.bag; T.intf += x.intf; T.ext += x.ext; T.hours += x.hours; }
  });
  T.note = done.length ? (done.length - missing.length) + " of " + done.length + " day" + (done.length === 1 ? "" : "s") + " saved" : "Today isn't finished yet";
  var h = "";
  if (missing.length) h += '<div class="note-bar mot-miss">' + missing.length + " finished day" + (missing.length === 1 ? " isn't" : "s aren't") + " pulled from ELD yet" +
    (missing.length <= 6 ? " (" + missing.map(function (d) { return esc(fmtLongDay(d)); }).join(", ") + ")" : "") + ". Pull From ELD gets " + (missing.length === 1 ? "it" : "them") + ".</div>";
  h += motTilesHtml(T);
  // one row per truck, busiest first; click for its days
  var order = trucks.slice().sort(function (a, b) { return per[b].miles - per[a].miles || a.localeCompare(b, undefined, { numeric: true }); });
  h += '<div class="mot-h">Trucks</div>' +
    '<div class="grid-wrap mot-wrap"><table class="data mot-table"><thead><tr><th style="width:110px">Truck</th><th class="n" style="width:110px">Days</th>' +
    '<th class="n" style="width:90px">Miles</th><th class="n" style="width:90px">Per Day</th><th class="n" style="width:80px">Hours</th><th>Bag / Internal / External</th></tr></thead><tbody>';
  order.forEach(function (t) {
    var x = per[t], open = !!MOT.open[t];
    if (!x.days) { h += '<tr class="mot-idle"><td><b>' + esc(t) + '</b></td><td colspan="5" class="mute">' + (done.length ? "Did not run" : "") + "</td></tr>"; return; }
    h += '<tr data-motopen="' + esc(t) + '" class="' + (open ? "sel" : "") + '"><td><b><span class="mot-car">' + (open ? "&uarr;" : "&darr;") + "</span>" + esc(t) + '</b></td><td class="n">' + x.days +
      '</td><td class="n"><b>' + Math.round(x.miles).toLocaleString() + '</b></td><td class="n">' + Math.round(x.miles / x.days).toLocaleString() + '</td><td class="n">' + (Math.round(x.hours * 10) / 10) + "</td><td>" +
      motBarHtml({ total: x.miles, bag: x.bag, intf: x.intf, ext: x.ext }) + (x.over ? '<span class="mot-over">Over by ' + Math.round(x.over * 10) / 10 + "</span>" : "") + "</td></tr>";
    if (open) done.slice().reverse().forEach(function (d) {
      var row = motRow(t, d), b = motBuckets(t, d); if (!row) return;
      var ords = motOrdersFor(t, d), on = motCellOpen("list", t, d);
      h += '<tr class="mot-sub' + (on ? " sel" : "") + '" data-motcell="list|' + esc(t) + "|" + d + '"><td>' + esc(fmtLongDay(d)) + '</td><td class="n mute">' + ords.length + " order" + (ords.length === 1 ? "" : "s") + '</td><td class="n">' + Math.round(Number(row.miles) * 10) / 10 +
        '</td><td class="n mute">' + motFmtTime(row.first_on) + "–" + motFmtTime(row.last_off) + '</td><td class="n">' + (row.hours != null ? row.hours : "—") + "</td><td>" + motBarHtml(b) +
        '<span class="mot-nos">' + esc(ords.map(function (o) { return o.rexius_order_no || o.broker_load_no || ""; }).filter(Boolean).slice(0, 4).join(", ") + (ords.length > 4 ? "…" : "")) + "</span></td></tr>";
      if (on) h += '<tr class="mot-cellrow"><td colspan="6">' + motOrdersHtml(t, d, false) + "</td></tr>";
    });
  });
  h += '</tbody></table></div><div class="mot-legend"><span class="b">Bag orders</span><span class="i">Internal freight</span><span class="x">External (the rest of the truck\'s miles)</span></div>';
  // truck × day, one Mon–Sun table per week (stacked), so every week has the same 7 columns whatever the dates: miles each day shaded by how far
  // the truck ran, the small number is how many orders it had. Click a cell for that truck-day's orders, a date for the whole day.
  if (days.length > 1 && days.length <= 62) {
    h += '<div class="mot-h">Miles by day</div>';
    var weeks = [], wk = motMonday(days[0]);
    while (wk <= days[days.length - 1]) { weeks.push(wk); wk = motAddDays(wk, 7); }
    weeks.forEach(function (w) { h += motWeekGrid(w, r, order); });
  }
  h += motBrokerTable(motRollup(r));
  return h;
}
function motWeekGrid(mon, r, order) {
  var wd = motDaysBetween(mon, motAddDays(mon, 6)), inR = function (d) { return d >= r.from && d <= r.to; }, fleetDay = {}, fleet = 0, body = "";
  order.forEach(function (t) {
    var sum = 0, any = false, openDay = "";
    var cells = wd.map(function (d) {
      if (!inR(d)) return '<td class="out"></td>';
      var row = motRow(t, d), m = row ? motNum(row.miles) : null, n = motOrdersFor(t, d).length, on = motCellOpen("grid", t, d);
      if (m) { sum += m; fleetDay[d] = (fleetDay[d] || 0) + m; }
      if (m || n) any = true;
      if (on) openDay = d;
      var a = m ? Math.min(0.55, m / 700) : 0;
      return '<td class="n' + (on ? " on" : "") + '" data-motcell="grid|' + esc(t) + "|" + d + '"' +
        (m ? ' style="background:color-mix(in srgb,var(--brand) ' + Math.round(a * 100) + '%,transparent)"' : "") + ">" + (m ? Math.round(m).toLocaleString() : '<span class="mute">—</span>') + (n ? "<sup>" + n + "</sup>" : "") + "</td>";
    }).join("");
    if (!any) return;
    fleet += sum;
    body += '<tr><td class="mot-gt"><b>' + esc(t) + "</b></td>" + cells + '<td class="n mot-gtot"><b>' + (sum ? Math.round(sum).toLocaleString() : "") + "</b></td></tr>";
    if (openDay) body += '<tr class="mot-cellrow"><td colspan="9">' + motOrdersHtml(t, openDay, false) + "</td></tr>";
  });
  var head = '<div class="mot-wkh"><b>Week of ' + esc(fmtLongDay(mon)) + "</b><span>" + (fleet ? Math.round(fleet).toLocaleString() + " fleet miles" : "No miles saved") + "</span></div>";
  if (!body) return head + '<div class="mot-wkempty">No truck ran or had orders this week.</div>';
  return head + '<div class="grid-wrap mot-wrap"><table class="data mot-grid"><colgroup><col class="c-t">' + wd.map(function () { return "<col>"; }).join("") + '<col class="c-tot"></colgroup><thead><tr><th>Truck</th>' +
    wd.map(function (d) { var lab = "<span>" + esc(new Date(d + "T12:00:00").toLocaleDateString([], { weekday: "short" })) + "</span>" + esc(isoToMdy(d));
      return '<th class="n mot-dh' + (inR(d) ? "" : " out") + '">' + lab + "</th>"; }).join("") +
    '<th class="n">Week</th></tr></thead><tbody>' + body + '</tbody><tfoot><tr><td><b>Fleet</b></td>' +
    wd.map(function (d) { return '<td class="n' + (inR(d) ? "" : " out") + '">' + (fleetDay[d] ? Math.round(fleetDay[d]).toLocaleString() : "") + "</td>"; }).join("") +
    '<td class="n"><b>' + Math.round(fleet).toLocaleString() + "</b></td></tr></tfoot></table></div>";
}
/* --- one truck-day's orders: the Rexius order # first (external loads too, with their load #), what it was, and its miles or rate.
   Click an order to open it in the side window, where its miles and cost can be changed. --- */
function motOrdersHtml(t, d, withDay) {
  var ords = motOrdersFor(t, d), b = motBuckets(t, d), row = motRow(t, d);
  var h = '<div class="mot-det"><h3><span>Truck ' + esc(t) + " · " + esc(fmtLongDay(d)) + (row ? " · ELD " + Math.round(Number(row.miles) * 10) / 10 + " mi" : " · not in ELD") + "</span>" +
    (withDay ? '<button class="btn sm" data-motday="' + d + '">Open The Day</button>' : "") + "</h3>";
  if (!ords.length) h += '<div class="mot-ev mute">No orders on this truck that day.</div>';
  ords.forEach(function (o) {
    var internal = motIsInternal(o), tag = !internal ? "External" : o.is_transfer ? "Internal freight" : "Bag order", cls = !internal ? "x" : o.is_transfer ? "i" : "b";
    var who = o.is_transfer ? (o.notes || "Internal freight") + (o.transfer_department_name ? " · " + o.transfer_department_name : "") :
      internal ? (o.customer_name || (o.customer_party_id && party(o.customer_party_id) ? party(o.customer_party_id).name : "")) : (o.broker_name || o.customer_name || "");
    h += '<button type="button" class="mot-ev mot-ord" data-motorder="' + o.id + '" title="Open this order"><span class="mot-tag ' + cls + '">' + tag + '</span><span class="mot-no">' + esc(o.rexius_order_no || o.transfer_no || "No order #") +
      (!internal && o.broker_load_no ? " <small>Load " + esc(o.broker_load_no) + "</small>" : "") + "</span><span>" + esc(who) + '</span><span class="n">' +
      (internal ? (motNum(o.miles) != null ? motNum(o.miles) + " mi" : "no miles yet") : (motNum(o.external_rate) != null ? fmtMoney(motNum(o.external_rate)) : "no rate")) + "</span></button>";
  });
  if (b.total != null) h += '<div class="mot-ev mot-ord tot"><span class="mot-tag x">External</span><span></span><span>The rest of the truck\'s miles (deadhead, fuel, shop)</span><span class="n">' + Math.round(b.ext * 10) / 10 + " mi</span></div>";
  return h + "</div>";
}
function motCellOpen(where, t, d) { return MOT.cell === where + "|" + t + "|" + d; }
/* --- Timekeeping: every finished day in the dates, newest first: who drove which truck, odometer in and out, miles, time in (first on), time out (last off). --- */
function motTkRows(day) {
  var out = [];
  motTrucks().forEach(function (t) {
    var r = motRow(t, day); if (!r) return;
    out.push({ t: t, r: r, who: r.drivers || motTruckDriver(t) || "" });
  });
  return out.sort(function (a, b) { return (a.who || "~").localeCompare(b.who || "~") || a.t.localeCompare(b.t, undefined, { numeric: true }); });
}
function motTkTable(day) {
  var odo = function (v) { return v != null ? Number(v).toLocaleString() : "—"; };
  var h = '<div class="grid-wrap mot-wrap"><table class="data mot-table mot-tk"><thead><tr><th style="width:200px">Driver</th><th style="width:80px">Truck</th>' +
    '<th class="n" style="width:110px">Odometer In</th><th class="n" style="width:110px">Odometer Out</th><th class="n" style="width:80px">Miles</th>' +
    '<th class="n" style="width:80px">Time In</th><th class="n" style="width:80px">Time Out</th></tr></thead><tbody>';
  motTkRows(day).forEach(function (x) {
    var r = x.r;
    h += "<tr><td>" + (x.who ? esc(x.who) : '<span class="mute">—</span>') + "</td><td><b>" + esc(x.t) + "</b></td>" +
      '<td class="n">' + odo(r.start_odo) + '</td><td class="n">' + odo(r.end_odo) + '</td><td class="n">' + Math.round(Number(r.miles) * 10) / 10 + "</td>" +
      '<td class="n">' + motFmtTime(r.first_on) + '</td><td class="n">' + motFmtTime(r.last_off) + "</td></tr>";
  });
  return h + "</tbody></table></div>";
}
function motTkHtml(r) {
  var last = motYesterday(), done = motDaysBetween(r.from, r.to > last ? last : r.to).reverse(), h = "";
  if (!done.length) return '<div class="mot-wkempty mot-pad">Today isn\'t finished yet.</div>';
  var missing = done.filter(function (d) { return !MOT.pulled[d]; });
  if (missing.length) h += '<div class="note-bar mot-miss">' + missing.length + " finished day" + (missing.length === 1 ? " isn't" : "s aren't") + " pulled from ELD yet.</div>";
  done.forEach(function (d) {
    var rows = MOT.pulled[d] ? motTkRows(d) : [];
    h += '<div class="mot-dayh"><b>' + esc(fmtLongDay(d)) + "</b></div>" +
      (rows.length ? motTkTable(d) : '<div class="mot-wkempty">' + (MOT.pulled[d] ? "No trucks ran." : "Not pulled yet.") + "</div>");
  });
  return h;
}
/* --- one day (a truck-day's orders link here from the Report): the tiles, then the same table as Timekeeping --- */
function motDayHtml(day) {
  var trucks = motTrucks(), tot = 0, bag = 0, intf = 0, ext = 0, hours = 0, ran = 0;
  trucks.forEach(function (t) { var b = motBuckets(t, day), row = motRow(t, day); if (b.total != null) { ran++; tot += b.total; bag += b.bag; intf += b.intf; ext += b.ext || 0; hours += motNum(row && row.hours) || 0; } });
  var state = motDayStateText(day);
  return motTilesHtml({ tot: tot, bag: bag, intf: intf, ext: ext, hours: hours, ran: ran, note: state || fmtLongDay(day) }) + (ran ? motTkTable(day) : "");
}
function vMotive() {
  var r = motViewRange(), day = MOT.view === "day";
  motEnsure2(r);
  // Report / Timekeeping: the shared segmented control (.rpt-seg), first on the bar
  var seg = '<span class="rpt-seg" role="group" aria-label="Show">' + [["sum", "Summary"], ["daily", "Timekeeping"]].map(function (x) {
    return '<button type="button" class="' + (MOT.mode === x[0] ? "on" : "") + '" data-motmode="' + x[0] + '" aria-pressed="' + (MOT.mode === x[0]) + '">' + x[1] + "</button>"; }).join("") + "</span>";
  var ctx = day ? '<button class="btn sm" data-mot="back">&larr; All Dates</button>' + motTabContext() :
    seg + '<select class="mot-per" data-motper aria-label="Dates">' + MOT_PER.map(function (p) { return '<option value="' + p[0] + '"' + (MOT.per === p[0] ? " selected" : "") + ">" + p[1] + "</option>"; }).join("") + "</select>" +
    '<input type="text" inputmode="numeric" placeholder="MM/DD/YYYY" data-smartdate data-motfrom class="rpt-date" data-last-iso="' + r.from + '" value="' + esc(isoToMdy(r.from)) + '">' +
    '<span class="lbl">to</span><input type="text" inputmode="numeric" placeholder="MM/DD/YYYY" data-smartdate data-motto class="rpt-date" data-last-iso="' + r.to + '" value="' + esc(isoToMdy(r.to)) + '">';
  var h = toolbarHtml("ELD", {
    className: "orders-toolbar rpt-toolbar mot-toolbar", context: ctx,
    secondary: '<button class="btn sm" data-mot="all" title="Every truck-day saved from ELD, all the data, as one CSV">Download All ELD</button>',
    primary: '<button class="btn pri sm" data-mot="pull">Pull From ELD</button>'
  });
  h += '<div class="grid-wrap rpt-page mot-page">' + (MOT.err ? '<div class="note-bar">' + esc(MOT.err) + "</div>" : "");
  if (MOT.loading && MOT.loadedKey !== r.from + "|" + r.to) return h + '<div class="empty">Reading the saved ELD days…</div></div>';
  return h + (day ? motDayHtml(MOT.day) : MOT.mode === "daily" ? motTkHtml(r) : motRangeHtml(r)) + "</div>";
}
function motTabContext() {
  if (!MOT.day) MOT.day = motYesterday();
  return '<button class="btn sm mot-dt" data-mot="cal" aria-haspopup="dialog" aria-expanded="' + !!MOT.calOpen + '">' + esc(fmtLongDay(MOT.day)) + ' <span class="mot-caret">&darr;</span></button>';
}
// Every truck-day ever saved, with all the data we hold and where the miles went, as one CSV.
function motDownloadAll() {
  busyStart("Reading every saved ELD day…");
  motLoad("2000-01-01", "2100-12-31").then(function () {
    var keys = Object.keys(MOT.rows).sort(function (a, b) { var x = a.split("|"), y = b.split("|"); return x[1] < y[1] ? -1 : x[1] > y[1] ? 1 : x[0].localeCompare(y[0]); });
    var when = function (iso) { if (!iso) return ""; var d = new Date(iso); return isNaN(d) ? "" : d.toLocaleString("en-US", { year: "numeric", month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }); };
    var out = [["Date", "Truck", "Drivers", "Start odometer", "End odometer", "Miles", "First on", "Last off", "Hours", "Bag order miles", "Internal freight miles", "External miles", "Order miles over ELD total", "Saved from ELD at"]];
    keys.forEach(function (k) {
      var r = MOT.rows[k], b = motBuckets(r.truck_number, String(r.day).slice(0, 10));
      out.push([String(r.day).slice(0, 10), r.truck_number, r.drivers || motTruckDriver(r.truck_number), r.start_odo, r.end_odo, r.miles, when(r.first_on), when(r.last_off), r.hours,
        Math.round(b.bag * 10) / 10, Math.round(b.intf * 10) / 10, b.ext == null ? "" : Math.round(b.ext * 10) / 10, b.over ? Math.round(b.over * 10) / 10 : "", when(r.pulled_at)]);
    });
    var csv = out.map(function (row) { return row.map(csvCell).join(","); }).join("\n") + "\n";
    saveBlob("eld-all-days-" + TODAY + ".csv", new TextEncoder().encode(csv), "text/csv");
    busyEnd(); toast("Downloaded " + keys.length + " truck-days from " + (keys.length ? String(MOT.rows[keys[0]].day).slice(0, 10) : "—") + " to " + (keys.length ? String(MOT.rows[keys[keys.length - 1]].day).slice(0, 10) : "—"));
  }).catch(function (e) { busyEnd(); toast("Couldn't read the saved days: " + e.message, true); });
}
// Pull every finished day on screen that isn't saved. When they are all saved already, offer to pull them again (Motive sometimes corrects a day).
function motPullVisible() {
  var r = motViewRange(), last = motYesterday(), done = motDaysBetween(r.from, r.to > last ? last : r.to), days = motMissing(r.from, r.to);
  if (!done.length) { toast("Today isn't finished yet. ELD days can be pulled from tomorrow.", true); return; }
  var go = function (list, again) {
    busyStart("Pulling from ELD…"); MOT.shopLast = 0;
    motPull(list).then(function (n) { busyEnd(); toast((again ? "Pulled again: " : "Saved ") + n + " truck-day" + (n === 1 ? "" : "s") + " from ELD" + (MOT.shopLast ? " · gave " + MOT.shopLast + " shop trip" + (MOT.shopLast === 1 ? "" : "s") + " to the shop drivers" : "")); MOT.calKey = ""; MOT.loadedKey = ""; render(); },
      function (e) { busyEnd(); toast("ELD: " + e.message, true); });
  };
  if (days.length) { go(days, false); return; }
  if (done.length > 62) { toast("Every finished day in these dates is already saved.", false); return; }
  confirmModal("Every finished day here is already saved. Pull " + (done.length === 1 ? "it" : "all " + done.length + " days") + " from ELD again? Use this when the ELD has corrected a day.", function () { go(done, true); }, "Pull Again", true);
}
document.addEventListener("click", function (e) {
  var mc = e.target.closest && e.target.closest("[data-motcell]");
  if (mc) { MOT.cell = MOT.cell === mc.dataset.motcell ? "" : mc.dataset.motcell; render(); return; }
  var mo = e.target.closest && e.target.closest("[data-motorder]");
  if (mo) { openOrder(mo.dataset.motorder); return; }
  var op = e.target.closest && e.target.closest("[data-motopen]");
  if (op) { MOT.open[op.dataset.motopen] = !MOT.open[op.dataset.motopen]; render(); return; }
  var mm = e.target.closest && e.target.closest("[data-motmode]");
  if (mm) { MOT.mode = mm.dataset.motmode; MOT.cell = ""; try { localStorage.setItem("dept12MotMode", MOT.mode); } catch (x) { /* not saved on this device */ } render(); return; }
  if (e.target.closest && e.target.closest('[data-mot="back"]')) { MOT.view = "range"; MOT.pick = null; motCalClose(); render(); }
});
document.addEventListener("change", function (e) {
  if (e.target.matches && e.target.matches("select[data-motper]")) {
    var cur = motPerRange(); MOT.per = e.target.value;
    if (MOT.per === "custom") { MOT.from = MOT.from || cur.from; MOT.to = MOT.to || cur.to; } else try { localStorage.setItem("dept12MotPer", MOT.per); } catch (x) { /* not saved on this device */ }
    MOT.open = {}; MOT.cell = ""; render(); return;
  }
  if (!(e.target.matches && e.target.matches("[data-motfrom],[data-motto]"))) return;
  var f = $("[data-motfrom]"), t = $("[data-motto]");
  if (f && t && f.dataset.lastIso && t.dataset.lastIso) {
    MOT.per = "custom"; MOT.from = f.dataset.lastIso; MOT.to = t.dataset.lastIso;
    if (MOT.to < MOT.from) { var s = MOT.from; MOT.from = MOT.to; MOT.to = s; }
    MOT.open = {}; render();
  }
});

/* The date button opens a month calendar: a green bar under a day means it is saved, amber means a finished day not pulled yet. */
function motMonthStart(iso) { return iso.slice(0, 8) + "01"; }
function motCalHtml() {
  var m0 = MOT.calMonth || motMonthStart(MOT.day), y = +m0.slice(0, 4), mo = +m0.slice(5, 7) - 1, first = new Date(y, mo, 1), pad = (first.getDay() + 6) % 7, n = new Date(y, mo + 1, 0).getDate();
  var h = '<div class="mot-cal-hd"><button class="mot-cal-nav" data-motcal="-1" aria-label="Previous month">&lsaquo;</button><b>' +
    esc(first.toLocaleDateString([], { month: "long", year: "numeric" })) + '</b><button class="mot-cal-nav" data-motcal="1" aria-label="Next month">&rsaquo;</button></div><div class="mot-cal-grid">' +
    "MTWTFSS".split("").map(function (x) { return "<i>" + x + "</i>"; }).join("");
  for (var p = 0; p < pad; p++) h += "<span></span>";
  var last = motYesterday();
  for (var d = 1; d <= n; d++) {
    var iso = rptIso(new Date(y, mo, d)), cls = (iso === MOT.day ? "on " : "") + (MOT.pulled[iso] ? "has " : iso <= last ? "miss " : "dim ");
    h += '<button class="' + cls + '" data-motday-pick="' + iso + '">' + d + "<em></em></button>";
  }
  return h + '</div><div class="mot-cal-lg"><span class="g">Saved</span><span class="a">Not pulled yet</span></div>' +
    '<div class="mot-cal-ft"><button class="btn sm" data-motcal-yday="1">Yesterday</button></div>';
}
function motCalClose() { MOT.calOpen = false; var el = document.getElementById("mot-cal"); if (el) { el.classList.add("closing"); setTimeout(function () { if (el.classList.contains("closing")) el.remove(); }, 130); } var b = document.querySelector(".mot-dt"); if (b) b.setAttribute("aria-expanded", "false"); }
function motCalPaint() {
  var el = document.getElementById("mot-cal"), btn = document.querySelector(".mot-dt");
  if (!btn) { motCalClose(); return; }
  if (el && el.classList.contains("closing")) { el.remove(); el = null; }
  if (!el) { el = document.createElement("div"); el.id = "mot-cal"; el.setAttribute("role", "dialog"); el.setAttribute("aria-label", "Pick a day"); document.body.appendChild(el); }
  el.innerHTML = motCalHtml();
  var r = btn.getBoundingClientRect(); el.style.left = Math.max(8, Math.min(r.left, window.innerWidth - 308)) + "px"; el.style.top = (r.bottom + 6) + "px";
  btn.setAttribute("aria-expanded", "true");
}
function motCalOpen() {
  MOT.calOpen = true; MOT.calMonth = motMonthStart(MOT.day); motCalPaint(); motCalLoadMonth();
}
function motCalLoadMonth() {
  var m0 = MOT.calMonth, y = +m0.slice(0, 4), mo = +m0.slice(5, 7) - 1, to = rptIso(new Date(y, mo + 1, 0));
  motLoad(m0, to).then(function () { if (MOT.calOpen) motCalPaint(); }, function () {});
}
document.addEventListener("keydown", function (e) {
  if (e.key === "Escape" && MOT.calOpen) motCalClose();
}, true);
document.addEventListener("mousedown", function (e) {
  if (!MOT.calOpen) return;
  if (!(e.target.closest && (e.target.closest("#mot-cal") || e.target.closest(".mot-dt")))) motCalClose();
});
document.addEventListener("click", function (e) {
  var b = e.target.closest && e.target.closest("[data-mot]");
  if (b) {
    var k = b.dataset.mot;
    if (k === "cal") { MOT.calOpen ? motCalClose() : motCalOpen(); return; }
    if (k === "pull") { motPullVisible(); return; }
    if (k === "all") { motDownloadAll(); return; }
    return;
  }
  var nav = e.target.closest && e.target.closest("[data-motcal]");
  if (nav) { var m0 = MOT.calMonth, d = new Date(+m0.slice(0, 4), +m0.slice(5, 7) - 1 + (+nav.dataset.motcal), 1); MOT.calMonth = rptIso(d); motCalPaint(); motCalLoadMonth(); return; }
  var pk = e.target.closest && e.target.closest("[data-motday-pick]");
  if (pk) { MOT.day = pk.dataset.motdayPick; MOT.pick = null; motCalClose(); render(); return; }
  var vw = e.target.closest && e.target.closest("[data-motcal-view]");
  if (vw) { MOT.view = vw.dataset.motcalView; MOT.pick = null; motCalClose(); render(); return; }
  if (e.target.closest && e.target.closest("[data-motcal-yday]")) { MOT.day = motYesterday(); MOT.pick = null; motCalClose(); render(); return; }
  var d2 = e.target.closest && e.target.closest("[data-motday]"); if (d2) { MOT.day = d2.dataset.motday; MOT.view = "day"; MOT.pick = null; render(); return; }
  var p2 = e.target.closest && e.target.closest("[data-motpick]"); if (p2) { MOT.pick = MOT.pick === p2.dataset.motpick ? null : p2.dataset.motpick; render(); }
});

/* ── Dashboard: total miles and external RPM, from Motive's totals ───────── */
// Per period: Motive's miles split Bag / Internal / External, external revenue, and RPM (revenue / ALL external bucket miles, deadhead included).
function motRollup(range) {
  var out = { total: 0, bag: 0, intf: 0, ext: 0, rev: 0, days: 0, brokers: {}, noLoadMiles: 0 };
  Object.keys(MOT.rows).forEach(function (k) {
    var p = k.split("|"), day = p[1]; if (day < range.from || day > range.to) return;
    var b = motBuckets(p[0], day); if (b.total == null) return;
    out.days++; out.total += b.total; out.bag += b.bag; out.intf += b.intf; out.ext += b.ext || 0;
    var eo = b.extOrders.filter(function (o) { return motNum(o.external_rate) != null; });
    if (!b.extOrders.length) { out.noLoadMiles += b.ext || 0; return; }
    var share = (b.ext || 0) / b.extOrders.length;
    b.extOrders.forEach(function (o) {
      var rate = motNum(o.external_rate) || 0, who = o.broker_name || o.customer_name || "(no broker)", x = out.brokers[who] = out.brokers[who] || { loads: 0, rev: 0, miles: 0 };
      x.loads++; x.rev += rate; x.miles += share; out.rev += rate;
    });
  });
  return out;
}
function motBrokerTable(r) {
  var list = Object.keys(r.brokers).map(function (k) { var x = r.brokers[k]; return { who: k, loads: x.loads, rev: x.rev, miles: x.miles, rpm: x.miles ? x.rev / x.miles : null }; }).sort(function (a, b) { return b.rev - a.rev; });
  if (!list.length) return "";
  return '<div class="rpt-card rpt-months"><div class="lbl">External RPM By Customer</div><table><thead><tr><th></th><th>Loads</th><th>Revenue</th><th>External Miles</th><th>RPM</th></tr></thead><tbody>' +
    list.map(function (x) { return "<tr><td>" + esc(x.who) + "</td><td>" + x.loads + "</td><td>" + rptMoney(x.rev) + "</td><td>" + Math.round(x.miles).toLocaleString() + "</td><td>" + (x.rpm ? fmtMoney(x.rpm) : "—") + "</td></tr>"; }).join("") +
    '</tbody></table><div class="rpt-foot">Each day\'s external miles are shared evenly between that day\'s external loads. ' +
    (r.noLoadMiles ? Math.round(r.noLoadMiles).toLocaleString() + " external miles were on days with no external load (shop, fuel, empty miles) and count in the total above." : "") + "</div></div>";
}
function vReports() {
  rptSavedLoad();
  if (!REP.data && !REP.loading && !REP.err) rptDataLoad(); else if (REP.stale && !REP.loading) rptDataLoad();
  // the same bar as Orders and Current Week (compact buttons, one primary on the right), then the cards scroll below it
  var h = toolbarHtml("Reports", {
    className: "orders-toolbar rpt-toolbar", context: rdxPeriodHtml(),
    secondary: '<button class="btn sm" data-report="dump" title="Every table in the database, as CSV files">Export CSV</button>',
    primary: '<button class="btn pri sm" id="rdx-addbtn" aria-haspopup="menu" aria-expanded="false">Add Card</button>'
  });
  h += '<div class="grid-wrap rpt-page">';
  if (REP.noSql) h += '<div class="note-bar">Saved reports are not set up in the database yet, so nothing can be saved yet. Run the saved reports SQL first.</div>';
  return h + rdxHtml() + "</div>";
}
/* ── Reports dashboard: totals across the top, Internal on the left, External on the right (2026-11-05) ─────────────
   Cards come from one list (RDX_CAT). Add Card puts a card that isn't showing back on; the x on a card takes it off; drag a card onto another
   card in the same group to move it. What shows, in what order, is saved in the saved row "__dashboard2" ({ v: 2, tot: [ids], int: [ids], ext: [ids] }).
   Miles: Total Miles is the ELD's total for the fleet; internal miles are the miles
   on bag and internal freight orders (a bag order with none typed uses its customer's standard miles); external miles are the rest of the ELD's
   miles (deadhead included). Each RPM is that side's revenue over its miles. */
var RDX = { eldKey: "", eldLoading: false, drag: null, addOpen: false };
// [id, title, kind ("num" or "list"), on the dashboard to start with]
var RDX_CAT = {
  tot: [["orders", "Total Orders Delivered", "num", 1], ["miles", "Total Miles", "num", 1], ["rpm", "Total RPM", "num", 1], ["rev", "Total Revenue", "num", 0], ["trucks", "Trucks Ran", "num", 0]],
  int: [["int_rpm", "Internal RPM", "num", 1], ["bag_n", "Bag Orders By Customer", "list", 1], ["bag_mi", "Mileage By Bag Customer", "list", 1],
    ["int_orders", "Internal Orders Delivered", "num", 0], ["bag_orders", "Bag Orders Delivered", "num", 0], ["xfer_orders", "Internal Freight Delivered", "num", 0],
    ["int_miles", "Internal Miles", "num", 0], ["int_rev", "Internal Revenue", "num", 0], ["pallets", "Bag Pallets", "num", 0], ["xfer_dept", "Internal Freight By Department", "list", 0]],
  ext: [["ext_rpm", "External RPM", "num", 1], ["ext_rev", "External Revenue", "num", 1], ["ext_n", "Orders By Customer", "list", 1],
    ["ext_orders", "External Orders Delivered", "num", 0], ["ext_miles", "External Miles", "num", 0], ["ext_avg", "Average Rate Per Load", "num", 0], ["ext_rev_c", "Revenue By Customer", "list", 0]]
};
var RDX_GROUPS = [["tot", "Totals"], ["int", "Internal"], ["ext", "External"]];
function rdxCard(id) { var hit = null; Object.keys(RDX_CAT).forEach(function (g) { RDX_CAT[g].forEach(function (c) { if (c[0] === id) hit = { g: g, id: c[0], title: c[1], kind: c[2] }; }); }); return hit; }
function rdxOrderRow() { return (REP.saved || []).filter(function (r) { return r.name === "__dashboard2"; })[0] || null; }
// The cards showing in a group, in order.
function rdxOrder(g) {
  var row = rdxOrderRow(), cfg = row && row.config || {}, ids = RDX_CAT[g].map(function (c) { return c[0]; });
  var defs = RDX_CAT[g].filter(function (c) { return c[3]; }).map(function (c) { return c[0]; });
  var saved = Array.isArray(cfg[g]) ? cfg[g].filter(function (id) { return ids.indexOf(id) >= 0; }) : null;
  if (!saved) return defs;
  // a layout saved before cards could be taken off was only an order: every starting card still shows
  return cfg.v === 2 ? saved : saved.concat(defs.filter(function (id) { return saved.indexOf(id) < 0; }));
}
var RDX_SAVE = Promise.resolve();
function rdxOrderSave(g, order) {
  var row = rdxOrderRow(), cfg = { v: 2 };
  RDX_GROUPS.forEach(function (x) { cfg[x[0]] = x[0] === g ? order : rdxOrder(x[0]); });
  if (row) row.config = cfg; else REP.saved = (REP.saved || []).concat([{ id: null, name: "__dashboard2", config: cfg }]);
  RDX_SAVE = RDX_SAVE.then(function () {
    var r = rdxOrderRow(), body = { name: "__dashboard2", config: r.config };
    if (r.id) body.id = r.id;
    return api("saved-report", body).then(function (res) { var rr = rdxOrderRow(); if (rr && res && res.id) rr.id = res.id; });
  }).catch(function (err) { toast("The dashboard didn't save: " + err.message, true); });
}
function rdxRemove(id) {
  var c = rdxCard(id); if (!c) return;
  rdxOrderSave(c.g, rdxOrder(c.g).filter(function (x) { return x !== id; }));
  render(); toast(c.title + " removed");
}
function rdxAdd(id) { var c = rdxCard(id); if (!c) return; rdxOrderSave(c.g, rdxOrder(c.g).concat([id])); rdxAddClose(); render(); }
function rdxPrev(r) {
  var a = new Date(r.from + "T12:00:00"), b = new Date(r.to + "T12:00:00"), n = Math.round((b - a) / 864e5) + 1;
  var e = new Date(a); e.setDate(e.getDate() - 1); var s = new Date(e); s.setDate(s.getDate() - n + 1);
  return { from: rptIso(s), to: rptIso(e) };
}
// The ELD days for this period and the one before it (read from the saved days; nothing is pulled from the ELD here).
function rdxEld(r, p) {
  var key = p.from + "|" + r.to;
  if (RDX.eldKey === key || RDX.eldLoading) return;
  RDX.eldLoading = true;
  motLoad(p.from, r.to).then(function () {}, function () {}).then(function () { RDX.eldKey = key; RDX.eldLoading = false; if (SEC === "reports") render(); });
}
function rdxFigure(r) {
  var o = { n: 0, nInt: 0, nBag: 0, nXfer: 0, nExt: 0, intMi: 0, intRev: 0, extRev: 0, pallets: 0, bagN: {}, bagMi: {}, extN: {}, extRevC: {}, deptN: {}, eld: 0, trucks: 0 };
  (REP.data || []).forEach(function (x) {
    var d = String(x.delivery_date || "").slice(0, 10); if (!d || d < r.from || d > r.to) return;
    o.n++;
    if (x.order_type === "External") { o.nExt++; o.extRev += x.revenue || 0; o.extN[x.party] = (o.extN[x.party] || 0) + 1; o.extRevC[x.party] = (o.extRevC[x.party] || 0) + (x.revenue || 0); return; }
    var bag = x.order_type === "Bag Order", mi = rptNum(x.miles); if (mi == null && bag) mi = rptNum(x.customer_standard_miles);
    o.nInt++; o.intMi += mi || 0; o.intRev += x.revenue || 0;
    if (bag) { o.nBag++; o.pallets += rptNum(x.pallet_count) || 0; var c = x.customer || "(no customer)"; o.bagN[c] = (o.bagN[c] || 0) + 1; o.bagMi[c] = (o.bagMi[c] || 0) + (mi || 0); }
    else { o.nXfer++; var dp = x.pivot_department || x.department || "(no department)"; o.deptN[dp] = (o.deptN[dp] || 0) + 1; }
  });
  var tr = {};
  Object.keys(MOT.rows).forEach(function (k) { var p = k.split("|"); if (p[1] >= r.from && p[1] <= r.to) { o.eld += motNum(MOT.rows[k].miles) || 0; tr[p[0]] = 1; } });
  o.trucks = Object.keys(tr).length;
  // finished days in the period whose ELD miles aren't saved yet: miles (and so RPM) are short until they are pulled
  var last = motYesterday(), endE = r.to < last ? r.to : last;
  o.unpulled = r.from > endE ? 0 : motDaysBetween(r.from, endE).filter(function (d) { return !MOT.pulled[d]; }).length;
  o.extMi = Math.max(0, o.eld - o.intMi);
  o.rpm = o.eld ? (o.intRev + o.extRev) / o.eld : null;
  o.intRpm = o.intMi ? o.intRev / o.intMi : null;
  o.extRpm = o.extMi ? o.extRev / o.extMi : null;
  o.extAvg = o.nExt ? o.extRev / o.nExt : null;
  return o;
}
function rdxNum(n, d) { return n == null || !isFinite(n) ? "—" : n.toLocaleString(undefined, { minimumFractionDigits: d || 0, maximumFractionDigits: d || 0 }); }
function rdxMoney(n) { return n == null ? "—" : fmtMoney(n); }
// A number card's value, and what to compare it with: [shown value, raw value for the change, line under it (null = the change)]
function rdxValue(id, o) {
  switch (id) {
    case "orders": return [rdxNum(o.n), o.n];
    case "miles": return [rdxNum(o.eld), o.eld];
    case "rpm": return [rdxMoney(o.rpm, 2), o.rpm];
    case "rev": return [rdxMoney(o.intRev + o.extRev), o.intRev + o.extRev];
    case "trucks": return [rdxNum(o.trucks), o.trucks];
    case "int_rpm": return [rdxMoney(o.intRpm, 2), o.intRpm, rdxNum(o.nInt) + " orders · " + rdxNum(o.intMi) + " mi · " + rdxMoney(o.intRev)];
    case "int_orders": return [rdxNum(o.nInt), o.nInt];
    case "bag_orders": return [rdxNum(o.nBag), o.nBag];
    case "xfer_orders": return [rdxNum(o.nXfer), o.nXfer];
    case "int_miles": return [rdxNum(o.intMi), o.intMi];
    case "int_rev": return [rdxMoney(o.intRev), o.intRev];
    case "pallets": return [rdxNum(o.pallets), o.pallets];
    case "ext_rpm": return [rdxMoney(o.extRpm, 2), o.extRpm, rdxNum(o.nExt) + " orders · " + rdxNum(o.extMi) + " mi"];
    case "ext_rev": return [rdxMoney(o.extRev), o.extRev];
    case "ext_orders": return [rdxNum(o.nExt), o.nExt];
    case "ext_miles": return [rdxNum(o.extMi), o.extMi];
    case "ext_avg": return [rdxMoney(o.extAvg), o.extAvg];
  }
  return ["—", null];
}
function rdxListMap(id, o) { return { bag_n: [o.bagN, ""], bag_mi: [o.bagMi, " mi"], ext_n: [o.extN, ""], ext_rev_c: [o.extRevC, "$"], xfer_dept: [o.deptN, ""] }[id]; }
function rdxCmp(cur, old, days) {
  if (cur == null || old == null || !old) return "";
  var p = Math.round((cur - old) / Math.abs(old) * 100);
  return '<span class="rc-cmp ' + (p === 0 ? "flat" : p > 0 ? "up" : "down") + '"><b>' + (p === 0 ? "= no change" : (p > 0 ? "&uarr; " : "&darr; ") + Math.abs(p) + "%") + "</b> vs the " + (days === 1 ? "day" : days + " days") + " before</span>";
}
// A ranked list: the name and its count (or miles, or dollars), most first.
// "N more" opens the whole list on that card (it was plain text, so the rest couldn't be seen); "Show Less" folds it back.
var RDX_OPEN = {};
document.addEventListener("click", function (e) {
  var b = e.target.closest && e.target.closest("[data-rdxmore]"); if (!b) return;
  var id = b.getAttribute("data-rdxmore"); RDX_OPEN[id] = !RDX_OPEN[id]; render();
});
function rdxList(map, unit, id) {
  var list = Object.keys(map).map(function (k) { return [k, map[k]]; }).sort(function (a, b) { return b[1] - a[1] || a[0].localeCompare(b[0]); }), open = id && RDX_OPEN[id], top = open ? list : list.slice(0, 12);
  if (!top.length) return '<div class="rdx-sub">None in these dates</div>';
  return '<div class="rdx-list">' + top.map(function (x) {
    return '<span class="rdx-nm" title="' + esc(x[0]) + '">' + esc(x[0]) + '</span><span class="rdx-v">' + (unit === "$" ? rdxMoney(x[1]) : rdxNum(x[1]) + unit) + "</span>";
  }).join("") + "</div>" + (list.length > 12 && id ? '<button type="button" class="rdx-sub rdx-more" data-rdxmore="' + esc(id) + '">' + (open ? "Show Less" : (list.length - 12) + " More") + "</button>"
    : list.length > top.length ? '<div class="rdx-sub">' + (list.length - top.length) + " more</div>" : "");
}
// cards whose numbers use the ELD's miles
var RDX_ELD = { miles: 1, rpm: 1, trucks: 1, ext_rpm: 1, ext_miles: 1 };
function rdxCardHtml(g, id, o, b, days) {
  var c = rdxCard(id), body;
  if (c.kind === "num") {
    var v = rdxValue(id, o), sub = v[2] != null ? v[2] : rdxCmp(v[1], rdxValue(id, b)[1], days);
    if (RDX_ELD[id] && o.unpulled) sub = '<span class="rdx-warn">' + o.unpulled + " day" + (o.unpulled === 1 ? "" : "s") + " not pulled from the ELD</span>";
    body = '<div class="rdx-big">' + v[0] + '</div><div class="rdx-sub">' + (sub || "&nbsp;") + "</div>";
  }
  else { var m = rdxListMap(id, o); body = rdxList(m[0], m[1], id); }
  return '<section class="rdx-card' + (c.kind === "list" ? " list" : "") + '" data-rdx="' + g + "|" + id + '"><div class="rdx-hd"><h3>' + esc(c.title) + '</h3><span class="rdx-acts">' +
'<button type="button" class="rdx-x" data-rdxdel="' + id + '" title="Remove from the dashboard" aria-label="Remove ' + esc(c.title) + '">&times;</button></span></div>' + body + "</section>";
}
function rdxGroupHtml(g, o, b, days) {
  var ids = rdxOrder(g);
  return '<div class="rdx-g rdx-g-' + g + '" data-rdxg="' + g + '">' + (ids.length ? ids.map(function (id) { return rdxCardHtml(g, id, o, b, days); }).join("") : '<div class="rdx-none">No cards</div>') + "</div>";
}
function rdxHtml() {
  if (REP.err) return '<div class="note-bar">' + esc(REP.err) + "</div>";
  if (!REP.data) return '<div class="empty">Reading the report data…</div>';
  var r = rptDashRange(), p = rdxPrev(r), days = Math.round((new Date(r.to + "T12:00:00") - new Date(r.from + "T12:00:00")) / 864e5) + 1;
  rdxEld(r, p);
  var o = rdxFigure(r), b = rdxFigure(p), h = '<div class="rdx">';
  if (rdxOrder("tot").length) h += rdxGroupHtml("tot", o, b, days);
  return h + '<div class="rdx-cols"><div class="rdx-col"><div class="rdx-colh int">Internal</div>' + rdxGroupHtml("int", o, b, days) + "</div>" +
    '<div class="rdx-col"><div class="rdx-colh ext">External</div>' + rdxGroupHtml("ext", o, b, days) + "</div></div></div>";
}
// The period: a dropdown and the two dates, in the toolbar.
function rdxPeriodHtml() {
  var r = rptDashRange();
  return '<select id="rpt-per" class="rpt-persel" aria-label="Period">' + [["month", "This Month"], ["3m", "Last 3 Months"], ["ytd", "Year to Date"], ["custom", "Custom"]].map(function (x) {
      return '<option value="' + x[0] + '"' + (REP.per === x[0] ? " selected" : "") + ">" + x[1] + "</option>"; }).join("") + "</select>" +
    '<input type="text" inputmode="numeric" placeholder="MM/DD/YYYY" data-smartdate data-rptdfrom class="rpt-date" data-last-iso="' + r.from + '" value="' + esc(isoToMdy(r.from)) + '">' +
    '<span class="lbl">to</span><input type="text" inputmode="numeric" placeholder="MM/DD/YYYY" data-smartdate data-rptdto class="rpt-date" data-last-iso="' + r.to + '" value="' + esc(isoToMdy(r.to)) + '">';
}
/* Add Card: a list under the button of every card that isn't showing, by group. */
function rdxAddClose() { RDX.addOpen = false; var el = document.getElementById("rdx-add"); if (el) el.remove(); var b = document.getElementById("rdx-addbtn"); if (b) b.setAttribute("aria-expanded", "false"); }
function rdxAddOpen() {
  rdxAddClose();
  var btn = document.getElementById("rdx-addbtn"); if (!btn) return;
  var h = "";
  RDX_GROUPS.forEach(function (x) {
    var on = rdxOrder(x[0]), off = RDX_CAT[x[0]].filter(function (c) { return on.indexOf(c[0]) < 0; });
    if (off.length) h += '<div class="rdx-addh">' + x[1] + "</div>" + off.map(function (c) { return '<button type="button" data-rdxadd="' + c[0] + '">' + esc(c[1]) + "</button>"; }).join("");
  });
  var m = document.createElement("div"); m.id = "rdx-add"; m.className = "ctxmenu rdx-addm"; m.setAttribute("role", "menu");
  m.innerHTML = h || '<div class="rdx-addh">Every card is on the dashboard</div>';
  document.body.appendChild(m);
  var r = btn.getBoundingClientRect(), w = m.offsetWidth;
  m.style.left = Math.max(8, Math.min(r.right - w, window.innerWidth - w - 8)) + "px"; m.style.top = (r.bottom + 6) + "px";
  RDX.addOpen = true; btn.setAttribute("aria-expanded", "true");
}
document.addEventListener("click", function (e) {
  var t = e.target;
  if (t.closest && t.closest("#rdx-addbtn")) { RDX.addOpen ? rdxAddClose() : rdxAddOpen(); return; }
  var a = t.closest && t.closest("[data-rdxadd]"); if (a) { rdxAdd(a.dataset.rdxadd); return; }
  var d = t.closest && t.closest("[data-rdxdel]"); if (d) { rdxRemove(d.dataset.rdxdel); return; }
  if (RDX.addOpen && !(t.closest && t.closest("#rdx-add"))) rdxAddClose();
});
document.addEventListener("keydown", function (e) { if (e.key === "Escape" && RDX.addOpen) rdxAddClose(); }, true);
// Drag a card onto another card in the same group: it takes that card's place. Pointer events, so a mouse, a pen and a finger all work
// (a finger has to hold still for a moment first, so a swipe still scrolls the page).
function rdxClearOver() { [].forEach.call(document.querySelectorAll(".rdx-card.over"), function (x) { x.classList.remove("over"); }); }
function rdxOverCard(x, y) {
  var el = document.elementFromPoint(x, y), c = el && el.closest && el.closest(".rdx-card");
  return c && RDX.drag && c.dataset.rdx.split("|")[0] === RDX.drag.g && c.dataset.rdx.split("|")[1] !== RDX.drag.id ? c : null;
}
function rdxDragStart() {
  var d = RDX.drag; d.on = true; d.el.classList.add("dragging"); document.body.classList.add("rdx-dragging");
}
function rdxDragEnd(drop) {
  var d = RDX.drag; if (!d) return;
  clearTimeout(d.hold); RDX.drag = null;
  document.body.classList.remove("rdx-dragging"); if (d.el) d.el.classList.remove("dragging");
  var over = document.querySelector(".rdx-card.over"); rdxClearOver();
  if (!drop || !d.on || !over) return;
  var target = over.dataset.rdx.split("|")[1], cur = rdxOrder(d.g), from = cur.indexOf(d.id), to = cur.indexOf(target);
  var order = cur.filter(function (id) { return id !== d.id; });
  order.splice(order.indexOf(target) + (from < to ? 1 : 0), 0, d.id);
  rdxOrderSave(d.g, order); render();
}
document.addEventListener("pointerdown", function (e) {
  var c = e.button === 0 && e.target.closest && !e.target.closest("button,[role=button]") && e.target.closest(".rdx-card"); if (!c) return;
  var p = c.dataset.rdx.split("|");
  RDX.drag = { g: p[0], id: p[1], el: c, x: e.clientX, y: e.clientY, on: false, touch: e.pointerType !== "mouse", hold: null };
  if (RDX.drag.touch) RDX.drag.hold = setTimeout(function () { if (RDX.drag && !RDX.drag.on) rdxDragStart(); }, 350);
});
document.addEventListener("pointermove", function (e) {
  var d = RDX.drag; if (!d) return;
  var far = Math.abs(e.clientX - d.x) + Math.abs(e.clientY - d.y) > 6;
  if (!d.on) { if (!far) return; if (d.touch) { rdxDragEnd(false); return; } rdxDragStart(); }
  e.preventDefault();
  var c = rdxOverCard(e.clientX, e.clientY);
  if (!c) rdxClearOver(); else if (!c.classList.contains("over")) { rdxClearOver(); c.classList.add("over"); }
});
document.addEventListener("pointerup", function () { if (RDX.drag) rdxDragEnd(true); });
document.addEventListener("pointercancel", function () { if (RDX.drag) rdxDragEnd(false); });
// once a finger drag has started, the page must not scroll under it
document.addEventListener("touchmove", function (e) { if (RDX.drag && RDX.drag.on) e.preventDefault(); }, { passive: false });
document.addEventListener("keydown", function (e) { if (e.key === "Escape" && RDX.drag) rdxDragEnd(false); }, true);
/* ── Billing → Internal Transfers ─────────────────────────────────────────
   Every delivered bag and internal freight order carries a dollar amount (miles × the Internal Rate). Roughly once a week
   (sometimes mid-week) all departments are transferred together. This tab lists what is due since the last transfer, by
   department and truck, up to a chosen delivery date; Mark Transfer Done saves it as one batch with your batch number, and
   those orders drop off the list for good. Undo removes a batch and its orders become due again. */
var TRF = { loaded: false, loading: false, err: "", batches: [], done: {}, amt: {}, adj: {}, from: "", through: "", past: false, open: {}, lines: {} };
function trfLoad() {
  if (TRF.loading) return; TRF.loading = true;
  api("transfer/list", {}).then(function (r) {
    TRF.batches = (r && r.batches) || []; TRF.done = {}; ((r && r.done) || []).forEach(function (id) { TRF.done[id] = 1; }); TRF.err = "";
    // What each transferred order was sent for, and what has been adjusted since (so a later change to the cost can be seen).
    TRF.amt = {}; ((r && r.amounts) || []).forEach(function (x) { TRF.amt[x.id] = { amount: Number(x.amount) || 0, batch_no: x.batch_no }; });
    TRF.adj = {}; ((r && r.adjusted) || []).forEach(function (x) { TRF.adj[x.id] = Number(x.diff) || 0; });
  }, function (e) { TRF.err = /function|schema|relation|does not exist/i.test(e.message) ? "Transfers are not set up in the database yet. Run the transfers SQL first." : e.message; })
    .then(function () { TRF.loaded = true; TRF.loading = false; if (SUB === "transfers" || SUB === "int" || SUB === "xfer") render(); });
}
function trfDay(ts) { return rptIso(new Date(ts)); }   // the local calendar day a timestamp falls on
function trfDept(v) { v = String(v == null ? "" : v).trim(); return !v ? "(no department)" : /^\d+$/.test(v) ? "Dept " + v : v; }
function trfMoney(n) { return fmtMoney(n); }
/* What is due: delivered, not cancelled, bag or internal freight, not in a batch yet, delivered inside the From and Through dates (no From = everything not transferred yet).
   Also, for orders ALREADY transferred: if the cost has changed since (or the order was cancelled), the difference is flagged, and it goes out as an adjustment (plus or
   minus) in the next transfer when the order's delivery date is inside the same dates. "late" lists orders that were delivered on or before the last transfer's last day but
   were not in it (no cost then): they are in the total, and flagged so it doesn't come as a surprise. */
/* The year the page shows: this year unless another is picked (not remembered, so on Jan 1 it opens on the new year by itself).
   Due now, Missing a cost, the totals and Past transfers all count only deliveries in that year. */
function trfYear() { return TRF.year || TODAY.slice(0, 4); }
function trfYears() {
  var ys = {}; ys[TODAY.slice(0, 4)] = 1;
  (REP.data || []).forEach(function (r) { if ((r.order_type === "Bag Order" || r.order_type === "Internal Freight") && r.delivery_date) ys[String(r.delivery_date).slice(0, 4)] = 1; });
  return Object.keys(ys).sort().reverse();
}
function trfDue() {
  var thru = TRF.through || motYesterday(), last = TRF.batches[0], lastThru = last ? String(last.through_date).slice(0, 10) : "", yr = trfYear();
  var out = { lines: [], missing: [], late: [], changes: [], adjust: [], depts: {}, total: 0, miles: 0, from: "" };
  // the year shown, plus (no From date) last year's deliveries made after the last transfer, so late-December loads still come due in January
  var carry = function (d) { return !TRF.from && lastThru && d > lastThru && d.slice(0, 4) === String(+yr - 1); };
  var inRange = function (d) { return !!d && (d.slice(0, 4) === yr || carry(d)) && d <= thru && !(TRF.from && d < TRF.from); };
  var bump = function (dep, trk, amt, mi, adj) {
    var D = out.depts[dep] = out.depts[dep] || { orders: 0, adj: 0, miles: 0, amount: 0, trucks: {} };
    D.miles += mi; D.amount += amt; if (adj) D.adj++; else D.orders++;
    var T = D.trucks[trk] = D.trucks[trk] || { orders: 0, adj: 0, miles: 0, amount: 0 };
    T.miles += mi; T.amount += amt; if (adj) T.adj++; else T.orders++;
  };
  (REP.data || []).forEach(function (r) {
    if (r.order_type !== "Bag Order" && r.order_type !== "Internal Freight") return;
    var d = r.delivery_date ? String(r.delivery_date).slice(0, 10) : "", id = r.order_id, dep = trfDept(r.pivot_department), trk = r.truck_number || "(no truck)", mi = rptNum(r.miles) || 0;
    var oo = id ? order(id) : null, no = r.rexius_order_no || r.broker_load_no || (oo && oo.transfer_no) || "";
    if (id && TRF.done[id]) {
      var rec = TRF.amt[id]; if (!rec) return;
      var was = rec.amount + (TRF.adj[id] || 0), cur = r.stage === "cancelled" ? 0 : (rptNum(r.internal_freight_amount) || 0);
      if (Math.abs(cur - was) < 0.005) return;
      var A = { order_id: id, no: no, department: dep, truck_number: trk, delivery_date: d, miles: mi, from_amount: was, to_amount: cur, diff: Math.round((cur - was) * 100) / 100, batch_no: rec.batch_no, inRange: inRange(d) };
      out.changes.push(A);
      if (A.inRange) { out.adjust.push(A); out.total += A.diff; if (!out.from || d < out.from) out.from = d; bump(dep, trk, A.diff, 0, true); }
      return;
    }
    if (r.stage === "cancelled" || !inRange(d)) return;
    var amt = rptNum(r.internal_freight_amount);
    if (!(amt > 0)) { out.missing.push({ truck: trk, no: no }); return; }
    var L = { order_id: id, no: no, department: dep, truck_number: trk, delivery_date: d, miles: mi, amount: amt };
    out.lines.push(L); out.total += amt; out.miles += mi; if (!out.from || d < out.from) out.from = d;
    if (lastThru && d <= lastThru) out.late.push(L);
    bump(dep, trk, amt, mi, false);
  });
  return out;
}
function trfSigned(n) { return (n < 0 ? "\u2212" : "+") + trfMoney(Math.abs(n)); }
function trfAgo(iso) {
  var n = Math.round((new Date(TODAY + "T12:00:00") - new Date(String(iso).slice(0, 10) + "T12:00:00")) / 864e5);
  return n <= 0 ? "today" : n === 1 ? "yesterday" : n + " days ago";
}
/* Missing a cost, app wide: every delivered bag order and internal freight load (the 2025 history aside) that isn't transferred and has no cost,
   so it can't go in a transfer. The tile opens a window to type the miles (the cost follows the Internal Rate) or a cost; Save writes them the same
   way Sync Delivery Dates does, and those orders show as due. */
function trfNoCost() {
  var last = motYesterday();
  return orders().filter(function (o) {
    var d = String(o.delivery_date || "").slice(0, 10);
    return motIsInternal(o) && !isHistorical(o) && o.stage !== "cancelled" && d && d <= last && d.slice(0, 4) === trfYear() && !TRF.done[o.id] && !(motNum(o.internal_freight_amount) > 0);
  }).sort(function (a, b) { return String(b.delivery_date).localeCompare(String(a.delivery_date)) || String(a.truck_number || "").localeCompare(String(b.truck_number || ""), undefined, { numeric: true }); });
}
var NC = { month: "", edit: {} };
function ncOpen() {
  var list = trfNoCost();
  if (!list.length) { toast("Every delivered order has a cost."); return; }
  NC.edit = {}; NC.month = "";
  var months = {}; list.forEach(function (o) { var k = String(o.delivery_date).slice(0, 7); months[k] = (months[k] || 0) + 1; });
  openModal('<div class="modal-hd nc-hd"><h2>Missing miles or cost · ' + trfYear() + '</h2><select id="nc-month" class="rb-sel" aria-label="Month"><option value="">All months (' + list.length + ")</option>" +
    Object.keys(months).sort().reverse().map(function (k) { return '<option value="' + k + '">' + RPT_MON[+k.slice(5, 7) - 1] + " " + k.slice(0, 4) + " (" + months[k] + ")</option>"; }).join("") + "</select></div>" +
    '<div class="modal-body nc-body"><p class="mrv-lead">Delivered bag orders and internal freight with no cost yet, so they aren\'t in any transfer. Type the miles and the cost follows the Internal Rate, or type the cost. Save, and they show as due on Internal Transfers.</p><div id="nc-list"></div></div>' +
    '<div class="modal-ft"><span class="nc-ct" id="nc-ct"></span><span style="flex:1"></span><button class="btn" id="modal-cancel">Close</button><button class="btn pri" id="nc-save">Save</button></div>');
  $("#modal").classList.add("wide-modal", "nc-modal");
  MODAL_DIRTY = function () {
    var n = Object.keys(NC.edit).filter(function (id) { var e = NC.edit[id]; return (e.m != null && e.m > 0) || (e.c != null && e.c > 0); }).length;
    return n ? "Close without saving the miles / costs you typed for " + n + " order" + (n === 1 ? "" : "s") + "?" : "";
  };
  ncPaint();
}
function ncPaint() {
  var list = trfNoCost().filter(function (o) { return !NC.month || String(o.delivery_date).slice(0, 7) === NC.month; }), cur = "", h = "";
  h += '<table class="data nc-tbl"><colgroup><col style="width:92px"><col style="width:64px"><col style="width:120px"><col><col style="width:140px"><col style="width:96px"><col style="width:110px"></colgroup>' +
    "<thead><tr><th>Delivered</th><th>Truck</th><th>Type</th><th>Order</th><th>Department</th><th class=\"n\">Miles</th><th class=\"n\">Cost</th></tr></thead><tbody>";
  list.slice(0, 600).forEach(function (o) {
    var mk = String(o.delivery_date).slice(0, 7), e = NC.edit[o.id] || {}, lab = syncOrderLabel(o), m = e.m != null ? e.m : motNum(o.miles);
    if (mk !== cur) { cur = mk; h += '<tr class="nc-mo"><td colspan="7">' + RPT_MON[+mk.slice(5, 7) - 1] + " " + mk.slice(0, 4) + "</td></tr>"; }
    var auto = m != null ? motFreightCost(m) : null;
    h += "<tr><td>" + esc(isoToMdy(String(o.delivery_date).slice(0, 10))) + "</td><td>" + esc(o.truck_number || "—") + '</td><td><span class="mot-tag ' + (o.is_transfer ? "i" : "b") + '">' + (o.is_transfer ? "Internal freight" : "Bag order") + "</span></td>" +
      '<td class="nc-ord"><b>' + esc(o.is_transfer ? (o.transfer_no || "") : (o.rexius_order_no || "No order #")) + "</b> <span>" + esc(o.is_transfer ? (o.notes || "Internal freight") : (lab[1] || "")) + "</span></td>" +
      "<td>" + esc(o.is_transfer ? (o.transfer_department_name || "") : trfDept(o.department)) + "</td>" +
      '<td><input class="mrv-in nc-in" data-nc="' + o.id + '|m" inputmode="decimal" aria-label="Miles" value="' + (e.m != null ? e.m : (motNum(o.miles) != null ? o.miles : "")) + '"></td>' +
      '<td><input class="mrv-in nc-in" data-nc="' + o.id + '|c" inputmode="decimal" aria-label="Cost" value="' + (e.c != null ? e.c : "") + '" placeholder="' + (auto != null ? fmtMoney(auto) : "") + '"></td></tr>';
  });
  if (list.length > 600) h += '<tr><td colspan="7" class="rpt-none">The first 600 of ' + list.length + " are shown. Pick a month to see the rest.</td></tr>";
  $("#nc-list").innerHTML = h + "</tbody></table>";
  ncCount();
}
function ncCount() {
  var n = Object.keys(NC.edit).filter(function (id) { var e = NC.edit[id]; return (e.m != null && e.m > 0) || (e.c != null && e.c > 0); }).length, el = $("#nc-ct");
  if (el) el.textContent = n ? n + " order" + (n === 1 ? "" : "s") + " to save" : "";
}
document.addEventListener("input", function (e) {
  var el = e.target.closest && e.target.closest("[data-nc]"); if (!el) return;
  var p = el.dataset.nc.split("|"), v = el.value.replace(/[^0-9.]/g, ""), n = v === "" || v === "." ? null : Number(v), ed = NC.edit[p[0]] = NC.edit[p[0]] || {};
  if (p[1] === "m") { ed.m = n; var c = document.querySelector('[data-nc="' + p[0] + '|c"]'), auto = n != null ? motFreightCost(n) : null; if (c) c.placeholder = auto != null ? fmtMoney(auto) : ""; }
  else ed.c = n;
  ncCount();
});
document.addEventListener("change", function (e) {
  if (e.target.id === "nc-month") { NC.month = e.target.value; ncPaint(); }
  else if (e.target.matches && e.target.matches("select[data-trfyear]")) { TRF.year = e.target.value === TODAY.slice(0, 4) ? "" : e.target.value; TRF.from = ""; TRF.through = ""; TRF.open = {}; render(); }
});
document.addEventListener("click", function (e) {
  if (e.target.closest && e.target.closest("[data-trf-nocost]")) { ncOpen(); return; }
  if (!(e.target.closest && e.target.closest("#nc-save"))) return;
  var jobs = Object.keys(NC.edit).map(function (id) { return { id: id, e: NC.edit[id] }; }).filter(function (j) { return (j.e.m != null && j.e.m > 0) || (j.e.c != null && j.e.c > 0); });
  if (!jobs.length) { toast("Type miles or a cost first.", true); return; }
  var btn = $("#nc-save"); btn.disabled = true; busyStart("Saving costs…");
  var i = 0, failed = 0;
  (function next() {
    if (i >= jobs.length) {
      busyEnd();
      return reload().then(function () { REP.stale = true; rptDataLoad(); closeModal(); toast("Saved " + (jobs.length - failed) + " order" + (jobs.length - failed === 1 ? "" : "s") + (failed ? " · " + failed + " failed" : ""), failed > 0); render(); });
    }
    var j = jobs[i++], body = { order_id: j.id };
    if (j.e.m != null && j.e.m > 0) body.miles = String(j.e.m);
    if (j.e.c != null && j.e.c > 0) body.freight_amount = String(j.e.c);
    api("freight", body).then(function () { return body.miles ? api("order/update", { id: j.id, miles_confirmed_at: new Date().toISOString() }) : null; })
      .catch(function (err) { failed++; console.error(err); }).then(next);
  })();
});
// A due order's second label: the bag customer, or the internal freight load's Load Info.
function trfLineWhat(l) {
  var o = l.order_id ? order(l.order_id) : null; if (!o) return "";
  return o.is_transfer ? (o.notes || "") : (o.customer_name || (o.customer_party_id && party(o.customer_party_id) ? party(o.customer_party_id).name : ""));
}
/* The page, top to bottom: what is ready to transfer and through which delivery date; delivered orders with no cost (they can't go
   out until they have one: Add Miles And Costs); what goes out, one row per department, open one for its orders (click an order to
   open it); past transfers. */
function vTransfers() {
  if (!REP.data && !REP.loading && !REP.err) rptDataLoad(); else if (REP.stale && !REP.loading) rptDataLoad();
  if (!TRF.loaded && !TRF.loading) trfLoad();
  var yr = trfYear(), cur = yr === TODAY.slice(0, 4);
  if (!TRF.through || TRF.through.slice(0, 4) !== yr) TRF.through = cur ? motYesterday() : yr + "-12-31";
  var h = toolbarHtml("Internal Transfers", {
    className: "orders-toolbar rpt-toolbar",
    context: '<select class="btn trf-year" data-trfyear aria-label="Year">' + trfYears().map(function (y) { return '<option value="' + y + '"' + (y === yr ? " selected" : "") + ">" + y + "</option>"; }).join("") + "</select>",
    secondary: '<button class="btn sm" data-trf="csv" title="What is due, one line per order, as a CSV">Download CSV</button>',
    primary: '<button class="btn pri sm" data-trf="mark">Mark Transfer Done</button>'
  }) + '<div class="grid-wrap rpt-page trf-page">';
  if (TRF.err) return h + '<div class="note-bar">' + esc(TRF.err) + "</div></div>";
  if (REP.err) return h + '<div class="note-bar">Couldn\'t load the orders: ' + esc(REP.err) + "</div></div>";
  if (!REP.data || !TRF.loaded) return h + '<div class="empty">Loading…</div></div>';
  // a transfer belongs to the year of the last delivery date it covers
  var yrBatches = TRF.batches.filter(function (b) { return String(b.through_date).slice(0, 4) === yr; }), yrSent = yrBatches.reduce(function (a, b) { return a + (Number(b.total) || 0); }, 0);
  var due = trfDue(), last = cur ? TRF.batches[0] : yrBatches[0];
  var nOrd = due.lines.length, nAdj = due.adjust.length, any = nOrd || nAdj, noCost = trfNoCost().length;
  var days = last ? Math.round((new Date(TODAY + "T12:00:00") - new Date(trfDay(last.done_at) + "T12:00:00")) / 864e5) : null;
  var plural = function (n, w) { return n.toLocaleString() + " " + w + (n === 1 ? "" : "s"); };
  h += '<section class="trf-hero"><div class="trf-amt"><span class="lbl">Ready to transfer</span><b>' + trfMoney(due.total) + "</b>" +
    "<span>" + (any ? plural(nOrd, "order") + (nAdj ? " and " + plural(nAdj, "cost change") : "") + " delivered " + esc(isoToMdy(due.from)) + " through " + esc(isoToMdy(TRF.through)) : "Nothing to transfer through " + esc(isoToMdy(TRF.through))) + "</span></div>" +
    '<div class="trf-thru"><span class="lbl">Delivered through</span><div class="trf-range">' + (cur ? '<span class="rpt-seg" role="group" aria-label="Through">' +
      [[motYesterday(), "Yesterday"], [TODAY, "Today"]].map(function (x) { return '<button class="' + (TRF.through === x[0] ? "on" : "") + '" data-trfthru="' + x[0] + '">' + x[1] + "</button>"; }).join("") + "</span>" : "") +
      '<input type="text" inputmode="numeric" placeholder="MM/DD/YYYY" data-smartdate data-trfdate class="rpt-date" aria-label="Delivered through" data-last-iso="' + TRF.through + '" value="' + esc(isoToMdy(TRF.through)) + '"></div>' +
      '<span class="trf-last' + (days != null && days >= 7 && any ? " late" : "") + '">' + (last ? "Last transfer " + esc(isoToMdy(trfDay(last.done_at))) + ", " + trfAgo(trfDay(last.done_at)) + (last.batch_no ? " · batch " + esc(last.batch_no) : "") : "No transfers yet") + "</span></div></section>";
  if (noCost) h += '<div class="trf-alert"><span><b>' + plural(noCost, "delivered order") + "</b> with no miles or cost can't be transferred yet.</span>" +
    '<button class="btn sm" data-trf-nocost="1">Add Miles And Costs</button></div>';
  if (any) {
    TRF.dep = TRF.dep || {};
    var byDep = {}, late = {};
    due.late.forEach(function (l) { if (l.order_id) late[l.order_id] = 1; });
    due.lines.forEach(function (l) { (byDep[l.department] = byDep[l.department] || { lines: [], adj: [] }).lines.push(l); });
    due.adjust.forEach(function (a) { (byDep[a.department] = byDep[a.department] || { lines: [], adj: [] }).adj.push(a); });
    h += '<div class="trf-h"><span class="lbl">What goes out</span></div><div class="rpt-card trf-card"><table class="trf-tbl"><thead><tr><th>Department / Order</th><th>Truck</th><th>Delivered</th><th>Orders</th><th>Miles</th><th>Amount</th></tr></thead><tbody>';
    Object.keys(due.depts).sort().forEach(function (d) {
      var D = due.depts[d], open = !!TRF.dep[d], B = byDep[d] || { lines: [], adj: [] };
      h += '<tr class="trf-dep' + (open ? " open" : "") + '" data-trfdep="' + esc(d) + '"><td><i>&darr;</i>' + esc(d) + "</td><td>" + plural(Object.keys(D.trucks).length, "truck") + "</td><td></td><td>" + D.orders + (D.adj ? " + " + D.adj + " adj" : "") + "</td><td>" + Math.round(D.miles).toLocaleString() + "</td><td>" + trfMoney(D.amount) + "</td></tr>";
      if (!open) return;
      B.lines.slice().sort(function (a, b) { return String(a.truck_number).localeCompare(String(b.truck_number), undefined, { numeric: true }) || a.delivery_date.localeCompare(b.delivery_date); }).forEach(function (l) {
        h += '<tr class="trf-ord"' + (l.order_id ? ' data-open="' + l.order_id + '"' : "") + "><td><b>" + esc(l.no || "—") + "</b> " + esc(trfLineWhat(l)) + (late[l.order_id] ? ' <span class="trf-note">missed by the last transfer</span>' : "") + "</td><td>" + esc(l.truck_number) + "</td><td>" + esc(isoToMdy(l.delivery_date)) + "</td><td></td><td>" + (l.miles ? Math.round(l.miles).toLocaleString() : "") + "</td><td>" + trfMoney(l.amount) + "</td></tr>";
      });
      B.adj.forEach(function (a) {
        h += '<tr class="trf-ord"' + (a.order_id ? ' data-open="' + a.order_id + '"' : "") + "><td><b>" + esc(a.no || "—") + '</b> <span class="trf-note">cost changed after batch ' + esc(a.batch_no || "") + ": was " + trfMoney(a.from_amount) + ", now " + trfMoney(a.to_amount) + "</span></td><td>" + esc(a.truck_number) + "</td><td>" + esc(isoToMdy(a.delivery_date)) + "</td><td></td><td></td><td>" + trfSigned(a.diff) + "</td></tr>";
      });
    });
    h += '<tr class="trf-tot"><td>Total</td><td></td><td></td><td>' + nOrd + (nAdj ? " + " + nAdj + " adj" : "") + "</td><td>" + Math.round(due.miles).toLocaleString() + "</td><td>" + trfMoney(due.total) + "</td></tr></tbody></table></div>";
  }
  h += '<button type="button" class="trf-h trf-past" data-trfpast="1" aria-expanded="' + !!TRF.past + '"><i>' + (TRF.past ? "&uarr;" : "&darr;") + '</i><span class="lbl">Past transfers in ' + yr + " (" + yrBatches.length + ")</span>" +
    (yrBatches.length ? '<span class="trf-flag-sub">' + trfMoney(yrSent) + "</span>" : "") + "</button>";
  if (!TRF.past) return h + "</div>";
  h += '<div class="rpt-card trf-card"><table class="trf-tbl trf-hist"><thead><tr><th>Done</th><th>Batch</th><th>Covers</th><th>Orders</th><th>Amount</th><th></th></tr></thead><tbody>';
  if (!yrBatches.length) h += '<tr><td colspan="6" class="trf-none">No transfers in ' + yr + ".</td></tr>";
  yrBatches.forEach(function (b) {
    var open = !!TRF.open[b.id];
    h += '<tr class="trf-b' + (open ? " open" : "") + '" data-trfopen="' + b.id + '"><td><i>&darr;</i>' + esc(isoToMdy(trfDay(b.done_at))) + "</td><td>" + esc(b.batch_no || "—") + "</td><td>" +
      esc((b.from_date ? isoToMdy(String(b.from_date).slice(0, 10)) + " – " : "through ") + isoToMdy(String(b.through_date).slice(0, 10))) + "</td><td>" + b.order_count + "</td><td>" + trfMoney(b.total) +
      '</td><td class="act"><button class="btn sm" data-trfundo="' + b.id + '">Undo</button></td></tr>';
    if (open) h += '<tr class="trf-detail"><td colspan="6">' + (!TRF.lines[b.id] ? "Loading…" : trfBatchDetail(TRF.lines[b.id])) + "</td></tr>";
  });
  return h + "</tbody></table></div></div>";
}
document.addEventListener("click", function (e) {
  var d = e.target.closest && e.target.closest("[data-trfdep]");
  if (d) { TRF.dep = TRF.dep || {}; TRF.dep[d.dataset.trfdep] = !TRF.dep[d.dataset.trfdep]; render(); }
});
function trfBatchDetail(ls) {
  var D = {}; ls.forEach(function (l) { var d = D[l.department || "(no department)"] = D[l.department || "(no department)"] || {}, t = d[l.truck_number || "(no truck)"] = d[l.truck_number || "(no truck)"] || { n: 0, mi: 0, amt: 0 }; if (!l.adjustment) { t.n++; t.mi += +l.miles || 0; } else t.adj = (t.adj || 0) + 1; t.amt += +l.amount || 0; });
  return '<table class="trf-mini"><tbody>' + Object.keys(D).sort().map(function (d) {
    var tot = 0; Object.keys(D[d]).forEach(function (t) { tot += D[d][t].amt; });
    return '<tr class="trf-md"><td>' + esc(d) + "</td><td></td><td></td><td>" + trfMoney(tot) + "</td></tr>" + Object.keys(D[d]).sort(function (a, b) { return a.localeCompare(b, undefined, { numeric: true }); }).map(function (t) {
      var x = D[d][t]; return '<tr><td>Truck ' + esc(t) + "</td><td>" + x.n + (x.adj ? " + " + x.adj + " adj" : "") + "</td><td>" + Math.round(x.mi).toLocaleString() + "</td><td>" + trfMoney(x.amt) + "</td></tr>"; }).join(""); }).join("") + "</tbody></table>";
}
function trfMarkModal() {
  var due = trfDue();
  if (!due.lines.length && !due.adjust.length) { toast("Nothing is due " + (TRF.from ? "from " + isoToMdy(TRF.from) + " " : "") + "through " + isoToMdy(TRF.through), true); return; }
  var deps = Object.keys(due.depts).sort();
  openModal('<div class="modal-hd"><h2>Mark transfer done</h2></div><div class="modal-body">' +
    '<p class="trf-sum">' + trfMoney(due.total) + " across " + due.lines.length + " order" + (due.lines.length === 1 ? "" : "s") + (due.adjust.length ? " and " + due.adjust.length + " adjustment" + (due.adjust.length === 1 ? "" : "s") + " (cost changes made after an earlier transfer)" : "") + ", delivered " + esc(isoToMdy(due.from)) + " through " + esc(isoToMdy(TRF.through)) + ".</p>" +
    '<table class="trf-mini">' + deps.map(function (d) { return "<tr><td>" + esc(d) + "</td><td>" + Object.keys(due.depts[d].trucks).length + " truck" + (Object.keys(due.depts[d].trucks).length === 1 ? "" : "s") + "</td><td>" + trfMoney(due.depts[d].amount) + "</td></tr>"; }).join("") + "</table>" +
    '<label class="setting-field" style="margin-top:14px"><span>Batch number</span><input type="text" id="trf-batch" placeholder="e.g. the journal entry or batch number" autocomplete="off"></label></div>' +
    '<div class="modal-ft"><span style="flex:1"></span><button class="btn" id="modal-cancel">Cancel</button><button class="btn pri" id="trf-confirm">Mark Done</button></div>');
  var inp = $("#trf-batch"); if (inp) inp.focus();
  var go = function () {
    var btn = $("#trf-confirm"); if (btn.disabled) return; btn.disabled = true;
    api("transfer/create", { batch_no: ($("#trf-batch").value || "").trim(), through_date: TRF.through, from_date: due.from, lines: due.lines, adjustments: due.adjust })
      .then(function (b) { closeModal(); toast("Transfer marked done · " + trfMoney(b.total)); TRF.loaded = false; TRF.lines = {}; trfLoad(); })
      .catch(function (err) { btn.disabled = false; toast(err.message, true); });
  };
  $("#trf-confirm").addEventListener("click", go);
  if (inp) inp.addEventListener("keydown", function (e) { if (e.key === "Enter") go(); });
}
function trfCsv() {
  var due = trfDue(), q = csvCell;
  var rows = due.lines.map(function (l) { return { department: l.department, truck: l.truck_number, no: l.no, date: l.delivery_date, miles: l.miles, amount: l.amount, kind: "Order" }; })
    .concat(due.adjust.map(function (a) { return { department: a.department, truck: a.truck_number, no: a.no, date: a.delivery_date, miles: 0, amount: a.diff, kind: "Adjustment: was " + a.from_amount.toFixed(2) + ", now " + a.to_amount.toFixed(2) }; }));
  var lines = ["Department,Truck,Order # / IF #,Delivery date,Miles,Amount,Kind"].concat(rows.sort(function (a, b) { return (a.department + a.truck + a.date).localeCompare(b.department + b.truck + b.date, undefined, { numeric: true }); })
    .map(function (l) { return [l.department, l.truck, l.no, l.date, l.miles, l.amount.toFixed(2), l.kind].map(q).join(","); }));
  saveBlob("dept12_transfer_through_" + TRF.through + ".csv", new TextEncoder().encode(lines.join("\n") + "\n"), "text/csv"); toast("Exported the transfer");
}
document.addEventListener("click", function (e) {
  var b = e.target.closest && e.target.closest("[data-trf]");
  if (b) { if (b.dataset.trf === "mark") trfMarkModal(); else if (b.dataset.trf === "csv") trfCsv(); return; }
  var th = e.target.closest && e.target.closest("[data-trfthru]"); if (th) { TRF.through = th.dataset.trfthru; render(); return; }
  if (e.target.closest && e.target.closest("[data-trfpast]")) { TRF.past = !TRF.past; render(); return; }
  var u = e.target.closest && e.target.closest("[data-trfundo]");
  if (u) { var id = u.dataset.trfundo; confirmModal("Undo this transfer? Its orders become due again.", function () {
    api("transfer/delete", { id: id }).then(function () { TRF.loaded = false; TRF.lines = {}; trfLoad(); toast("Transfer undone"); }).catch(function (err) { toast(err.message, true); });
  }, "Undo Transfer"); return; }
  var o = e.target.closest && e.target.closest("[data-trfopen]");
  if (o) {
    var bid = o.dataset.trfopen; TRF.open[bid] = !TRF.open[bid];
    if (TRF.open[bid] && !TRF.lines[bid]) api("transfer/lines", { batch_id: bid }).then(function (ls) { TRF.lines[bid] = ls || []; render(); }, function () { TRF.lines[bid] = []; render(); });
    render();
  }
});
document.addEventListener("change", function (e) {
  if (e.target.matches && e.target.matches("[data-trfdate]") && e.target.dataset.lastIso) { TRF.through = e.target.dataset.lastIso; render(); }
});
document.addEventListener("change", function (e) {
  var el = e.target;
  if (el.id === "rpt-per") {
    var curRange = rptDashRange(); REP.per = el.value;
    // Custom starts from the dates on screen instead of jumping to the last three months.
    if (el.value === "custom") { REP.from = REP.from || curRange.from; REP.to = REP.to || curRange.to; }
    if (el.value !== "custom") { REP.from = ""; REP.to = ""; try { localStorage.setItem("dept12RepPer", el.value); } catch (e2) {} } render(); return; }
  if (el.matches && el.matches("[data-rptdfrom],[data-rptdto]")) {
    var f = $("[data-rptdfrom]"), t = $("[data-rptdto]");
    if (f.dataset.lastIso && t.dataset.lastIso) {
      REP.per = "custom"; REP.from = f.dataset.lastIso; REP.to = t.dataset.lastIso;
      if (REP.to < REP.from) { var sw = REP.from; REP.from = REP.to; REP.to = sw; }
      render();
    }
    return;
  }
});
/* ═══ 05-settings-nav-search ═══ */
/* ── Settings (D54) ──────────────────────────────────────────────────────── */
var CUSTOM_ACCENT_OPEN = false;
function vSettings(sub) {
  var h = "";
  if (sub === "shortcuts") return '<div class="settings-shell">' + h + settingsShortcuts() + "</div>";
  return '<div class="settings-shell">' + h + settingsAppearance() + "</div>";
}
function prefBtn(key, val, label) {
  return '<button class="setting-choice' + (PREFS[key] === val ? " on" : "") + '" data-setpref="' + key +
    '" data-val="' + esc(val) + '">' + esc(label) + "</button>";
}
/* Scheduler row height / truck-column width (D175) — Nate: "id like it to
   be customizable like cell height and width in the scheduler... i do need
   the default height slightly adjusted cause right now its cutting load
   chips off... inside the settings it pops up a window so you can see
   what ur editing as u click it." The +/- steppers reuse the exact
   .fb-fs/.fb-fs-b/.fb-fs-inp component from the font-size control (D174
   made these three finally look identical — Nate: "i like that ui the
   best"). The preview below isn't a mocked-up image — it's the real
   .grid/.slotrow/.chip markup and CSS, sized by the same --row-h/--col-w
   custom properties the actual Scheduler reads, so a click on +/- (which
   calls applyPrefs() through setPref()) resizes this preview live, for
   free, with no preview-specific logic. Two sample chips (one plain, one
   filled/colored, both with a full who/meta/flags/note stack) show
   exactly the content that was getting cut off at the old 72px default. */
function schedulerSizingHtml() {
  var chip1 =
    '<div class="chip" style="--edge:#2F5D8C" draggable="false">' +
      '<div class="who">SAMPLE CUSTOMER CO</div>' +
      '<div class="meta"><span>24 PAL · Sample Order</span></div>' +
      '<div class="flags"><span class="flag">EARLY</span><span class="flag">FORKLIFT</span></div>' +
      '<div class="note">' + NOTEPAD_ICON + 'Call ahead before delivery</div>' +
    "</div>";
  var chip2 =
    '<div class="chip filled" style="--edge:#3F7D3A;background:#3F7D3A;color:#fff" draggable="false">' +
      '<div class="who">SAMPLE FLOWERS INC</div>' +
      '<div class="meta"><span>18 PAL · Sample Order</span></div>' +
      '<div class="flags"><span class="flag">ANYTIME</span></div>' +
      '<div class="dnote">&#9998; Dock 3, ask for Mike</div>' +
    "</div>";
  return '<section class="set-card set-wide"><div class="set-title"><div><div class="set-h">Scheduler sizing</div>' +
    '<p>Set the working size directly. Comfortable spacing is now the permanent baseline.</p></div>' +
    '<button class="btn sm" data-schedsize-reset="1">Reset Size</button></div>' +
    '<div class="set-row">' +
    '<label class="setting-field"><span>Row height</span><span class="fb-fs" aria-label="Row height">' +
      '<button class="fb-fs-b" data-schedsize-step="rowHeight|-4" title="Shorter rows">&minus;</button>' +
      '<input class="fb-fs-inp" id="pref-rowh-inp" type="text" inputmode="numeric" value="' + PREFS.rowHeight + '" title="Row height, px (56–160)">' +
      '<button class="fb-fs-b" data-schedsize-step="rowHeight|4" title="Taller rows">+</button></span></label>' +
    '<label class="setting-field"><span>Column width</span><span class="fb-fs" aria-label="Column width">' +
      '<button class="fb-fs-b" data-schedsize-step="colWidth|-10" title="Narrower columns">&minus;</button>' +
      '<input class="fb-fs-inp" id="pref-colw-inp" type="text" inputmode="numeric" value="' + PREFS.colWidth + '" title="Truck column width, px (100–320)">' +
      '<button class="fb-fs-b" data-schedsize-step="colWidth|10" title="Wider columns">+</button></span></label>' +
    "</div>" +
    '<div class="sched-preview"><table class="grid"><tbody><tr class="slotrow">' +
    '<td style="width:var(--col-w,150px)"><div class="cell">' + chip1 + "</div></td>" +
    '<td style="width:var(--col-w,150px)"><div class="cell">' + chip2 + "</div></td>" +
    "</tr></tbody></table></div></section>";
}
function settingsAppearance() {
  var fontName = (FONTS.filter(function (f) { return f[0] === (PREFS.font || ""); })[0] || FONTS[0])[1];
  var h = '<div class="settings-grid">';
  h += '<section class="set-card set-theme"><div class="set-title"><div><div class="set-h">Theme</div>' +
    '<p>Light, dark, or match this device.</p></div></div>' +
    '<div class="setting-choices" role="group" aria-label="Theme">' + prefBtn("theme", "system", "System") +
    prefBtn("theme", "light", "Light") + prefBtn("theme", "dark", "Dark") + "</div>" +
    '</section>';
  h += '<section class="set-card accent-card set-accent"><div class="set-title"><div><div class="set-h">Accent</div>' +
    '<p>Choose a color.</p></div></div>' +
    '<div class="accent-palette" role="group" aria-label="Accent colors">' + accentPresetButtons(ACCENT_PRESETS) + '</div>' +
    savedAccentsHtml() +
    '<div class="accent-preview" id="accent-preview"><span class="accent-dot"></span><b>Selected accent</b>' +
      '<span id="accent-value">' + PREFS.accent + '</span></div>' +
    '<div class="custom-accent"><button class="custom-accent-toggle" data-custom-accent-toggle="1" aria-expanded="' + CUSTOM_ACCENT_OPEN +
      '"><span aria-hidden="true">' + (CUSTOM_ACCENT_OPEN ? '&uarr;' : '&darr;') + '</span>Custom color</button>' +
      (CUSTOM_ACCENT_OPEN ? '<div class="custom-accent-body">' +
      '<div class="accent-editor"><input type="color" id="pref-accent-wheel" value="' + PREFS.accent +
        '" aria-label="Choose custom accent color"><div class="accent-values"><label for="pref-accent-hex">Hex color</label>' +
        '<input id="pref-accent-hex" class="accent-hex" value="' + PREFS.accent + '" maxlength="7" spellcheck="false"></div>' +
        '<button class="btn sm pri" data-accent-save="1">Save Color</button></div>' +
      '<div class="setting-help" id="accent-status">Hard-to-read colors are blocked automatically.</div></div>' : '') + '</div></section>';
  h += '<section class="set-card set-type"><div class="set-title"><div><div class="set-h">Typography</div>' +
    '<p>Interface font, and the font for labels and numbers.</p></div></div>' +
    '<label class="setting-field font-field"><span>Interface font</span><select id="pref-font-select">' +
      FONTS.map(function (f) { return '<option value="' + esc(f[0]) + '"' + ((PREFS.font || "") === f[0] ? " selected" : "") +
        ' style="font-family:' + (f[0] || "inherit") + '">' + esc(f[1]) + "</option>"; }).join("") +
    '</select></label>' +
    '<label class="setting-field font-field"><span>Label and number font</span><select id="pref-mono-select">' +
      MONO_FONTS.map(function (f) { return '<option value="' + esc(f[0]) + '"' + ((PREFS.monoFont || "") === f[0] ? " selected" : "") +
        ' style="font-family:' + (f[0] || "inherit") + '">' + esc(f[1]) + "</option>"; }).join("") +
    '</select></label><div class="font-sample" style="font-family:' + (PREFS.font || "inherit") + '">' +
      '<span>' + esc(fontName) + '</span><strong>SAMPLE CUSTOMER</strong>' +
      '<p>Sample Driver · Sample Truck · 24 PAL · Sample Order · EARLY</p></div></section>';
  h += "</div>";
  h += orderNumberingHtml();
  h += schedulerSizingHtml();
  h += '<div class="settings-save-note">Appearance and sizing are saved on this device. Workspace numbering applies to everyone.</div>';
  return h;
}

function orderNumberingHtml() {
  var cfg = orderNumberSettings();
  return '<section class="set-card set-wide numbering-card"><div class="set-title"><div><div class="set-h">Order numbering</div>' +
    '<p>Controls new numbers only. Existing orders are never renamed.</p></div>' +
    '<button class="btn pri" data-numbering-save="1">Save Numbering</button></div>' +
    '<div class="numbering-grid">' +
      '<div class="numbering-group"><h3>Bag Orders</h3>' +
        '<label class="setting-field"><span>Format</span><input id="numbering-internal-pattern" value="' + esc(cfg.internal_pattern) + '"></label>' +
        '<label class="setting-field"><span>Department code</span><input id="numbering-internal-dept" value="' + esc(cfg.internal_department) + '" maxlength="20"></label>' +
        '<div class="number-example">Example <b id="numbering-internal-example">' + esc(orderPatternExample(cfg.internal_pattern)) + '</b></div>' +
        '<p>Used when you reserve one number or a whole block.</p></div>' +
      '<div class="numbering-group"><h3>External Orders</h3>' +
        '<label class="setting-field"><span>Format</span><input id="numbering-external-pattern" value="' + esc(cfg.external_pattern) + '"></label>' +
        '<label class="setting-field"><span>Department code</span><input id="numbering-external-dept" value="' + esc(cfg.external_department) + '" maxlength="20"></label>' +
        '<div class="number-example">Example <b id="numbering-external-example">' + esc(orderPatternExample(cfg.external_pattern)) + '</b></div>' +
        '<p>External numbers are still typed in; this sets the current example and reporting code.</p></div>' +
    '</div><div class="setting-help numbering-help">Use {MM}, {YY}, or {YYYY} for dates. Put {####} wherever the sequence belongs; Bag Orders need one sequence block for bulk reservations. Other characters stay as typed.</div></section>';
}
function accentPresetButtons(colors) {
  return colors.map(function (p) {
    var on = normalizeHex(p[0]) === normalizeHex(PREFS.accent);
    return '<button class="accent-swatch' + (on ? ' on' : '') + '" data-accent-pick="' + p[0] +
      '" title="' + p[0] + '" aria-label="Use accent ' + p[0] +
      '" aria-pressed="' + on + '" style="--swatch:' + p[0] + '"></button>';
  }).join("");
}
function savedAccentsHtml() {
  if (!SAVED_ACCENTS.length) return "";
  return '<div class="saved-accents"><div class="accent-section-label">Saved colors</div><div class="saved-accent-list">' +
    SAVED_ACCENTS.map(function (hex) {
      var on = normalizeHex(hex) === normalizeHex(PREFS.accent);
      return '<span class="saved-accent"><button class="accent-swatch mini' + (on ? ' on' : '') +
        '" data-accent-pick="' + hex + '" aria-label="Use saved color ' + hex + '" aria-pressed="' + on +
        '" style="--swatch:' + hex + '"></button><button class="saved-accent-remove" data-accent-forget="' + hex +
        '" aria-label="Remove saved color ' + hex + '" title="Remove saved color">&times;</button></span>';
    }).join("") + '</div></div>';
}
function settingsShortcuts() {
  var h = '<div class="settings-section-title"><div><div class="set-h">Keyboard shortcuts</div><p>Change the key for any action below.</p></div></div>' +
    '<div class="note-bar">Shortcuts never fire ' +
    'while you are typing in a field. Click <b>Record</b>, press the shortcut you want, or press Escape to cancel. ' +
    "If a combo is already assigned, it moves to the new action.</div>";
  h += '<div class="set-card" style="padding:6px 8px"><table class="sc-table"><tbody>';
  SHORTCUTS.forEach(function (s) {
    var rec = RECORDING === s.id;
    h += "<tr><td class=\"sc-lb\">" + esc(s.label) + "</td>" +
      '<td class="sc-key"><span class="kbd">' + (rec ? "press keys..." : esc(keyLabel(KEYMAP[s.id]))) + "</span></td>" +
      '<td class="sc-act"><button class="btn sm' + (rec ? " pri" : "") + '" data-screc="' + s.id + '">' +
      (rec ? "Cancel" : "Record") + "</button>" +
      '<button class="btn sm" data-screset="' + s.id + '">Reset</button></td></tr>';
  });
  h += "</tbody></table></div>";
  h += '<div class="set-row"><button class="btn" data-scresetall="1">Reset All To Defaults</button></div>';
  return h;
}
function settingsHelp() {
  var faqs = [
    ["Scheduler",
      "Scroll through the calendar or enter a date in the header to jump to it. <b>Today</b> returns to the current date. " +
      "Click an empty cell to add a note, drag an order card to schedule or move it, and click a card to open the order. " +
      "Current Week and Driver Tabs show the same schedule in field-ready layouts."],
    ["The three order lists",
      "<b>Bag Orders</b> tracks the bagger’s customer orders. <b>Internal Freight</b> tracks department-to-department " +
      "moves and their mileage/transfer charge; these are not customer invoices. <b>External Orders</b> tracks broker " +
      "work, routes, documents, and billing. Bare reserved Bag Order rows and cancelled orders are not included in the active count."],
    ["Order numbers",
      "Use <b>Add Orders</b> in Bag Orders to reserve a sequential block for a month, year, starting number, and quantity. " +
      "<b>Add One Order</b> reserves the next number for this month. Both order-number formats " +
      "and reporting department codes are set under <b>Settings → General</b>. A format change applies only to new numbers; historical numbers stay unchanged."],
    ["External routes and rate confirmations",
      "Create a blank External Order or drop a rate confirmation into the drop area. A normal order has one pickup and one " +
      "delivery; open the route editor when an order needs additional stops. External order numbers remain editable and can be entered when available."],
    ["Documents and billing",
      "Attach rate confirmations, PODs, and invoices from an order. <b>View</b> opens a document in the app and <b>Download</b> " +
      "saves a copy. Loose files are matched when the app finds a reliable order or load number; anything unresolved stays in " +
      "Billing for manual attachment. Billing downloads the merged package once the needed paperwork is attached."],
    ["Database tables",
      "Edit a cell directly. Use the numbered gutter to select one or several rows, then use the table action for archive or delete. " +
      "The header <b>+</b> adds a field, and Manage Columns controls field order and visibility. Archived directory records remain on historical orders."],
    ["Mileage, delivery dates, and rates",
      "<b>Sync Delivery Dates</b> copies completed schedule dates back to orders, saves ELD miles for those days, and opens a window listing the delivered " +
      "orders that still need mileage. Type the miles (and change the cost if you need to), Save, and the order leaves the list. <b>ELD</b> (below Database) shows every truck's miles and hours for any dates, and one day in detail. " +
      "<b>Billing → Internal Transfers</b> adds up those costs by department and marks each transfer done."],
    ["Settings and shortcuts",
      "General contains theme, accent, font, order numbering, and Scheduler sizing. Shortcuts can be " +
      "re-recorded under <b>Settings → Shortcuts</b>."],
    ["Undo and history",
      "Undo and Redo cover changes made in the current session. Open History for the shared audit trail and " +
      "review a reversible change before restoring it. External actions such as sending data to another service remain recorded but are not reversed remotely."],
    ["Reports",
      "The Reports dashboard holds the cards you add; <b>Export CSV</b> downloads every order for Excel. " +
      "Exports use stored order fields and department codes; they do not depend on the visible order-number pattern."]
  ];
  return faqs.map(function (f) {
    return '<div class="set-card"><div class="set-h">' + f[0] + '</div>' +
      '<p style="font-size:var(--fs-body);color:var(--ink-2);line-height:1.55">' + f[1] + "</p></div>";
  }).join("");
}

/* ── Nav ─────────────────────────────────────────────────────────────────── */
var NAV = [
  { k: "dispatch", t: "Dispatch", subs: [{ k: "sched", t: "Scheduler" }, { k: "cw", t: "Current Week" },
      { k: "driver", t: "Driver Tabs" }] },
  { k: "orders", t: "Orders", subs: [{ k: "int", t: "Bag Orders" }, { k: "xfer", t: "Internal Freight" },
      { k: "ext", t: "External Orders" }] },
  { k: "billing", t: "Billing", subs: [{ k: "bill", t: "Invoices & Packages" }, { k: "transfers", t: "Internal Transfers" }] },
  { k: "reports", t: "Reports", subs: [{ k: "rep", t: "Dashboard" }] },
  { k: "database", t: "Database", subs: [{ k: "bagger", t: "Bagger Customers" }, { k: "brokers", t: "External Customers" },
      { k: "pickdrop", t: "Pick/Drop List" }, { k: "fleet", t: "Drivers" }] },
  // One entry under Database, drawn the same way (navMenuHtml): Motive's truck-days, miles and hours.
  { k: "motive", t: "ELD", subs: [{ k: "motive", t: "ELD" }] }
];
/* Settings (D54) is reached from the header gear, not the main nav, so it lives
   outside NAV — subsOf resolves its tabs specially. */
var SETTINGS_SUBS = [{ k: "appearance", t: "General" }, { k: "shortcuts", t: "Shortcuts" }];
function subsOf(s) {
  var subs;
  if (s === "settings") {
    subs = SETTINGS_SUBS;
  } else {
    subs = [];
    for (var i = 0; i < NAV.length; i++) if (NAV[i].k === s) subs = NAV[i].subs;
    if (s === "database") {
      /* Built-in databases come from the entities metadata now (renamable +
         reorderable, D85); custom sheets (D74) follow. */
      var ents = (DB.entities || []).slice().sort(function (a, b) { return a.sort_order - b.sort_order; });
      // Custom entities (D85 Phase 2) have no slug — addressed as "custom:<id>",
      // same convention as "sheet:<id>" (entityByKey resolves both).
      if (ents.length) subs = ents.map(function (e) { return { k: e.slug || ("custom:" + e.id), t: e.name }; });
      subs = subs.concat((DB.sheets || []).map(function (sh) { return { k: "sheet:" + sh.id, t: sh.name }; }));
    }
  }
  return subs;
}
var RAIL_ON = { sched: 1, int: 1, xfer: 1, ext: 1, cw: 1, driver: 1 };

var RAIL_SHUT = (function () { try { return JSON.parse(localStorage.getItem("railShut") || "{}") || {}; } catch (e) { return {}; } })();
function railToggleGroup(name) {
  RAIL_SHUT[name] = !RAIL_SHUT[name]; if (!RAIL_SHUT[name]) delete RAIL_SHUT[name];
  try { localStorage.setItem("railShut", JSON.stringify(RAIL_SHUT)); } catch (e) { /* not saved on this device */ }
  renderRail();
}
document.addEventListener("click", function (e) { var g = e.target.closest && e.target.closest(".rail-div[data-railgrp]"); if (g) railToggleGroup(g.getAttribute("data-railgrp")); });
document.addEventListener("keydown", function (e) {
  if (e.key !== "Enter" && e.key !== " ") return;
  var g = e.target.closest && e.target.closest(".rail-div[data-railgrp]"); if (g) { e.preventDefault(); railToggleGroup(g.getAttribute("data-railgrp")); }
});
/* ── Shared Staging ───────────────────────────────────────────────────────────────────────────────────────
   STAGED is this screen's copy of the Staging line. The real one lives on the orders themselves (orders.autofill._staged, a number that
   puts the order in line; no new table), so two dispatchers see the same loads: a change made here is written right after the rail redraws
   (stageSyncUp), and a change made on the other screen arrives with the next live update and is read back in reload() (stageFromDB). */
var STAGE = { srv: [], writes: 0 };
function stageFromDB() {
  var srv = (DB.orders || []).filter(function (o) { return o.autofill && o.autofill._staged != null; })
    .sort(function (a, b) { return a.autofill._staged - b.autofill._staged; }).map(function (o) { return o.id; });
  STAGE.srv = srv.slice();
  if (STAGE.writes > 0) return;           // one of your own changes is still being saved: it wins
  STAGED = srv.slice();
}
function stageWrite(id, val) {
  var o = order(id); if (!o) return Promise.resolve();
  var cur = Object.assign({}, o.autofill || {});
  if (val == null) { delete cur._staged; delete cur._hold; } else cur._staged = val;   // leaving Staging also ends its hold
  var next = Object.keys(cur).length ? cur : null;
  o.autofill = next;
  return api("order/update", { id: id, autofill: next });
}
function stageSyncUp() {
  var known = function (id) { return !!order(id); };
  var inSrv = {}, inLoc = {}; STAGE.srv.forEach(function (id) { inSrv[id] = 1; }); STAGED.forEach(function (id) { inLoc[id] = 1; });
  var add = STAGED.filter(function (id) { return !inSrv[id] && known(id); }), rem = STAGE.srv.filter(function (id) { return !inLoc[id] && known(id); });
  var reorder = !add.length && !rem.length && STAGED.length > 1 && STAGED.filter(known).join("|") !== STAGE.srv.filter(known).join("|");
  if (!add.length && !rem.length && !reorder) return;
  STAGE.srv = STAGED.filter(known); STAGE.writes++;
  var base = Date.now(), ops = [];
  if (reorder) STAGED.forEach(function (id, i) { if (known(id)) ops.push(stageWrite(id, base + i)); });
  else {
    add.forEach(function (id) { ops.push(stageWrite(id, base + STAGED.indexOf(id))); });
    rem.forEach(function (id) { ops.push(stageWrite(id, null)); });
  }
  Promise.all(ops).catch(function (e) { toast("Couldn't save Staging: " + (e && e.message || "try again"), true); })
    .then(function () { STAGE.writes--; });
}
/* On hold (right-click a staged load > Put on hold): it stays in Staging, under its own ON HOLD line at the bottom, grayed out,
   so it doesn't crowd the loads being worked. Saved on the order next to the Staging mark (orders.autofill._hold), so both
   dispatchers see it; it ends when the load leaves Staging. */
function stageOnHold(o) { return !!(o && o.autofill && o.autofill._hold); }
function stageHold(id, on) {
  var o = order(id); if (!o) return;
  var cur = Object.assign({}, o.autofill || {});
  if (on) cur._hold = true; else delete cur._hold;
  var next = Object.keys(cur).length ? cur : null, was = o.autofill;
  o.autofill = next; renderRail();
  api("order/update", { id: id, autofill: next }).catch(function (e) { o.autofill = was; renderRail(); toast(e.message, true); });
}
function railCompare(a, b) {
  var oa = order(a), ob = order(b);
  var da = oa && oa.order_date ? String(oa.order_date).slice(0, 10) : "", db = ob && ob.order_date ? String(ob.order_date).slice(0, 10) : "";
  if (da !== db) return !da ? 1 : !db ? -1 : da < db ? -1 : 1;
  var ta = oa ? buildChip(oa).title || "" : "", tb = ob ? buildChip(ob).title || "" : "";
  return ta.localeCompare(tb, undefined, { numeric: true, sensitivity: "base" });
}
function renderRail() {
  var list = STAGED.filter(function (id) {
    if (!Q) return true;
    var o = order(id); if (!o) return false;
    var c = buildChip(o);
    return (c.title + " " + c.line).toLowerCase().indexOf(Q.toLowerCase()) >= 0;
  });
  // Grouped by kind, each group under a labeled line: External, Bag Orders, Internal Freight; loads on hold last, under On Hold.
  var groups = [["External", []], ["Bag Orders", []], ["Internal Freight", []], ["On Hold", []]];
  list.forEach(function (id) {
    var o = order(id); if (!o) return;
    groups[stageOnHold(o) ? 3 : o.is_transfer ? 2 : isExt(o) ? 0 : 1][1].push(id);
  });
  // Each group: oldest order date first; the same day A to Z by the name on the chip; no order date last.
  groups.forEach(function (g) { g[1].sort(railCompare); });
  $("#rail").innerHTML = list.length ? groups.filter(function (g) { return g[1].length; }).map(function (g) {
    var shut = !!RAIL_SHUT[g[0]];
    // Click the label to fold the group away; a folded group shows just how many are inside.
    return '<div class="rail-div' + (shut ? " shut" : "") + '" data-railgrp="' + esc(g[0]) + '" role="button" tabindex="0" aria-expanded="' + !shut +
      '" title="' + (shut ? "Show" : "Hide") + " " + esc(g[0]) + '"><span>' + esc(g[0]) + "</span>" + (shut ? '<b class="rail-ct">' + g[1].length + "</b>" : "") +
      '<i class="rail-arr">' + (shut ? "&darr;" : "&uarr;") + "</i></div>" +
      (shut ? "" : g[1].map(function (id) { var c = chipHtml(order(id), true, 'data-from="STAGE"'); return g[0] === "On Hold" ? '<div class="rail-held">' + c + "</div>" : c; }).join(""));
  }).join("") : emptyStateHtml(Q ? "No matches for “" + Q + "”" : "Nothing staged");
  $("#stage-ct").textContent = STAGED.filter(function (id) { return order(id); }).length;
  stageSyncUp();
}
/* Reorder within the Staging rail by drag (D197, Nate: "id also like to be
   able to re order the loads in the staging area by clicking and dragging
   them") — STAGED is a plain client array (never persisted, D51), so this
   is just an array splice + repaint, no server round trip. Same insert-
   position convention as reorderGridRow (04-views.js): splice out the
   dragged id, then splice it in at the target's original index — while a
   live filter (Q) is active, the target's index in the full STAGED array
   still resolves correctly since both ids are looked up by identity, not
   by their filtered-list position. */
function reorderStagedRow(draggedId, targetId) {
  if (draggedId === targetId) return;
  var from = STAGED.indexOf(draggedId), to = STAGED.indexOf(targetId);
  if (from < 0 || to < 0) return;
  var moved = STAGED.splice(from, 1)[0];
  STAGED.splice(to, 0, moved);
  renderRail();
}
/* D170/D205: persisted $/mile rate + minimum charge, at the far right of the
   global formatting toolbar on Orders pages. Nate: "why dont we have an adjustable rate thing... that
   changes the rate calc... only changes what it calculates that run not
   what it was previously." Blur saves to the server (DB.internal_freight_rate
   is the bootstrap-loaded current value); it's applied to every internal-
   flavored order (Bag Orders + Internal Freight transfers) that has miles
   but no charge yet automatically whenever Sync mileage runs — never touches
   an order that already has one, and there's no separate manual button
   (Nate: "i dont want the calc freight button to exist"). Collapsed behind
   a bare arrow, not a button pill (Nate: "i just want the arrow") — points
   left closed, right open (Nate's explicit direction, not the usual
   disclosure-triangle convention — and per D201, plain angle brackets now,
   not the triangle glyph: "i dont like the little triangle thing"). */
function internalFreightRateHtml() {
  var cfg = DB.internal_freight_rate || { rate_per_mile: 0, minimum_charge: 0 };
  return '<span class="ifr-bar' + (IFR_OPEN ? "" : " closed") + '" id="ifr-bar"><button class="rail-toggle-icon" id="ifr-toggle" title="' + (IFR_OPEN ? "Hide" : "Show") +
    ' internal rate" aria-label="Internal rate settings" aria-expanded="' + IFR_OPEN + '">' + (IFR_OPEN ? "&gt;" : "&lt;") + '</button><span class="ifr-body"><span class="lbl">Internal Rate $/Mi</span>' +
    '<input type="number" step="0.01" min="0" id="ifr-rate" class="rate-inp" placeholder="0.00" value="' +
      (cfg.rate_per_mile ? esc(String(cfg.rate_per_mile)) : "") + '" title="Internal freight rate per mile">' +
    '<span class="lbl">Min $</span>' +
    '<input type="number" step="0.01" min="0" id="ifr-min" class="rate-inp" placeholder="0.00" value="' +
      (cfg.minimum_charge ? esc(String(cfg.minimum_charge)) : "") + '" title="Minimum internal freight charge — 0 means no minimum, always miles × rate"></span></span>';
}
/* ── Motive truck-days and the mileage review ─────────────────────────────
   Motive says how far each truck ran each day (odometers, first on, last off, hours). That is the true total.
   Bag orders and internal freight carry miles typed (or confirmed) on the order; whatever the truck ran beyond
   those is the External bucket, so Bag + Internal + External always adds up to Motive's total.
   One pull saves each truck-day to Supabase (motive_daily) and records the day as pulled, so a day is asked
   from Motive once. Today is never pulled (it is not finished). Sync Delivery Dates syncs the dates, makes sure
   Motive's days are saved, then opens the review window for delivered orders whose mileage is not confirmed. */
var MOT = { rows: {}, pulled: {}, from: "", to: "", loading: false, err: "", view: "range", per: "lastwk", mode: "sum", open: {}, day: "", pick: null, week: "" };
try { var _mp = localStorage.getItem("dept12MotPer"); if (/^(yday|thiswk|lastwk|month|lastmonth)$/.test(_mp || "")) MOT.per = _mp; } catch (e) { /* not saved on this device */ }
try { if (localStorage.getItem("dept12MotMode") === "daily") MOT.mode = "daily"; } catch (e) { /* not saved on this device */ }
function motAddDays(iso, n) { var d = new Date(iso + "T12:00:00"); d.setDate(d.getDate() + n); return rptIso(d); }
function motYesterday() { return motAddDays(TODAY, -1); }
function motMonday(iso) { var d = new Date(iso + "T12:00:00"), k = (d.getDay() + 6) % 7; d.setDate(d.getDate() - k); return rptIso(d); }
function motDaysBetween(a, b) { var out = [], d = a, n = 0; while (d <= b && n++ < 400) { out.push(d); d = motAddDays(d, 1); } return out; }
function motKey(truck, day) { return String(truck) + "|" + day; }
function motRow(truck, day) { return MOT.rows[motKey(truck, day)] || null; }
function motNum(v) { var n = v == null || v === "" ? null : Number(v); return n == null || isNaN(n) ? null : n; }
// Read saved truck-days for a range into MOT (merging).
function motLoad(from, to) {
  return api("motive/days-list", { from: from, to: to }).then(function (res) {
    (res.days || []).forEach(function (r) { MOT.rows[motKey(r.truck_number, String(r.day).slice(0, 10))] = r; });
    (res.pulled || []).forEach(function (d) { MOT.pulled[String(d).slice(0, 10)] = true; });
    return res;
  });
}
// Days in [from, to] that are finished (before today) and not saved yet.
function motMissing(from, to) {
  var last = motYesterday(); if (to > last) to = last;
  return from > to ? [] : motDaysBetween(from, to).filter(function (d) { return !MOT.pulled[d]; });
}
// Pull the given days from Motive (31 at a time) and save them. force = true re-pulls days already saved.
// Trips on the fleet's trucks with no driver logged in, noted "Yard Move in shop", go to the shop drivers (Shop Mechanic 1, or 2
// when 1 is busy). Runs with every Motive pull, finished days only, fleet trucks only; it never stops a pull when it can't run.
// Nothing is written to Motive until you confirm: the function first only LOOKS and returns its plan, a window lists the trips it
// would assign (all ticked), and only the ones you leave ticked are assigned.
function motAssignShop(from, to) {
  var fleet = (DB.trucks || []).filter(function (t) { return t.active !== false && t.number; }).map(function (t) { return String(t.number); });
  if (!fleet.length) return Promise.resolve(0);
  // Motive counts days in UTC, so an evening trip (after about 5 PM Pacific) is on the NEXT day there. Look one day further so
  // the last evening of the range is not missed; only trips noted "Yard Move in shop" are ever assigned, so the extra day is safe.
  var toNext = new Date(to + "T12:00:00"); toNext.setDate(toNext.getDate() + 1); var end = rptIso(toNext);
  return api("motive/unidentified", { start: from, end: end, trucks: fleet }).then(function (plan) {
    var rows = ((plan && plan.periods) || []).filter(function (p) { return p.assign_to && p.id; });
    if (!rows.length) return 0;
    return motConfirmShop(rows).then(function (ids) {
      if (!ids.length) return 0;
      return api("motive/unidentified", { start: from, end: end, trucks: fleet, apply: true, only_ids: ids }).then(function (r) {
        var res = (r && r.applied) || [], n = res.filter(function (x) { return x.ok; }).length;
        MOT.shopLast = (MOT.shopLast || 0) + n;
        if (res.length > n) toast((res.length - n) + " shop trip" + (res.length - n === 1 ? "" : "s") + " couldn't be assigned in the ELD", true);
        return n;
      });
    });
  }).catch(function () { return 0; });
}
// The window: one line per trip the function would assign. Resolves with the Motive ids left ticked ([] = skip). Closing the
// window any other way counts as skipping, so a pull never hangs on it.
function motConfirmShop(rows) {
  return new Promise(function (resolve) {
    var done = false, finish = function (ids) { if (done) return; done = true; if (obs) obs.disconnect(); closeModal(); resolve(ids); }, obs = null;
    var body = rows.map(function (p) {
      return '<tr><td><input type="checkbox" class="mshop-cb" data-id="' + esc(p.id) + '" checked></td><td><b>' + esc(p.truck || "") + "</b></td><td>" + esc(p.start_pacific || "") +
        '</td><td class="n">' + (p.distance != null ? esc(p.distance) : "") + "</td><td>" + esc(p.assign_to) + "</td></tr>";
    }).join("");
    openModal('<div class="modal-hd"><h2>Assign shop trips?</h2></div><div class="modal-body"><p style="margin:0 0 10px;color:var(--ink-2)">These trips on your trucks had no driver and are noted &ldquo;Yard Move in shop&rdquo;. ' +
      "Untick any you don&rsquo;t want given to a shop driver. Nothing is changed in the ELD until you click Assign.</p>" +
      '<table class="data" style="min-width:0"><thead><tr><th style="width:28px"></th><th>Truck</th><th>Started (Pacific)</th><th class="n">Miles</th><th>Assign to</th></tr></thead><tbody>' + body + "</tbody></table></div>" +
      '<div class="modal-ft"><button class="btn" id="mshop-skip">Skip These</button><span style="flex:1"></span><button class="btn pri" id="mshop-go"></button></div>');
    var go = $("#mshop-go"), count = function () {
      var n = document.querySelectorAll("#modal .mshop-cb:checked").length; go.textContent = n ? "Assign " + n + " Trip" + (n === 1 ? "" : "s") : "Assign"; go.disabled = !n;
    };
    count();
    [].forEach.call(document.querySelectorAll("#modal .mshop-cb"), function (c) { c.onchange = count; });
    go.onclick = function () { finish([].map.call(document.querySelectorAll("#modal .mshop-cb:checked"), function (c) { return Number(c.dataset.id); })); };
    $("#mshop-skip").onclick = function () { finish([]); };
    var m = $("#modal"); obs = new MutationObserver(function () { if (!m.classList.contains("on")) finish([]); });
    obs.observe(m, { attributes: true, attributeFilter: ["class"] });
  });
}
function motPull(days) {
  if (!days.length) return Promise.resolve(0);
  days = days.slice().sort();
  var chunks = [], cur = [];
  days.forEach(function (d) {
    if (cur.length && (new Date(d) - new Date(cur[0])) / 864e5 > 30) { chunks.push(cur); cur = []; }
    cur.push(d);
  });
  if (cur.length) chunks.push(cur);
  var saved = 0;
  return chunks.reduce(function (p, ch) {
    return p.then(function () {
      var set = {}; ch.forEach(function (d) { set[d] = 1; });
      return motAssignShop(ch[0], ch[ch.length - 1]).then(function () { return api("motive/days", { start: ch[0], end: ch[ch.length - 1] }); }).then(function (res) {
        var rows = (res.days || []).filter(function (r) { return set[String(r.day).slice(0, 10)]; });
        return api("motive/days-save", { rows: rows, days: ch }).then(function () { saved += rows.length; });
      });
    });
  }, Promise.resolve()).then(function () { return motLoad(days[0], days[days.length - 1]); }).then(function () { return saved; });
}
// Make sure every day in the list is saved: load what exists, pull only what is missing.
function motEnsure(days) {
  if (!days.length) return Promise.resolve(0);
  var s = days.slice().sort(), from = s[0], to = s[s.length - 1];
  return motLoad(from, to).then(function () { return motPull(s.filter(function (d) { return d <= motYesterday() && !MOT.pulled[d]; })); });
}

// Orders that ran on this truck on this day (cancelled and the old 2025 history left out).
function motOrdersFor(truck, day) {
  return orders().filter(function (o) {
    return String(o.truck_number || "") === String(truck) && String(o.delivery_date || "").slice(0, 10) === day && o.stage !== "cancelled" && !isHistorical(o);
  });
}
function motIsInternal(o) { return o.kind === "internal" || o.is_transfer === true || o.is_transfer === "true"; }
// An internal order's miles: what is typed on it, else (a bag order) its customer's standard miles. Reports counts them the same way.
function motOrderMiles(o) {
  var m = motNum(o.miles);
  if (m == null && !(o.is_transfer === true || o.is_transfer === "true") && o.customer_party_id) { var l = locFor(o.customer_party_id); m = l ? motNum(l.standard_miles) : null; }
  return m;
}
// Bag / internal / external miles for one truck-day. External is whatever Motive recorded beyond the miles on bag and internal orders.
function motBuckets(truck, day) {
  var row = motRow(truck, day), T = row ? motNum(row.miles) : null, bag = 0, intf = 0, ext = [];
  motOrdersFor(truck, day).forEach(function (o) {
    if (!motIsInternal(o)) { ext.push(o); return; }
    var m = motOrderMiles(o) || 0;
    if (o.is_transfer === true || o.is_transfer === "true") intf += m; else bag += m;
  });
  var rest = T == null ? null : T - bag - intf, over = rest != null && rest < 0 ? -rest : 0;
  // The ELD's total is what the truck drove. When the miles typed on its bag and internal orders come to more than that, both are
  // scaled down to fit (and "over" says by how much), so Bag + Internal + External always equals the ELD total on every tile and bar.
  if (over && bag + intf > 0) { var k = T / (bag + intf); bag *= k; intf *= k; }
  return { total: T, bag: bag, intf: intf, ext: rest == null ? null : Math.max(0, rest), over: over, extOrders: ext };
}
function motFmtTime(iso) { if (!iso) return "—"; var d = new Date(iso); return isNaN(d) ? "—" : d.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", hourCycle: "h23" }); }   // 24-hour, e.g. 06:45 and 17:30
function motTruckDriver(truck) { var t = (DB.trucks || []).filter(function (x) { return String(x.number) === String(truck); })[0]; return t && t.driver_name || ""; }
function motFreightCost(miles) {
  var cfg = DB.internal_freight_rate || {}, r = Number(cfg.rate_per_mile) || 0, mn = Number(cfg.minimum_charge) || 0;
  return r > 0 && miles > 0 ? Math.round(Math.max(miles * r, mn) * 100) / 100 : null;
}

/* ── The review window ─────────────────────────────────────────────────── */
var MRV = { groups: [], note: "" };
function mrvRowFor(o) {
  var isInt = motIsInternal(o), conf = !!o.miles_confirmed_at, mi = motNum(o.miles), amt = motNum(o.internal_freight_amount);
  // a cost typed before delivery (or one that differs from miles x rate) is kept as typed; otherwise it follows the miles
  var manual = isInt && amt != null && (mi == null || Math.abs(amt - (motFreightCost(mi) || 0)) > 0.005);
  // done = confirmed in this window before, or already has both miles and a cost (typed on the order, or from the old sync)
  return { id: o.id, o: o, ext: !isInt, done: isInt && (conf || (mi != null && amt != null)), m: isInt ? mi : null, cost: manual ? amt : null, costShown: amt };
}
function mrvBuild() {
  var last = motYesterday(), first = motAddDays(TODAY, -31), by = {};   // the last 31 days, like the old sync
  orders().forEach(function (o) {
    if (!motIsInternal(o) || o.miles_confirmed_at || isHistorical(o) || o.stage === "cancelled") return;
    if (motNum(o.miles) != null && motNum(o.internal_freight_amount) != null) return;      // already has miles and a cost
    var day = String(o.delivery_date || "").slice(0, 10);
    if (!day || day > last || day < first) return;
    var truck = o.truck_number ? String(o.truck_number) : "", k = truck + "|" + day;
    by[k] = by[k] || { truck: truck, day: day, rows: [] };
  });
  Object.keys(by).forEach(function (k) {
    var g = by[k];
    var list = g.truck ? motOrdersFor(g.truck, g.day) : orders().filter(function (o) {
      return motIsInternal(o) && !o.truck_number && !o.miles_confirmed_at && !(motNum(o.miles) != null && motNum(o.internal_freight_amount) != null) && String(o.delivery_date || "").slice(0, 10) === g.day && !isHistorical(o) && o.stage !== "cancelled";
    });
    g.rows = list.map(mrvRowFor);
  });
  MRV.groups = Object.keys(by).map(function (k) { return by[k]; }).sort(function (a, b) {
    return a.day < b.day ? 1 : a.day > b.day ? -1 : String(a.truck).localeCompare(String(b.truck)); });
}
// What each row shows: typed miles, or a suggestion worked out from Motive's total. Pure function of the group.
function mrvCalc(g) {
  var row = g.truck ? motRow(g.truck, g.day) : null, T = row ? motNum(row.miles) : null;
  var ints = g.rows.filter(function (r) { return !r.ext; }), exts = g.rows.filter(function (r) { return r.ext; });
  var typed = 0; ints.forEach(function (r) { if (r.m != null) typed += r.m; });
  var info = { total: T, typed: typed, over: 0, extMiles: null, sug: {}, extRpm: null };
  if (T == null) return info;
  var rest = T - typed;
  if (rest < 0) info.over = -rest;
  var open = ints.filter(function (r) { return r.m == null && !r.done; });
  if (!exts.length) {
    var left = rest, k = open.length;
    open.forEach(function (r) { var v = k === 1 ? Math.max(0, Math.round(left * 10) / 10) : Math.max(0, Math.round(rest / open.length)); info.sug[r.id] = v; left -= v; k--; });
  }
  info.extMiles = Math.max(0, Math.round(rest * 10) / 10);
  if (exts.length) { var rev = exts.reduce(function (a, r) { return a + (motNum(r.o.external_rate) || 0); }, 0); if (rev && info.extMiles) info.extRpm = rev / info.extMiles; }
  return info;
}
function mrvLabel(o) { var l = syncOrderLabel(o); return l[0] + (l[1] ? " · " + l[1] : ""); }
function mrvCardsHtml() {
  if (!MRV.groups.length) return '<div class="sync-none">Nothing needs mileage right now.</div>';
  return MRV.groups.map(function (g, gi) {
    var c = mrvCalc(g), row = g.truck ? motRow(g.truck, g.day) : null, drv = (row && row.drivers) || motTruckDriver(g.truck);
    var h = '<div class="mrv-card"><div class="mrv-hd"><b>' + esc(g.truck || "No truck") + "</b>" + (drv ? " · " + esc(drv) : "") + " · " + esc(fmtLongDay(g.day)) +
      '<span class="mrv-tot">' + (c.total != null ? "ELD says <b>" + c.total + "</b> mi" : (g.truck ? "No ELD data for this day" : "No truck on these orders")) + "</span></div>" +
      '<div class="mrv-cols"><span>Type</span><span>Order</span><span>Miles</span><span>Cost</span><span>RPM</span></div>';
    g.rows.forEach(function (r, ri) {
      var o = r.o, type = r.ext ? "External" : o.is_transfer ? "Internal freight" : "Bag order", cls = r.ext ? "x" : o.is_transfer ? "i" : "b";
      if (r.ext) {
        var rate = motNum(o.external_rate);
        h += '<div class="mrv-r ext"><span class="mrv-tag ' + cls + '">' + type + "</span><span>" + esc(mrvLabel(o)) + '</span><span class="mrv-n">' +
          (c.extMiles != null ? c.extMiles : "") + '</span><span class="mrv-n mute">' + (rate != null ? fmtMoney(rate) + " rate" : "no rate") +
          '</span><span class="mrv-n">' + (c.extRpm ? fmtMoney(c.extRpm) : "") + "</span></div>";
        return;
      }
      if (r.done) {
        h += '<div class="mrv-r done"><span class="mrv-tag ' + cls + '">' + type + "</span><span>" + esc(mrvLabel(o)) + ' <small>(done)</small></span><span class="mrv-n">' +
          (motNum(o.miles) != null ? o.miles : "") + '</span><span class="mrv-n">' + (r.costShown != null ? fmtMoney(r.costShown) : "") + '</span><span></span></div>';
        return;
      }
      var sug = c.sug[r.id], mShown = r.m != null ? r.m : null, mm = mShown != null ? mShown : sug;
      var auto = mm != null ? motFreightCost(mm) : null;
      h += '<div class="mrv-r"><span class="mrv-tag ' + cls + '">' + type + "</span><span>" + esc(mrvLabel(o)) + '</span>' +
        '<input class="mrv-in' + (r.m == null ? " sug" : "") + '" data-mrv="' + gi + "|" + ri + '|m" value="' + (r.m != null ? r.m : "") + '" placeholder="' + (sug != null ? sug : "") + '" inputmode="decimal" aria-label="Miles">' +
        '<input class="mrv-in' + (r.cost == null ? " sug" : "") + '" data-mrv="' + gi + "|" + ri + '|c" value="' + (r.cost != null ? r.cost : "") + '" placeholder="' + (auto != null ? fmtMoney(auto) : "") + '" inputmode="decimal" aria-label="Cost">' +
        "<span></span></div>";
    });
    if (c.over) h += '<div class="mrv-flag bad">Over by ' + Math.round(c.over * 10) / 10 + " miles. ELD recorded " + c.total + ".</div>";
    else if (c.total != null && g.rows.some(function (r) { return r.ext; })) h += '<div class="mrv-flag">External gets whatever is left: ' + c.extMiles + " miles so far.</div>";
    return h + "</div>";
  }).join("");
}
function fmtLongDay(iso) { var d = new Date(iso + "T12:00:00"); return d.toLocaleDateString("en-US", { weekday: "short" }) + " " + isoToMdy(iso); }
function mrvOpen(note) {
  mrvBuild(); MRV.note = note || "";
  openModal('<div class="modal-hd"><h2>Sync Delivery Dates</h2></div><div class="modal-body mrv-body">' +
    (MRV.note ? '<div class="note-bar">' + MRV.note + "</div>" : "") +
    '<p class="mrv-lead">Delivered orders from the last 31 days with no miles or no cost yet. Dashed boxes are suggestions: type over one and the leftover miles re-spread. Save confirms the miles and cost, and the order leaves this list. Orders that already have both are shown greyed so the day still adds up.</p>' +
    '<div id="mrv-cards">' + mrvCardsHtml() + "</div></div>" +
    '<div class="modal-ft"><button class="btn" id="modal-cancel">Close</button><button class="btn pri" id="mrv-save">Save</button></div>');
  $("#modal").classList.add("wide-modal", "sync-modal");
}
document.addEventListener("input", function (e) {
  var el = e.target.closest && e.target.closest("[data-mrv]"); if (!el) return;
  var p = el.dataset.mrv.split("|"), g = MRV.groups[+p[0]], r = g && g.rows[+p[1]]; if (!r) return;
  var v = el.value.replace(/[^0-9.]/g, ""), dot = v.indexOf("."), pos = el.selectionStart;
  if (dot >= 0) v = v.slice(0, dot + 1) + v.slice(dot + 1).replace(/\./g, "");      // one decimal point only
  var n = v === "" || v === "." ? null : Number(v);
  if (p[2] === "m") r.m = n; else r.cost = n;
  $("#mrv-cards").innerHTML = mrvCardsHtml();
  // The cards are redrawn from the numbers; put back exactly what was typed ("12." or "45.50") so a decimal can be entered.
  var back = document.querySelector('[data-mrv="' + el.dataset.mrv + '"]'); if (back) { back.value = v; back.focus(); try { back.setSelectionRange(pos, pos); } catch (x) { /* not a text box */ } }
});
function mrvSave() {
  var jobs = [];
  MRV.groups.forEach(function (g) {
    var c = mrvCalc(g);
    g.rows.forEach(function (r) {
      if (r.ext || r.done) return;
      var m = r.m != null ? r.m : c.sug[r.id];
      if (m == null || m <= 0) return;                         // nothing to save yet: the order stays on the list
      jobs.push({ r: r, m: m });
    });
  });
  if (!jobs.length) { toast("Nothing to save yet.", true); return; }
  var btn = $("#mrv-save"); if (btn) btn.disabled = true;
  busyStart("Saving mileage…");
  var i = 0, failed = 0;
  (function next() {
    if (i >= jobs.length) {
      busyEnd();
      return reload().then(function () {
        closeModal(); toast("Saved " + (jobs.length - failed) + " order" + (jobs.length - failed === 1 ? "" : "s") + (failed ? " · " + failed + " failed" : ""), failed > 0); render();
      }).catch(function (err) { if (btn) btn.disabled = false; toast(err.message || "Could not reload", true); });
    }
    var j = jobs[i++], body = { order_id: j.r.id, miles: String(j.m) };
    if (j.r.cost != null) body.freight_amount = String(j.r.cost);        // a typed cost wins; otherwise the server works it out from the miles
    api("freight", body).then(function () { return api("order/update", { id: j.r.id, miles_confirmed_at: new Date().toISOString() }); })
      .catch(function (err) { failed++; console.error(err); toast(err.message, true); }).then(next);
  })();
}

/* ── Sync Delivery Dates: dates, then Motive's missing days, then the review ── */
var SYNC_RUNNING = false;
function runSyncAll(btn) {
  if (btn.disabled || SYNC_RUNNING) return;
  SYNC_RUNNING = true; btn.disabled = true; busyStart("Syncing delivery dates…");
  var notes = [];
  api("sync-delivery-dates", {}).catch(function (err) { notes.push("Delivery dates: " + esc(err.message)); })
    .then(reload)
    .then(function () {
      busyStart("Reading ELD…");
      // every finished day of the last 31, not just the days with orders, so fleet and external miles are complete
      var days = motDaysBetween(motAddDays(TODAY, -31), motYesterday()), dayMap = days;
      return motEnsure(dayMap).catch(function (err) { notes.push("ELD: " + esc(err.message) + ". You can still type the miles by hand."); });
    })
    .then(function () { SYNC_RUNNING = false; btn.disabled = false; busyEnd(); mrvOpen(notes.join(" · ")); })
    .catch(function (err) { SYNC_RUNNING = false; btn.disabled = false; busyEnd(); toast(err.message, true); });
}
function syncOrderLabel(o) {
  if (o.is_transfer) return [o.transfer_no || o.notes || "Internal freight", (o.transfer_no && o.notes ? o.notes + (o.transfer_department_name ? " · " : "") : "") + (o.transfer_department_name || "")];
  if (o.kind === "internal") return [o.rexius_order_no || "Bag order", o.customer_name || (o.customer_party_id && party(o.customer_party_id) ? party(o.customer_party_id).name : "")];
  var who = o.broker_name || o.customer_name || "";
  return [o.rexius_order_no || o.broker_load_no || "External order", who];
}
document.addEventListener("click", function (e) { if (e.target.closest && e.target.closest("#mrv-save")) mrvSave(); });
function render() {
  // A drawn-again page would wipe an Employee # or Phone box that is being typed in: wait until you leave it (its blur handler redraws then).
  if (typeof empBusy === "function" && empBusy()) { EMP.pending = true; return; }
  if ((SUB === "cw" || SUB === "driver") && needsHistory(CW_START) && !HISTORY_FETCH)
    ensureHistory().then(function (got) { if (got) render(); });
  reindexLookups(); CELLS = cellContents(); buildOffDays(); buildDayNotes(); buildCatColor(); buildSheetCells(); buildGridFmt(); renderFmtBar();
  // #main's innerHTML is about to be replaced — the shared loc-suggest
  // portal (D228 follow-up) lives outside it and would otherwise survive
  // pointing at a now-detached SUGGEST_INPUT, a stale panel with nothing
  // real left to pick.
  var openSuggest = document.getElementById("loc-suggest-portal");
  if (openSuggest) openSuggest.style.display = "none";
  $("#conn").textContent = "";
  syncHeaderSeen();
  // The persistent top-level .sections/.subs bars are retired (D200). The
  // sidebar owns section navigation. Database and Settings use in-page tabs.
  renderSideNav();

  var main = $("#main");
  // The scheduler node is cached and re-inserted rather than rebuilt (below),
  // but a detached-and-reattached scrollable element loses its scrollTop in
  // most browsers — save it before main.innerHTML clears schedNode out of
  // the DOM, or switching away from Scheduler and back silently dumps the
  // view back to the top of its rolling window (D141).
  if (schedNode && schedNode.parentNode === main) schedScrollTop = schedNode.scrollTop;
  /* Redrawing the view you're already on (after a save/reload) puts every
     scrolling area back where it was; switching views starts at the top.
     Positions are matched by order, and the view's structure is the same
     from one draw to the next. */
  var viewKey = SEC + "|" + SUB + "|" + (SUB === "driver" ? DRIVER_VIEW : ""), SCROLL_SEL = ".grid-wrap, .pad, #main > div";
  var keepScroll = viewKey === LAST_VIEW_KEY ? [].map.call(main.querySelectorAll(SCROLL_SEL), function (el) { return [el.scrollTop, el.scrollLeft]; }) : null;
  // The selected cell is found again after the redraw (a save, a reload, a live update from the other dispatcher),
  // so it doesn't drop out from under you.
  var selQ = null, sd = keepScroll && SEL && SEL.dataset;
  if (sd && sd.table && sd.id && sd.field) selQ = 'td[data-table="' + sd.table + '"][data-id="' + sd.id + '"][data-field="' + CSS.escape(sd.field) + '"]';
  else if (sd && sd.sheet) selQ = 'td[data-sheet="' + sd.sheet + '"][data-r="' + sd.r + '"][data-c="' + sd.c + '"]';
  else if (sd && sd.key) selQ = 'td[data-key="' + CSS.escape(sd.key) + '"]';
  var railEl = $("#rail"), railTop = railEl ? railEl.scrollTop : 0;
  var navEl = $("#sidenav-body"), navTop = navEl ? navEl.scrollTop : 0;
  // Same view drawn again: the box or dropdown you were in gets the cursor back, with anything typed (same as the side window).
  var keepFocus = keepScroll && typeof drawerFocusKey === "function" ? drawerFocusKey(document.activeElement, main) : null;
  LAST_VIEW_KEY = viewKey;
  if (!keepScroll) requestAnimationFrame(function () { [].forEach.call(main.querySelectorAll(".grid-wrap, .rpt-page"), function (el) { el.classList.add("page-in"); }); });
  main.innerHTML = ""; applyZoom();
  if (SEC === "database") main.insertAdjacentHTML("beforeend", databaseTabsHtml());
  if (SEC === "settings") main.insertAdjacentHTML("beforeend", settingsTabsHtml());
  var railOn = !!RAIL_ON[SUB];
  $("#bodywrap").classList.toggle("norail", !railOn);
  $("#rail-wrap").style.display = railOn ? "flex" : "none";

  if (SUB === "sched") {
    main.insertAdjacentHTML("beforeend", vScheduler());
    if (!schedNode) { schedNode = buildScheduler(); if (SCHED_KEEP) schedNeedsScroll = false; }
    SCHED_KEEP = false;
    main.appendChild(schedNode);
    /* On a fresh build, land the viewport on today once it's in the DOM (D53).
       Reusing the cached node instead just restores wherever it was (D141). */
    if (schedNeedsScroll) {
      schedNeedsScroll = false;
      requestAnimationFrame(function () {
        var el = document.getElementById("row-" + TODAY);
        if (el) el.scrollIntoView({ block: "center" });
      });
    } else {
      // a live update can drop the cached grid before this frame runs; then there is nothing to restore
      var keepNode = schedNode; requestAnimationFrame(function () { if (keepNode) keepNode.scrollTop = schedScrollTop; });
    }
  } else if (SUB === "cw" || SUB === "driver" || SUB === "int" || SUB === "xfer" || SUB === "ext" ||
             SUB === "bill" || SUB === "transfers" || SUB === "rep" || SUB === "motive" || SEC === "database") {
    // Inserted straight into #main, not wrapped in a .pad (D137/D140,
    // extended to the three Orders trackers D237, and to Billing/Database
    // D256) — identical to how vScheduler()'s own toolbar+grid-wrap pair
    // are appended, so every list-style section now shares the same
    // header: zero-padding edge-to-edge width, real toolbar background
    // (no more `plain:true` for Billing/Database), and `.grid-wrap{flex:1}`
    // (already generic, not `.pad`-scoped) fills all remaining height
    // instead of sitting inset inside `.pad`'s own padding. Nate: "we do
    // need to create this header system for the database and billing
    // sections to match the app." Billing's own multiple stacked sections
    // (drop zones, unmatched docs, invoice pool, billing queue) are wrapped
    // in ONE `.grid-wrap` by `vBilling()` so they scroll together as a
    // single region below the fixed toolbar, same as before — just not
    // inset. Database's `.pad.grid-pad` hack (D93) is retired outright:
    // it was hand-rolling the exact same flex-fill-and-scroll behavior
    // `main`/`.grid-wrap` already provide generically, just with padding.
    main.insertAdjacentHTML("beforeend", SUB === "cw" ? vCurrentWeek() : SUB === "driver" ? vDriverView() :
      SUB === "int" ? vInternal() : SUB === "xfer" ? vInternalFreight() : SUB === "ext" ? vOrders("external") :
      SUB === "bill" ? vBilling() : SUB === "transfers" ? vTransfers() : SUB === "rep" ? vReports() : SUB === "motive" ? vMotive() : vDatabase(SUB));
  } else {
    var html = SUB === "rep" ? vReports() : vSettings(SUB);
    var pad = document.createElement("div");
    pad.className = "pad";
    pad.innerHTML = html;
    main.appendChild(pad);
  }
  if (SEC === "database" || SEC === "settings") {
    requestAnimationFrame(function () {
      var activeDbTab = document.querySelector("#database-tabs .sub-tab[aria-selected=true],#settings-tabs .sub-tab[aria-selected=true]");
      if (activeDbTab) activeDbTab.scrollIntoView({ block: "nearest", inline: "nearest" });
    });
  }
  if (railOn) renderRail();
  if (keepScroll && keepScroll.length) {
    var els = main.querySelectorAll(SCROLL_SEL);
    keepScroll.forEach(function (p, i) { if (els[i] && (p[0] || p[1])) { els[i].scrollTop = p[0]; els[i].scrollLeft = p[1]; } });
  }
  if (railEl && $("#rail")) $("#rail").scrollTop = railTop;
  if (navEl && $("#sidenav-body")) $("#sidenav-body").scrollTop = navTop;
  if (selQ && !SEL.isConnected) {
    var again = main.querySelector(selQ);
    SEL = again || null;
    if (again) { again.classList.add("sel"); if (typeof positionFillHandle === "function") positionFillHandle(); }
    renderFmtBar();
  }
  if (keepFocus) {
    var fEl = main.querySelectorAll(keepFocus.sel)[keepFocus.i];
    if (fEl) {
      if (keepFocus.typed != null) fEl.value = keepFocus.typed;
      quietFocus(fEl);
      if (keepFocus.typed != null) Object.keys(keepFocus.ds).forEach(function (k) { fEl.dataset[k] = keepFocus.ds[k]; });
      if (keepFocus.pos && keepFocus.pos[0] != null) { try { fEl.setSelectionRange(keepFocus.pos[0], keepFocus.pos[1]); } catch (x) {} }
    }
  }
}
function placeNewOrder(oid, key) {
  if (CELLS[key] && (CELLS[key].oid || (CELLS[key].text || "").trim())) { toast("That cell isn't empty any more, so the new order is in Staging.", true); return; }
  moveLoad(oid, "STAGE", key).then(function () {
    render();
    histPush("place new order", function () { return moveLoad(oid, key, "STAGE"); }, function () { return moveLoad(oid, "STAGE", key); });
    toast("The new order is in that cell.");
  }).catch(function (e) { toast("The order was made but couldn't go in that cell: " + e.message, true); });
}
var LAST_VIEW_KEY = null, SCHED_KEEP = false, DRIVER_BOOTED = false;
var AUTOSTAGE_OFF = false;
function reload() { RELOADING++; return api("bootstrap").then(function (d) {
  // A reload rebuilds the Scheduler; keep the spot you were at instead of
  // snapping back to today.
  if (schedNode && schedNode.parentNode) { schedScrollTop = schedNode.scrollTop; SCHED_KEEP = true; }
  // Any order that wasn't here before this reload (a rate con, a pasted load, New Order, a copy) goes straight into the
  // Staging rail. Reserving a block of numbers or bulk-adding blanks turns this off for that one reload.
  var prevIds = DB && DB.orders ? DB.orders.map(function (o) { return o.id; }) : null;
  DB = d;
  stageFromDB();
  if (prevIds && prevIds.length && !AUTOSTAGE_OFF) {
    var seenIds = {}; prevIds.forEach(function (id) { seenIds[id] = 1; });
    var pmNew = placement();
    var fresh = [];
    (d.orders || []).forEach(function (o) { if (!seenIds[o.id] && canStageOrder(o, pmNew[o.id])) { STAGED.push(o.id); fresh.push(o.id); } });
    // New order from a Scheduler cell's right-click: the first one made goes into that cell (within 10 minutes of asking).
    if (fresh.length && typeof PLACE_INTO !== "undefined" && PLACE_INTO && Date.now() - PLACE_INTO.at < 10 * 60000) {
      var pkey = PLACE_INTO.key, pid = fresh[0]; PLACE_INTO = null;
      setTimeout(function () { placeNewOrder(pid, pkey); }, 0);
    }
  }
  schedNode = null; render();
  if (typeof rptOnReload === "function") rptOnReload();
  if (!DRIVER_BOOTED) { DRIVER_BOOTED = true; loadDriverActivity(); }   // first load: bring in notes, scans, views
  if (typeof refreshDrawerChipPreview === "function") refreshDrawerChipPreview();
  // Keep the durable History panel current with whatever just changed —
  // reload() already runs after essentially every mutation in the app, so
  // this is "live" without any polling/websocket infrastructure (D134).
  if (typeof historyPanelOpen === "function" && historyPanelOpen()) loadHistoryPanel();
}).finally(function () { RELOADING--; AUTOSTAGE_OFF = false; }); }

/* ── Global search (D44) — type anything, it scrapes the already-loaded DB and
   jumps you to the match: an order opens its drawer, everything else navigates
   to the Database tab where it lives. Arrow keys + Enter, or click. */
/* ── Flexible date search (D55) ──────────────────────────────────────────────
   Type a date in the search bar to jump the rolling calendar there, in almost
   any format: "march 2025", "mar 15 2025", "03/04/25", "3-4-2025", ISO. */
var MONTHNAMES = { january: 0, february: 1, march: 2, april: 3, may: 4, june: 5,
  july: 6, august: 7, september: 8, october: 9, november: 10, december: 11,
  jan: 0, feb: 1, mar: 2, apr: 3, jun: 5, jul: 6, aug: 7, sep: 8, sept: 8, oct: 9, nov: 10, dec: 11 };
function normYear(s) { var n = parseInt(s, 10); return n < 100 ? 2000 + n : n; }
function mkDateObj(y, mo, d, monthLevel) {
  var dt = new Date(Date.UTC(y, mo, d));
  return { ds: iso(dt), monthLevel: !!monthLevel, y: dt.getUTCFullYear(), mo: dt.getUTCMonth() };
}
function parseDateQuery(q) {
  q = (q || "").trim().toLowerCase();
  if (!q) return null;
  var m;
  if ((m = q.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/)) && +m[2] >= 1 && +m[2] <= 12)
    return mkDateObj(+m[1], +m[2] - 1, +m[3], false);
  if ((m = q.match(/^(\d{1,2})[\/\-.](\d{1,2})(?:[\/\-.](\d{2,4}))?$/)) &&
      +m[1] >= 1 && +m[1] <= 12 && +m[2] >= 1 && +m[2] <= 31)
    return mkDateObj(m[3] != null ? normYear(m[3]) : +TODAY.slice(0, 4), +m[1] - 1, +m[2], false);
  var monIdx = null, tokens = q.split(/[\s,]+/);
  for (var i = 0; i < tokens.length; i++) if (MONTHNAMES.hasOwnProperty(tokens[i])) { monIdx = MONTHNAMES[tokens[i]]; break; }
  if (monIdx != null) {
    var nums = (q.match(/\d{1,4}/g) || []).map(Number), day = null, year = null;
    nums.forEach(function (n) { if (n >= 1000) year = n; else if (n > 31) year = normYear(String(n)); else if (day == null) day = n; });
    if (year == null) year = +TODAY.slice(0, 4);
    return day == null ? mkDateObj(year, monIdx, 1, true) : mkDateObj(year, monIdx, day, false);
  }
  return null;
}
function monthLabel(dq) { var n = MON[dq.mo]; return n.charAt(0) + n.slice(1).toLowerCase() + " " + dq.y; }
function prettyDate(ds) {
  return new Date(ds + "T00:00:00Z").toLocaleDateString("en-US", { weekday: "short", timeZone: "UTC" }) + " " + isoToMdy(ds);
}
/* Orders sitting on a given date on the board (any truck, any slot). */
function loadsOnDate(ds) {
  var seen = {}, res = [];
  for (var k in CELLS) if (k.indexOf("|" + ds + "|") >= 0) {
    var v = CELLS[k];
    if (v && v.oid && !seen[v.oid]) { seen[v.oid] = 1; var o = order(v.oid); if (o) res.push(o); }
  }
  return res;
}
function gotoDate(ds, oid) {
  SEC = "dispatch"; SUB = "sched"; SEL = null; render(); jumpTo(ds);
  if (oid) openOrder(oid);
}

var GS_RESULTS = [], GS_SEL = -1;
function searchResults(qraw) {
  var q = (qraw || "").trim().toLowerCase();
  var out = [];
  /* Date jump first — the top hit for a date-shaped query (D55). */
  var dq = parseDateQuery(q);
  if (dq && dq.monthLevel) {
    out.push({ type: "Date", label: "Go to " + monthLabel(dq), sub: "Scheduler",
      run: function () { gotoDate(dq.ds); } });
  } else if (dq) {
    out.push({ type: "Date", label: "Go to " + prettyDate(dq.ds), sub: "Scheduler",
      run: function () { gotoDate(dq.ds); } });
    loadsOnDate(dq.ds).forEach(function (o) {
      out.push({ type: "Load", label: buildChip(o).title + " · " + prettyDate(dq.ds),
        sub: o.rexius_order_no || o.broker_load_no || "",
        run: function () { gotoDate(dq.ds, o.id); } });
    });
  }
  if (q.length < 2) return out.slice(0, 14);
  /* Records (customers, brokers, places, drivers, trucks) are listed before orders, best match first (the name itself,
     then names starting with it), so "rosboro" shows Rosboro the customer and its places, not just 14 of its orders.
     Picking one opens that row, selected, instead of the top of the list. */
  var recs = [], ords = [];
  function rank(name) { var n = String(name || "").toLowerCase(); return n === q ? 0 : n.indexOf(q) === 0 ? 1 : 2; }
  function goRow(sub, table, id) {
    SEC = "database"; SUB = sub; SEL = null; render();
    setTimeout(function () {
      var td = document.querySelector('#main td[data-table="' + table + '"][data-id="' + id + '"]');
      if (td) { selectCell(td); td.scrollIntoView({ block: "center", inline: "nearest" }); }
    }, 60);
  }
  // A number matches with or without its dashes: 1212260012 finds 12-1226-0012, and 12-1226-0012 finds 1212260012.
  // (Only for queries with a digit; spaces, dots and slashes are ignored the same way.)
  var SEP = /[\s\-.\/#]+/g, qd = /\d/.test(q) ? q.replace(SEP, "") : "";
  if (qd.length < 3) qd = "";
  function has() { for (var i = 0; i < arguments.length; i++) {
    var v = arguments[i]; if (v == null) continue;
    var s = String(v).toLowerCase();
    if (s.indexOf(q) >= 0 || (qd && s.replace(SEP, "").indexOf(qd) >= 0)) return true; } return false; }
  DB.orders.forEach(function (o) {
    var cust = o.customer_party_id && party(o.customer_party_id), brok = o.broker_party_id && party(o.broker_party_id);
    if (has(o.rexius_order_no, o.broker_load_no, o.transfer_no, o.po_number, o.delivery_number, o.notes,
            cust && cust.name, brok && brok.name)) {
      ords.push({ type: o.is_transfer ? "Internal Freight" : o.kind === "internal" ? "Internal" : "Order",
        label: (o.rexius_order_no || o.broker_load_no || o.transfer_no || "no #") + " · " + buildChip(o).title,
        sub: [o.po_number && "PO " + o.po_number, o.broker_load_no && "load " + o.broker_load_no,
              o.delivery_number && "del " + o.delivery_number].filter(Boolean).join(" · "),
        run: function () { openOrder(o.id); } });
    }
  });
  DB.parties.forEach(function (p) {
    var isCust = p.is_customer && !p.customer_archived_at;
    var isBroker = p.is_broker && !p.broker_archived_at;
    if (!isCust && !isBroker && !p.is_carrier) return;
    if (has(p.name, p.ap_email, p.manager_name, p.rexius_customer_no, p.notes)) {
      recs.push({ type: isCust ? "Customer" : isBroker ? "Broker" : "Carrier", label: p.name, r: rank(p.name),
        sub: p.rexius_customer_no ? "Rexius #" + p.rexius_customer_no : (p.ap_email || p.manager_name || ""),
        run: function () { goRow(isCust ? "bagger" : "brokers", "parties", p.id); } });
    }
  });
  DB.locations.forEach(function (l) {
    var owner = l.party_id ? party(l.party_id) : null;
    if (owner && owner.is_customer && owner.customer_archived_at) return;
    if (has(l.name, l.city, l.address)) {
      recs.push({ type: "Location", label: l.name, r: rank(l.name), sub: [l.city, l.state].filter(Boolean).join(", "),
        run: function () { goRow(l.party_id ? "bagger" : "pickdrop", "locations", l.id); } });
    }
  });
  DB.drivers.forEach(function (d) {
    if (has(d.full_name)) recs.push({ type: "Driver", label: d.full_name, sub: "", r: rank(d.full_name),
      run: function () { goRow("fleet", "drivers", d.id); } });
  });
  DB.trucks.forEach(function (t) {
    if (has(t.number, "truck " + t.number)) recs.push({ type: "Truck", label: "Truck " + t.number, sub: t.eq || "", r: rank(t.number) && rank("truck " + t.number),
      run: function () { goRow("fleet", "trucks", t.id); } });
  });
  recs.sort(function (a, b) { return a.r - b.r; });
  var room = 14 - out.length, recN = Math.min(recs.length, Math.max(6, room - ords.length));
  out = out.concat(recs.slice(0, recN), ords).slice(0, 14);
  if (!out.length) out.push({ type: "", label: "No matches", sub: "", none: true, run: function () {} });
  return out;
}
function paintSearch() {
  var panel = $("#gsearch-results");
  if (!GS_RESULTS.length) { panel.style.display = "none"; panel.innerHTML = ""; return; }
  panel.innerHTML = GS_RESULTS.map(function (r, i) {
    return '<div class="gs-opt' + (r.none ? " none" : i === GS_SEL ? " on" : "") + '" data-gsi="' + i + '">' +
      '<span class="gs-ty">' + esc(r.type) + "</span>" +
      '<span class="gs-lb">' + esc(r.label) + "</span>" +
      (r.sub ? '<span class="gs-sb">' + esc(r.sub) + "</span>" : "") + "</div>";
  }).join("");
  panel.style.display = "block";
}
function renderSearch() {
  GS_RESULTS = searchResults($("#gsearch").value); GS_SEL = GS_RESULTS.length ? 0 : -1; paintSearch();
  // Search covers older history too — fetch it once, then refresh the results.
  if ($("#gsearch").value.trim() && DB && DB.history_cutoff && !HISTORY_FETCH) {
    ensureHistory().then(function (got) {
      if (!got) return;
      applyHistory();
      if ($("#gsearch").value.trim()) renderSearch();
    });
  }
}
function gsActivate(i) {
  var r = GS_RESULTS[i]; if (!r) return;
  $("#gsearch-results").style.display = "none"; $("#gsearch").value = ""; GS_RESULTS = []; GS_SEL = -1;
  r.run();
}
/* ═══ 06-modals-grids ═══ */
/* ── Modal + Add-customer popup (D46) ────────────────────────────────────── */
/* A popup holding typing that isn't saved yet can set MODAL_DIRTY (a function returning a question, or "" when nothing is
   unsaved). Closing it by Escape, Cancel/Close or a click outside then asks first; Save closes it as before. */
var MODAL_DIRTY = null;
function modalDismissOk() { var q = MODAL_DIRTY && MODAL_DIRTY(); return !q || window.confirm(q); }
function openModal(html) {
  MODAL_DIRTY = null;
  var m = $("#modal");
  if (!m) { m = document.createElement("div"); m.id = "modal"; document.body.appendChild(m); }
  delete m.dataset.keyConfirming; m.classList.remove("route-modal", "wide-modal", "sync-modal", "rpt-modal");
  m.innerHTML = '<div class="modal-card">' + html + "</div>";
  m.classList.add("on"); $("#scrim").classList.add("on");
}
/* ── Pickup / Drop in the side window ─────────────────────────────────────
   A small spreadsheet: one numbered row per stop. Column 1 is the number (click it to select the row, then
   press Delete), column 2 a Pick | Drop toggle, column 3 the Pick/Drop List search (name, with the full
   address under it), column 4 a free-text appointment. Every order opens with a Pick on top (locked) and a
   Drop under it; "+ Add Stop" adds a Drop row that can be flipped to a Pick. Every edit saves right away. */
var ROUTE_SEL = null;   // { oid, i }: the highlighted row
/* Route edits save in order, each built from the one before it. Every edit sends the whole list of stops, so two quick
   edits (a stop's place, then its appointment right away) used to race: the second was built before the first came back
   and put the old place back. ROUTE_WANT holds the newest wanted list while saves are going; ROUTE_SEQ skips a save that
   a newer edit already covers. */
var ROUTE_WANT = {}, ROUTE_SEQ = {}, ROUTE_CHAIN = {};
function routeCopy(stops) { return stops.map(function (s) { return Object.assign({}, s); }); }
function drawerRouteStops(o) {
  if (ROUTE_WANT[o.id]) return routeCopy(ROUTE_WANT[o.id]);
  if (o.route_mode === "custom") return orderStops(o.id).map(function (s) {
    return { stop_type: s.stop_type, location_id: s.location_id, reference_number: s.reference_number || "", appt: s.notes || "",
      scheduled_at: s.scheduled_at, appointment_required: s.appointment_required, pallet_count: s.pallet_count };
  });
  return [
    { stop_type: "pickup", location_id: o.pickup_location_id, reference_number: o.po_number || "", appt: o.pick_appt_text || "" },
    { stop_type: "delivery", location_id: o.delivery_location_id, reference_number: o.delivery_number || "", appt: o.drop_appt_text || "" }
  ];
}
function routeValid(stops) {
  return stops.length >= 2 && stops[0].stop_type === "pickup" && stops.some(function (s) { return s.stop_type === "delivery"; });
}
// Full address on one line: street, city, state and ZIP.
function routeAddr(l) {
  if (!l) return "";
  var cs = [l.city, l.state].filter(Boolean).join(", ");
  return [l.address, [cs, l.postal_code].filter(Boolean).join(" ")].filter(Boolean).join(", ");
}
/* A stop's phone: the place's phone on the Pick/Drop List. Typing in the Phone box saves it to the place. */
function stopPhone(o, locId) { var l = locId ? locById(locId) : null; return l && l.phone ? String(l.phone).trim() : ""; }
function routeSectionHtml(o, sug, locked) {
  var oid = o.id, stops = drawerRouteStops(o), custom = o.route_mode === "custom";
  // Delivered/billed multi-stop routes are read-only (the database protects history). A normal order stays editable.
  if (locked && custom) {
    return '<div class="route-summary">' + stops.map(function (s, i) {
      var l = s.location_id ? locById(s.location_id) : null;
      return '<span><strong>' + (i + 1) + " " + (s.stop_type === "pickup" ? "PICK" : "DROP") + "</strong> " + esc(l ? l.name : "— location needed —") +
        (l && routeAddr(l) ? ", " + esc(routeAddr(l)) : "") + (stopPhone(o, s.location_id) ? ", " + esc(stopPhone(o, s.location_id)) : "") + (s.appt ? ' · <i>' + esc(s.appt) + "</i>" : "") + "</span>"; }).join("") + "</div>";
  }
  var sel = ROUTE_SEL && ROUTE_SEL.oid === oid && ROUTE_SEL.i < stops.length ? ROUTE_SEL.i : null;
  var prefilled = !custom && ((!o.pickup_location_id && sug.pickup) || (!o.delivery_location_id && sug.delivery));
  // One row per stop: Name, Address, Phone, Appointment, each its own cell. Click a cell to select (copy) it; Shift-click
  // another cell, or click the row number, to select several and copy them all. Typing in Name, Address or Phone (no place
  // yet) searches the Pick/Drop List by that.
  var h = '<div class="grid-wrap route-wrap"><table class="data route-tbl" data-rtoid="' + oid + '"><thead><tr><th class="rowgut-h" style="width:26px">#</th>' +
    '<th style="width:54px">Type</th><th style="width:27%">Name</th><th>Address</th><th style="width:116px">Phone</th><th style="width:17%">Appt</th></tr></thead><tbody>';
  stops.forEach(function (st, i) {
    var l = st.location_id ? locById(st.location_id) : null, isP = st.stop_type === "pickup", lockType = i === 0 || locked;
    var field = custom ? "stop:" + i : (i === 0 ? "pickup_location_id" : "delivery_location_id");
    var suggest = custom ? null : (i === 0 ? sug.pickup : sug.delivery);
    var canDrag = i >= 1 && !locked;
    var rowCls = "rt-row" + (sel === i ? " rt-sel" : "");
    h += '<tr class="' + rowCls + '" data-rtrow="' + i + '"><td class="rowgut' + (sel === i ? " on" : "") + (canDrag ? " rt-drag" : "") + '" data-rtsel="' + i + '"' +
      (canDrag ? ' draggable="true" title="Click to select this row (Cmd+C copies it), drag to reorder"' : ' title="Click to select this row (Cmd+C copies it)"') + ">" + (i + 1) + "</td>" +
      // One button: shows this stop's type, a click switches Pick <-> Drop (the first stop is always the Pick)
      '<td class="rt-type"><button type="button" tabindex="-1" class="rt-tog ' + (isP ? "pick" : "drop") + '" data-routetype="' + i + "|" + (isP ? "delivery" : "pickup") + '"' +
        (lockType ? " disabled" : ' title="Click to make it a ' + (isP ? "Drop" : "Pick") + '"') + ">" + (isP ? "Pick" : "Drop") + "</button></td>" +
      '<td class="rt-loc" data-rtcol="0">' + locCombo(oid, field, st.location_id, suggest) +
        (locTyped(oid, field, st.location_id) != null ? '<div class="rt-addr rt-unsaved">Not set: pick it from the list, or + Add New Location</div>' : "") + "</td>" +
      '<td class="rt-loc" data-rtcol="1"' + (l && routeAddr(l) ? ' title="' + esc(routeAddr(l)) + '"' : "") + ">" + locCombo(oid, field, st.location_id, null, "address") + "</td>" +
      // Phone: with a place set it is that place's phone (typing saves it to the Pick/Drop List); with none it searches by phone.
      '<td class="rt-phone" data-rtcol="2">' + (l ? '<input class="cell-i" type="text" maxlength="40" data-stopphone="' + i + '" data-locid="' + esc(st.location_id) +
        '" placeholder="Phone" value="' + esc(stopPhone(o, st.location_id)) + '" title="Saves to ' + esc(l.name) + ' on the Pick/Drop List">'
        : locCombo(oid, field, null, null, "phone")) + "</td>" +
      '<td class="rt-appt" data-rtcol="3"><input class="cell-i" type="text" maxlength="120" data-stopappt="' + i + '" placeholder="e.g. 10/8 7-9 AM" value="' + esc(st.appt || "") + '">' +
        "</td></tr>";
  });
  h += "</tbody></table></div>";
  if (!locked) {
    h += '<div class="rt-tools"><button class="btn sm" data-stop-add="1">+ Add Stop</button>' +
      '<span class="rt-hint">' + (sel != null ? "Row " + (sel + 1) + " selected: press Delete to remove it" : "Drag a row number to reorder, or click it and press Delete") + "</span></div>";
  } else {
    h += '<div class="note-bar" style="margin-top:7px">This order is delivered or billed, so its route is locked: no extra stops. Open an order that is not delivered yet to add stops.</div>';
  }
  if (prefilled) h += '<div class="note-bar" style="margin-top:7px">Prefilled from the rate con — confirm each or pick from the list.</div>';
  return h;
}
// Re-open the side window without losing the scroll position or where the cursor was (Tab after picking a
// location lands in that row's Appt box and stays there, with anything already typed).
function routeReopen(oid, focusSel) {
  var body = document.querySelector("#drawer .dw-body"), top = body ? body.scrollTop : 0, keep = null;
  var ae = document.activeElement;
  if (ae && ae.closest && ae.closest("#drawer")) {
    if (ae.getAttribute("data-stopappt") != null) keep = { sel: '[data-stopappt="' + ae.getAttribute("data-stopappt") + '"]', val: ae.value, pos: ae.selectionStart };
    else if (ae.getAttribute("data-loccombo") != null) {
      var m = /^stop:(\d+)$/.exec(ae.getAttribute("data-loccombo")), ri = m ? m[1] : (ae.getAttribute("data-loccombo") === "pickup_location_id" ? "0" : ae.getAttribute("data-loccombo") === "delivery_location_id" ? "1" : null);
      if (ri != null) keep = { sel: '[data-stopappt="' + ri + '"]' };   // still in the location box: carry on to this row's Appt
    }
  }
  openOrder(oid);
  var nb = document.querySelector("#drawer .dw-body"); if (nb) nb.scrollTop = top;
  var target = focusSel || (keep && keep.sel);
  if (target) {
    var el = document.querySelector(target);
    if (el) {
      el.focus({ preventScroll: true });
      if (keep && keep.val != null && !focusSel) { el.value = keep.val; try { el.setSelectionRange(keep.pos, keep.pos); } catch (x) {} }
    }
  }
}
// Save a changed list of stops right away (every edit saves). sel = the row to keep highlighted afterwards.
function routeApply(oid, stops, sel, focusSel) {
  stops[0].stop_type = "pickup";
  if (!routeValid(stops)) { toast("A route needs a Pick first and at least one Drop.", true); routeReopen(oid); return; }
  ROUTE_SEL = sel == null ? null : { oid: oid, i: sel };
  saveDrawerRoute(oid, stops, focusSel);
}
function saveDrawerRoute(oid, stops, focusSel) {
  ROUTE_WANT[oid] = routeCopy(stops);
  var seq = ROUTE_SEQ[oid] = (ROUTE_SEQ[oid] || 0) + 1;
  ROUTE_CHAIN[oid] = (ROUTE_CHAIN[oid] || Promise.resolve()).then(function () {
    if (seq !== ROUTE_SEQ[oid]) return;                       // a newer edit saves the whole list
    return routeSaveNow(oid, ROUTE_WANT[oid]).then(function () {
      if (seq !== ROUTE_SEQ[oid]) return;
      return reload().then(function () { delete ROUTE_WANT[oid]; routeReopen(oid, focusSel); });
    });
  }).catch(function (err) { delete ROUTE_WANT[oid]; toast(err.message, true); return reload().then(function () { routeReopen(oid); }); });
}
function routeSaveNow(oid, stops) {
  var simple = stops.length === 2 && stops[0].stop_type === "pickup" && stops[1].stop_type === "delivery";
  var clean = stops.map(function (s) {
    return { stop_type: s.stop_type, location_id: s.location_id || null, reference_number: s.reference_number || "",
      scheduled_at: s.scheduled_at || null, appointment_required: !!s.appointment_required,
      pallet_count: s.pallet_count == null ? "" : s.pallet_count, notes: simple ? "" : (s.appt || "") };
  });
  return api("order/route", { order_id: oid, stops: clean, route_mode: simple ? "simple" : "custom" })
    .then(function () { return simple ? api("order/update", { id: oid, pick_appt_text: stops[0].appt || "", drop_appt_text: stops[1].appt || "" }) : null; });
}
// A location picked in one of the stop boxes ("stop:<index>").
function drawerStopPick(oid, field, locId, focusSel) {
  var o = order(oid); if (!o) return;
  var i = +field.split(":")[1], w = drawerRouteStops(o); if (!w[i]) return;
  delete LOC_TYPED[oid + "|" + field];
  w[i].location_id = locId || null;
  routeApply(oid, w, ROUTE_SEL && ROUTE_SEL.oid === oid ? ROUTE_SEL.i : null, focusSel);
}
function routeDeleteSelected() {
  var o = DRAWER_OID && order(DRAWER_OID); if (!o || !ROUTE_SEL || ROUTE_SEL.oid !== o.id) return;
  var w = drawerRouteStops(o), i = ROUTE_SEL.i;
  if (i < 1) { toast("The first row is always the Pick.", true); return; }
  if (w.length <= 2) { toast("A route needs a Pick and a Drop, so the last two rows stay.", true); return; }
  w.splice(i, 1); routeApply(o.id, w, null);
}
document.addEventListener("click", function (e) {
  if (!DRAWER_OID) return;
  var o = order(DRAWER_OID); if (!o) return;
  var g = e.target.closest && e.target.closest("[data-rtsel]");
  if (g) { var gi = +g.getAttribute("data-rtsel"); ROUTE_SEL = ROUTE_SEL && ROUTE_SEL.oid === o.id && ROUTE_SEL.i === gi ? null : { oid: o.id, i: gi }; routeReopen(o.id); return; }
  var add = e.target.closest && e.target.closest("[data-stop-add]");
  if (add) {
    var w = drawerRouteStops(o); w.push({ stop_type: "delivery", location_id: null, reference_number: "", appt: "" });
    routeApply(o.id, w, null, '[data-loccombo="stop:' + (w.length - 1) + '"]');
    return;
  }
  var ty = e.target.closest && e.target.closest("[data-routetype]");
  if (ty && !ty.disabled) {
    var pr = ty.getAttribute("data-routetype").split("|"), w2 = drawerRouteStops(o);
    if (w2[+pr[0]] && w2[+pr[0]].stop_type !== pr[1]) { w2[+pr[0]].stop_type = pr[1]; routeApply(o.id, w2, ROUTE_SEL && ROUTE_SEL.oid === o.id ? ROUTE_SEL.i : null); }
    return;
  }
});
/* Copying from the stop list. A click in a cell selects its text (Cmd+C copies that cell). Shift-click another cell to select
   every cell between the two; a clicked row number selects that whole stop. Cmd+C then copies them as tab-separated text
   (rows on their own lines), so they paste into separate cells in a spreadsheet. */
var RT_CELL = null, RT_RANGE = null;   // the last cell clicked ({r, c}); the Shift-selected range ({a, b})
function rtCellOf(td) { var tr = td && td.closest("tr[data-rtrow]"); return tr ? { r: +tr.getAttribute("data-rtrow"), c: +td.getAttribute("data-rtcol") } : null; }
function rtPaintRange() {
  [].forEach.call(document.querySelectorAll("#drawer .route-tbl td.rt-csel"), function (td) { td.classList.remove("rt-csel"); });
  if (!RT_RANGE) return;
  var r0 = Math.min(RT_RANGE.a.r, RT_RANGE.b.r), r1 = Math.max(RT_RANGE.a.r, RT_RANGE.b.r), c0 = Math.min(RT_RANGE.a.c, RT_RANGE.b.c), c1 = Math.max(RT_RANGE.a.c, RT_RANGE.b.c);
  [].forEach.call(document.querySelectorAll("#drawer .route-tbl td[data-rtcol]"), function (td) {
    var p = rtCellOf(td); if (p && p.r >= r0 && p.r <= r1 && p.c >= c0 && p.c <= c1) td.classList.add("rt-csel");
  });
}
function rtCellText(r, c) {
  var td = document.querySelector('#drawer .route-tbl tr[data-rtrow="' + r + '"] td[data-rtcol="' + c + '"]');
  var inp = td && td.querySelector("input"); return inp ? inp.value.trim() : "";
}
document.addEventListener("mousedown", function (e) {
  var td = e.target.closest && e.target.closest("#drawer .route-tbl td[data-rtcol]");
  if (!td) { if (!(e.target.closest && e.target.closest("#drawer .route-tbl"))) { RT_RANGE = null; rtPaintRange(); } return; }
  var p = rtCellOf(td); if (!p) return;
  if (e.shiftKey && RT_CELL) {
    e.preventDefault();   // no cursor move: this is a selection
    RT_RANGE = { a: RT_CELL, b: p };
    if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
    rtPaintRange();
    return;
  }
  RT_CELL = p; RT_RANGE = null; rtPaintRange();
}, true);
document.addEventListener("keydown", function (e) {
  if (!(e.metaKey || e.ctrlKey) || String(e.key).toLowerCase() !== "c" || !DRAWER_OID) return;
  var a = document.activeElement, typing = a && /^(INPUT|TEXTAREA)$/.test(a.tagName) && a.selectionStart !== a.selectionEnd;
  var r0, r1, c0, c1;
  if (RT_RANGE) {
    r0 = Math.min(RT_RANGE.a.r, RT_RANGE.b.r); r1 = Math.max(RT_RANGE.a.r, RT_RANGE.b.r);
    c0 = Math.min(RT_RANGE.a.c, RT_RANGE.b.c); c1 = Math.max(RT_RANGE.a.c, RT_RANGE.b.c);
  } else if (!typing && ROUTE_SEL && ROUTE_SEL.oid === DRAWER_OID && document.querySelector("#drawer .route-tbl")) {
    r0 = r1 = ROUTE_SEL.i; c0 = 0; c1 = 3;
  } else return;   // a cell's own selected text: the browser copies it
  var lines = [];
  for (var r = r0; r <= r1; r++) { var cells = []; for (var c = c0; c <= c1; c++) cells.push(rtCellText(r, c)); lines.push(cells.join("\t")); }
  e.preventDefault();
  var text = lines.join("\n");
  (navigator.clipboard && navigator.clipboard.writeText ? navigator.clipboard.writeText(text) : Promise.reject()).then(function () {
    toast("Copied " + ((r1 - r0 + 1) * (c1 - c0 + 1)) + " cells");
  }, function () { toast("Couldn't copy here. Select a cell's text and copy it instead.", true); });
}, true);
/* Drag a row number to move that stop (never above the first Pick). */
var RT_DRAG = null;
document.addEventListener("dragstart", function (e) {
  var g = e.target.closest && e.target.closest("td.rt-drag[data-rtsel]"); if (!g || !DRAWER_OID) return;
  RT_DRAG = { oid: DRAWER_OID, i: +g.getAttribute("data-rtsel") };
  e.dataTransfer.effectAllowed = "move"; try { e.dataTransfer.setData("text/plain", "route-row"); } catch (x) {}
  g.closest("tr").classList.add("rt-dragging");
});
document.addEventListener("dragover", function (e) {
  if (!RT_DRAG) return;
  var tr = e.target.closest && e.target.closest("tr[data-rtrow]"); if (!tr || +tr.getAttribute("data-rtrow") < 1) return;
  e.preventDefault(); e.dataTransfer.dropEffect = "move";
  [].forEach.call(document.querySelectorAll(".rt-over"), function (x) { x.classList.remove("rt-over"); });
  tr.classList.add("rt-over");
});
document.addEventListener("drop", function (e) {
  if (!RT_DRAG) return;
  var tr = e.target.closest && e.target.closest("tr[data-rtrow]"), d = RT_DRAG; RT_DRAG = null;
  [].forEach.call(document.querySelectorAll(".rt-over,.rt-dragging"), function (x) { x.classList.remove("rt-over", "rt-dragging"); });
  var o = order(d.oid); if (!tr || !o || d.oid !== DRAWER_OID) return;
  var j = +tr.getAttribute("data-rtrow"), w = drawerRouteStops(o);
  if (j < 1 || j === d.i || !w[d.i]) return;
  e.preventDefault();
  var moved = w.splice(d.i, 1)[0]; w.splice(j, 0, moved);
  routeApply(d.oid, w, j);
});
document.addEventListener("dragend", function () {
  RT_DRAG = null; [].forEach.call(document.querySelectorAll(".rt-over,.rt-dragging"), function (x) { x.classList.remove("rt-over", "rt-dragging"); });
});
document.addEventListener("change", function (e) {
  if (!DRAWER_OID) return;
  var o = order(DRAWER_OID); if (!o) return;
  var ap = e.target.closest && e.target.closest("[data-stopappt]");
  if (!ap) return;
  var i = +ap.getAttribute("data-stopappt"), text = ap.value.trim();
  if (o.route_mode !== "custom") {
    apptSet(o.id, i === 0 ? "pick" : "drop", text).then(function () {
      var found = schedValueForOrder(o.id); if (found) repaintCell(found.key);
      refreshDrawerChipPreview();
    }).catch(function (err) { toast(err.message, true); });
    return;
  }
  var w4 = drawerRouteStops(o); if (!w4[i]) return; w4[i].appt = text;
  routeApply(o.id, w4, ROUTE_SEL && ROUTE_SEL.oid === o.id ? ROUTE_SEL.i : null);
});
/* Phone box on a stop: saves the number to that place on the Pick/Drop List (every load going there shows it). */
document.addEventListener("change", function (e) {
  if (!DRAWER_OID) return;
  var inp = e.target.closest && e.target.closest("[data-stopphone]"); if (!inp) return;
  var oid = DRAWER_OID, locId = inp.getAttribute("data-locid"), l = locId ? locById(locId) : null; if (!l) return;
  var v = inp.value.trim();
  if (v === String(l.phone || "").trim()) return;
  api("row", { table: "locations", id: locId, values: { phone: v || null } }).then(function (row) {
    patchLocalRow("locations", locId, row || { phone: v || null });
    render(); routeReopen(oid); refreshDrawerChipPreview();
    toast(v ? "Phone saved to " + l.name : "Phone removed from " + l.name);
  }).catch(function (err) { toast(err.message, true); });
});
// The dimmed backdrop is shared with the order side window: it stays while that is still open.
function closeModal() { var m = $("#modal"); if (m) m.classList.remove("on"); if (!$("#drawer").classList.contains("on")) $("#scrim").classList.remove("on"); }
/* Database sorting has two modes: clicking a column name sorts this browser's view only; Save Order
   (shown while a sort is active) makes that order the default for everyone who opens this database. */
function saveDatabaseOrder(grid) {
  var ent = entityForGrid(grid), cur = GRIDSORT[grid]; if (!ent || !cur) return;
  var field = sortableFields(ent, grid).filter(function (f) { return f.id === cur.fieldId; })[0];
  if (!field) return;
  var rows = storedOrderRows(ent.kind === "custom" ? recordRows(ent.id) : builtinRows(ent.slug), grid, ent);
  var ids = sortRowsBy(rows, field, cur.dir).map(function (row) { return rowIdForEntity(row, ent); });
  confirmModal('Save “' + field.label + '” ' + (cur.dir === "asc" ? 'A → Z' : 'Z → A') +
    ' as the default row order for this database, for everyone?', function () {
      api("grid/row/reorder", { grid: grid, row_ids: ids,
        archived_view: archiveViewForGrid(grid) }).then(function () {
        delete GRIDSORT[grid]; toast("Saved row order"); return reload();
      }).catch(function (err) { toast(err.message, true); });
    }, "Save Row Order", true);
}
/* Day note popup (D230) — a dispatcher-only note pinned to a calendar date,
   opened from the scheduler's date-header right-click menu (openDayMenu,
   09-color.js). Never reaches driver tabs or Sheets; only place it leaves
   the app is the "Export entire app" full data dump, matched to whichever
   order lands on the same date (docs/decisions.md D230/D245). */
function dayNoteModal(ds) {
  var existing = dayNote(ds);
  openModal('<div class="modal-hd"><h2>Day note · ' + esc(ds) + '</h2></div>' +
    '<div class="modal-body"><p class="modal-note">Dispatcher-only — never shown to drivers or pushed to Sheets. Included in the full "Export entire app" data export.</p>' +
    '<label class="mf"><span>Note</span><textarea id="daynote-text" rows="4">' + esc(existing ? existing.text : "") + '</textarea></label></div>' +
    '<div class="modal-ft">' +
    (existing ? '<button class="btn del" id="daynote-clear" style="margin-right:auto">Delete Note</button>' : "") +
    '<button class="btn" id="modal-cancel">Cancel</button>' +
    '<button class="btn pri" id="daynote-save">Save</button></div>');
  function submit(text) {
    api("day-note", { note_date: ds, text: text }).then(function () {
      closeModal(); return reload();
    }).then(function () { toast(text.trim() ? "Day note saved" : "Day note cleared"); })
      .catch(function (err) { toast(err.message, true); });
  }
  $("#daynote-save").addEventListener("click", function () { submit($("#daynote-text").value); });
  var clearBtn = $("#daynote-clear");
  if (clearBtn) clearBtn.addEventListener("click", function () { submit(""); });
}
/* In-app confirm dialog (D77) — replaces the browser's confirm() so destructive
   actions get a styled modal. onYes runs after the user confirms. */
/* One confirm window for the whole app (DESIGN: Popups). The heading names the action ("Delete 3?"), the buttons sit together at
   the right with the action last, and the dismiss button says Cancel, or Never Mind when the action itself is a cancel. */
function confirmModal(message, onYes, confirmLabel, primary, dismissLabel) {
  openModal('<div class="modal-hd"><h2>' + esc(confirmLabel || "Delete") + '?</h2></div>' +
    '<div class="modal-body"><p style="line-height:1.5;margin:0">' + esc(message) + "</p></div>" +
    '<div class="modal-ft"><span style="flex:1"></span>' +
    '<button class="btn" id="modal-cancel">' + esc(dismissLabel || "Cancel") + '</button>' +
    '<button class="btn ' + (primary ? "pri" : /^delete/i.test(confirmLabel || "Delete") ? "del" : "bad") + '" id="modal-confirm">' + esc(confirmLabel || "Delete") + "</button></div>");
  var btn = $("#modal-confirm");
  if (btn) btn.addEventListener("click", function () { closeModal(); onYes(); });
}
/* Return/Enter accepts whatever a popup's one obvious action is (D194,
   Nate: "make sure that hitting enter or return on all the popup windows
   accepts whatever changes are being made") — a genuine confirmation
   dialog's Yes/Delete/Restore/Revert button by id, or, when none of those
   exist, an add/edit popup's single `.btn.pri` (every one of these popups
   follows the "exactly one primary action" toolbar contract, D171, so
   there's never more than one candidate — except the sort/reorder modal's
   Save A→Z / Save Z→A pair, which stays ambiguous on purpose: with two
   equally "primary" choices, Enter picking one would be a guess, so it
   does nothing there, same as before). Textareas keep Enter for
   themselves (multi-line editing, e.g. the day-note popup, D230) —
   Cmd/Ctrl+Enter still submits from inside one (see the listener right
   below this). Guards key-repeat while an async action closes the
   modal. */
document.addEventListener("keydown", function (e) {
  if (e.key !== "Enter" || e.shiftKey || e.altKey || e.ctrlKey || e.metaKey) return;
  if (e.target && e.target.tagName === "TEXTAREA") return;
  if (addrSugOpen() && ADDR.on >= 0) return;          // Enter picks the highlighted address (addrAutofill), it doesn't save yet
  if (e.target && e.target.closest && e.target.closest("[data-afloc]")) return;   // rate con review: Enter in a Pick/Drop search picks a place, it never creates the order
  // Enter on a focused button, link or dropdown is that control's own key (Enter on Cancel cancels; it never confirms).
  if (e.target && e.target.closest && e.target.closest("button,select,a")) return;
  var modal = document.querySelector("#modal.on"); if (!modal) return;
  if (modal.dataset.keyConfirming) return;
  var yes = modal.querySelector("#modal-confirm,#confirm-del,#confirm-archive-delete,#confirm-customer-archive,#history-confirm");
  if (!yes) {
    var primaries = modal.querySelectorAll(".modal-ft .btn.pri");
    if (primaries.length === 1) yes = primaries[0];
  }
  if (!yes || yes.disabled) return;
  e.preventDefault(); e.stopPropagation();
  modal.dataset.keyConfirming = "1"; yes.click(); keyConfirmRelease(modal);
}, true);
// Enter is ignored for a moment after it confirms (no double save). If the window is still open after that (the save failed and
// its button is back), Enter works again.
function keyConfirmRelease(modal) { setTimeout(function () { if (modal.classList.contains("on")) delete modal.dataset.keyConfirming; }, 1500); }
/* Cmd/Ctrl+Enter submits from inside a textarea (D230 follow-up) — plain
   Enter is reserved there for a real newline (see above), but a popup's
   one obvious action should still be reachable without leaving the field.
   Same primary-button resolution as the plain-Enter handler. */
document.addEventListener("keydown", function (e) {
  if (e.key !== "Enter" || !(e.metaKey || e.ctrlKey)) return;
  if (!e.target || e.target.tagName !== "TEXTAREA") return;
  var modal = document.querySelector("#modal.on"); if (!modal || modal.dataset.keyConfirming) return;
  var yes = modal.querySelector(".modal-ft .btn.pri"); if (!yes || yes.disabled) return;
  e.preventDefault(); e.stopPropagation();
  modal.dataset.keyConfirming = "1"; yes.click(); keyConfirmRelease(modal);
}, true);
/* Escape exits every popup (D230, Nate: "ensure all popup windows submit
   with enter or return, and exit with escape, thats app wide") — clicks
   the same #modal-cancel/Close button a real click would (every popup has
   exactly one, same D171 contract the Enter handler above relies on), so
   any popup-specific cleanup already wired to that button's click handler
   still runs. Falls back to a bare closeModal() for the rare popup with no
   such button. The in-app document viewer (#viewer) isn't part of the
   #modal system but is the same kind of dismissible overlay, so it gets
   the same treatment. Capture phase + an open-modal/viewer guard so this
   never fires while an ordinary grid Escape (cell/range/row deselect,
   D196) or the drawer's own Escape-to-close (both further down this file)
   would otherwise run instead. */
document.addEventListener("keydown", function (e) {
  if (e.key !== "Escape") return;
  // A right-click menu, a color / border / font picker or the profile menu closes first, and nothing behind it reacts.
  if (document.querySelector("#ctxmenu,#palette,#profile-menu")) {
    e.preventDefault(); e.stopPropagation();
    if (document.querySelector("#palette")) closePalette(); else closeCtxMenu();
    closeProfileMenu();
    return;
  }
  if (addrSugOpen()) { e.preventDefault(); e.stopPropagation(); [].forEach.call(document.querySelectorAll(".addr-sug"), function (b) { b.hidden = true; }); ADDR.list = []; ADDR.on = -1; return; }   // the address list closes first
  var modal = document.querySelector("#modal.on");
  if (modal) {
    e.preventDefault(); e.stopPropagation();
    var cancel = modal.querySelector("#modal-cancel,#afr-cancel,#dtype-cancel");
    if (cancel) cancel.click(); else if (modalDismissOk()) closeModal();
    return;
  }
  var viewer = document.querySelector("#viewer.on");
  if (viewer) { e.preventDefault(); e.stopPropagation(); closeViewer(); }
}, true);
/* Help & FAQ — a profile-menu popup, not a settings tab. Reuses settingsHelp()'s same card
   content, just inside a wide modal instead of a nav sub. */
function helpFaqModal() {
  openModal('<div class="modal-hd"><h2>Help &amp; FAQ</h2></div>' +
    '<div class="modal-body">' + settingsHelp() + '</div>' +
    '<div class="modal-ft"><span style="flex:1"></span><button class="btn" id="modal-cancel">Close</button></div>');
  $("#modal").classList.add("wide-modal");
}

/* In-app document viewer (D51) — preview a PDF or image inline instead of
   downloading. Content-Type comes from the server by extension. */
function openViewer(path, name) {
  var v0 = $("#viewer");
  if (!v0) { v0 = document.createElement("div"); v0.id = "viewer"; document.body.appendChild(v0); }
  v0.innerHTML = '<div class="viewer-card"><div class="viewer-hd"><span class="nm">' + esc(name || path) + "</span>" +
    '<button class="btn sm" id="viewer-close">Close</button></div><div class="viewer-body"><div class="empty">Loading…</div></div></div>';
  v0.classList.add("on");
  // Private Storage: the file is only reachable through a short-lived signed URL.
  v0.dataset.path = path;
  // Closed (or pointed at another file) while the link was being fetched: leave it closed.
  storedFileUrl(path).then(function (url) { if (v0.classList.contains("on") && v0.dataset.path === path) renderViewer(path, name, url); })
    .catch(function (e) { closeViewer(); toast(e.message, true); });
}
function renderViewer(path, name, url) {
  var ext = String(name || path).split(".").pop().toLowerCase();
  var inner = ["png", "jpg", "jpeg", "gif", "webp", "bmp", "svg", "avif"].indexOf(ext) >= 0
    ? '<img src="' + url + '" alt="' + esc(name || "") + '">'
    : '<iframe src="' + url + '" title="' + esc(name || "") + '"></iframe>';
  var v = $("#viewer");
  if (!v) { v = document.createElement("div"); v.id = "viewer"; document.body.appendChild(v); }
  v.innerHTML = '<div class="viewer-card"><div class="viewer-hd"><span class="nm">' + esc(name || path) + "</span>" +
    '<a class="btn sm" href="' + url + '" target="_blank" rel="noopener">Open In Tab</a>' +
    '<button class="btn sm" id="viewer-close">Close</button></div>' +
    '<div class="viewer-body">' + inner + "</div></div>";
  v.classList.add("on");
}
function closeViewer() { var v = $("#viewer"); if (v) v.classList.remove("on"); }
function mfield(name, label, type, opts) {
  opts = opts || {};
  var inp;
  if (type === "select")
    inp = '<select data-cf="' + name + '">' + (opts.options || []).map(function (o) {
      return '<option value="' + esc(o[0]) + '">' + esc(o[1]) + "</option>"; }).join("") + "</select>";
  else if (type === "checkbox") inp = '<input type="checkbox" data-cf="' + name + '">';
  else inp = '<input data-cf="' + name + '" type="' + (type || "text") + '" placeholder="' + esc(opts.placeholder || "") +
    '" value="' + esc(opts.value || "") + '">';
  return '<label class="mf' + (type === "checkbox" ? " chk" : "") + '"><span>' + esc(label) + "</span>" + inp + "</label>";
}
/* Custom columns (grid_columns, D47) feed the Add-row popup (D85 Phase 1
   remaining item #1) — a new row can be filled in fully at creation instead of
   forcing a second pass in the grid. Reuses mfield(); a select column's
   options are plain strings so map each to a [value,label] pair. */
function customFieldsHtml(grid, skip) {
  var cols = gridCols(grid).filter(function (c) { return !skip || skip.indexOf(c.key) < 0; });
  if (!cols.length) return "";
  return '<p class="mf-sec">Custom Fields</p>' + cols.map(function (c) {
    var type = ["number", "date", "select", "checkbox"].indexOf(c.type) >= 0 ? c.type : "text";
    var opts = type === "select" ? { options: [["", "—"]].concat((c.options || []).map(function (o) { return [o, o]; })) } : {};
    return mfield(c.key, c.label, type, opts);
  }).join("");
}
/* After the base row is created, write any filled-in custom-column values
   (skips blanks — same "empty removes the key" rule as an inline edit). */
function saveCustomFields(grid, table, id, cd) {
  var calls = gridCols(grid).map(function (c) {
    var v = cd[c.key];
    if (v === undefined || v === "" || v === false) return null;
    return api("row/custom", { table: table, id: id, key: c.key, value: c.type === "checkbox" ? "true" : v });
  }).filter(Boolean);
  return Promise.all(calls);
}
/* Forklift choices: the Bagger Customers column's own dropdown list when one is set up (right-click the column), otherwise
   the three the database takes: Forklift, NF (no forklift), Spyder. */
function forkliftOptions() {
  var f = fieldBySlugKey("bagger", "forklift");
  var list = f && f.type === "select" && f.options && f.options.length ? f.options : ["Forklift", "NF", "Spyder"];
  return [["", "—"]].concat(list.map(function (o) { return [o, /^nf$/i.test(o) ? o + " (No Forklift)" : o]; }));
}
// target (optional): { name, oid, field } when opened from an order's Customer / Broker box: the name is filled in, and
// saving also puts the new customer on that order.
function addCustomerModal(kind, target) {
  MODAL_CUST_TARGET = target || null;
  var ext = kind === "external", grid = ext ? "external" : "bagger";
  var body = mfield("name", "Name", "text", { value: target && target.name || "" });
  if (ext) {
    body += mfield("rexius_customer_no", "Rexius Customer #", "text") +
      mfield("ap_email", "AP email", "text") + mfield("phone", "Phone", "text") +
      mfield("manager_name", "Contact", "text") + mfield("notes", "Notes", "text");
  } else {
    var timeOptions = [["", "—"]].concat((DB.categories || []).filter(function (c) { return !c.is_off; })
      .map(function (c) { return [c.id, c.name]; }));
    body += mfield("address", fieldLabel("bagger", "address", "Address"), "text") +
      mfield("city", fieldLabel("bagger", "city", "City"), "text") + mfield("state", "State", "text") +
      mfield("category_id", fieldLabel("bagger", "category_id", "Time Window"), "select", { options: timeOptions }) +
      mfield("forklift", fieldLabel("bagger", "forklift", "Forklift"), "select", { options: forkliftOptions() }) +
      mfield("standard_miles", fieldLabel("bagger", "standard_miles", "Miles"), "text") +
      mfield("miles_from_umatilla", fieldLabel("bagger", "miles_from_umatilla", "Umatilla Miles"), "text") +
      mfield("phone", fieldLabel("bagger", "phone", "Phone"), "text") +
      mfield("manager_name", fieldLabel("bagger", "manager_name", "Manager"), "text") +
      mfield("notes", fieldLabel("bagger", "notes", "Notes"), "text");
  }
  body += customFieldsHtml(grid);
  openModal('<div class="modal-hd"><h2>' + (ext ? "Add external customer / broker" : "Add bagger customer") +
    "</h2></div><div class=\"modal-body\">" + body + "</div>" +
    '<div class="modal-ft"><button class="btn" id="modal-cancel">Cancel</button>' +
    '<button class="btn pri" id="modal-save" data-custkind="' + kind + '">Add Customer</button></div>');
  // Named already (from an order): start on the next box.
  setTimeout(function () { var f = document.querySelector('#modal [data-cf="' + (target && target.name ? (ext ? "rexius_customer_no" : "address") : "name") + '"]'); if (f) f.focus(); }, 0);
}

/* Pick/Drop List "Add location" popup (mirrors addCustomerModal) — replaces the
   old inline top-bar inputs so adding a location is a fill-out window like
   Add customer. Fields match the pickdrop grid columns.

   `prefillName` seeds Company name from whatever was already typed into a
   loccombo's search box — used when this opens from a drawer's Pickup/Drop
   or the tracker's own combo instead of the Pick/Drop List's own toolbar
   (Nate: "i need to be able to add locations to my pick and drop list
   right then and there" — a real name/address/phone form on the spot,
   not the old comma-split "+Create" that only ever guessed name/city/state
   from the typed text). `target`, when given, is `{oid, field}` — after the
   location is created, `#modal-save-loc`'s handler also assigns it straight
   onto that order/field, so confirming the popup finishes the pick too. */
/* Sorts whatever was typed into the right boxes of the Add Location form: the company name, the street
   (anything that starts with a number), the city, the state and the ZIP. It reads from the right: a 5-digit
   number is the ZIP, a state abbreviation just before it is the state, and the city is whatever follows the
   street (the street ends at its street word: St, Ave, Rd, Hwy and so on, plus a highway number). It only
   fills the boxes; everything stays editable. */
var US_STATES = "AL AK AZ AR CA CO CT DE FL GA HI ID IL IN IA KS KY LA ME MD MA MI MN MS MO MT NE NV NH NJ NM NY NC ND OH OK OR PA RI SC SD TN TX UT VT VA WA WV WI WY DC".split(" ");
var STREET_WORD = /^(st|street|ave|avenue|av|rd|road|hwy|highway|blvd|boulevard|way|dr|drive|ln|lane|ct|court|pkwy|parkway|pl|place|cir|circle|loop|trl|trail|sq|square|ter|terrace|rte|route|fwy|freeway|expy)\.?,?$/i;
function parseLocationText(text) {
  var out = { name: "", address: "", city: "", state: "", zip: "" };
  var rest = String(text || "").replace(/\s+/g, " ").trim();
  if (!rest) return out;
  var m = /(?:^|[\s,])(\d{5})(?:-\d{4})?$/.exec(rest);
  if (m) { out.zip = m[1]; rest = rest.slice(0, m.index).replace(/[\s,]+$/, ""); }
  m = /(?:^|[\s,])([A-Za-z]{2})$/.exec(rest);
  if (m && US_STATES.indexOf(m[1].toUpperCase()) >= 0 && (out.zip || /,/.test(rest) || /\d/.test(rest) || (m[1] === m[1].toUpperCase() && /\s/.test(rest)))) {
    out.state = m[1].toUpperCase(); rest = rest.slice(0, m.index).replace(/[\s,]+$/, "");
  }
  var hasTail = !!(out.zip || out.state);
  if (/,/.test(rest)) {
    var parts = rest.split(",").map(function (x) { return x.trim(); }).filter(Boolean);
    var ai = -1; parts.forEach(function (x, i) { if (ai < 0 && /^\d/.test(x)) ai = i; });
    if (ai >= 0) {
      out.name = parts.slice(0, ai).join(", "); out.address = parts[ai];
      var after = parts.slice(ai + 1); if (after.length) out.city = after.join(", ");
    } else if (hasTail && parts.length >= 2) { out.city = parts.pop(); out.name = parts.join(", "); }
    else out.name = parts.join(", ");
    return out;
  }
  var tok = rest.split(" "), ni = -1;
  tok.forEach(function (x, i) { if (ni < 0 && /^\d+[A-Za-z]?$/.test(x) && i + 1 < tok.length + 1) ni = i; });
  if (ni < 0) { if (hasTail && tok.length >= 2) { out.city = tok.pop(); } out.name = tok.join(" "); return out; }
  var street = tok.slice(ni), end = -1;
  for (var k = 1; k < street.length; k++) if (STREET_WORD.test(street[k])) { end = k; break; }
  // A number in the middle of a name ("Rexius Plant 3") is not an address unless a street word or a ZIP/state follows.
  if (ni > 0 && end < 0 && !hasTail) { out.name = tok.join(" "); return out; }
  out.name = tok.slice(0, ni).join(" ");
  if (end >= 0) {
    var e2 = end;
    if (street[e2 + 1] && /^(\d+|#\w+)$/.test(street[e2 + 1])) e2++;          // "Hwy 97"
    out.address = street.slice(0, e2 + 1).join(" ");
    if (street.length > e2 + 1) out.city = street.slice(e2 + 1).join(" ");
  } else out.address = street.join(" ");
  return out;
}
function addLocationModal(typedText, target) {
  MODAL_LOC_TARGET = target || null;
  var f = parseLocationText(typedText);
  // Appointment (Yes / No, a Pick/Drop List dropdown column) sits beside Dock Hours, not under a separate heading.
  var appt = gridCols("pickdrop").filter(function (c) { return c.key === "c_appointment"; })[0];
  var apptHtml = appt ? mfield(appt.key, appt.label, appt.type === "select" ? "select" : "text",
    appt.type === "select" ? { options: [["", "—"]].concat((appt.options || []).map(function (o) { return [o, o]; })) } : {}) : "";
  var dock = mfield("appointment_note", fieldLabel("pickdrop", "appointment_note", "Dock Hours"), "text");
  // Search (name or address) fills the boxes below; opened from a load, it starts with what was typed there.
  var find = '<label class="mf mf-find"><span>Search</span><input data-addrfind type="text" placeholder="Business name or address"></label>';
  var body = find + mfield("name", "Company Name", "text", { value: f.name }) +
    mfield("address", "Address", "text", { value: f.address }) +
    '<div class="mf-row csz">' + mfield("city", "City", "text", { value: f.city }) + mfield("state", "State", "text", { value: f.state }) +
    mfield("postal_code", "ZIP", "text", { value: f.zip }) + "</div>" +
    mfield("phone", "Phone", "text") +
    (apptHtml ? '<div class="mf-row">' + dock + apptHtml + "</div>" : dock) +
    mfield("notes", "Notes", "text") + customFieldsHtml("pickdrop", ["c_appointment"]);
  openModal('<div class="modal-hd"><h2>Add Pick/Drop Location</h2></div>' +
    '<div class="modal-body">' + body + "</div>" +
    '<div class="modal-ft"><button class="btn" id="modal-cancel">Cancel</button>' +
    '<button class="btn pri" id="modal-save-loc">Add Location</button></div>');
  // Put the cursor on the first box still empty so you can just keep typing.
  // The cursor starts in Company Name (opened from a load, it already holds the typed name: carry on to Address), or in the
  // first box still empty. Search is there to save typing, but nothing pops up unless you type in it (Nate).
  var first = ["name", "address", "city", "state", "postal_code"].filter(function (k) { return !f[k === "postal_code" ? "zip" : k]; })[0] || "phone";
  setTimeout(function () {
    addrAutofill();
    var el = document.querySelector('#modal [data-cf="' + first + '"]');
    if (el) el.focus();
  }, 0);
}
/* Find a place (Add Location only: a place already on the Pick/Drop List never looks anything up). Two boxes ask
   OpenRouteService (through the Supabase function "ors", which keeps the key), action "find":
   - "Search" at the top takes a business name or an address ("Bi-Mart Springfield", "1275 Bailey Hill Rd"); picking a
     result fills Company Name (only if it's still empty), Address, City, State and ZIP.
   - Address is a plain box (no list); Search is the only box that looks anything up, and only when you type in it.
   ORS knows addresses and bigger businesses well, small mills and yards often not: then type the address.
   If the lookup isn't there or fails, the boxes work as before. */
var ADDR = { t: 0, seq: 0, list: [], on: -1 };
function addrSugOpen() { var b = [].filter.call(document.querySelectorAll("#modal.on .addr-sug"), function (x) { return !x.hidden; })[0]; return !!b; }
function addrAutofill() {
  addrAttach(document.querySelector("#modal [data-addrfind]"), "find");     // only Search suggests; Address is a plain box
}
function addrAttach(inp, mode) {
  if (!inp || inp.dataset.af) return;
  inp.dataset.af = "1"; inp.setAttribute("autocomplete", "off");
  var box = document.createElement("div"); box.className = "addr-sug"; box.hidden = true;
  inp.parentNode.classList.add("addr-wrap"); inp.parentNode.appendChild(box);
  var field = function (k) { return document.querySelector('#modal [data-cf="' + k + '"]'); };
  var val = function (k) { var el = field(k); return el ? el.value.trim() : ""; };
  var hide = function () { box.hidden = true; if (ADDR.box === box) { ADDR.list = []; ADDR.on = -1; } };
  var line2 = function (p) { return [p.city, [p.state, p.zip].filter(Boolean).join(" ")].filter(Boolean).join(", "); };
  var paint = function () {
    box.hidden = !ADDR.list.length;
    box.innerHTML = ADDR.list.map(function (p, i) {
      var venue = mode === "find" && p.kind === "venue" && p.name;
      return '<div class="loc-opt' + (i === ADDR.on ? " on" : "") + '" data-addr="' + i + '"><b>' + esc(venue ? p.name : (p.street || p.name)) +
        '</b><span class="c">' + esc(venue ? [p.street, line2(p)].filter(Boolean).join(", ") : line2(p)) + "</span></div>";
    }).join("");
  };
  var pick = function (i) {
    var p = ADDR.list[i]; if (!p) return;
    var set = function (k, v) { var el = field(k); if (el) el.value = v || ""; };
    if (mode === "find" && p.kind === "venue" && p.name && !val("name")) set("name", p.name);
    set("address", p.street); set("city", p.city); set("state", p.state); set("postal_code", p.zip);
    hide();
    var next = field(val("name") ? "phone" : "name"); if (next) next.focus();
  };
  var run = function () {
    clearTimeout(ADDR.t);
    var q = inp.value.trim();
    // Address waits for a street number and a few letters; Search for 3 letters of anything.
    if (mode === "address" ? (q.length < 4 || !/\d/.test(q)) : q.length < 3) { hide(); return; }
    ADDR.t = setTimeout(function () {
      var my = ++ADDR.seq, text = mode === "address" ? [q, val("city"), val("state")].filter(Boolean).join(", ") : q;
      api("address/lookup", { text: text }).then(function (r) {
        if (my !== ADDR.seq || document.activeElement !== inp) return;
        ADDR.box = box;
        ADDR.list = ((r && r.results) || []).filter(function (p) {
          return mode === "address" ? p.street && p.kind !== "venue" : (p.street || p.city);
        });
        // A place with a street address first: some businesses come back with only a county.
        ADDR.list = ADDR.list.filter(function (p) { return p.street; }).concat(ADDR.list.filter(function (p) { return !p.street; })).slice(0, mode === "address" ? 6 : 8);
        ADDR.on = -1; paint();
      }, function () { if (my === ADDR.seq) hide(); });
    }, 350);
  };
  inp.addEventListener("input", run);
  inp.addEventListener("keydown", function (e) {
    if (box.hidden || ADDR.box !== box) return;
    if (e.key === "ArrowDown" || e.key === "ArrowUp") { e.preventDefault(); ADDR.on = (ADDR.on + (e.key === "ArrowDown" ? 1 : ADDR.list.length - 1)) % ADDR.list.length; paint(); }
    else if (e.key === "Enter" && ADDR.on >= 0) { e.preventDefault(); e.stopPropagation(); pick(ADDR.on); }
  });
  inp.addEventListener("blur", function () { setTimeout(hide, 150); });
  box.addEventListener("mousedown", function (e) { var o = e.target.closest("[data-addr]"); if (o) { e.preventDefault(); pick(+o.getAttribute("data-addr")); } });
}

/* Add-truck popup (D57) — a fill-out window like the other Database grids,
   replacing the inline toolbar inputs. */
/* Drivers and trucks are added separately; a driver is then put on a truck from the truck's Driver box (or the Truck box in the spare-drivers list),
   and can be switched to another truck whenever. */
function addDriverModal() {
  var body = mfield("full_name", "Full Name", "text") + mfield("employee_no", "Employee #", "text") + mfield("phone", "Phone", "text");
  openModal('<div class="modal-hd"><h2>Add driver</h2></div><div class="modal-body">' + body + "</div>" +
    '<div class="modal-ft"><button class="btn" id="modal-cancel">Cancel</button>' +
    '<button class="btn pri" id="modal-save-driver">Add Driver</button></div>');
}
function addTruckModal() {
  var body = mfield("number", "Truck #", "text") +
    mfield("eq", "Type", "text") +
    customFieldsHtml("fleet");
  openModal('<div class="modal-hd"><h2>Add truck</h2></div><div class="modal-body">' + body + "</div>" +
    '<div class="modal-ft"><button class="btn" id="modal-cancel">Cancel</button>' +
    '<button class="btn pri" id="modal-save-truck">Add Truck</button></div>');
}

/* Add-department popup (D127 follow-up) — a fill-out window like the other
   Database grids, not the bare inline blank row a generic '+ Row' leaves. */
function addDepartmentModal() {
  var body = mfield("name", "Department", "text") + customFieldsHtml("departments");
  openModal('<div class="modal-hd"><h2>Add department</h2></div><div class="modal-body">' + body + "</div>" +
    '<div class="modal-ft"><button class="btn" id="modal-cancel">Cancel</button>' +
    '<button class="btn pri" id="modal-save-dept">Add Department</button></div>');
}

/* Bulk internal-order reservation (D51, D156, D217) — pick a month + year + a
   starting number + count and reserve a sequential block using the current
   workspace pattern. Order numbers are type-overable now (D156), so
   this is also how Nate bulk-imports a range that doesn't continue from
   whatever's already reserved (off-season manual entry, importing a block
   from elsewhere). "Starting #" prefills to the next free number in that
   MMYY block — the old default — but is a plain editable field. */
function bulkInternalModal() {
  var MONTHS = [["01", "January"], ["02", "February"], ["03", "March"], ["04", "April"],
    ["05", "May"], ["06", "June"], ["07", "July"], ["08", "August"], ["09", "September"],
    ["10", "October"], ["11", "November"], ["12", "December"]];
  var thisMonth = TODAY.slice(5, 7), thisYear = String(YEAR);
  var monthOpts = MONTHS.map(function (m) {
    return '<option value="' + m[0] + '"' + (m[0] === thisMonth ? " selected" : "") + ">" + m[1] + "</option>";
  }).join("");
  var start = nextInternalOrderStart(thisMonth, thisYear);
  var example = formatOrderNumber(orderNumberSettings().internal_pattern, thisMonth, thisYear, start);
  // D233: a start/end range (Nate: "order number start and order number
  // end and it inputs them all in there") reads more naturally against a
  // real Solomon range than a count — the save handler (07-events.js)
  // turns it back into the same {count, start} the endpoint always took.
  var body = '<label class="mf"><span>Month</span><select data-cf="month">' + monthOpts + "</select></label>" +
    '<label class="mf"><span>Year</span><input data-cf="year" type="text" value="' + thisYear + '"></label>' +
    '<label class="mf"><span>Starting #</span><input data-cf="start" type="text" value="' + start + '"></label>' +
    '<label class="mf"><span>Ending #</span><input data-cf="end" type="text" value=""></label>';
  openModal('<div class="modal-hd"><h2>Reserve internal order numbers</h2></div>' +
    '<div class="modal-body"><p style="font-size:var(--fs-body-sm);color:var(--ink-2);margin:0 0 4px">' +
    "Creates a blank, sequential number for every position in the range, beginning with <b>" + esc(example) +
    "</b>. You can tab through them or type over an individual number later.</p>" + body + "</div>" +
    '<div class="modal-ft"><button class="btn" id="modal-cancel">Cancel</button>' +
    '<button class="btn pri" id="int-save-bulk">Reserve Numbers</button></div>');
}

/* Bulk internal-freight add (D158) — Internal Freight transfers have no
   order number to reserve (never Solomon-numbered, never invoiced), so the
   top "+ Add order" button just asks how many blank rows to create at once
   (Nate: "insert 10 or 12 or whatever"). The bottom "+ Add one" quick-add
   (07-events.js) skips this modal entirely and opens the new row's drawer
   right away, same one-at-a-time pattern as Bag Orders' own bottom button. */
function bulkTransferModal() {
  var body = mfield("count", "How many orders", "text");
  openModal('<div class="modal-hd"><h2>Add internal freight orders</h2></div>' +
    '<div class="modal-body"><p style="font-size:var(--fs-body-sm);color:var(--ink-2);margin:0 0 4px">' +
    "Creates that many blank orders to fill in from the tracker.</p>" + body + "</div>" +
    '<div class="modal-ft"><button class="btn" id="modal-cancel">Cancel</button>' +
    '<button class="btn pri" id="xfer-save-bulk">Add Orders</button></div>');
}

/* ── Custom columns / spreadsheet freedom on Database grids (D47) ─────────── */
function gridCols(grid) {
  return (DB.grid_columns || []).filter(function (c) { return c.grid === grid; })
    .sort(function (a, b) { return a.sort_order - b.sort_order; });
}
/* One legacy JSON custom-column header/cell. vBuiltin interleaves these with
   metadata fields in a single draggable spreadsheet order (D96). */
function customThCol(c, grid) {
  return '<th draggable="true" data-colgrid="' + grid + '" data-colref="custom:' + c.id +
    '" data-customcol="' + esc(c.id) + '" style="width:' + (parseInt(c.width, 10) || 140) +
    'px;white-space:nowrap"' + dbSortAttr(grid, "custom:" + c.id) +
    ' title="Click to sort · Right-click to select the column or for options · Drag to reorder">' + esc(c.label) +
    dbSortArrow(grid, "custom:" + c.id) + "</th>";
}
function customTdCol(c, table, id, custom) {
  custom = custom || {};
  var v = custom[c.key], a = 'data-cust="' + esc(table + "|" + id + "|" + c.key) + '"';
  if (c.type === "select") {
    // A value that's no longer one of the options still shows (it used to look blank while still saved), like Fork does.
    var copts = (c.options || []).slice();
    if (v != null && v !== "" && copts.map(String).indexOf(String(v)) < 0) copts.push(String(v));
    return '<td><div class="cell"><select class="cell-i" ' + a + '><option value=""></option>' +
      copts.map(function (o) {
        return "<option" + (String(v) === String(o) ? " selected" : "") + ">" + esc(o) + "</option>";
      }).join("") + "</select></div></td>";
  }
  if (c.type === "checkbox")
    return '<td><div class="cell"><input type="checkbox" ' + a + (v === "true" ? " checked" : "") + "></div></td>";
  var ty = c.type === "number" ? "number" : c.type === "date" ? "date" : "text";
  return '<td><div class="cell"><input class="cell-i" type="' + ty + '" ' + a +
    ' value="' + esc(v == null ? "" : v) + '"></div></td>';
}
/* Excel-style numbered row gutter (D50). The header cell is a select-all/clear
   toggle; each row cell shows its 1-based number and selects on click
   (plain = just this row, ⌘/Ctrl = toggle, Shift = range from the anchor). */
function selTh(grid) {
  return '<th class="rowgut-h" data-selall="' + grid + '" title="Select all / clear">#</th>';
}
function selTd(grid, id, n) {
  var on = (ROWSEL[grid] || []).indexOf(id) >= 0;
  // Row drag-reorder (Nate's ask) — available across every Database grid. The drag
  // target is a small inner grip, NOT the whole numbered cell — an always-
  // draggable td across 270+ rows made the browser hesitate disambiguating
  // scroll-vs-drag-start anywhere in that column, which read as scroll lag.
  // Drag-reorder is meaningless (and confusing to reindex) while a view Sort
  // is active — same reason Airtable/Sheets disable manual drag under a sort.
  if (!GRIDSORT[grid]) {
    return '<td class="rowgut rowdrag' + (on ? " on" : "") + '" data-gridrowid="' + id + '" data-grid="' + grid + '" data-rowsel="' + grid + "|" + id +
      '" title="Click to select · Shift or ⌘ for multiple">' +
      '<span class="rowgrip" draggable="true" data-gridrowid="' + id + '" data-grid="' + grid + '" title="Drag to reorder">&#8942;&#8942;</span>' +
      n + "</td>";
  }
  return '<td class="rowgut' + (on ? " on" : "") + '" data-rowsel="' + grid + "|" + id +
    '" title="Click to select · Shift or ⌘ for multiple">' + n + "</td>";
}
/* Apply the current ROWSEL[grid] to the DOM without a re-render. Shared by
   Database grids (data-delrows) and order trackers (data-orderdelrows /
   data-ordercancelrows, D159) — same selection engine, different bulk
   action buttons wired to it. */
function paintRowSel(grid, scope) {
  var tds = (scope || document).querySelectorAll('[data-rowsel^="' + grid + '|"]');
  [].forEach.call(tds, function (x) {
    var xid = x.dataset.rowsel.split("|")[1], on = (ROWSEL[grid] || []).indexOf(xid) >= 0;
    x.classList.toggle("on", on);
    var tr = x.closest("tr"); if (tr) tr.classList.toggle("rowsel", on);
  });
  var count = (ROWSEL[grid] || []).length;
  var del = document.querySelector('[data-delrows="' + grid + '"]');
  if (del) { del.disabled = !count; del.textContent = count ? "Delete Selected (" + count + ")" : "Delete Selected"; }
  var archive = document.querySelector('[data-archiverows="' + grid + '"]');
  if (archive) {
    var restore = archive.dataset.archiveMode === "restore";
    archive.disabled = !count;
    archive.textContent = (restore ? "Restore Selected" : "Archive Selected") +
      (count ? " (" + count + ")" : "");
  }
  // Show Archived: its Delete Selected follows the picked rows too (it stayed greyed until the next refresh).
  var adel = document.querySelector('[data-delarchived="' + grid + '"]');
  if (adel) { adel.disabled = !count; adel.textContent = count ? "Delete Selected (" + count + ")" : "Delete Selected"; }
  var ocol = document.querySelector('[data-ordercolorrows="' + grid + '"]');
  if (ocol) { ocol.disabled = !count; ocol.textContent = count ? "Color Selected (" + count + ")" : "Color Selected"; }
  var odel = document.querySelector('[data-orderdelrows="' + grid + '"]');
  if (odel) { odel.disabled = !count; odel.textContent = count ? "Delete Selected (" + count + ")" : "Delete Selected"; }
  var ocan = document.querySelector('[data-ordercancelrows="' + grid + '"]');
  if (ocan) { ocan.disabled = !count; ocan.textContent = count ? "Cancel Selected (" + count + ")" : "Cancel Selected"; }
}
/* Order-tracker numbered gutter (D159) — same interaction/state as the
   Database grids' selTh/selTd (D50: click to select, Shift for a range,
   ⌘/Ctrl to toggle one, header cell selects/clears all) but without the
   row-drag-reorder grip, which is meaningless here (trackers have their own
   real sort — order number, or date — not a manual grid_row_orders). */
function trackerSelTh(grid) {
  return '<th class="rowgut-h" data-selall="' + grid + '" title="Select all / clear">#</th>';
}
function trackerSelTd(grid, id, n) {
  var on = (ROWSEL[grid] || []).indexOf(id) >= 0;
  return '<td class="rowgut' + (on ? " on" : "") + '" data-rowsel="' + grid + "|" + id +
    '" title="Click to select · Shift or ⌘ for multiple">' + n + "</td>";
}
/* Bulk Cancel/Delete buttons for an order tracker toolbar (D159) — replaced
   the old per-row Cancel/Delete buttons (destructiveOrderControls,
   04-views.js) and the drawer's own Cancel button (schedBar,
   03-drawer-billing.js), both retired as redundant now that selecting one
   or more rows here does the same job. Uses the exact same eligibility
   guards those used (canCancelOrder/canDeleteOrder) and the same
   confirmModal pattern; wiring is in 07-events.js. */
function trackerBulkButtonsHtml(grid) {
  var n = (ROWSEL[grid] || []).length;
  return (grid === "xfer" ? '<button class="btn sm" data-ordercolorrows="xfer"' + (n ? "" : " disabled") + ">" + (n ? "Color Selected (" + n + ")" : "Color Selected") + "</button>" : "") +
    '<button class="btn bad sm" data-ordercancelrows="' + grid + '"' + (n ? "" : " disabled") + ">" +
      (n ? "Cancel Selected (" + n + ")" : "Cancel Selected") + "</button>" +
    '<button class="btn del sm" data-orderdelrows="' + grid + '"' + (n ? "" : " disabled") + ">" +
      (n ? "Delete Selected (" + n + ")" : "Delete Selected") + "</button>";
}
function handleRowSel(td, e) {
  var parts = td.dataset.rowsel.split("|"), grid = parts[0], id = parts[1];
  var table = td.closest("table");
  var ids = [].map.call(table.querySelectorAll('[data-rowsel^="' + grid + '|"]'),
    function (x) { return x.dataset.rowsel.split("|")[1]; });
  var sel = (ROWSEL[grid] || []).slice();
  if (e.shiftKey && ROWSEL_ANCHOR[grid] && ids.indexOf(ROWSEL_ANCHOR[grid]) >= 0) {
    var a = ids.indexOf(ROWSEL_ANCHOR[grid]), b = ids.indexOf(id);
    sel = ids.slice(Math.min(a, b), Math.max(a, b) + 1);
  } else if (e.metaKey || e.ctrlKey || e.altKey) {
    var i = sel.indexOf(id);
    if (i >= 0) sel.splice(i, 1); else sel.push(id);
    ROWSEL_ANCHOR[grid] = id;
  } else {
    if (sel.length === 1 && sel[0] === id) {
      sel = []; ROWSEL_ANCHOR[grid] = null;
    } else {
      sel = [id]; ROWSEL_ANCHOR[grid] = id;
    }
  }
  ROWSEL[grid] = sel;
  paintRowSel(grid, table);
}
/* Click-and-drag gutter range select (D193) — mousedown/mousemove/mouseup
   wiring lives in 07-events.js; this is just the range math + state, shared
   by every `[data-rowsel]` gutter (Database grids and all three order
   trackers). A plain click (no drag) is untouched — it still goes through
   handleRowSel above. */
function rowSelStartDrag(td) {
  var parts = td.dataset.rowsel.split("|"), grid = parts[0], id = parts[1];
  var table = td.closest("table");
  var ids = [].map.call(table.querySelectorAll('[data-rowsel^="' + grid + '|"]'),
    function (x) { return x.dataset.rowsel.split("|")[1]; });
  ROWDRAG = { grid: grid, table: table, ids: ids, startId: id };
  ROWDRAG_MOVED = false;
}
function rowSelDragTo(td) {
  if (!ROWDRAG) return;
  var parts = td.dataset.rowsel.split("|"), grid = parts[0], id = parts[1];
  if (grid !== ROWDRAG.grid || id === ROWDRAG.startId) return;
  ROWDRAG_MOVED = true;
  var a = ROWDRAG.ids.indexOf(ROWDRAG.startId), b = ROWDRAG.ids.indexOf(id);
  if (a < 0 || b < 0) return;
  ROWSEL[ROWDRAG.grid] = ROWDRAG.ids.slice(Math.min(a, b), Math.max(a, b) + 1);
  ROWSEL_ANCHOR[ROWDRAG.grid] = ROWDRAG.startId;
  paintRowSel(ROWDRAG.grid, ROWDRAG.table);
}
function rowSelEndDrag() {
  var moved = ROWDRAG_MOVED;
  ROWDRAG = null; ROWDRAG_MOVED = false;
  return moved;
}
function columnModal(grid, col) {
  var TYPES = [["text", "Text"], ["number", "Number"], ["date", "Date"], ["select", "Dropdown"], ["checkbox", "Checkbox"]];
  var body = mfield("label", "Column name", "text") +
    '<label class="mf"><span>Type</span><select data-cf="type">' +
    TYPES.map(function (t) { return '<option value="' + t[0] + '">' + t[1] + "</option>"; }).join("") + "</select></label>" +
    mfield("options", "Dropdown options (comma-separated)", "text");
  openModal('<div class="modal-hd"><h2>' + (col ? "Edit column" : "Add column") + "</h2></div>" +
    '<div class="modal-body">' + body + "</div>" +
    '<div class="modal-ft">' + (col ? '<button class="btn del" id="col-delete" data-colid="' + col.id + '">Delete</button>' : "") +
    '<span style="flex:1"></span><button class="btn" id="modal-cancel">Cancel</button>' +
    '<button class="btn pri" id="col-save" data-grid="' + grid + '"' + (col ? ' data-colid="' + col.id + '"' : "") +
    ">" + (col ? "Save" : "Add Column") + "</button></div>");
  if (col) {
    $("#modal [data-cf=label]").value = col.label;
    $("#modal [data-cf=type]").value = col.type;
    $("#modal [data-cf=options]").value = (col.options || []).join(", ");
  }
}

/* ── Custom databases (D85 Phase 2) ─────────────────────────────────────────
   A custom entity has no backing SQL table — its columns ARE `fields` (not
   the legacy grid_columns custom-column system the 4 builtins still ride),
   so it gets its own "+ Field" modal instead of columnModal. */
function customFieldModal(entityId) {
  var TYPES = [["text", "Text"], ["number", "Number"], ["date", "Date"], ["select", "Dropdown"], ["checkbox", "Checkbox"]];
  var body = mfield("label", "Field name", "text") +
    '<label class="mf"><span>Type</span><select data-cf="type">' +
    TYPES.map(function (t) { return '<option value="' + t[0] + '">' + t[1] + "</option>"; }).join("") + "</select></label>" +
    mfield("options", "Dropdown options (comma-separated)", "text");
  openModal('<div class="modal-hd"><h2>Add field</h2></div>' +
    '<div class="modal-body">' + body + "</div>" +
    '<div class="modal-ft"><span style="flex:1"></span><button class="btn" id="modal-cancel">Cancel</button>' +
    '<button class="btn pri" id="field-save" data-entityid="' + entityId + '">Add Field</button></div>');
}
/* "+ New database" popup (next to the sheets "+ New sheet"). On save, jumps
   straight into the new database like "+ New sheet" does. */
function newDatabaseModal() {
  var body = mfield("name", "Database name", "text");
  openModal('<div class="modal-hd"><h2>New database</h2></div>' +
    '<div class="modal-body">' + body + "</div>" +
    '<div class="modal-ft"><button class="btn" id="modal-cancel">Cancel</button>' +
    '<button class="btn pri" id="db-save">Create Database</button></div>');
}

/* ── Manage columns: hide/show + reorder (D85 Phase 1 remaining item #3) ───
   Metadata fields only (built-in typed columns), not the custom grid_columns —
   those already reorder via sort_order on Add/Edit. Up/down instead of drag,
   to keep this a plain list the click delegator can drive. */
function colmgrRowsHtml(entId) {
  var flds = (DB.fields || []).filter(function (f) { return f.entity_id === entId; })
    .sort(function (a, b) { return a.sort_order - b.sort_order; });
  return flds.map(function (f, i) {
    return '<div class="colmgr-row">' +
      '<label class="mf chk" style="flex:1;margin:0"><input type="checkbox" data-colvis="' + f.id + '"' +
        (!f.hidden ? " checked" : "") + '><span>' + esc(f.label) + "</span></label>" +
      '<button class="btn sm" data-colup="' + f.id + '"' + (i === 0 ? " disabled" : "") + ' title="Move up">&uarr;</button>' +
      '<button class="btn sm" data-coldown="' + f.id + '"' + (i === flds.length - 1 ? " disabled" : "") + ' title="Move down">&darr;</button>' +
    "</div>";
  }).join("");
}
function manageColumnsModal(key) {
  var ent = entityForGrid(key);
  if (!ent) return;
  openModal('<div class="modal-hd"><h2>Manage columns</h2></div>' +
    '<div class="modal-body" id="colmgr-body" data-colmgr="' + ent.id + '">' + colmgrRowsHtml(ent.id) + "</div>" +
    '<div class="modal-ft"><span style="flex:1"></span><button class="btn" id="modal-cancel">Close</button></div>');
}
/* Re-renders the column list in place after a hide/reorder so the modal stays
   open — reload()/render() never touch #modal (separate node). */
function refreshColMgr() {
  var host = document.getElementById("colmgr-body");
  if (host) host.innerHTML = colmgrRowsHtml(host.dataset.colmgr);
}

/* ── Per-column conditional formatting (D85 Phase 1 remaining item #2) ─────
   fields.conditional_format = [{op,value,color}], first match wins. Add/
   delete rows are handled locally on the modal node (structural, not worth
   routing through the global delegator); Save reads the DOM at click time,
   same pattern as columnModal's col-save. */
var CONDFMT_OPS = [["eq", "equals"], ["neq", "is not"], ["contains", "contains"],
  ["gt", "is greater than"], ["lt", "is less than"], ["empty", "is empty"], ["not_empty", "is not empty"]];
function condRuleRowHtml(r) {
  r = r || { op: "eq", value: "", color: "#ffe08a" };
  var needsVal = r.op !== "empty" && r.op !== "not_empty";
  return '<div class="colmgr-row" data-rule="1">' +
    '<select class="cell-i" data-ruleop style="width:140px">' +
    CONDFMT_OPS.map(function (o) { return '<option value="' + o[0] + '"' + (o[0] === r.op ? " selected" : "") + ">" + o[1] + "</option>"; }).join("") +
    "</select>" +
    '<input class="cell-i" data-ruleval style="width:110px"' + (needsVal ? "" : " disabled") +
    ' value="' + esc(r.value || "") + '">' +
    '<input type="color" class="legcolor" data-rulecolor value="' + esc(colorBase(r.color || "#ffe08a")) + '">' +
    '<input type="text" class="hex-text" data-ruletext value="' + esc(colorBase(r.color || "#ffe08a")) +
      '" maxlength="7" placeholder="#rrggbb" spellcheck="false">' +
    '<label class="rule-opacity">Opacity <input type="range" min="10" max="100" data-ruleopacity value="' + colorOpacity(r.color || "#ffe08a") + '"><output data-ruleopacityvalue>' + colorOpacity(r.color || "#ffe08a") + '%</output></label>' +
    '<button class="btn sm bad" data-ruledel title="Remove rule">&times;</button>' +
  "</div>";
}
function condFmtFieldModal(field) {
  var rules = field.conditional_format || [];
  var body = '<p style="font-size:var(--fs-label);color:var(--ink-2);margin:0 0 6px">First matching rule wins, top to bottom. A manually colored cell always overrides.</p>' +
    '<div id="condfmt-rules">' + rules.map(condRuleRowHtml).join("") + "</div>" +
    '<button class="btn sm" id="condfmt-addrule" style="margin-top:6px">+ Add Rule</button>';
  openModal('<div class="modal-hd"><h2>Conditional formatting — ' + esc(field.label) + "</h2></div>" +
    '<div class="modal-body">' + body + "</div>" +
    '<div class="modal-ft"><button class="btn" id="modal-cancel">Cancel</button>' +
    '<button class="btn pri" id="condfmt-save" data-fieldid="' + field.id + '">Save</button></div>');
  $("#modal").classList.add("wide-modal");
  var host = $("#condfmt-rules");
  host.addEventListener("click", function (e) {
    var del = e.target.closest("[data-ruledel]");
    if (del) del.closest("[data-rule]").remove();
  });
  host.addEventListener("change", function (e) {
    if (!e.target.matches("[data-ruleop]")) return;
    var row = e.target.closest("[data-rule]"), val = row.querySelector("[data-ruleval]");
    val.disabled = (e.target.value === "empty" || e.target.value === "not_empty");
  });
  host.addEventListener("input", function (e) {
    if (e.target.matches("[data-ruleopacity]")) {
      e.target.closest("[data-rule]").querySelector("[data-ruleopacityvalue]").value = e.target.value + "%";
    } else if (e.target.matches("[data-rulecolor]")) {
      e.target.closest("[data-rule]").querySelector("[data-ruletext]").value = e.target.value;
    } else if (e.target.matches("[data-ruletext]")) {
      var hx = normalizeHex(e.target.value);
      if (hx) e.target.closest("[data-rule]").querySelector("[data-rulecolor]").value = hx;
    }
  });
  $("#condfmt-addrule").addEventListener("click", function () {
    var wrap = document.createElement("div");
    wrap.innerHTML = condRuleRowHtml(null);
    host.appendChild(wrap.firstChild);
  });
}

/* ── Managed dropdown options on a built-in field (D144, D145) ────────────────
   Nate: "i do want the forklift thing to be a dropdown menu i just have no
   way to edit or control that yet." fields.type/options already existed in
   the metadata schema (mirrors the custom-column select type, D85) but
   nothing let a built-in field (Fork, or any other free-typed one) actually
   become one, or let Nate manage the option list afterward. First cut used
   one comma-separated input, matching columnModal/customFieldModal's custom-
   column convention — Nate's follow-up: "each option needs to be its own
   thing it cant be mushed in one line... make it a fill outable entity."
   Rebuilt as one row per option (add/remove), same repeatable-row pattern
   condRuleRowHtml already established for conditional-format rules — not a
   new UI convention, the existing one for "a field needs a managed list."
   An empty list reverts the field to plain `type:'text'`, so this one
   control both makes and unmakes a dropdown. */
/* data-optorig is the value this row started with (blank for a freshly
   added row) — the save handler diffs it against the row's current value
   to tell "renamed this option" from "added a new one" (D146: a rename
   needs every existing row holding the old text migrated to the new text;
   a brand-new option obviously has nothing to migrate). */
function fieldOptionRowHtml(value) {
  return '<div class="colmgr-row" data-optrow="1">' +
    '<input class="cell-i" data-optval data-optorig="' + esc(value || "") + '" style="flex:1" value="' +
      esc(value || "") + '" placeholder="Option">' +
    '<button class="btn sm bad" data-optdel title="Remove option">&times;</button></div>';
}
function fieldOptionsModal(field) {
  var opts = field.options || [];
  var body = '<p style="font-size:var(--fs-label);color:var(--ink-2);margin:0 0 6px">' +
      'One option per row. Remove them all to make this a plain free-typed field again.</p>' +
    '<div id="field-options-rows">' + (opts.length ? opts.map(fieldOptionRowHtml).join("") : fieldOptionRowHtml("")) + "</div>" +
    '<button class="btn sm" id="field-options-addrow" style="margin-top:6px">+ Add Option</button>';
  openModal('<div class="modal-hd"><h2>Dropdown options — ' + esc(field.label) + "</h2></div>" +
    '<div class="modal-body">' + body + "</div>" +
    '<div class="modal-ft"><button class="btn" id="modal-cancel">Cancel</button>' +
    '<button class="btn pri" id="field-options-save" data-fieldid="' + field.id + '">Save</button></div>');
  var foHost = $("#field-options-rows");
  foHost.addEventListener("click", function (e) {
    var del = e.target.closest("[data-optdel]");
    if (del) del.closest("[data-optrow]").remove();
  });
  $("#field-options-addrow").addEventListener("click", function () {
    var wrap = document.createElement("div");
    wrap.innerHTML = fieldOptionRowHtml("");
    foHost.appendChild(wrap.firstChild);
    foHost.lastElementChild.querySelector("input").focus();
  });
}

/* ── Spreadsheet cell behaviour ──────────────────────────────────────────── */
function selectCell(td) {
  if (SEL) SEL.classList.remove("sel");
  SEL = td; td.classList.add("sel");
  renderFmtBar();
  if (typeof applyPendingFormat === "function") applyPendingFormat();
  if (typeof positionFillHandle === "function") positionFillHandle();
}
function startEdit(td, seed) {
  if (EDITING) commitEdit();
  EDITING = { td: td };
  td.classList.add("editing");
  var cellState = CELLS[td.dataset.key] || {};
  var cellO = cellState.oid ? order(cellState.oid) : null;
  var cur = td.dataset.field ? cellRawValue(td) :
    cellO ? (cellO.driver_note || "") : (cellState.text || "");
  var ta = document.createElement("textarea");
  ta.className = "cell-input";
  ta.value = seed !== undefined ? seed : cur;
  td.appendChild(ta); ta.focus();
  if (seed === undefined) ta.select(); else ta.setSelectionRange(ta.value.length, ta.value.length);
}
/* How many loads already carry this customer/broker (the older ones only exist
   in memory once their dates have been loaded, so load them first). */
function renameLoadCount(partyId) {
  var count = function () {
    return (DB.orders || []).filter(function (o) { return o.broker_party_id === partyId || o.customer_party_id === partyId; }).length;
  };
  var n = count();
  if (n || !(DB && DB.history_cutoff)) return Promise.resolve(n);
  return ensureHistory().then(function () { return count(); }, function () { return count(); });
}
function commitEdit() {
  if (!EDITING) return;
  var td = EDITING.td, ta = td.querySelector(".cell-input"), val = ta ? ta.value.trim() : "";
  if (ta) ta.remove();
  td.classList.remove("editing"); EDITING = null;
  if (td.dataset.field) {
    var prevG = cellRawValue(td);
    if (val === prevG) return;
    var table = td.dataset.table, id = td.dataset.id, field = td.dataset.field, cellEl = td.querySelector(".cell");
    var apply = function () {
      if (!td.dataset.sheet) cellEl.innerHTML = cellDisplayHtml(val);
      gridCellSet(table, id, field, val).then(function () {
        histPush("edit " + field,
          function () { return gridCellSet(table, id, field, prevG); },
          function () { return gridCellSet(table, id, field, val); });
      }).catch(function (e) { showCellValue(td, prevG); toast(e.message, true); });
    };
    // Renaming a customer that already has loads changes those loads too:
    // ask first. A new or unused customer renames without a prompt.
    if (table === "parties" && field === "name" && val) {
      renameLoadCount(id).then(function (n) {
        if (!n) { apply(); return; }
        confirmModal("This will change the name on " + n + (n === 1 ? " previous order" : " previous orders") +
          " for “" + prevG + "”. Rename it to “" + val + "”?", apply, "Yes, Rename", true);
      });
      return;
    }
    apply();
  } else {
    var key = td.dataset.key;
    var cur = CELLS[key];
    if (cur && cur.oid) {
      // Editing over a placed load writes the order's driver tab note (D140)
      // — the chip and its order placement are otherwise untouched.
      var editOid = cur.oid, editO = order(editOid);
      var prevN = (editO && editO.driver_note) || "";
      if (val === prevN) return;
      driverNoteSet(editOid, key, val).then(function () {
        histPush("edit driver tab note",
          function () { return driverNoteSet(editOid, key, prevN); },
          function () { return driverNoteSet(editOid, key, val); });
      }).catch(function (e) { toast(e.message, true); });
      return;
    }
    var prevT = cur && cur.text != null ? cur.text : "";
    if (val === prevT) return;
    scheduleNote(key, val).then(function () {
      histPush("edit note",
        function () { return scheduleNote(key, prevT); },
        function () { return scheduleNote(key, val); });
    }).catch(function (e) { toast(e.message, true); });
  }
}
function cancelEdit() {
  if (!EDITING) return;
  var ta = EDITING.td.querySelector(".cell-input"); if (ta) ta.remove();
  EDITING.td.classList.remove("editing"); EDITING = null;
}
/* Plain scrollIntoView({inline/block:"nearest"}) doesn't know a sticky
   column/header can visually overlap the cell it just decided was already
   "in view" (found live: arrowing right off the last truck wraps to the
   next row's first truck — Wayne here — and scrollIntoView leaves it
   sitting under the sticky `td.rowhd` date column, cut off at less than
   its normal width, instead of actually scrolling left). Re-checks against
   the real sticky-left (`td.rowhd`, Scheduler/Current Week) and sticky-top
   (`thead`, every grid) bounds via actual measured rects and nudges
   `scrollLeft`/`scrollTop` to clear them — a no-op wherever a grid has
   neither. */
function revealCell(td) {
  td.scrollIntoView({ block: "nearest", inline: "nearest" });
  var container = td.closest(".grid-wrap"); if (!container) return;
  var tr = td.closest("tr");
  var stickyLeft = tr && tr.querySelector("td.rowhd");
  var stickyTop = container.querySelector("thead");
  var cRect = container.getBoundingClientRect(), tRect = td.getBoundingClientRect();
  var leftBound = cRect.left + (stickyLeft ? stickyLeft.getBoundingClientRect().width : 0);
  // Database grids pin the row number and the name column: a cell must clear those too.
  if (!stickyLeft && tr && td.closest("table.gridfixed") && getComputedStyle(td).position !== "sticky") {
    [].forEach.call(tr.children, function (c) { if (getComputedStyle(c).position === "sticky") leftBound = Math.max(leftBound, c.getBoundingClientRect().right); });
  }
  var topBound = cRect.top + (stickyTop ? stickyTop.getBoundingClientRect().height : 0);
  if (tRect.left < leftBound) container.scrollLeft -= (leftBound - tRect.left);
  else if (tRect.right > cRect.right) container.scrollLeft += (tRect.right - cRect.right);
  if (tRect.top < topBound) container.scrollTop -= (topBound - tRect.top);
  else if (tRect.bottom > cRect.bottom) container.scrollTop += (tRect.bottom - cRect.bottom);
}
function move(dr, dc) {
  if (!SEL) return;
  var tr = SEL.closest("tr"), tbl = SEL.closest("table");
  var cells = [].slice.call(tr.querySelectorAll("td[data-key]")), ci = cells.indexOf(SEL);
  if (dc) {
    var t = cells[ci + dc];
    if (t) { selectCell(t); revealCell(t); return; }
    dr = dc > 0 ? 1 : -1; ci = dc > 0 ? -1 : 99;
  }
  if (dr) {
    var rows = [].slice.call(tbl.querySelectorAll("tr")), ri = rows.indexOf(tr);
    for (var i = ri + dr; i >= 0 && i < rows.length; i += dr) {
      var rc = rows[i].querySelectorAll("td[data-key]");
      if (!rc.length) continue;
      var idx = ci === -1 ? 0 : ci === 99 ? rc.length - 1 : Math.min(ci, rc.length - 1);
      selectCell(rc[idx]); revealCell(rc[idx]);
      return;
    }
  }
}
document.addEventListener("mousedown", function (e) {
  var td = e.target.closest("td[data-key]");
  if (!td) { if (EDITING && !e.target.closest(".cell-input")) commitEdit(); return; }
  if (EDITING && EDITING.td !== td) commitEdit();
  if (e.target.closest(".chip")) return;
  selectCell(td);
});
document.addEventListener("dblclick", function (e) {
  var td = e.target.closest("td[data-key]"); if (td) startEdit(td);
});
/* Build a clear op for one selected cell (or null if it's already empty). Returns
   { do, undo } so a whole selection clears as ONE undo step (D83). Handles grid/
   sheet cells (data-field), placed loads (unschedule to staging), and note cells. */
function clearCellOp(td) {
  if (!td || !td.dataset) return null;
  if (td.dataset.field) {
    var prev = cellRawValue(td);
    if (prev === "") return null;
    var table = td.dataset.table, id = td.dataset.id, field = td.dataset.field;
    return { do: function () { return gridCellSet(table, id, field, "").then(function (row) { showCellValue(td, ""); return row; }); },
             undo: function () { return gridCellSet(table, id, field, prev).then(function (row) { showCellValue(td, prev); return row; }); } };
  }
  var k = td.dataset.key, cur = CELLS[k];
  if (cur && cur.oid) { var oid = cur.oid;
    return { do: function () { return moveLoad(oid, k, "STAGE"); },
             undo: function () { return moveLoad(oid, "STAGE", k); } }; }
  if (cur && cur.text != null && cur.text !== "") { var t = cur.text;
    return { do: function () { return scheduleNote(k, ""); },
             undo: function () { return scheduleNote(k, t); } }; }
  return null;
}
/* The value a fill-handle drag (D118) copies out of its source cell — same
   two value shapes clearCellOp reads (a data-field grid cell's text, or a
   scheduler/Current-Week note's text). A placed load has no value shape here;
   fillSourceTd() (10-select.js) already refuses to source a drag from one. */
function fillValueOf(td) {
  if (td.dataset.field) return cellRawValue(td);
  var cv = CELLS[td.dataset.key];
  return (cv && cv.text != null) ? cv.text : "";
}
/* Build a fill op for one target cell (or null if it already holds that
   value) — same { do, undo } shape as clearCellOp, so a whole drag commits as
   ONE undo step. Unlike clearCellOp's field branch, this updates the visible
   cell text itself rather than relying on a later re-render, since a fill
   drag should look correct the instant it lands. Never overwrites a placed
   load chip — targets are already pre-filtered, this is a second guard. */
function fillCellOp(td, val) {
  if (!td || !td.dataset) return null;
  if (td.dataset.field) {
    var prev = cellRawValue(td);
    if (prev === val) return null;
    var table = td.dataset.table, id = td.dataset.id, field = td.dataset.field;
    // DOM text updates AFTER the server confirms, not before — a fill/paste
    // spanning a numeric or constrained column (e.g. standard_miles,
    // forklift's NF/forklift/spyder check) 500s server-side since this
    // generic value-cell system has no field-type awareness. Mutating the
    // cell text first left the screen showing a value the DB had actually
    // rejected. See commitCellOps for how a mixed-success batch is handled.
    return { do: function () { return gridCellSet(table, id, field, val).then(function (row) { showCellValue(td, val); return row; }); },
             undo: function () { return gridCellSet(table, id, field, prev).then(function (row) { showCellValue(td, prev); return row; }); } };
  }
  var k = td.dataset.key, cur = CELLS[k];
  if (cur && cur.oid) return null;
  var prevT = cur && cur.text != null ? cur.text : "";
  if (prevT === val) return null;
  return { do: function () { return scheduleNote(k, val); },
           undo: function () { return scheduleNote(k, prevT); } };
}
/* Commit a batch of fill/paste ops (D118/D120) tolerating partial failure —
   a mixed-type selection means some cells can genuinely reject the pasted
   value server-side while others accept it fine. Promise.all's all-or-
   nothing behavior meant ONE rejected cell silently dropped the undo record
   for every cell that DID succeed, leaving real, already-committed changes
   with no way back. Only the successful ops go into histPush; failures are
   reported but not retried. */
function commitCellOps(ops, verb, pastVerb) {
  if (!ops.length) return;
  Promise.allSettled(ops.map(function (o) { return o.do().then(function () { return o; }); }))
    .then(function (results) {
      var okOps = [], failed = 0;
      results.forEach(function (r) { if (r.status === "fulfilled") okOps.push(r.value); else failed++; });
      var n = okOps.length, plural = n === 1 ? "" : "s";
      if (okOps.length) {
        histPush(verb + " " + n + " cell" + plural,
          function () { return Promise.all(okOps.map(function (o) { return o.undo(); })); },
          function () { return Promise.all(okOps.map(function (o) { return o.do(); })); });
      }
      if (failed) {
        toast(failed + " cell" + (failed > 1 ? "s" : "") + " couldn't take that value" +
          (n ? " — the other " + n + " went through and can be undone" : ""), true);
      } else {
        toast(pastVerb + " " + n + " cell" + plural);
      }
    });
}
/* Delete the current selection — the whole marquee if there is one, else the
   single selected cell. One undoable step; empties are skipped (D83). */
function deleteSelection() {
  var els = (typeof SELSET !== "undefined" && SELSET.length) ? SELSET.slice() : (SEL ? [SEL] : []);
  var ops = els.map(clearCellOp).filter(Boolean);
  if (!ops.length) return;
  // Loads in the selection are unscheduled (back to Staging): say so, so it never happens silently.
  var loadN = els.filter(function (td) { var k = td && td.dataset && td.dataset.key, cv = k && CELLS[k]; return !!(cv && cv.oid); }).length;
  var label = loadN ? "unschedule " + loadN + " load" + (loadN > 1 ? "s" : "") + (ops.length > loadN ? " and clear " + (ops.length - loadN) + " cell" + (ops.length - loadN > 1 ? "s" : "") : "")
    : "clear " + ops.length + " cell" + (ops.length > 1 ? "s" : "");
  function execute() {
    Promise.all(ops.map(function (o) { return o.do(); })).then(function () {
      histPush(label,
        function () { return Promise.all(ops.map(function (o) { return o.undo(); })); },
        function () { return Promise.all(ops.map(function (o) { return o.do(); })); });
      if (loadN) toast("Unscheduled " + loadN + " load" + (loadN > 1 ? "s" : "") + " (back in Staging). Undo with Cmd+Z.");
    }).catch(function (e) { toast(e.message, true); });
  }
  var cut = histCutoff();
  var historicalLoads = els.some(function (td) {
    var k = td && td.dataset && td.dataset.key, cv = k && CELLS[k];
    return !!(cv && cv.oid && scheduleDateOf(k) < cut);
  });
  if (historicalLoads) confirmModal("This removes a load from a past day and changes schedule history. Continue?", execute, "Change History");
  else execute();
}
document.addEventListener("keydown", function (e) {
  if (e.key === "Escape" && DRAWER_OID && !EDITING) {
    // An open Pickup / Drop suggestion list closes first; the side window on the next press.
    var sug = document.getElementById("loc-suggest-portal");
    if (sug && sug.style.display !== "none") { sug.style.display = "none"; return; }
    closeDrawer(); return;
  }
  if (EDITING) {
    if (e.key === "Escape") { e.preventDefault(); cancelEdit(); }
    else if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); commitEdit(); move(1, 0); }
    else if (e.key === "Tab") { e.preventDefault(); commitEdit(); move(0, e.shiftKey ? -1 : 1); }
    return;
  }
  if (DRAWER_OID) return;
  // A popup, the document viewer or the Sign window owns the keyboard: the grid behind it does not delete, type or move.
  if (document.querySelector("#modal.on,#viewer.on,#sgn")) return;
  // A Database/sheet grid's dropdown and combo cells (select.cell-i/
  // input.cell-i, D144/D160) are real, always-live form controls sitting
  // directly inside a normal td[data-key] — unlike a plain text cell, which
  // only gets a native <textarea> during startEdit(). Left to the blanket
  // guard below, Tab on one of those falls through to the browser's native
  // tab order, which only ever visits focusable elements: it skips every
  // plain cell and jumps straight to the next focusable .cell-i (usually
  // another dropdown), while SEL/.sel stays frozen on the old cell — two
  // cells end up looking selected at once, and repeated Tabs just cycle
  // through dropdowns instead of the whole row (Nate, live). Keep Tab
  // driving the same SEL-based move() every other cell uses; blur() just
  // clears the stray native focus ring, SEL already points at this td from
  // the mousedown that focused it. Real non-grid inputs (modals, drawer
  // fields, search) aren't inside a td[data-key] and fall through to the
  // blanket guard below untouched.
  if (e.key === "Tab" && (e.target.tagName === "INPUT" || e.target.tagName === "SELECT") &&
      e.target.closest("td[data-key]")) {
    e.preventDefault(); e.target.blur(); move(0, e.shiftKey ? -1 : 1); return;
  }
  if (e.target.tagName === "INPUT" || e.target.tagName === "SELECT" || e.target.tagName === "TEXTAREA" || e.target.isContentEditable) return;
  // Delete/Backspace must work over a multi-cell marquee (SELSET), not just a
  // single selected cell — checked here, before the SEL-only guard below.
  // deleteSelection() itself always handled SELSET ("clears the whole
  // marquee if there is one, else SEL", D83) but this listener required SEL
  // to even reach the switch, so a real shift-click/marquee range's Delete
  // silently no-opped — caught live testing D119 (single-cell delete worked,
  // a selected range didn't).
  var hasGridSel = SEL || (typeof SELSET !== "undefined" && SELSET.length);
  if ((e.key === "Delete" || e.key === "Backspace") && hasGridSel) {
    e.preventDefault(); deleteSelection(); return;
  }
  // Copy/paste (D120) — same SEL-or-SELSET reach as Delete above, not just a
  // single cell. Only over a grid selection, so real text copy/paste (e.g.
  // inside an input elsewhere) is never touched — EDITING already returned
  // above, and the INPUT/SELECT check above that covers everything else.
  // The browser's own copy / paste then fires (see gridClipboard in 10-select.js), so cells go to and come from the real
  // clipboard (Excel, email). If the browser doesn't fire it, the app copies / pastes its own way a moment later.
  if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "c" && hasGridSel) { gridClipArm("copy"); return; }
  if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "v" && hasGridSel) { gridClipArm("paste"); return; }
  if (e.key === "Escape") {
    // Deselect whatever's selected (D196, Nate: "id like to make it to
    // where hitting escape deselects the selection") — the marquee/single-
    // cell selection (SEL/SELSET, via the existing clearMulti()) and every
    // grid's numbered-gutter row selection (ROWSEL), which clearMulti()
    // doesn't touch since it's a separate selection concept (D159). Cheap
    // DOM-only patches either way — no render().
    if (typeof clearCopyHighlight === "function") clearCopyHighlight();
    clearMulti();
    Object.keys(ROWSEL).forEach(function (g) {
      if ((ROWSEL[g] || []).length) { ROWSEL[g] = []; paintRowSel(g, document); }
    });
    return;
  }
  if (!SEL) return;
  switch (e.key) {
    case "ArrowUp": e.preventDefault(); move(-1, 0); break;
    case "ArrowDown": e.preventDefault(); move(1, 0); break;
    case "ArrowLeft": e.preventDefault(); move(0, -1); break;
    case "ArrowRight": e.preventDefault(); move(0, 1); break;
    case "Tab": e.preventDefault(); move(0, e.shiftKey ? -1 : 1); break;
    case "Enter": case "F2": e.preventDefault(); startEdit(SEL); break;
    default:
      if (e.key.length === 1 && !e.metaKey && !e.ctrlKey && !e.altKey) { e.preventDefault(); startEdit(SEL, e.key); }
  }
});

/* ── Rate con → order ────────────────────────────────────────────────────── */
/* ── Review window for a rate con or pasted load ──────────────────────────────────────────────────────────
   The reader never creates anything on its own: it opens this window with what it found (every box editable, ones it was unsure of
   outlined, ones it could not find empty), and only "Create Order" / "Fill In Order" puts it on an order. Cancel creates nothing. */
function afFindExisting(p) {
  return orders().filter(function (o) { return isExt(o) && !o.is_transfer && ((p.solomon && o.rexius_order_no === p.solomon) || (p.load_no && o.broker_load_no === p.load_no)); })[0] || null;
}
function afStopVal(p, which, k) { var s = p[which]; return s && s[k] ? s[k] : ""; }
/* The boxes of the review, shared by the small window (pasted text) and the wide window beside the PDF. */
function afFormHtml(p) {
  var conf = (p.rc && p.rc.conf) || {};
  function row(label, key, val, opts) {
    opts = opts || {};
    var low = opts.low || (val === "" || val == null ? false : conf[key] === "check");
    return "<label>" + esc(label) + '</label><div><input data-afr="' + key + '" value="' + esc(val == null ? "" : val) + '" placeholder="' + (opts.ph || (p._blank ? "" : "Not found")) + '"' +
      (opts.list ? ' list="' + opts.list + '"' : "") + (low ? ' class="afr-check" title="The reader was not sure of this one. Check it."' : "") + ' autocomplete="off">' +
      (opts.hint ? '<div class="afr-hint" id="afr-hint-' + opts.hint + '"></div>' : "") + "</div>";
  }
  /* Pickup / Drop: the same Pick/Drop List search as the side window (name, street or city; arrows / Enter / Tab, or click).
     A place that matches what was read is picked already. "+ Add New Location" opens the boxes for a new place, filled from
     the rate con; it's added to the list when the order is created. The read address shows under the box for reference. */
  function stop(which, label) {
    var s = p[which] || {}, mt = (s.name || s.address) ? afMatchLocation(s) : null, loc = mt ? locById(mt.id) : null;
    var read = [s.name, s.address, [s.city, s.state].filter(Boolean).join(" "), s.zip, s.phone].filter(Boolean).join(", ");
    var nb = function (k, ph, extra) { return '<input data-afr="' + which + "." + k + '" value="' + esc(afStopVal(p, which, k)) + '" placeholder="' + ph + '"' + (extra || "") + ' autocomplete="off">'; };
    return '<div class="afr-stop" data-afstop="' + which + '"><div class="sec-h">' + label + "</div>" +
      '<div class="afr-loc-wrap"><input class="afr-loc" data-afloc="' + which + '" data-locid="' + (loc ? loc.id : "") + '" value="' + esc(loc ? loc.name : (s.name || "")) +
        '" placeholder="Search Picks and Drops" autocomplete="off"><div class="addr-sug afr-sug" hidden></div></div>' +
      (read ? '<div class="afr-read">Read: ' + esc(read) + "</div>" : "") +
      '<div class="afr-new"' + (loc || !read ? " hidden" : "") + '><div class="afr-grid">' + nb("name", "Name") + nb("address", "Address") + nb("city", "City") +
        '<div class="afr-row2">' + nb("state", "State", ' maxlength="2"') + nb("zip", "ZIP") + nb("phone", "Phone", ' inputmode="tel"') + "</div></div></div>" +
      '<div class="afr-appt">' + nb("appt", "Appointment") + "</div>" +
      '<div class="afr-hint" id="afr-hint-' + which + '"></div></div>';
  }
  var brokers = brokerList().map(function (b) { return '<option value="' + esc(b.name) + '">'; }).join("");
  return '<datalist id="afr-brokers">' + brokers + "</datalist>" +
    '<div class="fields">' + row("Broker", "broker", p.broker || "", { list: "afr-brokers", hint: "broker" }) + row("Rexius Order #", "solomon", p.solomon || "", { ph: "12-xxxx-xxxx" }) +
    row("Load #", "load_no", p.load_no || "") + row("PU / PO", "po", p.po || "") + row("Delivery #", "delivery_number", p.delivery_number || "") +
    row("Rate", "rate", p.rate == null ? "" : fmtMoney(p.rate), { low: p.rate != null && (p.rate > 3000 || p.rate < 150) || (p.rate != null && conf.rate === "check") }) + "</div>" +
    stop("pickup", "Pickup") + stop("delivery", "Drop");
}
// Wires the boxes inside `root`: the hints under them, and collect() which returns the (possibly edited) values as the reader's own shape.
function afFormBind(root, p) {
  var q = function (k) { var e = root.querySelector('[data-afr="' + k + '"]'); return e ? e.value.trim() : ""; };
  function brokerHit(name) {
    var lc = String(name).toLowerCase(), exact = brokerList().filter(function (b) { return String(b.name).toLowerCase() === lc; })[0];
    if (exact) return { b: exact, how: "exact" };
    var f = name ? findBroker(name) : null; return f && f.broker ? { b: f.broker, how: "close" } : null;
  }
  function locBox(which) { return root.querySelector('[data-afloc="' + which + '"]'); }
  function stopObj(which) {
    var lb = locBox(which), lid = lb && lb.dataset.locid, appt = q(which + ".appt");
    if (lid) { var l = locById(lid) || {}; return { location_id: lid, name: l.name || "", address: l.address || "", city: l.city || "", state: l.state || "", zip: l.postal_code || "", appt: appt, conf: "ok" }; }
    var st = q(which + ".state").trim();
    var s = { name: q(which + ".name") || (lb ? lb.value.trim() : ""), address: q(which + ".address"), city: q(which + ".city"), state: /^[a-z]{2}$/i.test(st) ? st.toUpperCase() : st,
      zip: q(which + ".zip"), phone: q(which + ".phone"), appt: appt, conf: "ok", isNew: true };
    return s.name || s.address || s.city || s.appt ? s : null;
  }
  function hints() {
    var bh = root.querySelector("#afr-hint-broker"), name = q("broker"), hit = name ? brokerHit(name) : null;
    if (bh) bh.textContent = !name ? "" : hit ? (hit.how === "exact" ? "Existing customer" : "Closest match: " + hit.b.name + ". It will be used.") : "A new customer will be added";
    ["pickup", "delivery"].forEach(function (w) {
      var el = root.querySelector("#afr-hint-" + w), s = stopObj(w); if (!el) return;
      if (s && s.location_id) { var pl = locById(s.location_id) || {}; el.textContent = "On the Pick/Drop List: " + (pl.name || "") + (pl.city ? ", " + pl.city : ""); return; }
      var nwBox = el.closest(".afr-stop") && el.closest(".afr-stop").querySelector(".afr-new");
      if (s && s.isNew && nwBox && nwBox.hidden) { el.textContent = s.name ? "Not set: pick a place from the list, or + Add New Location" : ""; return; }
      if (s && s.isNew) { el.textContent = s.name && s.city ? "A new location will be added to the Pick/Drop List" : s.name ? "Add its city to add it to the Pick/Drop List" : ""; return; }
      var mt = s && (s.name || s.address) ? afMatchLocation(s) : null, loc = mt && locById(mt.id);
      el.textContent = !s ? "" : mt && loc ? "On the Pick/Drop List: " + (loc.name || "") + (loc.city ? ", " + loc.city : "") : s.name && s.city ? "A new location will be added to the Pick/Drop List" : "Needs a name and a city to be added; it will be left blank";
    });
  }
  hints();
  // The Pick/Drop List search on each stop: what's typed matches names, streets and cities; "+ Add New Location" opens the
  // boxes for a new place. Only one list is open at a time.
  var SUG = { box: null, list: [], on: -1, which: "" };
  function sugHide() { if (SUG.box) SUG.box.hidden = true; SUG.box = null; SUG.list = []; SUG.on = -1; }
  function sugPaint() {
    if (!SUG.box) return;
    SUG.box.hidden = !SUG.list.length;
    SUG.box.innerHTML = SUG.list.map(function (x, i) {
      return x.add ? '<div class="loc-opt create' + (i === SUG.on ? " on" : "") + '" data-afpick="' + i + '">+ Add New Location<span class="c">' + esc(x.text) + "</span></div>"
        : '<div class="loc-opt' + (i === SUG.on ? " on" : "") + '" data-afpick="' + i + '"><b>' + esc(x.l.name) + '</b><span class="c">' + esc(routeAddr(x.l)) + "</span></div>";
    }).join("");
  }
  function sugOpen(inp) {
    var which = inp.dataset.afloc, qv = inp.value.trim().toLowerCase();
    SUG.box = inp.parentNode.querySelector(".afr-sug"); SUG.which = which;
    var hits = !qv ? [] : (DB.locations || []).filter(function (l) {
      return [l.name, l.address, l.city, l.state].filter(Boolean).join(" ").toLowerCase().indexOf(qv) >= 0;
    }).slice(0, 8).map(function (l) { return { l: l }; });
    SUG.list = (qv ? [{ add: true, text: inp.value.trim() }] : []).concat(hits);
    var exact = hits.filter(function (x) { return String(x.l.name || "").trim().toLowerCase() === qv; })[0];
    SUG.on = exact ? SUG.list.indexOf(exact) : -1;
    sugPaint();
  }
  function sugPick(i) {
    var x = SUG.list[i], inp = locBox(SUG.which); if (!x || !inp) return;
    var wrap = inp.closest(".afr-stop"), nw = wrap.querySelector(".afr-new");
    if (x.add) {
      inp.dataset.locid = ""; nw.hidden = false;
      var nm = wrap.querySelector('[data-afr="' + SUG.which + '.name"]'); if (nm && !nm.value.trim()) nm.value = x.text;
      sugHide(); hints(); if (nm) nm.focus(); return;
    }
    inp.dataset.locid = x.l.id; inp.value = x.l.name || ""; nw.hidden = true;
    sugHide(); hints();
    var ap = wrap.querySelector('[data-afr="' + SUG.which + '.appt"]'); if (ap) ap.focus();
  }
  root.addEventListener("input", function (e) {
    var inp = e.target.closest && e.target.closest("[data-afloc]"); if (!inp) return;
    inp.dataset.locid = ""; sugOpen(inp); hints();
  });
  root.addEventListener("keydown", function (e) {
    var inp = e.target.closest && e.target.closest("[data-afloc]"); if (!inp) return;
    if (!SUG.box || SUG.box.hidden) {                 // list closed: Enter / Down open it again (Enter never creates the order here)
      if (e.key === "Enter" || e.key === "ArrowDown") { e.preventDefault(); e.stopPropagation(); if (inp.value.trim()) sugOpen(inp); }
      return;
    }
    if (e.key === "ArrowDown" || e.key === "ArrowUp") { e.preventDefault(); SUG.on = (SUG.on + (e.key === "ArrowDown" ? 1 : SUG.list.length - 1)) % SUG.list.length; sugPaint(); }
    else if (e.key === "Enter") { e.preventDefault(); e.stopPropagation(); if (SUG.on >= 0) sugPick(SUG.on); else sugHide(); }
    else if (e.key === "Tab") { if (SUG.on >= 0) sugPick(SUG.on); else sugHide(); }
    else if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); sugHide(); }
  }, true);
  root.addEventListener("mousedown", function (e) {
    var o = e.target.closest && e.target.closest("[data-afpick]"); if (!o) return;
    e.preventDefault(); sugPick(+o.getAttribute("data-afpick"));
  });
  root.addEventListener("focusout", function (e) { if (e.target.closest && e.target.closest("[data-afloc]")) setTimeout(function () { if (SUG.box && !SUG.box.contains(document.activeElement)) sugHide(); }, 150); });
  root.oninput = function (e) { if (e.target && e.target.dataset && e.target.dataset.afr) { e.target.classList.remove("afr-check"); hints(); } };
  return { hints: hints, collect: function () {
    var out = Object.assign({}, p), name = q("broker"), hit = name ? brokerHit(name) : null;
    out.broker = hit ? hit.b.name : name; out.broker_id = hit ? hit.b.id : undefined;
    out.solomon = fmtOrderNo(q("solomon"), "external"); out.load_no = q("load_no"); out.po = q("po"); out.delivery_number = q("delivery_number");
    var rt = q("rate").replace(/[^0-9.]/g, ""); out.rate = rt === "" || isNaN(Number(rt)) ? null : Number(rt);
    out.pickup = stopObj("pickup"); out.delivery = stopObj("delivery");
    return out;
  } };
}
function afReview(p, source) {
  return new Promise(function (resolve) {
    var ex = afFindExisting(p);
    // One window for every new external order: blank, pasted text, or a PDF (the PDF one is the same boxes beside the PDF, sgnOpen).
    var h = '<div class="modal-hd"><h2>New External Order</h2></div><div class="modal-body af-review">' +
      (ex ? '<div class="note-bar" style="margin:0 0 10px">This matches order <b>' + esc(ex.rexius_order_no || ex.broker_load_no || "") + "</b>. Only its blank boxes will be filled in; nothing already on it is changed.</div>" :
        '<p class="afr-intro">' + (source === "blank" ? "Fill in what you have; anything else can be added later in the side window." : "Read from the pasted text. Check every box and fix anything.") +
        " Nothing is saved until you create the order.</p>") +
      afFormHtml(p) +
      '</div><div class="modal-ft"><button class="btn" id="afr-cancel" type="button">Cancel</button>' +
      '<button class="btn pri" id="afr-go" type="button">' + (ex ? "Fill In Order" : "Create Order") + "</button></div>";
    openModal(h); var m = $("#modal"); if (m) m.classList.add("wide-modal");
    var form = afFormBind(m, p);
    $("#afr-cancel").onclick = function () { closeModal(); resolve(null); };
    $("#afr-go").onclick = function () { var out = form.collect(); closeModal(); resolve(out); };
    setTimeout(function () { var f = $('#modal [data-afr="broker"]'); if (f) f.focus(); }, 0);
  });
}
/* ── Sign window: a rate con (or any PDF on an order) beside the boxes, with initials, date and text written into a copy ─────────
   Opens when a rate con is dragged in (instead of the small review window) and from the Sign button on a document. The PDF is on the
   left; on the right are what the reader found (for a rate con), every box editable; the tools put your initials, today's date or
   typed text wherever you click on the page. The signed copy is a new PDF (the original is never changed): drag the file chip out to
   the desktop or an email, or click it to save. Initials are set up once (typed in a script font, or drawn) and kept on this computer. */
var SGN = null, SGN_INK = "#0b1d5c";
function sgnToday() { return isoToMdy(pacificToday()); }
function sgnInitials() { try { return JSON.parse(localStorage.getItem("sgnInitials") || "null"); } catch (e) { return null; } }
function sgnSaveInitials(o) { try { localStorage.setItem("sgnInitials", JSON.stringify(o)); } catch (e) { /* private mode */ } }
function sgnTrim(cv) {
  var c = cv.getContext("2d"), w = cv.width, h = cv.height, d = c.getImageData(0, 0, w, h).data, x0 = w, y0 = h, x1 = 0, y1 = 0;
  for (var y = 0; y < h; y++) for (var x = 0; x < w; x++) if (d[(y * w + x) * 4 + 3] > 8) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  if (x1 <= x0 || y1 <= y0) return null;
  var pad = 6, o = document.createElement("canvas"); o.width = x1 - x0 + 1 + pad * 2; o.height = y1 - y0 + 1 + pad * 2;
  o.getContext("2d").drawImage(cv, x0, y0, x1 - x0 + 1, y1 - y0 + 1, pad, pad, x1 - x0 + 1, y1 - y0 + 1);
  return { url: o.toDataURL("image/png"), w: o.width, h: o.height };
}
function sgnQ(s) { return SGN && SGN.el ? SGN.el.querySelector(s) : null; }
// opts: { kind: "intake" | "doc", bytes: Uint8Array, name, oid, doc }. Intake resolves { p, signed, scanned } or null (cancelled); doc mode resolves null when closed.
function sgnOpen(opts) {
  return new Promise(function (resolve) {
    sgnClose(true);
    var el = document.createElement("div"); el.className = "sgn"; el.id = "sgn";
    SGN = { fontSize: 12, ghost: null, el: el, kind: opts.kind, oid: opts.oid || null, doc: opts.doc || null, bytes: opts.bytes, name: opts.name, resolve: resolve, done: false, pdf: null, pages: [], scale: 1, fit: 1, tool: null,
      stamps: [], sel: null, words: [], parsed: null, form: null, nextId: 1, blobUrl: "", signedBytes: null, scanned: false, readDone: false, keep: true, timer: null, discard: false, reading: false, failed: "" };
    var intake = opts.kind === "intake";
    el.innerHTML = '<div class="sgn-win"><div class="sgn-hd"><div><h2>' + (intake ? "New External Order" : "Sign " + esc(({ rate_con: "Rate Con", pod: "POD / BOL", invoice: "Invoice", delivery_receipt: "Delivery Receipt" })[opts.doc.doc_type] || "Document")) + '</h2><div class="sub">' + esc(opts.name) + "</div></div>" +
      '<span style="flex:1"></span><button class="btn" id="sgn-setup" type="button" title="Type or draw your initials once; they are remembered on this computer">Set Up Initials</button><button class="btn" id="sgn-close" type="button">Close</button></div>' +
      '<div class="sgn-body"><div class="sgn-view"><div class="sgn-tools">' +
      '<button class="btn sm" data-sgntool="initials" type="button">Initials</button>' +
      '<span class="sep"></span>' +
      '<button class="btn sm" data-sgntool="date" type="button">Date</button><button class="btn sm" data-sgntool="text" type="button">Text Box</button>' +
      '<button class="btn sm" id="sgn-fsm" type="button" title="Smaller text">A&minus;</button><button class="btn sm" id="sgn-fsp" type="button" title="Bigger text">A+</button><span class="sep"></span>' +
      '<button class="btn sm" id="sgn-zout" type="button" title="Zoom out">&minus;</button><span id="sgn-zl" class="zl">100%</span><button class="btn sm" id="sgn-zin" type="button" title="Zoom in">+</button>' +
      '<span class="hint" id="sgn-hint"></span></div><div class="sgn-scroll" id="sgn-scroll"></div></div>' +
      '<div class="sgn-side"><div class="scroll" id="sgn-form"></div><div class="sgn-ft" id="sgn-ft-chip"></div><div class="sgn-ft" id="sgn-ft-btns"></div></div></div></div>';
    document.body.appendChild(el);
    sgnHint(); sgnFooter(); sgnChip();
    el.addEventListener("click", sgnClick); el.addEventListener("pointerdown", sgnPointer); el.addEventListener("dblclick", function (e) { var st = e.target.closest(".sgn-st"); if (st) sgnEditText(+st.dataset.id); });
    el.addEventListener("focusin", sgnFocus);
    el.addEventListener("pointermove", sgnGhost); el.addEventListener("pointerleave", sgnGhostOff);
    // Keys are handled on the window itself and stop there, so the dashboard's own shortcuts behind it (Delete on a selected cell, Esc, typing into a cell) never see them.
    el.tabIndex = -1;
    el.addEventListener("keydown", function (e) {
      e.stopPropagation();
      if (!SGN) return;
      var ae = document.activeElement, typing = ae && (/INPUT|TEXTAREA|SELECT/.test(ae.tagName) || ae.isContentEditable);
      if (e.key === "Escape") { if (sgnQ("#sgn-pop")) sgnClosePop(); else if (SGN.tool) sgnArm(null); else sgnCancel(); return; }
      if ((e.key === "Delete" || e.key === "Backspace") && SGN.sel && !typing) { sgnRemove(SGN.sel); e.preventDefault(); }
    });
    ["keyup", "keypress"].forEach(function (t) { el.addEventListener(t, function (e) { e.stopPropagation(); }); });
    setTimeout(function () { if (SGN && SGN.el === el) el.focus(); }, 0);
    var side = sgnQ("#sgn-form");
    side.innerHTML = intake ? '<p class="note"><span class="spin" style="display:inline-block;vertical-align:-2px;margin-right:6px"></span>Reading the rate con…</p>' :
      '<p class="note">Add your initials and date on the page, then save the signed copy on this order, or drag the file out. The original stays as it is.</p>' +
      '<p class="note" style="margin-top:12px">Is this a rate con you want read? <button class="btn sm" id="sgn-read" type="button">Read As Rate Con</button></p>';
    loadVendor("pdfjs").then(function () {
      loadVendor("pdflib").catch(function () {});   // ready for Save before it's clicked
      return pdfjsLib.getDocument({ data: opts.bytes.slice(0) }).promise;
    }).then(function (pdf) {
      SGN.pdf = pdf; var jobs = []; for (var i = 1; i <= pdf.numPages; i++) jobs.push(pdf.getPage(i)); return Promise.all(jobs);
    }).then(function (pgs) {
      if (!SGN) return;
      SGN.pages = pgs.map(function (pg) { return { pg: pg, vp1: pg.getViewport({ scale: 1 }) }; });
      sgnFit(); sgnPages();
      if (intake) sgnRead();   // a dragged-in rate con is read at once; a document opened to sign is read only if you press Read As Rate Con (reading a scan takes a while)
    }).catch(function (e) {
      if (!SGN) return; SGN.failed = e && e.message || "unreadable";
      sgnQ("#sgn-scroll").innerHTML = '<div class="empty" style="padding:30px;text-align:center;color:var(--ink-3)">This PDF could not be opened (' + esc(SGN.failed) + ").</div>";
      if (intake) { SGN.readDone = true; sgnShowForm({ broker: "", load_no: "", solomon: "", po: "", rate: null, pickup: null, delivery: null, rc: { conf: {} } }); }
    });
  });
}
function sgnClose(silent) {
  if (!SGN) return;
  var S = SGN; SGN = null;
  clearTimeout(S.timer); clearTimeout(S.discardT); if (S.worker) { S.worker.terminate(); S.worker = null; }
  if (S.blobUrl) URL.revokeObjectURL(S.blobUrl);
  if (S.el.parentNode) S.el.remove();
  if (!S.done && S.resolve) { S.done = true; S.resolve(null); }
}
function sgnCancel() {
  var S = SGN; if (!S) return;
  if (S.stamps.length && !S.discard) {
    S.discard = true; var b = sgnQ("#sgn-cancel") || sgnQ("#sgn-close"); if (b) b.textContent = "Discard Changes?";
    clearTimeout(S.discardT); S.discardT = setTimeout(function () { if (SGN === S) { S.discard = false; var b2 = sgnQ("#sgn-cancel") || sgnQ("#sgn-close"); if (b2) b2.textContent = S.kind === "intake" && b2.id === "sgn-cancel" ? "Cancel" : "Close"; } }, 3500);
    return;
  }
  sgnClose();
}
function sgnHint() {
  var h = sgnQ("#sgn-hint"); if (!h) return;
  h.innerHTML = SGN.tool ? "Click on the page where the <b>" + (SGN.tool === "date" ? "date" : SGN.tool) + "</b> goes. Esc to cancel." : "Pick <b>Initials</b>, <b>Date</b> or <b>Text</b>, then click where it goes. Drag to move.";
}
function sgnFit() {
  var w = sgnQ("#sgn-scroll").clientWidth - 40, p = SGN.pages[0];
  SGN.fit = p ? Math.max(0.4, Math.min(1.6, w / p.vp1.width)) : 1; SGN.scale = SGN.fit; sgnQ("#sgn-zl").textContent = "100%";
}
function sgnZoom(mul) {
  var S = SGN; S.scale = Math.max(S.fit * 0.5, Math.min(S.fit * 2.5, S.scale * mul)); sgnQ("#sgn-zl").textContent = Math.round(S.scale / S.fit * 100) + "%"; sgnPages();
}
function sgnPages() {
  var S = SGN, sc = sgnQ("#sgn-scroll"); sc.innerHTML = ""; S.renderTok = (S.renderTok || 0) + 1; var tok = S.renderTok, r = Math.min(2, window.devicePixelRatio || 1), chain = Promise.resolve();
  S.pages.forEach(function (p, i) {
    var vp = p.pg.getViewport({ scale: S.scale }), box = document.createElement("div");
    box.className = "sgn-page"; box.style.width = vp.width + "px"; box.style.height = vp.height + "px";
    var cv = document.createElement("canvas"); cv.width = Math.floor(vp.width * r); cv.height = Math.floor(vp.height * r); cv.style.width = vp.width + "px"; cv.style.height = vp.height + "px";
    var ov = document.createElement("div"); ov.className = "sgn-ov"; ov.dataset.page = i;
    box.appendChild(cv); box.appendChild(ov); sc.appendChild(box);
    // Page one paints first and the rest follow, so the window is usable at once.
    chain = chain.then(function () {
      if (!SGN || S.renderTok !== tok) return;
      return p.pg.render({ canvasContext: cv.getContext("2d"), viewport: p.pg.getViewport({ scale: S.scale * r }) }).promise.catch(function () { /* a page that won't draw stays blank */ });
    });
  });
  S.stamps.forEach(sgnDraw);
}
function sgnDraw(st) {
  var S = SGN, ov = S.el.querySelector('.sgn-ov[data-page="' + st.page + '"]'); if (!ov) return;
  var el = S.el.querySelector('.sgn-st[data-id="' + st.id + '"]'); if (el) el.remove();
  el = document.createElement("div"); el.className = "sgn-st" + (S.sel === st.id ? " sel" : ""); el.dataset.id = st.id;
  el.style.left = st.x * S.scale + "px"; el.style.top = st.y * S.scale + "px";
  if (st.type === "img") el.innerHTML = '<img alt="" src="' + st.dataUrl + '" style="width:' + st.w * S.scale + "px;height:" + st.h * S.scale + 'px">';
  else { el.style.fontSize = st.size * S.scale + "px"; var tx = document.createElement("span"); tx.className = "t"; tx.dataset.ph = "Type here"; tx.textContent = st.text; el.appendChild(tx); if (st.box) el.classList.add("box"); }
  var x = document.createElement("span"); x.className = "x"; x.textContent = "×"; x.title = "Remove"; el.appendChild(x);
  ov.appendChild(el);
}
function sgnSelect(id) { SGN.sel = id; [].forEach.call(SGN.el.querySelectorAll(".sgn-st"), function (e) { e.classList.toggle("sel", +e.dataset.id === id); }); }
function sgnArm(tool) {
  var S = SGN; S.tool = S.tool === tool ? null : tool; sgnGhostOff();
  [].forEach.call(S.el.querySelectorAll("[data-sgntool]"), function (b) { b.classList.toggle("active", b.dataset.sgntool === S.tool); });
  S.el.classList.toggle("arm", !!S.tool); sgnHint();
}
/* A faint preview of the initials / date / text box follows the pointer over the page, so you see where it will land before you click. */
function sgnGhostOff() { var S = SGN; if (S && S.ghost) { S.ghost.remove(); S.ghost = null; } }
function sgnGhost(e) {
  var S = SGN; if (!S || !S.tool || e.buttons) return;
  var ov = e.target.closest && e.target.closest(".sgn-ov");
  if (!ov || e.target.closest(".sgn-st")) { sgnGhostOff(); return; }
  var r = ov.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top, g = S.ghost;
  if (!g || g.parentNode !== ov || g.dataset.tool !== S.tool) {
    sgnGhostOff(); g = document.createElement("div"); g.className = "sgn-ghost"; g.dataset.tool = S.tool; ov.appendChild(g); S.ghost = g;
    if (S.tool === "initials") {
      var ini = sgnInitials();
      if (ini) { var w = 70, h = Math.round(70 * ini.h / ini.w); g.dataset.w = w; g.dataset.h = h; g.innerHTML = '<img alt="" src="' + ini.url + '" style="width:' + w * S.scale + "px;height:" + h * S.scale + 'px">'; }
      else g.textContent = "Set up your initials first";
    } else if (S.tool === "date") { g.style.fontSize = S.fontSize * S.scale + "px"; g.textContent = sgnToday(); }
    else { g.classList.add("box"); g.style.fontSize = S.fontSize * S.scale + "px"; g.textContent = "Type here"; }
  }
  var gw = +g.dataset.w || 0, gh = +g.dataset.h || 0;
  g.style.left = (gw ? x - gw * S.scale / 2 : x - 2 * S.scale) + "px"; g.style.top = (gh ? y - gh * S.scale / 2 : y - 7 * S.scale) + "px";
}
function sgnChanged() { SGN.discard = false; clearTimeout(SGN.timer); SGN.signedBytes = null; sgnChip(); SGN.timer = setTimeout(sgnRebuild, 900); }
function sgnPlace(pageIdx, cssX, cssY, keep) {
  var S = SGN, id = S.nextId++, st;
  if (S.tool === "initials") {
    var ini = sgnInitials(); if (!ini) { sgnArm(null); sgnSetup(); return; }
    var w = 70, h = Math.round(70 * ini.h / ini.w);
    st = { id: id, page: pageIdx, type: "img", dataUrl: ini.url, w: w, h: h, x: cssX / S.scale - w / 2, y: cssY / S.scale - h / 2 };
  } else st = { id: id, page: pageIdx, type: "text", text: S.tool === "date" ? sgnToday() : "", box: S.tool === "text", size: S.fontSize, x: cssX / S.scale - 2, y: cssY / S.scale - 7 };
  S.stamps.push(st); sgnDraw(st); sgnSelect(id);
  if (!keep) sgnArm(S.tool);
  if (st.type === "text" && st.box) { setTimeout(function () { if (SGN === S) sgnEditText(id); }, 0); return; }   // a new text box waits for typing; the copy is rebuilt when it is filled in
  sgnChanged();
}
function sgnRemove(id) {
  var S = SGN; S.stamps = S.stamps.filter(function (s) { return s.id !== id; }); var el = S.el.querySelector('.sgn-st[data-id="' + id + '"]'); if (el) el.remove();
  if (S.sel === id) S.sel = null; sgnChanged();
}
// Type straight onto the page: a text box with a caret and a faint placeholder. Enter starts a new line in a text box (Esc, Ctrl+Enter or a click elsewhere finishes it);
// a date finishes on Enter. An empty box is dropped.
function sgnEditText(id) {
  var S = SGN, el = S.el.querySelector('.sgn-st[data-id="' + id + '"]'), st = S.stamps.filter(function (s) { return s.id === id; })[0]; if (!el || !st || st.type !== "text") return;
  var t = el.querySelector(".t"); if (!t) return;
  t.contentEditable = "plaintext-only"; if (t.contentEditable !== "plaintext-only") t.contentEditable = "true";
  el.classList.add("editing"); t.focus();
  var r = document.createRange(); r.selectNodeContents(t); var sel = getSelection(); sel.removeAllRanges(); sel.addRange(r);
  t.onblur = function () {
    t.contentEditable = "false"; el.classList.remove("editing");
    var v = String(t.innerText || "").replace(/\u00a0/g, " ").replace(/\s+$/, "");
    if (SGN !== S) return;
    if (!v.trim()) { sgnRemove(id); return; }
    st.text = v; sgnDraw(st); sgnChanged();
  };
  t.onkeydown = function (e) {
    if (e.key === "Escape" || (e.key === "Enter" && (!st.box || e.ctrlKey || e.metaKey))) { e.preventDefault(); t.blur(); }
    e.stopPropagation();
  };
}
function sgnPointer(e) {
  var S = SGN; if (!S) return;
  var st = e.target.closest(".sgn-st"), ov = e.target.closest(".sgn-ov");
  if (e.target.classList.contains("x")) { sgnRemove(+e.target.parentNode.dataset.id); return; }
  var tEl = st && st.querySelector(".t");
  if (st && !(tEl && tEl.isContentEditable)) {
    var id = +st.dataset.id, s = S.stamps.filter(function (x) { return x.id === id; })[0]; sgnSelect(id);
    var sx = e.clientX, sy = e.clientY, ox = s.x, oy = s.y, moved = false;
    var mv = function (ev) { moved = true; s.x = ox + (ev.clientX - sx) / S.scale; s.y = oy + (ev.clientY - sy) / S.scale; st.style.left = s.x * S.scale + "px"; st.style.top = s.y * S.scale + "px"; };
    var up = function () { document.removeEventListener("pointermove", mv); document.removeEventListener("pointerup", up); if (moved && SGN === S) sgnChanged(); };
    document.addEventListener("pointermove", mv); document.addEventListener("pointerup", up); e.preventDefault(); return;
  }
  if (ov && S.tool) { e.preventDefault(); var r = ov.getBoundingClientRect(); sgnPlace(+ov.dataset.page, e.clientX - r.left, e.clientY - r.top, e.shiftKey); return; }
  if (!st && ov) sgnSelect(null);
}
// A+ / A-: the selected text, and the size the next new text starts at.
function sgnFontStep(d) {
  var S = SGN; if (!S) return;
  var st = S.stamps.filter(function (x) { return x.id === S.sel && x.type === "text"; })[0];
  S.fontSize = Math.max(7, Math.min(48, (st ? st.size : S.fontSize) + d));
  if (st) { st.size = S.fontSize; sgnDraw(st); sgnSelect(st.id); sgnChanged(); }
}
function sgnClick(e) {
  var S = SGN; if (!S) return;
  var t = e.target.closest("button, .sgn-chip.ready, [data-sgnmode]"); if (!t) return;
  if (t.dataset.sgntool) { if (t.dataset.sgntool === "initials" && !sgnInitials()) { sgnSetup(); return; } sgnArm(t.dataset.sgntool); return; }
  switch (t.id) {
    case "sgn-close": case "sgn-cancel": sgnCancel(); break;
    case "sgn-setup": sgnSetup(); break;
    case "sgn-fsm": case "sgn-fsp": sgnFontStep(t.id === "sgn-fsp" ? 1 : -1); break;
    case "sgn-zin": sgnZoom(1.2); break;
    case "sgn-zout": sgnZoom(1 / 1.2); break;
    case "sgn-read": sgnReadAsRateCon(); break;
    case "sgn-go": sgnGo(); break;
    case "sgn-fill": sgnFill(); break;
    case "sgn-save": sgnSaveCopy(); break;
  }
  if (t.classList.contains("sgn-chip") && S.blobUrl) sgnSaveFile();
}
/* The signed copy as a file chip: drag it out to the desktop or an email (Chrome and Edge), or click it to save. */
function sgnFileName() { return "Signed " + String(SGN.name || "document").replace(/\.pdf$/i, "").replace(/[\\/:*?"<>|]+/g, "-") + ".pdf"; }
function sgnChip() {
  var S = SGN; if (!S) return; var box = sgnQ("#sgn-ft-chip"); if (!box) return;
  if (!S.stamps.length) { box.innerHTML = '<span class="sgn-chip off">' + icon("pdf") + '<span class="nm">Add initials or a date to make a signed copy</span></span>'; return; }
  if (!S.blobUrl || !S.signedBytes) { box.innerHTML = '<span class="sgn-chip off">' + icon("pdf") + '<span class="nm">Writing the signed copy…</span></span>'; return; }
  box.innerHTML = '<span class="sgn-chip ready" draggable="true" id="sgn-file" title="Drag it onto your desktop or into an email. Click to save.">' + icon("pdf") + '<span class="nm">' + esc(sgnFileName()) + "</span></span>";
  var c = box.querySelector("#sgn-file");
  c.addEventListener("dragstart", function (ev) {
    if (!SGN || !SGN.blobUrl) { ev.preventDefault(); return; }
    ev.dataTransfer.effectAllowed = "copy";
    ev.dataTransfer.setData("DownloadURL", "application/pdf:" + sgnFileName().replace(/:/g, "-") + ":" + SGN.blobUrl);
    ev.dataTransfer.setData("text/plain", sgnFileName());
  });
}
function sgnSaveFile() {
  var a = document.createElement("a"); a.href = SGN.blobUrl; a.download = sgnFileName(); document.body.appendChild(a); a.click(); a.remove(); toast("Saved " + sgnFileName());
}
function sgnRebuild() {
  var S = SGN; if (!S || !S.stamps.length) return;
  sgnBuild().then(function (bytes) {
    if (SGN !== S) return; if (S.blobUrl) URL.revokeObjectURL(S.blobUrl);
    S.signedBytes = bytes; S.blobUrl = URL.createObjectURL(new Blob([bytes], { type: "application/pdf" })); sgnChip();
  }, function (err) { if (SGN === S && err.message !== "superseded") { sgnQ("#sgn-ft-chip").innerHTML = '<span class="sgn-chip off">' + icon("pdf") + '<span class="nm">Couldn\'t write the PDF: ' + esc(err.message) + "</span></span>"; } });
}
function sgnWinAnsi(t) { return String(t).replace(/[^\x20-\x7e\xa0-\xff\n]/g, "?"); }
/* Writing the signed copy is the slow part (the whole PDF is read and written again), so it runs in a background worker and the page never freezes while
   you place or move initials. The positions go through the page's own transform first (on this side, where pdf.js knows the page), so a rotated scan
   still comes out upright and where it was placed. If a worker can't start, the same job runs here. */
var SGN_WRITER = "self.onmessage = async function (e) { var m = e.data; try { importScripts(m.lib); var doc = await PDFLib.PDFDocument.load(m.bytes);" +
  " var font = await doc.embedFont(PDFLib.StandardFonts.Helvetica), ink = PDFLib.rgb(0.043, 0.114, 0.361);" +
  " for (var i = 0; i < m.jobs.length; i++) { var j = m.jobs[i], page = doc.getPage(j.page);" +
  " if (j.type === 'img') { var img = await doc.embedPng(j.dataUrl); page.drawImage(img, { x: j.x, y: j.y, width: j.w, height: j.h, rotate: PDFLib.degrees(j.theta) }); }" +
  " else page.drawText(j.text, { x: j.x, y: j.y, size: j.size, font: font, color: ink, rotate: PDFLib.degrees(j.theta), lineHeight: j.size * 1.15 }); }" +
  " var out = await doc.save(); self.postMessage({ ok: true, bytes: out }, [out.buffer]); } catch (err) { self.postMessage({ ok: false, error: String((err && err.message) || err) }); } };";
function sgnJobs() {
  var S = SGN;
  return S.stamps.map(function (st) {
    var vp = S.pages[st.page].vp1, o = vp.convertToPdfPoint(st.x, st.y), rx = vp.convertToPdfPoint(st.x + 1, st.y), theta = Math.atan2(rx[1] - o[1], rx[0] - o[0]) * 180 / Math.PI;
    if (st.type === "img") { var org = vp.convertToPdfPoint(st.x, st.y + st.h); return { page: st.page, type: "img", dataUrl: st.dataUrl, x: org[0], y: org[1], w: st.w, h: st.h, theta: theta }; }
    var base = vp.convertToPdfPoint(st.x, st.y + st.size * 0.82);
    return { page: st.page, type: "text", text: sgnWinAnsi(st.text), x: base[0], y: base[1], size: st.size, theta: theta };
  });
}
function sgnBuild() {
  var S = SGN, jobs = sgnJobs();
  S.buildTok = (S.buildTok || 0) + 1; var tok = S.buildTok;
  if (S.worker) { S.worker.terminate(); S.worker = null; }        // a newer change makes the older write pointless
  var viaWorker = new Promise(function (ok, fail) {
    if (!window.Worker) { fail(new Error("no worker")); return; }
    var url = URL.createObjectURL(new Blob([SGN_WRITER], { type: "text/javascript" })), w;
    try { w = new Worker(url); } catch (e) { URL.revokeObjectURL(url); fail(e); return; }
    S.worker = w;
    w.onmessage = function (ev) { URL.revokeObjectURL(url); w.terminate(); if (S.worker === w) S.worker = null; if (ev.data && ev.data.ok) ok(ev.data.bytes); else fail(new Error((ev.data && ev.data.error) || "write failed")); };
    w.onerror = function (ev) { URL.revokeObjectURL(url); w.terminate(); if (S.worker === w) S.worker = null; fail(new Error((ev && ev.message) || "worker error")); };
    w.postMessage({ lib: new URL("vendor/pdf-lib.min.js", location.href).href, bytes: S.bytes.slice(), jobs: jobs });
  });
  return viaWorker.then(function (bytes) { return bytes; }, function (err) {
    if (SGN !== S || S.buildTok !== tok) return Promise.reject(new Error("superseded"));
    return sgnBuildHere(jobs);
  });
}
function sgnBuildHere(jobs) {
  var S = SGN;
  return loadVendor("pdflib").then(function () { return PDFLib.PDFDocument.load(S.bytes); }).then(function (doc) {
    return doc.embedFont(PDFLib.StandardFonts.Helvetica).then(function (font) {
      var ink = PDFLib.rgb(0.043, 0.114, 0.361);
      return jobs.reduce(function (chain, j) {
        return chain.then(function () {
          var page = doc.getPage(j.page);
          if (j.type === "img") return doc.embedPng(j.dataUrl).then(function (img) { page.drawImage(img, { x: j.x, y: j.y, width: j.w, height: j.h, rotate: PDFLib.degrees(j.theta) }); });
          page.drawText(j.text, { x: j.x, y: j.y, size: j.size, font: font, color: ink, rotate: PDFLib.degrees(j.theta), lineHeight: j.size * 1.15 });
        });
      }, Promise.resolve()).then(function () { return doc.save(); });
    });
  });
}
/* My initials: typed (rendered in a script font) or drawn. */
function sgnClosePop() { var p = sgnQ("#sgn-pop"); if (p) p.remove(); }
function sgnSetup() {
  sgnClosePop(); var cur = sgnInitials(), mode = "type", pop = document.createElement("div"); pop.className = "sgn-pop"; pop.id = "sgn-pop";
  pop.innerHTML = '<h4>My initials</h4><div class="tabs"><button class="btn sm active" data-m="type" type="button">Type</button><button class="btn sm" data-m="draw" type="button">Draw</button></div>' +
    '<div id="sgn-pm-type"><input id="sgn-ini-text" maxlength="4" placeholder="NL" value="' + esc(cur && cur.text || "") + '" autocomplete="off"></div>' +
    '<div id="sgn-pm-draw" hidden><canvas class="pad" id="sgn-pad" width="660" height="220"></canvas></div>' +
    '<div class="prev"><img id="sgn-ini-prev" alt="" ' + (cur ? 'src="' + cur.url + '"' : "hidden") + '></div>' +
    '<div class="acts"><button class="btn sm" id="sgn-ini-clear" type="button">Clear</button><button class="btn sm" id="sgn-ini-cancel" type="button">Cancel</button><button class="btn sm pri" id="sgn-ini-save" type="button">Save Initials</button></div>';
  (sgnQ(".sgn-win") || SGN.el).appendChild(pop);
  var pad = pop.querySelector("#sgn-pad"), pc = pad.getContext("2d"), made = null, drawn = false, down = false;
  pc.lineWidth = 5; pc.lineCap = "round"; pc.lineJoin = "round"; pc.strokeStyle = SGN_INK;
  function preview() {
    var cv = document.createElement("canvas"), t = pop.querySelector("#sgn-ini-text").value.trim(), res = null;
    if (mode === "type" && t) {
      cv.width = 800; cv.height = 300; var c = cv.getContext("2d"); c.fillStyle = SGN_INK;
      c.font = "italic 190px 'Snell Roundhand','Brush Script MT','Segoe Script','Lucida Handwriting',cursive"; c.textBaseline = "middle"; c.fillText(t, 20, 160); res = sgnTrim(cv); if (res) res.text = t;
    } else if (mode === "draw" && drawn) res = sgnTrim(pad);
    made = res; var im = pop.querySelector("#sgn-ini-prev"); if (res) { im.src = res.url; im.hidden = false; } else im.hidden = true;
  }
  pop.addEventListener("click", function (e) {
    var b = e.target.closest("[data-m]"); if (!b) return; mode = b.dataset.m;
    [].forEach.call(pop.querySelectorAll("[data-m]"), function (x) { x.classList.toggle("active", x === b); });
    pop.querySelector("#sgn-pm-type").hidden = mode !== "type"; pop.querySelector("#sgn-pm-draw").hidden = mode !== "draw"; preview();
  });
  pop.querySelector("#sgn-ini-text").oninput = preview;
  function pt(e) { var r = pad.getBoundingClientRect(); return [(e.clientX - r.left) * pad.width / r.width, (e.clientY - r.top) * pad.height / r.height]; }
  pad.onpointerdown = function (e) { down = true; try { pad.setPointerCapture(e.pointerId); } catch (x) { /* synthetic pointer */ } var p = pt(e); pc.beginPath(); pc.moveTo(p[0], p[1]); pc.lineTo(p[0] + 0.1, p[1]); pc.stroke(); drawn = true; };
  pad.onpointermove = function (e) { if (!down) return; var p = pt(e); pc.lineTo(p[0], p[1]); pc.stroke(); };
  pad.onpointerup = function () { down = false; preview(); };
  pop.querySelector("#sgn-ini-clear").onclick = function () { pc.clearRect(0, 0, pad.width, pad.height); drawn = false; pop.querySelector("#sgn-ini-text").value = ""; preview(); };
  pop.querySelector("#sgn-ini-cancel").onclick = sgnClosePop;
  pop.querySelector("#sgn-ini-save").onclick = function () { preview(); if (!made) { toast("Type or draw your initials first.", true); return; } sgnSaveInitials(made); sgnClosePop(); toast("Initials saved on this computer."); };
  preview(); var f = pop.querySelector("#sgn-ini-text"); if (f) f.focus();
}
/* Reading the rate con (OCR when it is a scan), keeping where each word sits so a box on the right can light up its spot on the left. */
function sgnRead() {
  var S = SGN; if (!S || S.reading) return Promise.resolve(); S.reading = true;
  return Promise.all(S.pages.map(function (p) { return p.pg.getTextContent(); })).then(function (tcs) {
    var text = tcs.map(function (tc) { return tc.items.map(function (i) { return i.str; }).join(" "); }).join("\n");
    if (text.replace(/\s/g, "").length >= 40) {
      S.words = tcs.map(function (tc, pi) {
        var vp = S.pages[pi].vp1;
        return tc.items.filter(function (i) { return i.str && i.str.trim(); }).map(function (i) { var tx = pdfjsLib.Util.transform(vp.transform, i.transform), h = Math.abs(tx[3]) || i.height; return { str: i.str, x: tx[4], y: tx[5] - h, w: i.width, h: h }; });
      });
      return text;
    }
    S.scanned = true;
    return getOcrWorker().then(function (w) {
      var all = "", chain = Promise.resolve();
      S.pages.slice(0, 3).forEach(function (p, pi) {
        chain = chain.then(function () {
          if (SGN !== S) return;
          var vp = p.pg.getViewport({ scale: 2.5 }), cv = document.createElement("canvas"); cv.width = vp.width; cv.height = vp.height;
          return p.pg.render({ canvasContext: cv.getContext("2d"), viewport: vp }).promise.then(function () { return w.recognize(cv); }).then(function (r) {
            all += "\n" + (r.data.text || "");
            S.words[pi] = (r.data.words || []).filter(function (x) { return x.text && x.text.trim(); }).map(function (x) { return { str: x.text, x: x.bbox.x0 / 2.5, y: x.bbox.y0 / 2.5, w: (x.bbox.x1 - x.bbox.x0) / 2.5, h: (x.bbox.y1 - x.bbox.y0) / 2.5 }; });
          });
        });
      });
      return chain.then(function () { return all; });
    });
  }).then(function (text) {
    if (SGN !== S) return;
    S.thin = String(text || "").replace(/\s/g, "").length < 40;
    S.reading = false; S.readDone = true; sgnShowForm(parseRateCon(text || "", S.name));
  }, function () { if (SGN === S) { S.reading = false; S.readDone = true; sgnShowForm(parseRateCon("", S.name)); } });
}
function sgnReadAsRateCon() {
  var S = SGN; if (!S) return; var side = sgnQ("#sgn-form");
  side.innerHTML = '<p class="note"><span class="spin" style="display:inline-block;vertical-align:-2px;margin-right:6px"></span>Reading it as a rate con…</p>'; S.asRc = true; sgnRead();
}
function sgnShowForm(p) {
  var S = SGN; if (!S) return; S.parsed = p;
  var ex = S.kind === "doc" ? order(S.oid) : afFindExisting(p), side = sgnQ("#sgn-form"); S.existing = ex;
  var note = S.kind === "doc" ? '<p class="note">This is what was read from this rate con. <b>Fill In Blank Boxes</b> puts it on the order; nothing already on the order is changed.</p>' :
    ex ? '<div class="note-bar" style="margin:0 0 10px">This matches order <b>' + esc(ex.rexius_order_no || ex.broker_load_no || "") + "</b>. Only its blank boxes will be filled in; nothing already on it is changed.</div>" :
    '<p class="note">Read from the rate con on the left. Check every box and fix anything (click a box and its spot on the PDF lights up); add your initials and date if needed. Nothing is saved until you create the order.</p>';
  side.innerHTML = note + '<div class="af-review">' + afFormHtml(p) + "</div>";
  S.form = afFormBind(side, p); sgnFooter();
}
function sgnFocus(e) {
  var S = SGN, i = e.target.closest && e.target.closest("[data-afr]"); if (!S || !i) return;
  [].forEach.call(S.el.querySelectorAll(".sgn-hit"), function (h) { h.remove(); });
  var spot = sgnFind(i.value); if (!spot) return;
  var d = document.createElement("div"); d.className = "sgn-hit"; d.style.left = (spot.x - 3) * S.scale + "px"; d.style.top = (spot.y - 3) * S.scale + "px"; d.style.width = (spot.w + 6) * S.scale + "px"; d.style.height = (spot.h + 6) * S.scale + "px";
  var ov = S.el.querySelector('.sgn-ov[data-page="' + spot.page + '"]'); if (!ov) return; ov.appendChild(d); d.scrollIntoView({ block: "center", behavior: "smooth" });
}
function sgnFind(value) {
  var S = SGN, needle = String(value || "").toLowerCase().replace(/[$,\s]/g, "");
  if (needle.length < 3) return null;
  for (var pi = 0; pi < (S.words || []).length; pi++) {
    var ws = S.words[pi] || [];
    for (var a = 0; a < ws.length; a++) {
      var acc = "", first = ws[a].str.toLowerCase().replace(/[$,\s]/g, "").length;
      for (var b = a; b < Math.min(ws.length, a + 8); b++) {
        acc += ws[b].str.toLowerCase().replace(/[$,\s]/g, "");
        var at = acc.indexOf(needle);
        if (at >= 0 && at < first) {                       // the match must start inside the first word, so no stray words come along
          var sel = ws.slice(a, b + 1), x0 = Math.min.apply(null, sel.map(function (q) { return q.x; })), y0 = Math.min.apply(null, sel.map(function (q) { return q.y; })),
            x1 = Math.max.apply(null, sel.map(function (q) { return q.x + q.w; })), y1 = Math.max.apply(null, sel.map(function (q) { return q.y + q.h; }));
          return { page: pi, x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
        }
        if (acc.length > needle.length + 40) break;
      }
    }
  }
  return null;
}
/* Footer: what the buttons are depends on how the window was opened. */
function sgnFooter() {
  var S = SGN; if (!S) return; var box = sgnQ("#sgn-ft-btns"); if (!box) return;
  var keep = '';
  if (S.kind === "intake") {
    box.innerHTML = '<label class="keep"><input type="checkbox" id="sgn-keep" ' + (S.keep ? "checked" : "") + '> Keep the signed copy on the order</label>' +
      '<div class="row"><button class="btn" id="sgn-cancel" type="button">Cancel</button><span style="flex:1"></span><button class="btn pri" id="sgn-go" type="button"' + (S.readDone ? "" : " disabled") + ">" + (S.existing ? "Fill In Order" : "Create Order") + "</button></div>";
    var k = box.querySelector("#sgn-keep"); if (k) k.onchange = function () { S.keep = k.checked; };
    return;
  }
  var rc = !!S.parsed;
  box.innerHTML = '<div class="row"><span style="flex:1"></span>' +
    '<button class="btn' + (rc ? "" : " pri") + '" id="sgn-save" type="button" title="Adds the signed copy to this order\'s documents (the original stays)">Save Copy On Order</button>' +
    (rc ? '<button class="btn pri" id="sgn-fill" type="button">Fill In Blank Boxes</button>' : "") + "</div>";
}
// Intake: hand back the edited boxes and (if wanted) the signed copy; the caller creates the order and attaches the files.
function sgnGo() {
  var S = SGN; if (!S || !S.form || !S.readDone) return;
  var p2 = S.form.collect();
  var wantSigned = S.keep && S.stamps.length;
  var finish = function (bytes) { var res = { p: p2, signed: bytes || null, signedName: sgnFileName(), scanned: !!S.thin }; S.done = true; sgnClose(); S.resolve(res); };
  if (!wantSigned) { finish(null); return; }
  (S.signedBytes ? Promise.resolve(S.signedBytes) : sgnBuild()).then(finish, function (err) { toast("Couldn't write the signed PDF: " + err.message, true); });
}
function sgnFill() {
  var S = SGN; if (!S || !S.form) return; var o = order(S.oid); if (!o) { toast("That order is gone.", true); return; }
  var p2 = S.form.collect(), oid = S.oid;
  busyStart("Filling in the order…");
  afApply(o, p2).then(reload).then(function () { busyEnd(); sgnClose(); openOrder(oid); toast("Blank boxes filled in from the rate con."); })
    .catch(function (e) { busyEnd(); toast(e.message, true); });
}
function sgnSaveCopy() {
  var S = SGN; if (!S) return;
  if (!S.stamps.length) { toast("Add your initials or a date first.", true); return; }
  var oid = S.oid, d = S.doc, name = sgnFileName();
  (S.signedBytes ? Promise.resolve(S.signedBytes) : sgnBuild()).then(function (bytes) {
    busyStart("Saving the signed copy…");
    return api("document", { order_id: oid, doc_type: d.doc_type, filename: name, b64: b64FromBytes(bytes), extracted_fields: { signed: true, of_name: d.original_filename || "" }, matched_by: "manual" });
  }).then(reload).then(function () { busyEnd(); sgnClose(); openOrder(oid); toast("Signed copy saved on the order."); })
    .catch(function (e) { busyEnd(); toast(e.message || "Couldn't save the signed copy.", true); });
}
/* A document already on an order, opened to read or sign. */
function signDocument(docId) {
  var d = (DB.documents || []).filter(function (x) { return x.id === docId; })[0]; if (!d) return;
  if (!/\.pdf$/i.test(d.original_filename || "")) { toast("Only PDFs can be signed here.", true); return; }
  busyStart("Opening the document…");
  var ready = DOCBLOB[d.storage_path];
  (ready ? fetch(ready) : fetchStoredFile(d.storage_path)).then(function (r) { return r.arrayBuffer(); }).then(function (buf) {
    busyEnd(); return sgnOpen({ kind: "doc", bytes: new Uint8Array(buf), name: d.original_filename, oid: DRAWER_OID || d.order_id, doc: d });
  }).catch(function (e) { busyEnd(); toast("Couldn't open it: " + e.message, true); });
}
/* The file chip on each document: the PDF icon and its title. Drag it onto the desktop or into an email (Chrome and Edge), or click it to view it. The
   file is fetched ahead of time (it has to be on hand the moment a drag starts). */
var DOCBLOB = {};
// One line in an order's Documents list: the file chip (drag it out, or click to view it), then Sign (it is also the viewer; View only for a file that isn't a PDF),
// Show To Driver, Download and Delete. No type label.
function docRowHtml(d) {
  var nm = d.original_filename || "", pdf = /\.pdf$/i.test(nm), real = !!(d.order_id && !d.proto);
  return '<div class="docrow">' + docChipHtml(d) +
    (pdf ? '<button class="btn sm" data-signdoc="' + esc(d.id) + '" type="button" title="Open it in a window to read it, add initials, a date or text, or read it as a rate con">Sign</button>'
      : '<button class="btn sm" data-viewpath="' + esc(d.storage_path) + '" data-viewname="' + esc(nm) + '">View</button>') +
    (real && pdf ? '<label class="tgl" title="' + (docDriverOn(d) ? "Drivers can open this from the load once the schedule is published." : "Let the driver open this from the load on their tab. Publish Schedule sends it.") + '">' +
      '<input type="checkbox" data-docdriver="' + esc(d.id) + '"' + (docDriverOn(d) ? " checked" : "") + '><span class="tgl-ui"></span><span class="tgl-t">Show To Driver</span></label>' : "") +
    '<button class="btn sm" type="button" data-filepath="' + esc(d.storage_path) + '" data-filename="' + esc(nm) + '" data-filemode="download" title="Save a copy of the file">Download</button>' +
    (real ? '<button class="btn del sm" type="button" data-docdel="' + esc(d.id) + '">Delete</button>' : "") + "</div>";
}
// Delete a document from the order: asks first; the file is removed too.
document.addEventListener("click", function (e) {
  var b = e.target.closest && e.target.closest("[data-docdel]"); if (!b) return;
  var id = b.getAttribute("data-docdel"), d = (DB.documents || []).filter(function (x) { return x.id === id; })[0]; if (!d) return;
  confirmModal('Delete "' + (d.original_filename || "this file") + '" from the order? The file is removed and this can\'t be undone.', function () {
    var oid = DRAWER_OID;
    api("document/delete", { id: id }).then(function () { return reload(); }).then(function () {
      if (oid && DRAWER_OID === oid) openOrder(oid);
      toast("Document deleted");
    }).catch(function (err) { toast(err.message, true); });
  }, "Delete Document");
});
document.addEventListener("click", function (e) { var b = e.target.closest && e.target.closest("[data-signdoc]"); if (b) signDocument(b.getAttribute("data-signdoc")); });
// Clicking a document's chip views it: an order's own PDF opens in the sign / edit window, anything else (another file type, a
// driver's scan) in the viewer. It never downloads; that's the Download button.
function docChipOpen(c) {
  var path = c.getAttribute("data-docchip"), name = c.getAttribute("data-filename") || "", id = c.getAttribute("data-docopen");
  var d = id ? (DB.documents || []).filter(function (x) { return x.id === id; })[0] : null;
  if (d && /\.pdf$/i.test(d.original_filename || "")) signDocument(d.id); else openViewer(path, name);
}
document.addEventListener("click", function (e) { var c = e.target.closest && e.target.closest("[data-docchip]"); if (c) { e.preventDefault(); docChipOpen(c); } });
document.addEventListener("keydown", function (e) {
  if (e.key !== "Enter" && e.key !== " ") return;
  var c = e.target.closest && e.target.closest("[data-docchip]"); if (c) { e.preventDefault(); docChipOpen(c); }
});
function docDriverOn(d) { return !!(d && d.extracted_fields && d.extracted_fields.driver_visible === true); }
/* "Show To Driver" is a switch. The flag is kept in the document's own extracted_fields. The order's load chip gets a "Not Published" badge until Publish Schedule
   sends it (the publish counter and the chip repaint at once, without waiting for the next history check). */
function docPaperDirty(oid) { if (!oid) return; PUB.dirty[oid] = Date.now(); pubRefresh(true); pubRepaintChips([oid]); }
document.addEventListener("click", function (e) {
  var b = e.target.closest && e.target.closest("[data-docdriver]"); if (!b) return;
  var id = b.getAttribute("data-docdriver"), d = (DB.documents || []).filter(function (x) { return x.id === id; })[0];
  if (!d || b.disabled) { if (b) e.preventDefault(); return; }
  var ef = Object.assign({}, d.extracted_fields || {}), on = !!b.checked;
  if (on) ef.driver_visible = true; else delete ef.driver_visible;
  b.disabled = true;
  api("document/driver-visible", { id: id, extracted_fields: ef }).then(function () { return reload(); }).then(function () {
    docPaperDirty(d.order_id);
    toast(on ? "Paperwork is on for the driver. Publish Schedule to send it." : "Paperwork is off for the driver. Publish Schedule to update them.");
    histPush(on ? "show document to driver" : "hide document from driver",
      function () { return api("document/driver-visible", { id: id, extracted_fields: d.extracted_fields || {} }).then(reload).then(function () { docPaperDirty(d.order_id); }); },
      function () { return api("document/driver-visible", { id: id, extracted_fields: ef }).then(reload).then(function () { docPaperDirty(d.order_id); }); });
  }).catch(function (err) { b.checked = !on; b.disabled = false; toast(err.message, true); });
});
function docChipHtml(d) {
  var path = d.storage_path, ready = !!DOCBLOB[path], nm = d.original_filename || "(file)";
  // A click opens it here (a PDF in the sign / edit window, anything else in the viewer); Download is its own button.
  return '<span class="pdfchip' + (ready ? "" : " wait") + '" draggable="true" role="button" tabindex="0" data-docchip="' + esc(path) + '" data-docopen="' + esc(d.id || "") + '" data-filename="' + esc(nm) + '" ' +
    'title="Click to view it. Drag it onto your desktop or into an email.">' + icon("pdf") + '<span class="nm">' + esc(nm) + "</span></span>";
}
function docMime(name) { var x = String(name || "").split(".").pop().toLowerCase(); return ({ pdf: "application/pdf", png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", gif: "image/gif", webp: "image/webp", txt: "text/plain", csv: "text/csv" })[x] || "application/octet-stream"; }
function docPrefetch(path) {
  if (DOCBLOB[path]) return Promise.resolve(DOCBLOB[path]);
  if (!path || DOCBLOB[path] === 0) return Promise.resolve(null);
  DOCBLOB[path] = 0;
  return fetchStoredFile(path).then(function (r) { return r.blob(); }).then(function (b) {
    DOCBLOB[path] = URL.createObjectURL(new Blob([b], { type: docMime(path) }));
    [].forEach.call(document.querySelectorAll('[data-docchip]'), function (c) { if (c.getAttribute("data-docchip") === path) c.classList.remove("wait"); });
    return DOCBLOB[path];
  }, function () { delete DOCBLOB[path]; return null; });
}
// The PDF libraries are not part of the page load; they start loading in the background once an order with a PDF is open, so Sign opens at once.
var SGN_WARM = false;
function sgnWarm() {
  if (SGN_WARM) return; SGN_WARM = true;
  setTimeout(function () { loadVendor("pdfjs").then(function () { return loadVendor("pdflib"); }).catch(function () { SGN_WARM = false; }); }, 600);
}
function docPrefetchAll() {
  [].forEach.call(document.querySelectorAll("[data-docchip]"), function (c) { docPrefetch(c.getAttribute("data-docchip")); });
  if (document.querySelector("[data-signdoc]")) sgnWarm();
}
document.addEventListener("dragstart", function (e) {
  var c = e.target.closest && e.target.closest("[data-docchip]"); if (!c) return;
  var path = c.getAttribute("data-docchip"), url = DOCBLOB[path], name = (c.getAttribute("data-filename") || "document.pdf").replace(/:/g, "-");
  if (!url) { e.preventDefault(); docPrefetch(path); toast("Getting the file ready. Try again in a second.", false); return; }
  e.dataTransfer.effectAllowed = "copy";
  e.dataTransfer.setData("DownloadURL", docMime(name) + ":" + name + ":" + url);
  e.dataTransfer.setData("text/plain", name);
}, false);
document.addEventListener("pointerenter", function (e) { var c = e.target.closest && e.target.closest("[data-docchip]"); if (c) docPrefetch(c.getAttribute("data-docchip")); }, true);
function ingestRateCon(file) {
  var b64 = null, bytes = null;
  return file.arrayBuffer().then(function (buf) {
    bytes = new Uint8Array(buf); b64 = b64FromBytes(bytes);
    // The PDF opens beside the boxes (reading it, with OCR for a scan, happens inside the window); nothing is created until Create Order.
    return sgnOpen({ kind: "intake", bytes: bytes, name: file.name });
  }).then(function (res) {
    if (!res) return null;                              // cancelled: nothing was created
    var p2 = res.p;
    busyStart("Saving order…");
    return ingestParsed(p2, file.name).then(function (r) {
      return api("document", {
        order_id: r.o.id, doc_type: "rate_con", filename: file.name, b64: b64,
        extracted_fields: p2, matched_by: res.scanned ? "filename" : "document_text"
      }).then(function () {
        if (!res.signed) return null;
        return api("document", { order_id: r.o.id, doc_type: "rate_con", filename: res.signedName, b64: b64FromBytes(res.signed),
          extracted_fields: { signed: true, of_name: file.name }, matched_by: "manual" });
      }).then(function () { return { o: r.o, p: p2, n: r.n, scanned: res.scanned, signed: !!res.signed }; });
    });
  }).then(function (r) {
    if (!r) { busyEnd(); return; }
    return reload().then(function () {
      busyEnd();
      openOrder(r.o.id);
      if (r.o._match && r.o._match !== "created") {
        toast("Filled in order " + (r.o.rexius_order_no || r.o.broker_load_no || "") + " — rate con attached" + (r.signed ? " with your signed copy." : "."));
      } else {
        toast(r.scanned ? "Order created. The scan had little text, so check the boxes." : "Order created from the rate con" + (r.signed ? ", signed copy attached." : "."));
      }
    });
  }).catch(function (e) { busyEnd(); toast("Rate con failed: " + e.message, true); });
}
/* A spinner with a label in the header while something slow runs, so a long read never looks like it silently failed. */
function busyStart(label) {
  var b = $("#busy");
  if (!b) { var r = $(".hdr-right"); if (!r) return; b = document.createElement("span"); b.id = "busy"; b.className = "busy"; r.insertBefore(b, r.firstChild); }
  b.innerHTML = '<span class="spin" aria-hidden="true"></span><span class="busy-t">' + esc(label) + "</span>";
  b.setAttribute("role", "status"); b.style.display = "";
}
function busyEnd() { var b = $("#busy"); if (b) b.style.display = "none"; }
// Create (or match) the order for a parsed rate con / pasted load info, then fill what it can.
function ingestParsed(p, filename) {
  return api("order/ingest", {
    kind: "external", broker_name: p.broker, broker_load_no: p.load_no,
    rexius_order_no: p.solomon, po_number: p.po, filename: filename || ""
  }).then(function (o) { return afApply(o, p).then(function (r) { r.o._match = o._match; return r; }); });
}

/* ── New Order (header button) ──────────────────────────────────────────────────────────────────────
   Pick the kind, then it starts that kind's own process: External from a rate con (file or pasted text) or a blank
   order; Bag Order by its order number (opens the order if the number is already there, adds it if not); Internal
   Freight adds a new transfer. */
function bagNumberRegex() {
  var pattern = orderNumberSettings().internal_pattern || "07-{MM}{YY}-{####}";
  var esc2 = pattern.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  esc2 = esc2.replace(/\\\{MM\\\}/gi, "\\d{2}").replace(/\\\{YYYY\\\}/gi, "\\d{4}").replace(/\\\{YY\\\}/gi, "\\d{2}").replace(/\\\{(#+)\\\}/g, function (m, h) { return "\\d{" + h.length + "}"; });
  try { return new RegExp("^" + esc2 + "$", "i"); } catch (e) { return /^07-\d{4}-\d{4}$/; }
}
// "07-1026-0123", "07 1026 0123" and "0710260123" all mean the same number.
function normalizeBagNumber(raw) {
  var t = String(raw || "").trim().toUpperCase().replace(/\s+/g, "-").replace(/[–—_]/g, "-");
  return fmtOrderNo(t, "internal");
}
/* placeKey: a Scheduler cell (right-click > New order). The first order made from this window goes straight into that cell
   instead of Staging (reload() places it). From the header button there is no cell. */
var PLACE_INTO = null;   // { key, at }
// Cancel (any of its windows) or closing the side window forgets the cell, so a later order never lands there by surprise.
document.addEventListener("click", function (e) { if (PLACE_INTO && e.target.closest && e.target.closest("#modal-cancel,#afr-cancel,#dw-close")) PLACE_INTO = null; }, true);
function newOrderModal(placeKey) {
  PLACE_INTO = placeKey ? { key: placeKey, at: Date.now() } : null;
  var where = "";
  if (placeKey) {
    var pk = placeKey.split("|"), pt = DB.trucks.filter(function (x) { return x.id === pk[0]; })[0];
    where = '<p style="font-size:var(--fs-label);color:var(--ink-3);margin:0 0 10px">It goes in ' + esc(pt ? (dFirst(pt.driver_name) || "Truck " + pt.number) + "'s" : "the") +
      " cell on " + esc(prettyDate(pk[1])) + " once it's made.</p>";
  }
  openModal('<div class="modal-hd"><h2>New Order</h2></div><div class="modal-body">' + where + '<div class="no-grid">' +
    '<button class="no-pick" id="no-ext" type="button"><b>External Order</b><span>From a rate con, pasted text, or blank</span></button>' +
    '<button class="no-pick" id="no-bag" type="button"><b>Bag Order</b><span>Open it by order number, or add it</span></button>' +
    '<button class="no-pick" id="no-xfer" type="button"><b>Internal Freight</b><span>A one-off transfer to a department</span></button>' +
    '</div></div><div class="modal-ft"><button class="btn" id="modal-cancel">Cancel</button></div>');
}
function newExternalModal() {
  openModal('<div class="modal-hd"><h2>New External Order</h2></div><div class="modal-body"><div class="no-grid">' +
    '<button class="no-pick no-drop" id="no-ext-upload" type="button"><b>Upload a Rate Con</b><span>Drag the PDF here (from Outlook or a folder), or click to choose it</span></button>' +
    '<button class="no-pick" id="no-ext-paste" type="button"><b>Paste Text</b><span>An email or any text with the load</span></button>' +
    '<button class="no-pick" id="no-ext-blank" type="button"><b>Blank Order</b><span>Start empty and fill it in</span></button>' +
    '</div></div><div class="modal-ft"><button class="btn" id="no-back" type="button">Back</button><button class="btn" id="modal-cancel">Cancel</button></div>');
}
/* New Order -> External Order: "Upload a Rate Con" is a drop box. Drag a PDF onto it (an Outlook attachment, a file from a
   folder) and it's read at once; the file chooser only opens when you click the box. */
document.addEventListener("dragover", function (e) {
  var z = e.target.closest && e.target.closest("#no-ext-upload"); if (!z) return;
  e.preventDefault(); e.stopPropagation(); if (e.dataTransfer) e.dataTransfer.dropEffect = "copy"; z.classList.add("over");
}, true);
document.addEventListener("dragleave", function (e) {
  var z = e.target.closest && e.target.closest("#no-ext-upload"); if (z && !z.contains(e.relatedTarget)) z.classList.remove("over");
}, true);
document.addEventListener("drop", function (e) {
  var z = e.target.closest && e.target.closest("#no-ext-upload"); if (!z) return;
  e.preventDefault(); e.stopPropagation(); z.classList.remove("over");
  var files = [].slice.call((e.dataTransfer && e.dataTransfer.files) || []);
  var pdf = files.filter(function (f) { return f.type === "application/pdf" || /\.pdf$/i.test(f.name || ""); })[0];
  if (pdf) { closeModal(); ingestRateCon(pdf); return; }
  toast(files.length ? "That isn't a PDF. Drop the rate con PDF." :
    "Nothing came through. If Outlook won't drag it here, save the attachment first and drag it from the folder.", true);
}, true);
function newBagPanel() {
  closeModal(); DRAWER_OID = null;
  setDrawerHtml('<div class="dw-hd"><div style="flex:1"><h2 id="dw-title">New Bag Order</h2><div class="sub">Enter the order number</div></div>' +
    '<button class="btn" id="dw-close">Close</button></div><div class="dw-body"><div><div class="sec-h">Order</div><div class="fields">' +
    '<label>Order #</label><input id="no-bag-num" type="text" autocomplete="off" placeholder="' +
      esc(formatOrderNumber(orderNumberSettings().internal_pattern, TODAY.slice(5, 7), String(YEAR), 1)) + '"></div></div>' +
    '<p style="font-size:var(--fs-label);color:var(--ink-3)">The next free number is filled in; type over it for a number you already have. If the number is already on a bag order, that order opens so you can fill it in. If not, it is added.</p>' +
    '<div><button class="btn pri" id="no-bag-go" type="button">Open Or Add</button></div></div>');
  $("#drawer").classList.add("on"); $("#scrim").classList.add("on"); $("#drawer").setAttribute("aria-hidden", "false");
  var mm = TODAY.slice(5, 7), nx = formatOrderNumber(orderNumberSettings().internal_pattern || "07-{MM}{YY}-{####}", mm, String(YEAR), nextInternalOrderStart(mm, String(YEAR)));
  var bi = $("#no-bag-num"); if (bi) bi.value = nx;
  setTimeout(function () { var i = $("#no-bag-num"); if (i) { i.focus(); i.select(); } }, 60);
}
function newBagGo() {
  var inp = $("#no-bag-num"), num = normalizeBagNumber(inp ? inp.value : "");
  if (!num) { toast("Enter the order number", true); return; }
  var have = orders().filter(function (o) { return String(o.rexius_order_no || "").toUpperCase() === num; })[0];
  if (have) {
    closeModal(); openOrder(have.id);
    toast(isExt(have) || have.is_transfer ? "That number is " + (have.is_transfer ? "an internal freight" : "an external") + " order" : "Opened order " + num);
    return;
  }
  if (!bagNumberRegex().test(num)) { toast("That doesn't look like a bag order number, like " + formatOrderNumber(orderNumberSettings().internal_pattern, TODAY.slice(5, 7), String(YEAR), 1), true); return; }
  var go = $("#no-bag-go"); if (go) go.disabled = true;
  api("order/ingest", { kind: "internal", rexius_order_no: num }).then(function (o) {
    closeModal();
    return reload().then(function () { openOrder(o.id); toast("Added bag order " + num + " — fill it in"); });
  }).catch(function (err) { toast(err.message, true); if (go) go.disabled = false; });
}
document.addEventListener("click", function (e) {
  var so = e.target.closest("[data-showorder]");
  if (so) {   // jump from the side window to this order's row on its Orders page
    var soid = so.getAttribute("data-showorder"), oo = order(soid); if (!oo) return;
    closeDrawer(); SEC = "orders"; SUB = oo.is_transfer ? "xfer" : (oo.kind === "internal" ? "int" : "ext"); SEL = null;
    // An order from another year: switch the page to its year first (it used to say "collapsed group" and stay put).
    var yy = orderYearCode(oo), oy = yy ? 2000 + Number(yy) : Number(String(oo.order_date || oo.delivery_date || "").slice(0, 4)) || null;
    if (oy && availableYears().indexOf(oy) >= 0 && oy !== YEAR) YEAR = oy;
    render();
    setTimeout(function () {
      var tr = document.querySelector('tr[data-roworder="' + soid + '"]');
      if (!tr) { toast("That order isn't on this page" + (oy ? " for " + oy : "") + ". It may be in a folded group, or its year isn't added (+ Add Year).", true); return; }
      tr.scrollIntoView({ block: "center" }); tr.classList.add("row-flash"); setTimeout(function () { tr.classList.remove("row-flash"); }, 1800);
    }, 60);
    return;
  }
  var t = e.target.closest("button"); if (!t) return;
  if (t.id === "hdr-new-order") { newOrderModal(); return; }
  if (t.id === "no-ext") { newExternalModal(); return; }
  if (t.id === "no-bag") { newBagPanel(); return; }
  if (t.id === "no-back") { newOrderModal(); return; }
  if (t.id === "no-xfer") { closeModal(); addTransferOrder(); return; }
  if (t.id === "no-ext-upload") { closeModal(); $("#file-ratecon").click(); return; }
  if (t.id === "no-ext-paste") { closeModal(); pasteLoadModal(); return; }
  if (t.id === "no-ext-blank") { closeModal(); newExternalBlank(); return; }
  if (t.id === "no-bag-go") newBagGo();
});
document.addEventListener("keydown", function (e) { if (e.key === "Enter" && e.target && e.target.id === "no-bag-num") { e.preventDefault(); newBagGo(); } });

/* ── Billing queue: drag over rows to tick them (or untick, if the row you started on was ticked), like a spreadsheet.
   Shift-click ticks everything between the last row you clicked and this one. The checkboxes still work on their own. ── */
var BDRAG = null, BILL_LAST = null;
function billRows(tr) { return [].slice.call(tr.closest("tbody").querySelectorAll("tr.bill-row")); }
function billRowAt(rows, y) {
  if (y <= rows[0].getBoundingClientRect().top) return 0;
  for (var i = 0; i < rows.length; i++) { var r = rows[i].getBoundingClientRect(); if (y >= r.top && y <= r.bottom) return i; }
  return rows.length - 1;
}
function billSet(tr, on) {
  var cb = tr.querySelector("[data-group]"); if (!cb || cb.checked === on) return;
  cb.checked = on; cb.dispatchEvent(new Event("change", { bubbles: true }));
}
function billApply(B) {
  var cur = billRowAt(B.rows, B.lastY), lo = Math.min(B.a, cur), hi = Math.max(B.a, cur);
  B.rows.forEach(function (tr, i) { billSet(tr, i >= lo && i <= hi ? B.state : B.orig[i]); });
}
function billScroller(tr) {
  for (var el = tr.closest(".grid-wrap"); el; el = el.parentElement && el.parentElement.closest(".grid-wrap")) if (el.scrollHeight > el.clientHeight + 2) return el;
  return tr.closest(".grid-wrap");
}
document.addEventListener("pointerdown", function (e) {
  if (e.pointerType === "touch" || (e.button !== 0 && e.pointerType === "mouse")) return;
  var tr = e.target.closest && e.target.closest("tr.bill-row"); if (!tr) return;
  var rows = billRows(tr), a = rows.indexOf(tr), cb = tr.querySelector("[data-group]"); if (!cb) return;
  if (e.shiftKey && BILL_LAST != null && rows[BILL_LAST]) {   // shift-click: the whole stretch in between
    e.preventDefault();
    var lo = Math.min(BILL_LAST, a), hi = Math.max(BILL_LAST, a), st = rows[BILL_LAST].querySelector("[data-group]").checked;
    rows.forEach(function (r, i) { if (i >= lo && i <= hi) billSet(r, st); });
    // The browser's own click would then flip the row you shift-clicked back (A..D ended up A..C): swallow it.
    var eat = function (ev) { ev.stopPropagation(); ev.preventDefault(); document.removeEventListener("click", eat, true); };
    document.addEventListener("click", eat, true); setTimeout(function () { document.removeEventListener("click", eat, true); }, 400);
    return;
  }
  if (e.target.closest("button,a,select,textarea,.bill-x,[data-open],input:not([data-group])")) return;   // those keep their own clicks
  if ((e.metaKey || e.ctrlKey || e.altKey) && e.target !== cb) { e.preventDefault(); BILL_LAST = a; billSet(tr, !cb.checked); return; }   // one row at a time
  BILL_LAST = a;
  BDRAG = { rows: rows, a: a, state: !cb.checked, orig: rows.map(function (r) { return r.querySelector("[data-group]").checked; }),
    scroller: billScroller(tr), lastX: e.clientX, lastY: e.clientY, x0: e.clientX, y0: e.clientY, moved: false, timer: 0, onCheckbox: e.target === cb };
}, true);
document.addEventListener("pointermove", function (e) {
  var B = BDRAG; if (!B) return;
  B.lastX = e.clientX; B.lastY = e.clientY;
  if (!B.moved) {
    if (Math.abs(e.clientY - B.y0) < 5) return;
    B.moved = true; document.body.classList.add("bill-dragging");
    B.timer = setInterval(function () { if (BDRAG && edgeAutoScroll(B.scroller, B.lastX, B.lastY)) billApply(B); }, 16);
  }
  e.preventDefault(); billApply(B);
}, true);
function billDragEnd() {
  var B = BDRAG; if (!B) return;
  clearInterval(B.timer); document.body.classList.remove("bill-dragging");
  BDRAG = null;
  if (B.moved) { var swallow = function (ev) { ev.stopPropagation(); ev.preventDefault(); }; document.addEventListener("click", swallow, true); setTimeout(function () { document.removeEventListener("click", swallow, true); }, 0); }
}
document.addEventListener("pointerup", billDragEnd, true);
document.addEventListener("pointercancel", billDragEnd, true);

/* Paste Load Info — most loads arrive as an email, not a PDF. Paste the email (or any text with the load on it);
   it goes through the same reader and fills an order the same way, with the same tags. */
// noteKey: a scheduler cell holding a typed note (right-click > Turn Into Load). The note's text is in the box to edit or add to,
// and the new order is put in that cell in place of the note.
function pasteLoadModal(noteKey, noteText) {
  openModal('<div class="modal-hd"><h2>' + (noteKey ? "Turn Note Into Load" : "Paste Load Info") + '</h2></div><div class="modal-body">' +
    '<p style="font-size:var(--fs-label);color:var(--ink-3);margin-bottom:8px">' + (noteKey ? "The note is below. Add or paste anything else for the load. The review window opens next, and the order goes in this cell in place of the note." :
      "Paste the email or text for the load. It opens a review window so you can check every box before the order is made.") + '</p>' +
    '<textarea id="paste-load-text" rows="12" style="width:100%" placeholder="Paste here">' + esc(noteText || "") + '</textarea></div>' +
    '<div class="modal-ft"><button class="btn" id="modal-cancel">Cancel</button>' +
    '<button class="btn pri" id="paste-load-go"' + (noteKey ? ' data-notekey="' + esc(noteKey) + '"' : "") + '>Read It</button></div>');
  setTimeout(function () { var t = $("#paste-load-text"); if (t) { t.focus(); t.setSelectionRange(t.value.length, t.value.length); } }, 0);
}
/* Numbers on a Scheduler note (right-click > Add numbers): a PO / PU # and a Delivery # for the driver, kept on the note
   (fmt.pu, fmt.del) and shown on the driver's tab like a load's. Undo puts the old numbers back. */
function noteNumbersModal(key) {
  var fm = (CELLS[key] && CELLS[key].fmt) || {};
  openModal('<div class="modal-hd"><h2>Numbers For The Driver</h2></div><div class="modal-body">' +
    '<p style="font-size:var(--fs-label);color:var(--ink-3);margin-bottom:10px">They show on the driver\'s tab with this note, like a load\'s numbers. ' +
    "They go out with Publish Schedule.</p>" +
    '<label class="mf"><span>PO / PU #</span><input id="nn-pu" type="text" maxlength="60" autocomplete="off" value="' + esc(fm.pu || "") + '"></label>' +
    '<label class="mf"><span>Delivery #</span><input id="nn-del" type="text" maxlength="60" autocomplete="off" value="' + esc(fm.del || "") + '"></label></div>' +
    '<div class="modal-ft"><button class="btn" id="modal-cancel">Cancel</button><button class="btn pri" id="nn-save" data-key="' + esc(key) + '">Save</button></div>');
  setTimeout(function () { var i = $("#nn-pu"); if (i) i.focus(); }, 0);
}
function noteNumbersSave() {
  var b = $("#nn-save"); if (!b) return;
  var key = b.dataset.key, t = { key: key };
  var before = JSON.parse(JSON.stringify((CELLS[key] && CELLS[key].fmt) || {}));
  var patch = { pu: ($("#nn-pu").value || "").trim(), del: ($("#nn-del").value || "").trim() };
  closeModal();
  fmtApply(t, patch, false).then(function () {
    histPush("note numbers", function () { return fmtSetFull(t, before); }, function () { return fmtApply(t, patch, false); });
  }).catch(function (e) { toast(e.message, true); });
}
document.addEventListener("click", function (e) { if (e.target.closest("#nn-save")) noteNumbersSave(); });
document.addEventListener("keydown", function (e) { if (e.key === "Enter" && e.target && (e.target.id === "nn-pu" || e.target.id === "nn-del")) { e.preventDefault(); noteNumbersSave(); } });
function runPasteLoad() {
  var ta = $("#paste-load-text"), text = ta ? ta.value : "", go = $("#paste-load-go"), noteKey = go && go.dataset.notekey;
  if (!noteKey && text.replace(/\s/g, "").length < 20) { toast("Paste the load info first.", true); return; }
  var p = parseRateCon(text, "");
  var found = p.load_no || p.po || p.rate != null || p.pickup || p.delivery;
  if (!found && !noteKey) { toast("Could not find any load info in that text.", true); return; }
  if (!found) p._blank = true;   // a short note with nothing to read: the same review window, empty, to fill in
  closeModal();
  afReview(p, found ? "text" : "blank").then(function (p2) {
    return newExternalSave(p2, "Order created from the pasted text.", noteKey ? function (o) { return noteToLoadPlace(noteKey, o); } : null);
  });
}
// Puts the order made from a note into the note's cell (the note goes away; Undo brings it back and stages the order).
function noteToLoadPlace(key, o) {
  var cv = CELLS[key], text = cv && !cv.oid ? (cv.text || "") : "";
  if (cv && cv.oid) { toast("That cell has a load in it now, so the order was left in Staged.", true); return null; }
  if (STAGED.indexOf(o.id) < 0) { toast("Filled in order " + (o.rexius_order_no || o.broker_load_no || "") + ". It is already on the schedule, so the note was left as it is.", true); return null; }
  return moveLoad(o.id, "STAGE", key).then(function () {
    render();
    histPush("turn note into load",
      function () { return moveLoad(o.id, key, "STAGE").then(function () { return text ? scheduleNote(key, text) : null; }); },
      function () { return moveLoad(o.id, "STAGE", key); });
    return true;
  }).catch(function (e) { toast("The order was made but couldn't go in that cell: " + e.message, true); });
}
/* New external order, typed in: the same window as pasted text and a rate con, with empty boxes. */
function newExternalBlank() {
  afReview({ _blank: true }, "blank").then(function (p2) { return newExternalSave(p2, "Order created."); });
}
// The one save step for a new external order from the review window (blank or pasted text; the PDF one also attaches the file, ingestRateCon).
function newExternalSave(p2, doneMsg, after) {
  if (!p2) return null;                                // cancelled: nothing was created
  busyStart("Saving order…");
  // With a broker or a number it goes through the same match-or-create as a rate con (a load already on file is filled in, not doubled).
  var made = (p2.broker || p2.load_no || p2.solomon || p2.po) ? ingestParsed(p2, "") :
    api("order", { kind: "external" }).then(function (o) { return afApply(o, p2); });
  return made.then(function (r) {
    return reload().then(function () {
      busyEnd();
      var o = order(r.o.id) || r.o;
      if (after) return Promise.resolve(after(o)).then(function (placed) { openOrder(r.o.id); if (placed) toast("Order created from the note, in that cell."); });
      openOrder(r.o.id);
      toast(r.o._match && r.o._match !== "created" ? "Filled in order " + (r.o.rexius_order_no || r.o.broker_load_no || "") + "." : doneMsg);
    });
  }).catch(function (e) { busyEnd(); toast("Couldn't save the order: " + e.message, true); });
}
document.addEventListener("click", function (e) {
  if (e.target.closest("#paste-load-go")) runPasteLoad();
});

/* A loose document (POD, BOL, single invoice, etc.) — extract just enough to
   match it to an existing order (D7), else it lands in the unmatched queue
   (Phase 4). Unlike a rate con, this never creates an order. */
function guessDocType(name) {
  var n = (name || "").toLowerCase();
  if (/\b(pod|bol|delivery)\b/.test(n)) return "pod";
  if (/\b(inv|invoice)\b/.test(n)) return "invoice";
  if (/\brate|ratecon|rate.?con\b/.test(n)) return "rate_con";
  return "other";
}
function ingestLoose(file) {
  toast("Reading document…");
  return fileB64(file).then(function (b64) {
    return pdfText(b64).then(function (text) {
      var p = parseRateCon(text, file.name); // reuse extraction just for the match keys
      return api("document", {
        doc_type: guessDocType(file.name), filename: file.name, b64: b64,
        extracted_fields: { solomon: p.solomon, load_no: p.load_no }
      });
    });
  }).then(function (doc) {
    return reload().then(function () {
      if (doc.order_id) { openOrder(doc.order_id); toast("Matched to an order (" + (doc.matched_by || "") + ")"); }
      else { render(); toast("No match — parked in the unmatched queue below.", true); }
    });
  }).catch(function (e) { toast("Document failed: " + e.message, true); });
}

/* ── Invoice batch (Rexius invoices printed as one PDF) ───────────────────
   Two pages per invoice; the second is the back of the paper and is dropped.
   Every invoice is saved the moment it's read (nothing waits in the browser
   to be lost on a refresh), matched to its load by what's printed on it, and
   listed in the batch review so a person can double-check or fix it. */
var BATCH_REVIEW = null;   // { name, total, done } while a batch is being read
function queueOrders() {
  return orders().filter(function (o) { return isExt(o) && !o.is_transfer && !o.billed_date && !isHistorical(o); });
}
// Which load an invoice belongs to, from its text: Rexius order # first, then
// the broker's load #, PO / PU #, Delivery #. Loads still waiting to bill win
// ties; if a number fits more than one load, leave it for a person.
function matchInvoiceText(text) {
  var T = " " + String(text || "").toUpperCase().replace(/\s+/g, " ") + " ";
  var exts = orders().filter(function (o) { return isExt(o) && !o.is_transfer && !isHistorical(o); });
  var sols = String(text || "").match(/\d{2}-\d{4}-\d{4}/g) || [];
  (String(text || "").match(/\b12(?:0[1-9]|1[0-2])\d{2}\d{4}\b/g) || []).forEach(function (x) {   // printed with no dashes on the invoice form
    var d = x.slice(0, 2) + "-" + x.slice(2, 6) + "-" + x.slice(6); if (sols.indexOf(d) < 0) sols.push(d);
  });
  function has(v) {
    v = String(v || "").trim().toUpperCase(); if (v.replace(/[^A-Z0-9]/g, "").length < 4) return false;
    return new RegExp("[^A-Z0-9]" + v.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "[^A-Z0-9]").test(T);
  }
  var tiers = [
    ["Rexius order #", "rexius_order_no", function (o) { return o.rexius_order_no && sols.indexOf(o.rexius_order_no) >= 0; }],
    ["Load #", "broker_load_no", function (o) { return has(o.broker_load_no); }],
    ["PO / PU #", "manual", function (o) { return has(o.po_number); }],
    ["Delivery #", "manual", function (o) { return has(o.delivery_number); }]
  ];
  for (var k = 0; k < tiers.length; k++) {
    var hits = exts.filter(tiers[k][2]); if (!hits.length) continue;
    var open = hits.filter(function (o) { return !o.billed_date; });
    var pick = open.length === 1 ? open[0] : (!open.length && hits.length === 1 ? hits[0] : null);
    if (pick) return { order: pick, how: tiers[k][0], matchedBy: tiers[k][1] };
    return { order: null, how: "More than one load has that " + tiers[k][0], ambiguous: true };
  }
  return { order: null, how: sols.length ? "No load has order # " + sols[0] : "No order, load or PO number found" };
}
function ingestBatch(file) {
  busyStart("Splitting batch…");
  return Promise.all([file.arrayBuffer(), loadVendor("pdflib")]).then(function (r) { return PDFLib.PDFDocument.load(r[0]); }).then(function (pdf) {
    var total = pdf.getPageCount(), count = Math.ceil(total / 2), tally = { auto: 0, suggested: 0, open: 0, failed: 0 };
    BATCH_REVIEW = { name: file.name, total: count, done: 0 };
    render();
    var chain = Promise.resolve();
    for (var i = 0; i < count; i++) (function (idx) {
      chain = chain.then(function () {
        busyStart("Reading invoice " + (idx + 1) + " of " + count + "…");
        return PDFLib.PDFDocument.create().then(function (doc) {
          return doc.copyPages(pdf, [idx * 2]).then(function (pgs) { doc.addPage(pgs[0]); return doc.save(); });
        }).then(function (bytes) {
          var b64 = b64FromBytes(bytes);
          return extractInvoiceInfo(b64).then(function (info) {
            // 1. an order #, load #, PO or delivery # printed on the invoice that fits exactly one load: attach it.
            // 2. otherwise score the loads; a clear best one is saved as a suggestion to confirm. Nothing is guessed silently.
            var m = matchInvoiceText(info.text || ""), cands = m.order ? [] : invoiceCandidates(info);
            var best = cands[0], second = cands[1] ? cands[1].score : 0, suggest = best && best.score >= 5 && best.score - second >= 3;
            var body = { doc_type: "invoice", filename: (info.invoiceNum ? "Invoice " + info.invoiceNum : "Invoice " + (idx + 1)) + ".pdf", b64: b64,
              extracted_fields: { invoiceNum: info.invoiceNum || null, read_order_no: info.solomon || null, match_how: m.how, batch: file.name,
                suggested: cands.slice(0, 3) } };
            if (m.order) { body.order_id = m.order.id; body.matched_by = m.matchedBy; }
            return api("document", body).then(function () {
              if (m.order) {
                tally.auto++;
                if (info.solomon && !m.order.rexius_order_no) return api("order/update", { id: m.order.id, rexius_order_no: info.solomon }).catch(function () {});
              } else if (suggest) tally.suggested++; else tally.open++;
            });
          });
        }).then(function () { BATCH_REVIEW.done++; },
          function (err) { BATCH_REVIEW.done++; tally.failed++; console.error("Invoice " + (idx + 1) + " failed", err); });
      });
    })(i);
    return chain.then(reload).then(function () {
      BATCH_REVIEW = null; busyEnd(); render();
      toast(count + " invoices read: " + tally.auto + " matched" + (tally.suggested ? ", " + tally.suggested + " suggested" : "") +
        (tally.open ? ", " + tally.open + " to match by hand" : "") + (tally.failed ? ", " + tally.failed + " failed" : "") + ".");
    });
  }).catch(function (e) { BATCH_REVIEW = null; busyEnd(); toast("Split failed: " + e.message, true); });
}
// Attach an invoice to a load (confirming a suggestion, or after a drag). If the load has no order # yet, the one read off the invoice goes on it.
function attachInvoiceDoc(docId, oid) {
  var d = (DB.documents || []).filter(function (x) { return x.id === docId; })[0], o = order(oid);
  var read = d && d.extracted_fields && d.extracted_fields.read_order_no, fill = !!(read && o && !o.rexius_order_no);
  return api("document/attach", { id: docId, order_id: oid }).then(function () {
    return fill ? api("order/update", { id: oid, rexius_order_no: read }) : null;
  }).then(reload).then(function () {
    toast("Attached to " + orderLabel(order(oid)) + (fill ? " · order # filled from the invoice" : ""));
  }).catch(function (e) { toast(e.message, true); });
}
var BILL_DRAG = null;
document.addEventListener("click", function (e) {
  var c = e.target.closest && e.target.closest("[data-confirm-doc]");
  if (c) { e.preventDefault(); var p = c.getAttribute("data-confirm-doc").split("|"); attachInvoiceDoc(p[0], p[1]); return; }
  var u = e.target.closest && e.target.closest("[data-unmatch-doc]");
  if (u) {
    e.preventDefault();
    api("document/unassign", { id: u.getAttribute("data-unmatch-doc") }).then(reload).then(function () { toast("Sent back to To Match"); }).catch(function (er) { toast(er.message, true); });
    return;
  }
});
document.addEventListener("dragstart", function (e) {
  var d = e.target.closest && e.target.closest("[data-dragdoc]");
  if (!d) return;
  BILL_DRAG = d.getAttribute("data-dragdoc");
  e.dataTransfer.setData("text/plain", "doc:" + BILL_DRAG); e.dataTransfer.effectAllowed = "move";
  d.classList.add("dragging");
});
document.addEventListener("dragover", function (e) {
  if (!BILL_DRAG) return;
  var r = e.target.closest("[data-bill]");
  if (r) { e.preventDefault(); r.classList.add("over"); }
});
document.addEventListener("drop", function (e) {
  if (!BILL_DRAG) return;
  var r = e.target.closest("[data-bill]");
  if (r) { e.preventDefault(); e.stopPropagation(); r.classList.remove("over"); var id = BILL_DRAG; BILL_DRAG = null; attachInvoiceDoc(id, r.getAttribute("data-bill")); }
}, true);
document.addEventListener("dragend", function () { BILL_DRAG = null; });
/* Group merge — ported from legacy :3090, including the multi-broker guard. */
function groupMerge() {
  if (GROUP.length < 2) { toast("Tick at least two loads for the same customer to combine.", true); return; }
  var os = GROUP.map(order).filter(Boolean);
  var keys = {};
  os.forEach(function (o) { keys[normBroker(buildChip(o).title)] = 1; });
  if (Object.keys(keys).length > 1) {
    toast("Those loads are for different customers. One combined PDF can only go to one customer.", true);
    return;
  }
  var all = [];
  os.forEach(function (o) { packageDocs(o.id).forEach(function (d) { all.push(d); }); });
  if (!all.length) { toast("No documents to merge.", true); return; }
  toast("Merging " + all.length + " documents from " + os.length + " orders…");
  Promise.all(all.map(fetchDocB64)).then(mergePdfs).then(function (m) {
    var nm = normBroker(buildChip(os[0]).title).replace(/\s+/g, "") || "Group";
    saveBlob(nm + "_" + os.length + "_loads.pdf", bytesFromB64(m));
    toast("Combined PDF downloaded · " + os.length + " loads, " + all.length + " documents");
    askMarkBilled(os.map(function (o) { return o.id; }));
  }).catch(function (e) { toast("Group merge failed: " + e.message, true); });
}
/* A click on the dim area around a popup, the side window or the viewer closes it, but only when the press started AND ended there
   too: selecting text in a box and letting go outside the popup ends as a "click" on the dim area and must not close it. */
var PRESS_TARGET = null, RELEASE_TARGET = null;
document.addEventListener("pointerdown", function (e) { PRESS_TARGET = e.target; RELEASE_TARGET = null; }, true);
document.addEventListener("pointerup", function (e) { RELEASE_TARGET = e.target; }, true);
function pressedOn(el) { return !PRESS_TARGET || (PRESS_TARGET === el && (!RELEASE_TARGET || RELEASE_TARGET === el)); }
/* ═══ 07-events ═══ */
/* ── Events ──────────────────────────────────────────────────────────────── */
/* A second click on a save button right after the first (a double click) is dropped, so nothing is saved or added twice. */
var ONCE_BTNS = { "col-save": 1, "field-save": 1, "db-save": 1, "modal-save-dept": 1, "xfer-save-bulk": 1, "modal-save-driver": 1,
  "modal-save-truck": 1, "int-save-bulk": 1, "confirm-del": 1, "daynote-save": 1, "sgn-save": 1, "modal-confirm": 1 };
document.addEventListener("click", function (e) {
  var b = e.target.closest && e.target.closest("button"); if (!b || !ONCE_BTNS[b.id]) return;
  var now = Date.now();
  if (b.dataset.clickedAt && now - b.dataset.clickedAt < 900) { e.stopImmediatePropagation(); e.preventDefault(); return; }
  b.dataset.clickedAt = now;
}, true);
/* Inline-rename an element's text with an input; onSave(newValue) fires on a
   real change (D75/D85). Shared by sheet tabs, database tabs, and column
   headers. `onCancel` (default: the global render()) restores the host on
   Escape or a no-change blur. */
function inlineRename(host, current, onSave, onCancel) {
  onCancel = onCancel || render;
  var inp = document.createElement("input");
  inp.className = "sub-rename"; inp.value = current;
  host.textContent = ""; host.appendChild(inp); inp.focus(); inp.select();
  var done = false;
  function commit(save) {
    if (done) return; done = true;
    var v = inp.value.trim();
    if (save && v && v !== current) onSave(v); else onCancel();
  }
  inp.addEventListener("keydown", function (ev) {
    if (ev.key === "Enter") { ev.preventDefault(); commit(true); }
    else if (ev.key === "Escape") { ev.preventDefault(); commit(false); }
    ev.stopPropagation();
  });
  inp.addEventListener("blur", function () { commit(true); });
  inp.addEventListener("click", function (ev) { ev.stopPropagation(); });
}
/* New internal freight order: the toolbar's Add One Order, the New Order window and the shortcut all start here. */
function addTransferOrder() {
  return api("order/transfer", {}).then(function (r) {
    var o = r.orders[0];
    return reload().then(function () { openOrder(o.id); toast("New transfer — fill it in"); });
  }).catch(function (err) { toast(err.message, true); });
}
/* Every box that takes a Rexius order # (order pages, the side window, New Bag Order, the rate con reader):
   dashes go in as you type, and the whole number is tidied before any save reads it (capture phase). */
var ORDER_NO_BOX = '[data-field="rexius_order_no"],[data-of="rexius_order_no"],[data-afr="solomon"],#no-bag-num';
function orderNoKind(inp) {
  if (inp.id === "no-bag-num") return "internal";
  if (inp.dataset.afr) return "external";
  var o = order(inp.dataset.oedit || DRAWER_OID); return o && o.kind === "internal" ? "internal" : "external";
}
document.addEventListener("input", function (e) {
  var t = e.target; if (!t.matches || !t.matches(ORDER_NO_BOX)) return;
  if (e.inputType && e.inputType.indexOf("delete") === 0) return;
  orderNoTyping(t, orderNoKind(t));
}, true);
["change", "focusout"].forEach(function (ev) {
  document.addEventListener(ev, function (e) {
    var t = e.target; if (!t.matches || !t.matches(ORDER_NO_BOX)) return;
    var f = fmtOrderNo(t.value, orderNoKind(t)); if (f !== t.value) t.value = f;
  }, true);
});
document.addEventListener("keydown", function (e) {
  if (e.key !== "Enter") return;
  var t = e.target; if (!t.matches || !t.matches(ORDER_NO_BOX)) return;
  var f = fmtOrderNo(t.value, orderNoKind(t)); if (f !== t.value) t.value = f;
}, true);
/* Double-click to rename: sheet tabs (D75), built-in database tabs (entities),
   and Database column headers (fields) — the last two via the metadata core
   (D85). Database tabs returned in-page in D202. */
document.addEventListener("dblclick", function (e) {
  var sheetTab = e.target.closest('.sub-tab[data-sub^="sheet:"]');
  if (sheetTab) {
    var sid = sheetTab.dataset.sub.slice(6), sh = sheetById(sid); if (!sh) return;
    e.preventDefault();
    inlineRename(sheetTab, sh.name, function (v) { api("sheet", { id: sid, name: v }).then(reload).catch(function (err) { toast(err.message, true); }); });
    return;
  }
  var dbTab = e.target.closest(".sub-tab[data-sub]");
  if (dbTab && SEC === "database" && entityByKey(dbTab.dataset.sub)) {
    e.preventDefault(); renameEntityAt(dbTab, entityByKey(dbTab.dataset.sub));
    return;
  }
  var th = e.target.closest("th[data-fieldid]");
  if (th) {
    var fld = (DB.fields || []).filter(function (f) { return f.id === th.dataset.fieldid; })[0]; if (!fld) return;
    e.preventDefault(); renameFieldAt(th, fld);
    return;
  }
});
/* Rename a database tab / a database column in place (double-click or right-click → Rename). */
function renameEntityAt(tab, ent) {
  inlineRename(tab, ent.name, function (v) { ent.name = v; render(); api("entity/update", { id: ent.id, name: v }).catch(function (err) { toast(err.message, true); }); });
}
function renameFieldAt(th, fld) {
  inlineRename(th, fld.label, function (v) {
    var old = fld.label;
    fieldMetaSet(fld.id, { label: v }).then(function () {
      histPush("rename column",
        function () { return fieldMetaSet(fld.id, { label: old }); },
        function () { return fieldMetaSet(fld.id, { label: v }); });
    }).catch(function (err) { toast(err.message, true); });
  });
}
/* Fleet color chip → the toolbar's Sheets color picker (D85), writing drivers.color. */
document.addEventListener("click", function (e) {
  var chip = e.target.closest("[data-colorchip]"); if (!chip) return;
  var driverId = chip.dataset.colorchip, r = chip.getBoundingClientRect();
  var current = "#888888";
  DB.trucks.forEach(function (t) { if (t.driver_id === driverId && t.driver_color) current = t.driver_color; });
  openSheetsPicker(r.left, r.bottom + 4, function (hex) {
    var col = hex || "#888888";
    api("row", { table: "drivers", id: driverId, values: { color: col } }).then(function () {
      DB.trucks.forEach(function (t) { if (t.driver_id === driverId) t.driver_color = col; });
      render();
    }).catch(function (err) { toast(err.message, true); });
  }, current, true);
});
/* Generic column-backed color chip (D127 follow-up #2) — same picker as
   Fleet's driver color, keyed by table|id|field instead of a driver-id
   indirection. Today just Internal Freight's per-department chip color. */
document.addEventListener("click", function (e) {
  var gchip = e.target.closest("[data-colorchip-generic]"); if (!gchip) return;
  var gparts = gchip.dataset.colorchipGeneric.split("|"), gtable = gparts[0], gid = gparts[1], gfield = gparts[2];
  var gr = gchip.getBoundingClientRect(), gcurrent = gchip.textContent.trim() || "#888888";
  openSheetsPicker(gr.left, gr.bottom + 4, function (hex) {
    var gcol = hex || "#888888";
    var gvals = {}; gvals[gfield] = gcol;
    api("row", { table: gtable, id: gid, values: gvals }).then(function (row) {
      patchLocalRow(gtable, gid, row); render();
    }).catch(function (err) { toast(err.message, true); });
  }, gcurrent, true);
});
/* Drag a column-header border to resize it — Database grids are spreadsheets (D85).
   Writes the new width to the field metadata (persists). */
document.addEventListener("pointerdown", function (e) {
  var handle = e.target.closest(".col-resize"); if (!handle) return;
  var th = handle.closest("th[data-fieldid]"); if (!th) return;
  e.preventDefault(); e.stopPropagation();
  var fld = (DB.fields || []).filter(function (f) { return f.id === th.dataset.fieldid; })[0];
  var tbl = th.closest("table");
  var startX = e.clientX, oldW = fld && fld.width || Math.round(th.getBoundingClientRect().width);
  var startW = th.getBoundingClientRect().width, tblW = tbl ? tbl.getBoundingClientRect().width : 0, w = startW;
  document.body.style.cursor = "col-resize";
  function mv(ev) {
    var d = ev.clientX - startX; w = Math.max(48, Math.round(startW + d));
    th.style.width = w + "px";
    if (tbl) tbl.style.width = Math.round(tblW + (w - startW)) + "px";   // grow the table, not the neighbours
  }
  function up() {
    document.removeEventListener("pointermove", mv); document.removeEventListener("pointerup", up);
    document.body.style.cursor = "";
    if (Math.round(oldW) === w) { render(); return; }
    fieldMetaSet(th.dataset.fieldid, { width: w }).then(function () {
      histPush("resize column",
        function () { return fieldMetaSet(th.dataset.fieldid, { width: oldW }); },
        function () { return fieldMetaSet(th.dataset.fieldid, { width: w }); });
    }).catch(function (err) { toast(err.message, true); });
  }
  document.addEventListener("pointermove", mv); document.addEventListener("pointerup", up);
});
/* Click-and-drag numbered-gutter range select (D193, Nate: "i cant drag and
   select mroe than one order in the orders tab i need that fixed"). Only a
   plain (no-modifier) mousedown arms it — Shift/Cmd/Ctrl+click keep going
   through the existing click-only handleRowSel path untouched. Skips the
   Database grid's row-reorder grip (.rowgrip, a separate HTML5 drag) so the
   two mousedown-driven gestures on that same gutter cell don't collide. */
document.addEventListener("mousedown", function (e) {
  var td = e.target.closest && e.target.closest("[data-rowsel]");
  if (!td || e.button !== 0 || e.shiftKey || e.metaKey || e.ctrlKey) return;
  if (e.target.closest(".rowgrip")) return;
  rowSelStartDrag(td);
});
document.addEventListener("mousemove", function (e) {
  if (!ROWDRAG) return;
  if (e.buttons !== 1) { rowSelEndDrag(); return; }
  var td = e.target.closest && e.target.closest("[data-rowsel]");
  if (td) rowSelDragTo(td);
});
document.addEventListener("mouseup", function () {
  if (ROWDRAG) ROWSEL_SUPPRESS_CLICK = rowSelEndDrag();
});
document.addEventListener("click", function (e) {
  /* In-app document viewer (D51): open on a View button, close on the button
     or backdrop. */
  var vw = e.target.closest("[data-viewpath]");
  if (vw) { openViewer(vw.dataset.viewpath, vw.dataset.viewname); return; }
  if ((e.target.id === "viewer" && pressedOn(e.target)) || e.target.id === "viewer-close") { closeViewer(); return; }
  /* Modal backdrop click closes it. #modal now sits above #scrim (D46 z-index
     bug: the scrim covered the card and ate every click), so clicking the dim
     area around the card lands on #modal itself, not the scrim. */
  if (e.target.id === "modal") { if (pressedOn(e.target) && modalDismissOk()) closeModal(); return; }
  /* A chip click opens the drawer, from anywhere it appears — Scheduler,
     Current Week, Driver Tabs, or the staging rail (D137 follow-up: every
     view onto a load is now click-to-edit-consistent, not just the two
     that happen to share literal chip markup). A real drag-and-drop never
     fires a click for the dragged element (standard HTML5 D&D behavior),
     so this doesn't fight click-to-drag. Explicitly `.dv-cell[data-oid]`,
     not a bare `[data-oid]` — the drawer's own carrier-name/location-combo
     inputs also carry data-oid, and a generic match would re-open the
     drawer that's already open around them while typing. */
  var chip = e.target.closest(".chip[data-oid]") || e.target.closest(".dv-cell[data-oid]");
  if (chip) { openOrder(chip.dataset.oid); return; }
  /* Mileage/transfer cells are controls, including their empty padding. Clicking
     anywhere in one focuses its input instead of treating it as a row-open. */
  var freightCell = e.target.closest("[data-frcell]");
  if (freightCell) {
    var freightInput = freightCell.querySelector("input[data-frorder]");
    if (freightInput && e.target !== freightInput && !e.target.closest("button")) freightInput.focus();
    if (!e.target.closest("button")) return;
  }
  /* Non-tracker order rows retain D43 whole-row open. The three editable order
     trackers now have a dedicated Open column (D211), so their cells do exactly
     one job: edit/select, or run their explicit workflow button. */
  var rowo = e.target.closest("[data-roworder]");
  if (rowo && !rowo.closest("table.order-tracker") &&
      !e.target.closest("input,select,button,a,textarea,option,label,.loccombo,[data-frcell],[data-rowsel]")) {
    openOrder(rowo.dataset.roworder); return;
  }
  /* Excel-style row gutter selection (D50) — handled before the generic
     delegator so it never falls through to cell editing. If a drag-select
     (D193, below) just ran across this same click, its range is already
     right — skip the plain-click logic instead of collapsing it back to a
     single row. */
  var gut = e.target.closest("[data-rowsel]");
  if (gut) {
    e.preventDefault();
    if (ROWSEL_SUPPRESS_CLICK) { ROWSEL_SUPPRESS_CLICK = false; return; }
    handleRowSel(gut, e);
    return;
  }
  var dbcol = e.target.closest("th[data-colref]");
  if (dbcol && !e.target.closest(".col-resize")) {
    if (e.detail >= 2) return;           // the second click of a double-click: a double-click sorts once, like one click
    var sg = dbcol.dataset.colgrid, sf = dbSortFieldId(dbcol.dataset.colref), sc = GRIDSORT[sg];
    if (!sc || sc.fieldId !== sf) GRIDSORT[sg] = { fieldId: sf, dir: "asc" };
    else if (sc.dir === "asc") sc.dir = "desc";
    else delete GRIDSORT[sg];
    render(); return;
  }
  var dvp = e.target.closest("[data-dvpick]");
  if (dvp) { DRIVER_VIEW = dvp.dataset.dvpick; render(); return; }
  var sp = e.target.closest("[data-setpref]");
  if (sp) { setPref(sp.dataset.setpref, sp.dataset.val); render(); return; }
  var sall = e.target.closest("[data-selall]");
  if (sall) {
    e.preventDefault();
    var g = sall.dataset.selall, table = sall.closest("table");
    var allIds = [].map.call(table.querySelectorAll('[data-rowsel^="' + g + '|"]'),
      function (x) { return x.dataset.rowsel.split("|")[1]; });
    var cur = ROWSEL[g] || [];
    ROWSEL[g] = cur.length === allIds.length ? [] : allIds;
    paintRowSel(g, table); return;
  }
  var t = e.target.closest("[data-sec],[data-sub],[data-stage],[data-report],[data-open],[data-pkgrow],[data-route-edit]," +
    "[data-pkg],[data-nodelivery],[data-restore-order],[data-tracker-collapse],[data-tracker-collapse-more],[data-tsort]," +
    "[data-copy-order],[data-addcust],[data-addcol],[data-pub-truck]," +
    "[data-addrow],[data-delrows],[data-archiverows],[data-delarchived],[data-archiveview],[data-orderdelrows],[data-ordercancelrows],[data-delete-doc],[data-frreset],[data-catadd],[data-catdel],[data-sortsave],[data-sortclear]," +
    "[data-addsheet],[data-sheet-addrow],[data-sheet-addcol],[data-sheet-rename]," +
    "[data-managecols],[data-colup],[data-coldown],[data-adddb]," +
    "#theme,#sync-all,#jump-btn,#today-jump,#logo-home,#add-truck,#add-driver," +
    "#add-pickdrop,#add-department,#new-order,#xfer-add,#xfer-bulk,#xfer-save-bulk,#dw-close,#scrim,#nav-scrim,#int-add,#int-bulk,#int-save-bulk,#push-driver-tabs," +
    "#modal-cancel,#modal-save,#modal-save-loc,#modal-save-dept,#modal-save-truck,#modal-save-driver,#col-save,#col-delete,#condfmt-save,#field-save,#field-options-save,#db-save,#confirm-del,#confirm-archive-delete,#confirm-customer-archive,#ifr-toggle," +
    "#profile-btn,[data-profile],[data-setpref],[data-showsched],[data-screc],[data-screset],[data-scresetall]," +
    "[data-cw-step],[data-schedsize-step],[data-schedsize-reset],[data-accent-pick],[data-accent-save],[data-accent-forget],[data-custom-accent-toggle],[data-numbering-save]," +
    "#navtoggle,[data-navto],[data-navsec],[data-navcycle],[data-bill-done],[data-bill-dl],[data-reopen-bill]," +
    "#bill-dl-sel,#bill-done-sel,#bill-combine-sel");
  if (!t) return;
  if (t.id === "scrim") { if (pressedOn(t) && (!$("#modal.on") || modalDismissOk())) { closeDrawer(); closeModal(); } return; }
  if (t.id === "nav-scrim") { if (pressedOn(t)) closeMobileNav(); return; }
  if (t.dataset.routeEdit) { openOrder(t.dataset.routeEdit); return; }   // the route is edited in the side window
  if (t.id === "dw-close") { closeDrawer(); return; }
  if (t.dataset.cwStep) {
    CW_DAYS = Math.max(1, Math.min(14, CW_DAYS + parseInt(t.dataset.cwStep, 10)));
    localStorage.setItem("cwDaysRolling", String(CW_DAYS)); render(); return;
  }
  if (t.dataset.schedsizeStep) {
    // "rowHeight|-4" / "colWidth|10" — key and step packed into one
    // attribute since these are the only two sizing prefs (D175).
    var ssParts = t.dataset.schedsizeStep.split("|"), ssKey = ssParts[0], ssStep = parseInt(ssParts[1], 10);
    var ssBounds = ssKey === "rowHeight" ? [56, 160] : [100, 320];
    setPref(ssKey, clampInt(PREFS[ssKey] + ssStep, ssBounds[0], ssBounds[1], PREFS[ssKey]));
    render();
    return;
  }
  if (t.dataset.showsched) {
    /* Jump from the order drawer to its spot on the Scheduler (D55). */
    var sds = t.dataset.schedds; closeDrawer();
    SEC = "dispatch"; SUB = "sched"; SEL = null; render(); jumpTo(sds); return;
  }
  if (t.dataset.addcust) { addCustomerModal(t.dataset.addcust); return; }
  if (t.dataset.archiveview) {
    var archiveViewParts = t.dataset.archiveview.split("|"), archiveViewGrid = archiveViewParts[0];
    ARCHIVE_DATABASE_VIEW[archiveViewGrid] = archiveViewParts[1] === "archived";
    ROWSEL[archiveViewGrid] = []; ROWSEL_ANCHOR[archiveViewGrid] = null;
    delete GRIDSORT[archiveViewGrid];
    render(); return;
  }
  if (t.dataset.addcol) {
    var acEnt = entityForGrid(t.dataset.addcol);
    if (acEnt && acEnt.kind === "custom") customFieldModal(acEnt.id);
    else columnModal(t.dataset.addcol, null);
    return;
  }
  if (t.dataset.adddb) { newDatabaseModal(); return; }
  if (t.dataset.sortclear) { delete GRIDSORT[t.dataset.sortclear]; render(); return; }
  if (t.dataset.sortsave) {
    saveDatabaseOrder(t.dataset.sortsave);
    return;
  }
  /* Custom Database sheets (D74). The + just opens a fresh sheet — rename it by
     double-clicking its tab (D75). */
  if (t.dataset.addsheet) {
    api("sheet", { name: "Sheet " + ((DB.sheets || []).length + 1) }).then(function (sh) {
      return reload().then(function () { SEC = "database"; SUB = "sheet:" + sh.id; render(); });
    }).catch(function (err) { toast(err.message, true); });
    return;
  }
  if (t.dataset.sheetAddrow) {
    var sr = sheetById(t.dataset.sheetAddrow);
    if (sr) api("sheet", { id: sr.id, n_rows: sr.n_rows + 1 }).then(reload).catch(function (err) { toast(err.message, true); });
    return;
  }
  if (t.dataset.sheetAddcol) {
    var sc2 = sheetById(t.dataset.sheetAddcol);
    if (sc2) api("sheet", { id: sc2.id, n_cols: sc2.n_cols + 1 }).then(reload).catch(function (err) { toast(err.message, true); });
    return;
  }
  if (t.dataset.sheetRename) {
    var srn = sheetById(t.dataset.sheetRename);
    if (srn) {
      openModal('<div class="modal-hd"><h2>Rename Sheet</h2></div><div class="modal-body">' +
        '<label class="mf"><span>Name</span><input id="sheet-rename-in" value="' + esc(srn.name) + '"></label></div>' +
        '<div class="modal-ft"><button class="btn" id="modal-cancel">Cancel</button><button class="btn pri" id="modal-confirm">Rename</button></div>');
      var rin = $("#sheet-rename-in"); if (rin) { rin.focus(); rin.select(); }
      $("#modal-confirm").addEventListener("click", function () {
        var nn = ($("#sheet-rename-in").value || "").trim(); if (!nn) return;
        closeModal();
        api("sheet", { id: srn.id, name: nn }).then(reload).catch(function (err) { toast(err.message, true); });
      });
    }
    return;
  }
  if (t.dataset.catdel) {
    var dc = catById(t.dataset.catdel);
    if (dc) confirmModal('Delete designation "' + dc.name + '"? Chips using it fall back to no color.', function () {
      api("category", { id: dc.id, delete: true }).then(reload).catch(function (err) { toast(err.message, true); });
    }, "Delete Designation");
    return;
  }
  if (t.dataset.managecols) { manageColumnsModal(t.dataset.managecols); return; }
  if (t.dataset.colup || t.dataset.coldown) {
    var mvId = t.dataset.colup || t.dataset.coldown, dir = t.dataset.colup ? -1 : 1;
    var mvF = (DB.fields || []).filter(function (f) { return f.id === mvId; })[0];
    if (!mvF) return;
    var sibs = (DB.fields || []).filter(function (f) { return f.entity_id === mvF.entity_id; })
      .sort(function (a, b) { return a.sort_order - b.sort_order; });
    var si = sibs.indexOf(mvF), sj = si + dir;
    if (sj < 0 || sj >= sibs.length) return;
    var other = sibs[sj], so1 = mvF.sort_order, so2 = other.sort_order;
    mvF.sort_order = so2; other.sort_order = so1;
    refreshColMgr(); render();
    Promise.all([
      api("field/update", { id: mvF.id, sort_order: so2 }),
      api("field/update", { id: other.id, sort_order: so1 })
    ]).catch(function (err) { toast(err.message, true); });
    return;
  }
  if (t.id === "condfmt-save") {
    var ruleRows = [].slice.call(document.querySelectorAll("#condfmt-rules [data-rule]"));
    var rules = ruleRows.map(function (row) {
      return { op: row.querySelector("[data-ruleop]").value,
               value: row.querySelector("[data-ruleval]").value,
               color: colorWithOpacity(row.querySelector("[data-rulecolor]").value,
                 row.querySelector("[data-ruleopacity]").value) };
    });
    var cfFieldId = t.dataset.fieldid, cfF = (DB.fields || []).filter(function (f) { return f.id === cfFieldId; })[0];
    var oldRules = JSON.parse(JSON.stringify(cfF && cfF.conditional_format || []));
    fieldMetaSet(cfFieldId, { conditional_format: rules }).then(function () {
      closeModal();
      histPush("edit conditional formatting",
        function () { return fieldMetaSet(cfFieldId, { conditional_format: oldRules }); },
        function () { return fieldMetaSet(cfFieldId, { conditional_format: rules }); });
    })
      .catch(function (err) { toast(err.message, true); });
    return;
  }
  if (t.id === "field-options-save") {
    var foFieldId = t.dataset.fieldid;
    var foInputs = [].slice.call(document.querySelectorAll("#field-options-rows [data-optval]"));
    var foOpts = foInputs.map(function (i) { return i.value.trim(); }).filter(Boolean);
    // A rename is an existing row whose text changed in place — a fresh
    // "+ Add option" row has no data-optorig, so it never qualifies (D146).
    var foRenames = foInputs.map(function (i) {
      return { from: i.dataset.optorig || "", to: i.value.trim() };
    }).filter(function (r) { return r.from && r.to && r.from !== r.to; });
    var foF = (DB.fields || []).filter(function (f) { return f.id === foFieldId; })[0];
    var foOldType = foF && foF.type, foOldOpts = JSON.parse(JSON.stringify((foF && foF.options) || []));
    var foNewType = foOpts.length ? "select" : "text";
    function applyRenames(list) {
      return Promise.all(list.map(function (r) {
        return api("field/rename-option", { id: foFieldId, from: r.from, to: r.to });
      }));
    }
    fieldMetaSet(foFieldId, { type: foNewType, options: foOpts })
      .then(function () { return applyRenames(foRenames); })
      .then(function () {
        closeModal();
        if (foRenames.length) reload();
        histPush("edit dropdown options",
          function () {
            return fieldMetaSet(foFieldId, { type: foOldType, options: foOldOpts })
              .then(function () { return applyRenames(foRenames.map(function (r) { return { from: r.to, to: r.from }; })); })
              .then(function () { if (foRenames.length) reload(); });
          },
          function () {
            return fieldMetaSet(foFieldId, { type: foNewType, options: foOpts })
              .then(function () { return applyRenames(foRenames); })
              .then(function () { if (foRenames.length) reload(); });
          });
      }).catch(function (err) { toast(err.message, true); });
    return;
  }
  if (t.dataset.addrow) {
    var arEnt = entityByKey(t.dataset.addrow);
    var arCall = (arEnt && arEnt.kind === "custom") ? api("record", { entity_id: arEnt.id })
      : api("grid/row", { grid: t.dataset.addrow });
    // Adding takes a moment (it reloads): the button is off meanwhile so a second click doesn't add a second row,
    // then the new row is scrolled into view with its first cell selected, ready to type in.
    t.disabled = true;
    arCall.then(function (row) {
      return reload().then(function () {
        var nid = row && row.id, td = nid && document.querySelector('tr [data-gridrowid="' + nid + '"]');
        var first = td && td.closest("tr").querySelector("td[data-field]");
        if (first) { first.scrollIntoView({ block: "nearest" }); selectCell(first); }
      });
    }).catch(function (err) { toast(err.message, true); })
      .then(function () { var b = document.querySelector('[data-addrow="' + t.dataset.addrow + '"]'); if (b) b.disabled = false; });
    return;
  }
  if (t.dataset.delrows) {
    var g = t.dataset.delrows, ids = (ROWSEL[g] || []).slice();
    if (!ids.length) { toast("Select rows first — click the numbers on the left", true); return; }
    /* Confirm before destroying data (Nate's ask, D50). */
    openModal('<div class="modal-hd"><h2>Delete ' + ids.length + ' Row' + (ids.length > 1 ? "s" : "") +
      '?</h2></div><div class="modal-body"><p style="font-size:var(--fs-body);color:var(--ink-2)">' +
      "This can&rsquo;t be undone. Rows still referenced elsewhere (e.g. a customer on an order) are kept and reported.</p></div>" +
      '<div class="modal-ft"><button class="btn" id="modal-cancel">Cancel</button>' +
      '<button class="btn del" id="confirm-del" data-delgrid="' + g + '">Delete ' + ids.length + "</button></div>");
    return;
  }
  if (t.dataset.delarchived) {
    var dag = t.dataset.delarchived, dids = (ROWSEL[dag] || []).slice(), dcfg = archiveConfigForGrid(dag);
    if (!dids.length) { toast("Select rows first — click the numbers on the left", true); return; }
    openModal('<div class="modal-hd"><h2>Delete ' + dids.length + " " + (dids.length === 1 ? dcfg.singular : dcfg.plural) +
      ' for good?</h2></div><div class="modal-body"><p style="font-size:var(--fs-body);color:var(--ink-2)">' +
      "This can&rsquo;t be undone. Anything an order, load or invoice still uses is kept in the archive and reported.</p></div>" +
      '<div class="modal-ft"><button class="btn" id="modal-cancel">Cancel</button>' +
      '<button class="btn del" id="confirm-archive-delete" data-archive-grid="' + dag + '">Delete ' + dids.length + "</button></div>");
    return;
  }
  if (t.id === "confirm-archive-delete") {
    var xg = t.dataset.archiveGrid, xids = (ROWSEL[xg] || []).slice(), failed = [];
    t.disabled = true;
    Promise.all(xids.map(function (id) {
      return api("database/delete", { grid: xg, id: id }).catch(function (err) {
        failed.push(/api_database_delete|PGRST202|Could not find the function/i.test(err.message || "") ?
          "Delete from the archive isn't switched on in the database yet (the SQL hasn't been run)." : err.message);
      });
    })).then(function () { ROWSEL[xg] = []; ROWSEL_ANCHOR[xg] = null; closeModal(); return reload(); }).then(function () {
      var okN = xids.length - failed.length;
      if (okN) toast("Deleted " + okN + (failed.length ? "; " + failed.length + " kept" : ""));
      if (failed.length) toast(failed[0], true);
    }).catch(function (err) { t.disabled = false; toast(err.message, true); });
    return;
  }
  if (t.dataset.archiverows) {
    var ag = t.dataset.archiverows, aids = (ROWSEL[ag] || []).slice(), archiveCfg = archiveConfigForGrid(ag);
    if (!aids.length) { toast("Select rows first — click the numbers on the left", true); return; }
    var restoring = t.dataset.archiveMode === "restore";
    var archiveNoun = aids.length === 1 ? archiveCfg.singular : archiveCfg.plural;
    openModal('<div class="modal-hd"><h2>' + (restoring ? "Restore" : "Archive") + " " + aids.length +
      " " + archiveNoun + '?</h2></div><div class="modal-body"><p style="font-size:var(--fs-body);color:var(--ink-2)">' +
      (restoring ? "They will return to the active database and new order pickers." :
        "They will leave the active database and new order pickers. Existing orders, documents, and reports stay intact.") +
      '</p></div><div class="modal-ft"><button class="btn" id="modal-cancel">Cancel</button>' +
      '<button class="btn pri" id="confirm-customer-archive" data-archive-grid="' + ag + '" data-archive-mode="' +
      (restoring ? "restore" : "archive") + '">' + (restoring ? "Restore " : "Archive ") + aids.length + "</button></div>");
    return;
  }
  /* Bulk Cancel/Delete for the order trackers (D159) — same numbered-gutter
     selection as the Database grids (ROWSEL), but routed through the real
     guarded order endpoints instead of a generic row delete, and filtered
     through the exact same eligibility checks the single-row Cancel/Delete
     buttons already use (canCancelOrder/canDeleteOrder) so a locked order
     (delivered/billed) in the selection is silently skipped, not errored. */
  if (t.dataset.orderdelrows) {
    var odg = t.dataset.orderdelrows, odSel = (ROWSEL[odg] || []).slice();
    var odIds = odSel.filter(function (id) { var o = order(id); return o && canDeleteOrder(o); });
    var odSkipped = odSel.length - odIds.length;
    if (!odSel.length) { toast("Select rows first — click the numbers on the left", true); return; }
    if (!odIds.length) { toast("Those stay on file: billed external orders and delivered bag orders with an order number can't be deleted", true); return; }
    var odDelivered = odIds.filter(function (id) { var o = order(id); return o && o.delivery_date; }).length;
    confirmModal("Permanently delete " + odIds.length + " order" + (odIds.length > 1 ? "s" : "") +
      "? Scheduler placement and attached documents are also deleted. This cannot be undone." +
      (odDelivered ? " " + odDelivered + (odDelivered > 1 ? " of them are" : " of them is") + " already delivered." : "") +
      (odSkipped ? " (" + odSkipped + " selected order" + (odSkipped > 1 ? "s stay" : " stays") + " on file because billed external orders and delivered bag orders with an order number can't be deleted.)" : ""),
      function () {
        var odFail = 0, odWhy = "";
        Promise.all(odIds.map(function (id) {
          return api("order/delete", { id: id }).catch(function (err) { odFail++; odWhy = err.message; });
        })).then(function () {
          STAGED = STAGED.filter(function (id) { return odIds.indexOf(id) < 0; });
          if (DRAWER_OID && odIds.indexOf(DRAWER_OID) >= 0) closeDrawer();
          ROWSEL[odg] = [];
          return reload();
        }).then(function () {
          var odOk = odIds.length - odFail;
          toast(odOk + " order" + (odOk === 1 ? "" : "s") + " deleted" + (odFail ? " · " + odFail + " could not be deleted: " + odWhy : ""), odFail > 0);
        }).catch(function (err) { toast(err.message, true); });
      }, "Delete " + odIds.length + " Order" + (odIds.length > 1 ? "s" : ""));
    return;
  }
  if (t.dataset.ordercancelrows) {
    var ocg = t.dataset.ordercancelrows, ocSel = (ROWSEL[ocg] || []).slice();
    var ocIds = ocSel.filter(function (id) { var o = order(id); return o && canCancelOrder(o); });
    var ocSkipped = ocSel.length - ocIds.length;
    if (!ocSel.length) { toast("Select rows first — click the numbers on the left", true); return; }
    if (!ocIds.length) { toast("Selected orders can't be cancelled (already cancelled, delivered, or billed)", true); return; }
    confirmModal("Cancel " + ocIds.length + " order" + (ocIds.length > 1 ? "s" : "") + "? You can restore them later." +
      (ocSkipped ? " (" + ocSkipped + " selected order" + (ocSkipped > 1 ? "s" : "") + " can't be cancelled and will be skipped.)" : ""),
      function () {
        var ocFail = 0, ocWhy = "";
        Promise.all(ocIds.map(function (id) {
          return api("order/cancel", { id: id, cancelled: true }).catch(function (err) { ocFail++; ocWhy = err.message; });
        })).then(function () {
          STAGED = STAGED.filter(function (id) { return ocIds.indexOf(id) < 0; });
          ROWSEL[ocg] = [];
          return reload();
        }).then(function () {
          var ocOk = ocIds.length - ocFail;
          toast(ocOk + " order" + (ocOk === 1 ? "" : "s") + " cancelled" + (ocFail ? " · " + ocFail + " could not be cancelled: " + ocWhy : ""), ocFail > 0);
        }).catch(function (err) { toast(err.message, true); });
      }, "Cancel " + ocIds.length + " Order" + (ocIds.length > 1 ? "s" : ""), false, "Never Mind");
    return;
  }
  if (t.dataset.deleteDoc) {
    var doc = (DB.documents || []).filter(function (d) { return d.id === t.dataset.deleteDoc; })[0];
    if (!doc) return;
    confirmModal('Permanently delete unmatched document "' + (doc.original_filename || "file") + '"? This cannot be undone.', function () {
      api("document/delete", { id: doc.id }).then(reload).then(function () { toast("Document deleted"); })
        .catch(function (err) { toast(err.message, true); });
    }, "Delete Document");
    return;
  }
  if (t.id === "confirm-del") {
    var dg = t.dataset.delgrid, dids = (ROWSEL[dg] || []).slice();
    var dgEnt = entityForGrid(dg), dgCustom = dgEnt && dgEnt.kind === "custom";
    Promise.all(dids.map(function (id) {
      return (dgCustom ? api("record/delete", { id: id }) : api("grid/row/delete", { grid: dg, id: id }))
        .catch(function (err) { toast(err.message, true); });
    })).then(function () { ROWSEL[dg] = []; closeModal(); return reload(); });
    return;
  }
  if (t.id === "confirm-customer-archive") {
    var restoringRows = t.dataset.archiveMode === "restore";
    var archiveGrid = t.dataset.archiveGrid, archiveIds = (ROWSEL[archiveGrid] || []).slice();
    t.disabled = true;
    Promise.all(archiveIds.map(function (id) {
      return api("database/archive", { grid: archiveGrid, id: id, archived: !restoringRows });
    })).then(function () {
      ROWSEL[archiveGrid] = []; ROWSEL_ANCHOR[archiveGrid] = null;
      closeModal();
      return reload();
    }).then(function () {
      var cfg = archiveConfigForGrid(archiveGrid);
      toast((restoringRows ? "Restored " : "Archived ") + archiveIds.length + " " +
        (archiveIds.length === 1 ? cfg.singular : cfg.plural));
    }).catch(function (err) { t.disabled = false; toast(err.message, true); });
    return;
  }
  if (t.id === "col-save") {
    var label = ($("#modal [data-cf=label]").value || "").trim();
    if (!label) { toast("Column name is required", true); return; }
    var body = { label: label, type: $("#modal [data-cf=type]").value,
      options: ($("#modal [data-cf=options]").value || "").split(",").map(function (s) { return s.trim(); }).filter(function (s, i, a) { return s && a.map(function (x) { return x.toLowerCase(); }).indexOf(s.toLowerCase()) === i; }) };
    var call;
    if (t.dataset.colid) { body.id = t.dataset.colid; call = api("grid/column/update", body); }
    else { body.grid = t.dataset.grid; call = api("grid/column", body); }
    call.then(reload).then(function () { closeModal(); }).catch(function (err) { toast(err.message, true); });
    return;
  }
  if (t.id === "col-delete") {
    // Asks first, the same as Delete column in the right-click menu.
    var cdId = t.dataset.colid, cdName = ($("#modal [data-cf=label]") || {}).value || "this column";
    confirmModal('Delete column "' + cdName + '"? Its data is lost.', function () {
      api("grid/column/delete", { id: cdId }).then(reload).catch(function (err) { toast(err.message, true); });
    }, "Delete Column");
    return;
  }
  if (t.id === "field-save") {
    var flabel = ($("#modal [data-cf=label]").value || "").trim();
    if (!flabel) { toast("Field name is required", true); return; }
    api("field", { entity_id: t.dataset.entityid, label: flabel, type: $("#modal [data-cf=type]").value,
      options: ($("#modal [data-cf=options]").value || "").split(",").map(function (s) { return s.trim(); }).filter(function (s, i, a) { return s && a.map(function (x) { return x.toLowerCase(); }).indexOf(s.toLowerCase()) === i; }) })
      .then(reload).then(function () { closeModal(); }).catch(function (err) { toast(err.message, true); });
    return;
  }
  if (t.id === "db-save") {
    var dbName = ($("#modal [data-cf=name]").value || "").trim();
    if (!dbName) { toast("Database name is required", true); return; }
    api("entity", { name: dbName }).then(function (ent) {
      return reload().then(function () { SEC = "database"; SUB = entityKey(ent); render(); closeModal(); });
    }).catch(function (err) { toast(err.message, true); });
    return;
  }
  if (t.id === "modal-cancel") { if (modalDismissOk()) closeModal(); return; }
  if (t.id === "modal-save") {
    var cd = { kind: t.dataset.custkind };
    [].forEach.call(document.querySelectorAll("#modal [data-cf]"), function (f) {
      cd[f.dataset.cf] = f.type === "checkbox" ? f.checked : f.value;
    });
    if (!cd.name || !cd.name.trim()) { toast("Name is required", true); return; }
    cd.name = cd.name.trim();
    // Miles boxes take a number only (letters used to come back as a raw database error).
    var badMiles = ["standard_miles", "miles_from_umatilla"].filter(function (k) { return cd[k] != null && String(cd[k]).trim() !== "" && !/^\s*\d+(\.\d+)?\s*$/.test(String(cd[k]).replace(/,/g, "")); })[0];
    if (badMiles) { toast((badMiles === "standard_miles" ? "Miles" : "Umatilla Miles") + " must be a number, like 42 or 42.5.", true); return; }
    ["standard_miles", "miles_from_umatilla"].forEach(function (k) { if (cd[k] != null) cd[k] = String(cd[k]).replace(/,/g, "").trim(); });
    if (cd.ap_email && cd.ap_email.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cd.ap_email.trim())) { toast("AP email doesn't look like an email address.", true); return; }
    var custGrid = t.dataset.custkind === "external" ? "external" : "bagger";
    var dupKey = cd.name.trim().toLowerCase().replace(/\s+/g, " ");
    var dup = (DB.parties || []).filter(function (p) { return String(p.name || "").trim().toLowerCase().replace(/\s+/g, " ") === dupKey; })[0];
    if (dup) {
      var where = dup.is_broker && dup.broker_archived_at ? "in the archived external customers" : dup.is_broker ? "in external customers" : dup.is_customer ? "in bagger customers" : "in the database";
      toast("\u201c" + dup.name + "\u201d already exists " + where + ". Open that row instead of adding it again.", true); return;
    }
    if (t.disabled) return; t.disabled = true;      // a second click while saving must not add it twice
    var custTarget = MODAL_CUST_TARGET, newPartyId = null;
    api("customer", cd).then(function (party) { newPartyId = party.id; return saveCustomFields(custGrid, "parties", party.id, cd); })
      .then(function () {
        // Opened from an order's Customer / Broker box: put the new one on that order too.
        if (!custTarget || !custTarget.oid) return null;
        var body = { id: custTarget.oid }; body[custTarget.field] = newPartyId;
        return api("order/update", body).then(function (row) { patchOrderLocal(custTarget.oid, row); });
      })
      .then(reload).then(function () {
        MODAL_CUST_TARGET = null; closeModal();
        if (custTarget && custTarget.oid && DRAWER_OID === custTarget.oid) openOrder(custTarget.oid);
        toast(custTarget && custTarget.oid ? "\u201c" + cd.name + "\u201d added and put on this order" : "Customer added");
      })
      .catch(function (err) { t.disabled = false; toast(/parties_name|duplicate key/i.test(err.message || "") ? "A customer with that name already exists." : err.message, true); });
    return;
  }
  if (t.id === "modal-save-loc") {
    var ld = {};
    [].forEach.call(document.querySelectorAll("#modal [data-cf]"), function (f) {
      ld[f.dataset.cf] = f.type === "checkbox" ? f.checked : f.value;
    });
    if (!ld.name || !ld.name.trim()) { toast("Company Name is required", true); return; }
    if (ld.state && /^\s*[a-z]{2}\s*$/i.test(ld.state)) ld.state = ld.state.trim().toUpperCase();   // "or" -> "OR"
    var locTarget = MODAL_LOC_TARGET, stopTarget = null, newLocId = null; MODAL_LOC_TARGET = null;
    // A drawer stop box ("stop:…") finishes through the route save instead.
    if (locTarget && /^stop:/.test(locTarget.field)) { stopTarget = locTarget; locTarget = null; }
    var lkey = function (v) { return String(v || "").trim().toLowerCase().replace(/\s+/g, " "); };
    var ldup = (DB.locations || []).filter(function (l) {
      return lkey(l.name) === lkey(ld.name) && lkey(l.address) === lkey(ld.address) && lkey(l.city) === lkey(ld.city) && lkey(l.state) === lkey(ld.state);
    })[0];
    if (ldup) { MODAL_LOC_TARGET = locTarget || stopTarget; toast("\u201c" + ldup.name + "\u201d is already on the Pick/Drop List with that address.", true); return; }
    if (t.disabled) return; t.disabled = true;
    api("location", ld).then(function (loc) {
      newLocId = loc.id;
      return saveCustomFields("pickdrop", "locations", loc.id, ld).then(function () {
        // Opened from a drawer/tracker combo's "+Create" — finish the pick
        // too, so confirming this popup is the whole action (Nate: "add
        // locations to my pick and drop list right then and there").
        if (!locTarget) return null;
        var body = { id: locTarget.oid }; body[locTarget.field] = loc.id;
        return api("order/update", body);
      });
    }).then(reload).then(function () {
      closeModal(); toast(locTarget || stopTarget ? "Location added and set" : "Location added");
      var tgt = locTarget || stopTarget;
      if (tgt) delete LOC_TYPED[tgt.oid + "|" + tgt.field];
      // Carry on in that row's Appointment, like picking a place from the list does.
      var ri = tgt ? (/^stop:(\d+)$/.exec(tgt.field) || [])[1] || (tgt.field === "pickup_location_id" ? "0" : tgt.field === "delivery_location_id" ? "1" : null) : null;
      var apptSel = ri != null ? '[data-stopappt="' + ri + '"]' : null;
      if (stopTarget) drawerStopPick(stopTarget.oid, stopTarget.field, newLocId, apptSel);
      else if (locTarget && DRAWER_OID === locTarget.oid) routeReopen(locTarget.oid, apptSel);
    })
      .catch(function (err) { t.disabled = false; toast(err.message, true); });
    return;
  }
  if (t.id === "modal-save-dept") {
    var dd = {};
    [].forEach.call(document.querySelectorAll("#modal [data-cf]"), function (f) {
      dd[f.dataset.cf] = f.type === "checkbox" ? f.checked : f.value;
    });
    if (!dd.name || !dd.name.trim()) { toast("Department name is required", true); return; }
    api("department", dd).then(function (dept) { return saveCustomFields("departments", "departments", dept.id, dd); })
      .then(reload).then(function () { closeModal(); toast("Department added"); })
      .catch(function (err) { toast(err.message, true); });
    return;
  }
  if (t.dataset.sec) { SEC = t.dataset.sec; SUB = subsOf(SEC)[0].k; SEL = null; render(); return; }
  /* Re-rendering #subs on every click replaces the tab node, which stops the
     browser from ever firing dblclick (the two clicks land on different nodes).
     Clicking the already-active tab is a no-op, so double-click-to-rename works
     on the current sheet tab (D77). */
  if (t.dataset.sub) {
    if (SUB === t.dataset.sub) return;
    SUB = t.dataset.sub; SEL = null; render(); return;
  }
  if (t.dataset.open) { openOrder(t.dataset.open); return; }
  if (t.dataset.pkgrow) { doPackage(t.dataset.pkgrow, "merged").catch(pkgFailed); return; }
  if (t.dataset.pkg) { if (DRAWER_OID) doPackage(DRAWER_OID, t.dataset.pkg).catch(pkgFailed); return; }
  if (t.dataset.billDone) { billDone(t.dataset.billDone); return; }
  if (t.dataset.billDl) {
    var dlId = t.dataset.billDl;
    doPackage(dlId, "merged").then(function () { askMarkBilled([dlId]); }).catch(pkgFailed);
    return;
  }
  if (t.id === "bill-dl-sel") { billBatch(); return; }
  if (t.id === "bill-done-sel") { billDoneMany(); return; }
  if (t.id === "bill-combine-sel") { groupMerge(); return; }
  if (t.dataset.reopenBill) {
    var roid = t.dataset.reopenBill;
    billOrder(roid, false).then(reload).then(function () {
      toast("Reopened for billing");
      histPush("reopen billing",
        function () { return billOrder(roid, true).then(reload); },
        function () { return billOrder(roid, false).then(reload); });
    }).catch(function (e) { toast(e.message, true); });
    return;
  }
  if (t.dataset.stage) {
    e.stopPropagation();
    // Client-only (STAGED is never persisted server-side, D51) — a full
    // render() here used to rebuild the whole tracker and reset its .pad
    // scroll to the top on every single click (D195, Nate: "if i hit stage
    // on a load it brings me back to the top of the page"). Just remove
    // each newly-staged row's own Stage button and refresh the (separate,
    // self-contained) Staging rail instead.
    //
    // Bulk (Nate: "bulk select and hit stage on one of the selections and
    // have it stage all of them") — if this row is part of the tracker's
    // current numbered-gutter selection, stage every selected order that's
    // still eligible, not just the one clicked; an ineligible row in the
    // selection (already staged/scheduled/delivered/etc.) is silently
    // skipped, same convention as the bulk Cancel/Delete buttons.
    var stageOid = t.dataset.stage;
    var stageTr = t.closest("tr");
    var stageGut = stageTr && stageTr.querySelector("[data-rowsel]");
    var stageGrid = stageGut ? stageGut.dataset.rowsel.split("|")[0] : null;
    var stageSel = stageGrid ? (ROWSEL[stageGrid] || []) : [];
    var stageTargets = stageSel.indexOf(stageOid) >= 0 ? stageSel.slice() : [stageOid];
    var pm = placement(), stagedCount = 0;
    stageTargets.forEach(function (id) {
      var o = order(id);
      if (!o || !canStageOrder(o, pm[id]) || STAGED.indexOf(id) >= 0) return;
      STAGED.push(id); stagedCount++;
      var btn = document.querySelector('[data-stage="' + id + '"]');
      if (btn) {
        // D211: Stage is the joined control's final segment. Fold its width to
        // zero before removal so the control closes inward instead of popping
        // away and leaving an apparent empty slot.
        btn.disabled = true;
        btn.classList.add("folding");
        (function (foldingBtn) {
          setTimeout(function () { if (foldingBtn.parentNode) foldingBtn.remove(); }, 170);
        })(btn);
      }
    });
    if (stageGrid && stageSel.length) { ROWSEL[stageGrid] = []; paintRowSel(stageGrid, document); }
    renderRail();
    if (stagedCount > 1) toast(stagedCount + " orders staged");
    return;
  }
  if (t.dataset.restoreOrder) {
    e.stopPropagation();
    var restoreId = t.dataset.restoreOrder, keepRestoreDrawer = DRAWER_OID === restoreId;
    api("order/cancel", { id: restoreId, cancelled: false }).then(reload).then(function () {
      if (keepRestoreDrawer) openOrder(restoreId);
      toast("Order restored");
    }).catch(function (err) { toast(err.message, true); });
    return;
  }
  if (t.dataset.report) {
    var url = "report/" + t.dataset.report, suffix = "", qp = [];
    /* Any report card can carry From/To date pickers — read them from the
       clicked button's own card (D40). */
    var card = t.closest && t.closest(".card");
    var fi = card && card.querySelector("[data-repfrom]");
    var ti = card && card.querySelector("[data-repto]");
    // The smart-date inputs (D151) keep .value as the pretty MM/DD/YYYY
    // display always — the real ISO lives in data-last-iso.
    var fiIso = fi && fi.dataset.lastIso, tiIso = ti && ti.dataset.lastIso;
    if (fiIso) { qp.push("from=" + fiIso); suffix = "_" + fiIso; }
    if (tiIso) { qp.push("to=" + tiIso); suffix += "_" + tiIso; }
    if (qp.length) url += "?" + qp.join("&");
    api(url).then(function (j) {
      // _csv() (server.py) returns a bare "" for zero matching rows — not
      // even a header line — so this was the only reliable signal (D260,
      // found live: exporting Internal Freight Transfer with a date range
      // that matched nothing silently saved a real, totally empty 0-byte
      // file to Downloads while still toasting "Exported ..." as if it had
      // worked). Report it instead of writing/announcing an empty file.
      if (!j.csv) { toast("No data for that range", true); return; }
      var fn = "dept12_" + t.dataset.report + suffix + ".csv";
      saveBlob(fn, new TextEncoder().encode(j.csv), "text/csv");
      toast("Exported " + fn);
    }).catch(function (e) { toast(e.message, true); });
    return;
  }
  if (t.id === "navtoggle") { toggleSideNav(); return; }
  if (t.dataset.navcycle) { cycleNavSub(parseInt(t.dataset.navcycle, 10)); return; }
  if (t.dataset.navsec) { toggleNavSection(t.dataset.navsec); return; }
  if (t.dataset.navto) {
    var nv = t.dataset.navto.split("|");
    SEC = nv[0]; SUB = nv[1]; SEL = null; MOBILE_NAV_OPEN = false; render(); return;
  }
  if (t.id === "profile-btn") { openProfileMenu(); return; }
  if (t.dataset.profile === "help") { closeProfileMenu(); helpFaqModal(); return; }
  if (t.dataset.profile === "signout") {
    closeProfileMenu();
    dashboardAuth.signOut().then(function () { location.reload(); })
      .catch(function (e) { toast(e.message, true); });
    return;
  }
  if (t.dataset.accentPick) {
    setAccentPref(t.dataset.accentPick); CUSTOM_ACCENT_OPEN = false; render(); return;
  }
  if (t.dataset.customAccentToggle) {
    CUSTOM_ACCENT_OPEN = !CUSTOM_ACCENT_OPEN; render(); return;
  }
  if (t.dataset.accentSave) {
    if (accentIsPreset(PREFS.accent)) { toast("That color is already in the palette"); return; }
    if (SAVED_ACCENTS.some(function (hex) { return normalizeHex(hex) === normalizeHex(PREFS.accent); })) { toast("Color already saved"); return; }
    if (!saveAccent(PREFS.accent)) { toast("Choose a readable color first", true); return; }
    render(); toast("Color saved"); return;
  }
  if (t.dataset.accentForget) {
    forgetAccent(t.dataset.accentForget); render(); toast("Saved color removed"); return;
  }
  if (t.dataset.schedsizeReset) {
    setPref("rowHeight", 96); setPref("colWidth", 150); render(); toast("Scheduler size reset"); return;
  }
  if (t.dataset.numberingSave) {
    var numberingBody = {
      internal_pattern: ($("#numbering-internal-pattern").value || "").trim(),
      internal_department: ($("#numbering-internal-dept").value || "").trim(),
      external_pattern: ($("#numbering-external-pattern").value || "").trim(),
      external_department: ($("#numbering-external-dept").value || "").trim()
    };
    api("admin/order-number-settings", numberingBody).then(function (saved) {
      DB.order_number_settings = saved; render(); toast("Order numbering saved");
    }).catch(function (err) { toast(err.message, true); });
    return;
  }
  if (t.dataset.screc) { RECORDING = RECORDING === t.dataset.screc ? null : t.dataset.screc; render(); return; }
  if (t.dataset.screset) {
    var sc = SHORTCUTS.filter(function (x) { return x.id === t.dataset.screset; })[0];
    if (sc) { KEYMAP[sc.id] = sc.def; saveKeymap(); render(); }
    return;
  }
  if (t.dataset.scresetall) {
    BASE_SHORTCUTS.forEach(function (x) { KEYMAP[x.id] = x.def; }); saveKeymap(); render();
    toast("Shortcuts reset to defaults"); return;
  }
  if (t.id === "sync-all") { runSyncAll(t); return; }
  if (t.id === "ifr-toggle") {
    var ib = document.getElementById("ifr-bar"), iopen = ib.classList.toggle("closed") === false;
    IFR_OPEN = iopen;
    try { localStorage.setItem("ifrOpen", iopen ? "1" : "0"); } catch (x) {}
    t.setAttribute("aria-expanded", iopen); t.title = (iopen ? "Hide" : "Show") + " internal rate"; t.textContent = iopen ? ">" : "<";
    return;
  }
  if (t.dataset.frreset) {
    var frOid = t.dataset.frreset;
    api("freight", { order_id: frOid, reset_miles: true }).then(function (row) {
      var o = order(frOid); if (o && row) for (var k in row) o[k] = row[k];
      repaintFreightCell(frOid, "miles");
    }).catch(function (err) { toast(err.message, true); });
    return;
  }
  if (t.dataset && t.dataset.pubTruck) { publishTruckAsk(t.dataset.pubTruck); return; }
  if (t.id === "push-driver-tabs") {
    // Publish Schedule: saves what drivers and the bag plant see.
    if (t.disabled) return;
    t.disabled = true;
    toast("Publishing the schedule…");
    api("sheets/push-driver-tabs", { start_date: CW_START, days: CW_DAYS })
      .then(function (r) {
        // The publish stamps loads.pushed_at server-side, which flips external
        // chips over to the truck's driver-color tint (pushColorFor); reload so
        // the Scheduler/Current Week/Driver Tabs show it right away.
        return reload().then(function () {
          if (r.published_at) { try { localStorage.setItem("cwAdoptedAt", r.published_at); } catch (e) { /* private mode */ } }
          DRIVER_SIG = "x"; loadDriverActivity(); PUB.at = 0; PUB.n = 0; PUB.dirty = {};
          toast("Schedule published · " + r.pushed.length + " driver tab(s)");
        });
      })
      .catch(function (err) { toast(err.message, true); })
      .then(function () { t.disabled = false; var b = $("#push-driver-tabs"); if (b) b.disabled = false; });
    return;
  }
  if (t.id === "jump-btn") { jumpTo($("#jump").dataset.lastIso || ""); return; }
  if (t.id === "today-jump") { jumpTo(TODAY); return; }
  if (t.id === "logo-home") { runShortcut("today"); return; }
  if (t.id === "new-order") { newExternalBlank(); return; }
  if (t.id === "xfer-add") { addTransferOrder(); return; }
  if (t.id === "xfer-bulk") { bulkTransferModal(); return; }
  if (t.id === "xfer-save-bulk") {
    var xn = parseInt($('#modal [data-cf="count"]').value, 10);
    if (!xn || xn < 1) { toast("Enter how many orders to add", true); return; }
    api("order/transfer", { count: xn }).then(function (r) {
      closeModal(); AUTOSTAGE_OFF = true;
      return reload().then(function () { toast(r.created + " orders added"); });
    }).catch(function (err) { toast(err.message, true); });
    return;
  }
  if (t.id === "add-truck") { addTruckModal(); return; }
  if (t.id === "add-driver") { addDriverModal(); return; }
  if (t.id === "modal-save-driver") {
    var dv = {};
    [].forEach.call(document.querySelectorAll("#modal [data-cf]"), function (f) { dv[f.dataset.cf] = f.value.trim(); });
    if (!dv.full_name) { toast("Full name is required", true); return; }
    var dup = (DB.drivers || []).filter(function (d) { return String(d.full_name || "").trim().toLowerCase() === dv.full_name.toLowerCase(); })[0];
    if (dup) { toast(dv.full_name + " is already a driver", true); return; }
    api("driver", { full_name: dv.full_name }).then(function (row) {
      var id = row && row.id, steps = Promise.resolve();
      if (id && dv.employee_no) steps = steps.then(function () { return api("driver/employee-no", { driver_id: id, employee_no: dv.employee_no }); });
      if (id && dv.phone) steps = steps.then(function () { return api("driver/phone", { driver_id: id, phone: empTidyPhone(dv.phone) }); });
      return steps;
    }).then(function () { EMP.at = 0; }).then(reload).then(function () { closeModal(); toast(dv.full_name + " added. Put them on a truck from the Truck box below."); })
      .catch(function (err) { toast(err.message, true); });
    return;
  }
  if (t.id === "modal-save-truck") {
    var trd = {};
    [].forEach.call(document.querySelectorAll("#modal [data-cf]"), function (f) {
      trd[f.dataset.cf] = f.type === "checkbox" ? f.checked : f.value;
    });
    if (!trd.number || !trd.number.trim()) { toast("Truck # is required", true); return; }
    var newTruckId;
    api("truck", { number: trd.number.trim(), eq: (trd.eq || "").trim() || "F" }).then(function (truck) {
      newTruckId = truck.id;
      if (trd.driver_name && trd.driver_name.trim())
        return api("truck/driver", { truck_id: truck.id, driver_name: trd.driver_name.trim() });
    }).then(function () { return saveCustomFields("fleet", "trucks", newTruckId, trd); })
      .then(reload).then(function () { closeModal(); toast("Truck added — Scheduler rebuilt"); })
      .catch(function (err) { toast(err.message, true); });
    return;
  }
  if (t.id === "add-pickdrop") { addLocationModal(); return; }
  if (t.id === "add-department") { addDepartmentModal(); return; }
  if (t.id === "int-bulk") { bulkInternalModal(); return; }
  if (t.id === "int-save-bulk") {
    // D233: bulk reserve now takes an inclusive number range (Nate: "order
    // number start and order number end and it inputs them all in there")
    // instead of a count — same /api/internal-order call either way, just
    // computed from the range here instead of typed directly.
    var bm = $('#modal [data-cf="month"]').value;
    var by = ($('#modal [data-cf="year"]').value || "").trim() || TODAY.slice(0, 4);
    var bs = parseInt($('#modal [data-cf="start"]').value, 10);
    var be = parseInt($('#modal [data-cf="end"]').value, 10);
    if (!/^\d{4}$/.test(by)) { toast("Enter a four-digit year", true); return; }
    if (!bs || bs < 1) { toast("Enter a starting number", true); return; }
    if (!be || be < bs) { toast("Enter an ending number at or after the starting number", true); return; }
    api("internal-order", { month: bm + by, count: be - bs + 1, start: bs }).then(function (r) {
      if (availableYears().indexOf(+by) >= 0) YEAR = +by;  // jump to the year we just filled
      closeModal(); AUTOSTAGE_OFF = true;
      return reload().then(function () {
        toast(r.created + " numbers reserved (" + r.first + "…" + r.last + ")");
      });
    }).catch(function (e) { toast(e.message, true); });
    return;
  }
  if (t.dataset.tsort) {
    if (e.detail >= 2) return;           // the second click of a double-click: a double-click sorts once, like one click
    var tp = t.dataset.tsort.split("|"), tg = TSORT_GROUP[tp[0]], cur = TSORT[tg];
    if (!cur || cur.key !== tp[1]) TSORT[tg] = { key: tp[1], dir: 1 };
    else if (cur.dir === 1) cur.dir = -1;
    else delete TSORT[tg];
    delete TRACKER_COLLAPSED_SHOWN[tg];
    render(); return;
  }
  if (t.dataset.trackerCollapse) {
    var tck = t.dataset.trackerCollapse;
    TRACKER_COLLAPSED_OPEN[tck] = !TRACKER_COLLAPSED_OPEN[tck];
    // Collapsing again resets how many rows would show next time (D235) —
    // reopening a group always starts back at one page, not wherever
    // "Show more" had grown it to.
    if (!TRACKER_COLLAPSED_OPEN[tck]) delete TRACKER_COLLAPSED_SHOWN[tck];
    motionCollapse(t, tck, !TRACKER_COLLAPSED_OPEN[tck]); return;
  }
  if (t.dataset.trackerCollapseMore) {
    var tcm = t.dataset.trackerCollapseMore;
    TRACKER_COLLAPSED_SHOWN[tcm] = (TRACKER_COLLAPSED_SHOWN[tcm] || TRACKER_COLLAPSE_PAGE) + TRACKER_COLLAPSE_PAGE;
    render(); return;
  }
  if (t.id === "int-add") { newBagPanel(); return; }
  if (t.dataset.nodelivery) {
    var io = order(t.dataset.nodelivery), nextStage = io.stage === "cancelled" ? "ordered" : "cancelled";
    api("order/update", { id: t.dataset.nodelivery, stage: nextStage })
      .then(reload).catch(function (err) { toast(err.message, true); });
    return;
  }
  if (t.dataset.copyOrder) { copyOrderRun(t.dataset.copyOrder); return; }
});
// Copy an order (side window, trackers, the Staging right-click menu): a new order with the same details, then open it.
function copyOrderRun(oid) {
  if (typeof PLACE_INTO !== "undefined") PLACE_INTO = null;   // a copy is never the order a cell's New order was waiting for
  api("order/copy", { order_id: oid }).then(function (o) {
    return reload().then(function () {
      openOrder(o.id);
      toast(o.is_transfer ? "Copied as " + ((order(o.id) || o).transfer_no || "a new IF #") + "." :
        (o.kind === "internal" ? "Copied — fill in the new order #." :
          "Copied — fill in the new load # and order # when the rate comes in."));
    });
  }).catch(function (err) { toast(err.message, true); });
}
document.addEventListener("change", function (e) {
  /* Internal Freight drawer's department picker (D127) — instant chip-
     preview update the moment a department is picked, same as text fields
     already get live via the input listener below. The actual save still
     waits for blur (its own dedicated data-transferdept handler) — this is
     preview-only, no network call, so it can't race that save's rebuild. */
  if (e.target.dataset && e.target.dataset.transferdept && DRAWER_OID) {
    var tO = order(e.target.dataset.transferdept);
    if (tO) {
      var tDept = departmentById(e.target.value);
      tO.transfer_department_id = e.target.value || null;
      tO.transfer_department_name = tDept ? tDept.name : null;
      refreshDrawerChipPreview(); refreshDrawerTitle(e.target.dataset.transferdept); refreshXferSwatch(tO);
    }
  }
  if (e.target.dataset && e.target.dataset.group) {
    // The ticked rows on Billing: each count button is looked up on its own, so a missing one never stops the others.
    var id = e.target.dataset.group, i = GROUP.indexOf(id);
    if (e.target.checked && i < 0) GROUP.push(id); else if (!e.target.checked && i >= 0) GROUP.splice(i, 1);
    var dlSelBtn = $("#bill-dl-sel"); if (dlSelBtn) dlSelBtn.textContent = "Download Selected (" + GROUP.length + ")";
    var doneSelBtn = $("#bill-done-sel"); if (doneSelBtn) doneSelBtn.textContent = "Mark Billed (" + GROUP.length + ")";
    var combSelBtn = $("#bill-combine-sel"); if (combSelBtn) combSelBtn.textContent = "Combine Into One PDF (" + GROUP.length + ")";
  }
  if (e.target.id === "year-pick") {
    if (e.target.value === "__add__") { addNextYear(); return; }
    YEAR = +e.target.value; schedNode = null; render(); return;
  }
  if (e.target.dataset && e.target.dataset.oedit) {
    var ov = {}, ofield = e.target.dataset.field, oo = order(e.target.dataset.oedit);
    // Smart-date fields (D152) keep .value as the pretty MM/DD/YYYY display
    // always — the real ISO lives in data-last-iso.
    var onext = e.target.type === "checkbox" ? e.target.checked :
      e.target.dataset.smartdate !== undefined ? (e.target.dataset.lastIso || "") : e.target.value;
    var oprev = oo ? oo[ofield] : null;
    ov.id = e.target.dataset.oedit; ov[ofield] = onext;
    api("order/update", ov).then(function (row) {
      // Update the local model in place instead of reload() — a full re-render on
      // every field blur destroyed the input you were tabbing INTO, so tab-through
      // was broken (D84). The typed value already shows; the model stays in sync.
      var o = order(ov.id); if (o && row) { for (var rk in row) o[rk] = row[rk]; patchOrderLocal(ov.id, null); }
      applyOrderFkDenorm(o, ofield, onext);
      // Repaint just the STAGED rail (its own DOM subtree, untouched by the
      // tracker grid) so a chip already visible there picks up the new name
      // right away — not a full render(), which would rebuild the very
      // <select> being tabbed through and break tab-through (D84).
      renderRail();
      // The same box can be on screen twice (the tracker row and the open side window): keep the other copy in step.
      [].forEach.call(document.querySelectorAll('[data-oedit="' + ov.id + '"][data-field="' + ofield + '"]'), function (twin) {
        if (twin === e.target || twin === document.activeElement || twin.dataset.smartdate !== undefined) return;
        if (twin.type === "checkbox") twin.checked = !!onext; else if (twin.value !== String(onext == null ? "" : onext)) twin.value = onext == null ? "" : onext;
      });
      // The chip shows several of these fields (TARP flag, order and load
      // numbers, pallets…): repaint every copy of it, and the one at the top
      // of an open side window, so a change appears right away.
      var onSched = schedValueForOrder(ov.id);
      if (onSched) repaintCell(onSched.key);
      refreshDrawerChipPreview();
      // Bag Orders is auto-sorted by order # (D156) — reposition the row's
      // <tr> in place rather than a full render(), same tab-through concern.
      if (ofield === "rexius_order_no" && o && o.kind === "internal") resortInternalTrackerRow(ov.id);
      histPush("edit " + ofield,
        function () { return orderFieldSet(ov.id, ofield, oprev); },
        function () { return orderFieldSet(ov.id, ofield, onext); });
    }).catch(function (err) { toast(err.message, true); });
  }
  if (e.target.dataset && e.target.dataset.assignTruck) {
    api("assign-truck", { truck_id: e.target.dataset.assignTruck, driver_id: e.target.value || null })
      .then(reload).catch(function (err) { toast(err.message, true); });
  }
  /* Unmatched-document queue: attach a doc to the chosen order (Phase 4). */
  if (e.target.dataset && e.target.dataset.attachDoc && e.target.value) {
    api("document/attach", { id: e.target.dataset.attachDoc, order_id: e.target.value })
      .then(reload).then(function () { toast("Document attached"); })
      .catch(function (err) { toast(err.message, true); });
  }
  /* Fleet equipment <select> and driver color picker (D39) — post the one
     changed field to /api/row, same validation path as spreadsheet cells. */
  if (e.target.dataset && e.target.dataset.rowtable) {
    var rowfield = e.target.dataset.rowfield, sel = e.target;
    var rowArr = { parties: DB.parties, locations: DB.locations, trucks: DB.trucks, drivers: DB.drivers,
                   departments: DB.departments }[sel.dataset.rowtable] || [];
    var rowObj = rowArr.filter(function (x) { return x.id === sel.dataset.rowid; })[0];
    var rowPrev = rowObj ? rowObj[rowfield] : null, rowNext = sel.value;
    var rv = {}; rv[rowfield] = sel.value;
    api("row", { table: sel.dataset.rowtable, id: sel.dataset.rowid, values: rv })
      .then(function (row) {
        patchLocalRow(sel.dataset.rowtable, sel.dataset.rowid, row);
        // designationSelect() tints its own background with the chosen category's
        // color (D72) — repaint just that, since we skip the full re-render (D87).
        if (rowfield === "category_id") {
          var col = designationRuleColor(sel.value);
          sel.style.background = col; sel.style.color = col ? textOn(col) : "";
          refreshDrawerChipPreview();
        }
        histPush("edit " + rowfield,
          function () { return gridCellSet(sel.dataset.rowtable, sel.dataset.rowid, rowfield, rowPrev).then(render); },
          function () { return gridCellSet(sel.dataset.rowtable, sel.dataset.rowid, rowfield, rowNext).then(render); });
      }).catch(function (err) { toast(err.message, true); });
  }
  /* Custom dropdown/checkbox cells (D47) save to the row's JSONB. */
  if (e.target.dataset && e.target.dataset.cust) {
    if (e.target.tagName === "INPUT" && e.target.type !== "checkbox") return;
    var cp = e.target.dataset.cust.split("|");
    var cv = e.target.type === "checkbox" ? (e.target.checked ? "true" : "") : e.target.value;
    var ca = { parties: DB.parties, locations: DB.locations, trucks: DB.trucks,
               departments: DB.departments }[cp[0]] || [];
    var co = ca.filter(function (x) { return x.id === cp[1]; })[0], cpv = co && co.custom ? co.custom[cp[2]] : "";
    customValueSet(cp[0], cp[1], cp[2], cv).then(function () {
      histPush("edit custom field",
        function () { return customValueSet(cp[0], cp[1], cp[2], cpv); },
        function () { return customValueSet(cp[0], cp[1], cp[2], cv); });
    }).catch(function (err) { toast(err.message, true); });
  }
  /* Custom-database dropdown/checkbox cells (D85 Phase 2) save to the
     record's JSONB, keyed by the field's stable id. */
  if (e.target.dataset && e.target.dataset.recfield) {
    var rp = e.target.dataset.recfield.split("|");
    var rcv = e.target.type === "checkbox" ? (e.target.checked ? "true" : "") : e.target.value;
    var rr = (DB.records || []).filter(function (x) { return x.id === rp[0]; })[0];
    var rpv = rr && rr.data ? rr.data[rp[1]] : "";
    recordValueSet(rp[0], rp[1], rcv).then(function () {
      histPush("edit record field",
        function () { return recordValueSet(rp[0], rp[1], rpv); },
        function () { return recordValueSet(rp[0], rp[1], rcv); });
    }).catch(function (err) { toast(err.message, true); });
  }
  /* Row-select checkbox (D47) — highlight the row. */
  if (e.target.dataset && e.target.dataset.rowsel) {
    var rtr = e.target.closest("tr"); if (rtr) rtr.classList.toggle("selrow", e.target.checked);
  }
  /* Manage-columns hide/show checkbox (D85 Phase 1). */
  if (e.target.dataset && e.target.dataset.colvis) {
    var cvF = (DB.fields || []).filter(function (f) { return f.id === e.target.dataset.colvis; })[0];
    var hidden = !e.target.checked;
    if (cvF) cvF.hidden = hidden;
    render();
    api("field/update", { id: e.target.dataset.colvis, hidden: hidden }).catch(function (err) { toast(err.message, true); });
  }
  if (e.target.id === "cw-days") {
    CW_DAYS = Math.max(1, Math.min(14, parseInt(e.target.value, 10) || 3));
    localStorage.setItem("cwDaysRolling", String(CW_DAYS));
    render();
  }
  if (e.target.id === "pref-rowh-inp" || e.target.id === "pref-colw-inp") {
    var ssKey2 = e.target.id === "pref-rowh-inp" ? "rowHeight" : "colWidth";
    var ssBounds2 = ssKey2 === "rowHeight" ? [56, 160] : [100, 320];
    setPref(ssKey2, clampInt(e.target.value, ssBounds2[0], ssBounds2[1], PREFS[ssKey2]));
    render();
  }
  if (e.target.id === "pref-font-select") {
    setPref("font", e.target.value); render();
  }
  if (e.target.id === "pref-mono-select") {
    setPref("monoFont", e.target.value); render();
  }
  if (e.target.id === "pref-accent-wheel" || e.target.id === "pref-accent-hex") {
    var accentValue = normalizeHex(e.target.value);
    if (!setAccentPref(accentValue)) {
      toast("Choose a color with more contrast", true);
      render();
    } else {
      render();
    }
  }
  if (e.target.id === "cw-start") {
    // The smart-date input (D151) keeps .value as the pretty MM/DD/YYYY
    // display always — the real ISO lives in data-last-iso.
    CW_START = e.target.dataset.lastIso || TODAY;
    localStorage.setItem("cwStart", CW_START);
    render();
  }
});
document.addEventListener("input", function (e) {
  if (e.target.id === "numbering-internal-pattern" || e.target.id === "numbering-external-pattern") {
    var internal = e.target.id === "numbering-internal-pattern";
    var out = document.getElementById(internal ? "numbering-internal-example" : "numbering-external-example");
    if (out) out.textContent = orderPatternExample(e.target.value || "");
    return;
  }
  if (e.target.id === "pref-accent-wheel" || e.target.id === "pref-accent-hex") {
    var accentValue = normalizeHex(e.target.value), safe = accentIsReadable(accentValue);
    var status = document.getElementById("accent-status");
    if (status) {
      status.textContent = safe ? "Readable in light and dark mode." : "That color is too close to a light or dark background.";
      status.classList.toggle("bad", !safe);
    }
    if (safe) {
      setAccentPref(accentValue);
      var wheel = document.getElementById("pref-accent-wheel");
      var hex = document.getElementById("pref-accent-hex");
      var value = document.getElementById("accent-value");
      if (wheel && e.target !== wheel) wheel.value = accentValue;
      if (hex && e.target !== hex) hex.value = accentValue;
      if (value) value.textContent = accentValue;
    }
  }
});
$("#q").addEventListener("input", function (e) { Q = e.target.value; renderRail(); });
$("#gsearch").addEventListener("input", renderSearch);
$("#gsearch").addEventListener("keydown", function (e) {
  if (!GS_RESULTS.length) { if (e.key === "Escape") $("#gsearch").blur(); return; }
  if (e.key === "ArrowDown") { GS_SEL = (GS_SEL + 1) % GS_RESULTS.length; paintSearch(); e.preventDefault(); }
  else if (e.key === "ArrowUp") { GS_SEL = (GS_SEL - 1 + GS_RESULTS.length) % GS_RESULTS.length; paintSearch(); e.preventDefault(); }
  else if (e.key === "Enter") { gsActivate(GS_SEL); e.preventDefault(); }
  else if (e.key === "Escape") { $("#gsearch-results").style.display = "none"; }
});
$("#file-ratecon").addEventListener("change", function () { if (this.files[0]) ingestRateCon(this.files[0]); this.value = ""; });
$("#file-batch").addEventListener("change", function () { if (this.files[0]) ingestBatch(this.files[0]); this.value = ""; });
$("#file-loose").addEventListener("change", function () { if (this.files[0]) ingestLoose(this.files[0]); this.value = ""; });
// What a dropped file is, judged from its name. "" = no clue (the window asks). Anchored on word boundaries so "inv" doesn't match "Inventory" (D82).
function dropDocType(name, o) {
  return /pod|bol|signed/i.test(name) ? "pod" :
    /delivery.?receipt|driver.?receipt|unsigned.?receipt/i.test(name) ? "delivery_receipt" :
    /invoice|\binv\b/i.test(name) ? "invoice" :
    /ratecon|\brate\b|\brc\b/i.test(name) ? "rate_con" :
    o && o.kind === "internal" ? "delivery_receipt" : "";
}
// Files with no clue in their name: say what each one is. Resolves the chosen types, or null if cancelled.
function docTypeChooser(files, guesses) {
  return new Promise(function (resolve) {
    var opts = [["rate_con", "Rate Con"], ["pod", "POD / BOL"], ["invoice", "Invoice"], ["other", "Other"]];
    var rows = files.map(function (f, i) {
      return '<tr><td><div class="cell">' + esc(f.name) + '</div></td><td style="width:150px"><div class="cell"><select data-dtype="' + i + '" class="cell-i">' +
        opts.map(function (o) { return '<option value="' + o[0] + '"' + (o[0] === (guesses[i] || "other") ? " selected" : "") + ">" + o[1] + "</option>"; }).join("") + "</select></div></td></tr>";
    }).join("");
    openModal('<div class="modal-hd"><h2>What are these?</h2></div><div class="modal-body"><p style="margin:0 0 10px;color:var(--ink-2)">The file names don&rsquo;t say. Pick what each one is; a rate con can then be signed or read from its row.</p>' +
      '<table class="data" style="min-width:0"><tbody>' + rows + '</tbody></table></div><div class="modal-ft"><button class="btn" id="dtype-cancel" type="button">Cancel</button><button class="btn pri" id="dtype-go" type="button">Attach</button></div>');
    $("#dtype-cancel").onclick = function () { closeModal(); resolve(null); };
    $("#dtype-go").onclick = function () { var out = files.map(function (f, i) { return $('#modal [data-dtype="' + i + '"]').value; }); closeModal(); resolve(out); };
  });
}
$("#file-doc").addEventListener("change", function () {
  var oid = DRAWER_OID, files = [].slice.call(this.files); this.value = "";
  if (!oid || !files.length) return;
  var targetOrder = order(oid), guesses = files.map(function (f) { return dropDocType(f.name, targetOrder); });
  (guesses.some(function (g) { return !g; }) ? docTypeChooser(files, guesses) : Promise.resolve(guesses)).then(function (types) {
    if (!types) return;
    return Promise.all(files.map(function (f, i) {
      return fileB64(f).then(function (b64) { return api("document", { order_id: oid, doc_type: types[i], filename: f.name, b64: b64, matched_by: "manual" }); });
    })).then(reload).then(function () { openOrder(oid); toast(files.length + " document(s) attached"); });
  }).catch(function (e2) { toast(e2.message, true); });
});
document.addEventListener("blur", function (e) {
  var i = e.target.closest && e.target.closest("[data-of]");
  if (!i || !DRAWER_OID) return;
  // Smart-date fields (D152) keep .value as the pretty MM/DD/YYYY display
  // always — the real ISO lives in data-last-iso.
  var isSmart = i.dataset.smartdate !== undefined;
  var next = isSmart ? (i.dataset.lastIso || "") : i.value;
  if (!isSmart && !next.trim()) next = "";        // only spaces: saved as empty, not " "
  var prev = isSmart ? (i.dataset.undoPrevIso || "") : (i.dataset.undoPrev == null ? "" : i.dataset.undoPrev);
  var field = i.dataset.of;
  var saveOid = DRAWER_OID, v = {}; v.id = saveOid; v[field] = next;
  if (String(prev) === String(next)) return;
  if (i.dataset.of.charAt(0) === "_") return;             // future Motive fields
  queueDrawerSave(function () { return api("order/update", v); }).then(function (row) { patchOrderLocal(saveOid, row); }).then(reload).then(function () {
    refreshOrderDrawerAfterSave(saveOid);
    histPush("edit " + field,
      function () { return orderFieldSet(saveOid, field, prev); },
      function () { return orderFieldSet(saveOid, field, next); });
  })
    .catch(function (err) { toast(err.message, true); });
}, true);
/* Per-load freight fields (D38) save to the load, not the order. */
document.addEventListener("blur", function (e) {
  var i = e.target.closest && e.target.closest("[data-fr]");
  if (!i || !DRAWER_OID) return;
  var saveOid = DRAWER_OID, v = { order_id: saveOid }; v[i.dataset.fr] = i.value;
  var prev = i.dataset.undoPrev == null ? "" : i.dataset.undoPrev, next = i.value, field = i.dataset.fr;
  if (String(prev) === String(next)) return;
  // Miles and Transfer $ can't go below zero: say so plainly (the database used to answer with a raw error).
  if (/^\s*-/.test(next) && Number(String(next).replace(/[^0-9.-]/g, "")) < 0) {
    toast((field === "freight_amount" ? "Transfer $" : "Miles") + " can't be negative.", true); i.value = prev; return;
  }
  queueDrawerSave(function () { return api("freight", v); }).then(reload).then(function () {
    refreshOrderDrawerAfterSave(saveOid);
    histPush("edit " + (field === "freight_amount" ? "transfer cost" : field),
      function () { return freightValueSet(saveOid, field, prev); },
      function () { return freightValueSet(saveOid, field, next); });
  })
    .catch(function (err) { toast(err.message, true); });
}, true);
/* Outside-carrier drawer fields (D122) — name/cost autosave on blur like any
   other drawer field. Cost is refused (client-side and by the server) until
   a carrier name exists, since carrier_cost requires carrier_party_id
   (loads_carrier_cost_only) — the reason the old drop-time modal existed at
   all is now just this one guarded field, not the whole placement.

   A cost save sends the sibling name input's LIVE value along with it, not
   just carrier_cost — tabbing straight from name to cost and blurring both
   fast enough can otherwise beat the name save's round trip back into
   carrierMap()'s cache, so a stale-cache check here would wrongly reject a
   name that was, in fact, already typed (found live). */
document.addEventListener("blur", function (e) {
  var i = e.target.closest && e.target.closest("[data-carrier]");
  if (!i || !DRAWER_OID) return;
  var field = i.dataset.carrier, oid = i.dataset.oid;
  var prev = i.dataset.undoPrev == null ? "" : i.dataset.undoPrev, next = i.value.trim();
  if (String(prev) === String(next)) return;
  var body = { order_id: oid };
  if (field === "name") {
    body.carrier_name = next;
  } else {
    if (next !== "" && (isNaN(parseFloat(next)) || parseFloat(next) < 0)) {
      toast("Enter a valid cost", true); i.value = prev; return;
    }
    var nameInput = i.closest(".fields").querySelector('[data-carrier="name"]');
    var liveName = nameInput ? nameInput.value.trim() : "";
    if (liveName) body.carrier_name = liveName;
    else if (next !== "" && !(carrierMap()[oid] || {}).carrierId) {
      toast("Enter a carrier name first", true); i.value = prev; return;
    }
    body.carrier_cost = next;
  }
  queueDrawerSave(function () { return api("load/carrier", body).then(reload); }).then(function () {
    if (DRAWER_OID === oid) refreshCarrierSummary(oid);
    histPush("edit carrier " + field,
      function () { return carrierFieldSet(oid, field, prev); },
      function () { return carrierFieldSet(oid, field, next); });
  }).catch(function (err) { toast(err.message, true); i.value = prev; });
}, true);
/* Internal Freight department picker (D127) — its own save path so a fast
   department → route-note fill-out can't have the generic data-of full
   rebuild tear the note field out from under a mid-keystroke user (see the
   comment on the <select> in openTransferOrder). */
document.addEventListener("blur", function (e) {
  var i = e.target.closest && e.target.closest("[data-transferdept]");
  if (!i || !DRAWER_OID) return;
  var oid = i.dataset.transferdept;
  var prev = i.dataset.undoPrev == null ? "" : i.dataset.undoPrev, next = i.value;
  if (String(prev) === String(next)) return;
  queueDrawerSave(function () { return api("order/update", { id: oid, transfer_department_id: next }); })
    .then(function (row) {
      var o = order(oid); if (o && row) for (var k in row) o[k] = row[k];
      patchOrderLocal(oid, row);
      render(); refreshDrawerChipPreview(); refreshDrawerTitle(oid);
      histPush("edit department",
        function () { return orderFieldSet(oid, "transfer_department_id", prev); },
        function () { return orderFieldSet(oid, "transfer_department_id", next); });
    })
    .catch(function (err) { toast(err.message, true); });
}, true);
/* Employee # and Phone (Fleet, and the spare-drivers list): saved when you leave the box. A refused number (already someone else's) puts the old one back.
   A ten-digit phone is tidied to 541-555-0123, the same as every other phone box; anything else is kept as typed. */
function empTidyPhone(v) {
  var d = String(v).replace(/\D/g, "");
  if (d.length === 11 && d.charAt(0) === "1") d = d.slice(1);
  return d.length === 10 && !/[a-z]/i.test(v) ? d.slice(0, 3) + "-" + d.slice(3, 6) + "-" + d.slice(6) : String(v).trim();
}
document.addEventListener("blur", function (e) {
  var i = e.target.closest && e.target.closest("[data-empno],[data-empphone]");
  if (!i) return;
  var phone = i.dataset.empphone != null, id = phone ? i.dataset.empphone : i.dataset.empno, was = i.dataset.was || "";
  var now = phone ? empTidyPhone(i.value) : i.value.trim();
  var sel = phone ? '[data-empphone="' + id + '"]' : '[data-empno="' + id + '"]';
  var done = function () { if (EMP.pending && !empBusy()) { EMP.pending = false; render(); } };
  if (now === was) { i.value = was; done(); return; }
  var body = { driver_id: id }; body[phone ? "phone" : "employee_no"] = now;
  api(phone ? "driver/phone" : "driver/employee-no", body).then(function (r) {
    var saved = (r && (phone ? r.phone : r.employee_no)) || "", map = phone ? EMP.phone : EMP.by;
    if (saved) map[id] = saved; else delete map[id];
    EMP.at = Date.now();
    [].forEach.call(document.querySelectorAll(sel), function (x) { x.value = saved; x.dataset.was = saved; });
    toast(phone ? (saved ? "Phone saved" : "Phone cleared") : (saved ? "Employee # saved" : "Employee # cleared"));
    var setTo = function (v) {
      var b = { driver_id: id }; b[phone ? "phone" : "employee_no"] = v;
      return api(phone ? "driver/phone" : "driver/employee-no", b).then(function (r2) {
        var sv = (r2 && (phone ? r2.phone : r2.employee_no)) || "";
        if (sv) map[id] = sv; else delete map[id];
        EMP.at = Date.now();
        [].forEach.call(document.querySelectorAll(sel), function (x) { x.value = sv; x.dataset.was = sv; });
      });
    };
    histPush(phone ? "edit phone" : "edit employee number", function () { return setTo(was); }, function () { return setTo(saved); });
  }).catch(function (err) { i.value = was; toast(err.message, true); }).then(done);
}, true);
/* Keys in those boxes, like a sheet: Tab goes to the next box (Employee # then Phone, then the next driver; Shift+Tab goes back), Enter and the
   up/down arrows move down and up the same column, Esc puts the old value back. */
document.addEventListener("keydown", function (e) {
  var i = e.target.closest && e.target.closest("[data-empno],[data-empphone]");
  if (!i) return;
  var wrap = i.closest("#main") || document, all = [].slice.call(wrap.querySelectorAll("input[data-empno],input[data-empphone]"));
  var same = all.filter(function (x) { return (x.dataset.empno != null) === (i.dataset.empno != null); });
  var go = null;
  if (e.key === "Tab") go = all[all.indexOf(i) + (e.shiftKey ? -1 : 1)];
  else if (e.key === "Enter" || e.key === "ArrowDown") go = same[same.indexOf(i) + 1];
  else if (e.key === "ArrowUp") go = same[same.indexOf(i) - 1];
  else if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); i.value = i.dataset.was || ""; i.select(); return; }   // stays in the box
  else return;
  e.preventDefault(); e.stopPropagation();
  if (go) { go.focus(); go.select(); } else i.blur();
}, true);
/* Fleet driver name (D45) — free-text; on blur:
   - unchanged: nothing happens;
   - cleared: the truck is unassigned (the driver stays, in "Drivers without a truck");
   - the name of ANOTHER existing driver: that driver is put on this truck;
   - any other new name on a truck that has a driver: that driver is RENAMED (it used to create a new driver and unassign the old one);
   - a truck with no driver: the named driver is created / assigned.
   Every case is one undo step. */
document.addEventListener("blur", function (e) {
  var i = e.target.closest && e.target.closest("[data-truckdriver]");
  if (!i) return;
  var tid = i.dataset.truckdriver, prev = i.defaultValue || "", next = i.value.trim();
  if (next === prev.trim()) { i.value = prev; return; }
  var t = truckById(tid), cur = t && t.driver_id ? t.driver_id : "";
  var low = next.toLowerCase();
  var other = next ? (DB.drivers || []).filter(function (d) { return d.id !== cur && String(d.full_name || "").trim().toLowerCase() === low; })[0] : null;
  var assign = function (name) { return api("truck/driver", { truck_id: tid, driver_name: name }); };
  var rename = function (name) { return api("row", { table: "drivers", id: cur, values: { full_name: name } }); };
  var renaming = !!(cur && next && !other);
  var doIt = renaming ? function () { return rename(next); } : function () { return assign(next); };
  var undoIt = renaming ? function () { return rename(prev.trim()); } : function () { return assign(prev.trim()); };
  doIt().then(reload).then(function () {
    histPush(renaming ? "rename driver" : "change truck driver",
      function () { return undoIt().then(reload); },
      function () { return doIt().then(reload); });
  }).catch(function (err) { i.value = prev; toast(err.message, true); });
}, true);
/* Internal freight rate/minimum (D170) — persisted server-side, not a
   per-device pref, since it's a real business figure. Saves on blur; the
   separate "Calc freight $" button is what actually applies it. */
document.addEventListener("blur", function (e) {
  if (e.target.id !== "ifr-rate" && e.target.id !== "ifr-min") return;
  var rateEl = document.getElementById("ifr-rate"), minEl = document.getElementById("ifr-min");
  if (!rateEl || !minEl) return;
  api("internal-freight-rate", { rate_per_mile: rateEl.value, minimum_charge: minEl.value })
    .then(function (r) { DB.internal_freight_rate = r; })
    .catch(function (err) { toast(err.message, true); });
}, true);
/* Internal Orders miles / transfer-$ cells (D48) save to the load via
   api_freight, keyed by the row's order id. */
document.addEventListener("blur", function (e) {
  var i = e.target.closest && e.target.closest("[data-frorder]");
  if (!i) return;
  var oid = i.dataset.frorder, field = i.dataset.frfield;
  var prev = i.dataset.undoPrev == null ? "" : i.dataset.undoPrev, next = i.value;
  if (String(prev) === String(next)) return;
  freightValueSet(oid, field, next).then(function () {
    histPush("edit " + (field === "freight_amount" ? "transfer cost" : field),
      function () { return freightValueSet(oid, field, prev); },
      function () { return freightValueSet(oid, field, next); });
  }).catch(function (err) { toast(err.message, true); });
}, true);
/* Custom text/number/date cells (D47) save to the row's JSONB on blur. */
document.addEventListener("blur", function (e) {
  var i = e.target.closest && e.target.closest("input[data-cust]");
  if (!i || i.type === "checkbox") return;
  var p = i.dataset.cust.split("|");
  var prev = i.dataset.undoPrev == null ? "" : i.dataset.undoPrev, next = i.value;
  if (String(prev) === String(next)) return;
  customValueSet(p[0], p[1], p[2], next).then(function () {
    histPush("edit custom field",
      function () { return customValueSet(p[0], p[1], p[2], prev); },
      function () { return customValueSet(p[0], p[1], p[2], next); });
  }).catch(function (err) { toast(err.message, true); });
}, true);
/* Driver Tabs' Notes column (D137, retargeted D140) — over a placed order,
   edits its driver_note (same field/save path the Scheduler/Current Week
   chip note-editor uses, driverNoteSet); over a bare/empty slot, still the
   plain schedule_notes text (scheduleNote) — an unrelated, order-less
   concept. */
document.addEventListener("blur", function (e) {
  var ta = e.target.closest && e.target.closest(".dv-note");
  if (!ta) return;
  var key = ta.dataset.notekey, oid = ta.dataset.oid, next = ta.value.trim();
  if (oid) {
    var o = order(oid); if (!o) return;
    var prev = o.driver_note || "";
    if (prev === next) return;
    driverNoteSet(oid, key, next).then(function () {
      histPush("edit driver tab note",
        function () { return driverNoteSet(oid, key, prev); },
        function () { return driverNoteSet(oid, key, next); });
    }).catch(function (err) { toast(err.message, true); ta.value = prev; });
    return;
  }
  var cur = CELLS[key], prev = (cur && cur.text) || "";
  if (prev === next) return;
  scheduleNote(key, next).then(function () {
    histPush("edit note",
      function () { return scheduleNote(key, prev); },
      function () { return scheduleNote(key, next); });
  }).catch(function (err) { toast(err.message, true); ta.value = prev; });
}, true);
/* Driver Tabs: click a typed or empty slot to write in it. Saves exactly like
   the Scheduler and Current Week do (scheduleNote), so all three windows show
   the same text. Enter saves, Escape cancels. */
document.addEventListener("click", function (e) {
  var cell = e.target.closest && e.target.closest(".dv-typed");
  if (!cell || e.target.closest("textarea, a, button")) return;
  var key = cell.dataset.key, cur = CELLS[key];
  var ta = document.createElement("textarea");
  ta.className = "dv-note dv-inline"; ta.dataset.notekey = key; ta.placeholder = "Note";
  ta.value = (cur && cur.text) || ""; ta.dataset.was = ta.value;
  cell.innerHTML = ""; cell.appendChild(ta); ta.focus();
});
document.addEventListener("keydown", function (e) {
  var ta = e.target.closest && e.target.closest(".dv-inline");
  if (!ta) return;
  if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); ta.blur(); }
  else if (e.key === "Escape") { e.preventDefault(); ta.value = ta.dataset.was; ta.blur(); }
});
document.addEventListener("blur", function (e) {
  var ta = e.target.closest && e.target.closest(".dv-inline");
  // Unchanged: nothing is saved, so put the plain chip back ourselves.
  if (ta && ta.value.trim() === ta.dataset.was.trim()) setTimeout(function () { repaintDvSlot(ta.dataset.notekey); }, 0);
}, true);
/* Driver Tabs' PO/PU# and Delivery# columns (D185) — same blur-to-save
   pattern as the Notes column above, via the lightweight orderPoDeliverySet
   (no repaint needed, neither field shows on any chip). */
document.addEventListener("blur", function (e) {
  var inp = e.target.closest && e.target.closest(".dv-field-inp");
  if (!inp) return;
  var oid = inp.dataset.oid, field = inp.dataset.dvfield, next = inp.value.trim();
  var o = order(oid); if (!o) return;
  var prev = o[field] || "";
  if (prev === next) return;
  orderPoDeliverySet(oid, field, next).then(function () {
    histPush("edit " + field,
      function () { return orderPoDeliverySet(oid, field, prev); },
      function () { return orderPoDeliverySet(oid, field, next); });
  }).catch(function (err) { toast(err.message, true); inp.value = prev; });
}, true);
/* Pickup/Delivery type-ahead (D42): filter as you type / on focus. */
document.addEventListener("input", function (e) {
  /* Drawer edits repaint the real chip preview while Nate types; persistence
     still happens on blur through the existing API path. */
  var orderInput = e.target.closest && e.target.closest("[data-of]");
  if (orderInput && DRAWER_OID) {
    var previewOrder = order(DRAWER_OID);
    if (previewOrder) {
      previewOrder[orderInput.dataset.of] = orderInput.value;
      refreshDrawerChipPreview();
    }
  }
  var inp = e.target.closest && e.target.closest("[data-loccombo]");
  if (inp) {
    inp.removeAttribute("data-locid"); renderLocSuggest(inp);
    var tk = inp.dataset.oid + "|" + inp.dataset.loccombo;
    // only the Name box keeps typing that wasn't picked; an Address / Phone search goes back to the place's own value
    if (!inp.dataset.locshow) { if (inp.value.trim()) LOC_TYPED[tk] = inp.value; else delete LOC_TYPED[tk]; }
  }
  var pinp = e.target.closest && e.target.closest("[data-partycombo]");
  if (pinp) { pinp.removeAttribute("data-partyid"); renderPartySuggest(pinp); }
}, true);
/* Emptying an order's Pickup or Drop box and leaving it clears that location (it is optional). */
document.addEventListener("change", function (e) {
  var inp = e.target.closest && e.target.closest("[data-loccombo]");
  if (!inp || inp.value.trim()) return;
  if (inp.dataset.locshow) { if (DRAWER_OID) routeReopen(DRAWER_OID); return; }   // an emptied Address / Phone search: put the place's value back
  delete LOC_TYPED[inp.dataset.oid + "|" + inp.dataset.loccombo];
  // A stop of a multi-stop route: emptying its box clears that stop's place too.
  if (/^stop:/.test(inp.dataset.loccombo)) {
    var so = order(inp.dataset.oid), si = +inp.dataset.loccombo.split(":")[1];
    if (so && so.route_mode === "custom") { var sw = drawerRouteStops(so); if (sw[si] && sw[si].location_id) drawerStopPick(so.id, inp.dataset.loccombo, null); }
    return;
  }
  var oid = inp.dataset.oid, field = inp.dataset.loccombo, o = order(oid);
  if (!o || !o[field]) return;
  var body = { id: oid }; body[field] = null;
  api("order/update", body).then(function (row) { patchOrderLocal(oid, row); }).then(reload).catch(function (err) { toast(err.message, true); });
});
/* Internal Freight colors: the swatch in a load's side window, and Color Selected on the Internal Freight page. The picker's
   top choice ("Department Color") clears the load's own color. */
document.addEventListener("click", function (e) {
  var sw = e.target.closest && e.target.closest("[data-xfercolor],[data-ordercolorrows]"); if (!sw || sw.disabled) return;
  e.preventDefault(); e.stopPropagation();
  var ids = sw.dataset.xfercolor ? [sw.dataset.xfercolor] : (ROWSEL.xfer || []).slice();
  if (!ids.length) return;
  var r = sw.getBoundingClientRect(), first = order(ids[0]);
  openSheetsPicker(r.left, r.bottom + 4, function (hex) { setTransferColors(ids, hex); }, (first && transferChipColor(first)) || "#ffffff", false, "Department Color");
}, true);
/* A redraw (after a save, a reload, the other dispatcher's change) puts the cursor back in the box you were in. That must not
   open its list again: right after picking a place the box still has the cursor, and the save's redraw used to pop the list
   back up as if you'd clicked in. Only you clicking or tabbing into the box opens it. */
var QUIET_FOCUS = false;
// The mouseup that ends the click into a stop box would drop the select-all; keep it once.
var RT_SELECT_ON_UP = null;
document.addEventListener("mouseup", function (e) { if (RT_SELECT_ON_UP && e.target === RT_SELECT_ON_UP) e.preventDefault(); RT_SELECT_ON_UP = null; }, true);
function quietFocus(el) { QUIET_FOCUS = true; try { el.focus({ preventScroll: true }); } finally { QUIET_FOCUS = false; } }
document.addEventListener("focus", function (e) {
  var inp = e.target.closest && e.target.closest("[data-loccombo]");
  // (in a side window's stop list the list opens once you type, so a click to copy a cell doesn't pop it up)
  if (inp && inp.value.trim() && !QUIET_FOCUS && !inp.dataset.locshow && !inp.closest(".route-tbl")) renderLocSuggest(inp, true);
  // A box in a side window's stop list: clicking in selects its whole value, so Cmd+C copies it (typing replaces it and searches).
  var rtIn = e.target.closest && e.target.closest(".route-tbl input.cell-i");
  if (rtIn && !QUIET_FOCUS && rtIn.value) { RT_SELECT_ON_UP = rtIn; setTimeout(function () { try { rtIn.select(); } catch (x) {} }, 0); }
  var pinp = e.target.closest && e.target.closest("[data-partycombo]");
  if (pinp && pinp.value.trim() && !QUIET_FOCUS) renderPartySuggest(pinp, true);
  var undoInput = e.target.closest && e.target.closest("[data-of],[data-fr],[data-frorder],input[data-cust],[data-carrier],[data-transferdept]");
  if (undoInput) {
    undoInput.dataset.undoPrev = undoInput.value;
    // Smart-date fields (D152) need the pre-edit ISO too, not just the
    // display text, for the save payload and the undo/redo closures.
    if (undoInput.dataset.smartdate !== undefined) undoInput.dataset.undoPrevIso = undoInput.dataset.lastIso || "";
  }
}, true);
/* Arrow/Enter/Tab navigation for a location/party combo's open suggestion
   panel (D150, Nate: "if ur typing in customers etc [up/down should]
   scroll lists... if a user is in the middle of an autofill and they hit
   tab the menu should close with the best match being the selection").
   Up/Down move the highlighted .on option; Enter activates it the same as
   a click; Tab activates it too but WITHOUT preventDefault, so focus still
   advances to the next field exactly like a normal Tab — the pick just
   rides along first. renderLocSuggest/renderPartySuggest already mark the
   first (best) match .on as soon as the panel has any results, so Tab
   always has something to commit even if the user never touched an arrow
   key. */
function activateLocOpt(opt) {
  if (!opt) return;
  if (opt.dataset.partypick) handlePartyPick(opt);
  else if (opt.dataset.partycreate != null) handlePartyCreate(opt);
  else handleLocPick(opt);
}
document.addEventListener("keydown", function (e) {
  var inp = e.target.closest && e.target.closest("[data-loccombo],[data-partycombo]");
  if (!inp) return;
  var panel = locSuggestPanel();
  if (panel.style.display === "none") return;
  var opts = [].slice.call(panel.querySelectorAll(".loc-opt"));
  if (!opts.length) return;
  if (e.key === "ArrowDown" || e.key === "ArrowUp") {
    e.preventDefault();
    var idx = opts.findIndex(function (o) { return o.classList.contains("on"); });
    idx = e.key === "ArrowDown" ? (idx + 1) % opts.length : (idx - 1 + opts.length) % opts.length;
    opts.forEach(function (o, i) { o.classList.toggle("on", i === idx); });
    opts[idx].scrollIntoView({ block: "nearest" });
  } else if (e.key === "Enter") {
    // Only the highlighted option (the broker list highlights its best match; the Pick/Drop list only an exact name or one
    // you moved to with the arrows). Nothing highlighted: Enter just closes the list, Tab moves on without picking.
    e.preventDefault();
    var onOpt = panel.querySelector(".loc-opt.on");
    if (onOpt) activateLocOpt(onOpt); else panel.style.display = "none";
  } else if (e.key === "Tab") {
    var onTab = panel.querySelector(".loc-opt.on");
    if (onTab) activateLocOpt(onTab); else panel.style.display = "none";
  }
});
document.addEventListener("click", function (e) {
  var opt = e.target.closest && e.target.closest("[data-locpick],[data-loccreate]");
  if (opt) { handleLocPick(opt); return; }
  var popt = e.target.closest && e.target.closest("[data-partypick]");
  if (popt) { handlePartyPick(popt); return; }
  var pcre = e.target.closest && e.target.closest("[data-partycreate]");
  if (pcre) { handlePartyCreate(pcre); return; }
  if (!(e.target.closest && e.target.closest(".loccombo")))
    [].forEach.call(document.querySelectorAll(".loc-suggest"), function (p) { p.style.display = "none"; });
  var gopt = e.target.closest && e.target.closest("[data-gsi]");
  if (gopt) { gsActivate(+gopt.dataset.gsi); return; }
  if (!(e.target.closest && e.target.closest("#gsearch,#gsearch-results")))
    $("#gsearch-results").style.display = "none";
  if (!(e.target.closest && e.target.closest("#profile-menu,#profile-btn"))) closeProfileMenu();
});
/* Phone numbers and Rexius order numbers type themselves into shape: dashes are added as you type (541-555-1234,
   07-1226-0004), and the iPad / phone shows the number keypad. Anything with letters ("ext 12", "Main 541...") or more
   digits than a normal number is left exactly as typed, and deleting or editing mid-number never fights you. */
function numFieldKind(el) {
  if (!el || !/^(INPUT|TEXTAREA)$/.test(el.tagName)) return null;
  if (el.type && !/^(text|tel|search)$/.test(el.type) && el.tagName === "INPUT") return null;
  var td = el.classList.contains("cell-input") ? el.closest("td[data-field]") : null;
  var f = el.dataset.cf || el.dataset.field || el.dataset.of || (td && td.dataset.field) || "";
  if (el.hasAttribute("data-empphone") || el.hasAttribute("data-stopphone") || /\.phone$/.test(el.dataset.afr || "") || /phone/i.test(f)) return "phone";
  if (f === "rexius_order_no" || el.id === "no-bag-num") return "order";
  return null;
}
function numFieldShape(kind, v) {
  if (/[a-z]/i.test(v)) return null;
  var d = v.replace(/\D/g, "");
  if (!d || d.length > 10) return null;
  var a = kind === "phone" ? 3 : 2, b = kind === "phone" ? 6 : 6;
  return d.slice(0, a) + (d.length > a ? "-" + d.slice(a, b) : "") + (d.length > b ? "-" + d.slice(b) : "");
}
document.addEventListener("focusin", function (e) {
  var k = numFieldKind(e.target); if (!k) return;
  if (!e.target.hasAttribute("inputmode")) e.target.setAttribute("inputmode", k === "phone" ? "tel" : "numeric");
}, true);
document.addEventListener("input", function (e) {
  var el = e.target, k = numFieldKind(el); if (!k) return;
  if (e.inputType && !/^insert/.test(e.inputType)) return;          // Backspace / Delete: leave it alone
  if (e.data === "-" || e.data === " ") return;                       // you typed the dash yourself: keep it
  if (el.selectionStart !== el.value.length) return;                  // typing in the middle: leave it alone
  var shaped = numFieldShape(k, el.value);
  if (shaped != null && shaped !== el.value) { el.value = shaped; try { el.setSelectionRange(shaped.length, shaped.length); } catch (x) {} }
}, true);
/* ═══ 08-undo ═══ */
/* ── Undo / redo (D63/D96) — app-wide, up to 50 actions each way. Each undoable
   action registers a pair of promise-returning closures: `undo` reverses it,
   `redo` re-applies it. Both go through the same server-backed primitives the
   original action used, so the DB stays the source of truth — the stack never
   holds "phantom" state that Postgres doesn't know about. A new action clears
   the redo stack (linear history, same as an editor). Cmd/Ctrl-Z / -Shift-Z. */
var HIST = { undo: [], redo: [], LIMIT: 50, busy: false, seen: 0 };
/* HIST.seen = how many saves had happened when the history last changed. A save since then that isn't in the history
   (a day note, deleting an order...) can't be undone with Cmd+Z: the first Cmd+Z says so instead of quietly undoing an
   older, unrelated change; a second Cmd+Z goes on to that older one. */
function histSaves() { return (window.API_WRITES && window.API_WRITES.data) || 0; }
function histPush(label, undoFn, redoFn) {
  HIST.undo.push({ label: label, undo: undoFn, redo: redoFn });
  if (HIST.undo.length > HIST.LIMIT) HIST.undo.shift();
  HIST.redo = [];
  HIST.seen = histSaves();
}
function histRun(verb) {
  if (HIST.busy) return;
  if (verb === "undo" && HIST.undo.length && histSaves() > HIST.seen) {
    HIST.seen = histSaves();
    toast("Your last change can't be undone with Cmd+Z. Press Cmd+Z again to undo: " + HIST.undo[HIST.undo.length - 1].label, true);
    return;
  }
  var from = verb === "undo" ? HIST.undo : HIST.redo;
  var e = from.pop();
  if (!e) { toast("Nothing to " + verb); return; }
  HIST.busy = true;
  Promise.resolve().then(verb === "undo" ? e.undo : e.redo).then(function () {
    /* Resolve the destination after the async mutation. `histPush` deliberately
       replaces the redo array, so retaining an old array reference here could
       make a successfully redone action disappear from the live stack. */
    var to = verb === "undo" ? HIST.redo : HIST.undo;
    to.push(e); if (to.length > HIST.LIMIT) to.shift();
    toast((verb === "undo" ? "Undid" : "Redid") + ": " + e.label);
  }).catch(function (err) {
    from = verb === "undo" ? HIST.undo : HIST.redo;
    from.push(e); toast("Can't " + verb + ": " + (err && err.message || err), true);
  }).then(function () { HIST.busy = false; HIST.seen = histSaves(); });
}
function histUndo() { histRun("undo"); }
function histRedo() { histRun("redo"); }

function scheduleDateOf(place) {
  return place && place !== "STAGE" ? String(place).split("|")[1] : "";
}
/* Grace period (Nate: a truck breakdown/no-schedule-access til the next day
   shouldn't trigger a "changes history" confirm) — only a genuinely stale
   edit, more than HIST_GRACE_DAYS behind today, prompts. */
var HIST_GRACE_DAYS = 4;
function histCutoff() { return iso(addDays(new Date(TODAY + "T00:00:00Z"), -HIST_GRACE_DAYS)); }
function historicalMoveMessage(from, to) {
  var fd = scheduleDateOf(from), td = scheduleDateOf(to), cut = histCutoff();
  if ((!fd || fd >= cut) && (!td || td >= cut)) return "";
  if (fd && fd < cut && td && td < cut) return "This changes a load inside schedule history. Continue?";
  if (td && td < cut) return "This moves a load into a past day and changes schedule history. Continue?";
  return "This moves a load out of a past day and changes schedule history. Continue?";
}
/* User-initiated historical moves are gated here. Undo/redo calls moveLoad
   directly, so reversing one confirmed action stays predictable. */
function confirmHistoricalMove(from, to, action) {
  var msg = historicalMoveMessage(from, to);
  if (!msg) { action(); return; }
  confirmModal(msg, action, "Change History");
}

/* Server-backed mutation primitives. Both the user action and its undo/redo
   call these, so a reversal is literally the forward op with old/new swapped. */
function moveLoad(oid, from, to) {
  // `from`/`to` are a cell key ("truck|date|slot") or "STAGE".
  // Refuses to land on a cell that already holds a different real load —
  // protects undo from clobbering a slot the user filled after the original
  // move. A text-only cell (no .oid, D250) isn't "occupied" this way — the
  // server's own place-an-order path already replaces a plain note when a
  // load lands on it (api_schedule), so the client just needs to stop
  // blocking the drop from reaching that path at all.
  if (to !== "STAGE" && CELLS[to] && CELLS[to].oid && CELLS[to].oid !== oid)
    return Promise.reject(new Error("that slot is occupied"));
  // The board moves at once; the save runs behind it. If the save fails the cells and Staging go back and the error shows.
  var keep = { from: from && from !== "STAGE" ? CELLS[from] : undefined, to: to !== "STAGE" ? CELLS[to] : undefined, staged: STAGED.slice() };
  function putBack() {
    if (from && from !== "STAGE") { if (keep.from) CELLS[from] = keep.from; else delete CELLS[from]; repaintCell(from); }
    if (to !== "STAGE") { if (keep.to) CELLS[to] = keep.to; else delete CELLS[to]; repaintCell(to); }
    STAGED = keep.staged; renderRail();
  }
  var op;
  if (to === "STAGE") {
    if (from && from !== "STAGE") { delete CELLS[from]; repaintCell(from); }
    if (STAGED.indexOf(oid) < 0) STAGED.push(oid);
    renderRail();
    op = api("unschedule", { order_id: oid });
  } else {
    var p = to.split("|");
    // Outside-carrier lane (D115/D122): drops straight into place with no
    // name/cost required — those are filled in later from a collapsible
    // drawer section, not a blocking modal at drop time.
    var placeCall = p[0] === CARRIER_TID
      ? api("load/carrier", { order_id: oid, date: p[1], slot: +p[2] })
      : api("schedule", { truck_id: p[0], date: p[1], slot: +p[2], order_id: oid });
    if (from === "STAGE") STAGED = STAGED.filter(function (x) { return x !== oid; });
    else if (from && from !== "STAGE") { delete CELLS[from]; repaintCell(from); }
    CELLS[to] = { oid: oid }; repaintCell(to); renderRail();
    op = placeCall;
  }
  op = op.catch(function (e) { putBack(); throw e; });
  return op.then(function () {
    renderRail(); DB.loads = null; return api("bootstrap").then(function (d) { DB = d; });
  });
}
function scheduleNote(key, text) {
  var p = key.split("|");
  var body = { truck_id: p[0], date: p[1], slot: +p[2], action: text === "" ? "clear" : "note" };
  if (text) body.body = text;
  // The cell shows the new text at once; the save runs behind it. A failed save puts the old text back and shows the error.
  var was = CELLS[key] ? CELLS[key].text || "" : "";
  noteLocal(key, text);
  return api("schedule", body).catch(function (e) { noteLocal(key, was); throw e; });
}
function noteLocal(key, text) {
  (function () {
    // Preserve any pre-applied formatting/color on the cell (D80/D82) — the server
    // keeps the fmt row when clearing content, so the local model must too:
    // clearing text keeps fmt/category (Sheets parity), dropping the entry only
    // when the cell is truly bare.
    var prev = CELLS[key] || {};
    // Current Week and Driver Tabs rebuild their cells from DB.notes, so keep it in step with the board.
    (function () {
      var p = key.split("|"), list = DB.notes || (DB.notes = []);
      var hit = list.filter(function (n) { return n.truck_id === p[0] && String(n.scheduled_date).slice(0, 10) === p[1] && +n.slot === +p[2]; })[0];
      if (text) { if (hit) hit.body = text; else list.push({ truck_id: p[0], scheduled_date: p[1], slot: +p[2], body: text, fmt: prev.fmt || {}, cat_color: prev.cat || "", category_id: prev.catId || "" }); }
      else if (hit) DB.notes = list.filter(function (n) { return n !== hit; });
    })();
    var keepFmt = (prev.fmt && Object.keys(prev.fmt).length) || prev.catId;
    if (text) CELLS[key] = { text: text, fmt: prev.fmt, cat: prev.cat, catId: prev.catId };
    else if (keepFmt) CELLS[key] = { text: "", fmt: prev.fmt, cat: prev.cat, catId: prev.catId };
    else delete CELLS[key];
    repaintCell(key);
  })();
}
/* The driver tab note (D140) lives on the ORDER (driver_note), not the load —
   so unlike scheduleNote this writes through /api/order/update, then
   repaints just the chip(s) showing it via the existing repaintCell (D140
   extended it to also patch Driver Tabs' un-nested chip markup) instead of
   a full render(). A full render() here would race a user tabbing between
   Driver Tabs' many note boxes, the same class of bug a drawer field's
   full rebuild used to hit (D122/D128). */
function driverNoteSet(oid, key, note) {
  var o = order(oid), was = o ? o.driver_note : null;
  if (o) { o.driver_note = note; repaintCell(key); refreshDrawerChipPreview(); }   // shown at once, saved behind it
  return api("order/update", { id: oid, driver_note: note }).then(function (row) {
    if (o && row) o.driver_note = row.driver_note;
    repaintCell(key);
    refreshDrawerChipPreview();
  }, function (e) { if (o) { o.driver_note = was; repaintCell(key); refreshDrawerChipPreview(); } throw e; });
}
/* Driver Tabs' PO/PU# and Delivery# columns (D185) — same two order fields
   the pushed sheet's E/F columns read, edited here the same lightweight
   way driverNoteSet edits driver_note: patch the in-memory order and stop,
   no repaint. Unlike driver_note, neither field appears on any chip
   anywhere in the dashboard (D178 moved them off the chip entirely), so
   there's nothing visual to refresh — and skipping repaintDvSlot()
   specifically avoids swapping out the very row a user might be
   tab-through-editing (the same class of bug D122/D128 fixed for drawer
   fields). */
function orderPoDeliverySet(oid, field, value) {
  var body = { id: oid }; body[field] = value;
  return api("order/update", body).then(function (row) {
    var o = order(oid); if (o && row) o[field] = row[field];
    patchOrderLocal(oid, null);
  });
}
/* Patches an in-memory row in place instead of a full reload() (D87) — the
   four real-table entities Database grids edit directly. Custom/json-storage
   fields and the four builtins' `custom` jsonb go through separate endpoints
   that already skip reload (see 07-events.js data-cust handler). */
function patchLocalRow(table, id, row) {
  var arr = { parties: DB.parties, locations: DB.locations, trucks: DB.trucks, drivers: DB.drivers,
              departments: DB.departments }[table];
  var obj = arr && arr.filter(function (x) { return x.id === id; })[0];
  if (obj && row) { for (var k in row) obj[k] = row[k]; }
  // A customer/broker rename: every load keeps its own copy of the display
  // name (customer_name/broker_name come from a JOIN at bootstrap), so renaming
  // the party row alone left old loads showing the old name until a reload.
  if (table === "parties" && obj && row && row.name !== undefined) {
    (DB.orders || []).forEach(function (o) {
      if (o.broker_party_id === id) o.broker_name = obj.name;
      if (o.customer_party_id === id) o.customer_name = obj.name;
    });
  }
  return obj;
}
function gridCellSet(table, id, field, value) {
  if (table === "sheet") {                    // custom spreadsheet cell (D74): field is "r|c"
    // Saved in place, no reload: a reload per cell redrew the whole page, so a paste of 20 cells flickered 20 times and lost the selection.
    var rc = field.split("|"), m = SHEETCELLS[id] = SHEETCELLS[id] || {}, had = m[field] ? JSON.parse(JSON.stringify(m[field])) : null;
    var nv = value == null || value === "" ? null : String(value);
    sheetCellPut(id, rc[0], rc[1], { value: nv, fmt: (had && had.fmt) || {} });
    repaintSheetValues(id);
    return api("sheet/cell", { sheet_id: id, r: +rc[0], c: +rc[1], value: nv == null ? "" : nv }).catch(function (err) {
      sheetCellPut(id, rc[0], rc[1], had);
      repaintSheetValues(id);
      throw err;
    });
  }
  if (table === "records") {                  // a database tab you made (Equipment): field is the column's id
    return api("record/update", { id: id, field_id: field, value: value }).then(function () {
      var rec = (DB.records || []).filter(function (r) { return r.id === id; })[0];
      if (rec) { rec.data = rec.data || {}; if (value == null || value === "") delete rec.data[field]; else rec.data[field] = String(value); }
    });
  }
  var vals = {}; vals[field] = value;
  // Update the local row in place instead of reload() (D84/D87 pattern) — a full
  // bootstrap refetch + whole-grid rebuild on every single cell commit made a
  // 300-row Database grid unscrollable (scroll position reset every edit, D87).
  return api("row", { table: table, id: id, values: vals }).then(function (row) {
    patchLocalRow(table, id, row);
    // Show it at once (undo / redo / fill used to keep showing the old text until the next refresh).
    var td = document.querySelector('#main td[data-table="' + table + '"][data-id="' + id + '"][data-field="' + CSS.escape(field) + '"]');
    var cellEl = td && !td.classList.contains("editing") && td.querySelector(".cell");
    if (cellEl && typeof cellDisplayHtml === "function") cellEl.innerHTML = cellDisplayHtml(value == null ? "" : String(value));
  });
}
function orderFieldSet(oid, field, value) {
  var body = { id: oid }; body[field] = value;
  return api("order/update", body).then(function (row) {
    var o = order(oid); if (o && row) for (var k in row) o[k] = row[k];
    applyOrderFkDenorm(o, field, value);
    patchOrderLocal(oid, null);
    render(); refreshDrawerChipPreview();
  });
}
function customValueSet(table, id, key, value) {
  return api("row/custom", { table: table, id: id, key: key, value: value }).then(function (row) {
    var obj = patchLocalRow(table, id, row);
    if (obj) { obj.custom = obj.custom || {}; if (value == null || value === "") delete obj.custom[key]; else obj.custom[key] = String(value); }
    render();
  });
}
function recordValueSet(id, fieldId, value) {
  return api("record/update", { id: id, field_id: fieldId, value: value }).then(function () {
    var rec = (DB.records || []).filter(function (r) { return r.id === id; })[0];
    if (rec) { rec.data = rec.data || {}; if (value == null || value === "") delete rec.data[fieldId]; else rec.data[fieldId] = String(value); }
    render();
  });
}
function freightValueSet(oid, field, value) {
  var body = { order_id: oid }; body[field] = value;
  return api("freight", body).then(function (row) {
    var o = order(oid); if (o && row) for (var k in row) o[k] = row[k];
    // Typing miles can also auto-fill the $ amount server-side now (D187),
    // so repaint both cells regardless of which one was actually edited —
    // repaintFreightCell no-ops harmlessly if a cell isn't on screen.
    repaintFreightCell(oid, "miles");
    repaintFreightCell(oid, "freight_amount");
  });
}
/* Outside-carrier drawer fields (D122) — "name" or "cost", edited from the
   collapsible section that only shows once an order is on the carrier lane.
   No date/slot in the body, so the server takes the partial-edit branch
   instead of re-placing the load. */
function carrierFieldSet(oid, field, value) {
  var body = { order_id: oid };
  if (field === "name") body.carrier_name = value;
  else body.carrier_cost = value;
  return api("load/carrier", body).then(reload);
}
function fieldMetaSet(id, patch) {
  return api("field/update", Object.assign({ id: id }, patch)).then(function (row) {
    var f = (DB.fields || []).filter(function (x) { return x.id === id; })[0];
    if (f && row) for (var k in row) f[k] = row[k];
    render();
  });
}
/* ═══ 09-color ═══ */
/* ── Scheduler coloring: categories, right-click menu, copy/paste (D66) ─────
   The board behaves like a spreadsheet — color a cell/chip from a managed
   named palette, mark a truck off, copy/paste a chip. Multi-cell range select
   builds on the single-cell selection already here. */
function categories() { return DB.categories || []; }
function catById(id) { for (var i = 0; i < categories().length; i++) if (categories()[i].id === id) return categories()[i]; return null; }

/* Set (or clear) a cell's category color. Works for a load chip or an empty/
   text cell; records undo (D63). */
function setCellColor(key, catId) {
  var p = key.split("|"), cv = CELLS[key] || null;
  var prev = cv ? (cv.catId || "") : "";
  if (prev === (catId || "")) return Promise.resolve();
  return api("cell/color", { truck_id: p[0], date: p[1], slot: +p[2], category_id: catId || null }).then(function () {
    var c = catId ? catById(catId) : null, color = c ? c.color : "";
    var e = CELLS[key];
    if (e) { e.cat = color; e.catId = catId || "";
             // Don't drop a cell that still carries manual formatting (D82).
             if (!e.oid && !catId && !(e.text || "").trim() && !(e.fmt && Object.keys(e.fmt).length)) delete CELLS[key]; }
    else if (catId) CELLS[key] = { text: "", cat: color, catId: catId };
    repaintCell(key);
  });
}
/* Toggle a truck off for a day; records undo. */
function setTruckOff(truckId, ds, on, note) {
  return api("truck/off", { truck_id: truckId, off_date: ds, on: on, note: note || "Off" }).then(function () {
    if (on) OFFDAYS[truckId + "|" + ds] = note || "Off"; else delete OFFDAYS[truckId + "|" + ds];
    // repaint that truck's cells for the day (all slots)
    var n = Math.max(3, DAYSLOT[ds] || 0);
    for (var s = 1; s <= n; s++) repaintCell(cellKey(truckId, ds, s));
  });
}
/* The distinct truck+day pairs covered by a set of cell keys — a marquee can
   span multiple slot rows on the same truck-day (collapse those to one
   toggle) and/or multiple trucks/days (toggle each). */
function truckOffPairsFor(keys) {
  var seen = {}, pairs = [];
  keys.forEach(function (k) {
    var p = k.split("|"), id = p[0] + "|" + p[1];
    if (seen[id]) return;
    seen[id] = true;
    pairs.push({ truckId: p[0], ds: p[1] });
  });
  return pairs;
}
function setTruckOffMany(pairs, on) {
  return Promise.all(pairs.map(function (p) { return setTruckOff(p.truckId, p.ds, on); }));
}
/* Mark/clear truck-off across whichever cells are selected, or just the
   right-clicked cell's own truck+day if nothing is selected (Nate: "it
   should mark the truck off for the day or for the selected cells whichever
   i have selected, if i dont have it selected its the day im right clicking
   in"). The clicked cell's current off state decides the direction applied
   to the whole set, matching how colorCells (D66) used to apply one action
   uniformly across a selection. */
function truckOffToggleCells(keys, truckId, ds) {
  var on = !OFFDAYS[truckId + "|" + ds];
  var pairs = truckOffPairsFor(keys);
  setTruckOffMany(pairs, on).then(function () {
    var label = (on ? "mark" : "clear") + " truck off" + (pairs.length > 1 ? " (" + pairs.length + ")" : "");
    histPush(label,
      function () { return setTruckOffMany(pairs, !on); },
      function () { return setTruckOffMany(pairs, on); });
  }).catch(function (e) { toast(e.message, true); });
}

/* A partial day off: mark (or clear) just the selected cells, or the one right-clicked when nothing is selected. Cells holding
   a load are left alone. It is the cell's own format (fmt.off), so it saves, undoes and publishes like a cell color. */
function cellOffToggleCells(keys, key) {
  var on = !cellIsOff(key);
  var ts = keys.filter(function (k) { return !cellHasLoad(k) && k.indexOf(CARRIER_TID + "|") !== 0; }).map(function (k) { return { key: k }; });
  var skipped = keys.length - ts.length;
  if (!ts.length) { toast("A cell with a load can't be marked off. Move the load first.", true); return; }
  var before = ts.map(function (t) { return { t: t, fmt: JSON.parse(JSON.stringify((CELLS[t.key] && CELLS[t.key].fmt) || {})) }; });
  function apply1(t) { return fmtApply(t, { off: on ? true : null }, false); }
  Promise.all(ts.map(apply1)).then(function () {
    histPush((on ? "mark " : "clear ") + ts.length + " cell" + (ts.length > 1 ? "s" : "") + " off",
      function () { return Promise.all(before.map(function (b) { return fmtSetFull(b.t, b.fmt); })); },
      function () { return Promise.all(ts.map(apply1)); });
    if (skipped) toast(skipped + " cell" + (skipped > 1 ? "s" : "") + " with a load " + (skipped > 1 ? "were" : "was") + " left alone");
  }).catch(function (e) { toast(e.message, true); });
}

/* Copy/paste one chip between cells (D66). Stores the source order id. */
var CELLCLIP = null;
function copyCell(key) {
  var cv = CELLS[key];
  if (cv && cv.oid) { CELLCLIP = { oid: cv.oid, catId: cv.catId || "" }; toast("Chip copied"); }
  else { CELLCLIP = null; toast("Nothing to copy here", true); }
}
function pasteCell(key) {
  if (!CELLCLIP) { toast("Nothing copied", true); return; }
  if (CELLS[key]) { toast("That cell is occupied", true); return; }
  var oid = CELLCLIP.oid;
  // Paste = place a copy of the order onto the target cell. Reuses the same
  // order (a repeat placement); use External Orders' Copy for a brand-new order.
  var from = null;
  confirmHistoricalMove("STAGE", key, function () {
    moveLoad(oid, from, key).then(function () {
      histPush("paste chip", function () { return moveLoad(oid, key, "STAGE"); },
        function () { return moveLoad(oid, "STAGE", key); });
    }).catch(function (e) { toast(e.message, true); });
  });
}

/* Copy/paste a generic column-backed color-chip value (D127 follow-up #3) —
   right-click a color chip to copy its hex, right-click another to paste it,
   or select several rows first (the existing numbered-gutter row selector,
   ROWSEL) and paste to all of them at once. Today just Internal Freight's
   per-department color; any future generic ui:'color' field gets this free. */
var COLORCLIP = null;
function rowArrFor(table) {
  return { parties: DB.parties, locations: DB.locations, trucks: DB.trucks, drivers: DB.drivers,
           departments: DB.departments }[table] || [];
}
function copyChipColor(hex) {
  COLORCLIP = isHex(hex) ? hex : null;
  toast(COLORCLIP ? "Color copied" : "Nothing to copy here", !COLORCLIP);
}
function pasteChipColor(table, id, field) {
  if (!COLORCLIP) { toast("Nothing copied", true); return; }
  var obj = rowArrFor(table).filter(function (x) { return x.id === id; })[0];
  var prev = obj ? obj[field] : null, next = COLORCLIP;
  if (prev === next) return;
  gridCellSet(table, id, field, next).then(render).then(function () {
    histPush("paste color",
      function () { return gridCellSet(table, id, field, prev).then(render); },
      function () { return gridCellSet(table, id, field, next).then(render); });
  }).catch(function (err) { toast(err.message, true); });
}
function pasteChipColorToSelected(table, field, gk) {
  if (!COLORCLIP) { toast("Nothing copied", true); return; }
  var ids = (ROWSEL[gk] || []).slice();
  if (!ids.length) { toast("Select some rows first", true); return; }
  var arr = rowArrFor(table), next = COLORCLIP;
  var before = ids.map(function (id) {
    var obj = arr.filter(function (x) { return x.id === id; })[0];
    return { id: id, val: obj ? obj[field] : null };
  });
  function apply(vals) {
    return Promise.allSettled(vals.map(function (x) { return gridCellSet(table, x.id, field, x.val); }));
  }
  apply(ids.map(function (id) { return { id: id, val: next }; })).then(function () {
    render();
    toast("Pasted color to " + ids.length + " row" + (ids.length > 1 ? "s" : ""));
    histPush("paste color to " + ids.length + " row" + (ids.length > 1 ? "s" : ""),
      function () { return apply(before).then(render); },
      function () { return apply(ids.map(function (id) { return { id: id, val: next }; })).then(render); });
  });
}

var PALETTE_ON = false;
/* Which toolbar popover is open ("fill"/"text"/"border"/"font"), so its
   own button can toggle it shut instead of the capture-mousedown closing then the
   click reopening it (D80). */
var PALETTE_KIND = null;
// A menu or picker fades out the way it faded in. Its id is dropped at once, so "is a menu open" checks and a menu opened
// right after it never see the one that is leaving.
function menuFadeOut(e) { e.removeAttribute("id"); e.classList.add("closing"); setTimeout(function () { e.remove(); }, 140); }
function closePalette() { var e = $("#palette"); if (e) menuFadeOut(e); PALETTE_ON = false; PALETTE_KIND = null; closeCtxMenu(); }
/* If the named popover is already open, close it and report handled (toggle off). */
function togglePalette(kind) { if (PALETTE_KIND === kind) { closePalette(); return true; } return false; }

/* Right-click context menu on a scheduler cell (D66). "Set color…" was
   dropped (D219, Nate: "set color can go away cause i can paint bucket
   color in if i want" — the toolbar's Fill button already covers it).
   "Mark/Clear truck off" now applies to the current multi-selection when
   the clicked cell is part of one, else just that cell's own day. */
function closeCtxMenu() { var m = $("#ctxmenu"); if (m) menuFadeOut(m); }
function openCtxMenu(x, y, key) {
  closeCtxMenu();
  var cv = CELLS[key], p = key.split("|"), truckId = p[0], ds = p[1];
  var isOff = !!OFFDAYS[truckId + "|" + ds], hasChip = !!(cv && cv.oid);
  var many = selectedKeys(key).length > 1, cellOff = cellIsOff(key);
  var items = [];
  // An empty cell: make a new order that goes right in it.
  if (!hasChip && !cellOff && !isOff && !many && !(cv && cv.text && String(cv.text).trim())) items.push({ a: "neworder", t: "New order" });
  // two ways to give time off: just these cells (a partial day), or the truck's whole day
  if (!hasChip) items.push({ a: "celloff", t: (cellOff ? "Clear " : "Mark ") + (many ? "selected cells" : "this cell") + " off" });
  items.push({ a: "off", t: isOff ? "Clear whole day off" : "Mark whole day off" });
  if (hasChip) items.push({ a: "open", t: "Open order" }, { a: "copy", t: "Copy chip" }, { a: "clear", t: "Clear cell" });
  else items.push({ a: "paste", t: "Paste chip" });
  if (!hasChip && cv && cv.text && String(cv.text).trim() && !cellOff) items.push({ a: "toload", t: "Turn into load" });
  // A note can carry a PO / PU # and Delivery # for the driver; they go out with Publish Schedule.
  var realTruck = DB.trucks.some(function (t) { return t.id === truckId; }), fmN = (cv && cv.fmt) || {};
  if (!hasChip && !cellOff && !isOff && realTruck && !many) items.push({ a: "nums", t: fmN.pu || fmN.del ? "Edit numbers" : "Add numbers" });
  var colT = realTruck && DB.trucks.filter(function (t) { return t.id === truckId; })[0];
  if (colT) items.push({ a: "pubtruck", t: "Publish " + (dFirst(colT.driver_name) || "Truck " + colT.number) + " only" });
  var m = document.createElement("div");
  m.id = "ctxmenu"; m.className = "ctxmenu";
  m.innerHTML = items.map(function (it) { return '<button data-a="' + it.a + '">' + it.t + "</button>"; }).join("");
  document.body.appendChild(m);
  var r = m.getBoundingClientRect();
  m.style.left = Math.min(x, window.innerWidth - r.width - 8) + "px";
  m.style.top = Math.min(y, window.innerHeight - r.height - 8) + "px";
  m.addEventListener("click", function (e) {
    var b = e.target.closest("[data-a]"); if (!b) return;
    var a = b.getAttribute("data-a");
    closeCtxMenu();
    if (a === "celloff") cellOffToggleCells(selectedKeys(key), key);
    else if (a === "off") truckOffToggleCells(selectedKeys(key), truckId, ds);
    else if (a === "open" && cv && cv.oid) openOrder(cv.oid);
    else if (a === "copy") copyCell(key);
    else if (a === "paste") pasteCell(key);
    else if (a === "toload") pasteLoadModal(key, cv.text);
    else if (a === "nums") noteNumbersModal(key);
    else if (a === "neworder") newOrderModal(key);
    else if (a === "pubtruck") publishTruckAsk(truckId);
    else if (a === "clear") clearCellKey(key);
  });
}
/* The keys a color/action applies to: the multi-selection if the acted-on cell
   is part of it, else just that cell (D66). */
var MULTISEL = [];        // selected scheduler cell KEYS (for color/format actions)
var SELSET = [];          // selected cell ELEMENTS (any grid — drives the highlight)
function selectedKeys(key) {
  if (MULTISEL.length && MULTISEL.indexOf(key) >= 0) return MULTISEL.slice();
  return [key];
}
/* Paint the given cell elements as the selection, and keep MULTISEL (scheduler
   keys) in sync so color/format still target the right cells. */
function setSel(tds) {
  [].forEach.call(document.querySelectorAll("td.selrange"), function (td) {
    td.classList.remove("selrange"); td.classList.remove("colrange");
  });
  [].forEach.call(document.querySelectorAll("th.colsel"), function (th) { th.classList.remove("colsel"); });
  if (typeof COLSEL !== "undefined") COLSEL = null;
  SELSET = tds || [];
  if (SELSET.length && SEL) { SEL.classList.remove("sel"); SEL = null; }
  SELSET.forEach(function (td) { td.classList.add("selrange"); });
  MULTISEL = SELSET.filter(function (td) { return td.dataset.key; }).map(function (td) { return td.dataset.key; });
  if (typeof positionFillHandle === "function") positionFillHandle();
}
function clearMulti() {
  setSel([]);
  if (SEL) { SEL.classList.remove("sel"); SEL = null; }
  if (typeof SEL_ANCHOR !== "undefined") SEL_ANCHOR = null;
  if (typeof positionFillHandle === "function") positionFillHandle();
}
function clearCellKey(key) {
  var cv = CELLS[key]; if (!cv) return;
  if (cv.oid) {
    var oid = cv.oid;
    confirmHistoricalMove(key, "STAGE", function () {
      moveLoad(oid, key, "STAGE").then(function () {
        histPush("clear cell", function () { return moveLoad(oid, "STAGE", key); },
          function () { return moveLoad(oid, key, "STAGE"); });
      }).catch(function (e) { toast(e.message, true); });
    });
  } else if (cv.text != null) {
    var t = cv.text;
    scheduleNote(key, "").then(function () {
      histPush("clear cell", function () { return scheduleNote(key, t); },
        function () { return scheduleNote(key, ""); });
    });
  }
}
/* Day rows are display structure, but still participate in universal history.
   Removing the bottom extra row compacts each truck into its first open slot;
   a load with no opening is safely returned to Staging. */
function dayBaseRows(ds) {
  var dow = new Date(ds + "T00:00:00Z").getUTCDay(), weekend = dow === 0 || dow === 6;
  return weekend && !weekendOpen(ds) ? 1 : 3;
}
function showDayRows(ds, count) {
  var base = dayBaseRows(ds);
  if (count > base) DAYADD[ds] = count; else delete DAYADD[ds];
  schedNode = null; render();
  requestAnimationFrame(function () {
    var el = document.getElementById("row-" + ds); if (el) el.scrollIntoView({ block: "center" });
  });
  return Promise.resolve();
}
function addDayRow(ds) {
  if (ds < TODAY) { toast("Past-day rows are locked", true); return; }
  var rowhd = (schedNode && schedNode.querySelector("#row-" + ds)) || document.querySelector("#row-" + ds);
  if (!rowhd) return;
  var before = rowhd.rowSpan || 1, after = before + 1;
  showDayRows(ds, after).then(function () {
    histPush("add scheduler row", function () { return showDayRows(ds, before); },
      function () { return showDayRows(ds, after); });
  });
}
function cloneCellState(cv) {
  return cv ? { text: cv.text || "", catId: cv.catId || "", fmt: JSON.parse(JSON.stringify(cv.fmt || {})) } : null;
}
function clearNoteState(key) {
  return scheduleNote(key, "").then(function () { return setCellColor(key, ""); })
    .then(function () { return fmtSetFull({ kind: "sched", key: key }, {}); });
}
function putNoteState(key, state) {
  return scheduleNote(key, state.text || "").then(function () { return setCellColor(key, state.catId || ""); })
    .then(function () { return fmtSetFull({ kind: "sched", key: key }, state.fmt || {}); });
}
function serial(list, fn) {
  return list.reduce(function (p, x) { return p.then(function () { return fn(x); }); }, Promise.resolve());
}
function applyRemovedRow(plans, forward) {
  return serial(forward ? plans : plans.slice().reverse(), function (p) {
    if (p.oid) return forward ? moveLoad(p.oid, p.from, p.to) : moveLoad(p.oid, p.to, p.from);
    if (forward) return clearNoteState(p.from).then(function () { return p.to === "STAGE" ? null : putNoteState(p.to, p.state); });
    return (p.to === "STAGE" ? Promise.resolve() : clearNoteState(p.to)).then(function () { return putNoteState(p.from, p.state); });
  });
}
function removeDayRow(ds) {
  if (ds < TODAY) { toast("Past-day rows are locked", true); return; }
  var rowhd = (schedNode && schedNode.querySelector("#row-" + ds)) || document.querySelector("#row-" + ds);
  if (!rowhd) return;
  var shown = rowhd.rowSpan || 1, base = dayBaseRows(ds);
  if (shown <= base) { toast("No extra row to remove", true); return; }
  var plans = [];
  DB.trucks.forEach(function (t) {
    var from = cellKey(t.id, ds, shown), cv = CELLS[from]; if (!cv) return;
    var to = "STAGE";
    for (var s = 1; s < shown; s++) {
      var candidate = cellKey(t.id, ds, s);
      if (!CELLS[candidate]) { to = candidate; break; }
    }
    plans.push(cv.oid ? { oid: cv.oid, from: from, to: to } : { from: from, to: to, state: cloneCellState(cv) });
  });
  function execute() {
    applyRemovedRow(plans, true).then(reload).then(function () { return showDayRows(ds, shown - 1); }).then(function () {
      histPush("remove scheduler row", function () {
        return showDayRows(ds, shown).then(function () { return applyRemovedRow(plans, false); }).then(reload);
      }, function () {
        return applyRemovedRow(plans, true).then(reload).then(function () { return showDayRows(ds, shown - 1); });
      });
      toast(plans.length ? "Row removed; its contents were shifted up or staged" : "Row removed");
    }).catch(function (e) { toast(e.message, true); });
  }
  if (plans.length) confirmModal("Remove the bottom row? Its contents will shift into open cells; loads with no open cell move to Staging. Undo restores the row.", execute, "Remove Row");
  else execute();
}
function openDayMenu(x, y, rowhd) {
  closeCtxMenu();
  var ds = (rowhd.id || "").replace("row-", ""); if (!ds) return;
  var m = document.createElement("div"); m.id = "ctxmenu"; m.className = "ctxmenu";
  var shown = rowhd.rowSpan || 1;
  var dow = new Date(ds + "T00:00:00Z").getUTCDay(), weekend = dow === 0 || dow === 6;
  var wkOpen = weekend && weekendOpen(ds), wkLocked = wkOpen && !!DAYREAL[ds];
  var base = weekend && !wkOpen ? 1 : 3;
  var past = ds < TODAY, removable = shown > base;
  var hasNote = !!dayNote(ds);
  // Collapse works on any open weekend except one with a load or a typed note on it (that would hide them).
  m.innerHTML = (weekend ? '<button data-weekend-toggle="' + ds + '"' + (past || wkLocked ? " disabled" : "") + (wkLocked ? ' title="It has loads or notes on it"' : "") + '>' +
      (wkOpen ? "Collapse weekend" : "Activate weekend") + '</button>' : "") +
    '<button data-day-add="' + ds + '"' + (past ? " disabled" : "") + '>Add row to this day</button>' +
    '<button data-day-remove="' + ds + '"' + (removable && !past ? "" : " disabled") + '>Remove row</button>' +
    '<button data-day-note="' + ds + '">' + (hasNote ? "Edit day note…" : "Add day note…") + '</button>';
  document.body.appendChild(m);
  var r = m.getBoundingClientRect();
  m.style.left = Math.min(x, window.innerWidth - r.width - 8) + "px";
  m.style.top = Math.min(y, window.innerHeight - r.height - 8) + "px";
  m.addEventListener("click", function (e) {
    var add = e.target.closest("[data-day-add]"), remove = e.target.closest("[data-day-remove]");
    var toggle = e.target.closest("[data-weekend-toggle]"), note = e.target.closest("[data-day-note]");
    if (!add && !remove && !toggle && !note) return;
    e.preventDefault(); e.stopPropagation(); closeCtxMenu();
    if (toggle) {
      var tds = toggle.dataset.weekendToggle;
      if (weekendOpen(tds)) delete WEEKEND_ON[tds]; else WEEKEND_ON[tds] = true;
      localStorage.setItem("weekendActive", JSON.stringify(WEEKEND_ON));
      schedNode = null; render(); requestAnimationFrame(function () {
        var el = document.getElementById("row-" + tds); if (el) el.scrollIntoView({ block: "center" });
      });
    } else if (add) addDayRow(add.dataset.dayAdd);
    else if (note) dayNoteModal(note.dataset.dayNote);
    else if (!remove.disabled) removeDayRow(remove.dataset.dayRemove);
  });
}
/* Generic right-click menu (D85 Phase 2) — Database field/column headers and
   sheet/database tabs. Distinct from openCtxMenu (scheduler cells, keyed by
   cell key) since these act on metadata rows, not schedule cells. Items are
   [{label, danger, run}]; run() fires on click, menu closes first. */
function openMenu(x, y, items) {
  closeCtxMenu(); closePalette();
  var m = document.createElement("div"); m.id = "ctxmenu"; m.className = "ctxmenu";
  m.innerHTML = items.map(function (it, i) {
    return '<button data-mi="' + i + '"' + (it.danger ? ' class="bad"' : "") + ">" + esc(it.label) + "</button>";
  }).join("");
  document.body.appendChild(m);
  var r = m.getBoundingClientRect();
  m.style.left = Math.min(x, window.innerWidth - r.width - 8) + "px";
  m.style.top = Math.min(y, window.innerHeight - r.height - 8) + "px";
  m.addEventListener("click", function (e) {
    var b = e.target.closest("[data-mi]"); if (!b) return;
    closeCtxMenu(); items[+b.dataset.mi].run();
  });
}
document.addEventListener("contextmenu", function (e) {
  /* Generic color-chip copy/paste (D127 follow-up #3) — right-click to copy
     one chip's hex, right-click another to paste it, or select several rows
     first (numbered gutter) and paste to all of them at once. */
  var cchip = e.target.closest && e.target.closest("[data-colorchip-generic]");
  if (cchip) {
    e.preventDefault();
    var cparts = cchip.dataset.colorchipGeneric.split("|"), ctable = cparts[0], cid = cparts[1], cfield = cparts[2];
    // The chip's displayed text falls back to "#888888" when no color is
    // actually set (fieldCell) — that's a visual placeholder, not a real
    // stored value, so Copy must read the row's real data, not the DOM text
    // (copying the placeholder pasted a literal #888888 as if it were a
    // genuine color, caught live testing).
    var cobj = rowArrFor(ctable).filter(function (x) { return x.id === cid; })[0];
    var curHex = cobj ? cobj[cfield] : null, gk2 = ctable, selCount = (ROWSEL[gk2] || []).length;
    var citems = [];
    if (curHex) citems.push({ label: "Copy color", run: function () { copyChipColor(curHex); } });
    if (COLORCLIP) citems.push({ label: "Paste color here", run: function () { pasteChipColor(ctable, cid, cfield); } });
    if (COLORCLIP && selCount >= 1)
      citems.push({ label: "Paste color to " + selCount + " selected", run: function () { pasteChipColorToSelected(ctable, cfield, gk2); } });
    openMenu(e.clientX, e.clientY, citems);
    return;
  }
  var rh = e.target.closest && e.target.closest("td.rowhd");
  if (rh && rh.id) { e.preventDefault(); openDayMenu(e.clientX, e.clientY, rh); return; }

  /* Database field header (builtin or custom, D85) — conditional formatting,
     hide, and (custom fields only) delete. Replaces the old inline ⋮ button. */
  var fth = e.target.closest && e.target.closest("th[data-fieldid]");
  if (fth) {
    e.preventDefault();
    var fld = (DB.fields || []).filter(function (f) { return f.id === fth.dataset.fieldid; })[0];
    if (!fld) { openMenu(e.clientX, e.clientY, [{ label: "Select column", run: function () { selectDatabaseColumn(fth); } }]); return; }
    var fitems = [
      { label: "Select column", run: function () { selectDatabaseColumn(fth); } },
      { label: "Rename column…", run: function () { renameFieldAt(fth, fld); } },
      { label: "Conditional formatting…", run: function () { condFmtFieldModal(fld); } }
    ];
    // Only a plain generic column-backed field can become a managed dropdown
    // (D144) — the special `ui` handlers (designation/equipment/truckdriver/
    // color) are already their own dropdown-equivalent systems, custom
    // (json-storage) fields get Type+options through their own add-field
    // modal, and a locked field can't be retyped server-side anyway.
    if (!fld.ui && fld.storage !== "json" && !fld.locked)
      fitems.push({ label: "Dropdown options…", run: function () { fieldOptionsModal(fld); } });
    if (fld.storage === "json") fitems.push({ label: "Delete field", danger: true, run: function () {
      confirmModal('Delete field "' + fld.label + '"? Its data is lost.', function () {
        api("field/delete", { id: fld.id }).then(reload).catch(function (err) { toast(err.message, true); });
      }, "Delete Field");
    } });
    openMenu(e.clientX, e.clientY, fitems);
    return;
  }
  /* Legacy custom-column header (the 4 builtins' grid_columns, D47). */
  var cth = e.target.closest && e.target.closest("th[data-customcol]");
  if (cth) {
    e.preventDefault();
    var col = (DB.grid_columns || []).filter(function (c) { return c.id === cth.dataset.customcol; })[0];
    if (!col) { openMenu(e.clientX, e.clientY, [{ label: "Select column", run: function () { selectDatabaseColumn(cth); } }]); return; }
    openMenu(e.clientX, e.clientY, [
      { label: "Select column", run: function () { selectDatabaseColumn(cth); } },
      { label: "Edit column…", run: function () { columnModal(col.grid, col); } },
      { label: "Delete column", danger: true, run: function () {
        confirmModal('Delete column "' + col.label + '"? Its data is lost.', function () {
          api("grid/column/delete", { id: col.id }).then(reload).catch(function (err) { toast(err.message, true); });
        }, "Delete Column");
      } }
    ]);
    return;
  }
  /* Any other database column header: at least Select column. */
  var gth = e.target.closest && e.target.closest("th[data-colref]");
  if (gth) {
    e.preventDefault();
    openMenu(e.clientX, e.clientY, [{ label: "Select column", run: function () { selectDatabaseColumn(gth); } }]);
    return;
  }
  /* Custom Database sheet tab (D74) — rename/delete. */
  var sheetTab = e.target.closest && e.target.closest('.sub-tab[data-sub^="sheet:"]');
  if (sheetTab) {
    e.preventDefault();
    var sid = sheetTab.dataset.sub.slice(6), sh = sheetById(sid); if (!sh) return;
    openMenu(e.clientX, e.clientY, [
      { label: "Rename sheet…", run: function () {
        inlineRename(sheetTab, sh.name, function (v) {
          api("sheet", { id: sid, name: v }).then(reload).catch(function (err) { toast(err.message, true); });
        });
      } },
      { label: "Delete sheet", danger: true, run: function () {
        confirmModal('Delete sheet "' + sh.name + '" and all its cells? This cannot be undone.', function () {
          api("sheet", { id: sid, delete: true }).then(function () {
            return reload().then(function () { SEC = "database"; SUB = "bagger"; render(); });
          }).catch(function (err) { toast(err.message, true); });
        }, "Delete Sheet");
      } }
    ]);
    return;
  }
  /* Database tab — rename (any), delete (custom ones only). */
  var dbTab = e.target.closest && e.target.closest(".sub-tab[data-sub]");
  if (dbTab && SEC === "database") {
    var ent = entityByKey(dbTab.dataset.sub);
    if (ent) {
      e.preventDefault();
      var dbItems = [{ label: "Rename database…", run: function () { renameEntityAt(dbTab, ent); } }];
      if (ent.kind === "custom") dbItems.push({ label: "Delete database", danger: true, run: function () {
        confirmModal('Delete database "' + ent.name + '" and all its rows? This cannot be undone.', function () {
          api("entity/delete", { id: ent.id }).then(function () {
            return reload().then(function () { SUB = subsOf("database")[0].k; render(); });
          }).catch(function (err) { toast(err.message, true); });
        }, "Delete Database");
      } });
      openMenu(e.clientX, e.clientY, dbItems);
      return;
    }
  }

  /* A load in Staging: put it on hold (or back). */
  var stChip = e.target.closest && e.target.closest('#rail [data-from="STAGE"][data-oid]');
  if (stChip) {
    var so = order(stChip.dataset.oid);
    if (so) {
      e.preventDefault();
      var held = stageOnHold(so), sid = so.id, items = [
        { label: "Open order", run: function () { openOrder(sid); } },
        { label: "Copy order", run: function () { copyOrderRun(sid); } },
        { label: held ? "Take off hold" : "Put on hold", run: function () { stageHold(sid, !held); } },
        { label: "Remove from Staging", run: function () { STAGED = STAGED.filter(function (x) { return x !== sid; }); renderRail(); } }
      ];
      if (canCancelOrder(so)) items.push({ label: "Cancel order", danger: true, run: function () {
        confirmModal("Cancel " + (so.rexius_order_no || so.broker_load_no || buildChip(so).title || "this order") + "? It stays on file, comes off Staging and every report, and can be restored later.", function () {
          api("order/cancel", { id: sid, cancelled: true }).then(function () { STAGED = STAGED.filter(function (x) { return x !== sid; }); return reload(); })
            .then(function () { toast("Order cancelled. It stays on file."); }).catch(function (err) { toast(err.message, true); });
        }, "Cancel Order", false, "Never Mind");
      } });
      if (canDeleteOrder(so)) items.push({ label: "Delete order…", danger: true, run: function () { delOrderModal(sid); } });
      openMenu(e.clientX, e.clientY, items);
      return;
    }
  }
  /* A truck's column header: publish just that driver. */
  var trkTh = e.target.closest && e.target.closest("th.trkcol[data-truckid]");
  if (trkTh) {
    var pt = DB.trucks.filter(function (x) { return x.id === trkTh.dataset.truckid; })[0];
    if (pt) {
      e.preventDefault();
      openMenu(e.clientX, e.clientY, [{ label: "Publish " + (dFirst(pt.driver_name) || "Truck " + pt.number) + " only", run: function () { publishTruckAsk(pt.id); } }]);
      return;
    }
  }
  var td = e.target.closest && e.target.closest("td[data-key]:not([data-field])");
  if (!td) return;
  e.preventDefault();
  openCtxMenu(e.clientX, e.clientY, td.dataset.key);
});
/* Publish one driver: that truck's tab and its Current Week column go out now; everyone else keeps what they have. */
function publishTruckAsk(truckId) {
  var t = DB.trucks.filter(function (x) { return x.id === truckId; })[0]; if (!t) return;
  var who = dFirst(t.driver_name) || "Truck " + t.number;
  openModal('<div class="modal-hd"><h2>Publish ' + esc(who) + ' Only</h2></div><div class="modal-body">' +
    '<p style="font-size:var(--fs-label);color:var(--ink-3);margin:0 0 10px;line-height:1.5">' + esc(who) + "'s tab shows these days. " + esc(who) +
    "'s column on Current Week is updated for the days everyone has now. Everyone else keeps what they have until the next Publish Schedule.</p>" +
    '<label class="mf"><span>First Day</span><input type="text" inputmode="numeric" placeholder="MM/DD/YYYY" data-smartdate id="pt-start" data-last-iso="' + TODAY + '" value="' + esc(isoToMdy(TODAY)) + '"></label>' +
    '<label class="mf"><span>Days</span><input type="number" id="pt-days" min="1" max="14" step="1" value="' + CW_DAYS + '"></label></div>' +
    '<div class="modal-ft"><span style="flex:1"></span><button class="btn" id="modal-cancel">Cancel</button>' +
    '<button class="btn pri" id="pt-go" data-truck="' + esc(truckId) + '">Publish ' + esc(who) + " Only</button></div>");
  setTimeout(function () { var i = $("#pt-days"); if (i) i.focus(); }, 0);
}
function publishTruckGo() {
  var b = $("#pt-go"); if (!b) return;
  var si = $("#pt-start"), start = (si && si.dataset.lastIso) || TODAY;
  var days = Math.max(1, Math.min(14, parseInt(($("#pt-days") || {}).value, 10) || CW_DAYS));
  var t = DB.trucks.filter(function (x) { return x.id === b.dataset.truck; })[0]; if (!t) return;
  closeModal();
  publishTruckRun(t.id, dFirst(t.driver_name) || "Truck " + t.number, start, days);
}
document.addEventListener("click", function (e) { if (e.target.closest && e.target.closest("#pt-go")) publishTruckGo(); });
document.addEventListener("keydown", function (e) { if (e.key === "Enter" && e.target && (e.target.id === "pt-days" || e.target.id === "pt-start")) { e.preventDefault(); setTimeout(publishTruckGo, 0); } });
function publishTruckRun(truckId, who, start, days) {
  toast("Publishing " + who + "…");
  api("sheets/publish-truck", { truck_id: truckId, start_date: start, days: days }).then(function (r) {
    if (r && r.published_at) { try { localStorage.setItem("cwAdoptedAt", r.published_at); } catch (e) { /* private mode */ } }
    return reload().then(function () {
      DRIVER_SIG = "x"; loadDriverActivity(); pubRefresh(true);
      toast(who + "'s tab is published" + (r && r.current_week_updated === false ? ". Their Current Week column stays as it was: the days changed since the last Publish Schedule." : ""));
    });
  }).catch(function (e) { toast(e.message, true); });
}
/* pointerdown, not mousedown (D259 fix) — found live: clicking a Scheduler
   cell to dismiss an open #ctxmenu/#palette silently failed to close either
   one, because selStart's own pointerdown handler (10-select.js) calls
   e.preventDefault() for every ordinary cell click (D83, to make single-
   cell pointer-based selection work), and per the Pointer Events spec that
   suppresses the compatibility "mousedown" event this listener used to key
   off — so the click landed, selection moved, but the stale menu/palette
   stayed on screen. pointerdown always fires regardless of any later
   preventDefault(), and registering here (09-color.js, alphabetically
   before 10-select.js) still runs this closer before selStart's own
   handler — same ordering trick D254's note-border-drag already relies on. */
document.addEventListener("pointerdown", function (e) {
  // A toolbar palette-opener owns its toggle — don't close here on its mousedown,
  // or the following click would just reopen it (D80).
  var opener = e.target.closest && e.target.closest('.fmtbar [data-fb="fill"],.fmtbar [data-fb="text"],.fmtbar [data-fb="border"],.fmtbar [data-fb="font"]');
  if (PALETTE_ON && !opener && !(e.target.closest && e.target.closest("#palette"))) closePalette();
  if (!(e.target.closest && e.target.closest("#ctxmenu"))) closeCtxMenu();
}, true);
/* ═══ 10-select ═══ */
/* ── Multi-cell selection (D66/D68/D70/D71) — spreadsheet-style, two ways so it's
   solid on a trackpad: click-drag a marquee, OR click one cell then shift-click
   another to select the whole rectangle (no dragging needed). A chip still drags
   to move a load, so selection only starts on the cell background.

   D70: NO pointer capture. setPointerCapture on a plain <div> is buggy in Safari
   (and some Chrome builds) — captured pointermove events don't bubble back to the
   document listener. Without capture, pointermove fires on the element under the
   cursor and bubbles to document in every browser. A `selectstart` guard blocks
   Safari's native text-selection during a drag.

   D71: the highlight is styled with var(--focus) (D172 split this off the
   personalizable var(--brand) so a selection ring reads the same regardless
   of accent choice) — it was long broken because the CSS referenced a
   nonexistent var(--accent), so selection worked but painted nothing.
   Confirm the paint, not just the logic. */
var MARQ = null, SEL_ANCHOR = null, COLSEL = null;
function selectDatabaseColumn(th) {
  var key = th.dataset.colgrid + "|" + th.dataset.colref;
  if (COLSEL === key) { clearMulti(); return; }
  var tr = th.parentNode, idx = [].indexOf.call(tr.children, th), table = th.closest("table");
  var cells = [].map.call(table.tBodies[0].rows, function (row) { return row.children[idx]; })
    .filter(function (td) { return td && !td.classList.contains("col-plus-cell"); });
  setSel(cells); cells.forEach(function (td) { td.classList.add("colrange"); });
  th.classList.add("colsel"); COLSEL = key;
}
function killMarquee() { [].forEach.call(document.querySelectorAll(".marquee"), function (b) { b.remove(); }); }
/* Selectable cells inside a grid: scheduler/Current-Week (td[data-key]) and the
   Database grids (td[data-field]) — so selection works app-wide (D68). */
function gridSelCells(wrap) {
  return wrap ? [].slice.call(wrap.querySelectorAll("td[data-key],td[data-field]")) : [];
}
function boxTds(wrap, x1, y1, x2, y2) {
  var lox = Math.min(x1, x2), hix = Math.max(x1, x2), loy = Math.min(y1, y2), hiy = Math.max(y1, y2);
  return gridSelCells(wrap).filter(function (td) {
    var r = td.getBoundingClientRect();
    return r.right >= lox && r.left <= hix && r.bottom >= loy && r.top <= hiy;
  });
}
function rectTds(wrap, a, b) {
  // 1px inside the two cells' outer edges: a neighbour that only touches the edge is not part of the range (Shift+click used
  // to take an extra row and column on every side, so Delete / paste hit cells you never picked).
  var ra = a.getBoundingClientRect(), rb = b.getBoundingClientRect();
  return boxTds(wrap, Math.min(ra.left, rb.left) + 1, Math.min(ra.top, rb.top) + 1, Math.max(ra.right, rb.right) - 1, Math.max(ra.bottom, rb.bottom) - 1);
}
/* Pointer-based marquee — one code path for mouse, trackpad, and touch. No
   pointer capture (see header); document-level move/up listeners catch the drag
   because events bubble up from whatever cell the cursor is over. */
function selStart(e) {
  if (e.button !== 0 && e.pointerType === "mouse") return;
  // The formatting UI acts ON the selection — clicking it must NOT clear it.
  if (e.target.closest("#palette,#ctxmenu,#drawer,.fmtbar,header")) return;
  if (e.target.closest(".col-resize")) return;   // column resize owns this drag (D85)
  if (e.target.closest("#fillhandle")) return;   // fill-handle drag owns this (D118)
  if (e.target.closest("th[data-colref],.col-plus-h")) return; // header click/drag owns this
  // Cmd / Ctrl / Option held: add or remove single cells without losing the rest (drag to add a block). Any grid, any page.
  if ((e.metaKey || e.ctrlKey || e.altKey) && !e.shiftKey) {
    var atd = e.target.closest("td[data-key],td[data-field]"), awrap = e.target.closest(".grid-wrap");
    if (atd && awrap && gridSelCells(awrap).length && !e.target.closest("input,textarea,select,button,a,.cell-input,[data-rowsel],th,.col-resize,#fillhandle,#palette,#ctxmenu,#drawer,.fmtbar,header")) {
      if (typeof EDITING !== "undefined" && EDITING && EDITING.td !== atd) commitEdit();
      var base = SELSET.length ? SELSET.slice() : (SEL && awrap.contains(SEL) ? [SEL] : []);
      var bi = base.indexOf(atd);
      if (bi >= 0) base.splice(bi, 1); else base.push(atd);
      SEL_ANCHOR = atd;
      if (SEL) { SEL.classList.remove("sel"); SEL = null; }
      if (base.length === 1) { setSel([]); selectCell(base[0]); }
      else if (base.length === 0) clearMulti();
      else setSel(base);
      if (!e.target.closest(".chip")) e.preventDefault();   // a chip keeps its own drag
      MARQ = { x0: e.clientX, y0: e.clientY, sx0: awrap.scrollLeft, sy0: awrap.scrollTop, wrap: awrap, moved: false, box: null, lastX: e.clientX, lastY: e.clientY,
               add: base.slice(), scrollTimer: setInterval(marqueeAutoScrollTick, 16) };
      if (e.target.closest(".chip")) { clearInterval(MARQ.scrollTimer); MARQ = null; }
      return;
    }
  }
  // A chip drag or any other control click means the user moved on — drop the
  // marquee so the next format doesn't hit stale cells (D82).
  if (e.target.closest(".chip")) { clearMulti(); return; }   // chip drag wins
  // Truck column header drag (D87) — same reasoning as chips: this pointerdown's
  // preventDefault() below would otherwise swallow the native HTML5 dragstart
  // AND start a cell marquee under the header, which is what made column drag
  // look like "it selects the cell underneath it" (Nate).
  if (e.target.closest("th.trkcol")) return;
  if (e.target.closest("input,textarea,select,button,a,.cell-input,[data-rowsel]")) { clearMulti(); return; }
  var wrap = e.target.closest(".grid-wrap");
  if (!wrap || !gridSelCells(wrap).length) { clearMulti(); return; }
  var td = e.target.closest("td[data-key],td[data-field]");
  if (e.shiftKey && SEL_ANCHOR && wrap.contains(SEL_ANCHOR)) {   // shift-click = rectangle
    e.preventDefault();
    setSel(rectTds(wrap, SEL_ANCHOR, td || SEL_ANCHOR));
    MARQ = null; return;
  }
  if (!td) { clearMulti(); return; }
  if (td) {
    // The preventDefault below suppresses the compatibility `mousedown`, so the
    // old mousedown→selectCell path never fired on a real click — single-cell
    // selection was dead (D83). Select here instead, committing any open edit
    // first (mirrors the mousedown handler in 06).
    if (td === SEL && !e.shiftKey) {
      e.preventDefault(); clearMulti(); MARQ = null; return; // same cell toggles off
    }
    if (typeof EDITING !== "undefined" && EDITING && EDITING.td !== td) commitEdit();
    SEL_ANCHOR = td;
    selectCell(td);
  }
  e.preventDefault();                                // stops native text-select / drag
  MARQ = { x0: e.clientX, y0: e.clientY, sx0: wrap.scrollLeft, sy0: wrap.scrollTop, wrap: wrap, moved: false, box: null, lastX: e.clientX, lastY: e.clientY,
           scrollTimer: setInterval(marqueeAutoScrollTick, 16) };
}
function selMove(e) {
  if (!MARQ) return;
  MARQ.lastX = e.clientX; MARQ.lastY = e.clientY;
  if (!MARQ.moved && Math.abs(e.clientX - MARQ.x0) + Math.abs(e.clientY - MARQ.y0) < 4) return;
  MARQ.moved = true; e.preventDefault();
  var an = marqAnchor();
  drawMarquee(e.clientX, e.clientY);
  setSel(marqCells(an));
}
function drawMarquee(x1, y1) {
  if (!MARQ.box) { killMarquee(); MARQ.box = document.createElement("div"); MARQ.box.className = "marquee"; document.body.appendChild(MARQ.box); }
  var an = marqAnchor(), vr = MARQ.wrap.getBoundingClientRect();
  var ax = Math.max(vr.left, Math.min(vr.right, an.x)), ay = Math.max(vr.top, Math.min(vr.bottom, an.y));
  var x = Math.min(x1, ax), y = Math.min(y1, ay), w = Math.abs(x1 - ax), h = Math.abs(y1 - ay);
  MARQ.box.style.cssText = "position:fixed;left:" + x + "px;top:" + y + "px;width:" + w + "px;height:" + h + "px";
}
/* Drag near the edge of a scroll container and it keeps scrolling (Nate's
   ask, both for a marquee select and, further down, the fill handle) — a
   plain pointermove-driven drag never fires again once the cursor stops
   moving, so an ordinary drag-to-the-edge just sits there instead of
   revealing more rows the way Excel/Sheets does. Shared by both drags:
   nudges wrap.scrollTop toward whichever edge (x,y) is within GRID_SCROLL
   _EDGE of, returns whether it actually scrolled. A setInterval-driven
   caller, not requestAnimationFrame — rAF callbacks are paused outright by
   the browser whenever the tab/window isn't the foreground one, which
   would silently kill auto-scroll the moment focus moved elsewhere
   mid-drag; a plain timer keeps firing regardless. Vertical only — that's
   what was asked; the same pattern extends to horizontal if needed. */
var GRID_SCROLL_EDGE = 28, GRID_SCROLL_SPEED = 14;
function edgeAutoScroll(wrap, x, y) {
  var r = wrap.getBoundingClientRect();
  if (y < r.top + GRID_SCROLL_EDGE && wrap.scrollTop > 0) {
    wrap.scrollTop = Math.max(0, wrap.scrollTop - (GRID_SCROLL_SPEED + Math.min(60, Math.max(0, r.top + GRID_SCROLL_EDGE - y) / 2))); return true;
  }
  if (y > r.bottom - GRID_SCROLL_EDGE && wrap.scrollTop + wrap.clientHeight < wrap.scrollHeight) {
    wrap.scrollTop = Math.min(wrap.scrollHeight - wrap.clientHeight, wrap.scrollTop + GRID_SCROLL_SPEED + Math.min(60, Math.max(0, y - (r.bottom - GRID_SCROLL_EDGE)) / 2)); return true;
  }
  return false;
}
// Where the drag started, on screen right now: it moves up as the grid scrolls down, so rows that scroll out of view stay selected.
function marqAnchor() { return { x: MARQ.x0 + (MARQ.sx0 - MARQ.wrap.scrollLeft), y: MARQ.y0 + (MARQ.sy0 - MARQ.wrap.scrollTop) }; }
// The cells the drag covers, plus whatever was already picked when Cmd / Ctrl / Option was held.
function marqCells(a) {
  var box = boxTds(MARQ.wrap, a.x, a.y, MARQ.lastX, MARQ.lastY);
  if (!MARQ.add) return box;
  var out = MARQ.add.slice(); box.forEach(function (td) { if (out.indexOf(td) < 0) out.push(td); });
  return out;
}
function marqueeAutoScrollTick() {
  if (!MARQ || !MARQ.moved) return;
  if (edgeAutoScroll(MARQ.wrap, MARQ.lastX, MARQ.lastY)) {
    var a = marqAnchor();
    drawMarquee(MARQ.lastX, MARQ.lastY);
    setSel(marqCells(a));
  }
}
function endMarquee() {
  if (!MARQ) return;
  clearInterval(MARQ.scrollTimer);
  killMarquee();
  if (!MARQ.moved && !MARQ.add) setSel([]);          // keep the plain-click single cell (a Cmd/Ctrl/Option click keeps its set)
  MARQ = null;
}
/* ── Fill handle (D118) — Excel-style drag-to-fill ───────────────────────────
   V1 scope: single-cell source only (SEL, not a multi-cell marquee) — a
   selected block's tiled-pattern fill is a real Excel behavior but adds real
   complexity for a "click and fill a value" ask; easy to extend later.
   Reuses boxTds() from the marquee above, axis-constrained to the source
   cell's own row or column band so the drag only ever extends one direction
   at a time, same as Excel. Write path (fillCellOp) lives in 06 next to
   clearCellOp — same op/undo shape, one histPush per drag. */
var FILL = null;
function ensureFillHandleEl() {
  var el = document.getElementById("fillhandle");
  if (!el) { el = document.createElement("div"); el.id = "fillhandle"; document.body.appendChild(el); }
  return el;
}
function fillSourceTd() {
  if (!SEL || !SEL.dataset || !SEL.isConnected) return null;
  if (SEL.dataset.key) { var cv = CELLS[SEL.dataset.key]; if (cv && cv.oid) return null; }  // no fill over a load chip
  return SEL;
}
function positionFillHandle() {
  var el = ensureFillHandleEl(), td = fillSourceTd();
  if (!td) { el.style.display = "none"; return; }
  var r = td.getBoundingClientRect();
  el.style.left = (r.right - 4) + "px";
  el.style.top = (r.bottom - 4) + "px";
  el.style.display = "block";
}
function fillHandleDown(e) {
  var td = fillSourceTd(); if (!td) return;
  var wrap = td.closest(".grid-wrap"); if (!wrap) return;
  e.preventDefault(); e.stopPropagation();
  FILL = { source: td, wrap: wrap, targets: [], lastX: e.clientX, lastY: e.clientY,
           scrollTimer: setInterval(fillAutoScrollTick, 16) };
}
/* Highlight paints directly on the real target <td>s (a .fill-target class),
   not a separately-drawn overlay rectangle — that was the actual complaint:
   a floating div positioned by its own pixel math can drift out of alignment
   with the real cell borders/gaps, so the preview didn't visibly track what
   was really about to fill. Binding the highlight to the cells themselves
   makes misalignment impossible, same reasoning as the marquee's .selrange. */
function paintFillTargets(next) {
  var nextSet = next;
  FILL.targets.forEach(function (td) { if (nextSet.indexOf(td) < 0) td.classList.remove("fill-target"); });
  nextSet.forEach(function (td) { if (td !== FILL.source) td.classList.add("fill-target"); });
  FILL.targets = nextSet;
}
/* The actual box-and-paint math, factored out of the pointermove handler so
   the auto-scroll timer below can re-run it against the last known pointer
   position after a scroll shifts FILL.source (and every other cell)
   underneath it — same reasoning as the marquee's tick reusing boxTds. */
function fillHandleUpdate(x, y) {
  var r = FILL.source.getBoundingClientRect();
  var cx = (r.left + r.right) / 2, cy = (r.top + r.bottom) / 2;
  var vertical = Math.abs(y - cy) >= Math.abs(x - cx);
  var box = vertical
    ? { l: r.left, t: Math.min(r.top, y), rr: r.right, b: Math.max(r.bottom, y) }
    : { l: Math.min(r.left, x), t: r.top, rr: Math.max(r.right, x), b: r.bottom };
  // Inset every side 1px — boxTds' overlap test is inclusive (>=/<=), so a
  // box edge sitting exactly on a shared grid line also matches whatever
  // cell touches that same pixel from the other side. That happens on BOTH
  // axes here: the perpendicular one (source cell's own left/right, or
  // top/bottom, sits exactly on the next column's or row's edge) and the
  // fixed end of the drag axis (the source's own un-dragged edge sits
  // exactly on the cell before it). Caught live: dragging straight down one
  // column still filled the column next to it, and the row above the
  // source. The dragged (moving) edge tolerates the same inset fine — the
  // cursor is essentially never exactly on a boundary pixel mid-drag.
  box.l += 1; box.t += 1; box.rr -= 1; box.b -= 1;
  paintFillTargets(boxTds(FILL.wrap, box.l, box.t, box.rr, box.b));
}
function fillHandleMove(e) {
  if (!FILL) return;
  e.preventDefault();
  FILL.lastX = e.clientX; FILL.lastY = e.clientY;
  fillHandleUpdate(e.clientX, e.clientY);
}
function fillAutoScrollTick() {
  if (!FILL) return;
  if (edgeAutoScroll(FILL.wrap, FILL.lastX, FILL.lastY)) fillHandleUpdate(FILL.lastX, FILL.lastY);
}
/* Window losing focus mid-drag cancels, same as the marquee's blur handler
   — an interrupted drag shouldn't silently commit whatever happened to be
   highlighted at that moment. */
function cancelFillHandle() {
  if (!FILL) return;
  clearInterval(FILL.scrollTimer);
  FILL.targets.forEach(function (td) { td.classList.remove("fill-target"); });
  FILL = null;
}
function fillHandleUp() {
  if (!FILL) return;
  clearInterval(FILL.scrollTimer);
  var source = FILL.source, targets = FILL.targets.slice();
  targets.forEach(function (td) { td.classList.remove("fill-target"); });
  FILL = null;
  if (!targets.length) return;
  var val = fillValueOf(source);
  var ops = targets.map(function (td) {
    var v = val;   // a sheet formula's references move with it, row by row / column by column
    if (source.dataset.sheet && td.dataset.sheet && sheetIsFormula(v)) v = sheetShiftFormula(v, +td.dataset.r - +source.dataset.r, +td.dataset.c - +source.dataset.c);
    return fillCellOp(td, v);
  }).filter(Boolean);
  commitCellOps(ops, "fill", "Filled");
}
document.addEventListener("pointerdown", function (e) { if (e.target.closest("#fillhandle")) fillHandleDown(e); });
document.addEventListener("pointermove", fillHandleMove);
document.addEventListener("pointerup", fillHandleUp);
document.addEventListener("pointercancel", fillHandleUp);
document.addEventListener("scroll", positionFillHandle, true);

/* ── Note border-drag (D254) — Excel-style "grab the selection's edge to
   move it," scoped to a plain text schedule_notes cell (Nate: "on those
   text notes id like to be able to move them if i click and drag from the
   borders of the selection but leave the drag and fill dot on there and
   functionality alone"). Registered BEFORE selStart below so it can claim
   the pointerdown first — same document-target, so only
   stopImmediatePropagation (not stopPropagation) actually keeps selStart
   from also processing it. Only the cell the SELECTION is already on
   counts (matching the fill handle's own "already selected" precondition,
   D118) — grabbing near some OTHER cell's edge is just normal
   marquee/selection, not a move. Moves text only, same scope choice D250
   made for the drag-a-chip-onto-a-note case: the destination keeps
   whatever fmt it already had (scheduleNote's upsert only ever touches
   `body`) and the source clears via the same scheduleNote(key,"") call
   D82's "clearing keeps fmt" behavior already uses elsewhere — no attempt
   to also carry fmt/category across, consistent rather than a special case. */
/* 2026-12-04: it moves the whole cell like Sheets — the text AND its look (color, bold, borders, a note's PO / Delivery numbers,
   an off mark) — a colored cell with no text can be moved too, and the selected cell's edge shows the move cursor. */
var NOTEDRAG = null;
var NOTE_BORDER_PX = 7;
function noteHasData(cv) { return !!(cv && !cv.oid && ((cv.text && String(cv.text).trim()) || (cv.fmt && Object.keys(cv.fmt).length))); }
function noteDragSourceTd(e) {
  if (!SEL || SEL.dataset.key == null) return null;
  var cv = CELLS[SEL.dataset.key];
  if (!noteHasData(cv)) return null;                        // a typed or formatted cell only, never a load or a blank cell
  if (e.target.closest("td[data-key]") !== SEL) return null; // only the selection's own border
  var r = SEL.getBoundingClientRect();
  var nearEdge = e.clientX - r.left <= NOTE_BORDER_PX || r.right - e.clientX <= NOTE_BORDER_PX ||
    e.clientY - r.top <= NOTE_BORDER_PX || r.bottom - e.clientY <= NOTE_BORDER_PX;
  return nearEdge ? SEL : null;
}
function noteDragUpdate(x, y) {
  var el = document.elementFromPoint(x, y);
  var td = el && el.closest("td[data-key]");
  if (NOTEDRAG.target && NOTEDRAG.target !== td) NOTEDRAG.target.classList.remove("note-drop-target");
  if (td && td !== NOTEDRAG.source && !cellHasLoad(td.dataset.key)) {
    td.classList.add("note-drop-target"); NOTEDRAG.target = td;
  } else {
    NOTEDRAG.target = null;
  }
}
function noteDragAutoScrollTick() {
  if (!NOTEDRAG) return;
  if (edgeAutoScroll(NOTEDRAG.wrap, NOTEDRAG.lastX, NOTEDRAG.lastY)) noteDragUpdate(NOTEDRAG.lastX, NOTEDRAG.lastY);
}
function noteDragStart(e, td) {
  var wrap = td.closest(".grid-wrap"); if (!wrap) return;
  e.preventDefault(); e.stopImmediatePropagation();
  var src = CELLS[td.dataset.key];
  NOTEDRAG = { source: td, key: td.dataset.key, text: src.text || "", fmt: JSON.parse(JSON.stringify(src.fmt || {})), wrap: wrap,
               target: null, lastX: e.clientX, lastY: e.clientY,
               scrollTimer: setInterval(noteDragAutoScrollTick, 16) };
  td.classList.add("note-dragging");
}
function noteDragMove(e) {
  if (!NOTEDRAG) return;
  e.preventDefault();
  NOTEDRAG.lastX = e.clientX; NOTEDRAG.lastY = e.clientY;
  noteDragUpdate(e.clientX, e.clientY);
}
function noteDragEnd() {
  if (!NOTEDRAG) return;
  clearInterval(NOTEDRAG.scrollTimer);
  NOTEDRAG.source.classList.remove("note-dragging");
  if (NOTEDRAG.target) NOTEDRAG.target.classList.remove("note-drop-target");
  var fromKey = NOTEDRAG.key, toKey = NOTEDRAG.target && NOTEDRAG.target.dataset.key, text = NOTEDRAG.text, fmt = NOTEDRAG.fmt;
  NOTEDRAG = null;
  if (!toKey || toKey === fromKey) return;
  var was = CELLS[toKey] || {}, wasText = was.text || "", wasFmt = JSON.parse(JSON.stringify(was.fmt || {}));
  // put one cell's text and look in place (each step shows at once and saves behind)
  function put(key, t, f) {
    var cur = CELLS[key] || {};
    var saved = (cur.text || "") === t ? Promise.resolve() : scheduleNote(key, t);
    // the look shows right away too; it is saved after the text, one after the other
    var cv = CELLS[key] || (CELLS[key] = { text: "", fmt: {} });
    cv.fmt = JSON.parse(JSON.stringify(f || {}));
    if (!cv.oid && !(cv.text || "").trim() && !cv.catId && !Object.keys(cv.fmt).length) delete CELLS[key];
    repaintCell(key);
    return saved.then(function () { return fmtSetFull({ key: key }, f); });
  }
  function doMove() { return put(toKey, text, fmt).then(function () { return put(fromKey, "", {}); }); }
  function undoMove() { return put(fromKey, text, fmt).then(function () { return put(toKey, wasText, wasFmt); }); }
  confirmHistoricalMove(fromKey, toKey, function () {
    doMove().then(function () {
      histPush("move cell", undoMove, doMove);
      var td = document.querySelector('#main td[data-key="' + CSS.escape(toKey) + '"]');
      if (td && typeof selectCell === "function") selectCell(td);   // the selection follows the cell, like Sheets
    }).catch(function (err) { toast(err.message, true); });
  });
}
// The selected cell's edge shows the move cursor when its contents can be dragged.
document.addEventListener("pointermove", function (e) {
  if (NOTEDRAG || (typeof MARQ !== "undefined" && MARQ) || !SEL) return;
  var on = !!noteDragSourceTd(e);
  if (on !== !!SEL.classList.contains("note-grab")) SEL.classList.toggle("note-grab", on);
});
document.addEventListener("pointerdown", function (e) {
  if (e.target.closest("#fillhandle")) return; // fill handle owns this (checked first, above)
  var td = noteDragSourceTd(e);
  if (td) noteDragStart(e, td);
});
document.addEventListener("pointermove", noteDragMove);
document.addEventListener("pointerup", noteDragEnd);
document.addEventListener("pointercancel", noteDragEnd);

/* Pointer events drive it (unifies mouse/trackpad/touch); a parallel `mousedown`
   is NOT added so the two never fight. */
document.addEventListener("pointerdown", selStart);
document.addEventListener("pointermove", selMove);
document.addEventListener("pointerup", endMarquee);
document.addEventListener("pointercancel", endMarquee);
/* Safari fires selectstart even after pointerdown.preventDefault(); kill it while
   a marquee drag is live so no page text gets highlighted. */
document.addEventListener("selectstart", function (e) { if (MARQ && MARQ.moved) e.preventDefault(); });
window.addEventListener("blur", endMarquee);
window.addEventListener("blur", cancelFillHandle);

/* ── Copy/paste (D120) — Sheets-style, app-wide, same value model as the fill
   handle (D118): copy captures the current selection as a rectangular value
   grid by real visual row/col position (not selection order); paste tiles
   that grid across whatever is currently selected, repeating the pattern
   when the paste target is a different size — exactly what Nate asked for
   ("paste over multiple cells, whatever you select"), same as real Sheets. */
var VALCLIP = null;        // { grid: [[val,...],...], h, w }
var COPY_SRC = [];         // cells currently painted as "just copied" (.copy-marquee)
function selectionCells() {
  if (typeof SELSET !== "undefined" && SELSET.length) return SELSET.slice();
  return SEL ? [SEL] : [];
}
/* Group cells into a 2D grid by visual row (top) then column (left) —
   rounded to whole pixels so subpixel layout noise can't split one real row
   or column into two. Works for any rectangular selection: a single cell, a
   marquee block, or a whole-row/whole-column selection. */
function gridShape(tds) {
  var rowTops = [], colLefts = [];
  tds.forEach(function (td) {
    var r = td.getBoundingClientRect(), top = Math.round(r.top), left = Math.round(r.left);
    if (rowTops.indexOf(top) < 0) rowTops.push(top);
    if (colLefts.indexOf(left) < 0) colLefts.push(left);
  });
  rowTops.sort(function (a, b) { return a - b; });
  colLefts.sort(function (a, b) { return a - b; });
  var grid = rowTops.map(function () { return new Array(colLefts.length).fill(null); });
  tds.forEach(function (td) {
    var r = td.getBoundingClientRect();
    var ri = rowTops.indexOf(Math.round(r.top)), ci = colLefts.indexOf(Math.round(r.left));
    grid[ri][ci] = td;
  });
  return { grid: grid, h: rowTops.length, w: colLefts.length };
}
function clearCopyHighlight() {
  COPY_SRC.forEach(function (td) { td.classList.remove("copy-marquee"); });
  COPY_SRC = [];
}
function copySelection() {
  var cells = selectionCells().filter(function (td) {
    var cv = td.dataset.key && CELLS[td.dataset.key];
    return !(cv && cv.oid);   // a load chip has no plain "value" to copy (fill-handle rule, D118)
  });
  if (!cells.length) { toast("Nothing to copy here", true); return; }
  var shape = gridShape(cells);
  VALCLIP = { h: shape.h, w: shape.w,
    grid: shape.grid.map(function (row) { return row.map(function (td) { return td ? fillValueOf(td) : ""; }); }),
    // what other apps get: a sheet formula goes out as its answer
    shown: shape.grid.map(function (row) { return row.map(function (td) { return !td ? "" : td.dataset.sheet ? sheetShown(td.dataset.sheet, +td.dataset.r, +td.dataset.c) : fillValueOf(td); }); }) };
  // Copied from a sheet: remember where, so a pasted formula's references move with it (A1 -> A2 one row down).
  var sheetTds = cells.filter(function (td) { return td.dataset.sheet; });
  if (sheetTds.length === cells.length) VALCLIP.at = { r: Math.min.apply(null, sheetTds.map(function (td) { return +td.dataset.r; })), c: Math.min.apply(null, sheetTds.map(function (td) { return +td.dataset.c; })) };
  clearCopyHighlight();
  COPY_SRC = cells;
  cells.forEach(function (td) { td.classList.add("copy-marquee"); });
  toast(cells.length === 1 ? "Cell copied" : "Range copied");
}
/* Real clipboard (Excel, Google Sheets, email): copied cells go out as rows of tab-separated values; pasted text that isn't
   what the app itself just copied is read the same way (one line per row, tabs between columns) and tiled over the selection. */
var GRIDCLIP = { t: 0, armed: "", tsv: "" };
function gridClipArm(kind) {
  clearTimeout(GRIDCLIP.t); GRIDCLIP.armed = kind;
  GRIDCLIP.t = setTimeout(function () { var k = GRIDCLIP.armed; GRIDCLIP.armed = ""; if (k === "copy") copySelection(); else if (k === "paste") pasteSelection(); }, 120);
}
function clipToTsv(grid) {
  return grid.map(function (row) { return row.map(function (v) { v = v == null ? "" : String(v); return /[\t\n"]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; }).join("\t"); }).join("\n");
}
function tsvToGrid(text) {
  var rows = [], row = [], cell = "", q = false, t = String(text || "").replace(/\r\n?/g, "\n");
  for (var i = 0; i < t.length; i++) {
    var ch = t[i];
    if (q) { if (ch === '"' && t[i + 1] === '"') { cell += '"'; i++; } else if (ch === '"') q = false; else cell += ch; }
    else if (ch === '"' && cell === "") q = true;
    else if (ch === "\t") { row.push(cell); cell = ""; }
    else if (ch === "\n") { row.push(cell); rows.push(row); row = []; cell = ""; }
    else cell += ch;
  }
  if (cell !== "" || row.length) { row.push(cell); rows.push(row); }
  var w = Math.max.apply(null, rows.map(function (r) { return r.length; }).concat([1]));
  rows = rows.map(function (r) { while (r.length < w) r.push(""); return r; });
  return rows.length ? { grid: rows, h: rows.length, w: w } : null;
}
document.addEventListener("copy", function (e) {
  if (GRIDCLIP.armed !== "copy") return;
  clearTimeout(GRIDCLIP.t); GRIDCLIP.armed = "";
  copySelection();
  if (VALCLIP && e.clipboardData) { GRIDCLIP.tsv = clipToTsv(VALCLIP.shown || VALCLIP.grid); e.clipboardData.setData("text/plain", GRIDCLIP.tsv); e.preventDefault(); }
});
document.addEventListener("paste", function (e) {
  if (GRIDCLIP.armed !== "paste") return;
  clearTimeout(GRIDCLIP.t); GRIDCLIP.armed = "";
  var text = e.clipboardData ? e.clipboardData.getData("text/plain") : "";
  e.preventDefault();
  if (text && text.replace(/\n$/, "") !== GRIDCLIP.tsv) { var g = tsvToGrid(text.replace(/\n$/, "")); if (g) { VALCLIP = g; clearCopyHighlight(); } }
  pasteSelection();
});
/* One selected cell in a Database grid or sheet: paste the whole copied block from there, like Sheets (it used to paste only
   the first value). A sheet grows to fit; other grids stop at their last row / column. */
function pasteBlockFrom(td, h, w) {
  if (td.dataset.sheet) {
    var sid = td.dataset.sheet, r0 = +td.dataset.r, c0 = +td.dataset.c, out = [];
    for (var r = 0; r < h; r++) { var row = []; for (var c = 0; c < w; c++) row.push(document.querySelector('td[data-sheet="' + sid + '"][data-r="' + (r0 + r) + '"][data-c="' + (c0 + c) + '"]')); out.push(row); }
    return { grid: out, h: h, w: w };
  }
  var tr = td.closest("tr"), rows = [].slice.call(td.closest("tbody").children).filter(function (x) { return x.querySelector("td[data-field]"); });
  var ri = rows.indexOf(tr), ci = [].slice.call(tr.querySelectorAll("td[data-field]")).indexOf(td), grid = [];
  for (var rr = 0; rr < h; rr++) {
    var trr = rows[ri + rr], tds = trr ? [].slice.call(trr.querySelectorAll("td[data-field]")) : [], g = [];
    for (var cc = 0; cc < w; cc++) g.push(tds[ci + cc] || null);
    grid.push(g);
  }
  return { grid: grid, h: h, w: w };
}
function pasteSelection() {
  if (!VALCLIP) { toast("Nothing copied", true); return; }
  var cells = selectionCells();
  if (!cells.length) { toast("Select where to paste", true); return; }
  var one = cells.length === 1 && cells[0].dataset.field && (VALCLIP.h > 1 || VALCLIP.w > 1) ? cells[0] : null;
  if (one && one.dataset.sheet) {
    var sh = sheetById(one.dataset.sheet), needR = +one.dataset.r + VALCLIP.h, needC = +one.dataset.c + VALCLIP.w;
    if (sh && (needR > sh.n_rows || needC > sh.n_cols)) {
      var at = { sid: sh.id, r: one.dataset.r, c: one.dataset.c };
      api("sheet", { id: sh.id, n_rows: Math.max(sh.n_rows, needR), n_cols: Math.max(sh.n_cols, needC) }).then(reload).then(function () {
        var again = document.querySelector('td[data-sheet="' + at.sid + '"][data-r="' + at.r + '"][data-c="' + at.c + '"]');
        if (again) { setSel([]); selectCell(again); pasteSelection(); }
      }).catch(function (err) { toast(err.message, true); });
      return;
    }
  }
  var shape = one ? pasteBlockFrom(one, VALCLIP.h, VALCLIP.w) : gridShape(cells);
  var ops = [];
  for (var r = 0; r < shape.h; r++) {
    for (var c = 0; c < shape.w; c++) {
      var td = shape.grid[r][c]; if (!td) continue;
      var v = VALCLIP.grid[r % VALCLIP.h][c % VALCLIP.w];
      if (td.dataset.sheet && VALCLIP.at && sheetIsFormula(v))
        v = sheetShiftFormula(v, +td.dataset.r - (VALCLIP.at.r + r % VALCLIP.h), +td.dataset.c - (VALCLIP.at.c + c % VALCLIP.w));
      var op = fillCellOp(td, v);
      if (op) ops.push(op);
    }
  }
  if (one) {   // show the pasted block selected, like Sheets
    var landed = []; shape.grid.forEach(function (row) { row.forEach(function (x) { if (x) landed.push(x); }); });
    if (landed.length > 1) setSel(landed);
  }
  clearCopyHighlight();   // Sheets consumes the marching-ants highlight on paste
  commitCellOps(ops, "paste", "Pasted");
}

/* ── Date boxes (data-smartdate) ──────────────────────────────────────────
   A plain text box: typing, clicking into one part, selecting, backspace and
   paste all behave like any normal field (double-click a part, e.g. the year,
   to select just that part and retype it). Nothing is rewritten while you
   type, so the cursor stays where you put it. When you finish — Tab, Enter
   or clicking away — whatever was typed is read as a date and tidied into
   MM/DD/YYYY:
     "9/29" or "929"  → 09/29 of the current year
     "9/29/26"        → 09/29/2026
     "09292026"       → 09/29/2026   (digits only works too)
   Something that isn't a real date puts the box back to what it was and
   says so. Clearing the box clears the date.

   The real date (ISO) lives in data-last-iso, which is what everything that
   reads these boxes uses; .value is only the MM/DD/YYYY people see. The
   tidy-up runs on 'change' at the window, so by the time any other listener
   hears 'change' or 'blur', data-last-iso is already the new date. */
function parseDateText(text) {
  var t = String(text || "").trim();
  if (!t) return { empty: true };
  var parts = t.split(/[^0-9]+/).filter(Boolean), m, d, y = null;
  if (parts.length === 1) {                      // digits only
    var x = parts[0];
    if (x.length === 3) { m = x.slice(0, 1); d = x.slice(1); }
    else if (x.length === 4) { m = x.slice(0, 2); d = x.slice(2); }
    else if (x.length === 6) { m = x.slice(0, 2); d = x.slice(2, 4); y = x.slice(4); }
    else if (x.length === 7) { m = x.slice(0, 1); d = x.slice(1, 3); y = x.slice(3); }
    else if (x.length === 8) { m = x.slice(0, 2); d = x.slice(2, 4); y = x.slice(4); }
    else return null;
  } else if (parts.length === 2) { m = parts[0]; d = parts[1]; }
  else if (parts.length === 3) { m = parts[0]; d = parts[1]; y = parts[2]; }
  else return null;
  var mi = parseInt(m, 10), di = parseInt(d, 10), yi;
  if (y == null || y === "") yi = new Date().getFullYear();
  else if (y.length === 2) yi = 2000 + parseInt(y, 10);
  else if (y.length === 4) yi = parseInt(y, 10);
  else return null;
  var dt = new Date(yi, mi - 1, di);             // rejects 2/30, 13/1, 9/31…
  if (!mi || !di || dt.getFullYear() !== yi || dt.getMonth() !== mi - 1 || dt.getDate() !== di) return null;
  return { iso: yi + "-" + String(mi).padStart(2, "0") + "-" + String(di).padStart(2, "0") };
}
function commitDateBox(el) {
  var r = parseDateText(el.value);
  if (r && r.empty) { el.value = ""; el.removeAttribute("data-last-iso"); return; }
  if (!r) {
    el.value = isoToMdy(el.dataset.lastIso || "");
    toast("That isn't a date. Type it as MM/DD/YYYY, or just 9/29 for this year.", true);
    return;
  }
  el.value = isoToMdy(r.iso); el.dataset.lastIso = r.iso;
}
window.addEventListener("focus", function (e) {
  var el = e.target.closest && e.target.closest("[data-smartdate]");
  if (!el) return;
  // A box rendered with only a date value (no data-last-iso yet) learns it here.
  if (!el.dataset.lastIso) { var r = parseDateText(el.value); if (r && r.iso) el.dataset.lastIso = r.iso; }
  el.dataset.dateTyped = "";
}, true);
window.addEventListener("input", function (e) {
  var el = e.target.closest && e.target.closest("[data-smartdate]");
  if (el) el.dataset.dateTyped = "1";
}, true);
// Tidy up before anyone else hears 'change' (fires when you leave the box).
window.addEventListener("change", function (e) {
  var el = e.target.closest && e.target.closest("[data-smartdate]");
  if (el) commitDateBox(el);
}, true);
document.addEventListener("keydown", function (e) {
  var el = e.target.closest && e.target.closest("[data-smartdate]");
  if (!el) return;
  if (e.key === "Enter") {
    e.preventDefault();
    // Enter = done: leaving the box commits it (the browser fires 'change'
    // once, then 'blur'). On the Scheduler's jump box it also jumps there.
    el.blur();
    if (el.id === "jump" && el.dataset.lastIso) jumpTo(el.dataset.lastIso);
  } else if (e.key === "Escape") {
    el.value = isoToMdy(el.dataset.lastIso || ""); el.dataset.dateTyped = ""; el.blur();
  }
});
/* ═══ 11-toolbar ═══ */
/* ── Formatting toolbar (D67) — a Sheets-style bar under the header, global but
   its color/text controls act on the Scheduler / Current Week selection. ───── */
/* The exact Google Sheets standard palette (same hex values Nate uses there). */
var SHEETS_COLORS = [
  ["#000000","#434343","#666666","#999999","#b7b7b7","#cccccc","#d9d9d9","#efefef","#f3f3f3","#ffffff"],
  ["#980000","#ff0000","#ff9900","#ffff00","#00ff00","#00ffff","#4a86e8","#0000ff","#9900ff","#ff00ff"],
  ["#e6b8af","#f4cccc","#fce5cd","#fff2cc","#d9ead3","#d0e0e3","#c9daf8","#cfe2f3","#d9d2e9","#ead1dc"],
  ["#dd7e6b","#ea9999","#f9cb9c","#ffe599","#b6d7a8","#a2c4c9","#a4c2f4","#9fc5e8","#b4a7d6","#d5a6bd"],
  ["#cc4125","#e06666","#f6b26b","#ffd966","#93c47d","#76a5af","#6d9eeb","#6fa8dc","#8e7cc3","#c27ba0"],
  ["#a61c00","#cc0000","#e69138","#f1c232","#6aa84f","#45818e","#3c78d8","#3d85c6","#674ea7","#a64d79"],
  ["#85200c","#990000","#b45f06","#bf9000","#38761d","#134f5c","#1155cc","#0b5394","#351c75","#741b47"],
  ["#5b0f00","#660000","#783f04","#7f6000","#274e13","#0c343d","#1c4587","#073763","#20124d","#4c1130"]
];
/* Sheets color picker popover: standard grid + custom hex + "no fill". */
function openSheetsPicker(x, y, onPick, initialColor, showOpacity, noneLabel) {
  closePalette();
  var base = colorBase(initialColor || "#ffffff"), opacity = colorOpacity(initialColor || "#ffffff");
  var el = document.createElement("div"); el.id = "palette"; el.className = "swpick";
  var grid = SHEETS_COLORS.map(function (row) {
    return '<div class="sw-row">' + row.map(function (c) {
      return '<button class="sw-cell" data-hex="' + c + '" title="' + c + '" style="background:' + c + '"></button>';
    }).join("") + "</div>";
  }).join("");
  el.innerHTML =
    '<button class="sw-none" data-hex="">&#8856; ' + esc(noneLabel || "No Fill") + "</button>" +
    '<div class="sw-grid">' + grid + "</div>" +
    '<div class="sw-custom"><input type="color" id="sw-hex" value="' + base + '">' +
    '<input type="text" id="sw-hex-text" class="hex-text" value="' + base + '" maxlength="7" placeholder="#rrggbb" spellcheck="false"><span>Custom</span>' +
    (showOpacity ? '<label class="sw-opacity">Opacity <input type="range" id="sw-opacity" min="10" max="100" value="' + opacity + '"><output id="sw-opacity-value">' + opacity + '%</output></label>' : "") +
    '<button class="btn sm" id="sw-apply">Apply</button></div>';
  document.body.appendChild(el);
  var r = el.getBoundingClientRect();
  el.style.left = Math.min(x, window.innerWidth - r.width - 8) + "px";
  el.style.top = Math.min(y, window.innerHeight - r.height - 8) + "px";
  el.addEventListener("click", function (e) {
    if (e.target.id === "sw-apply") { onPick(colorWithOpacity(hexInputValue($("#sw-hex-text"), $("#sw-hex")), showOpacity ? $("#sw-opacity").value : 100)); closePalette(); return; }
    var b = e.target.closest("[data-hex]"); if (!b) return;
    var picked = b.getAttribute("data-hex");
    onPick(picked ? colorWithOpacity(picked, showOpacity ? $("#sw-opacity").value : 100) : ""); closePalette();
  });
  el.addEventListener("input", function (e) {
    if (e.target.id === "sw-opacity") $("#sw-opacity-value").value = e.target.value + "%";
    else if (e.target.id === "sw-hex") $("#sw-hex-text").value = e.target.value;
    else if (e.target.id === "sw-hex-text") { var hx = normalizeHex(e.target.value); if (hx) $("#sw-hex").value = hx; }
  });
  PALETTE_ON = true;
}
/* A 3- or 6-digit #hex, with or without the leading #, normalized to
   "#rrggbb" for <input type=color> — null if what's typed isn't a hex color
   yet (mid-edit), so callers can leave the swatch alone until it is one. */
function normalizeHex(v) {
  var s = (v || "").trim().replace(/^#/, "");
  if (/^[0-9a-fA-F]{3}$/.test(s)) s = s[0] + s[0] + s[1] + s[1] + s[2] + s[2];
  return /^[0-9a-fA-F]{6}$/.test(s) ? "#" + s.toLowerCase() : null;
}
/* The color to actually apply from a swatch+text pair: whatever's typed if
   it's valid hex, else the native color input's own (always-valid) value —
   covers a stray edit left mid-typo when Apply is clicked. */
function hexInputValue(textEl, colorEl) {
  return (textEl && normalizeHex(textEl.value)) || (colorEl ? colorEl.value : "#888888");
}

/* A format target is a scheduler/Current-Week cell OR a sheet cell (D75). Read
   from the marquee selection (SELSET elements) else the single selected cell. */
/* Map each selected element to a format target (keeping the element, so border
   ops can read on-screen grid positions). */
function targetEls() {
  var els = (typeof SELSET !== "undefined" && SELSET.length) ? SELSET : (SEL ? [SEL] : []);
  var out = [];
  els.forEach(function (td) {
    var t = null;
    // A selection of several cells skips a closed weekend's cells (a big color drag must not color or open a weekend); one clicked cell still works.
    if (els.length > 1 && td.closest && td.closest("tr.weekend-collapsed")) return;
    if (td.dataset && td.dataset.sheet) t = { kind: "sheet", sid: td.dataset.sheet, r: +td.dataset.r, c: +td.dataset.c };
    // Cells of a database tab you made ("records") have no saved formatting yet, so the format tools skip them.
    else if (td.dataset && td.dataset.field && td.dataset.table && td.dataset.table !== "sheet" && td.dataset.table !== "records" && td.dataset.id)
      t = { kind: "grid", table: td.dataset.table, id: td.dataset.id, field: td.dataset.field };
    else if (td.dataset && td.dataset.key && !td.dataset.field && td.dataset.key.split("|").length === 3) t = { kind: "sched", key: td.dataset.key };
    if (t) out.push({ el: td, t: t });
  });
  return out;
}
function fmtTargets() { return targetEls().map(function (p) { return p.t; }); }
/* The live DOM node for a target descriptor — used to re-resolve a stale SELSET
   element (detached by a re-render) before border ops read its on-screen rect,
   so positional borders don't collapse onto row 0/col 0 (D82). */
function liveTargetEl(t) {
  if (t.kind === "sheet") return document.querySelector('td[data-sheet="' + t.sid + '"][data-r="' + t.r + '"][data-c="' + t.c + '"]');
  if (t.kind === "grid") return document.querySelector('td[data-table="' + t.table + '"][data-id="' + t.id + '"][data-field="' + CSS.escape(t.field) + '"]');
  var sel = 'td[data-key="' + CSS.escape(t.key) + '"]';
  return document.querySelector(sel) || (typeof schedNode !== "undefined" && schedNode && schedNode.querySelector(sel)) || null;
}
function fmtCurrentOf(t) {
  if (t.kind === "sheet") { var sc = (SHEETCELLS[t.sid] || {})[t.r + "|" + t.c]; return (sc && sc.fmt) || {}; }
  if (t.kind === "grid") return gridFmtOf(t.table, t.id, t.field);
  var cv = CELLS[t.key]; return (cv && cv.fmt) || {};
}
/* Toolbar choices are useful before a cell is selected too.  Keep the chosen
   format as a small "next selection" preset, then consume it as soon as the
   user selects a cell.  This makes the bar behave like a spreadsheet toolbar
   instead of making a color picker fail after the user has already chosen one. */
var PENDING_FMT = {};
var PENDING_BORDER = null;
var PENDING_CLEAR = false;
function firstFmt() { var t = fmtTargets(); return t.length ? fmtCurrentOf(t[0]) : PENDING_FMT; }
function queueFormat(patch, label) {
  PENDING_FMT = mergeFmt(PENDING_FMT, patch, false);
  PENDING_CLEAR = false;
  renderFmtBar();
  toast((label || "Format") + " ready — select cell(s) to apply");
}
function applyPendingFormat() {
  if (!fmtTargets().length || (!Object.keys(PENDING_FMT).length && !PENDING_BORDER && !PENDING_CLEAR)) return;
  var patch = PENDING_FMT, border = PENDING_BORDER, clear = PENDING_CLEAR;
  PENDING_FMT = {}; PENDING_BORDER = null; PENDING_CLEAR = false;
  if (clear) clearFormatting();
  if (Object.keys(patch).length) applyFormat(patch, "format");
  if (border) applyBorder(border);
}
function mergeFmt(base, patch, replace) {
  var out = replace ? {} : JSON.parse(JSON.stringify(base || {}));
  for (var k in patch) { if (patch[k] == null || patch[k] === "") delete out[k]; else out[k] = patch[k]; }
  return out;
}
/* Apply a fmt patch (or full replace, for undo) to one target; update the local
   model + repaint in place. */
function fmtApply(t, patch, replace) {
  if (t.kind === "sheet") {
    // Shown at once, saved after (put back if the save fails), like the Scheduler.
    var m = SHEETCELLS[t.sid] = SHEETCELLS[t.sid] || {}, key = t.r + "|" + t.c, had = m[key] ? JSON.parse(JSON.stringify(m[key])) : null;
    sheetCellPut(t.sid, t.r, t.c, { value: had ? had.value : null, fmt: mergeFmt(had ? had.fmt : {}, patch, replace) });
    repaintSheetCell(t.sid, t.r, t.c);
    return api("sheet/cell", { sheet_id: t.sid, r: t.r, c: t.c, fmt: patch, replace: !!replace }).catch(function (err) {
      sheetCellPut(t.sid, t.r, t.c, had);
      repaintSheetCell(t.sid, t.r, t.c);
      throw err;
    });
  }
  if (t.kind === "grid") {
    return api("grid/cell-fmt", { table: t.table, id: t.id, field: t.field, fmt: patch, replace: !!replace }).then(function () {
      var k = t.table + "|" + t.id + "|" + t.field, nf = mergeFmt(GRIDFMT[k] || {}, patch, replace);
      if (Object.keys(nf).length === 0) delete GRIDFMT[k]; else GRIDFMT[k] = nf;
      repaintGridCell(t.table, t.id, t.field);
    });
  }
  // A Scheduler cell changes at once; the save runs behind it. A failed save puts the old look back and shows the error.
  var p = t.key.split("|"), had = CELLS[t.key] ? JSON.parse(JSON.stringify(CELLS[t.key])) : null;
  var cv = CELLS[t.key]; if (!cv) cv = CELLS[t.key] = { text: "", fmt: {} };
  cv.fmt = mergeFmt(cv.fmt, patch, replace);
  if (!cv.oid && !(cv.text || "").trim() && !cv.catId && Object.keys(cv.fmt).length === 0) delete CELLS[t.key];
  repaintCell(t.key);
  return api("cell/format", { truck_id: p[0], date: p[1], slot: +p[2], patch: patch, replace: !!replace }).catch(function (e) {
    if (had) CELLS[t.key] = had; else delete CELLS[t.key];
    repaintCell(t.key);
    throw e;
  });
}
/* Replace a target's whole fmt (undo path). */
function fmtSetFull(t, fmt) { return fmtApply(t, fmt || {}, true); }
/* Merge a patch into each selected cell's fmt; one undoable step. */
function applyFormat(patch, label) {
  var ts = fmtTargets();
  if (!ts.length) { queueFormat(patch, label); return; }
  var before = ts.map(function (t) { return { t: t, fmt: JSON.parse(JSON.stringify(fmtCurrentOf(t))) }; });
  function apply1(t) { return fmtApply(t, patch, false); }
  Promise.all(ts.map(apply1)).then(function () {
    histPush(label || "format " + ts.length + " cell" + (ts.length > 1 ? "s" : ""),
      function () { return Promise.all(before.map(function (b) { return fmtSetFull(b.t, b.fmt); })); },
      function () { return Promise.all(ts.map(apply1)); });
    renderFmtBar();   // reflect the NEW state — model updates async, so refresh here not synchronously after the call (D82)
  }).catch(function (e) { toast(e.message, true); });
}

/* ── Cell borders (D73; Sheets-parity window D79) — real per-side CSS borders on
   each selected cell, with a color pencil and a line-style/thickness picker.
   Positional ops (outer/inner/horizontal/vertical/edge) resolve against the
   on-screen grid rectangle of the selection. Stored as
   fmt.border { t,b,l,r:hex, s:style, w:px }. */
var BORDER_COLOR = "#000000", BORDER_STYLE = "solid", BORDER_WIDTH = 1;
/* Line-style presets shown in the picker (thickness + dashed/dotted), Sheets-style. */
var BORDER_PRESETS = [
  ["solid", 1, "Thin"], ["solid", 2, "Medium"], ["solid", 3, "Thick"],
  ["dashed", 1, "Dashed"], ["dotted", 1, "Dotted"]];
/* Last-used fill/text color (D78) — Sheets shows a colored bar under the bucket/
   text icons and one click re-applies that color. Persisted per device. */
var LAST_FILL = localStorage.getItem("lastFill") || "#ffff00";
var LAST_TEXT = localStorage.getItem("lastText") || "#000000";
/* Group selected cells into a visual grid by their on-screen top/left, so a
   positional border op knows each cell's row/col and the selection's edges. */
function borderGrid(pairs) {
  pairs.forEach(function (p) { var r = p.el.getBoundingClientRect(); p._t = Math.round(r.top); p._l = Math.round(r.left); });
  function uniq(vals) {
    vals = vals.slice().sort(function (a, b) { return a - b; });
    var u = []; vals.forEach(function (v) { if (!u.length || Math.abs(v - u[u.length - 1]) > 3) u.push(v); }); return u;
  }
  function idx(arr, v) { for (var i = 0; i < arr.length; i++) if (Math.abs(arr[i] - v) <= 3) return i; return 0; }
  var rows = uniq(pairs.map(function (p) { return p._t; })), cols = uniq(pairs.map(function (p) { return p._l; }));
  pairs.forEach(function (p) { p._r = idx(rows, p._t); p._c = idx(cols, p._l); });
  return { rmax: rows.length - 1, cmax: cols.length - 1 };
}
function borderSides(op, p, g) {
  var s = {}, r = p._r, c = p._c;
  if (op === "all") s = { t: 1, b: 1, l: 1, r: 1 };
  else if (op === "outer") { if (r === 0) s.t = 1; if (r === g.rmax) s.b = 1; if (c === 0) s.l = 1; if (c === g.cmax) s.r = 1; }
  else if (op === "inner") { if (r < g.rmax) s.b = 1; if (c < g.cmax) s.r = 1; }
  else if (op === "horiz") { if (r < g.rmax) s.b = 1; }
  else if (op === "vert") { if (c < g.cmax) s.r = 1; }
  else if (op === "left") { if (c === 0) s.l = 1; }
  else if (op === "right") { if (c === g.cmax) s.r = 1; }
  else if (op === "top") { if (r === 0) s.t = 1; }
  else if (op === "bottom") { if (r === g.rmax) s.b = 1; }
  return s;
}
function applyBorder(op) {
  var pairs = targetEls();
  if (!pairs.length) {
    PENDING_BORDER = op;
    PENDING_CLEAR = false;
    renderFmtBar();
    toast("Borders ready — select cell(s) to apply");
    return;
  }
  // Re-point any element detached by a re-render to its live node so borderGrid
  // reads real on-screen positions (D82).
  pairs.forEach(function (p) { if (!p.el.isConnected) { var live = liveTargetEl(p.t); if (live) p.el = live; } });
  var g = borderGrid(pairs);
  var before = pairs.map(function (p) { return { t: p.t, fmt: JSON.parse(JSON.stringify(fmtCurrentOf(p.t))) }; });
  function patchFor(p) {
    if (op === "none") return fmtCurrentOf(p.t).border ? { border: null } : null;
    var cur = fmtCurrentOf(p.t).border ? JSON.parse(JSON.stringify(fmtCurrentOf(p.t).border)) : {};
    var sides = borderSides(op, p, g), added = false;
    ["t", "b", "l", "r"].forEach(function (k) { if (sides[k]) { cur[k] = BORDER_COLOR; added = true; } });
    if (!added) return null;                     // edge op that doesn't touch this cell
    cur.s = BORDER_STYLE; cur.w = BORDER_WIDTH;
    return { border: cur };
  }
  var work = pairs.map(function (p) { return { p: p, patch: patchFor(p) }; }).filter(function (x) { return x.patch; });
  if (!work.length) return;
  function apply1(x) { return fmtApply(x.p.t, x.patch, false); }
  Promise.all(work.map(apply1)).then(function () {
    histPush(op === "none" ? "clear borders" : "borders",
      function () { return Promise.all(before.map(function (b) { return fmtSetFull(b.t, b.fmt); })); },
      function () { return Promise.all(work.map(apply1)); });
  }).catch(function (e) { toast(e.message, true); });
}
/* A horizontal line preview in the given style/width (for the style picker). */
function bordLineSvg(style, w) {
  var dash = style === "dashed" ? ' stroke-dasharray="5 3"' : style === "dotted" ? ' stroke-dasharray="0.5 3.5" stroke-linecap="round"' : "";
  return '<svg width="46" height="12" viewBox="0 0 46 12" aria-hidden="true"><line x1="2" y1="6" x2="44" y2="6" stroke="currentColor" stroke-width="' + w + '"' + dash + "/></svg>";
}
function bordBtn(op, title) { return '<button class="bord-b" data-bord="' + op + '" title="' + title + '">' + bordIcon(op) + "</button>"; }
function openBorderMenu(x, y) {
  closePalette();
  var el = document.createElement("div"); el.id = "palette"; el.className = "bordmenu";
  var row1 = [["all", "All borders"], ["inner", "Inner borders"], ["horiz", "Horizontal inner"], ["vert", "Vertical inner"], ["outer", "Outer border"]];
  var row2 = [["left", "Left border"], ["top", "Top border"], ["right", "Right border"], ["bottom", "Bottom border"], ["none", "Clear borders"]];
  function row(ops) { return ops.map(function (o) { return bordBtn(o[0], o[1]); }).join(""); }
  el.innerHTML =
    '<div class="bord-body">' +
      '<div class="bord-grid">' + row(row1) + row(row2) + "</div>" +
      '<div class="bord-tools">' +
        '<label class="bord-pencil" title="Border color">' + svgIcon("pencil") +
          '<span class="bp-bar" style="background:' + BORDER_COLOR + '"></span>' +
          '<input type="color" id="bord-col" value="' + BORDER_COLOR + '"></label>' +
        '<button class="bord-stybtn" data-bordtool="style" title="Line style">' +
          '<span class="bs-prev">' + bordLineSvg(BORDER_STYLE, BORDER_WIDTH) + "</span>" + svgIcon("expand") + "</button>" +
      "</div>" +
    "</div>" +
    '<div class="bord-stylist" hidden>' + BORDER_PRESETS.map(function (p, i) {
      return '<button class="bord-sty' + (p[0] === BORDER_STYLE && p[1] === BORDER_WIDTH ? " on" : "") +
        '" data-styidx="' + i + '" title="' + p[2] + '">' + bordLineSvg(p[0], p[1]) + "</button>";
    }).join("") + "</div>";
  document.body.appendChild(el);
  var r = el.getBoundingClientRect();
  el.style.left = Math.min(x, window.innerWidth - r.width - 8) + "px";
  el.style.top = Math.min(y, window.innerHeight - r.height - 8) + "px";
  el.addEventListener("input", function (e) {
    if (e.target.id === "bord-col") { BORDER_COLOR = e.target.value; var bar = el.querySelector(".bp-bar"); if (bar) bar.style.background = BORDER_COLOR; }
  });
  el.addEventListener("click", function (e) {
    if (e.target.closest("[data-bordtool=style]")) { var lst = el.querySelector(".bord-stylist"); lst.hidden = !lst.hidden; return; }
    var sty = e.target.closest("[data-styidx]");
    if (sty) {
      var p = BORDER_PRESETS[+sty.dataset.styidx]; BORDER_STYLE = p[0]; BORDER_WIDTH = p[1];
      el.querySelector(".bord-stylist").hidden = true;
      el.querySelector(".bs-prev").innerHTML = bordLineSvg(BORDER_STYLE, BORDER_WIDTH);
      [].forEach.call(el.querySelectorAll(".bord-sty"), function (b) { b.classList.toggle("on", +b.dataset.styidx === +sty.dataset.styidx); });
      return;
    }
    if (e.target.closest(".bord-pencil")) return;   // let the color input open
    var b = e.target.closest("[data-bord]"); if (!b) return;
    applyBorder(b.dataset.bord); closePalette();
  });
  PALETTE_ON = true;
}
/* Clear all hand-applied formatting + color on the selection (Cmd/Ctrl-\). Leaves
   designation-driven colors alone (those aren't fmt). */
function clearFormatting() {
  var ts = fmtTargets();
  if (!ts.length) {
    PENDING_FMT = {}; PENDING_BORDER = null; PENDING_CLEAR = true;
    toast("Clear formatting ready — select cell(s) to apply");
    return;
  }
  var before = ts.map(function (t) { return { t: t, fmt: JSON.parse(JSON.stringify(fmtCurrentOf(t))) }; });
  if (before.every(function (b) { return Object.keys(b.fmt).length === 0; })) return;   // nothing to clear
  function clearOne(t) { return fmtSetFull(t, {}); }
  Promise.all(ts.map(clearOne)).then(function () {
    histPush("clear formatting",
      function () { return Promise.all(before.map(function (b) { return fmtSetFull(b.t, b.fmt); })); },
      function () { return Promise.all(ts.map(clearOne)); });
  }).catch(function (e) { toast(e.message, true); });
}
document.addEventListener("keydown", function (e) {
  if ((e.metaKey || e.ctrlKey) && !e.altKey && (e.key === "\\" || e.code === "Backslash")) {
    if (EDITING || !fmtCanFormat()) return;
    e.preventDefault(); clearFormatting();
  }
});
/* Standard rich-text shortcuts.  When no cell is selected they arm the same
   next-selection preset as the toolbar buttons; while editing, native text
   editing retains control of Cmd/Ctrl-B and Cmd/Ctrl-I. */
document.addEventListener("keydown", function (e) {
  if (!(e.metaKey || e.ctrlKey) || e.altKey || EDITING || !fmtCanFormat()) return;
  var tag = e.target && e.target.tagName;
  if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || (e.target && e.target.isContentEditable)) return;
  var key = (e.key || "").toLowerCase();
  if (key !== "b" && key !== "i") return;
  e.preventDefault();
  var current = firstFmt();
  applyFormat(key === "b" ? { bold: current.bold ? null : true } : { italic: current.italic ? null : true },
    key === "b" ? "bold" : "italic");
});

/* Zoom + print apply to the board/section. Persisted per device like every
   other PREFS-style setting (Nate, live: "zoom resets to 100 when i
   refresh") — was never saved anywhere, so a real setting silently reset
   itself on every reload. */
var ZOOM = (function () {
  var v = parseFloat(localStorage.getItem("pref_zoom"));
  return isFinite(v) ? Math.max(0.5, Math.min(2, v)) : 1;
})();
/* Zoom scales #main as a whole, but Nate doesn't want it touching each
   view's own toolbar header (Current Week's "Days shown" stepper etc.) —
   only the grid/table content below it should grow or shrink. `zoom` isn't
   a real inherited property; nesting an inverse zoom on the toolbar cancels
   the ancestor's scale for that one element (and its own layout box) while
   everything else under #main still scales normally. --zoom is read by the
   `#main .toolbar` counter-zoom rule in app.css. */
function applyZoom() {
  var m = $("#main"); if (m) m.style.zoom = ZOOM;
  document.documentElement.style.setProperty("--zoom", ZOOM);
}
function setZoom(z) {
  ZOOM = Math.max(0.5, Math.min(2, Math.round(z * 100) / 100));
  localStorage.setItem("pref_zoom", ZOOM);
  applyZoom(); renderFmtBar();
}
applyZoom();

/* Material Symbols paths (Apache-2.0) — the same family Google Sheets draws its
   toolbar from, inlined so the icons match without any external asset (D67). */
var ICONS = {
  history: "M13 3c-4.97 0-9 4.03-9 9H1l4 4 4-4H6c0-3.87 3.13-7 7-7s7 3.13 7 7-3.13 7-7 7c-1.93 0-3.68-.78-4.95-2.05l-1.42 1.42A8.96 8.96 0 0 0 13 21c4.97 0 9-4.03 9-9s-4.03-9-9-9zm-1 5v5l4.28 2.54.72-1.21-3.5-2.08V8H12z",
  print: "M19 8H5c-1.66 0-3 1.34-3 3v6h4v4h12v-4h4v-6c0-1.66-1.34-3-3-3zm-3 11H8v-5h8v5zm3-7c-.55 0-1-.45-1-1s.45-1 1-1 1 .45 1 1-.45 1-1 1zm-1-9H6v4h12V3z",
  undo: "M12.5 8c-2.65 0-5.05.99-6.9 2.6L2 7v9h9l-3.62-3.62c1.39-1.16 3.16-1.88 5.12-1.88 3.54 0 6.55 2.31 7.6 5.5l2.37-.78C21.08 11.03 17.15 8 12.5 8z",
  redo: "M18.4 10.6C16.55 8.99 14.15 8 11.5 8c-4.65 0-8.58 3.03-9.96 7.22L3.9 16c1.05-3.19 4.05-5.5 7.6-5.5 1.95 0 3.73.72 5.12 1.88L13 16h9V7l-3.6 3.6z",
  fill: "M16.56 8.94L7.62 0 6.21 1.41l2.38 2.38-5.15 5.15c-.59.59-.59 1.54 0 2.12l5.5 5.5c.29.29.68.44 1.06.44s.77-.15 1.06-.44l5.5-5.5c.59-.58.59-1.53 0-2.12zM5.21 10L10 5.21 14.79 10H5.21z",
  text: "M11 3L5.5 17h2.25l1.12-3h6.25l1.12 3h2.25L13 3h-2zm-1.38 9L12 5.67 14.38 12H9.62z",
  bold: "M15.6 10.79c.97-.67 1.65-1.77 1.65-2.79 0-2.26-1.75-4-4-4H7v14h7.04c2.09 0 3.71-1.7 3.71-3.79 0-1.52-.86-2.82-2.15-3.42zM10 6.5h3c.83 0 1.5.67 1.5 1.5s-.67 1.5-1.5 1.5h-3v-3zm3.5 9H10v-3h3.5c.83 0 1.5.67 1.5 1.5s-.67 1.5-1.5 1.5z",
  italic: "M10 4v3h2.21l-3.42 8H6v3h8v-3h-2.21l3.42-8H18V4z",
  border: "M3 3v18h18V3H3zm8 16H5v-6h6v6zm0-8H5V5h6v6zm8 8h-6v-6h6v6zm0-8h-6V5h6v6z",
  collapse: "M7.41 15.41L12 10.83l4.59 4.58L18 14l-6-6-6 6z",
  expand: "M7.41 8.59L12 13.17l4.59-4.58L18 10l-6 6-6-6z",
  condfmt: "M3 17v2h6v-2H3zM3 5v2h10V5H3zm10 16v-2h8v-2h-8v-2h-2v6h2zM7 9v2H3v2h4v2h2V9H7zm14 4v-2H11v2h10zm-6-4h2V7h4V5h-4V3h-2v6z",
  alignLeft: "M15 15H3v2h12v-2zm0-8H3v2h12V7zM3 13h18v-2H3v2zm0 8h18v-2H3v2zM3 3v2h18V3H3z",
  alignCenter: "M7 15v2h10v-2H7zm-4 6h18v-2H3v2zm0-8h18v-2H3v2zm4-6v2h10V7H7zM3 3v2h18V3H3z",
  alignRight: "M3 21h18v-2H3v2zm6-4h12v-2H9v2zm-6-4h18v-2H3v2zm6-4h12V7H9v2zM3 3v2h18V3H3z",
  wrap: "M4 19h6v-2H4v2zM20 5H4v2h16V5zm-3 6H4v2h13.25c1.1 0 2 .9 2 2s-.9 2-2 2H15v-2l-3 3 3 3v-2h2c2.21 0 4-1.79 4-4s-1.79-4-4-4z",
  pencil: "M3 17.25V21h3.75L17.81 9.94l-3.75-3.75L3 17.25zM20.71 7.04c.39-.39.39-1.02 0-1.41l-2.34-2.34a.996.996 0 0 0-1.41 0l-1.83 1.83 3.75 3.75 1.83-1.83z"
};
function svgIcon(name) {
  return '<svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor" aria-hidden="true"><path d="' + ICONS[name] + '"/></svg>';
}
/* A little glyph per border option — a light 2×2 cell outline with the target
   side(s)/line(s) drawn thick in the current color (Sheets-style). */
function bordIcon(op) {
  var box = '<rect x="4" y="4" width="16" height="16" fill="none" stroke="var(--ink-3)" stroke-width="1"/>';
  var L = function (a, b, c, d) { return '<line x1="' + a + '" y1="' + b + '" x2="' + c + '" y2="' + d + '" stroke="currentColor" stroke-width="2.4"/>'; };
  var mid = { h: L(4, 12, 20, 12), v: L(12, 4, 12, 20), t: L(4, 4, 20, 4), b: L(4, 20, 20, 20), l: L(4, 4, 4, 20), r: L(20, 4, 20, 20) };
  var outer = mid.t + mid.b + mid.l + mid.r;
  var parts = {
    all: outer + mid.h + mid.v,
    inner: box + mid.h + mid.v,
    horiz: box + mid.h,
    vert: box + mid.v,
    outer: outer,
    left: box + mid.l, top: box + mid.t, right: box + mid.r, bottom: box + mid.b,
    none: box
  };
  return '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">' + parts[op] + "</svg>";
}
/* The bar itself. Format controls bite on the Scheduler / Current Week and on
   custom Database sheets (D75). */
function fmtCanFormat() {
  return (SEC === "dispatch" && (SUB === "sched" || SUB === "cw")) ||
         (SEC === "database" && (SUB.indexOf("sheet:") === 0 ||
            ["bagger", "brokers", "pickdrop", "fleet"].indexOf(SUB) >= 0));
}
/* D205: the formatting toolbar is a fixed part of the dashboard shell. Keeping
   it open removes a second disclosure state from the compact navigation, and
   the Orders-only Internal Rate control now owns its far-right edge. */
function renderFmtBar() {
  var bar = $("#fmtbar"); if (!bar) return;
  bar.classList.remove("collapsed");
  var can = fmtCanFormat(), dis = can ? "" : " disabled";
  var fs = firstFmt();
  var zooms = [50, 75, 90, 100, 125, 150, 200], zp = Math.round(ZOOM * 100);
  bar.innerHTML =
    '<button class="fb" data-fb="history" title="History">' + svgIcon("history") + "</button>" +
    '<button class="fb" data-fb="print" title="Print">' + svgIcon("print") + "</button>" +
    '<button class="fb" data-fb="undo" title="Undo (Cmd/Ctrl-Z)">' + svgIcon("undo") + "</button>" +
    '<button class="fb" data-fb="redo" title="Redo (Cmd/Ctrl-Shift-Z)">' + svgIcon("redo") + "</button>" +
    '<span class="fb-sep"></span>' +
    '<select class="fb-zoomsel" data-fb="zoomsel" title="Zoom">' +
      zooms.map(function (z) { return '<option value="' + z + '"' + (z === zp ? " selected" : "") + ">" + z + "%</option>"; }).join("") +
      (zooms.indexOf(zp) < 0 ? '<option value="' + zp + '" selected>' + zp + "%</option>" : "") +
    "</select>" +
    '<span class="fb-sep"></span>' +
    '<button class="fb fb-clr"' + dis + ' data-fb="fill" title="Fill color">' + svgIcon("fill") +
      '<span class="fb-bar" style="background:' + (cssHex(fs.fill) || cssHex(LAST_FILL) || "transparent") + '"></span></button>' +
    '<button class="fb fb-clr"' + dis + ' data-fb="text" title="Text color">' + svgIcon("text") +
      '<span class="fb-bar" style="background:' + (cssHex(fs.text) || cssHex(LAST_TEXT) || "transparent") + '"></span></button>' +
    '<span class="fb-sep"></span>' +
    '<button class="fb' + (fs.bold ? " on" : "") + '"' + dis + ' data-fb="bold" title="Bold (Cmd/Ctrl-B)">' + svgIcon("bold") + "</button>" +
    '<button class="fb' + (fs.italic ? " on" : "") + '"' + dis + ' data-fb="italic" title="Italic (Cmd/Ctrl-I)">' + svgIcon("italic") + "</button>" +
    '<button class="fb"' + dis + ' data-fb="border" title="Borders">' + svgIcon("border") + "</button>" +
    // Alignment and wrap: custom sheets only (the other grids have fixed layouts).
    (SEC === "database" && SUB.indexOf("sheet:") === 0 ?
      '<span class="fb-sep"></span>' +
      [["left", "alignLeft", "Align left"], ["center", "alignCenter", "Align center"], ["right", "alignRight", "Align right"]].map(function (a) {
        return '<button class="fb' + (fs.align === a[0] ? " on" : "") + '"' + dis + ' data-fb="align" data-align="' + a[0] + '" title="' + a[2] + '">' + svgIcon(a[1]) + "</button>";
      }).join("") +
      '<button class="fb' + (fs.wrap ? " on" : "") + '"' + dis + ' data-fb="wrap" title="Wrap text">' + svgIcon("wrap") + "</button>" : "") +
    '<span class="fb-sep"></span>' +
    '<button class="fb-font"' + dis + ' data-fb="font" title="Font" style="font-family:' + (cssFont(fs.font) || "inherit") + '">' +
      '<span class="fb-font-lbl">' + esc(fontLabel(fs.font)) + "</span>" + svgIcon("expand") + "</button>" +
    '<span class="fb-fs"' + dis + '>' +
      '<button class="fb-fs-b" data-fb="fs-dec" title="Decrease font size" tabindex="-1">&minus;</button>' +
      '<input class="fb-fs-inp" data-fb="fs-inp" type="text" inputmode="numeric" value="' +
        (fs.size || 10) + '" title="Font size">' +
      '<button class="fb-fs-b" data-fb="fs-inc" title="Increase font size" tabindex="-1">+</button>' +
    "</span>" +
    '<span class="fb-sep"></span>' +
    '<div class="fmt-pub"><span class="lbl">Drivers See From</span><input type="text" inputmode="numeric" placeholder="MM/DD/YYYY" data-smartdate id="cw-start" data-last-iso="' + esc(CW_START) + '" value="' + esc(isoToMdy(CW_START)) + '" title="The first day drivers see on their Current Week">' +
      '<span class="cw-daysshown"><span class="lbl">Days</span><span class="fb-fs" aria-label="Days shown">' +
        '<button class="fb-fs-b" data-cw-step="-1" title="Show one fewer day"' + (CW_DAYS <= 1 ? " disabled" : "") + '>&minus;</button>' +
        '<input class="fb-fs-inp" type="text" inputmode="numeric" id="cw-days" value="' + CW_DAYS + '" title="Days shown (1–14)">' +
        '<button class="fb-fs-b" data-cw-step="1" title="Show one more day"' + (CW_DAYS >= 14 ? " disabled" : "") + '>+</button>' +
      '</span></span></div>' +
    '<span style="flex:1"></span>' +
    // Internal Rate and Publish Schedule stay together at the right, so the pinned Publish button never sits on top of the rate boxes.
    '<div class="fmt-pubgo"><div class="fmt-ifr">' + internalFreightRateHtml() + '</div><span class="fb-sep"></span>' +
      '<button class="btn sm pri" id="push-driver-tabs" type="button" title="Save what drivers and the bag plant see">' + icon("sync") + "Publish Schedule</button></div>";
}
/* Font picker (D78) — a custom popover, not a native <select>, because browsers
   ignore font-family on <option> (macOS especially). Each row previews in its own
   face, Sheets-style; the current cell's font is checked. */
function fontLabel(stack) {
  var f = FONTS.filter(function (x) { return x[0] === (stack || ""); })[0];
  return f ? f[1] : "System";
}
function openFontMenu(x, y) {
  closePalette();
  var cur = firstFmt().font || "";
  var el = document.createElement("div"); el.id = "palette"; el.className = "font-menu";
  el.innerHTML = FONTS.map(function (f) {
    return '<button class="font-opt' + (f[0] === cur ? " on" : "") + '" data-font="' + esc(f[0]) +
      '" style="font-family:' + (f[0] || "inherit") + '"><span class="fo-ck">' +
      (f[0] === cur ? "✓" : "") + "</span>" + esc(f[1]) + "</button>";
  }).join("");
  document.body.appendChild(el);
  var r = el.getBoundingClientRect();
  el.style.left = Math.min(x, window.innerWidth - r.width - 8) + "px";
  el.style.top = Math.min(y, window.innerHeight - r.height - 8) + "px";
  el.addEventListener("click", function (e) {
    var b = e.target.closest("[data-font]"); if (!b) return;
    applyFormat({ font: b.dataset.font || null }, "font"); closePalette();
  });
  PALETTE_ON = true;
}
$("#fmtbar") && $("#fmtbar").addEventListener("click", function (e) {
  var b = e.target.closest("[data-fb]"); if (!b) return;
  var a = b.dataset.fb;
  if (a === "history") { if (typeof toggleHistoryPanel === "function") toggleHistoryPanel(); return; }
  if (a === "print") { window.print(); return; }
  if (a === "undo") { histUndo(); return; }
  if (a === "redo") { histRedo(); return; }
  if (!fmtCanFormat()) return;
  if (a === "fill") { if (togglePalette("fill")) return; var r = b.getBoundingClientRect(); openSheetsPicker(r.left, r.bottom + 4, function (hex) { if (hex) { LAST_FILL = hex; localStorage.setItem("lastFill", hex); } applyFormat({ fill: hex || null }, "fill"); }); PALETTE_KIND = "fill"; return; }
  if (a === "text") { if (togglePalette("text")) return; var r2 = b.getBoundingClientRect(); openSheetsPicker(r2.left, r2.bottom + 4, function (hex) { if (hex) { LAST_TEXT = hex; localStorage.setItem("lastText", hex); } applyFormat({ text: hex || null }, "text color"); }); PALETTE_KIND = "text"; return; }
  if (a === "border") { if (togglePalette("border")) return; var r3 = b.getBoundingClientRect(); openBorderMenu(r3.left, r3.bottom + 4); PALETTE_KIND = "border"; return; }
  if (a === "font") { if (togglePalette("font")) return; var rf = b.getBoundingClientRect(); openFontMenu(rf.left, rf.bottom + 4); PALETTE_KIND = "font"; return; }
  if (a === "fs-dec" || a === "fs-inc") {
    // Step from the input's shown value, not firstFmt() — the model updates
    // async, so reading it made rapid clicks jump by 1–2 (D80). The input is the
    // synchronous source of truth between clicks.
    var inp = $(".fb-fs-inp");
    var cur = inp && inp.value !== "" ? (parseInt(inp.value, 10) || 10) : (+firstFmt().size || 10);
    var nv = a === "fs-inc" ? cur + 1 : Math.max(1, cur - 1);
    if (inp) inp.value = nv;
    applyFormat({ size: nv }, "font size"); return;
  }
  if (a === "bold") { applyFormat({ bold: firstFmt().bold ? null : true }, "bold"); }
  else if (a === "italic") { applyFormat({ italic: firstFmt().italic ? null : true }, "italic"); }
  else if (a === "align") { var al = b.dataset.align; applyFormat({ align: firstFmt().align === al ? null : al }, "align"); }
  else if (a === "wrap") { applyFormat({ wrap: firstFmt().wrap ? null : true }, "wrap text"); }
});
$("#fmtbar") && $("#fmtbar").addEventListener("change", function (e) {
  var z = e.target.closest('[data-fb="zoomsel"]');
  if (z) { setZoom((+z.value || 100) / 100); return; }
  if (!fmtCanFormat()) return;
  var fi = e.target.closest('[data-fb="fs-inp"]');
  if (fi) { var n = parseInt(fi.value, 10); applyFormat({ size: (n && n > 0) ? n : null }, "font size"); return; }
});
$("#fmtbar") && $("#fmtbar").addEventListener("keydown", function (e) {
  var fi = e.target.closest('[data-fb="fs-inp"]');
  if (fi && e.key === "Enter") { e.preventDefault(); fi.blur(); }
});

/* Drag & drop */
/* Shared drop actions (D61) — used by both mouse HTML5 DnD and touch drag.
   Each records an undo/redo pair (D63). */
function dropLoadOnCell(oid, from, td) {
  var to = td.dataset.key, back = from || "STAGE";
  // Outside-carrier lane (D115/D122) drops the same as any truck cell —
  // moveLoad routes to /api/load/carrier internally; name/cost are filled in
  // later from the drawer's collapsible section, not a blocking modal here.
  // Dropping onto a text-only cell (D250, no confirm/alert — Nate: "we don't
  // need any errors or alerts associated with it") silently replaces the
  // note — api_schedule's place-an-order path already deletes any
  // schedule_notes row at the destination, so this is really just the client
  // getting out of the way. Undo needs the note's own text back (moveLoad's
  // undo alone only ever puts the LOAD back where it came from) — captured
  // before the drop since CELLS[to] is about to be overwritten. Nothing to
  // restore for fmt/category: the forward action loses those the same way
  // it already does when placing over an empty formatted cell, so undo
  // restores exactly what changed (the text), not more than the drop itself
  // preserved.
  var priorNote = (CELLS[to] && !CELLS[to].oid && CELLS[to].text) || "";
  confirmHistoricalMove(back, to, function () {
    moveLoad(oid, from, to).then(function () {
      histPush("move load",
        function () {
          return moveLoad(oid, to, back).then(function () {
            if (priorNote) return scheduleNote(to, priorNote);
          });
        },
        function () { return moveLoad(oid, back, to); });
    }).catch(function (err) { toast(err.message, true); });
  });
}
function dropLoadOnRail(oid, from) {
  confirmHistoricalMove(from, "STAGE", function () {
    moveLoad(oid, from, "STAGE").then(function () {
      histPush("unschedule load",
        function () { return moveLoad(oid, "STAGE", from); },
        function () { return moveLoad(oid, from, "STAGE"); });
    }).catch(function (err) { toast(err.message, true); });
  });
}
document.addEventListener("dragstart", function (e) {
  // Broadened from .chip[draggable=true] (D137) — Driver Tabs' occupied
  // slots (.dv-cell) are draggable-out the same way without being real
  // chips (different, denser text layout); this still matches every real
  // chip too, since chipHtml() always sets data-oid on drag-enabled chips.
  var c = e.target.closest("[draggable=true][data-oid]");
  if (c) { DRAG = { kind: "load", oid: c.dataset.oid, from: c.dataset.from }; c.classList.add("dragging");
           e.dataTransfer.effectAllowed = "move"; return; }
  var th = e.target.closest("th.trkcol[draggable=true]");
  if (th) { DRAG = { kind: "truckcol", truckId: th.dataset.truckid }; th.classList.add("dragging");
            e.dataTransfer.effectAllowed = "move"; return; }
  var dbth = e.target.closest("th[data-colref][draggable=true]");
  if (dbth && !e.target.closest(".col-resize")) {
    DRAG = { kind: "dbcol", grid: dbth.dataset.colgrid, ref: dbth.dataset.colref };
    dbth.classList.add("dragging"); e.dataTransfer.effectAllowed = "move"; return;
  }
  var grip = e.target.closest(".rowgrip[draggable=true]");
  if (grip) { DRAG = { kind: "dbrow", grid: grip.dataset.grid, rowId: grip.dataset.gridrowid };
              grip.closest("td.rowdrag").classList.add("dragging");
              e.dataTransfer.effectAllowed = "move"; }
});
document.addEventListener("dragend", function () {
  $$(".dragging").forEach(function (n) { n.classList.remove("dragging"); });
  $$(".over").forEach(function (n) { n.classList.remove("over"); });
  DRAG = null;
});
document.addEventListener("dragover", function (e) {
  if (DRAG && DRAG.kind === "load") {
    // Reordering within the rail itself (D197) — a chip dragged from and
    // back onto Staging, over another chip there, not the Scheduler/etc.
    // Checked before the generic #rail case below, which deliberately
    // excludes a STAGE-origin drag (moving into staging you're already in
    // is a no-op) — this is the one STAGE-origin case that isn't a no-op.
    if (DRAG.from === "STAGE") {
      var overChip = e.target.closest("#rail .chip[data-oid]");
      if (overChip && overChip.dataset.oid !== DRAG.oid) { e.preventDefault(); overChip.classList.add("over"); return; }
      // anywhere in the list that changes its hold (an on-hold load dragged up into the list, or a load dragged under ON HOLD)
      var rl = e.target.closest("#rail"), dgo = rl && order(DRAG.oid);
      if (dgo && stageOnHold(dgo) !== !!(e.target.closest("#rail .rail-held") || e.target.closest('#rail .rail-div[data-railgrp="On Hold"]'))) { e.preventDefault(); return; }
    }
    // [data-key], not td[data-key] (D137) — Driver Tabs' slots are plain
    // divs, not table cells, but use the same cellKey data-key convention.
    // A text-only cell (no real load, D250) is a valid drop target — only a
    // real placed load blocks the drop.
    var td = e.target.closest("[data-key]:not([data-field])"), rail = e.target.closest("#rail");
    if (td && !cellHasLoad(td.dataset.key)) { e.preventDefault(); td.classList.add("over"); }
    else if (rail && DRAG.from !== "STAGE") { e.preventDefault(); rail.classList.add("over"); }
    return;
  }
  if (DRAG && DRAG.kind === "invoice") {
    var row = e.target.closest("[data-bill]");
    if (row) { e.preventDefault(); row.classList.add("over"); }
    return;
  }
  if (DRAG && DRAG.kind === "truckcol") {
    var th = e.target.closest("th.trkcol:not(.carriercol)");
    if (th && th.dataset.truckid !== DRAG.truckId) { e.preventDefault(); th.classList.add("over"); }
    return;
  }
  if (DRAG && DRAG.kind === "dbcol") {
    var dbth = e.target.closest("th[data-colref]");
    if (dbth && dbth.dataset.colgrid === DRAG.grid && dbth.dataset.colref !== DRAG.ref) {
      e.preventDefault(); dbth.classList.add("over");
    }
    return;
  }
  if (DRAG && DRAG.kind === "dbrow") {
    var rg = e.target.closest("td.rowdrag");
    if (rg && rg.dataset.grid === DRAG.grid && rg.dataset.gridrowid !== DRAG.rowId) { e.preventDefault(); rg.classList.add("over"); }
    return;
  }
  if (!DRAG && e.dataTransfer.types.indexOf("Files") >= 0) {
    var z = e.target.closest("#rc-drop,#batch-drop,#dw-drop,#loose-drop");
    if (z) { e.preventDefault(); z.classList.add("over"); }
  }
});
document.addEventListener("dragleave", function (e) {
  var n = e.target.closest("[data-key],#rail,#rail .chip[data-oid],[data-bill],th.trkcol,th[data-colref],td.rowdrag,#rc-drop,#batch-drop,#dw-drop,#loose-drop");
  if (n) n.classList.remove("over");
});
document.addEventListener("drop", function (e) {
  var files = e.dataTransfer && e.dataTransfer.files;
  var zone = e.target.closest("#rc-drop,#batch-drop,#dw-drop,#loose-drop");
  if (zone && files && files.length) {
    e.preventDefault(); zone.classList.remove("over");
    if (zone.id === "rc-drop") ingestRateCon(files[0]);
    else if (zone.id === "batch-drop") ingestBatch(files[0]);
    else if (zone.id === "loose-drop") ingestLoose(files[0]);
    else { $("#file-doc").files = files; $("#file-doc").dispatchEvent(new Event("change")); }
    return;
  }
  if (!DRAG) return;
  if (DRAG.kind === "truckcol") {
    var th = e.target.closest("th.trkcol:not(.carriercol)");
    if (th) { e.preventDefault(); th.classList.remove("over"); reorderTrucks(DRAG.truckId, th.dataset.truckid); }
    DRAG = null; return;
  }
  if (DRAG.kind === "dbcol") {
    var dbth = e.target.closest("th[data-colref]");
    if (dbth && dbth.dataset.colgrid === DRAG.grid) {
      e.preventDefault(); dbth.classList.remove("over");
      reorderDatabaseColumns(DRAG.grid, DRAG.ref, dbth.dataset.colref);
    }
    DRAG = null; return;
  }
  if (DRAG.kind === "dbrow") {
    var rg = e.target.closest("td.rowdrag");
    if (rg && rg.dataset.grid === DRAG.grid) {
      e.preventDefault(); rg.classList.remove("over"); reorderGridRow(DRAG.grid, DRAG.rowId, rg.dataset.gridrowid);
    }
    DRAG = null; return;
  }
  if (DRAG.kind === "load" && DRAG.from === "STAGE") {
    var overChip = e.target.closest("#rail .chip[data-oid]");
    // Where it lands decides its hold: on an on-hold load or the ON HOLD line it goes on hold; anywhere else in the list it comes
    // off hold and sits in its own section again.
    if (e.target.closest("#rail")) {
      var toHold = !!(e.target.closest("#rail .rail-held") || e.target.closest('#rail .rail-div[data-railgrp="On Hold"]'));
      var dro = order(DRAG.oid);
      if (dro && stageOnHold(dro) !== toHold) { e.preventDefault(); if (overChip) overChip.classList.remove("over"); stageHold(DRAG.oid, toHold); DRAG = null; return; }
    }
    if (overChip && overChip.dataset.oid !== DRAG.oid) {
      e.preventDefault(); overChip.classList.remove("over");
      reorderStagedRow(DRAG.oid, overChip.dataset.oid);
      DRAG = null; return;
    }
  }
  var td = e.target.closest("[data-key]:not([data-field])"), rail = e.target.closest("#rail");
  if (td && !cellHasLoad(td.dataset.key)) {
    e.preventDefault(); td.classList.remove("over");
    dropLoadOnCell(DRAG.oid, DRAG.from, td);
    DRAG = null; return;
  }
  if (rail && DRAG.from && DRAG.from !== "STAGE") {
    e.preventDefault(); rail.classList.remove("over");
    dropLoadOnRail(DRAG.oid, DRAG.from);
    DRAG = null;
  }
});
/* ═══ 12-touch-boot ═══ */
/* ── Touch drag (D61) — hold-and-drag a chip like the Google Sheets app.
   A short long-press starts the drag (a quick swipe scrolls instead); a floating
   ghost follows the finger; drop onto an empty cell or the staging rail. Reuses
   the same drop actions as mouse DnD. */
var TOUCHDRAG = null;
document.addEventListener("touchstart", function (e) {
  if (e.touches.length !== 1) return;
  var chip = e.target.closest("[draggable=true][data-oid]");  // broadened D137, see 11-toolbar.js dragstart
  if (!chip) return;
  var t = e.touches[0];
  TOUCHDRAG = { oid: chip.dataset.oid, from: chip.dataset.from, chip: chip,
    x0: t.clientX, y0: t.clientY, started: false, target: null, clone: null, timer: null };
  TOUCHDRAG.timer = setTimeout(function () {
    if (TOUCHDRAG) startTouchDrag(TOUCHDRAG.x0, TOUCHDRAG.y0);
  }, 200);
}, { passive: true });
function startTouchDrag(x, y) {
  var chip = TOUCHDRAG.chip, r = chip.getBoundingClientRect();
  TOUCHDRAG.started = true;
  DRAG = { kind: "load", oid: TOUCHDRAG.oid, from: TOUCHDRAG.from };
  chip.classList.add("dragging");
  var clone = chip.cloneNode(true);
  clone.className += " touch-ghost";
  clone.style.width = r.width + "px";
  TOUCHDRAG.offX = Math.min(r.width / 2, x - r.left); TOUCHDRAG.offY = y - r.top;
  clone.style.left = (x - TOUCHDRAG.offX) + "px"; clone.style.top = (y - TOUCHDRAG.offY) + "px";
  document.body.appendChild(clone); TOUCHDRAG.clone = clone;
  if (navigator.vibrate) try { navigator.vibrate(12); } catch (err) {}
}
document.addEventListener("touchmove", function (e) {
  if (!TOUCHDRAG) return;
  var t = e.touches[0];
  if (!TOUCHDRAG.started) {
    if (Math.abs(t.clientX - TOUCHDRAG.x0) > 8 || Math.abs(t.clientY - TOUCHDRAG.y0) > 8) {
      clearTimeout(TOUCHDRAG.timer); TOUCHDRAG = null;  // it's a scroll
    }
    return;
  }
  e.preventDefault();  // block scroll while dragging
  TOUCHDRAG.clone.style.left = (t.clientX - TOUCHDRAG.offX) + "px";
  TOUCHDRAG.clone.style.top = (t.clientY - TOUCHDRAG.offY) + "px";
  TOUCHDRAG.clone.style.display = "none";
  var el = document.elementFromPoint(t.clientX, t.clientY);
  TOUCHDRAG.clone.style.display = "";
  $$(".over").forEach(function (n) { n.classList.remove("over"); });
  var td = el && el.closest("[data-key]:not([data-field])");  // broadened D137, see 11-toolbar.js dragover
  var rail = el && el.closest("#rail");
  // A text-only cell (no real load, D250) is a valid drop target too.
  if (td && !cellHasLoad(td.dataset.key)) { td.classList.add("over"); TOUCHDRAG.target = { td: td }; }
  else if (rail && TOUCHDRAG.from !== "STAGE") { rail.classList.add("over"); TOUCHDRAG.target = { rail: 1 }; }
  else TOUCHDRAG.target = null;
}, { passive: false });
document.addEventListener("touchend", function (e) {
  if (!TOUCHDRAG) return;
  clearTimeout(TOUCHDRAG.timer);
  if (TOUCHDRAG.started) {
    e.preventDefault();  // suppress the synthetic click so the drawer doesn't open
    if (TOUCHDRAG.clone) TOUCHDRAG.clone.remove();
    TOUCHDRAG.chip.classList.remove("dragging");
    $$(".over").forEach(function (n) { n.classList.remove("over"); });
    var tgt = TOUCHDRAG.target;
    if (tgt && tgt.td) dropLoadOnCell(TOUCHDRAG.oid, TOUCHDRAG.from, tgt.td);
    else if (tgt && tgt.rail && TOUCHDRAG.from && TOUCHDRAG.from !== "STAGE") dropLoadOnRail(TOUCHDRAG.oid, TOUCHDRAG.from);
    DRAG = null;
  }
  TOUCHDRAG = null;
}, { passive: false });
// The system took the touch away (a call, a gesture, a notification): clear the dragged copy without dropping anything.
document.addEventListener("touchcancel", function () {
  if (!TOUCHDRAG) return;
  clearTimeout(TOUCHDRAG.timer);
  if (TOUCHDRAG.started) {
    if (TOUCHDRAG.clone) TOUCHDRAG.clone.remove();
    TOUCHDRAG.chip.classList.remove("dragging");
    $$(".over").forEach(function (n) { n.classList.remove("over"); });
    DRAG = null;
  }
  TOUCHDRAG = null;
});
/* D208: Escape closes the mobile navigation drawer without affecting the
   desktop rail's persisted collapsed/expanded preference. */
document.addEventListener("keydown", function (e) {
  if (e.key === "Escape" && mobileNavMode() && MOBILE_NAV_OPEN) closeMobileNav();
});
document.addEventListener("click", function (e) {
  var z = e.target.closest("#rc-drop,#batch-drop,#dw-drop,#loose-drop");
  if (!z) return;
  if (z.id === "rc-drop") newExternalModal();
  else if (z.id === "batch-drop") $("#file-batch").click();
  else if (z.id === "loose-drop") $("#file-loose").click();
  else $("#file-doc").click();
});

/* Resizable staging rail (D44) — drag its left edge; width persists. */
(function () {
  var saved = parseInt(localStorage.getItem("railW"), 10);
  if (saved) document.documentElement.style.setProperty("--rail-w", Math.max(120, Math.min(640, saved)) + "px");
  var h = $("#rail-resize"), dragging = false;
  h.addEventListener("mousedown", function (e) { dragging = true; h.classList.add("dragging");
    document.body.style.userSelect = "none"; e.preventDefault(); });
  document.addEventListener("mousemove", function (e) {
    if (!dragging) return;
    var w = Math.max(120, Math.min(640, window.innerWidth - e.clientX));
    document.documentElement.style.setProperty("--rail-w", w + "px");
  });
  document.addEventListener("mouseup", function () {
    if (!dragging) return; dragging = false; h.classList.remove("dragging"); document.body.style.userSelect = "";
    localStorage.setItem("railW", parseInt(getComputedStyle(document.documentElement).getPropertyValue("--rail-w"), 10) || 276);
  });
})();

/* Resizable sidebar nav (D201) — drag its right edge; width persists
   separately for the expanded and collapsed states (a collapsed icon rail
   and an expanded labeled list want very different widths), mirroring the
   Staging rail's own --rail-w pattern (D44) above. Nate: "make it slightly
   wider so that in collapse mode it fits the text or let me drag it to
   whatever width i want" — collapsed defaults wider than a bare icon strip
   (96px, not 64px) specifically so a wrapped label like "Internal Freight"
   in the accordion has room to breathe. D205's plain 16px cycle glyphs let
   users drag the icon rail as far left as 44px without clipping the controls.
   applyNavWidth() is called on boot and again from toggleSideNav()
   (01-core.js) so switching states immediately shows that state's own
   saved width instead of carrying over the other state's. */
var NAV_W_EXP = Math.max(160, Math.min(360, parseInt(localStorage.getItem("navW"), 10) || 200));
var NAV_W_COL = Math.max(44, Math.min(200, parseInt(localStorage.getItem("navCW"), 10) || 96));
function applyNavWidth() {
  document.body.style.setProperty("--nav-w", (NAV_COLLAPSED ? NAV_W_COL : NAV_W_EXP) + "px");
}
(function () {
  applyNavWidth();
  var h = $("#sidenav-resize"), dragging = false;
  h.addEventListener("mousedown", function (e) { dragging = true; h.classList.add("dragging");
    document.body.style.userSelect = "none"; e.preventDefault(); });
  document.addEventListener("mousemove", function (e) {
    if (!dragging) return;
    var min = NAV_COLLAPSED ? 44 : 160, max = NAV_COLLAPSED ? 200 : 360;
    var w = Math.max(min, Math.min(max, e.clientX));
    if (NAV_COLLAPSED) NAV_W_COL = w; else NAV_W_EXP = w;
    document.body.style.setProperty("--nav-w", w + "px");
  });
  document.addEventListener("mouseup", function () {
    if (!dragging) return; dragging = false; h.classList.remove("dragging"); document.body.style.userSelect = "";
    localStorage.setItem(NAV_COLLAPSED ? "navCW" : "navW", NAV_COLLAPSED ? NAV_W_COL : NAV_W_EXP);
  });
})();

/* Collapsible staging rail (D199) — a dedicated header icon, left of the
   "Staging" label (Nate rejected D197's header button and D198's arrow-
   in-the-resize-handle in turn; this is the third, settled design: "a <>
   icon or something that lives on the staging area at the top to the
   left of 'staging' header"). Independent of the resize width above —
   collapsing never touches --rail-w, so whatever width was saved is
   exactly what comes back on expand.
   D201 replaced the static "<>" glyph with a single directional arrow,
   app-wide rule (Nate: "it should be > or < depending on the nav state...
   whichever direction the toggle takes the nav is the one that should be
   displayed"). The rail sits on the right edge, so collapsing shrinks it
   rightward (">" — collapse moves that way) and expanding grows it back
   out to the left ("<" — expand moves that way). D205 removes the button
   box: this is now the same small plain-glyph treatment as the nav cycler. */
(function () {
  var collapsed = localStorage.getItem("railCollapsed") === "1";
  var btn = $("#rail-toggle");
  function apply() {
    $("#bodywrap").classList.toggle("rail-collapsed", collapsed);
    btn.title = collapsed ? "Show staging" : "Hide staging";
    btn.setAttribute("aria-label", btn.title);
    btn.textContent = collapsed ? "<" : ">";
  }
  apply();
  btn.addEventListener("click", function () {
    collapsed = !collapsed;
    document.body.classList.add("shell-animating");
    clearTimeout(btn._motionTimer);
    btn._motionTimer = setTimeout(function () { document.body.classList.remove("shell-animating"); }, 260);
    localStorage.setItem("railCollapsed", collapsed ? "1" : "0");
    apply();
  });
})();

/* ── Boot ────────────────────────────────────────────────────────────────── */
function bootDashboard() {
  document.body.classList.remove("pre-auth");  // undo renderLoginGate()'s hide; render() sets the real rail state
  return dashboardAuth.initialize().then(function (authState) {
    if (authState && authState.redirecting) return null;
    var user = dashboardAuth.user();
    if (user) {
      var meta = user.user_metadata || {};
      profileName = meta.full_name || meta.name || user.email || profileName;
      renderProfile();
    }
    if (LOCAL_AUTH.enabled && LOCAL_AUTH.user) {
      profileName = LOCAL_AUTH.user.username;
      renderProfile();
    }
    return reload();
  }).then(function (loaded) {
    if (loaded === null) return;
    DRIVER_VIEW = DB.trucks.length ? DB.trucks[0].id : null;
    setTimeout(function () { if (SUB === "sched") jumpTo(TODAY); }, 80);
  }).catch(function (e) {
    $("#conn").textContent = "offline";
    $("#main").innerHTML = '<div class="empty"><b>Cannot reach the server.</b><br>' + esc(e.message) +
      "<br><br>Check the Supabase URL/key in <span class=\"kbd\">config.js</span> and your connection.</div>";
  });
}
// A gate in front of the normal boot (D125) — only ever shows when the
// server's local-auth flag is on and no session cookie is present yet.
// Off (the default), localAuthCheck() reports {enabled:false} and this is a
// no-op straight into the existing boot path.
localAuthCheck().then(function (la) {
  if (la.enabled && !la.user) { renderLoginGate(); return; }
  return bootDashboard();
});
/* ═══ 13-history ═══ */
/* ── Durable history (D131/D133/D134/D135) ──────────────────────────────────
   The whole point (Nate, D135):
   a way to undo a mistake that persists after the session/tab that made it
   is long gone — not the fast in-memory 50-action stack (D96), which dies
   on reload. No bulk "restore to a point": that mode was cut (D132) as the
   fragile, rarely-needed path. Lives as a persistent left column (not an
   overlay) so it can stay open across navigation until the admin closes
   it — clicking a chip jumps to and flashes whatever it touched without
   the panel fighting the destination for screen space.

   Every revert appends a brand-new immutable audit_events row (D131's
   append-only design, on purpose — the log must never look like it was
   edited). Left as one chip per event, toggling Revert/Redo back and forth
   on the same record would visibly stack "Reverted: Reverted: Reverted: …"
   forever (D134 — confirmed live, Nate hit it repeatedly clicking Redo).
   historyGroupedEvents collapses each revert/redo CHAIN — linked by
   reverts_event_id/reverted_by_event_id — into the one chip a person
   actually wants: the original action's plain label, one button whose
   label reflects the chain's current net state (even hops back to the
   original data = active; odd = reverted), targeting whichever event is
   currently the chain's tip. The full chain still exists in Postgres for
   audit purposes; only the display collapses. Chains with nothing left to
   act on (not reversible, no real change, already at the tip of nothing)
   are dropped entirely — "days with edits u can reverse and thats that."
   historyDayGroups then buckets the survivors by the local calendar day
   the ORIGINAL edit happened on (not whenever it was last toggled) and
   collapses each day behind a header; the newest day opens by default. */
var HISTORY_EVENTS = [];
var HISTORY_HAS_MORE = false;

function historyDate(value) {
  if (!value) return "";
  var d = new Date(value);
  return fmtDate(d) + " · " +
    d.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
}
function historyFieldName(s) { return String(s || "").replace(/_/g, " "); }
function historyValue(v) {
  if (v == null || v === "") return "empty";
  if (typeof v === "object") return JSON.stringify(v);
  return String(v);
}
/* Click-to-navigate: jump to and flash whatever a change touched, the way
   Sheets' version history takes you to the edited cell. Looked up against
   the CURRENT live row (DB.orders/loads/notes/etc, already in memory from
   bootstrap) rather than the change's own before/after — those are pruned
   to just the changed fields (D131), so e.g. a load's truck_id/scheduled_date
   usually isn't in the diff at all unless the move itself was the edit. If
   the row's gone (deleted since), there's nothing to jump to. The panel
   itself is never closed by a jump — it stays open until the admin closes it. */
function historyDbGridSlug(table, row) {
  if (table === "parties") return row.is_customer ? "bagger" : "brokers";
  if (table === "locations") return row.party_id ? "bagger" : "pickdrop";
  if (table === "departments") return "departments";
  return "fleet";           // trucks, drivers
}
function historyFlashEl(el) {
  if (!el) return;
  el.scrollIntoView({ block: "center" });
  el.classList.add("hist-flash");
  setTimeout(function () { el.classList.remove("hist-flash"); }, 1400);
}
function historyJumpTarget(table, id) {
  if (!id) return null;
  if (table === "orders") {
    if (!order(id)) return null;
    return function () { openOrder(id); };
  }
  if (table === "loads" || table === "schedule_notes") {
    var arr = table === "loads" ? DB.loads : DB.notes;
    var row = (arr || []).filter(function (x) { return x.id === id; })[0];
    if (!row || !row.truck_id) return null;
    var ds = String(row.scheduled_date).slice(0, 10), key = cellKey(row.truck_id, ds, row.slot);
    return function () {
      SEC = "dispatch"; SUB = "sched"; SEL = null; render(); jumpTo(ds);
      historyFlashEl(document.querySelector('[data-key="' + CSS.escape(key) + '"]'));
    };
  }
  var dbArrays = { parties: DB.parties, locations: DB.locations, trucks: DB.trucks,
                   drivers: DB.drivers, departments: DB.departments };
  if (dbArrays[table]) {
    var dbRow = (dbArrays[table] || []).filter(function (x) { return x.id === id; })[0];
    if (!dbRow) return null;
    var slug = historyDbGridSlug(table, dbRow);
    return function () {
      var grid = gridKey(slug);
      if (archiveConfigForGrid(grid)) {
        if (grid === "bagger" && table === "locations") {
          var owner = party(dbRow.party_id);
          ARCHIVE_DATABASE_VIEW[grid] = !!(owner && owner.customer_archived_at);
        } else {
          ARCHIVE_DATABASE_VIEW[grid] = databaseRowIsArchived(grid, id);
        }
        ROWSEL[grid] = [];
      }
      SEC = "database"; SUB = slug; SEL = null; render();
      historyFlashEl(document.querySelector('[data-histrow="' + table + "|" + id + '"]'));
    };
  }
  return null;
}
/* First changed row in an event's own diff that resolves to a real place to
   go — almost every event is a single mutation, so this is "the" destination. */
function historyEventJump(e) {
  var changes = (e && e.changes) || [];
  for (var i = 0; i < changes.length; i++) {
    var c = changes[i], id = c.primary_key && c.primary_key.id;
    if (c.operation === "DELETE") continue;
    var go = historyJumpTarget(c.table_name, id);
    if (go) return go;
  }
  return null;
}
/* Collapse each revert/redo chain into one entry: { root, tip, depth, canAct }.
   root = the original action (reverts_event_id null). tip = whichever link
   in the chain is current (found first, since events arrive newest-first —
   the newest member of any chain IS its tip). depth = hops from root to
   tip; even = chain is back to root's data state, odd = currently reverted.
   Only chains with something to actually revert/redo survive — Nate: "days
   with edits u can reverse and thats that" (D135). */
/* An order's "autofill" box holds two things nobody edits by hand: its place in Staging (_staged, saved there so both dispatchers see
   the same line) and the old Auto / Check reader tags. Changes that touch only that box are logged (the log is also what carries a
   Staging move to the other dispatcher's screen) but they are not edits anyone would undo, so the History panel leaves them out. */
function historyStagingOnly(e) {
  var ch = e.changes || [];
  if (!ch.length) return false;
  return ch.every(function (c) {
    if (c.table_name !== "orders" || c.operation !== "UPDATE") return false;
    var f = (c.changed_fields || []).filter(function (x) { return x !== "updated_at"; });
    return f.length === 1 && f[0] === "autofill";
  });
}
function historyGroupedEvents(events) {
  events = events.filter(function (e) { return !historyStagingOnly(e); });
  var byId = {}; events.forEach(function (e) { byId[e.id] = e; });
  var seen = {}, out = [];
  events.forEach(function (e) {
    var root = e, depth = 0;
    while (root.reverts_event_id && byId[root.reverts_event_id]) {
      root = byId[root.reverts_event_id]; depth++;
    }
    if (seen[root.id]) return;
    seen[root.id] = true;
    var canAct = !!(root.reversible && e.change_count && !e.reverted_by_event_id);
    if (!canAct) return;
    out.push({ root: root, tip: e, depth: depth, canAct: canAct });
  });
  return out;
}
/* Local calendar day the chain's original edit happened on — undo lives
   with when the mistake was made, not whenever it was last toggled. */
function historyDayKey(value) {
  var d = new Date(value);
  return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
}
function historyDayLabel(key) {
  var parts = key.split("-").map(Number);
  var d = new Date(parts[0], parts[1] - 1, parts[2]);
  var today = new Date(); today.setHours(0, 0, 0, 0);
  var diff = Math.round((today - d) / 86400000);
  if (diff === 0) return "Today";
  if (diff === 1) return "Yesterday";
  return d.toLocaleDateString("en-US", { weekday: "short" }) + " " + fmtDate(d);
}
function historyDayGroups(groups) {
  var byDay = {}, order = [];
  groups.forEach(function (g) {
    var key = historyDayKey(g.root.occurred_at);
    if (!byDay[key]) { byDay[key] = []; order.push(key); }
    byDay[key].push(g);
  });
  return order.map(function (key) { return { key: key, groups: byDay[key] }; });
}
var HISTORY_OPEN_DAYS = {};
function historyChangeHtml(c) {
  var line;
  if (c.operation === "UPDATE") {
    line = (c.changed_fields || []).map(function (f) {
      return historyFieldName(f) + ": " + historyValue(c.before_data && c.before_data[f]) +
        " → " + historyValue(c.after_data && c.after_data[f]);
    }).join(" · ");
  } else {
    line = c.operation === "INSERT" ? "Created record" : "Deleted record";
  }
  return '<div class="history-change"><b>' + esc(c.table_name) + " · " + esc(c.operation.toLowerCase()) +
    '</b><span>' + esc(line) + "</span></div>";
}
function historyGroupHtml(g) {
  var root = g.root, tip = g.tip, reverted = g.depth % 2 === 1, canAct = g.canAct;
  var state = "", cls = "";
  if (reverted) { state = '<span class="history-status">reverted</span>'; cls = " superseded"; }
  else if (root.external_effect) state = '<span class="history-status warn">external</span>';
  var jump = historyEventJump(root);
  return '<article class="history-event' + cls + (jump ? " jumpable" : "") + '"' +
    (jump ? ' data-history-jump="' + root.id + '" title="Go there"' : "") + '>' +
    '<div class="history-event-main">' +
    '<div><div class="history-label">' + esc(root.label) + state + '</div><div class="history-meta">' +
      esc(root.actor_name) + (root.section ? " · " + esc(root.section + (root.sub ? " / " + root.sub : "")) : "") +
      " · " + root.change_count + " change" + (root.change_count === 1 ? "" : "s") + '</div></div>' +
    '<div class="history-when">' + esc(historyDate(tip.occurred_at)) + "</div></div>" +
    (canAct ? '<div class="history-actions"><button class="btn sm" data-history-revert="' + tip.id + '">' +
      (reverted ? "Redo" : "Revert Action") + '</button></div>' : "") +
    (root.changes && root.changes.length
      ? '<div class="history-changes">' + root.changes.map(historyChangeHtml).join("") + "</div>"
      : "") + "</article>";
}
function historyDayHtml(day) {
  var open = !!HISTORY_OPEN_DAYS[day.key], n = day.groups.length;
  return '<div class="history-day">' +
    '<button class="history-day-hd" data-history-day="' + esc(day.key) + '" aria-expanded="' + open + '">' +
    '<span><span class="history-day-arrow">&darr;</span>' + esc(historyDayLabel(day.key)) + '</span><span class="history-day-ct">' +
    n + " edit" + (n === 1 ? "" : "s") + "</span></button>" +
    (open ? '<div class="history-day-body">' + day.groups.map(historyGroupHtml).join("") + "</div>" : "") +
    "</div>";
}
function renderHistoryPanel() {
  var body = $("#history-body"); if (!body) return;
  var days = historyDayGroups(historyGroupedEvents(HISTORY_EVENTS));
  // First render after a (re)load: default the most recent day open so the
  // panel isn't a wall of collapsed headers on first look.
  if (days.length && !Object.keys(HISTORY_OPEN_DAYS).length) HISTORY_OPEN_DAYS[days[0].key] = true;
  body.innerHTML = days.length ? days.map(historyDayHtml).join("") :
    '<div class="history-empty">No reversible edits yet.</div>';
  if (HISTORY_HAS_MORE) body.insertAdjacentHTML("beforeend",
    '<button class="btn" data-history-more style="margin:2px auto 8px">Load Older History</button>');
}
function loadHistoryPanel(append) {
  var body = $("#history-body");
  if (body && !append) body.innerHTML = '<div class="history-loading">Loading history…</div>';
  var before = append && HISTORY_EVENTS.length ? "&before=" + HISTORY_EVENTS[HISTORY_EVENTS.length - 1].sequence : "";
  return api("history?limit=100" + before).then(function (j) {
    HISTORY_EVENTS = append ? HISTORY_EVENTS.concat(j.events || []) : (j.events || []);
    HISTORY_HAS_MORE = !!j.has_more; renderHistoryPanel();
  }).catch(function (e) {
    if (body) body.innerHTML = '<div class="history-empty">' + esc(e.message) + "</div>";
  });
}
function historyPanelOpen() {
  var panel = $("#history-panel");
  return !!(panel && panel.classList.contains("on"));
}
function openHistoryPanel() {
  var panel = $("#history-panel"); if (!panel) return;
  panel.classList.add("on"); panel.setAttribute("aria-hidden", "false");
  document.body.classList.add("shell-animating");
  var bw = $("#bodywrap"); if (bw) bw.classList.add("history-on");
  setTimeout(function () { document.body.classList.remove("shell-animating"); }, 260);
  loadHistoryPanel();
}
function closeHistoryPanel() {
  var panel = $("#history-panel"); if (!panel) return;
  panel.classList.remove("on"); panel.setAttribute("aria-hidden", "true");
  document.body.classList.add("shell-animating");
  var bw = $("#bodywrap"); if (bw) bw.classList.remove("history-on");
  setTimeout(function () { document.body.classList.remove("shell-animating"); }, 260);
}
function toggleHistoryPanel() {
  if (historyPanelOpen()) closeHistoryPanel(); else openHistoryPanel();
}
function openHistoryRevertPreview(eventId) {
  api("history/preview", { event_id: eventId }).then(function (p) {
    var target = p.target || {};
    var isRedo = !!target.reverts_event_id, verb = isRedo ? "Redo" : "Revert Action";
    var warning = "";
    if ((p.irreversible || []).length) warning += '<div class="history-warning"><b>External effect remains.</b> ' +
      "This action sent an email, Google Sheets push, or other external effect that the database cannot take back.</div>";
    openModal('<div class="modal-hd"><h2>' + (isRedo ? "Redo this action?" : "Revert this action?") + '</h2></div>' +
      '<div class="modal-body">' +
      '<p style="font-size:var(--fs-body-sm);color:var(--ink-2);line-height:1.5;margin:0">' +
      "This action will be reversed without intentionally changing unrelated later work.</p>" + warning +
      '<div class="history-preview"><div class="history-preview-row"><b>' + esc(target.label || "") + '</b><span>' +
      esc((target.actor_name || "") + " · " + historyDate(target.occurred_at)) + '</span><span>' +
      p.change_count + " database change" + (p.change_count === 1 ? "" : "s") + " will be reversed</span></div></div>" +
      "</div>" +
      '<div class="modal-ft"><button class="btn" id="modal-cancel">Cancel</button>' +
      '<button class="btn bad" id="history-confirm"' + (p.can_apply ? "" : " disabled") + ">" + verb + "</button></div>");
    var confirm = $("#history-confirm");
    if (confirm && p.can_apply) confirm.addEventListener("click", function () {
      confirm.disabled = true; confirm.textContent = isRedo ? "Redoing…" : "Reverting…";
      api("history/revert", { event_id: eventId, baseline_sequence: p.baseline_sequence }).then(function (r) {
        closeModal();
        return reload().then(function () {
          toast((isRedo ? "Redone" : "Reverted action") + " · " + r.change_count + " change" + (r.change_count === 1 ? "" : "s"));
        });
      }).catch(function (e) {
        confirm.disabled = false; confirm.textContent = verb;
        toast(e.message, true);
      });
    });
  }).catch(function (e) { toast(e.message, true); });
}

$("#history-close") && $("#history-close").addEventListener("click", closeHistoryPanel);
$("#history-panel") && $("#history-panel").addEventListener("click", function (e) {
  var rev = e.target.closest("[data-history-revert]");
  var more = e.target.closest("[data-history-more]");
  var day = e.target.closest("[data-history-day]");
  var chip = day ? null : e.target.closest("[data-history-jump]");
  if (rev) openHistoryRevertPreview(rev.dataset.historyRevert);
  else if (day) { HISTORY_OPEN_DAYS[day.dataset.historyDay] = !HISTORY_OPEN_DAYS[day.dataset.historyDay]; renderHistoryPanel(); }
  else if (more) { more.disabled = true; more.textContent = "Loading…"; loadHistoryPanel(true); }
  else if (chip) {
    var root = HISTORY_EVENTS.filter(function (x) { return x.id === chip.dataset.historyJump; })[0];
    var go = root && historyEventJump(root);
    if (go) go();
  }
});
document.addEventListener("keydown", function (e) {
  // Only an Escape nothing else used: not one that cancelled a cell edit, left a text box or closed the side window.
  if (e.key !== "Escape" || !historyPanelOpen() || e.defaultPrevented) return;
  var el = e.target;
  if ((typeof EDITING !== "undefined" && EDITING) || (el && (/^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName) || el.isContentEditable))) return;
  if (document.querySelector("#drawer.on")) return;
  closeHistoryPanel();
});
/* ═══ Driver inbox and the Pick/Drop location window ═══════════════════════════════════════════════════════
   Drivers send two kinds of things from their iPad (supabase/sql/2026-11-20_03):
   - a change to a Pick/Drop location (phone, dock hours, appointment, a note, photos / files): location_change_requests
   - Message Office (header button, or Upload next to Scan POD for that load): a message and / or photos / files: driver_uploads
   Both show under "Needs your OK" at the top of the driver activity panel (header, top right). A change also shows in that
   location's window (Database → Pick/Drop List → the Open column), where the location's photos and files live too.
   Approving writes only the parts left ticked. */
var DINBOX = { changes: [], uploads: [], at: 0, busy: false, sig: "", known: null };     // known: driver message ids already seen by this page (pop-ups)
var LOCWIN = { id: null, files: null };
var MSGW = { open: false, list: null, who: null, err: "" };     // the Messages window
var MSG_READING = {};                                           // message ids being marked read
var LFURL = {};                                    // stored path → { url, at }: signed links last 5 minutes
var CHG_FIELDS = [["phone", "Phone"], ["dock_hours", "Dock Hours"], ["appointment", "Appointment"], ["note", "Add To Notes"]];

function inboxCount() { return DINBOX.changes.length; }      // messages count on the Messages button instead
function inboxLoad() {
  if (DINBOX.busy || !DB || typeof api !== "function") return Promise.resolve();
  DINBOX.busy = true;
  return api("driver-inbox").then(function (r) {
    DINBOX.changes = r.changes || []; DINBOX.uploads = (r.uploads || []).filter(function (u) { return u.sender !== "office"; }); DINBOX.at = Date.now();
    msgPopNew();
    var sig = DINBOX.changes.map(function (x) { return x.id; }).join(",") + "|" + DINBOX.uploads.map(function (x) { return x.id; }).join(",");
    if (sig === DINBOX.sig) return;
    DINBOX.sig = sig;
    try { repaintSeen(); } catch (e) { /* header not drawn yet */ }
    if (LOCWIN.id) locWinDraw();
    if (MSGW.open) msgLoad();
    if (SEC === "database" && SUB === "pickdrop") render();
  }).catch(function () { /* offline, or the SQL is not run yet: try again next time */ })
    .then(function () { DINBOX.busy = false; });
}
setTimeout(inboxLoad, 2500);
setInterval(function () { if (!document.hidden) inboxLoad(); }, 5000);      // every 5 seconds, so a driver's message shows up like a text
document.addEventListener("visibilitychange", function () { if (!document.hidden) inboxLoad(); });

function locRow(id) { return (DB && DB.locations || []).filter(function (l) { return l.id === id; })[0] || null; }
function locNow(l, k) {
  if (!l) return "";
  return k === "phone" ? l.phone : k === "dock_hours" ? l.appointment_note : k === "appointment" ? (l.custom || {}).c_appointment : "";
}
function lfIsDoc(f) { return f.kind === "document" || /pdf$/i.test(f.mime || f.mime_type || "") || /\.pdf$/i.test(f.name || f.file_name || ""); }
// A photo or file: a thumbnail (the picture once its link is fetched) that opens in the document viewer.
function lfThumbHtml(f, extra) {
  var path = f.path || f.storage_path, name = f.name || f.file_name || "File";
  return '<span class="lf-thumb' + (lfIsDoc(f) ? " doc" : "") + '"><button type="button" class="lf-open" data-lfview="' + esc(path) + '" data-lfname="' + esc(name) + '" title="' + esc(name) + '">' +
    (lfIsDoc(f) ? icon("pdf") + "<span>" + esc(name) + "</span>" : '<img alt="" data-lfpath="' + esc(path) + '">') + "</button>" + (extra || "") + "</span>";
}
function lfFill(root) {
  [].forEach.call((root || document).querySelectorAll("img[data-lfpath]:not([src])"), function (img) {
    var p = img.getAttribute("data-lfpath"), c = LFURL[p];
    if (c && Date.now() - c.at < 240000) { img.src = c.url; return; }
    api("location-file/url", { path: p }).then(function (r) { LFURL[p] = { url: r.url, at: Date.now() }; img.src = r.url; }, function () { /* leave it blank */ });
  });
}

/* ── Cards ── */
function chgCardHtml(q, inPanel) {
  var l = locRow(q.location_id), ch = q.changes || {};
  // A driver's Suggest Delete: nothing was deleted. Deleting the row (Database -> Pick/Drop List -> Delete Selected) clears it; Dismiss keeps the site.
  if (ch.delete) {
    return '<div class="ib-card" data-chgcard="' + q.id + '"><div class="ib-hd"><span><b>' + esc(q.driver_name || "A driver") + "</b>" +
      (q.truck ? ' <span class="trk">' + esc(q.truck) + "</span>" : "") + " suggests deleting <b>" + esc(l ? l.name : "a location") + '</b></span><span class="ib-when">' + esc(seenWhen(Date.parse(q.created_at))) + "</span></div>" +
      (ch.reason ? '<div class="act-q">' + esc(ch.reason) + "</div>" : "") +
      '<div class="ib-acts">' + (inPanel && l ? '<button class="btn sm" data-locopen="' + l.id + '">Open Location</button>' : "") +
      '<button class="btn sm" data-chgno="' + q.id + '">Dismiss</button></div></div>';
  }
  var rows = CHG_FIELDS.filter(function (f) { return ch[f[0]] !== undefined; }).map(function (f) {
    var now = locNow(l, f[0]);
    return '<tr><td><input type="checkbox" checked data-chgtake="' + f[0] + '" aria-label="Keep ' + f[1] + '"></td><td>' + f[1] + "</td>" +
      '<td class="old">' + (f[0] === "note" ? "" : (now ? esc(now) : "<i>blank</i>")) + '</td><td class="new">' + (ch[f[0]] ? esc(ch[f[0]]) : "<i>blank</i>") + "</td></tr>";
  }).join("");
  var files = (q.files || []).map(function (f) {
    return lfThumbHtml(f, '<input type="checkbox" checked class="lf-keep" data-chgfile="' + esc(f.path) + '" aria-label="Keep ' + esc(f.name) + '">');
  }).join("");
  return '<div class="ib-card" data-chgcard="' + q.id + '"><div class="ib-hd"><span><b>' + esc(q.driver_name || "A driver") + "</b>" +
    (q.truck ? ' <span class="trk">' + esc(q.truck) + "</span>" : "") + " wants to change <b>" + esc(l ? l.name : "a location") + '</b></span><span class="ib-when">' + esc(seenWhen(Date.parse(q.created_at))) + "</span></div>" +
    (rows ? '<table class="ib-diff">' + rows + "</table>" : "") + (files ? '<div class="lf-grid">' + files + "</div>" : "") +
    '<div class="ib-acts">' + (inPanel && l ? '<button class="btn sm" data-locopen="' + l.id + '">Open Location</button>' : "") +
    '<button class="btn sm" data-chgno="' + q.id + '">Reject</button><button class="btn pri sm" data-chgok="' + q.id + '">Approve</button></div></div>';
}
// The top of the driver activity panel (seenHtml).
function inboxPopHtml() {
  if (!inboxCount()) return "";
  requestAnimationFrame(function () { lfFill($("#seen-wrap")); });
  return '<div class="ib-hdline">Needs your OK <span class="ib-n">' + inboxCount() + "</span></div>" +
    DINBOX.changes.map(function (q) { return chgCardHtml(q, true); }).join("");
}

/* ── Actions ── */
function chgDecide(id, approve, card) {
  var take = [].map.call(card.querySelectorAll("[data-chgtake]:checked"), function (x) { return x.getAttribute("data-chgtake"); });
  var files = [].map.call(card.querySelectorAll("[data-chgfile]:checked"), function (x) { return x.getAttribute("data-chgfile"); });
  if (approve && !take.length && !files.length) { toast("Tick what to keep, or Reject it", true); return; }
  [].forEach.call(card.querySelectorAll("button"), function (b) { b.disabled = true; });
  api("location-change/decide", { id: id, approve: approve, take: take, files: files }).then(function () {
    DINBOX.changes = DINBOX.changes.filter(function (x) { return x.id !== id; }); DINBOX.sig = "";
    LOCWIN.files = null;
    toast(approve ? "Saved to the Pick/Drop List" : card.querySelector("[data-chgok]") ? "Rejected" : "Dismissed");
    return reload().then(function () { repaintSeen(); if (LOCWIN.id) locWinLoadFiles(); inboxLoad(); });
  }).catch(function (e) { [].forEach.call(card.querySelectorAll("button"), function (b) { b.disabled = false; }); toast(e.message, true); });
}
function upDone(id, body, msg) {
  return api("driver-upload/done", Object.assign({ id: id }, body)).then(function (r) {
    DINBOX.uploads = DINBOX.uploads.filter(function (x) { return x.id !== id; }); DINBOX.sig = "";
    repaintSeen(); toast(msg || (r && r.note) || "Done");
    inboxLoad(); if (MSGW.open) msgLoad();
    if (body.action !== "dismiss") reload();
  });
}
// The number a person would recognise: the order #, else the load #, else the internal freight IF #.
function orderNum(o) { return o.rexius_order_no || o.broker_load_no || o.transfer_no || "(no order #)"; }
function orderLabel(o) { return orderNum(o) + " · " + (o.customer_name || o.broker_name || o.transfer_department_name || o.notes || ""); }
function upAttachModal(u) {
  var list = (DB.orders || []).filter(function (o) { return o.stage !== "cancelled"; }).slice(0, 2000);
  var cur = u.order_id ? order(u.order_id) : null;
  openModal('<div class="modal-hd"><h2>Attach To Order</h2></div><div class="modal-body">' +
    '<label class="mf"><span>Order</span><input id="ib-ord" list="ib-ords" autocomplete="off" placeholder="Order # or customer" value="' + esc(cur ? orderLabel(cur) : "") + '"></label>' +
    '<datalist id="ib-ords">' + list.map(function (o) { return '<option value="' + esc(orderLabel(o)) + '">'; }).join("") + "</datalist>" +
    '<label class="mf"><span>Type</span><select id="ib-type"><option value="pod">POD</option><option value="delivery_receipt">Delivery Receipt</option><option value="other" selected>Other</option></select></label></div>' +
    '<div class="modal-ft"><span style="flex:1"></span><button class="btn" id="modal-cancel">Cancel</button><button class="btn pri" id="ib-attach-go" data-upid="' + u.id + '">Attach</button></div>');
  var inp = $("#ib-ord"); if (inp) inp.focus();
}
function upLocModal(u) {
  openModal('<div class="modal-hd"><h2>Save To Pick/Drop</h2></div><div class="modal-body">' +
    '<label class="mf"><span>Location</span><input id="ib-loc" list="ib-locs" autocomplete="off" placeholder="Search the Pick/Drop List"></label>' +
    '<datalist id="ib-locs">' + (DB.locations || []).map(function (l) { return '<option value="' + esc(l.name + " · " + [l.address, l.city].filter(Boolean).join(", ")) + '">'; }).join("") + "</datalist></div>" +
    '<div class="modal-ft"><span style="flex:1"></span><button class="btn" id="modal-cancel">Cancel</button><button class="btn pri" id="ib-loc-go" data-upid="' + u.id + '">Save</button></div>');
  var inp = $("#ib-loc"); if (inp) inp.focus();
}

/* ── The Pick/Drop location window ── */
function locOpenTh() {
  return '<th class="loc-open-col"><span class="tracker-open-head" role="img" aria-label="Open location" title="Open location">' + icon("orderPanel") + "</span></th>";
}
function locOpenTd(id) {
  var waiting = DINBOX.changes.some(function (q) { return q.location_id === id; });
  return '<td class="loc-open-col"><button class="tracker-open' + (waiting ? " waiting" : "") + '" data-locopen="' + id + '" title="' + (waiting ? "A driver's change is waiting · " : "") +
    'Open location" aria-label="Open location">' + icon("orderPanel") + (waiting ? '<span class="loc-wait-dot"></span>' : "") + "</button></td>";
}
function locWinOpen(id) {
  LOCWIN.id = id; LOCWIN.files = null;
  locWinDraw(); locWinLoadFiles();
}
function locWinLoadFiles() {
  var id = LOCWIN.id; if (!id) return;
  api("location-files", { location_id: id }).then(function (f) { if (LOCWIN.id === id) { LOCWIN.files = f || []; locWinDraw(); } },
    function (e) { if (LOCWIN.id === id) { LOCWIN.files = []; LOCWIN.err = e.message; locWinDraw(); } });
}
function locWinClose() {
  var w = $("#locwin"); if (w) w.classList.remove("on");
  LOCWIN.id = null; LOCWIN.files = null;
  [].forEach.call(document.querySelectorAll("[data-locopen].on"), function (b) { b.classList.remove("on"); });
}
function locWinDraw() {
  var l = locRow(LOCWIN.id), w = $("#locwin");
  if (!w) { w = document.createElement("aside"); w.id = "locwin"; w.className = "locwin"; w.setAttribute("aria-label", "Pick/Drop location"); document.body.appendChild(w); }
  if (!l) { locWinClose(); return; }
  var a = document.activeElement;
  if (a && w.contains(a) && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName)) return;      // being typed in: redraw after
  var c = l.custom || {}, files = LOCWIN.files, pend = DINBOX.changes.filter(function (q) { return q.location_id === l.id; });
  var fld = function (label, key, val, kind) {
    var inp = kind === "select" ? '<select data-lwf="' + key + '"><option value=""></option><option' + (val === "Yes" ? " selected" : "") + ">Yes</option><option" + (val === "No" ? " selected" : "") + ">No</option></select>"
      : kind === "area" ? '<textarea data-lwf="' + key + '" rows="3">' + esc(val || "") + "</textarea>" : '<input data-lwf="' + key + '" value="' + esc(val || "") + '">';
    return '<label class="lw-f"><span>' + label + "</span>" + inp + "</label>";
  };
  w.innerHTML = '<div class="lw-top"><b>Pick/Drop Location</b><span style="flex:1"></span><button class="btn sm" data-lwclose>Close</button></div>' +
    '<div class="lw-body"><div class="lw-hd"><h3>' + esc(l.name) + "</h3><p>" + esc([l.address, [l.city, l.state].filter(Boolean).join(" ")].filter(Boolean).join(", ")) + "</p></div>" +
    (pend.length ? '<div class="lw-sec">' + pend.map(function (q) { return chgCardHtml(q, false); }).join("") + "</div>" : "") +
    '<div class="lw-sec">' + fld("Phone", "phone", l.phone) + fld("Dock Hours", "appointment_note", l.appointment_note) +
    fld("Appointment", "c_appointment", c.c_appointment, "select") + fld("Notes", "notes", l.notes, "area") + "</div>" +
    '<div class="lw-sec"><div class="lw-sh"><span class="lbl">Photos and documents' + (files ? " (" + files.length + ")" : "") + "</span></div>" +
    (files === null ? '<div class="lw-muted">Loading…</div>' : files.length ? '<div class="lf-grid">' + files.map(function (f) {
      return lfThumbHtml(f, '<button type="button" class="lf-del" data-lfdel="' + f.id + '" title="Delete" aria-label="Delete ' + esc(f.file_name || "") + '">×</button>');
    }).join("") + "</div>" : '<div class="lw-muted">None yet. Drivers see what you add here.</div>') +
    '<label class="lw-add">+ Upload Photos Or Documents<input type="file" multiple accept="image/*,application/pdf" data-lwup hidden></label></div></div>';
  w.classList.add("on");
  [].forEach.call(document.querySelectorAll("[data-locopen]"), function (b) { b.classList.toggle("on", b.getAttribute("data-locopen") === l.id); });
  lfFill(w);
}

/* ── Events ── */
document.addEventListener("click", function (e) {
  var t = e.target.closest("[data-chgok],[data-chgno],[data-lfview],[data-upno],[data-uploc],[data-upord],[data-locopen],[data-lwclose],[data-lfdel],#ib-attach-go,#ib-loc-go");
  if (!t) return;
  if (t.hasAttribute("data-lfview")) { e.preventDefault(); openViewer("location-file:" + t.getAttribute("data-lfview"), t.getAttribute("data-lfname")); return; }
  if (t.hasAttribute("data-chgok") || t.hasAttribute("data-chgno")) {
    var cid = t.getAttribute("data-chgok") || t.getAttribute("data-chgno");
    chgDecide(cid, t.hasAttribute("data-chgok"), t.closest("[data-chgcard]")); return;
  }
  var uid = t.getAttribute("data-upno") || t.getAttribute("data-uploc") || t.getAttribute("data-upord") || t.getAttribute("data-upid");
  var up = uid && DINBOX.uploads.concat(MSGW.list || []).filter(function (x) { return x.id === uid; })[0];
  if (t.hasAttribute("data-upno") && up) { upDone(up.id, { action: "dismiss" }, "Dismissed").catch(function (er) { toast(er.message, true); }); return; }
  if (t.hasAttribute("data-uploc") && up) { upLocModal(up); return; }
  if (t.hasAttribute("data-upord") && up) { upAttachModal(up); return; }
  if (t.id === "ib-attach-go" && up) {
    var lab = ($("#ib-ord") || {}).value || "", o = (DB.orders || []).filter(function (x) { return orderLabel(x) === lab || x.rexius_order_no === lab.trim() || x.broker_load_no === lab.trim(); })[0];
    if (!o) { toast("Pick an order from the list", true); return; }
    t.disabled = true;
    upDone(up.id, { action: "attach", order_id: o.id, doc_type: $("#ib-type").value }).then(closeModal, function (er) { t.disabled = false; toast(er.message, true); });
    return;
  }
  if (t.id === "ib-loc-go" && up) {
    var lv = ($("#ib-loc") || {}).value || "", loc = (DB.locations || []).filter(function (x) { return lv === x.name + " · " + [x.address, x.city].filter(Boolean).join(", ") || lv.trim() === x.name; })[0];
    if (!loc) { toast("Pick a location from the list", true); return; }
    t.disabled = true;
    upDone(up.id, { action: "location", location_id: loc.id }).then(function () { closeModal(); if (LOCWIN.id === loc.id) locWinLoadFiles(); }, function (er) { t.disabled = false; toast(er.message, true); });
    return;
  }
  if (t.hasAttribute("data-locopen")) {
    var lid = t.getAttribute("data-locopen");
    if (!(SEC === "database" && SUB === "pickdrop")) { SEC = "database"; SUB = "pickdrop"; SEL = null; ACT_OPEN = false; render(); }
    locWinOpen(lid);
    requestAnimationFrame(function () { var b = document.querySelector('[data-locopen="' + lid + '"]'); if (b && b.closest("tr")) b.closest("tr").scrollIntoView({ block: "center" }); });
    return;
  }
  if (t.hasAttribute("data-lwclose")) { locWinClose(); return; }
  if (t.hasAttribute("data-lfdel")) {
    var fid = t.getAttribute("data-lfdel"), f = (LOCWIN.files || []).filter(function (x) { return x.id === fid; })[0];
    if (!f) return;
    confirmModal("Delete " + (f.file_name || "this file") + " from " + ((locRow(LOCWIN.id) || {}).name || "this location") + "? Drivers won't see it any more. This can't be undone.", function () {
      closeModal();
      api("location-file/delete", { id: f.id, path: f.storage_path }).then(function () { toast("Deleted"); locWinLoadFiles(); }, function (er) { toast(er.message, true); });
    }, "Delete File");
  }
});
// Fields in the location window save when you leave them, through the same saves as the grid (so History and undo see them).
document.addEventListener("change", function (e) {
  var f = e.target.closest && e.target.closest("#locwin [data-lwf]");
  if (f && LOCWIN.id) {
    var key = f.getAttribute("data-lwf"), id = LOCWIN.id, v = f.value.trim();
    var p = key === "c_appointment" ? customValueSet("locations", id, "c_appointment", v) : gridCellSet("locations", id, key, v).then(function () { render(); });
    p.then(function () { toast("Saved"); }, function (er) { toast(er.message, true); });
    return;
  }
  var up = e.target.closest && e.target.closest("#locwin [data-lwup]");
  if (up && LOCWIN.id) {
    var id2 = LOCWIN.id, list = [].slice.call(up.files || []);
    if (!list.length) return;
    toast("Uploading " + list.length + (list.length > 1 ? " files…" : " file…"));
    list.reduce(function (chain, file) {
      return chain.then(function () { return api("location-file/add", { location_id: id2, blob: file, name: file.name, by: (LOCAL_AUTH.user && LOCAL_AUTH.user.username) || "Office" }); });
    }, Promise.resolve()).then(function () { toast("Uploaded. Drivers see it on this location."); if (LOCWIN.id === id2) locWinLoadFiles(); },
      function (er) { toast(er.message, true); if (LOCWIN.id === id2) locWinLoadFiles(); });
  }
});
document.addEventListener("keydown", function (e) {
  if (e.key !== "Escape" || !LOCWIN.id) return;
  if (document.querySelector("#modal.on,#viewer.on,#ctxmenu")) return;
  var a = document.activeElement; if (a && a.closest && a.closest("#locwin") && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName)) { a.blur(); return; }
  locWinClose();
});

/* ── Messages: everything drivers sent with Message Office, one conversation per driver ──────────────────────────────
   Opens from the driver activity panel (Messages, or Open Messages under "Needs your OK"). Left: drivers, newest first.
   Right: that driver's messages, oldest at the top like a chat. Opening a driver marks their new messages read.
   Each message: Attach To Order… and Save To Pick/Drop… (when it has photos or files, any time, more than once) and Delete. */
function msgKey(u) { return u.emp || u.driver_name || "?"; }
function msgThreads() {
  var by = {}, out = [];
  (MSGW.list || []).forEach(function (u) {
    var k = msgKey(u), t = by[k];
    if (!t) { t = by[k] = { key: k, emp: u.emp || "", name: u.driver_name || "", truck: u.truck || "", items: [], unread: 0 }; out.push(t); }
    t.items.push(u); if (u.status === "new" && u.sender !== "office") t.unread++;
    if (u.sender !== "office" || !t.name) { t.name = u.driver_name || t.name; t.truck = u.truck || t.truck; }
    t.last = u.created_at;
  });
  return out.sort(function (a, b) { return a.last < b.last ? 1 : a.last > b.last ? -1 : 0; });
}
function msgLoad() {
  if (MSGW.loading) return MSGW.loading;
  return (MSGW.loading = api("driver-messages").then(function (list) {
    var sig = (list || []).map(function (u) { return u.id + (u.status || "") + (u.seen_at || "") + (u.done_note || ""); }).join(",");
    MSGW.list = list || []; MSGW.err = "";
    if (sig !== MSGW.sig || !$("#msgwin .mw-thread")) { MSGW.sig = sig; msgDraw(); }
  }, function (e) { MSGW.err = e.message; msgDraw(); }).then(function () { MSGW.loading = null; }));
}
setInterval(function () { if (MSGW.open && !document.hidden) msgLoad(); }, 5000);
function msgOpen(key) {
  MSGW.open = true; ACT_OPEN = false; repaintSeen();
  if (key) MSGW.who = key;
  MSGW.toEnd = true;
  msgDraw(); msgLoad();
}
function msgClose() {
  var w = $("#msgwin"); if (w) w.classList.remove("on");
  MSGW.open = false;
}
// New messages in the open conversation are marked read (quietly: no toast, no reload).
function msgMarkRead(t) {
  var go = t.items.filter(function (u) { return u.status === "new" && u.sender !== "office" && !MSG_READING[u.id]; });
  go.forEach(function (u) { MSG_READING[u.id] = 1; u.status = "done"; });
  msgPopDrop(go.map(function (u) { return u.id; }));
  // One quiet call each, then one refresh at the end (not one per message).
  Promise.all(go.map(function (u) {
    return api("driver-upload/done", { id: u.id, action: "dismiss" }).catch(function () { /* stays new; tried again next time */ });
  })).then(function () {
    go.forEach(function (u) { delete MSG_READING[u.id]; });
    if (!go.length) return;
    DINBOX.uploads = DINBOX.uploads.filter(function (x) { return !go.some(function (g) { return g.id === x.id; }); }); DINBOX.sig = "";
    repaintSeen(); inboxLoad();
  });
}
function msgBubbleHtml(u, lastOffice) {
  if (u.sender === "office") {
    return '<div class="mw-msg me"><div class="mw-meta">' + esc(u.office_by || "Office") + " · " + esc(seenWhen(Date.parse(u.created_at))) + "</div>" +
      '<div class="mw-text">' + esc(u.note || "") + "</div>" +
      (u.id === lastOffice ? '<div class="mw-seen">' + (u.seen_at ? "Seen " + esc(seenWhen(Date.parse(u.seen_at))) : u.pending ? "Sending…" : "Sent") + "</div>" : "") +
      (u.pending ? "" : '<div class="ib-acts"><button class="btn sm bad" data-msgdel="' + u.id + '">Delete</button></div>') + "</div>";
  }
  var o = u.order_id ? order(u.order_id) : null, files = u.files || [];
  var meta = [esc(seenWhen(Date.parse(u.created_at)))].concat(o ? ["about <b>" + esc(orderNum(o)) + "</b>"] : []);
  return '<div class="mw-msg' + (u.status === "new" ? " new" : "") + '"><div class="mw-meta">' + meta.join(" · ") + "</div>" +
    (u.note ? '<div class="mw-text">' + esc(u.note) + "</div>" : "") +
    (files.length ? '<div class="lf-grid">' + files.map(function (f) { return lfThumbHtml(f); }).join("") + "</div>" : "") +
    (u.done_note && u.done_note !== "Dismissed" ? '<div class="mw-done">' + esc(u.done_note) + "</div>" : "") +
    '<div class="ib-acts">' + (files.length ? '<button class="btn sm" data-uploc="' + u.id + '">Save To Pick/Drop…</button><button class="btn sm" data-upord="' + u.id + '">Attach To Order…</button>' : "") +
    '<button class="btn sm bad" data-msgdel="' + u.id + '">Delete</button></div></div>';
}
function msgDraw() {
  if (!MSGW.open) return;
  var w = $("#msgwin");
  if (!w) { w = document.createElement("aside"); w.id = "msgwin"; w.className = "locwin msgwin"; w.setAttribute("aria-label", "Driver messages"); document.body.appendChild(w); }
  var threads = msgThreads(), t = threads.filter(function (x) { return x.key === MSGW.who; })[0] || threads[0] || null;
  if (t) MSGW.who = t.key;
  w.classList.add("on");
  if (MSGW.list === null || !threads.length) {
    w.innerHTML = '<div class="lw-top"><b>Messages</b><span style="flex:1"></span><button class="btn sm" data-msgclose>Close</button></div><div class="lw-body">' +
      (MSGW.list === null ? '<div class="lw-sec lw-muted">' + (MSGW.err ? esc(MSGW.err) : "Loading…") + "</div>" : emptyStateHtml("No messages yet.")) + "</div>";
    return;
  }
  if (!w.querySelector(".mw-body")) {
    w.innerHTML = '<div class="lw-top"><b>Messages</b><span style="flex:1"></span><button class="btn sm" data-msgclose>Close</button></div>' +
      '<div class="mw-body"><div class="mw-list"></div><div class="mw-pane"><div class="mw-thread"></div>' +
      '<div class="mw-compose"><textarea id="mw-reply" rows="2" maxlength="1000" placeholder="Message"></textarea><button class="btn pri" id="mw-send">Send</button></div></div></div>';
  }
  w.querySelector(".mw-list").innerHTML = threads.map(function (x) {
    var last = x.items[x.items.length - 1], n = (last.files || []).length;
    var prev = (last.sender === "office" ? "You: " : "") + (last.note || (n ? (n > 1 ? n + " attachments" : "1 attachment") : ""));
    return '<button class="mw-who' + (x === t ? " on" : "") + '" data-msgwho="' + esc(x.key) + '"><span class="mw-name"><b>' + esc(dFirst(x.name) || x.name || "Driver") + "</b>" +
      (x.truck ? ' <span class="trk">' + esc(x.truck) + "</span>" : "") + (x.unread ? '<span class="ib-n">' + x.unread + "</span>" : "") + "</span>" +
      '<span class="mw-prev">' + esc(prev) + '</span><span class="mw-when">' + esc(seenWhen(Date.parse(x.last))) + "</span></button>";
  }).join("");
  var th = w.querySelector(".mw-thread"), atEnd = MSGW.toEnd || th.scrollHeight - th.scrollTop - th.clientHeight < 40, top = th.scrollTop;
  MSGW.toEnd = false;
  var lastOffice = (t.items.filter(function (u) { return u.sender === "office"; }).slice(-1)[0] || {}).id;
  th.innerHTML = t.items.map(function (u) { return msgBubbleHtml(u, lastOffice); }).join("");
  th.scrollTop = atEnd ? th.scrollHeight : top;
  lfFill(w);
  if (t.unread) msgMarkRead(t);
}
// The office writes back. It shows at once ("Sending…"), then the refresh brings the saved copy.
function msgSend() {
  var box = $("#mw-reply"), note = box ? box.value.trim() : "", t = msgThreads().filter(function (x) { return x.key === MSGW.who; })[0];
  if (!note || !t) return;
  if (!t.emp) { toast("This driver has no employee number, so they can't get messages.", true); return; }
  var cid = "office-" + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  var by = String((LOCAL_AUTH.user && LOCAL_AUTH.user.username) || "Office").split("@")[0];      // who wrote it (shown on the dashboard only)
  var tmp = { id: cid, sender: "office", emp: t.emp, driver_name: t.name, truck: t.truck, note: note, office_by: by, created_at: new Date().toISOString(), pending: true };
  MSGW.list.push(tmp); box.value = ""; MSGW.toEnd = true; MSGW.sig = ""; msgDraw();
  api("driver-message/send", { emp: t.emp, driver_name: t.name, truck: t.truck, note: note, by: by, client_id: cid }).then(function () {
    MSGW.sig = ""; return msgLoad();
  }, function (er) {
    MSGW.list = MSGW.list.filter(function (x) { return x !== tmp; }); MSGW.sig = ""; msgDraw();
    var b2 = $("#mw-reply"); if (b2 && !b2.value) b2.value = note;
    toast(er.message, true);
  });
}
/* Pop-ups: a driver's new message shows in the corner like a text (name, truck, the message). Click it to open that conversation.
   Nothing pops for what was already there when the page opened. */
function msgPopNew() {
  var ids = DINBOX.uploads.map(function (u) { return u.id; });
  if (DINBOX.known === null) { DINBOX.known = {}; ids.forEach(function (id) { DINBOX.known[id] = 1; }); return; }
  DINBOX.uploads.filter(function (u) { return !DINBOX.known[u.id]; }).forEach(function (u) {
    DINBOX.known[u.id] = 1;
    var open = MSGW.open && MSGW.who === msgKey(u);
    if (!open) msgPop(u);
  });
  if (MSGW.open) msgLoad();
}
function msgPop(u) {
  var host = $("#msg-pops");
  if (!host) { host = document.createElement("div"); host.id = "msg-pops"; host.className = "msg-pops"; document.body.appendChild(host); }
  var n = (u.files || []).length, el = document.createElement("div");
  el.className = "msg-pop"; el.setAttribute("data-msgpop", u.id); el.setAttribute("data-msgkey", msgKey(u));
  el.innerHTML = '<button type="button" class="msg-pop-open"><b>' + esc(dFirst(u.driver_name || "") || "A driver") + "</b>" + (u.truck ? ' <span class="trk">' + esc(u.truck) + "</span>" : "") +
    "<span>" + esc(u.note || (n ? (n > 1 ? n + " attachments" : "1 attachment") : "Sent you a message")) + "</span></button>" +
    '<button type="button" class="msg-pop-x" aria-label="Close">×</button>';
  host.appendChild(el);
  while (host.children.length > 4) host.removeChild(host.firstChild);
}
function msgPopDrop(ids) {
  ids.forEach(function (id) { var el = document.querySelector('[data-msgpop="' + id + '"]'); if (el) el.remove(); });
}
function msgDelete(id) {
  var u = (MSGW.list || []).filter(function (x) { return x.id === id; })[0]; if (!u) return;
  var kept = /Attached|Saved/.test(u.done_note || "");          // its photos live on an order or a Pick/Drop site: leave the files
  var paths = kept ? [] : (u.files || []).map(function (f) { return f.path; });
  confirmModal("Delete this message from " + (dFirst(u.driver_name || "") || "the driver") + "?" + ((u.files || []).length ? kept ? " Its photos stay where you attached or saved them." : " Its photos are deleted too." : "") + " This can't be undone.", function () {
    closeModal();
    api("driver-upload/delete", { id: id, paths: paths }).then(function () {
      MSGW.list = MSGW.list.filter(function (x) { return x.id !== id; });
      DINBOX.uploads = DINBOX.uploads.filter(function (x) { return x.id !== id; }); DINBOX.sig = "";
      repaintSeen(); msgDraw(); toast("Deleted");
    }, function (er) { toast(er.message, true); });
  }, "Delete Message");
}
document.addEventListener("click", function (e) {
  if (e.target.closest("[data-msgopen]")) { msgOpen(); return; }
  var pop = e.target.closest("[data-msgpop]");
  if (pop) { var key = pop.getAttribute("data-msgkey"); pop.remove(); if (!e.target.closest(".msg-pop-x")) msgOpen(key); return; }
  if (!e.target.closest("#msgwin")) return;
  if (e.target.closest("#mw-send")) { msgSend(); return; }
  if (e.target.closest("[data-msgclose]")) { msgClose(); return; }
  var who = e.target.closest("[data-msgwho]");
  if (who) { if (MSGW.who !== who.getAttribute("data-msgwho")) { var rb = $("#mw-reply"); if (rb) rb.value = ""; } MSGW.who = who.getAttribute("data-msgwho"); MSGW.toEnd = true; msgDraw(); return; }
  var del = e.target.closest("[data-msgdel]");
  if (del) msgDelete(del.getAttribute("data-msgdel"));
});
document.addEventListener("keydown", function (e) {
  if (e.key === "Enter" && !e.shiftKey && e.target.id === "mw-reply") { e.preventDefault(); msgSend(); return; }     // Enter sends, Shift+Enter starts a new line
  if (e.key !== "Escape" || !MSGW.open || LOCWIN.id) return;
  if (document.querySelector("#modal.on,#viewer.on,#ctxmenu")) return;
  msgClose();
});
/* ── Custom sheet formulas ─────────────────────────────────────────────────
   A sheet cell that starts with "=" is a formula, like Google Sheets: =A2+B2, =SUM(B2:B10), =IF(C2>100,"High","OK").
   The cell keeps the formula (SHEETCELLS[sid]["r|c"].value); the grid shows the answer. Editing a cell shows the formula.
   References: A1, $A$1 (fixed), ranges A1:B5, whole columns A:A. Operators: + - * / ^ & = <> < > <= >= and ( ).
   Errors show as #REF!, #DIV/0!, #NAME?, #VALUE!, #CIRC! (a formula that reads itself) or #ERROR! (can't be read).
   Copying / filling a formula moves its plain references with it (A1 -> A2 one row down); $ references stay put. */

function sheetColIndex(letters) {
  var n = 0; letters = letters.toUpperCase();
  for (var i = 0; i < letters.length; i++) n = n * 26 + (letters.charCodeAt(i) - 64);
  return n - 1;
}
function sheetIsFormula(v) { return typeof v === "string" && v.length > 1 && v.charAt(0) === "="; }

function SheetErr(code) { this.code = code; }
function sheetErr(code) { return new SheetErr(code); }

/* Tokens: numbers, "strings", refs (A1 / $A$1 / A:A as part of a range), names (functions, TRUE/FALSE), operators. */
function sheetTokens(src) {
  var out = [], i = 0, m;
  var re = {
    space: /^\s+/,
    num: /^(\d+\.?\d*|\.\d+)(e[+-]?\d+)?%?/i,
    str: /^"((?:[^"]|"")*)"/,
    ref: /^\$?[A-Za-z]{1,3}\$?\d+/,
    col: /^\$?[A-Za-z]{1,3}(?=:)/,
    name: /^[A-Za-z_][A-Za-z0-9_.]*/,
    op: /^(<>|<=|>=|[-+*\/^&=<>(),:%])/
  };
  while (i < src.length) {
    var s = src.slice(i);
    if ((m = re.space.exec(s))) { i += m[0].length; continue; }
    if (/^#REF!/i.test(s)) { out.push({ t: "err", v: "#REF!" }); i += 5; continue; }   // left by a deleted row / column
    if ((m = re.num.exec(s))) {
      var nv = parseFloat(m[1] + (m[2] || ""));
      if (/%$/.test(m[0])) nv /= 100;
      out.push({ t: "num", v: nv }); i += m[0].length; continue;
    }
    if ((m = re.str.exec(s))) { out.push({ t: "str", v: m[1].replace(/""/g, '"') }); i += m[0].length; continue; }
    if ((m = re.ref.exec(s)) && !/^[A-Za-z0-9_(]/.test(s.slice(m[0].length))) { out.push({ t: "ref", v: m[0] }); i += m[0].length; continue; }
    if (out.length && out[out.length - 1].v === ":" && (m = /^\$?[A-Za-z]{1,3}(?![A-Za-z0-9_(])/.exec(s))) { out.push({ t: "col", v: m[0] }); i += m[0].length; continue; }
    if ((m = re.col.exec(s))) { out.push({ t: "col", v: m[0] }); i += m[0].length; continue; }
    if ((m = re.name.exec(s))) { out.push({ t: "name", v: m[0].toUpperCase() }); i += m[0].length; continue; }
    if ((m = re.op.exec(s))) { out.push({ t: "op", v: m[0] }); i += m[0].length; continue; }
    throw sheetErr("#ERROR!");
  }
  return out;
}

/* Parser → small tree. Precedence (low→high): comparison, &, + -, * /, ^, unary -, primary. */
function sheetParse(src) {
  var tk = sheetTokens(src), p = 0;
  function peek(v) { var t = tk[p]; return t && t.t === "op" && (v === undefined || t.v === v) ? t : null; }
  function eat(v) { if (!peek(v)) throw sheetErr("#ERROR!"); p++; }
  function cmp() {
    var l = cat();
    while (peek("=") || peek("<>") || peek("<") || peek(">") || peek("<=") || peek(">=")) { var o = tk[p++].v; l = { k: "bin", o: o, l: l, r: cat() }; }
    return l;
  }
  function cat() { var l = add(); while (peek("&")) { p++; l = { k: "bin", o: "&", l: l, r: add() }; } return l; }
  function add() { var l = mul(); while (peek("+") || peek("-")) { var o = tk[p++].v; l = { k: "bin", o: o, l: l, r: mul() }; } return l; }
  function mul() { var l = pow(); while (peek("*") || peek("/")) { var o = tk[p++].v; l = { k: "bin", o: o, l: l, r: pow() }; } return l; }
  function pow() { var l = una(); while (peek("^")) { p++; l = { k: "bin", o: "^", l: l, r: una() }; } return l; }
  function una() {
    if (peek("-")) { p++; return { k: "neg", e: una() }; }
    if (peek("+")) { p++; return una(); }
    return prim();
  }
  function refOrRange(first) {
    if (peek(":")) {
      p++; var t2 = tk[p++];
      if (!t2 || (t2.t !== "ref" && t2.t !== "col")) throw sheetErr("#ERROR!");
      return { k: "range", a: first, b: t2.v };
    }
    if (first.charAt(first.length - 1).match(/\d/)) return { k: "ref", v: first };
    throw sheetErr("#ERROR!");
  }
  function prim() {
    var t = tk[p++]; if (!t) throw sheetErr("#ERROR!");
    if (t.t === "err") return { k: "err", v: t.v };
    if (t.t === "num") return { k: "num", v: t.v };
    if (t.t === "str") return { k: "str", v: t.v };
    if (t.t === "ref" || t.t === "col") return refOrRange(t.v);
    if (t.t === "name") {
      if (peek("(")) {
        p++; var args = [];
        if (!peek(")")) { args.push(cmp()); while (peek(",")) { p++; args.push(cmp()); } }
        eat(")");
        return { k: "fn", n: t.v, a: args };
      }
      if (t.v === "TRUE" || t.v === "FALSE") return { k: "bool", v: t.v === "TRUE" };
      if (peek(":") && /^[A-Z]{1,3}$/.test(t.v)) return refOrRange(t.v);
      throw sheetErr("#NAME?");
    }
    if (t.t === "op" && t.v === "(") { var e = cmp(); eat(")"); return e; }
    throw sheetErr("#ERROR!");
  }
  var tree = cmp();
  if (p !== tk.length) throw sheetErr("#ERROR!");
  return tree;
}

function sheetRefRC(ref) {
  var m = /^\$?([A-Za-z]{1,3})\$?(\d+)$/.exec(ref); if (!m) throw sheetErr("#REF!");
  return { r: +m[2] - 1, c: sheetColIndex(m[1]) };
}
/* A typed value as the formula sees it: a number when it reads as one ($1,200.50 and 15% too), else text. */
function sheetScalar(v) {
  if (v == null || v === "") return null;
  if (typeof v === "number" || typeof v === "boolean") return v;
  var s = String(v).trim(), m = /^(-)?\$?\s*(-)?([\d,]*\.?\d+)(%)?$/.exec(s);
  if (m && (!/,/.test(m[3]) || /^\d{1,3}(,\d{3})*(\.\d+)?$/.test(m[3]))) {
    var n = parseFloat(m[3].replace(/,/g, "")); if (m[1] || m[2]) n = -n; if (m[4]) n /= 100; return n;
  }
  return s;
}
function sheetNum(v) {
  if (v instanceof SheetErr) throw v;
  if (v == null || v === "") return 0;
  if (typeof v === "boolean") return v ? 1 : 0;
  if (typeof v === "number") return v;
  var n = sheetScalar(v); if (typeof n === "number") return n;
  throw sheetErr("#VALUE!");
}
function sheetText(v) {
  if (v instanceof SheetErr) throw v;
  if (v == null) return "";
  if (typeof v === "boolean") return v ? "TRUE" : "FALSE";
  if (typeof v === "number") return sheetNumText(v);
  return String(v);
}
function sheetTruth(v) {
  if (v instanceof SheetErr) throw v;
  if (typeof v === "boolean") return v;
  if (v == null || v === "") return false;
  if (typeof v === "number") return v !== 0;
  var s = String(v).toUpperCase(); if (s === "TRUE") return true; if (s === "FALSE") return false;
  var n = sheetScalar(v); if (typeof n === "number") return n !== 0;
  throw sheetErr("#VALUE!");
}
function sheetNumText(n) {
  if (!isFinite(n)) return "#NUM!";
  var r = Math.round(n * 1e10) / 1e10;
  return String(Object.is(r, -0) ? 0 : r);
}
/* Every value inside the function's arguments, ranges flattened (blank cells kept as null). */
function sheetFlat(args, ctx) {
  var out = [];
  args.forEach(function (a) {
    var v = sheetEval(a, ctx);
    if (v && v.range) v.vals.forEach(function (x) { out.push({ v: x, cell: true }); });
    else out.push({ v: v, cell: false });
  });
  return out;
}
function sheetNums(args, ctx) {
  var out = [];
  sheetFlat(args, ctx).forEach(function (x) {
    if (x.v instanceof SheetErr) throw x.v;
    if (x.cell) { var s = sheetScalar(x.v); if (typeof s === "number") out.push(s); }   // text in a range is skipped, like Sheets
    else out.push(sheetNum(x.v));
  });
  return out;
}
/* COUNTIF / SUMIF criteria: 5, ">5", "<>0", "=Yes", "Ye*" (wildcards), or plain text. */
function sheetCrit(c) {
  if (c instanceof SheetErr) throw c;
  var s = c == null ? "" : String(c), m = /^(<>|<=|>=|=|<|>)(.*)$/.exec(s), op = m ? m[1] : "=", rhs = m ? m[2] : s;
  var rn = sheetScalar(rhs);
  return function (v) {
    var x = sheetScalar(v);
    if (typeof rn === "number" && typeof x === "number") {
      return op === "=" ? x === rn : op === "<>" ? x !== rn : op === "<" ? x < rn : op === ">" ? x > rn : op === "<=" ? x <= rn : x >= rn;
    }
    if (op !== "=" && op !== "<>") return false;
    var a = x == null ? "" : String(x).toLowerCase(), b = String(rhs).toLowerCase();
    var eq = /[*?]/.test(b) ? new RegExp("^" + b.replace(/[.+^${}()|[\]\\]/g, "\\$&").replace(/\*/g, ".*").replace(/\?/g, ".") + "$").test(a) : a === b;
    return op === "=" ? eq : !eq;
  };
}
var SHEET_FN = {
  SUM: function (a, c) { return sheetNums(a, c).reduce(function (s, n) { return s + n; }, 0); },
  AVERAGE: function (a, c) { var n = sheetNums(a, c); if (!n.length) throw sheetErr("#DIV/0!"); return n.reduce(function (s, x) { return s + x; }, 0) / n.length; },
  MIN: function (a, c) { var n = sheetNums(a, c); return n.length ? Math.min.apply(null, n) : 0; },
  MAX: function (a, c) { var n = sheetNums(a, c); return n.length ? Math.max.apply(null, n) : 0; },
  COUNT: function (a, c) { return sheetFlat(a, c).filter(function (x) { return typeof sheetScalar(x.v) === "number"; }).length; },
  COUNTA: function (a, c) { return sheetFlat(a, c).filter(function (x) { return x.v != null && x.v !== ""; }).length; },
  COUNTBLANK: function (a, c) { return sheetFlat(a, c).filter(function (x) { return x.v == null || x.v === ""; }).length; },
  ROUND: function (a, c) { var n = sheetNum(sheetEval(a[0], c)), d = a[1] ? sheetNum(sheetEval(a[1], c)) : 0, f = Math.pow(10, d); return Math.round(n * f) / f; },
  ROUNDUP: function (a, c) { var n = sheetNum(sheetEval(a[0], c)), d = a[1] ? sheetNum(sheetEval(a[1], c)) : 0, f = Math.pow(10, d); return (n < 0 ? -1 : 1) * Math.ceil(Math.abs(n) * f) / f; },
  ROUNDDOWN: function (a, c) { var n = sheetNum(sheetEval(a[0], c)), d = a[1] ? sheetNum(sheetEval(a[1], c)) : 0, f = Math.pow(10, d); return (n < 0 ? -1 : 1) * Math.floor(Math.abs(n) * f) / f; },
  ABS: function (a, c) { return Math.abs(sheetNum(sheetEval(a[0], c))); },
  IF: function (a, c) { return sheetTruth(sheetEval(a[0], c)) ? (a[1] ? sheetEval(a[1], c) : true) : (a[2] ? sheetEval(a[2], c) : false); },
  IFERROR: function (a, c) { try { var v = sheetEval(a[0], c); if (v instanceof SheetErr) throw v; return v; } catch (e) { if (e instanceof SheetErr) return a[1] ? sheetEval(a[1], c) : ""; throw e; } },
  AND: function (a, c) { return sheetFlat(a, c).every(function (x) { return sheetTruth(x.v); }); },
  OR: function (a, c) { return sheetFlat(a, c).some(function (x) { return sheetTruth(x.v); }); },
  NOT: function (a, c) { return !sheetTruth(sheetEval(a[0], c)); },
  CONCAT: function (a, c) { return sheetFlat(a, c).map(function (x) { return sheetText(x.v); }).join(""); },
  CONCATENATE: function (a, c) { return SHEET_FN.CONCAT(a, c); },
  LEN: function (a, c) { return sheetText(sheetEval(a[0], c)).length; },
  UPPER: function (a, c) { return sheetText(sheetEval(a[0], c)).toUpperCase(); },
  LOWER: function (a, c) { return sheetText(sheetEval(a[0], c)).toLowerCase(); },
  TRIM: function (a, c) { return sheetText(sheetEval(a[0], c)).replace(/\s+/g, " ").trim(); },
  LEFT: function (a, c) { return sheetText(sheetEval(a[0], c)).slice(0, a[1] ? sheetNum(sheetEval(a[1], c)) : 1); },
  RIGHT: function (a, c) { var s = sheetText(sheetEval(a[0], c)), n = a[1] ? sheetNum(sheetEval(a[1], c)) : 1; return n ? s.slice(-n) : ""; },
  TODAY: function () { var d = TODAY.split("-"); return +d[1] + "/" + +d[2] + "/" + d[0]; },
  COUNTIF: function (a, c) {
    var r = sheetEval(a[0], c), ok = sheetCrit(sheetEval(a[1], c)), vals = r && r.range ? r.vals : [r];
    return vals.filter(function (v) { return ok(v); }).length;
  },
  SUMIF: function (a, c) {
    var r = sheetEval(a[0], c), ok = sheetCrit(sheetEval(a[1], c)), vals = r && r.range ? r.vals : [r];
    var s = a[2] ? sheetEval(a[2], c) : r, sv = s && s.range ? s.vals : [s], t = 0;
    vals.forEach(function (v, i) { if (ok(v)) { var n = sheetScalar(sv[i]); if (typeof n === "number") t += n; } });
    return t;
  },
  VLOOKUP: function (a, c) {
    var key = sheetEval(a[0], c), r = sheetEval(a[1], c), col = sheetNum(sheetEval(a[2], c)), approx = a[3] ? sheetTruth(sheetEval(a[3], c)) : false;
    if (!r || !r.range || col < 1 || col > r.w) throw sheetErr("#REF!");
    var k = sheetScalar(key), best = -1;
    for (var i = 0; i < r.h; i++) {
      var v = sheetScalar(r.vals[i * r.w]);
      if (typeof k === "number" && typeof v === "number" ? v === k : String(v == null ? "" : v).toLowerCase() === String(k == null ? "" : k).toLowerCase()) return r.vals[i * r.w + col - 1];
      if (approx && typeof k === "number" && typeof v === "number" && v <= k) best = i;
    }
    if (approx && best >= 0) return r.vals[best * r.w + col - 1];
    throw sheetErr("#N/A");
  }
};
function sheetEval(n, ctx) {
  switch (n.k) {
    case "num": case "str": case "bool": return n.v;
    case "err": throw sheetErr(n.v);
    case "neg": return -sheetNum(sheetEval(n.e, ctx));
    case "ref": var rc = sheetRefRC(n.v); return ctx.get(rc.r, rc.c);
    case "range": return ctx.range(n.a, n.b);
    case "fn":
      var f = SHEET_FN[n.n]; if (!f) throw sheetErr("#NAME?");
      return f(n.a, ctx);
    case "bin":
      var l = sheetEval(n.l, ctx), r = sheetEval(n.r, ctx);
      if (l && l.range) l = l.vals[0]; if (r && r.range) r = r.vals[0];
      if (l instanceof SheetErr) throw l; if (r instanceof SheetErr) throw r;
      switch (n.o) {
        case "+": return sheetNum(l) + sheetNum(r);
        case "-": return sheetNum(l) - sheetNum(r);
        case "*": return sheetNum(l) * sheetNum(r);
        case "/": var d = sheetNum(r); if (d === 0) throw sheetErr("#DIV/0!"); return sheetNum(l) / d;
        case "^": return Math.pow(sheetNum(l), sheetNum(r));
        case "&": return sheetText(l) + sheetText(r);
      }
      var a = sheetScalar(l), b = sheetScalar(r), c;
      if (typeof a === "number" && typeof b === "number") c = a - b;
      else { var as = sheetText(a).toLowerCase(), bs = sheetText(b).toLowerCase(); c = as < bs ? -1 : as > bs ? 1 : 0; }
      return n.o === "=" ? c === 0 : n.o === "<>" ? c !== 0 : n.o === "<" ? c < 0 : n.o === ">" ? c > 0 : n.o === "<=" ? c <= 0 : c >= 0;
  }
  throw sheetErr("#ERROR!");
}

/* Work out every cell of one sheet: { "r|c": shown text }. Formulas can read other formulas; a loop is #CIRC!. */
var SHEET_PARSED = {};   // formula text -> tree (or SheetErr)
function sheetCompute(sid) {
  var sh = sheetById(sid), cells = SHEETCELLS[sid] || {}, done = {}, busy = {};
  var nRows = sh ? sh.n_rows : 0, nCols = sh ? sh.n_cols : 0;
  function raw(r, c) { var x = cells[r + "|" + c]; return x ? x.value : null; }
  function get(r, c) {
    if (r < 0 || c < 0) return sheetErr("#REF!");
    var k = r + "|" + c, v = raw(r, c);
    if (!sheetIsFormula(v)) return sheetScalar(v);
    if (k in done) return done[k];
    if (busy[k]) return sheetErr("#CIRC!");
    busy[k] = true;
    var out;
    try {
      var tree = SHEET_PARSED[v];
      if (tree === undefined) { try { tree = sheetParse(v.slice(1)); } catch (e) { tree = e instanceof SheetErr ? e : sheetErr("#ERROR!"); } SHEET_PARSED[v] = tree; }
      if (tree instanceof SheetErr) throw tree;
      out = sheetEval(tree, ctx);
      if (out && out.range) out = out.vals[0];
      if (out == null) out = 0;
    } catch (e) { out = e instanceof SheetErr ? e : sheetErr("#ERROR!"); }
    busy[k] = false; done[k] = out;
    return out;
  }
  function range(a, b) {
    var full = function (x) { return /^\$?[A-Za-z]{1,3}$/.test(x); };
    var ra = full(a) ? { r: 0, c: sheetColIndex(a.replace(/\$/g, "")) } : sheetRefRC(a);
    var rb = full(b) ? { r: nRows - 1, c: sheetColIndex(b.replace(/\$/g, "")) } : sheetRefRC(b);
    var r0 = Math.min(ra.r, rb.r), r1 = Math.max(ra.r, rb.r), c0 = Math.min(ra.c, rb.c), c1 = Math.max(ra.c, rb.c);
    if ((r1 - r0 + 1) * (c1 - c0 + 1) > 200000) throw sheetErr("#REF!");
    var vals = [];
    for (var r = r0; r <= r1; r++) for (var c = c0; c <= c1; c++) vals.push(get(r, c));
    return { range: true, vals: vals, h: r1 - r0 + 1, w: c1 - c0 + 1 };
  }
  var ctx = { get: get, range: range }, shown = {};
  Object.keys(cells).forEach(function (k) {
    var v = cells[k].value; if (!sheetIsFormula(v)) return;
    var rc = k.split("|"), out = get(+rc[0], +rc[1]);
    shown[k] = out instanceof SheetErr ? out.code : sheetText(out);
  });
  return shown;
}
var SHEET_ERRS = ["#REF!", "#DIV/0!", "#NAME?", "#VALUE!", "#CIRC!", "#ERROR!", "#N/A", "#NUM!"];
var SHEET_SHOWN = {};   // sid -> { "r|c": answer } for formula cells, refreshed on every repaint
function sheetShown(sid, r, c) {
  var sc = (SHEETCELLS[sid] || {})[r + "|" + c], v = sc ? sc.value : null;
  if (!sheetIsFormula(v)) return v == null ? "" : String(v);
  var m = SHEET_SHOWN[sid]; if (!m) m = SHEET_SHOWN[sid] = sheetCompute(sid);
  return m[r + "|" + c] != null ? m[r + "|" + c] : "";
}
/* Repaint every formula cell on screen (and the one that changed). */
function repaintSheetValues(sid) {
  SHEET_SHOWN[sid] = sheetCompute(sid);
  [].forEach.call(document.querySelectorAll('td[data-sheet="' + sid + '"]'), function (td) {
    if (td.classList.contains("editing")) return;
    var sc = (SHEETCELLS[sid] || {})[td.dataset.r + "|" + td.dataset.c], v = sc ? sc.value : null, cell = td.querySelector(".cell");
    if (!cell) return;
    var shown = sheetShown(sid, +td.dataset.r, +td.dataset.c), want = cellDisplayHtml(shown);
    td.classList.toggle("sheet-fx", sheetIsFormula(v));
    td.classList.toggle("sheet-err", sheetIsFormula(v) && SHEET_ERRS.indexOf(shown) >= 0);
    if (sheetIsFormula(v)) td.title = v; else td.removeAttribute("title");
    if (td.dataset.shown !== shown || cell.innerHTML !== want) { cell.innerHTML = want; td.dataset.shown = shown; }
  });
}
/* What a cell really holds (the formula, not its answer): what editing, copy, fill and undo work with. */
function cellRawValue(td) {
  if (td && td.dataset && td.dataset.sheet) {
    var sc = (SHEETCELLS[td.dataset.sheet] || {})[td.dataset.r + "|" + td.dataset.c];
    return sc && sc.value != null ? String(sc.value) : "";
  }
  var c = td && td.querySelector(".cell"); return c ? c.textContent : "";
}
/* Show a value in a grid cell: a sheet works out its formulas, every other grid shows the text. */
function showCellValue(td, val) {
  if (td && td.dataset && td.dataset.sheet) { repaintSheetValues(td.dataset.sheet); return; }
  var c = td && td.querySelector(".cell"); if (c) c.innerHTML = cellDisplayHtml(val == null ? "" : String(val));
}
/* Move a formula's plain references by dr rows / dc columns ($ parts stay). A reference pushed off the sheet becomes #REF!. */
function sheetShiftFormula(f, dr, dc) {
  if (!sheetIsFormula(f) || (!dr && !dc)) return f;
  var out = "", i = 0, s = f;
  while (i < s.length) {
    var ch = s.charAt(i);
    if (ch === '"') { var j = i + 1; while (j < s.length) { if (s.charAt(j) === '"') { if (s.charAt(j + 1) === '"') { j += 2; continue; } break; } j++; } out += s.slice(i, j + 1); i = j + 1; continue; }
    var m = /^(\$?)([A-Za-z]{1,3})(\$?)(\d+)/.exec(s.slice(i));
    var prev = i ? s.charAt(i - 1) : "";
    if (m && !/[A-Za-z0-9_.]/.test(prev) && !/^[A-Za-z0-9_(]/.test(s.slice(i + m[0].length))) {
      var c = sheetColIndex(m[2]) + (m[1] ? 0 : dc), r = +m[4] - 1 + (m[3] ? 0 : dr);
      out += c < 0 || r < 0 ? "#REF!" : m[1] + colLetter(c) + m[3] + (r + 1);
      i += m[0].length; continue;
    }
    var w = /^[A-Za-z_][A-Za-z0-9_.]*/.exec(s.slice(i));
    if (w) { out += w[0]; i += w[0].length; continue; }
    out += ch; i++;
  }
  return out;
}

/* ── Sheet layout: column widths, row heights, insert / delete rows and columns ─────────────
   Sizes live on the sheet (sheets.layout = {w: {col: px}, h: {row: px}}) and save when a drag ends.
   Drag a column letter's right edge or a row number's bottom edge; double-click the edge to fit the contents.
   Insert / delete (right-click a cell, letter or number) moves the cells on the server (api_sheet_shift) and
   fixes every formula that pointed past it, like Sheets (a reference to a deleted row becomes #REF!). */
var SHEET_COL_W = 96, SHEET_ROW_H = 26;
function sheetLayout(sh) { var l = (sh && sh.layout) || {}; return { w: l.w || {}, h: l.h || {} }; }
function sheetColW(sh, c) { var v = +sheetLayout(sh).w[c]; return v > 0 ? v : SHEET_COL_W; }
function sheetRowH(sh, r) { var v = +sheetLayout(sh).h[r]; return v > 0 ? v : 0; }
function sheetSaveLayout(sh, prev) {
  var next = JSON.parse(JSON.stringify(sh.layout || {}));
  return api("sheet", { id: sh.id, layout: next }).then(function () {
    histPush("resize sheet",
      function () { sh.layout = JSON.parse(JSON.stringify(prev)); render(); return api("sheet", { id: sh.id, layout: prev }); },
      function () { sh.layout = JSON.parse(JSON.stringify(next)); render(); return api("sheet", { id: sh.id, layout: next }); });
  }).catch(function (err) { toast(err.message, true); });
}
function sheetTableWidth(sh) { var w = 44 + 30; for (var c = 0; c < sh.n_cols; c++) w += sheetColW(sh, c); return w; }
var SHEET_RS = null;   // the drag in progress: { sh, axis, i, start, base, prev, el }
document.addEventListener("pointerdown", function (e) {
  var hd = e.target.closest && e.target.closest(".sheet-rs"); if (!hd) return;
  var sh = sheetById(hd.dataset.sid); if (!sh) return;
  e.preventDefault(); e.stopPropagation();
  var axis = hd.dataset.axis, i = +hd.dataset.i;
  var cur = axis === "w" ? sheetColW(sh, i) : (sheetRowH(sh, i) || hd.closest("tr").getBoundingClientRect().height / (ZOOM || 1));
  SHEET_RS = { sh: sh, axis: axis, i: i, start: axis === "w" ? e.clientX : e.clientY, base: cur, prev: JSON.parse(JSON.stringify(sh.layout || {})), moved: false };
  document.body.classList.add(axis === "w" ? "sheet-rs-col" : "sheet-rs-row");
}, true);
document.addEventListener("pointermove", function (e) {
  if (!SHEET_RS) return;
  var R = SHEET_RS, d = ((R.axis === "w" ? e.clientX : e.clientY) - R.start) / (ZOOM || 1);
  var v = Math.max(R.axis === "w" ? 24 : 18, Math.round(R.base + d));
  if (Math.abs(d) > 1) R.moved = true;
  var lay = R.sh.layout = R.sh.layout || {}; (lay[R.axis] = lay[R.axis] || {})[R.i] = v;
  var sid = R.sh.id;
  if (R.axis === "w") {
    var th = document.querySelector('th.sheet-colh[data-sid="' + sid + '"][data-c="' + R.i + '"]'); if (th) th.style.width = v + "px";
    var tb = th && th.closest("table"); if (tb) tb.style.width = sheetTableWidth(R.sh) + "px";
  } else {
    var tr = document.querySelector('td.sheet-rowh[data-sid="' + sid + '"][data-r="' + R.i + '"]'); tr = tr && tr.closest("tr"); if (tr) tr.style.height = v + "px";
  }
  if (typeof positionFillHandle === "function") positionFillHandle();
});
document.addEventListener("pointerup", function () {
  if (!SHEET_RS) return;
  var R = SHEET_RS; SHEET_RS = null;
  document.body.classList.remove("sheet-rs-col", "sheet-rs-row");
  if (R.moved) sheetSaveLayout(R.sh, R.prev);
});
/* Double-click an edge: fit the column to its widest text, or the row back to its natural height. */
document.addEventListener("dblclick", function (e) {
  var hd = e.target.closest && e.target.closest(".sheet-rs"); if (!hd) return;
  var sh = sheetById(hd.dataset.sid); if (!sh) return;
  e.preventDefault(); e.stopPropagation();
  var prev = JSON.parse(JSON.stringify(sh.layout || {})), lay = sh.layout = sh.layout || {}, i = +hd.dataset.i;
  if (hd.dataset.axis === "w") {
    var widest = 40;
    [].forEach.call(document.querySelectorAll('td[data-sheet="' + sh.id + '"][data-c="' + i + '"] .cell'), function (c) {
      if (!c.textContent) return;
      var probe = c.cloneNode(true); probe.style.cssText += ";position:absolute;visibility:hidden;width:auto;white-space:pre";
      c.parentNode.appendChild(probe); widest = Math.max(widest, Math.ceil(probe.getBoundingClientRect().width / (ZOOM || 1)) + 4); probe.remove();
    });
    (lay.w = lay.w || {})[i] = Math.min(widest, 600);
  } else if (lay.h) delete lay.h[i];
  render(); sheetSaveLayout(sh, prev);
}, true);

/* After rows / columns move, fix a formula: references at or past `at` move by `delta`; one pointing at a deleted
   row / column becomes #REF! (a range just shrinks). Fixed ($) references move too, the same as Sheets. */
function sheetAdjustRefs(f, axis, at, delta) {
  if (!sheetIsFormula(f)) return f;
  var re = /(\$?)([A-Za-z]{1,3})(\$?)(\d+)(?::(\$?)([A-Za-z]{1,3})(\$?)(\d+))?/g, out = "", last = 0, m;
  function inStr(pos) { var q = 0; for (var k = 0; k < pos; k++) if (f.charAt(k) === '"') q++; return q % 2 === 1; }
  function mv(n, isEnd, single) {   // n: 0-based index along the axis
    if (n < at) return n;
    if (delta < 0 && n === at) return single ? null : (isEnd ? n - 1 : n);
    return n + delta;
  }
  while ((m = re.exec(f))) {
    var pre = m.index ? f.charAt(m.index - 1) : "", post = f.charAt(m.index + m[0].length);
    if (/[A-Za-z0-9_.]/.test(pre) || /[A-Za-z0-9_(]/.test(post) || inStr(m.index)) continue;
    var single = !m[6], ends = [[m[1], m[2], m[3], m[4]]].concat(single ? [] : [[m[5], m[6], m[7], m[8]]]), parts = [], bad = false;
    ends.forEach(function (p, idx) {
      var c = sheetColIndex(p[1]), r = +p[3] - 1;
      if (axis === "row") { r = mv(r, idx === 1, single); if (r == null) bad = true; }
      else { c = mv(c, idx === 1, single); if (c == null) bad = true; }
      parts.push(p[0] + colLetter(Math.max(c, 0)) + p[2] + (Math.max(r, 0) + 1));
    });
    if (!single) {   // a range whose rows / columns were all deleted
      var a = parts[0].replace(/\$/g, ""), b = parts[1].replace(/\$/g, "");
      var ra = sheetRefRC(a), rb = sheetRefRC(b); if (ra.r > rb.r || ra.c > rb.c) bad = true;
    }
    out += f.slice(last, m.index) + (bad ? "#REF!" : parts.join(":")); last = m.index + m[0].length;
  }
  return out + f.slice(last);
}
/* Insert (delta 1, before `at`) or delete (delta -1, `at` itself) a row or column. One undo step. */
function sheetShift(sid, axis, at, delta) {
  var sh = sheetById(sid); if (!sh) return;
  var cells = SHEETCELLS[sid] || {}, before = JSON.parse(JSON.stringify(cells)), layoutBefore = JSON.parse(JSON.stringify(sh.layout || {}));
  function fixFormulas(ax, a, d) {
    var m = SHEETCELLS[sid] || {}, jobs = [];
    Object.keys(m).forEach(function (k) {
      var v = m[k].value, nv = sheetAdjustRefs(v, ax, a, d);
      if (nv !== v) { var rc = k.split("|"); sheetCellPut(sid, rc[0], rc[1], { value: nv, fmt: m[k].fmt }); jobs.push(api("sheet/cell", { sheet_id: sid, r: +rc[0], c: +rc[1], value: nv })); }
    });
    return Promise.all(jobs);
  }
  function run(ax, a, d) {
    return api("sheet/shift", { id: sid, axis: ax, at: a, delta: d }).then(reload).then(function () { return fixFormulas(ax, a, d); }).then(function () { render(); });
  }
  var lost = Object.keys(before).filter(function (k) { var rc = k.split("|"); return delta < 0 && +(axis === "row" ? rc[0] : rc[1]) === at; });
  run(axis, at, delta).then(function () {
    var what = (delta > 0 ? "insert " : "delete ") + (axis === "row" ? "row" : "column");
    histPush(what,
      function () {   // put it back exactly: shift back, then restore every cell that was there before (values, formulas, formats)
        return api("sheet/shift", { id: sid, axis: axis, at: at, delta: -delta }).then(function () {
          var jobs = [];
          Object.keys(before).forEach(function (k) {
            var rc = k.split("|"), b = before[k];
            jobs.push(api("sheet/cell", { sheet_id: sid, r: +rc[0], c: +rc[1], value: b.value == null ? "" : b.value, fmt: b.fmt || {}, replace: true }));
          });
          return Promise.all(jobs).then(function () { return api("sheet", { id: sid, layout: layoutBefore }); });
        }).then(reload).then(function () { render(); });
      },
      function () { return run(axis, at, delta); });
    if (lost.length) toast("Deleted. Undo (Cmd+Z) brings it back.");
  }).catch(function (err) { toast(err.message, true); });
}
/* Right-click menu for sheet cells, column letters and row numbers. */
function sheetMenuItems(sid, r, c) {
  var items = [];
  if (r != null) items.push(
    { label: "Insert row above", run: function () { sheetShift(sid, "row", r, 1); } },
    { label: "Insert row below", run: function () { sheetShift(sid, "row", r + 1, 1); } });
  if (c != null) items.push(
    { label: "Insert column left", run: function () { sheetShift(sid, "col", c, 1); } },
    { label: "Insert column right", run: function () { sheetShift(sid, "col", c + 1, 1); } });
  if (r != null) items.push({ label: "Delete row " + (r + 1), danger: true, run: function () { sheetShift(sid, "row", r, -1); } });
  if (c != null) items.push({ label: "Delete column " + colLetter(c), danger: true, run: function () { sheetShift(sid, "col", c, -1); } });
  return items;
}
document.addEventListener("contextmenu", function (e) {
  var t = e.target.closest && e.target.closest('td[data-sheet],th.sheet-colh[data-sid],td.sheet-rowh[data-sid]'); if (!t) return;
  e.preventDefault(); e.stopImmediatePropagation();
  var sid = t.dataset.sheet || t.dataset.sid, items = [];
  if (t.matches("td[data-sheet]")) {
    var inSel = selectionCells().indexOf(t) >= 0;
    if (!inSel) { if (typeof EDITING !== "undefined" && EDITING) commitEdit(); setSel([]); selectCell(t); }
    items.push({ label: "Copy", run: function () { copySelection(); } });
    if (VALCLIP) items.push({ label: "Paste", run: function () { pasteSelection(); } });
    items.push({ label: "Clear", run: function () { deleteSelection(); } });
    items = items.concat(sheetMenuItems(sid, +t.dataset.r, +t.dataset.c));
  } else if (t.matches("th")) items = sheetMenuItems(sid, null, +t.dataset.c);
  else items = sheetMenuItems(sid, +t.dataset.r, null);
  openMenu(e.clientX, e.clientY, items);
}, true);
})();
