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
/* The day shows as off (or back on) at once; the save runs behind it, one at a time so days marked quickly in a row can't
   trip over each other. Until the save is in and a fresh load has had time to carry it, OFF_LOCAL keeps what you chose, so a
   refresh that started earlier can't put the old answer back (buildOffDays). A failed save puts the day back and says so. */
var OFF_QUEUE = Promise.resolve();
function offPaint(truckId, ds, on, note) {
  if (on) OFFDAYS[truckId + "|" + ds] = note || "OFF"; else delete OFFDAYS[truckId + "|" + ds];
  var n = Math.max(3, DAYSLOT[ds] || 0);
  for (var s = 1; s <= n; s++) repaintCell(cellKey(truckId, ds, s));   // that truck's cells for the day (all rows)
}
function setTruckOff(truckId, ds, on, note) {
  var k = truckId + "|" + ds, was = OFFDAYS[k] || "", mine = { on: !!on, note: note || "OFF", until: 0 };
  OFF_LOCAL[k] = mine;
  offPaint(truckId, ds, on, note);
  var run = OFF_QUEUE.then(function () { return api("truck/off", { truck_id: truckId, off_date: ds, on: on, note: note || "OFF" }); });
  OFF_QUEUE = run.catch(function () {});
  return run.then(function () { mine.until = Date.now() + 15000; }, function (e) {
    if (OFF_LOCAL[k] === mine) { delete OFF_LOCAL[k]; offPaint(truckId, ds, !!was, was); }
    throw e;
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
function setTruckOffMany(days) {   // [{ truckId, ds, on, note }]
  return Promise.all(days.map(function (p) { return setTruckOff(p.truckId, p.ds, p.on, p.note); }));
}
/* Mark/clear truck-off across whichever cells are selected, or just the
   right-clicked cell's own truck+day if nothing is selected (Nate: "it
   should mark the truck off for the day or for the selected cells whichever
   i have selected, if i dont have it selected its the day im right clicking
   in"). The clicked cell's current off state decides the direction applied
   to the whole set, matching how colorCells (D66) used to apply one action
   uniformly across a selection. word: "OFF" or "PTO" marks (or changes) the days to that; none takes the day off away. */
function truckOffDays(keys, word) {
  var pairs = truckOffPairsFor(keys);
  var was = pairs.map(function (p) { var n = OFFDAYS[p.truckId + "|" + p.ds]; return { truckId: p.truckId, ds: p.ds, on: !!n, note: n }; });
  var now = pairs.map(function (p) { return { truckId: p.truckId, ds: p.ds, on: !!word, note: word }; });
  setTruckOffMany(now).then(function () {
    histPush((word ? "mark day " + word : "clear truck off") + (pairs.length > 1 ? " (" + pairs.length + ")" : ""),
      function () { return setTruckOffMany(was); }, function () { return setTruckOffMany(now); });
  }).catch(function (e) { toast(e.message, true); });
}
/* Typing in a cell of a day off. OFF or PTO in any of its rows, or anything typed over the word itself, becomes the day's word;
   clearing it goes back to OFF. Other text in the other rows stays in its own cell, in the same look (cellInner). True = handled. */
function offDayType(key, val, prevT) {
  var p = key.split("|"), day = p[0] + "|" + p[1], was = OFFDAYS[day], word = offWord(val), midKey = cellKey(p[0], p[1], offMidSlot(p[1]));
  if (!was) return false;
  var mid = key === midKey, midText = !mid && CELLS[midKey] && String(CELLS[midKey].text || "").trim();
  if (!word && !(mid && !prevT)) return false;
  var next = word || val || "OFF", keep = midText ? word : "";   // the middle row has its own text over the word: show it here too
  if (next === dayOffWord(day) && prevT === keep) return true;
  var set = function (note, text) {
    var ops = [setTruckOff(p[0], p[1], true, note)];
    if (prevT !== keep) ops.push(scheduleNote(key, text));
    return Promise.all(ops);
  };
  set(next, keep).then(function () {
    histPush("change day off", function () { return set(was, prevT); }, function () { return set(next, keep); });
  }).catch(function (e) { toast(e.message, true); });
  return true;
}

/* A partial day off: mark (or clear) just the selected cells, or the one right-clicked when nothing is selected. Cells holding
   a load are left alone. It is the cell's own format (fmt.off), so it saves, undoes and publishes like a cell color. */
function cellOffToggleCells(keys, key) {
  var on = !cellIsOff(key);
  var ts = keys.filter(function (k) { return !cellHasLoad(k) && k.indexOf(CARRIER_TID + "|") !== 0; }).map(function (k) { return { key: k }; });
  var skipped = keys.length - ts.length;
  if (!ts.length) { toast("A cell with a load can't be marked off. Move the load first.", true); return; }
  var before = ts.map(function (t) { var c = CELLS[t.key] || {}; return { t: t, fmt: JSON.parse(JSON.stringify(c.fmt || {})), text: c.text || "" }; });
  // Taking the off away also clears an OFF or PTO typed in the cell (that word alone makes it off).
  function apply1(t) {
    var clear = !on && CELLS[t.key] && offWord(CELLS[t.key].text) ? scheduleNote(t.key, "") : Promise.resolve();
    return clear.then(function () { return CELLS[t.key] || on ? fmtApply(t, { off: on ? true : null }, false) : null; });
  }
  function back(b) { return (offWord(b.text) ? scheduleNote(b.t.key, b.text) : Promise.resolve()).then(function () { return fmtSetFull(b.t, b.fmt); }); }
  Promise.all(ts.map(apply1)).then(function () {
    histPush((on ? "mark " : "clear ") + ts.length + " cell" + (ts.length > 1 ? "s" : "") + " off",
      function () { return Promise.all(before.map(back)); },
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
  var items = [], dropOid = dropOf(key), dropO = dropOid && order(dropOid);
  var realTruck = DB.trucks.some(function (t) { return t.id === truckId; }), fmN = (cv && cv.fmt) || {};
  var isPto = isOff && dayOffWord(truckId + "|" + ds) === "PTO";
  var dayOffItems = isOff ? [{ a: isPto ? "off" : "pto", t: isPto ? "Change day to OFF" : "Change day to PTO" }, { a: "offclear", t: isPto ? "Remove PTO day" : "Remove day off" }]
    : [{ a: "off", t: "Mark whole day off" }, { a: "pto", t: "Mark whole day PTO" }];
  // Load / Deliver halves (16-drops.js). After Load or Deliver Load, the next right-click is only for placing it (or cancelling):
  // a deliberate step.
  var clipO = DROP_CLIP && order(DROP_CLIP.oid);
  if (clipO) {
    var cp = legPlace(clipO, DROP_CLIP.which);
    if (!many && dropCellFree(key)) items.push({ a: "droppaste", pill: DROP_CLIP.which === "pick" ? "Paste Load" : "Paste Drop", t: esc([cp.city, cp.state].filter(Boolean).join(", ") || dropWho(clipO)) });
    else items.push({ a: "", t: "Pick an empty cell for it", dim: 1 });
    items.push({ sep: 1 }, { a: "dropcancel", t: "Cancel" });
  } else if (dropO) {
    // a half: no Pickup Load / Deliver Load here (only a full load starts one)
    items.push({ a: "dropopen", t: "Open order" }, { a: "dropdel", t: legWhich(key) === "pick" ? "Remove load" : "Remove drop" });
    items = items.concat(dayOffItems);
  } else {
  if (hasChip) items.push({ a: "pickcopy", pill: "Pickup Load" }, { a: "dropcopy", pill: "Deliver Load" }, { sep: 1 });
  // An empty cell: make a new order that goes right in it.
  if (!hasChip && !cellOff && !isOff && !many && !(cv && cv.text && String(cv.text).trim())) items.push({ a: "neworder", t: "New order" });
  // two ways to give time off: just these cells (a partial day), or the truck's whole day
  if (!hasChip && (!isOff || cellOff)) items.push({ a: "celloff", t: cellOff ? "Remove off from " + (many ? "selected cells" : "this cell") : "Mark " + (many ? "selected cells" : "this cell") + " off" });
  items = items.concat(dayOffItems);
  if (hasChip) items.push({ a: "open", t: "Open order" }, { a: "copy", t: "Copy chip" }, { a: "clear", t: "Clear cell" });
  else if (CELLCLIP && !cv) items.push({ a: "paste", t: "Paste chip" });   // only with a chip copied, and only on a cell it can go in
  if (!hasChip && cv && cv.text && String(cv.text).trim() && !cellOff) items.push({ a: "toload", t: "Turn into load" });
  // A note can carry a PO / PU # and Delivery # for the driver; they go out with Publish Schedule.
  // (2026-12-18) "Add numbers" is off the menu, not used; a note that already has numbers can still edit them.
  if (!hasChip && !cellOff && !isOff && realTruck && !many && (fmN.pu || fmN.del)) items.push({ a: "nums", t: "Edit numbers" });
  }
  var m = document.createElement("div");
  m.id = "ctxmenu"; m.className = "ctxmenu";
  m.innerHTML = items.map(function (it) {
    if (it.sep) return '<div class="ctx-sep" role="separator"></div>';
    if (it.dim) return '<div class="ctx-dim">' + it.t + "</div>";
    return '<button data-a="' + it.a + '"' + (it.pill ? ' class="ctx-pill"' : "") + ">" + (it.pill ? '<span class="drop-tag">' + it.pill + "</span>" : "") + (it.t || "") + "</button>";
  }).join("");
  document.body.appendChild(m);
  var r = m.getBoundingClientRect();
  m.style.left = Math.min(x, window.innerWidth - r.width - 8) + "px";
  m.style.top = Math.min(y, window.innerHeight - r.height - 8) + "px";
  m.addEventListener("click", function (e) {
    var b = e.target.closest("[data-a]"); if (!b) return;
    var a = b.getAttribute("data-a");
    closeCtxMenu();
    if (a === "celloff") cellOffToggleCells(selectedKeys(key), key);
    else if (a === "off" || a === "pto" || a === "offclear") truckOffDays(selectedKeys(key), a === "off" ? "OFF" : a === "pto" ? "PTO" : "");
    else if (a === "open" && cv && cv.oid) openOrder(cv.oid);
    else if (a === "copy") copyCell(key);
    else if (a === "paste") pasteCell(key);
    else if (a === "toload") newOrderModal(key, { text: cv.text });
    else if (a === "nums") noteNumbersModal(key);
    else if (a === "neworder") newOrderModal(key);
    else if (a === "clear") clearCellKey(key);
    else if (a === "dropopen") openOrder(dropOid);
    else if (a === "dropcopy" || a === "pickcopy") {
      var cw = a === "pickcopy" ? "pick" : "drop", coid = dropOid || (cv && cv.oid), co = order(coid);
      DROP_CLIP = { oid: coid, which: cw };
      toast((cw === "pick" ? "Load at " : "Deliver to ") + (co ? dropLabel(co, cw) : "this load") + ": right-click the cell to put it in (Esc cancels).");
    }
    else if (a === "dropcancel") { DROP_CLIP = null; toast("Cancelled"); }
    else if (a === "dropdel") removeDrop(key);
    else if (a === "droppaste") { var dc = DROP_CLIP; DROP_CLIP = null; placeDrop(key, dc.oid, dc.which); }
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
    td.classList.remove("selrange");
  });
  [].forEach.call(document.querySelectorAll("th.colsel"), function (th) { th.classList.remove("colsel"); });
  if (typeof COLSEL !== "undefined") COLSEL = null;
  SELSET = tds || [];
  if (SELSET.length && SEL) { SEL.classList.remove("sel"); SEL = null; }
  SELSET.forEach(function (td) { td.classList.add("selrange"); });
  selRingPaint(true);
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
  SCHED_STALE = true; render();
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
    '<button data-day-note="' + ds + '">' + (hasNote ? "Edit date notes…" : "Add date note…") + '</button>';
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
      SCHED_STALE = true; render(); requestAnimationFrame(function () {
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
   [{label, danger, on, count, run}]; run() fires on click, menu closes first. on = the current page, count = a number beside it. */
function openMenu(x, y, items) {
  closeCtxMenu(); closePalette();
  var m = document.createElement("div"); m.id = "ctxmenu"; m.className = "ctxmenu";
  m.innerHTML = items.map(function (it, i) {
    return '<button data-mi="' + i + '"' + (it.danger ? ' class="bad"' : it.on ? ' class="on" aria-current="page"' : "") + ">" + esc(it.label) +
      (it.count ? '<span class="ct">' + it.count + "</span>" : "") + "</button>";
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

  // Staging: one load, the picked ones, or a group's label (05b-staging.js).
  if (e.target.closest && e.target.closest("#rail") && railMenu(e)) { e.preventDefault(); return; }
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
    '<label class="mf"><span>Days</span><input type="number" id="pt-days" min="1" max="14" step="1" value="' + pubDaysFor(truckId) + '"></label></div>' +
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
