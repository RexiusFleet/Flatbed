
/* ═══ 18-trackers ═══
   The three order trackers (Bag Orders, Internal Freight, External Orders) as spreadsheets (2026-12-15):
   - Column widths: drag a column heading's right edge; double-click that edge to fit the column to what is in it. Widths are
     kept on this computer (localStorage "trackerColW", { "int|notes": 300 }). Right-click a heading > Reset column widths.
   - Fill: the box you are in (or a picked cell) has the small square at its corner; drag it down or across and every box it
     covers takes that value. One Undo puts them back. (The square, the drag and its highlight are 10-select.js's fill handle.) */
var TCOLW = (function () { try { var o = JSON.parse(localStorage.getItem("trackerColW") || "{}"); return o && typeof o === "object" ? o : {}; } catch (e) { return {}; } })();
var TCOL_LIST = {};                   // grid -> the widths of its sortable columns, in order, noted while its headings are built
var TCOL_FIXED = [34, 44, 220];       // row number, Open, Status / Stage
function tcolW(grid, key, def) { var w = +TCOLW[grid + "|" + key]; return w >= 40 && w <= 900 ? Math.round(w) : def; }
function tcolSave() { try { localStorage.setItem("trackerColW", JSON.stringify(TCOLW)); } catch (e) { /* private mode */ } }
// The table's opening tag, once its headings are built (so its width is exactly the columns added up: dragging one column
// never squeezes or stretches the others).
function trackerTableOpen(grid, cls, ths) {
  // A <col> per column pins every width: sorting, the sort arrow or what is in the rows can never move a column.
  var ws = TCOL_FIXED.concat(TCOL_LIST[grid] || []), sum = ws.reduce(function (a, b) { return a + b; }, 0);
  return '<div class="grid-wrap tracker-scroll"><table class="data order-tracker' + (cls ? " " + cls : "") + '" data-tgrid="' + grid +
    '" style="width:' + sum + 'px"><colgroup>' + ws.map(function (w) { return '<col style="width:' + w + 'px">'; }).join("") +
    "</colgroup><thead><tr>" + ths + "</tr></thead><tbody>";
}
// Set one column's width on the page: its heading, its <col>, and the table (always its columns added up).
function tcolApply(th, w) {
  var table = th.closest("table"), cols = table.querySelectorAll("colgroup col"), col = cols[th.cellIndex], sum = 0;
  th.style.width = w + "px"; if (col) col.style.width = w + "px";
  [].forEach.call(cols, function (c) { sum += parseFloat(c.style.width) || 0; });
  if (sum) table.style.width = sum + "px";
}
// The heading a resize edge belongs to: its own, or (the edge on a heading's left side) the column before it.
function tcolEdgeTh(handle) {
  var th = handle && handle.closest("th");
  if (th && handle.classList.contains("prev")) th = th.previousElementSibling;
  return th && th.dataset.tcol ? th : null;
}
// How wide a column needs to be to show everything in it (the rows on screen and its heading).
function tcolFit(th) {
  var table = th.closest("table"), idx = [].indexOf.call(th.parentNode.children, th), cv = tcolFit.cv || (tcolFit.cv = document.createElement("canvas").getContext("2d"));
  var text = function (el, s) { var cs = getComputedStyle(el); cv.font = cs.fontWeight + " " + cs.fontSize + " " + cs.fontFamily; return cv.measureText(String(s || "")).width; };
  var lab = th.cloneNode(true); [].forEach.call(lab.querySelectorAll(".col-resize,.tsort-arrow"), function (x) { x.remove(); });
  var need = text(th, lab.textContent.toUpperCase()) * 1.12 + 34;
  [].forEach.call(table.querySelectorAll("tbody tr[data-roworder]"), function (tr) {
    var td = tr.children[idx]; if (!td) return;
    var w = 0, boxes = td.querySelectorAll("input:not([type=checkbox]):not([type=hidden]),select");
    [].forEach.call(boxes, function (c) {
      var s = c.tagName === "SELECT" ? ((c.options[c.selectedIndex] || {}).text || "") : (c.value || "");
      w += text(c, s) + (c.tagName === "SELECT" ? 40 : 20);
    });
    // anything beside the box (the batch tag, ELD / adj tags, the reset arrow), or a plain text cell
    [].forEach.call(td.querySelectorAll(".pill,button.btn,.flag,.fr-mark,input[type=checkbox]"), function (x) { w += x.offsetWidth + 6; });
    if (!boxes.length) { var cell = td.querySelector(".cell") || td; w = Math.max(w, text(cell, cell.textContent) + 18); }
    if (w > need) need = w;
  });
  return Math.max(48, Math.min(600, Math.ceil(need)));
}
function tcolSet(th, w) {
  var p = th.dataset.tcol;
  if (w === +th.dataset.tcoldef) delete TCOLW[p]; else TCOLW[p] = w;
  tcolSave();
  tcolApply(th, w);
  positionFillHandle();
}
document.addEventListener("pointerdown", function (e) {
  var handle = e.target.closest && e.target.closest(".col-resize"), th = tcolEdgeTh(handle); if (!th) return;
  e.preventDefault(); e.stopPropagation();
  var startX = e.clientX, startW = Math.round(th.getBoundingClientRect().width), w = startW;
  document.body.style.cursor = "col-resize"; th.classList.add("resizing");
  function mv(ev) {
    w = Math.max(48, Math.min(900, Math.round(startW + ev.clientX - startX)));
    tcolApply(th, w);   // grows the table, never the neighbours
  }
  function up() {
    document.removeEventListener("pointermove", mv); document.removeEventListener("pointerup", up); document.removeEventListener("pointercancel", up);
    document.body.style.cursor = ""; th.classList.remove("resizing");
    if (w !== startW) { if (w === +th.dataset.tcoldef) delete TCOLW[th.dataset.tcol]; else TCOLW[th.dataset.tcol] = w; tcolSave(); positionFillHandle(); }
  }
  document.addEventListener("pointermove", mv); document.addEventListener("pointerup", up); document.addEventListener("pointercancel", up);
}, true);
document.addEventListener("dblclick", function (e) {
  var handle = e.target.closest && e.target.closest(".col-resize"), th = tcolEdgeTh(handle); if (!th) return;
  e.preventDefault(); e.stopPropagation();
  tcolSet(th, tcolFit(th));
}, true);
document.addEventListener("contextmenu", function (e) {
  var th = e.target.closest && e.target.closest("th[data-tcol]"); if (!th) return;
  e.preventDefault();
  var grid = th.dataset.tcol.split("|")[0], table = th.closest("table");
  openMenu(e.clientX, e.clientY, [
    { label: "Fit this column", run: function () { tcolSet(th, tcolFit(th)); } },
    { label: "Fit every column", run: function () { [].forEach.call(table.querySelectorAll("th[data-tcol]"), function (x) { tcolSet(x, tcolFit(x)); }); } },
    { label: "Reset column widths", run: function () { Object.keys(TCOLW).forEach(function (k) { if (k.indexOf(grid + "|") === 0) delete TCOLW[k]; }); tcolSave(); render(); } }
  ]);
});

/* ── Fill: the square follows the box you are typing in ── */
function trackerFocusTd() {
  var a = document.activeElement, td = a && a.closest && a.closest("table.order-tracker tbody td");
  if (!td) return null;
  if (!td.dataset.tc) tagTrackerCells(td.closest("table"));
  return td.dataset.tc && !(trackerCtl(td) || {}).disabled ? td : null;
}
document.addEventListener("focusin", function (e) { if (e.target.closest && e.target.closest("table.order-tracker")) positionFillHandle(); });
document.addEventListener("focusout", function (e) { if (e.target.closest && e.target.closest("table.order-tracker")) setTimeout(positionFillHandle, 0); });
// The drag ended on these cells: each takes the source cell's value (the source too, so a value just typed there is saved).
function trackerFill(source, val, targets) {
  var cells = [source].concat(targets.filter(function (td) { return td !== source && td.dataset.tc; }));
  if (cells.length < 2) return;
  var keep = VALCLIP;
  VALCLIP = { h: 1, w: 1, grid: [[val]] };
  trackerBlur();
  try { trackerPaste({ h: cells.length, w: 1, grid: cells.map(function (td) { return [td]; }) }, false, "Fill"); }
  finally { VALCLIP = keep; }
}
