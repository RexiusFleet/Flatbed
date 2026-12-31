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
  setSel(cells);
  th.classList.add("colsel"); COLSEL = key;
}
/* Selectable cells inside a grid: scheduler/Current-Week (td[data-key]) and the
   Database grids (td[data-field]) — so selection works app-wide (D68). */
function gridSelCells(wrap) {
  if (wrap) tagTrackerCells(wrap);
  return wrap ? [].slice.call(wrap.querySelectorAll("td[data-key],td[data-field],td[data-tc]")) : [];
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
      if (!e.target.closest(".chip,.dropchip")) e.preventDefault();   // a chip (or a Load / Deliver half) keeps its own drag
      MARQ = { x0: e.clientX, y0: e.clientY, sx0: awrap.scrollLeft, sy0: awrap.scrollTop, wrap: awrap, moved: false, lastX: e.clientX, lastY: e.clientY,
               add: base.slice(), scrollTimer: setInterval(marqueeAutoScrollTick, 16) };
      if (e.target.closest(".chip,.dropchip")) { clearInterval(MARQ.scrollTimer); MARQ = null; }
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
  // An order tracker cell (its box stays a normal box): a click goes into the box as always, Shift+click picks a block from
  // the last cell clicked, and a drag that leaves the cell picks a block (see trackerDragGo).
  var ttd = e.target.closest("td[data-tc]"), twrap = ttd && e.target.closest(".grid-wrap");
  if (ttd && twrap && !e.target.closest("button,a,[data-rowsel]")) {
    if (e.shiftKey && SEL_ANCHOR && twrap.contains(SEL_ANCHOR) && SEL_ANCHOR !== ttd) {
      e.preventDefault(); trackerBlur();
      setSel(rectTds(twrap, SEL_ANCHOR, ttd)); MARQ = null; return;
    }
    clearMulti(); SEL_ANCHOR = ttd;
    MARQ = { x0: e.clientX, y0: e.clientY, sx0: twrap.scrollLeft, sy0: twrap.scrollTop, wrap: twrap, moved: false, lastX: e.clientX, lastY: e.clientY,
             fromBox: ttd, scrollTimer: setInterval(marqueeAutoScrollTick, 16) };
    return;
  }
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
    if (SELSET.length) setSel([]);                   // the last block goes at once; the new outline grows out of this cell
    SEL_ANCHOR = td;
    selectCell(td);
  }
  if (e.target.closest("[data-half]")) { MARQ = null; return; }   // a Load / Deliver half: the cell is picked as always, and the half keeps its own drag
  e.preventDefault();                                // stops native text-select / drag
  MARQ = { x0: e.clientX, y0: e.clientY, sx0: wrap.scrollLeft, sy0: wrap.scrollTop, wrap: wrap, moved: false, lastX: e.clientX, lastY: e.clientY,
           scrollTimer: setInterval(marqueeAutoScrollTick, 16) };
}
function selMove(e) {
  if (!MARQ) return;
  MARQ.lastX = e.clientX; MARQ.lastY = e.clientY;
  if (!MARQ.moved && Math.abs(e.clientX - MARQ.x0) + Math.abs(e.clientY - MARQ.y0) < 4) return;
  if (MARQ.fromBox && !MARQ.moved) {   // started in a tracker box: selecting text inside it stays text, leaving the cell picks cells
    var over = document.elementFromPoint(e.clientX, e.clientY), otd = over && over.closest ? over.closest("td[data-tc]") : null;
    if (!otd || otd === MARQ.fromBox) return;
    trackerBlur();
  }
  MARQ.moved = true; e.preventDefault();
  var an = marqAnchor();
  setSel(marqCells(an));
}
/* ── The selection's outline (2026-12-29) ── One thin square-cornered outline with a light tint around the whole selection, not a box on
   every cell. It is a single element inside the grid (so it scrolls with it), and it glides to its new size as a drag grows. A selection
   that isn't a full rectangle (cells added with Cmd / Ctrl) can't be one box: those cells draw their own outer edges instead (td.se). */
var SELRING = null, SELRING_AT = "", SELEDGE = [], SELRING_RO = null;
function selRingHide() { if (SELRING) { SELRING.remove(); SELRING = null; } SELRING_AT = ""; if (SELRING_RO) { SELRING_RO.disconnect(); SELRING_RO = null; } }
function selRingPaint(glide) {
  SELEDGE.forEach(function (td) { td.classList.remove("se", "se-t", "se-r", "se-b", "se-l"); }); SELEDGE = [];
  var cells = SELSET.filter(function (td) { return td.isConnected; }).map(function (td) { return { td: td, r: td.getBoundingClientRect() }; }).filter(function (c) { return c.r.width > 0; });
  var wrap = cells.length ? cells[0].td.closest(".grid-wrap") : null;
  if (!cells.length) { selRingHide(); return; }
  var cols = {}, rows = {}, at = {};
  cells.forEach(function (c) { c.x = Math.round(c.r.left); c.y = Math.round(c.r.top); cols[c.x] = rows[c.y] = 1; at[c.x + "|" + c.y] = 1; });
  if (!wrap || Object.keys(cols).length * Object.keys(rows).length !== cells.length) {
    selRingHide();
    var edge = {};   // where each picked cell ends, so a neighbour that starts there (give or take a pixel) is found
    cells.forEach(function (c) { for (var d = -1; d <= 1; d++) { edge["r" + (Math.round(c.r.right) + d) + "|" + c.y] = 1; edge["b" + c.x + "|" + (Math.round(c.r.bottom) + d)] = 1;
      edge["l" + (c.x + d) + "|" + c.y] = 1; edge["t" + c.x + "|" + (c.y + d)] = 1; } });
    cells.forEach(function (c) {
      c.td.classList.add("se");
      if (!edge["b" + c.x + "|" + c.y]) c.td.classList.add("se-t");
      if (!edge["t" + c.x + "|" + Math.round(c.r.bottom)]) c.td.classList.add("se-b");
      if (!edge["r" + c.x + "|" + c.y]) c.td.classList.add("se-l");
      if (!edge["l" + Math.round(c.r.right) + "|" + c.y]) c.td.classList.add("se-r");
      SELEDGE.push(c.td);
    });
    return;
  }
  var fresh = !SELRING || SELRING.parentNode !== wrap;
  if (fresh) {
    selRingHide();
    SELRING = document.createElement("div"); SELRING.className = "selring"; SELRING.innerHTML = "<div></div>";
    wrap.appendChild(SELRING);
    if (typeof ResizeObserver === "function" && cells[0].td.closest("table")) {   // rows or columns changed size under it: follow at once, no glide
      SELRING_RO = new ResizeObserver(function () { selRingPaint(false); }); SELRING_RO.observe(cells[0].td.closest("table"));
    }
  }
  // A pinned column in the selection: the outline goes above it and is measured again on scroll. Otherwise it slides under the pinned columns.
  SELRING.classList.toggle("pin", cells.some(function (c) { return getComputedStyle(c.td).position === "sticky"; }));
  // The holder sits at the grid's own corner, 100px wide: its place and size on screen give the scroll and the zoom.
  var o = SELRING.getBoundingClientRect(), z = o.width / 100 || 1, ring = SELRING.firstChild;
  function put(l, t, r, b, ease) {
    var css = "left:" + (l - o.left) / z + "px;top:" + (t - o.top) / z + "px;width:" + (r - l) / z + "px;height:" + (b - t) / z + "px";
    if (css === SELRING_AT) return;
    SELRING_AT = css; ring.className = ease ? "glide" : ""; ring.style.cssText = css;
  }
  var a = glide && fresh && cells.filter(function (c) { return c.td === SEL_ANCHOR; })[0];
  if (a) { put(a.r.left, a.r.top, a.r.right, a.r.bottom, false); void ring.offsetWidth; }   // it grows out of the cell the drag started in
  put(cells.reduce(function (m, c) { return Math.min(m, c.r.left); }, Infinity), cells.reduce(function (m, c) { return Math.min(m, c.r.top); }, Infinity),
    cells.reduce(function (m, c) { return Math.max(m, c.r.right); }, -Infinity), cells.reduce(function (m, c) { return Math.max(m, c.r.bottom); }, -Infinity), glide && (!fresh || !!a));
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
    setSel(marqCells(a));
  }
}
function endMarquee() {
  if (!MARQ) return;
  clearInterval(MARQ.scrollTimer);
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
  var ft = typeof trackerFocusTd === "function" ? trackerFocusTd() : null; if (ft) return ft;   // an order tracker: the box you are in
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
  FILL = { source: td, wrap: wrap, targets: [], lastX: e.clientX, lastY: e.clientY, val: td.dataset.tc ? trackerCellValue(td) : null,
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
  // Which way: how far the pointer is past the cell's own edges, not from its middle (a wide cell's square sits far from its
  // middle, so a short drag straight down used to read as "across" and fill nothing).
  var dx = Math.max(r.left - x, x - r.right, 0), dy = Math.max(r.top - y, y - r.bottom, 0);
  if (!dx && !dy) { paintFillTargets([]); return; }   // still inside the cell itself
  var vertical = dy >= dx;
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
  var source = FILL.source, targets = FILL.targets.slice(), tval = FILL.val;
  targets.forEach(function (td) { td.classList.remove("fill-target"); });
  FILL = null;
  if (!targets.length) return;
  if (source.dataset.tc) { trackerFill(source, tval, targets); return; }   // an order tracker cell (18-trackers.js)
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
document.addEventListener("scroll", function () { if (SELRING && SELRING.classList.contains("pin")) selRingPaint(false); }, true);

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
/* 2026-12-08: any selection, one cell or a block, on any grid (custom sheets, Database grids, the Scheduler): grab its outer
   edge and drop it somewhere else. Values, formulas and formatting move together; Scheduler loads move too (moveLoad), and
   a drop onto a load that isn't part of the move is refused. One undo step puts everything back. */
var NOTEDRAG = null;   // the move in progress
var NOTE_BORDER_PX = 7;
/* What kind of cell this is, as a saved address that survives a redraw (null: not something that moves, e.g. a dropdown). */
function moveDesc(td) {
  if (!td || !td.dataset) return null;
  if (td.dataset.sheet) return { kind: "sheet", sid: td.dataset.sheet, r: +td.dataset.r, c: +td.dataset.c, id: "s|" + td.dataset.sheet + "|" + td.dataset.r + "|" + td.dataset.c };
  if (td.dataset.field) {
    if (!td.querySelector(".cell") || td.querySelector("input,select,textarea:not(.cell-input)")) return null;
    var k = td.dataset.table === "records" ? "records" : "grid";
    return { kind: k, table: td.dataset.table, rid: td.dataset.id, field: td.dataset.field, id: "g|" + td.dataset.table + "|" + td.dataset.id + "|" + td.dataset.field };
  }
  if (td.dataset.key && td.dataset.key.split("|").length === 3) return { kind: "sched", key: td.dataset.key, id: "k|" + td.dataset.key };
  return null;
}
function moveSnap(d) {
  if (d.kind === "sheet") { var sc = (SHEETCELLS[d.sid] || {})[d.r + "|" + d.c]; return { value: sc && sc.value != null ? String(sc.value) : "", fmt: JSON.parse(JSON.stringify((sc && sc.fmt) || {})) }; }
  if (d.kind === "grid" || d.kind === "records") {
    var td = document.querySelector('#main td[data-table="' + d.table + '"][data-id="' + d.rid + '"][data-field="' + CSS.escape(d.field) + '"]');
    return { value: td ? cellRawValue(td) : "", fmt: d.kind === "grid" ? JSON.parse(JSON.stringify(gridFmtOf(d.table, d.rid, d.field))) : {} };
  }
  var cv = CELLS[d.key] || {};
  return { oid: cv.oid || null, value: cv.oid ? "" : (cv.text || ""), fmt: cv.oid ? {} : JSON.parse(JSON.stringify(cv.fmt || {})) };
}
function snapEmpty(x) { return !x.oid && !(x.value && String(x.value).trim()) && !Object.keys(x.fmt || {}).length; }
/* Write one cell's text and look (never a load: loads go through moveLoad). Shows at once, saves behind. */
function moveWrite(d, x) {
  if (d.kind === "sheet") {
    sheetCellPut(d.sid, d.r, d.c, { value: x.value, fmt: x.fmt });
    repaintSheetCell(d.sid, d.r, d.c); repaintSheetValues(d.sid);
    return api("sheet/cell", { sheet_id: d.sid, r: d.r, c: d.c, value: x.value || "", fmt: x.fmt || {}, replace: true });
  }
  if (d.kind === "grid" || d.kind === "records") {
    var td = document.querySelector('#main td[data-table="' + d.table + '"][data-id="' + d.rid + '"][data-field="' + CSS.escape(d.field) + '"]');
    var p1 = (td ? cellRawValue(td) : "") === (x.value || "") ? Promise.resolve() : gridCellSet(d.table, d.rid, d.field, x.value || "").then(function () { if (td) showCellValue(td, x.value || ""); });
    if (d.kind !== "grid") return p1;
    var had = gridFmtOf(d.table, d.rid, d.field);
    if (!Object.keys(had).length && !Object.keys(x.fmt || {}).length) return p1;
    return p1.then(function () { return fmtSetFull({ kind: "grid", table: d.table, id: d.rid, field: d.field }, x.fmt || {}); });
  }
  var cur = CELLS[d.key] || {};
  if (cur.oid) return Promise.resolve();   // never write a note over (or clear) a placed load
  var saved = (cur.text || "") === (x.value || "") ? Promise.resolve() : scheduleNote(d.key, x.value || "");
  var cv = CELLS[d.key] || (CELLS[d.key] = { text: "", fmt: {} });
  cv.fmt = JSON.parse(JSON.stringify(x.fmt || {}));
  if (!cv.oid && !(cv.text || "").trim() && !cv.catId && !Object.keys(cv.fmt).length) delete CELLS[d.key];
  repaintCell(d.key);
  return saved.then(function () { return fmtSetFull({ key: d.key }, x.fmt || {}); });
}
/* The block that would move: the selected cells that can move (with their grid positions). */
function moveSources() {
  var cells = selectionCells();
  var out = cells.map(function (td) { var d = moveDesc(td); return d ? { td: td, d: d, pos: cellPos(td) } : null; }).filter(Boolean);
  if (!out.length) return null;
  var kinds = {}; out.forEach(function (x) { kinds[x.d.kind === "records" ? "grid" : x.d.kind] = 1; });
  if (Object.keys(kinds).length > 1) return null;
  if (!out.some(function (x) { return !snapEmpty(moveSnap(x.d)); })) return null;   // nothing in it to move
  return out;
}
function selectionRect(cells) {
  var r = null;
  cells.forEach(function (td) {
    var b = td.getBoundingClientRect();
    r = r ? { l: Math.min(r.l, b.left), t: Math.min(r.t, b.top), r: Math.max(r.r, b.right), b: Math.max(r.b, b.bottom) } : { l: b.left, t: b.top, r: b.right, b: b.bottom };
  });
  return r;
}
/* Is the pointer on the selection's outer edge (inside one of its cells, within a few pixels of the block's border)? */
function noteDragSourceTd(e) {
  if (typeof EDITING !== "undefined" && EDITING) return null;
  var cells = selectionCells(); if (!cells.length) return null;
  var td = e.target.closest && e.target.closest("td[data-key],td[data-field]");
  if (!td || cells.indexOf(td) < 0) return null;
  var r = selectionRect(cells);
  var nearEdge = e.clientX - r.l <= NOTE_BORDER_PX || r.r - e.clientX <= NOTE_BORDER_PX ||
    e.clientY - r.t <= NOTE_BORDER_PX || r.b - e.clientY <= NOTE_BORDER_PX;
  if (!nearEdge) return null;
  if (cells.length === 1 && td.dataset.key && !td.dataset.field && cellHasLoad(td.dataset.key)) return null;   // one load: its chip drag already moves it
  return td;
}
function clearMovePreview() {
  [].forEach.call(document.querySelectorAll("td.note-drop-target"), function (t) { t.classList.remove("note-drop-target"); });
}
/* Where would the block land with the pointer at (x, y)? Fills NOTEDRAG.targets (null: no valid drop there). */
function noteDragUpdate(x, y) {
  var D = NOTEDRAG, el = document.elementFromPoint(x, y), over = el && el.closest("td[data-key],td[data-field]");
  clearMovePreview(); D.targets = null;
  if (!over || over.closest("table") !== D.table) return;
  var po = cellPos(over), dr = po.ri - D.anchor.ri, dc = po.ci - D.anchor.ci;
  if (!dr && !dc) return;
  var srcIds = {}; D.src.forEach(function (x) { srcIds[x.d.id] = 1; });
  var tg = [], ok = true;
  D.src.forEach(function (x) {
    var t = cellAtPos(x.pos, dr, dc), d = t && moveDesc(t);
    if (!d || (d.kind === "records" ? "grid" : d.kind) !== (x.d.kind === "records" ? "grid" : x.d.kind)) { ok = false; return; }
    // a load that is not part of the move is in the way
    if (d.kind === "sched" && !srcIds[d.id] && cellHasLoad(d.key)) ok = false;
    tg.push({ td: t, d: d });
  });
  if (!ok) return;
  D.targets = tg; D.dr = dr; D.dc = dc;
  tg.forEach(function (t) { t.td.classList.add("note-drop-target"); });
}
function noteDragAutoScrollTick() {
  if (!NOTEDRAG) return;
  if (edgeAutoScroll(NOTEDRAG.wrap, NOTEDRAG.lastX, NOTEDRAG.lastY)) noteDragUpdate(NOTEDRAG.lastX, NOTEDRAG.lastY);
}
function noteDragStart(e, td) {
  var wrap = td.closest(".grid-wrap") || td.closest("#main"), src = moveSources(); if (!wrap || !src) return;
  e.preventDefault(); e.stopImmediatePropagation();
  src.forEach(function (x) { x.snap = moveSnap(x.d); x.td.classList.add("note-dragging"); });
  NOTEDRAG = { src: src, anchor: cellPos(td), table: td.closest("table"), wrap: wrap, targets: null, lastX: e.clientX, lastY: e.clientY,
               scrollTimer: setInterval(noteDragAutoScrollTick, 16) };
}
function noteDragMove(e) {
  if (!NOTEDRAG) return;
  e.preventDefault();
  NOTEDRAG.lastX = e.clientX; NOTEDRAG.lastY = e.clientY;
  noteDragUpdate(e.clientX, e.clientY);
}
function noteDragEnd() {
  if (!NOTEDRAG) return;
  var D = NOTEDRAG; NOTEDRAG = null;
  clearInterval(D.scrollTimer); clearMovePreview();
  D.src.forEach(function (x) { x.td.classList.remove("note-dragging"); });
  if (!D.targets) return;
  var pairs = D.src.map(function (x, i) { return { from: x.d, to: D.targets[i].d, snap: x.snap, pos: x.pos }; });
  var tgtIds = {}; pairs.forEach(function (p) { tgtIds[p.to.id] = 1; });
  // everything the move touches, as it was before (for undo)
  var before = {}; pairs.forEach(function (p) { before[p.from.id] = { d: p.from, x: p.snap }; if (!before[p.to.id]) before[p.to.id] = { d: p.to, x: moveSnap(p.to) }; });
  // loads move first, the far end first, so none lands on a spot another load hasn't left yet
  var loads = pairs.filter(function (p) { return p.snap.oid; }).sort(function (a, b) {
    return (b.pos.ri * D.dr + b.pos.ci * D.dc) - (a.pos.ri * D.dr + a.pos.ci * D.dc);
  });
  function chain(list, fn) { return list.reduce(function (pr, x) { return pr.then(function () { return fn(x); }); }, Promise.resolve()); }
  function doMove() {
    return chain(loads, function (p) { return moveLoad(p.snap.oid, p.from.key, p.to.key); }).then(function () {
      var jobs = [];
      pairs.forEach(function (p) { if (!p.snap.oid) jobs.push(moveWrite(p.to, p.snap)); });
      pairs.forEach(function (p) { if (!tgtIds[p.from.id] && !p.snap.oid) jobs.push(moveWrite(p.from, { value: "", fmt: {} })); });
      return Promise.all(jobs);
    });
  }
  function undoMove() {
    var ids = Object.keys(before);
    // clear what landed where a load used to be, bring the loads back (reverse order), then put every other cell back
    return Promise.all(ids.filter(function (id) { return before[id].x.oid; }).map(function (id) { return before[id].d.kind === "sched" ? moveWrite(before[id].d, { value: "", fmt: {} }) : null; }))
      .then(function () { return chain(loads.slice().reverse(), function (p) { return moveLoad(p.snap.oid, p.to.key, p.from.key); }); })
      .then(function () { return Promise.all(ids.filter(function (id) { return !before[id].x.oid; }).map(function (id) { return moveWrite(before[id].d, before[id].x); })); });
  }
  function go() {
    doMove().then(function () {
      histPush("move " + pairs.length + " cell" + (pairs.length === 1 ? "" : "s"), undoMove, doMove);
      // the selection follows the block, like Sheets
      var landed = pairs.map(function (p) { return moveTdOf(p.to); }).filter(Boolean);
      if (landed.length === 1) { setSel([]); selectCell(landed[0]); } else if (landed.length) setSel(landed);
    }).catch(function (err) { toast(err.message, true); });
  }
  var f0 = pairs[0].from, t0 = pairs[0].to;
  if (f0.kind === "sched") confirmHistoricalMove(f0.key, t0.key, go); else go();
}
function moveTdOf(d) {
  if (d.kind === "sheet") return document.querySelector('td[data-sheet="' + d.sid + '"][data-r="' + d.r + '"][data-c="' + d.c + '"]');
  if (d.kind === "sched") return document.querySelector('#main td[data-key="' + CSS.escape(d.key) + '"]');
  return document.querySelector('#main td[data-table="' + d.table + '"][data-id="' + d.rid + '"][data-field="' + CSS.escape(d.field) + '"]');
}
// The selection's edge shows the move cursor when it holds something that can move.
var NOTE_GRAB_TD = null;
document.addEventListener("pointermove", function (e) {
  if (NOTEDRAG || (typeof MARQ !== "undefined" && MARQ) || (typeof FILL !== "undefined" && FILL)) return;
  var td = noteDragSourceTd(e);
  if (td && !moveSources()) td = null;
  if (NOTE_GRAB_TD && NOTE_GRAB_TD !== td) NOTE_GRAB_TD.classList.remove("note-grab");
  if (td) td.classList.add("note-grab");
  NOTE_GRAB_TD = td;
});
document.addEventListener("pointerdown", function (e) {
  if (e.button !== 0 && e.pointerType === "mouse") return;
  if (e.pointerType === "touch") return;   // a finger holds first (touchSelMove), so a scroll never carries a cell along
  if (e.target.closest("#fillhandle,.sheet-rs,.chip")) return; // fill handle, resize edges and load chips own these
  var td = noteDragSourceTd(e);
  if (td) noteDragStart(e, td);
});
document.addEventListener("pointermove", noteDragMove);
document.addEventListener("pointerup", noteDragEnd);
document.addEventListener("pointercancel", function () { if (NOTEDRAG) { NOTEDRAG.targets = null; noteDragEnd(); } });   // interrupted: nothing moves

/* Pointer events drive it (unifies mouse/trackpad/touch); a parallel `mousedown`
   is NOT added so the two never fight. */
/* ── Selecting with a finger (owner, 2026-12-31) ── A swipe only scrolls. A tap picks the cell when the finger lifts. Holding still for
   TOUCH_ARM_MS outlines the cell, and moving after that picks a block (or, from the edge of what is already picked, moves it, like a mouse).
   Held still until TOUCH_MENU_MS it is a right-click (12-touch-boot.js). Load chips keep their own hold-and-drag. A mouse or a pen goes
   straight to selStart, as always. */
var TOUCH_ARM_MS = 300, TOUCH_MENU_MS = 700, TOUCH_SLOP = 8, TSEL = null;
// The cell under a finger that can start a block, or null (a chip, a box, a button, a heading).
function touchSelCell(e) {
  var t = e.target; if (!t.closest || t.closest("#palette,#ctxmenu,#drawer,#modal,.fmtbar,header,.col-resize,#fillhandle,.sheet-rs,.chip,.dropchip,th,button,a,select,textarea,.cell-input,[data-rowsel]")) return null;
  var td = t.closest("td[data-tc]"), wrap = t.closest(".grid-wrap"); if (!wrap) return null;
  if (td) return document.activeElement && td.contains(document.activeElement) ? null : td;      // the box being typed in keeps the phone's own text selection
  return t.closest("input") ? null : t.closest("td[data-key],td[data-field]");
}
function touchSelAt(x, y) { return { button: 0, pointerType: "touch", target: TSEL.target, clientX: x, clientY: y, preventDefault: function () {}, stopImmediatePropagation: function () {} }; }
function touchSelEnd() { if (TSEL) clearTimeout(TSEL.timer); TSEL = null; }
function touchSelDown(e) {
  touchSelEnd();
  if (e.isPrimary === false) return;     // a second finger: a pinch, not a tap
  var td = touchSelCell(e);
  TSEL = { target: e.target, td: td, x: e.clientX, y: e.clientY, armed: false, going: false, timer: null };
  if (!td) return;
  if (!td.dataset.tc) e.preventDefault();          // the tap is handled here, not by the mouse events a phone makes up after it (scrolling is not affected)
  TSEL.timer = setTimeout(function () {
    var T = TSEL; if (!T || !T.td.isConnected) return;
    T.armed = true;
    T.move = noteDragSourceTd(touchSelAt(T.x, T.y));                                     // on the edge of the selection: it moves
    if (T.move && !moveSources()) T.move = null;
    if (!T.move && selectionCells().indexOf(T.td) < 0) {
      if (T.td.dataset.tc) { trackerBlur(); setSel([T.td]); }
      else { if (typeof EDITING !== "undefined" && EDITING && EDITING.td !== T.td) commitEdit(); setSel([]); selectCell(T.td); }
    }
    if (navigator.vibrate) try { navigator.vibrate(12); } catch (err) {}
  }, TOUCH_ARM_MS);
}
function touchSelMove(e) {
  var T = TSEL; if (!T || T.going) return;
  if (Math.abs(e.clientX - T.x) <= TOUCH_SLOP && Math.abs(e.clientY - T.y) <= TOUCH_SLOP) return;
  if (!T.armed) { touchSelEnd(); return; }         // it's a scroll
  var wrap = T.td.isConnected && T.td.closest(".grid-wrap"); if (!wrap) { touchSelEnd(); return; }
  T.going = true;
  if (T.move) { noteDragStart(touchSelAt(T.x, T.y), T.move); return; }
  if (T.td.dataset.tc) trackerBlur();
  SEL_ANCHOR = T.td;
  MARQ = { x0: T.x, y0: T.y, sx0: wrap.scrollLeft, sy0: wrap.scrollTop, wrap: wrap, moved: true, lastX: e.clientX, lastY: e.clientY,
           scrollTimer: setInterval(marqueeAutoScrollTick, 16) };
}
document.addEventListener("pointerdown", function (e) { if (e.pointerType === "touch") touchSelDown(e); else selStart(e); });
document.addEventListener("pointermove", function (e) { if (e.pointerType === "touch") touchSelMove(e); });
document.addEventListener("pointerup", function (e) {
  if (e.pointerType !== "touch" || !TSEL) return;
  if (!TSEL.armed && TSEL.target.isConnected) { selStart(touchSelAt(e.clientX, e.clientY)); endMarquee(); }   // a tap
  touchSelEnd();
});
document.addEventListener("pointercancel", function (e) { if (e.pointerType === "touch") touchSelEnd(); });   // the phone started scrolling
// Once the cell is held, the finger picks cells instead of scrolling the page.
document.addEventListener("touchmove", function (e) { if (TSEL && TSEL.armed && e.cancelable) e.preventDefault(); }, { passive: false });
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
  var p = cellPos(td), grid = [];
  for (var rr = 0; rr < h; rr++) { var g = []; for (var cc = 0; cc < w; cc++) g.push(cellAtPos(p, rr, cc)); grid.push(g); }
  return { grid: grid, h: h, w: w };
}
/* Where a cell sits in its grid, counted in cells (rows that hold cells, then cells along the row) — the same for the
   Scheduler (td[data-key]) and every Database grid (td[data-field]); cellAtPos finds the cell dr rows / dc cells away. */
var GRID_CELL_SEL = "td[data-key],td[data-field],td[data-tc]";
function cellPos(td) {
  var tr = td.closest("tr"), body = td.closest("tbody") || td.closest("table");
  var rows = [].slice.call(body.children).filter(function (x) { return x.querySelector(GRID_CELL_SEL); });
  return { rows: rows, ri: rows.indexOf(tr), ci: [].slice.call(tr.querySelectorAll(GRID_CELL_SEL)).indexOf(td) };
}
function cellAtPos(p, dr, dc) {
  var tr = p.rows[p.ri + dr]; if (!tr || p.ci + dc < 0) return null;
  return tr.querySelectorAll(GRID_CELL_SEL)[p.ci + dc] || null;
}
function pasteSelection() {
  if (!VALCLIP) { toast("Nothing copied", true); return; }
  var cells = selectionCells();
  if (!cells.length) { toast("Select where to paste", true); return; }
  // Like Sheets: a copied block pastes whole from the top-left selected cell, unless the selection is an exact
  // multiple of it (then it repeats to fill the selection). Any grid, the Scheduler included.
  var selShape = gridShape(cells), one = null;
  if ((VALCLIP.h > 1 || VALCLIP.w > 1) && (cells.length === 1 || selShape.h % VALCLIP.h || selShape.w % VALCLIP.w)) {
    one = selShape.grid[0][0] || cells[0];
  }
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
  var shape = one ? pasteBlockFrom(one, VALCLIP.h, VALCLIP.w) : selShape;
  if (cells.some(function (td) { return td.dataset.tc; })) return trackerPaste(shape);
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
/* Clicking into a date box selects the whole date, so typing replaces it (a second click, already in the box, puts the cursor
   where you click). The mouseup that ends the first click would drop the selection, so it is kept once. (2026-12-10) */
var DATE_SELECT_ON_UP = null;
// a real click into a box is never a "put back after a redraw" (that mark is cleared)
// only a click INTO the box (from outside it) selects the date; a redraw putting you back, or the window regaining focus, never does
var DATE_CLICKED = null;
document.addEventListener("mousedown", function (e) { var d = e.target.closest && e.target.closest("[data-smartdate]"); DATE_CLICKED = d && d !== document.activeElement ? d : null; }, true);
document.addEventListener("mouseup", function (e) { if (DATE_SELECT_ON_UP && e.target === DATE_SELECT_ON_UP) e.preventDefault(); DATE_SELECT_ON_UP = null; }, true);
/* A date box you are in (Scheduler's jump, Drivers See From...) lives in a toolbar that is redrawn on cell clicks, saves and live
   updates; the redraw used to swap the box out from under you (no cursor, what you typed gone, click again). dateBoxKeep() before a
   redraw and dateBoxRestore() after it put you back in the new box with the same text and cursor. */
function dateBoxKeep() {
  var a = document.activeElement;
  if (!a || !a.id || !a.matches || !a.matches("[data-smartdate]")) return null;
  var k = { id: a.id, value: a.value, typed: a.dataset.dateTyped || "", s: null, e: null };
  try { k.s = a.selectionStart; k.e = a.selectionEnd; } catch (x) { /* not a text box */ }
  return k;
}
function dateBoxRestore(k) {
  if (!k) return;
  var el = document.getElementById(k.id); if (!el || el === document.activeElement) return;
  if (k.typed) { el.value = k.value; el.dataset.dateTyped = k.typed; }
  el.focus({ preventScroll: true });
  try { if (k.s != null) el.setSelectionRange(k.s, k.e); } catch (x) { /* not a text box */ }
}
window.addEventListener("focus", function (e) {
  var el = e.target.closest && e.target.closest("[data-smartdate]");
  if (!el) return;
  var clicked = el === DATE_CLICKED; DATE_CLICKED = null;
  if (clicked && el.value) { DATE_SELECT_ON_UP = el; setTimeout(function () { try { if (document.activeElement === el) el.select(); } catch (x) {} }, 0); }
  if (el.dataset.dateTyped === "1" && !clicked) return;   // put back after a redraw: keep what was typed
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

/* ── Order tracker cells (2026-12-09) ─────────────────────────────────────
   Bag Orders, Internal Freight and External Orders: every box in a row (text, dropdown, date, checkbox, Pickup / Drop,
   customer, Miles, Transfer $) can be picked as a cell, copied and pasted, like the Database grids. A click still goes into
   the box; Shift+click or a drag that leaves the box picks a block. Cmd+C / Cmd+V copy and paste the block (Excel and Google
   Sheets too), Delete clears it, and one Undo puts it all back. Pasting a block straight into one box fills from that box.
   Pasting into a delivered, billed or cancelled order asks first. The row number, Open, Status and Truck cells are skipped. */
function trackerCtl(td) {
  return td && td.querySelector("[data-oedit],[data-loccombo]:not([data-locshow]),[data-partycombo],[data-frfield]");
}
function tagTrackerCells(root) {
  [].forEach.call((root || document).querySelectorAll("table.order-tracker tbody td:not([data-tc])"), function (td) {
    var c = trackerCtl(td); if (!c) return;
    var oid = c.dataset.oedit || c.dataset.oid || c.dataset.frorder;
    var f = c.dataset.frfield ? "fr:" + c.dataset.frfield : c.dataset.field || c.dataset.loccombo || c.dataset.partycombo;
    if (oid && f) td.dataset.tc = oid + "|" + f;
  });
}
document.addEventListener("pointerdown", function (e) {
  var t = e.target.closest && e.target.closest("table.order-tracker"); if (t) tagTrackerCells(t);
}, true);
function trackerBlur() {
  var a = document.activeElement;
  if (a && a.closest && a.closest("td[data-tc]")) a.blur();
  try { window.getSelection().removeAllRanges(); } catch (err) {}
}
function trackerCellValue(td) {
  var c = trackerCtl(td); if (!c) return "";
  if (c.type === "checkbox") return c.checked ? "TRUE" : "";
  if (c.tagName === "SELECT") return c.value ? ((c.options[c.selectedIndex] || {}).text || "").trim() : "";
  if (c.dataset.loccombo) { var l = c.dataset.locid ? locById(c.dataset.locid) : null; return l ? l.name || "" : ""; }
  if (c.dataset.partycombo) { var p = c.dataset.partyid ? party(c.dataset.partyid) : null; return p ? p.name || "" : ""; }
  return c.value || "";
}
// What a pasted bit of text saves as in this cell: { field, value, fr } or { err }; null = this cell can't take a paste.
function trackerValueFor(td, text) {
  var c = trackerCtl(td); if (!c || c.disabled) return null;
  var t = String(text == null ? "" : text).trim(), low = t.toLowerCase();
  var byName = function (list) { return list.filter(function (x) { return String(x.name || "").trim().toLowerCase() === low; })[0]; };
  if (c.dataset.frfield) {
    var num = t.replace(/[$,\s]/g, "");
    if (num && !isFinite(+num)) return { err: true };
    return { fr: true, field: c.dataset.frfield, value: num };
  }
  var field = c.dataset.field || c.dataset.loccombo || c.dataset.partycombo;
  if (c.type === "checkbox") return { field: field, value: /^(true|yes|y|x|1|✓|✔)$/i.test(t) };
  if (!t) return { field: field, value: c.tagName === "SELECT" || c.dataset.loccombo || c.dataset.partycombo || c.dataset.smartdate !== undefined ? null : "" };
  if (c.tagName === "SELECT") {
    var opt = [].filter.call(c.options, function (o) { return o.value && (o.text.trim().toLowerCase() === low || o.value === t); })[0];
    return opt ? { field: field, value: opt.value } : { err: true };
  }
  if (c.dataset.smartdate !== undefined) { var d = parseDateText(t); return d && d.iso ? { field: field, value: d.iso } : { err: true }; }
  if (c.dataset.loccombo) { var l = byName((DB.locations || []).filter(function (x) { return !x.archived_at; })); return l ? { field: field, value: l.id } : { err: true }; }
  if (c.dataset.partycombo) { var p = byName(partySubsetFor(field)); return p ? { field: field, value: p.id } : { err: true }; }
  return { field: field, value: t };
}
function trackerSave(oid, v) {
  if (v.fr) return freightValueSet(oid, v.field, v.value);
  var body = { id: oid }; body[v.field] = v.value;
  return api("order/update", body).then(function (row) {
    var o = order(oid); if (o && row) for (var k in row) o[k] = row[k];
    applyOrderFkDenorm(o, v.field, v.value);
    patchOrderLocal(oid, null);
  });
}
function trackerPrev(oid, v) {
  var o = order(oid) || {};
  if (v.fr) return { fr: true, field: v.field, value: v.field === "freight_amount" ? (o.internal_freight_amount == null ? "" : o.internal_freight_amount) : (o.miles == null ? "" : o.miles) };
  return { field: v.field, value: o[v.field] == null ? (typeof v.value === "boolean" ? false : null) : o[v.field] };
}
// Write a block (shape.grid of cells; VALCLIP's values tiled over it, or "" everywhere when clearing).
function trackerPaste(shape, clearing, verbIn) {
  var jobs = [], bad = 0;
  for (var r = 0; r < shape.h; r++) for (var c = 0; c < shape.w; c++) {
    var td = shape.grid[r][c]; if (!td || !td.dataset.tc) continue;
    var v = trackerValueFor(td, clearing ? "" : VALCLIP.grid[r % VALCLIP.h][c % VALCLIP.w]);
    if (!v) continue;
    if (v.err) { bad++; continue; }
    var oid = td.dataset.tc.split("|")[0], prev = trackerPrev(oid, v);
    if (String(prev.value == null ? "" : prev.value) === String(v.value == null ? "" : v.value)) continue;
    jobs.push({ oid: oid, next: v, prev: prev });
  }
  if (!jobs.length) { toast(bad ? "Nothing " + (verbIn ? "filled" : "pasted") + ": " + bad + " cell" + (bad > 1 ? "s" : "") + " didn't match a choice in that column" : "Nothing changed", !!bad); return; }
  var done = {}; jobs.forEach(function (j) { var o = order(j.oid); if (o && (o.delivery_date || o.billed_date || o.stage === "cancelled")) done[j.oid] = 1; });
  var nDone = Object.keys(done).length, verb = verbIn || (clearing ? "Clear" : "Paste");
  function run(list, pick) {
    return Promise.allSettled(list.map(function (j) { return trackerSave(j.oid, j[pick]).then(function () { return j; }); }))
      .then(function (res) { render(); refreshDrawerChipPreview(); return res; });
  }
  function go() {
    run(jobs, "next").then(function (res) {
      var ok = res.filter(function (x) { return x.status === "fulfilled"; }).map(function (x) { return x.value; }), failed = res.length - ok.length + bad;
      if (ok.length) histPush(verb.toLowerCase() + " " + ok.length + " cell" + (ok.length > 1 ? "s" : ""),
        function () { return run(ok, "prev"); }, function () { return run(ok, "next"); });
      toast((verbIn ? "Filled " : clearing ? "Cleared " : "Pasted ") + ok.length + " cell" + (ok.length === 1 ? "" : "s") +
        (failed ? ". " + failed + " didn't take it (no match in that column, or the database refused it)" : ""), !!failed);
    });
  }
  if (nDone) confirmModal(nDone + " of these order" + (nDone > 1 ? "s are" : " is") + " already delivered, billed or cancelled. " +
    verb + " over " + (nDone > 1 ? "them" : "it") + " anyway?", go, verb + " Anyway");
  else go();
}
// A block pasted straight into one tracker box (Excel rows, or cells copied here) fills from that box.
document.addEventListener("paste", function (e) {
  var td = e.target.closest && e.target.closest("td[data-tc]");
  if (!td || !e.clipboardData) return;
  var text = e.clipboardData.getData("text/plain").replace(/\r?\n$/, "");
  if (!/[\t\n]/.test(text)) return;   // one value: the box takes it as typed
  e.preventDefault();
  if (text !== GRIDCLIP.tsv || !VALCLIP) { var g = tsvToGrid(text); if (!g) return; VALCLIP = g; }
  clearCopyHighlight(); trackerBlur();
  var shape = pasteBlockFrom(td, VALCLIP.h, VALCLIP.w);
  var landed = []; shape.grid.forEach(function (row) { row.forEach(function (x) { if (x) landed.push(x); }); });
  setSel(landed);
  trackerPaste(shape);
}, true);
