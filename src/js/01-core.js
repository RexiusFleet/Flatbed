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
/* Readable text color on a filled swatch/chip (D66): whichever of near-black
   or white has the higher WCAG contrast on the fill (the old brightness
   threshold put white on mid greens and oranges at under 4.5:1). */
function textOn(hex) {
  if (!hex || hex.charAt(0) !== "#" || hex.length < 7) return "";
  var fill = hex.slice(0, 7);
  if (/^#[0-9a-f]{8}$/i.test(hex)) {   // see-through fill: judge it over the page it sits on
    var a = parseInt(hex.slice(7, 9), 16) / 255, under = colorRgb(themeIsDark() ? "#16181A" : "#F0EDE6");
    fill = "#" + colorRgb(fill).map(function (v, i) {
      return Math.round(v * a + under[i] * (1 - a)).toString(16).padStart(2, "0");
    }).join("");
  }
  return contrastRatio(fill, "#1a1a1a") >= contrastRatio(fill, "#ffffff") ? "#1a1a1a" : "#ffffff";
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
/* Load chip size defaults went up to 120 high and 200 wide (2026-12-10). A computer that only ever had the old defaults saved (96 / 150,
   e.g. after Reset) moves to the new ones once; a size someone picked themselves stays. */
function sizePref(key, oldDefault) {
  var v = localStorage.getItem(key);
  if (v === oldDefault && !localStorage.getItem("pref_sizeDefaults2")) { localStorage.removeItem(key); v = null; }
  return v;
}
// The column default went from 200 to 220 (2026-12-31): APPT, ANYTIME and NO FORKLIFT fit on one row. A computer with the old 200 saved by Reset moves up once.
function colPref() {
  var v = sizePref("pref_colWidth", "150");
  if (v === "200" && !localStorage.getItem("pref_sizeDefaults3")) { localStorage.removeItem("pref_colWidth"); v = null; }
  return v;
}
try { if (!localStorage.getItem("pref_sizeDefaults3")) setTimeout(function () { localStorage.setItem("pref_sizeDefaults3", "1"); }, 0); } catch (e) { /* not saved on this device */ }
try { if (!localStorage.getItem("pref_sizeDefaults2")) setTimeout(function () { localStorage.setItem("pref_sizeDefaults2", "1"); }, 0); } catch (e) { /* not saved on this device */ }
var PREFS = {
  theme: localStorage.getItem("pref_theme") || "light",
  accent: localStorage.getItem("pref_accent") || DEFAULT_ACCENT,
  font: localStorage.getItem("pref_font") || "",
  monoFont: localStorage.getItem("pref_monoFont") || "",
  rowHeight: clampInt(sizePref("pref_rowHeight", "96"), 56, 160, 120),
  colWidth: clampInt(colPref(), 100, 320, 220)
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
/* Dark theme: the accent is used as text (links, the active tab, the
   Scheduler title) on dark panels, where a deep color like Forest green is
   under 4.5:1. Raise its lightness (same hue and saturation) until it reads
   on --panel-2 and on its own soft tint; --brand-ink is then worked out for
   the lifted color. Light theme keeps the exact color picked. */
var DARK_PANEL_2 = "#25282B";
function hexToHsl(hex) {
  var c = colorRgb(hex).map(function (v) { return v / 255; });
  var mx = Math.max(c[0], c[1], c[2]), mn = Math.min(c[0], c[1], c[2]), l = (mx + mn) / 2, h = 0, s = 0, d = mx - mn;
  if (d) {
    s = l > .5 ? d / (2 - mx - mn) : d / (mx + mn);
    h = mx === c[0] ? (c[1] - c[2]) / d + (c[1] < c[2] ? 6 : 0) : mx === c[1] ? (c[2] - c[0]) / d + 2 : (c[0] - c[1]) / d + 4;
    h /= 6;
  }
  return [h, s, l];
}
function hslToHex(h, s, l) {
  function f(n) {
    var k = (n + h * 12) % 12, a = s * Math.min(l, 1 - l);
    return Math.round(255 * (l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1)))).toString(16).padStart(2, "0");
  }
  return "#" + f(0) + f(8) + f(4);
}
function accentForDark(hex) {
  var v = normalizeHex(hex); if (!v) return hex;
  var hsl = hexToHsl(v), c = v, soft;
  for (var l = hsl[2]; l <= 1; l += .01) {
    c = hslToHex(hsl[0], hsl[1], Math.min(l, 1));
    soft = colorRgb(c).map(function (x, i) { return Math.round(x * .14 + colorRgb(DARK_PANEL_2)[i] * .86); });
    soft = "#" + soft.map(function (x) { return x.toString(16).padStart(2, "0"); }).join("");
    if (contrastRatio(c, DARK_PANEL_2) >= 4.6 && contrastRatio(c, soft) >= 4.5) break;
  }
  return c;
}
var DARK_QUERY = window.matchMedia ? window.matchMedia("(prefers-color-scheme: dark)") : null;
function themeIsDark() {
  return PREFS.theme === "dark" || (PREFS.theme !== "light" && !!(DARK_QUERY && DARK_QUERY.matches));
}
function applyPrefs() {
  var root = document.documentElement;
  if (PREFS.theme === "light" || PREFS.theme === "dark") root.setAttribute("data-theme", PREFS.theme);
  else root.removeAttribute("data-theme");
  if (PREFS.accent) {
    var brand = themeIsDark() ? accentForDark(PREFS.accent) : PREFS.accent;
    root.style.setProperty("--brand", brand);
    root.style.setProperty("--brand-soft", hexToSoft(brand));
    root.style.setProperty("--brand-ink", accentInk(brand));
  } else { root.style.removeProperty("--brand"); root.style.removeProperty("--brand-soft"); }
  /* The phone's top bar (home-screen web app, Safari's toolbar tint) matches the header: --panel of the theme in use. */
  var tc = document.querySelector('meta[name="theme-color"]');
  if (tc) tc.setAttribute("content", themeIsDark() ? "#1D2022" : "#FAF8F4");
  if (PREFS.font) root.style.setProperty("--font", PREFS.font);
  else root.style.removeProperty("--font");
  if (PREFS.monoFont) root.style.setProperty("--mono", PREFS.monoFont);
  else root.style.removeProperty("--mono");
  root.style.setProperty("--row-h", PREFS.rowHeight + "px");
  root.style.setProperty("--col-w", PREFS.colWidth + "px");
}
function setPref(k, v) { PREFS[k] = v; localStorage.setItem("pref_" + k, v); applyPrefs(); }
/* "System" theme: follow the device switching light / dark while the app is open. */
if (DARK_QUERY) {
  var onSchemeChange = function () { if (PREFS.theme !== "light" && PREFS.theme !== "dark") applyPrefs(); };
  if (DARK_QUERY.addEventListener) DARK_QUERY.addEventListener("change", onSchemeChange);
  else if (DARK_QUERY.addListener) DARK_QUERY.addListener(onSchemeChange);
}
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
  shop: '<svg width="15" height="15" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round"><path d="M10.2 2.6a3 3 0 0 0-3.9 3.9L2.6 10.2a1.3 1.3 0 0 0 1.9 1.9l3.7-3.7a3 3 0 0 0 3.9-3.9L10.4 6.2 9.1 5.6 8.5 4.3z"/></svg>',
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
    if (s.k === "motive" || s.k === "shop") {
      html += '<button class="nm-dbentry' + (SEC === s.k ? " on" : "") + '" data-navto="' + s.k + "|" + s.k + '">' + navSecIcon(s.k) + "<span>" + esc(s.t) + "</span></button>";
      return;
    }
    var body = navSectionSubsHtml(s.k, false);
    if (!body) return;
    html += '<div class="nm-sec" data-navhd="' + s.k + '">' + navSecIcon(s.k) + esc(s.t) + "</div>" + body;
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
    if (s.k === "motive" || s.k === "shop") {
      html += '<button class="nm-cicon nm-dbentry' + (SEC === s.k ? " on" : "") + '" data-navto="' + s.k + "|" + s.k + '" title="' + esc(s.t) + '">' + navSecIcon(s.k) + "</button>";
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
function navGo(secKey, subKey) { SEC = secKey; SUB = subKey; SEL = null; MOBILE_NAV_OPEN = false; render(); }
/* Right-click (or press and hold) anything on the left side, narrow or wide: a menu of that tab's pages, so one is a click away
   without opening the section first. Database lists its tabs, the gear its two pages; the profile button opens its own menu. */
document.addEventListener("contextmenu", function (e) {
  var el = e.target.closest && e.target.closest("#sidenav [data-navto],#sidenav [data-navsec],#sidenav [data-navhd],#sidenav #profile-btn"); if (!el) return;
  e.preventDefault();
  if (el.id === "profile-btn") { closeCtxMenu(); if (!document.querySelector("#profile-menu")) openProfileMenu(); return; }
  var sec = el.dataset.navsec || el.dataset.navhd || el.dataset.navto.split("|")[0], counts = sec === "orders" ? navUnplacedCounts() : null;
  var items = subsOf(sec).map(function (sub) {
    return { label: sub.t, on: SEC === sec && SUB === sub.k, count: counts ? navOrderCountFor(sub.k, counts) : 0, run: function () { navGo(sec, sub.k); } };
  });
  if (!items.length) return;
  closeProfileMenu();
  var narrow = document.body.classList.contains("nav-collapsed"), box = (el.closest(".nm-crow") || el).getBoundingClientRect();
  openMenu(narrow ? $("#sidenav").getBoundingClientRect().right + 4 : e.clientX, narrow ? box.top : e.clientY, items);
});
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
  if (e.altKey || e.ctrlKey || e.metaKey || (e.shiftKey && !allowShift) || EDITING || DRAWER_OID || MOT.who || MOBILE_NAV_OPEN) return false;
  var combo = comboFromEvent(e);
  if (Object.keys(KEYMAP).some(function (id) { return KEYMAP[id] === combo; })) return false;
  if (SEL || (typeof SELSET !== "undefined" && SELSET.length)) return false;
  if (Object.keys(ROWSEL).some(function (grid) { return (ROWSEL[grid] || []).length; })) return false;
  var active = document.activeElement;
  if (active && (/^(INPUT|TEXTAREA|SELECT)$/.test(active.tagName) || active.isContentEditable)) return false;
  // Just left a box or dropdown (Enter / Esc / a redraw): an arrow press then was meant for that box, not to switch pages.
  if (Date.now() - FIELD_LEFT_AT < 2000) return false;
  if (document.querySelector("#modal.on,#viewer.on,#profile-menu,#palette,#ctxmenu,#rdx-add,#mot-cal,#sgn-pop,.act-pop,#nn-pop")) return false;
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
