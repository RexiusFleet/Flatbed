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
  if (v.oid) {
    var o = order(v.oid);
    // An external load on a past day keeps the published look (driver color) even after it's moved or edited.
    var pastExt = o && o.kind === "external" && String(key.split("|")[1]) < TODAY, pt = pastExt ? truckById(v.truckId || key.split("|")[0]) : null;
    var pc = pushColorFor(o, v) || (pt && pt.driver_id && isHex(pt.driver_color) ? pt.driver_color : "");
    if (o) return drv ? drvCwChipHtml(o, key) : chipHtml(o, true, 'data-from="' + key + '"', v.cat, v.fmt, pc, pastExt ? "past" : (v.pushedAt || false));
  }
  var dOid = dropOf(key), dro = dOid && order(dOid);
  if (dro && drv) return dropChipHtml(dro, v.text, key);   // Current Week: one chip, the note inside, like the drivers' page
  var dropH = dro ? '<div class="drop-half">' + dropChipHtml(dro, "", key) + "</div>" : "";   // a Deliver (16-drops.js), under the typed text
  if (v.fmt && v.fmt.off) return '<div class="off-label">' + esc((v.text || "").trim() || "OFF") + "</div>";
  var fill = effFill(v), fm = v.fmt || {};
  var st = "";
  if (isHex(fm.text)) st += "color:" + fm.text + ";";
  else if (fill) st += "color:" + textOn(fill) + ";";
  if (fm.bold) st += "font-weight:800;";
  if (fm.italic) st += "font-style:italic;";
  if (fm.size) { var _fs = parseInt(fm.size, 10); if (_fs > 0) st += "font-size:" + _fs + "px;"; }
  if (cssFont(fm.font)) st += "font-family:" + cssFont(fm.font) + ";";
  // a half with nothing typed above it sits at the top of the cell, exactly where a load sits (no empty note line, no gap)
  if (dropH && !String(v.text || "").trim() && !noteNumsHtml(fm, st)) return dropH.replace('class="drop-half"', 'class="drop-half drop-half-top"');
  return '<div class="txt"' + (st ? ' style="' + st + '"' : "") + ">" + esc(v.text || "") + "</div>" + noteNumsHtml(fm, st) + dropH;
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
        '</span><br><span class="trk">' + isoToMdy(ds) + "</span>" + holidayHtml(ds) +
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
  // measured against the last publish that changed THIS truck's part (truck_changed_at in the published copy), when known
  var tc = PUB.truckChanged && truck.id && PUB.truckChanged[truck.id]; if (tc && Date.parse(tc)) push = Date.parse(tc);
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
/* Publish indicator, left of the driver icon: when the schedule was last published and how many things drivers would see
   differently if you published now. It compares the latest published copy with what Publish Schedule would send (2026-12-08;
   it used to count every save since the publish, so a typo fixed, or a load moved and moved back, counted twice).
   Counted: a load placed, moved, removed or changed (its stops, its color), a typed or colored cell, a day off, a truck's
   driver, paperwork shown to drivers, the days drivers see. Not counted: the details drivers get live without a publish
   (numbers, the Dispatch Note, appointments, Tarp / Curtain Van; driver.js liveDetails). Worked out a few seconds after
   edits stop, never while typing. */
var PUB = { n: null, at: 0, base: -1, busy: false, dirty: {}, cells: null, same: null, timer: null, again: false, detail: "" };   // cells: cell keys whose published copy differs (null = not compared yet)
// Order fields drivers see that still need a publish (the live ones are left out: PO / PU #, Delivery #, Load #, Rexius Order #,
// Dispatch Note, appointments, Tarp, Curtain Van).
var PUB_ORDER_FIELDS = ["pickup_location_id", "delivery_location_id", "pallet_count", "route_mode", "pick_appt_date", "pick_appt_from", "pick_appt_to",
  "drop_appt_date", "drop_appt_from", "drop_appt_to", "customer_party_id", "broker_party_id"];
window.dept12AfterWrite = function (route) { if (route !== "publish/compare" && route !== "driver/read") pubRefresh(); };
function pubSetDirty(nd) {
  var changed = [];
  Object.keys(nd).forEach(function (id) { if (!PUB.dirty[id]) changed.push(id); });
  Object.keys(PUB.dirty).forEach(function (id) { if (!nd[id]) changed.push(id); });
  PUB.dirty = nd;
  if (changed.length) pubRepaintChips(changed);
}
// Cells (typed notes, Load and Deliver halves) that differ from what drivers have: a half chip shows its not-published look.
function pubSetCells(nc, days) {
  var newDays = JSON.stringify(Object.keys(days || {}).sort()) !== JSON.stringify(Object.keys(PUB.days || {}).sort());
  PUB.days = days || {};   // the days in what drivers have: a half on any other day (today or later) isn't published
  var was = PUB.cells || {}, changed = [];
  Object.keys(nc).forEach(function (k) { if (!was[k]) changed.push(k); });
  Object.keys(was).forEach(function (k) { if (!nc[k]) changed.push(k); });
  PUB.cells = nc;
  // every half is redrawn after a compare: whether drivers have it is what its color says
  Object.keys(CELLS || {}).filter(function (k) { return typeof dropOf === "function" && dropOf(k); }).forEach(function (k) { repaintCell(k); });
  void changed; void newDays;
}
function pubRepaintChips(oids) {
  var want = {}; oids.forEach(function (id) { want[id] = true; });
  Object.keys(CELLS || {}).forEach(function (key) { var v = CELLS[key]; if (v && v.oid && want[v.oid]) repaintCell(key); });
}
/* One published copy as comparable pieces: each load (by order: where it sits and what its cell shows, minus the live details),
   each typed / colored cell, each day off, each truck's header, each order's paperwork, and the days shown. */
function pubItems(p, raw) {
  var out = { loads: {}, cells: {}, trucks: {}, docs: {}, days: "" };
  if (!p) return out;
  out.days = (p.dates || []).join(",");
  var oidAt = {}, ext = {};
  ((raw && raw.orders) || []).forEach(function (o) { if (o.kind === "external" && !o.is_transfer) ext[o.id] = true; });
  ((raw && raw.loads) || []).forEach(function (l) {
    if ((l.order_ids || []).length) oidAt[(l.truck_id || "") + "|" + String(l.scheduled_date).slice(0, 10) + "|" + l.slot] = l.order_ids[0];
  });
  // an external load's first line is "Broker - Rexius Order: … | Load: …": the numbers in it go out live, so it isn't compared
  function core(oid, chip) { var ln = String(chip || "").split("\n"); if (ext[oid]) ln.shift(); return ln.join("\n"); }
  function add(t, rows) {
    (rows || []).forEach(function (r) {
      var key = (t.truck_id || "") + "|" + r.date + "|" + r.slot, oid = oidAt[key];
      if (oid) { out.loads[oid] = (out.loads[oid] ? out.loads[oid] + "~" : "") + key + "|" + (r.color || "") + "|" + core(oid, r.chip); return; }
      if (r.off) { out.cells["off|" + (t.truck_id || "") + "|" + r.date] = "OFF"; return; }
      if (r.chip || r.color || r.off_cell || r.po_number || r.delivery_number)
        out.cells[key] = JSON.stringify([r.chip || "", r.color || "", !!r.off_cell, r.po_number || "", r.delivery_number || ""]);
    });
  }
  (p.drivers || []).forEach(function (t) { out.trucks[t.truck_id] = [t.driver, t.truck, t.equipment_type, t.driver_color].join("|"); add(t, t.rows); });
  if (p.outside) add({ truck_id: null }, p.outside.rows);
  Object.keys(p.docs || {}).forEach(function (id) { out.docs[id] = (p.docs[id] || []).map(function (x) { return x.id; }).sort().join(","); });
  return out;
}
function pubDiff(pub, now) {
  var a = pubItems(pub && pub.payload, pub && pub.raw), b = pubItems(now && now.payload, now && now.raw);
  var orders = {}, n = { loads: 0, cells: 0, offs: 0, trucks: 0, docs: 0, days: 0 };
  function each(x, y, fn) { var k = {}; Object.keys(x).forEach(function (i) { k[i] = 1; }); Object.keys(y).forEach(function (i) { k[i] = 1; }); Object.keys(k).forEach(function (i) { if (x[i] !== y[i]) fn(i); }); }
  each(a.loads, b.loads, function (id) { n.loads++; orders[id] = 1; });
  var cells = {}, same = {};
  each(a.cells, b.cells, function (k) { if (k.indexOf("off|") === 0) n.offs++; else { n.cells++; cells[k] = 1; } });
  Object.keys(a.cells).forEach(function (k) { if (a.cells[k] === b.cells[k]) same[k] = 1; });   // drivers have this cell exactly as it is now
  each(a.trucks, b.trucks, function () { n.trucks++; });
  each(a.docs, b.docs, function (id) { n.docs++; orders[id] = 1; });
  if (a.days !== b.days) n.days = 1;
  var parts = [], say = function (c, one, many) { if (c) parts.push(c + " " + (c === 1 ? one : many)); };
  say(n.loads, "load", "loads"); say(n.cells, "cell", "cells"); say(n.offs, "day off", "days off"); say(n.trucks, "truck", "trucks");
  say(n.docs, "paperwork change", "paperwork changes"); if (n.days) parts.push("the days shown");
  return { n: n.loads + n.cells + n.offs + n.trucks + n.docs + n.days, detail: parts.join(", "), orders: Object.keys(orders), cells: cells, same: same };
}
function pubRefresh(force) {
  if (!lastPushMs()) { PUB.base = 0; PUB.n = null; pubPaint(); return; }
  clearTimeout(PUB.timer);
  PUB.timer = setTimeout(pubCompare, force ? 300 : 2500);   // a few seconds after edits stop
}
function pubCompare() {
  if (PUB.busy) { PUB.again = true; return; }
  PUB.busy = true;
  api("publish/compare", { start_date: CW_START, days: CW_DAYS }).then(function (r) {
    if (!r || !r.pub || !r.pub.payload) { PUB.n = null; return; }
    var tcNew = r.pub.payload.truck_changed_at || null;
    if (JSON.stringify(tcNew) !== JSON.stringify(PUB.truckChanged || null)) { PUB.truckChanged = tcNew; try { repaintSeen(); } catch (x) { /* menu not drawn */ } }
    var d = pubDiff(r.pub, r.now), nd = {}, t = Date.now();
    d.orders.forEach(function (id) { nd[id] = t; });
    var pd = {}; ((r.pub.payload && r.pub.payload.dates) || []).forEach(function (x) { pd[String(x).slice(0, 10)] = 1; });
    pubSetDirty(nd); PUB.same = d.same; pubSetCells(d.cells, pd);
    PUB.n = d.n; PUB.detail = d.detail;
  }, function () { /* offline: keep what is shown */ }).then(function () {
    PUB.busy = false; PUB.at = Date.now(); PUB.base = lastPushMs(); pubPaint();
    if (PUB.again) { PUB.again = false; pubRefresh(); }
  });
}
function pubPaint() {
  var r = $(".hdr-right"); if (!r) return;
  var el = $("#hdr-pub");
  if (!el) { el = document.createElement("span"); el.id = "hdr-pub"; el.className = "hdr-pub"; r.insertBefore(el, $("#hdr-seen") || null); }
  var base = lastPushMs();
  el.title = base ? "Schedule last published " + new Date(base).toLocaleString() + (PUB.n ? ". Not published yet: " + PUB.detail + "." : "") +
    "\nNumbers, Dispatch Notes, appointments and Tarp / Curtain Van on published loads reach drivers without publishing." : "The schedule has not been published yet";
  var ch = PUB.n == null ? "" : PUB.n ? '<b class="pub-n">' + PUB.n + " change" + (PUB.n === 1 ? "" : "s") + "</b>" : '<span class="pub-ok">Up to date</span>';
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
    icon("sync") + '<span class="sync-lbl">Sync <span class="lbl-long">Delivery </span>Dates</span><span class="sync-short">Sync DD</span></button>';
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
        '</span><br><span class="dnum">' + ds.slice(8) + "</span>" + holidayHtml(ds) + "</td>";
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
    return { html: esc(o.notes || o.driver_note || "(no load info)") + pd,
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
  var dro = dropOf(key) && order(dropOf(key));
  if (dro) {   // a drop day: the drop card the driver gets, and the load's numbers (edited on the load)
    var dwh = legWhich(key), dp = legPlace(dro, dwh), dsc = [dp.city, dp.state].filter(Boolean).join(", "), dap = apptGet(dro.id, dwh);
    return '<div class="dv-cell" data-key="' + key + '"><div class="load-txt unfilled">' + (String(CELLS[key].text || "").trim() ? '<div class="drop-note">' + esc(CELLS[key].text) + "</div>" : "") +
      '<span class="drop-tag">' + legTag(legWhich(key)) + "</span>" + esc(dropWho(dro)) + "<br><b>" + (legWhich(key) === "pick" ? "PICK:" : "DROP:") + "</b> " + esc([dp.name, dp.address, dsc].filter(Boolean).join(", ") || "(not set on the load)") +
      dvPhone(dro, dp.id) + (dap ? ' <span class="appt">APPT ' + esc(dap) + "</span>" : "") +
      '<div class="chip-scan"><button class="btn sm dv-dead" tabindex="-1" title="Drivers use this on their own page">Scan POD</button>' + dvScanStatusHtml(dro.id) + "</div></div></div>" +
      dvNum(dro, dro.rexius_order_no) + '<div class="dv-cell">' + esc(dro.driver_note || "") + "</div>" +
      dvNum(dro, isExt(dro) ? dro.po_number : "") + dvNum(dro, isExt(dro) ? dro.delivery_number : "") + dvNum(dro, isExt(dro) ? dro.broker_load_no : "") +
      '<div class="dv-cell">' + dvDriverNotesHtml(dro.id) + "</div>";
  }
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
      '</span><span class="dnum">' + isoToMdy(ds) + "</span>" + (holidayOf(ds) ? '<span class="holiday-tag">' + esc(holidayOf(ds)) + "</span>" : "") + (ds === TODAY ? '<span class="today-tag">Today</span>' : "") + "</div>";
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
    case "dnote": return o.driver_note || "";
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
  // A cancelled order is done too: it sits with the billed ones, off the active list (still shows Cancelled, with Restore).
  var liveRows = rows.filter(function (o) { return !o.billed_date && o.stage !== "cancelled"; });
  var billedRows = rows.filter(function (o) { return o.billed_date || o.stage === "cancelled"; });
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
  // A cancelled order is done too: it sits with the delivered ones, off the active list (still shows Cancelled, with Restore).
  var liveRows = rows.filter(function (o) { return !o.delivery_date && o.stage !== "cancelled"; });
  var deliveredRows = rows.filter(function (o) { return o.delivery_date || o.stage === "cancelled"; });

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
    '<td><div class="cell"><input class="cell-i" data-oedit="' + o.id + '" data-field="notes" value="' +
      esc(o.notes || "") + '"></div></td>' +
    // PO / Instructions (on the Scheduler chip under the load info; drivers get it in their PO / PU # column) and the Dispatch Note, typed straight in like Load Info.
    '<td><div class="cell"><input class="cell-i" data-oedit="' + o.id + '" data-field="po_number" value="' +
      esc(o.po_number || "") + '"></div></td>' +
    '<td><div class="cell"><input class="cell-i" data-oedit="' + o.id + '" data-field="driver_note" value="' +
      esc(o.driver_note || "") + '"></div></td>' +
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
    truckCell(o) + milesCell(o) + freightCell(o) +
    // IF # last: a background number (set automatically, never edited)
    '<td><div class="cell n if-no" title="Set automatically, can\'t be changed">' + esc(o.transfer_no || "") + "</div></td></tr>";
}
var XFER_TRACKER_COLS = 15;  // keep in sync with vInternalFreight's <thead> — colspan for the Delivered toggle row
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
  // A cancelled order is done too: it sits with the delivered ones, off the active list (still shows Cancelled, with Restore).
  var liveRows = rows.filter(function (o) { return !o.delivery_date && o.stage !== "cancelled"; });
  var deliveredRows = rows.filter(function (o) { return o.delivery_date || o.stage === "cancelled"; });
  var depts = departmentsForPicker(null);
  var h = toolbarHtml("Internal Freight", {
    className: "orders-toolbar", context: yearPicker(),
    secondary: syncDatesBtnHtml() + '<button class="btn sm" id="xfer-add" title="Add one internal freight load">Add One Order</button>' + trackerBulkButtonsHtml("xfer"),
    primary: '<button class="btn pri sm orders-primary-btn" id="xfer-bulk">Add Orders</button>'
  });
  h += '<div class="grid-wrap tracker-scroll"><table class="data order-tracker" style="width:2396px"><thead><tr>' +
    trackerSelTh("xfer") +
    trackerOpenTh() +
    '<th class="order-actions-col" style="width:220px">Status / Stage</th>' +
    tsortTh("xfer", "notes", "Load Info", 300) +
    tsortTh("xfer", "po", "PO / Instructions", 240) + tsortTh("xfer", "dnote", "Dispatch Note", 240) + tsortTh("xfer", "dept", "Department", 200) +
    tsortTh("xfer", "pickup", "Pickup", 180) + tsortTh("xfer", "drop", "Drop", 180) +
    tsortTh("xfer", "ordered", "Ordered", 112) + tsortTh("xfer", "delivered", "Delivered", 112) +
    tsortTh("xfer", "truck", "Truck", 80) + tsortTh("xfer", "miles", "Miles", 150) +
    tsortTh("xfer", "freight", "Transfer $", 100) + tsortTh("xfer", "ifno", "IF #", 96) + '</tr></thead><tbody>';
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
// A bare department code ("07", on bag orders and older internal freight) is the department whose name ends in that code
// ("Bagger - 07"), so the two never show as separate departments; a code with no such department reads "Dept 07".
function trfDept(v) {
  v = String(v == null ? "" : v).trim(); if (!v) return "(no department)";
  if (!/^\d+$/.test(v)) return v;
  var hit = (DB.departments || []).filter(function (d) { var m = /(\d+)\s*$/.exec(d.name || ""); return m && +m[1] === +v; })[0];
  return hit ? hit.name : "Dept " + v;
}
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
    var d = r.delivery_date ? String(r.delivery_date).slice(0, 10) : "", id = r.order_id, dep = trfDept(r.pivot_department || (r.order_type === "Bag Order" && (/^(\d{2})-/.exec(r.rexius_order_no || "") || [])[1]) || ""), trk = r.truck_number || "(no truck)", mi = rptNum(r.miles) || 0;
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

/* ── DVIR & Shop (2026-12-08) ─────────────────────────────────────────────────────────────────────────────
   rexius-tools (the DVIR and shop system, its own Supabase project) shown inside the app: its Defect Report
   (Manager Portal), the shop's Work Orders, Inspections (Viewer), Vehicle History and Preventive Maintenance,
   each in a frame. They sit in #shop-host beside #main, not in it,
   because #main is redrawn on every save and live update and a frame that is redrawn loads again.
   Their server is only contacted while you are looking at one of their pages: only the tab on screen has a frame,
   and it is removed (the page stops, timers and all) when you switch tabs, leave DVIR & Shop, or the dashboard is
   hidden (another browser tab, the phone locked or another app). Coming back loads it fresh. Their Work Orders
   page reloads its data every 30 seconds and every page renews its sign-in, so a kept page would keep calling.
   The pages are on the same site as this app (rexiusfleet.github.io), so signing in there once keeps you signed in
   here and in their own tab. Nothing here reads or changes their data; it is their pages, as they are. */
var SHOP_BASE = "https://rexiusfleet.github.io/rexius-tools/";
var SHOP_TABS = [
  { k: "defects", t: "Defects", file: "rexius-fleet-manager.html", title: "Defect Report (rexius-tools Manager Portal)" },
  { k: "wo", t: "Work Orders", file: "rexius-work-orders.html", title: "Shop Work Orders (rexius-tools)" },
  { k: "insp", t: "Inspections", file: "rexius-viewer.html", title: "Inspections (rexius-tools Viewer)" },
  { k: "hist", t: "Vehicle History", file: "rexius-vehicle-history.html", title: "Vehicle History (rexius-tools)" },
  { k: "pm", t: "Maintenance", file: "rexius-pm.html", title: "Preventive Maintenance (rexius-tools)" }
];
var SHOP_TAB = shopTab(localStorage.getItem("shopTab")).k;
function shopTab(k) { return SHOP_TABS.filter(function (t) { return t.k === k; })[0] || SHOP_TABS[0]; }
function shopShow(on) {
  var host = $("#shop-host"); if (!host) return;
  document.body.classList.toggle("shop-on", !!on);
  host.hidden = !on;
  if (!on || document.hidden) { shopUnload(); return; }
  var tab = shopTab(SHOP_TAB);
  if (!host.firstChild) host.innerHTML = '<div class="shop-bar"></div><div class="shop-frames"></div>';
  var seg = '<span class="rpt-seg" role="group" aria-label="Show">' + SHOP_TABS.map(function (t) {
    return '<button type="button" class="' + (t.k === tab.k ? "on" : "") + '" data-shoptab="' + t.k + '" aria-pressed="' + (t.k === tab.k) + '">' + esc(t.t) + "</button>"; }).join("") + "</span>";
  host.querySelector(".shop-bar").innerHTML = toolbarHtml("DVIR & Shop", {
    className: "orders-toolbar shop-toolbar", context: seg,
    secondary: '<button class="btn sm" type="button" data-shopreload title="Load this page again">Reload</button>',
    primary: '<a class="btn pri sm" href="' + SHOP_BASE + tab.file + '" target="_blank" rel="noopener" title="Open ' + esc(tab.t) + ' in its own tab">Open in New Tab</a>'
  });
  var frames = host.querySelector(".shop-frames");
  var fr = frames.querySelector('iframe[data-shop="' + tab.k + '"]');
  if (!fr) {
    fr = document.createElement("iframe");
    fr.setAttribute("data-shop", tab.k);
    fr.title = tab.title;
    fr.src = SHOP_BASE + tab.file;
    frames.appendChild(fr);
  }
  [].slice.call(frames.children).forEach(function (f) { if (f !== fr) shopDrop(f); });   // only the page on screen runs
}
// Stop a page for good: blank it first (so its timers and requests end at once), then take it out of the page.
function shopDrop(f) { try { f.src = "about:blank"; } catch (e) {} if (f.parentNode) f.parentNode.removeChild(f); }
function shopUnload() { [].slice.call(document.querySelectorAll("#shop-host iframe")).forEach(shopDrop); }
document.addEventListener("visibilitychange", function () {
  if (document.hidden) shopUnload();
  else if (document.body.classList.contains("shop-on")) shopShow(true);
});
window.addEventListener("pagehide", shopUnload);
document.addEventListener("click", function (e) {
  var b = e.target.closest && e.target.closest("[data-shoptab],[data-shopreload]"); if (!b) return;
  if (b.hasAttribute("data-shopreload")) {
    var fr = document.querySelector('#shop-host iframe[data-shop="' + SHOP_TAB + '"]');
    if (fr) fr.src = fr.src;
    return;
  }
  SHOP_TAB = b.getAttribute("data-shoptab");
  localStorage.setItem("shopTab", SHOP_TAB);
  shopShow(true);
});
