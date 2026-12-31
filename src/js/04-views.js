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
/* A day off: the truck's cells are red-striped (td.offday) and its word (OFF, PTO, or whatever was typed over it) sits in
   the middle row of that day, centered, the same on every screen (Scheduler, Current Week, the drivers' and bag plant
   pages). The word is the day's own note (truck_off_days.note), typed right in the cell (offDayType). */
function offWord(t) { return window.Dept12OffWord(t); }   // "OFF" / "PTO" when that is all the text says, else ""
function dayOffWord(truckDay) {
  var note = String(OFFDAYS[truckDay] || "").trim();
  // Days brought in from the old spreadsheets carry its own wording ("sheet2025: ..."): only OFF or PTO is shown from those.
  var m = /^sheet\d{4}:\s*(.*)$/i.exec(note);
  return offWord(m ? m[1] : note) || (m ? "" : note) || "OFF";
}
window.dept12DayOffWord = function (truckId, ds) { return OFFDAYS[truckId + "|" + ds] ? dayOffWord(truckId + "|" + ds) : ""; };   // for Publish
function offMidSlot(ds) { return Math.ceil(Math.max(3, DAYSLOT[ds] || 0, DAYADD[ds] || 0) / 2); }
/* Time off can be designed (paid holidays): the cell's own fill replaces the stripes, and its text color, font, size and italic
   go on the word. Nothing chosen = the red stripes, as always. v = the cell (CELLS[key]); max = the largest text a small box takes. */
function offFill(v) { var f = v && !v.oid && v.fmt && v.fmt.fill; return isHex(f) ? f : ""; }
function offLabelHtml(t, v, max) {
  var f = (v && !v.oid && v.fmt) || {}, fill = offFill(v), size = parseInt(f.size, 10), st = "";
  if (isHex(f.text)) st += "color:" + f.text + ";"; else if (fill) st += "color:" + textOn(fill) + ";";
  if (f.italic) st += "font-style:italic;";
  if (size > 0) st += "font-size:" + Math.min(size, max || size) + "px;";
  if (cssFont(f.font)) st += "font-family:" + cssFont(f.font) + ";";
  return '<div class="off-label"' + (st ? ' style="' + st + '"' : "") + ">" + esc(t) + "</div>";
}
function offLabelFor(key) {
  var p = key.split("|"), day = p[0] + "|" + p[1];
  return OFFDAYS[day] && +p[2] === offMidSlot(p[1]) ? offLabelHtml(dayOffWord(day), CELLS[key]) : "";
}
/* One row of a day off on a driver's tab (driver.js offTabHtml draws the same): the row's own look. A letter or two typed in the row
   is one piece of a word spelled across cells, which means nothing on one driver's tab, so the day's word shows instead. */
function offTabCell(key, word, attrs) {
  var v = CELLS[key], t = v && !v.oid ? String(v.text || "").trim() : "", fill = offFill(v);
  return "<div" + attrs + (fill ? ' style="background:' + fill + ";color:" + textOn(fill) + '"' : "") + ">" + offLabelHtml(t.length > 2 ? t : word, v, 30) + "</div>";
}
/* One cell marked off (a partial day off): fmt.off on that cell's own schedule note, set from the right-click menu.
   It gets the same stripes and word as a whole day off, in that cell only, and publishes that way. Typing just OFF or PTO in
   an ordinary cell does the same (publish-schedule.js reads it the same way). */
function cellIsOff(key) { var v = CELLS[key], f = (v && v.fmt) || {}; return !!(v && !v.oid && (f.off || (offWord(v.text) && !f.drop && !f.pick))); }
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
  if (cellIsOff(key)) return offLabelHtml((v.text || "").trim() || "OFF", v);
  // anything typed on a day off takes the day's own look; a cell that is only colored still shows the day's word
  if (!dropH && OFFDAYS[key.split("|").slice(0, 2).join("|")]) return (v.text || "").trim() ? offLabelHtml(v.text.trim(), v) : offLabelFor(key);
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
  var cn = [cls, off || cellOff ? "offday" : ""].filter(Boolean).join(" "), own = off || cellOff ? offFill(cv) : "";   // time off with its own fill: no stripes
  return '<td data-key="' + key + '"' +
    (cn ? ' class="' + cn + '"' : "") + (off ? ' title="' + esc(off) + '"' : "") +
    (own ? ' style="background-image:none;background-color:' + own + '"' : fill ? ' style="background-color:' + fill + '"' : "") +   // not shorthand: keeps CSS background-clip (D73)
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
      route = [locChipName(first) || "?", locChipName(ld) || "?", stops.length + " stops"];
    } else {
      var pl = locById(o.pickup_location_id) || {}, dl = locById(o.delivery_location_id) || {};
      route = [locChipName(pl) || "?", locChipName(dl) || "?", ""];
    }
    var appt = apptHas(o.id), edge = dcolor || "var(--ext)";
    return wrap(" xchip" + (dcolor ? " tinted" : "") + (appt ? " has-appt" : ""),
      "--edge:" + edge + (dcolor ? ";background:color-mix(in srgb," + dcolor + " 17%,var(--panel))" : ""),
      (appt ? '<span class="appt-ind">APPT</span>' : "") + '<div class="who">' + esc(o.broker_name || "(no customer)") + "</div>" +
      '<div class="meta meta-2line meta-route">' + chipRouteHtml(route[0], route[1], route[2]) + "</div>" + note);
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
/* What the Scheduler last drew, so a save or a live update changes only what is different on the board instead of building it all
   again (schedRefresh): the header row, each day's shape (rows, weekend open or closed) and date cell, and every cell. */
var SCHED_DRAWN = { head: "", days: {}, cells: {} }, SCHED_STALE = false;
function schedDay(ds) {
  var dow = new Date(ds + "T00:00:00Z").getUTCDay(), isWeekend = dow === 0 || dow === 6;
  /* Saturday/Sunday are compact gray rows until activated or a load / typed note is on them (weekendOpen). A closed
     weekend is one row, whatever colors are on its cells. */
  var collapsed = isWeekend && !weekendOpen(ds);
  var slots = collapsed ? Math.max(1, DAYADD[ds] || 0) : Math.max(3, DAYSLOT[ds] || 0, DAYADD[ds] || 0);
  var dn = dayNote(ds);
  return { slots: slots,
    cls: (ds === TODAY ? "today " : "") + (ds < TODAY ? "past " : "") + (collapsed ? "weekend-collapsed" : "slotrow"),
    head: '<td class="rowhd' + (dn ? " has-daynote" : "") +
      '" rowspan="' + slots + '" id="row-' + ds + '"' + (dn ? ' title="' + esc([dn.text, dn.driver_text ? "For drivers: " + dn.driver_text : ""].filter(Boolean).join("\n")) + '"' : "") +
      '><span class="dwk">' + DOW[dow] + '</span><br><span class="dnum">' + ds.slice(8) +
      '</span><br><span class="trk">' + isoToMdy(ds) + "</span>" + holidayHtml(ds) +
      (dn && dn.text ? '<div class="daynote-txt">' + esc(dn.text) + '</div>' : "") +
      (dn && dn.driver_text ? '<div class="daynote-txt daynote-drv"><span>Drivers</span>' + esc(dn.driver_text) + '</div>' : "") + "</td>" };
}
// One Scheduler cell as it should look now (tid: a truck, or the outside-carrier lane).
function schedCellNow(tid, ds, s) {
  var key = cellKey(tid, ds, s);
  return tid === CARRIER_TID ? schedCellHtml(key, null, false, "carriercell") : schedCellHtml(key, OFFDAYS[tid + "|" + ds]);
}
function schedLanes() { return DB.trucks.map(function (t) { return t.id; }).concat([CARRIER_TID]); }
/* One day's rows; what it draws is noted in SCHED_DRAWN. */
function schedDayHtml(ds) {
  var day = schedDay(ds), lanes = schedLanes(), h = "";
  SCHED_DRAWN.days[ds] = { shape: day.slots + "|" + day.cls, head: day.head };
  for (var s = 1; s <= day.slots; s++) {
    h += '<tr class="' + day.cls + (s === 1 ? " dstart" : "") + '">' + (s === 1 ? day.head : "");
    lanes.forEach(function (tid) { h += (SCHED_DRAWN.cells[cellKey(tid, ds, s)] = schedCellNow(tid, ds, s)); });
    h += "</tr>";
  }
  return h;
}
/* HTML for one month's rows (a month header + its day/slot rows). */
function schedMonthHtml(mStart) {
  var y = mStart.getUTCFullYear(), mo = mStart.getUTCMonth(), cols = DB.trucks.length + 1;
  var h = '<tr class="monthrow"><td colspan="' + (cols + 1) + '">' + MON[mo] + " " + y + "</td></tr>";
  for (var d = new Date(Date.UTC(y, mo, 1)); d.getUTCMonth() === mo; d.setUTCDate(d.getUTCDate() + 1)) h += schedDayHtml(iso(d));
  return h;
}
/* Brings the board that is already on screen up to date, touching only the days and cells that differ (no flash, the scroll
   position and the selected cell stay). False when the trucks themselves changed: then it has to be built again. */
function schedRefresh() {
  if (!schedNode || schedHeadHtml() !== SCHED_DRAWN.head) return false;
  var lanes = schedLanes();
  [].forEach.call(schedNode.querySelectorAll("td.rowhd"), function (td) {
    var ds = td.id.slice(4), was = SCHED_DRAWN.days[ds] || {}, day = schedDay(ds), tr = td.parentNode;
    if (was.shape !== day.slots + "|" + day.cls) {
      var old = [], n = td.rowSpan || 1;
      for (var x = tr; x && n > 0; x = x.nextElementSibling, n--) old.push(x);
      tr.insertAdjacentHTML("beforebegin", schedDayHtml(ds));
      old.forEach(function (r) { r.remove(); });
      return;
    }
    if (was.head !== day.head) { was.head = day.head; td.outerHTML = day.head; }
    for (var s = 1; s <= day.slots && tr; s++, tr = tr.nextElementSibling) {
      for (var i = 0; i < lanes.length; i++) {
        var key = cellKey(lanes[i], ds, s);
        if (SCHED_DRAWN.cells[key] !== schedCellNow(lanes[i], ds, s)) repaintTd(tr.cells[i + (s === 1 ? 1 : 0)], key);
      }
    }
  });
  return true;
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
function schedHeadHtml() {
  var h = '<table class="grid" id="sched-table" style="width:' + (88 + (DB.trucks.length + 1) * PREFS.colWidth) + 'px"><thead><tr>' +
       '<th class="corner"><span class="lbl">Date</span></th>';
  DB.trucks.forEach(function (t) {
    h += '<th class="trkcol' + dcClass(t) + '" draggable="true" data-truckid="' + t.id + '" style="' + dcStyle(t) + 'width:var(--col-w,150px)">' +
      truckColHeader(t) + "</th>";
  });
  // Outside-carrier lane (D115) is always last, not part of DB.trucks and
  // not draggable — it's not a real truck to reorder among the fleet.
  return h + '<th class="trkcol carriercol" style="width:var(--col-w,150px)">' + carrierColHeader() + "</th></tr></thead>";
}
function buildScheduler() {
  if (!SCHED_WIN) schedWinInit();
  SCHED_DRAWN = { head: schedHeadHtml(), days: {}, cells: {} };
  var h = SCHED_DRAWN.head + '<tbody id="sched-body">';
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
    repaintTd(td, key);
  });
}
// One table cell (Scheduler or Current Week) drawn again in place.
function repaintTd(td, key) {
  var c = td.querySelector(".cell");
  if (c) { c.innerHTML = cellInner(key, !!td.closest(".cw-drv")); c.style.cssText = cellBorderCss(CELLS[key]); }
  var p = key.split("|"), cv = CELLS[key], off = OFFDAYS[p[0] + "|" + p[1]];
  var cellOff = cellIsOff(key);
  var own = off || cellOff ? offFill(cv) : "", fill = own || ((cv && !cv.oid && !cellOff) ? effFill(cv) : "");
  td.classList.toggle("offday", !!off || cellOff);
  if (off) td.setAttribute("title", off); else td.removeAttribute("title");
  td.style.background = "";                    // clear any prior shorthand
  if (own) td.style.backgroundImage = "none";
  td.style.backgroundColor = fill || "";       // background-color keeps CSS background-clip (D73)
  if (schedNode && schedNode.contains(td)) SCHED_DRAWN.cells[key] = schedCellNow(p[0], p[1], p[2]);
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
  var oidAt = {}, ext = {}, bagRoute = {}, stopSig = {};   // stopSig: a bag order's extra stops (they aren't in its chip text)
  ((raw && raw.orders) || []).forEach(function (o) { if (o.kind === "external" && !o.is_transfer) ext[o.id] = true; if (o.kind === "internal" && !o.is_transfer && o.route_mode === "custom") bagRoute[o.id] = true; });
  ((raw && raw.loads) || []).forEach(function (l) {
    if ((l.order_ids || []).length && bagRoute[l.order_ids[0]]) stopSig[l.order_ids[0]] = ((raw && raw.stops) || []).filter(function (x) { return x.load_id === l.id; })
      .sort(function (x, y) { return x.sequence - y.sequence; }).map(function (x) { return [x.stop_type, x.location_id || "", x.notes || ""].join(">"); }).join(";");
    if ((l.order_ids || []).length) oidAt[(l.truck_id || "") + "|" + String(l.scheduled_date).slice(0, 10) + "|" + l.slot] = l.order_ids[0];
  });
  // an external load's first line is "Broker - Rexius Order: … | Load: …": the numbers in it go out live, so it isn't compared
  function core(oid, chip) { var ln = String(chip || "").split("\n"); if (ext[oid]) ln.shift(); return ln.join("\n"); }
  // a day off's look, in a fixed order (the database hands its fields back in its own)
  function look(l) { return l ? [l.fill, l.text_color, l.font, l.size, l.italic].map(function (x) { return x || ""; }).join("|") : ""; }
  function add(t, rows) {
    (rows || []).forEach(function (r) {
      var key = (t.truck_id || "") + "|" + r.date + "|" + r.slot, oid = oidAt[key];
      if (oid) { out.loads[oid] = (out.loads[oid] ? out.loads[oid] + "~" : "") + key + "|" + (r.color || "") + "|" + core(oid, r.chip) + (stopSig[oid] || ""); return; }
      if (r.off) {   // the day's word, and what each row adds to it (its own look or text)
        var ok = "off|" + (t.truck_id || "") + "|" + r.date;
        out.cells[ok] = (out.cells[ok] || r.chip || "OFF") + (r.look || r.off_text ? "~" + r.slot + JSON.stringify([look(r.look), r.off_text || ""]) : "");
        return;
      }
      if (r.chip || r.color || r.off_cell || r.po_number || r.delivery_number)
        out.cells[key] = JSON.stringify([r.chip || "", r.color || "", !!r.off_cell, r.po_number || "", r.delivery_number || ""].concat(r.look ? [look(r.look)] : []));
    });
  }
  (p.drivers || []).forEach(function (t) { out.trucks[t.truck_id] = [t.driver, t.truck, t.equipment_type, t.driver_color].join("|"); add(t, t.rows); });
  Object.keys(p.day_notes || {}).forEach(function (d) { out.cells["daynote|" + d] = p.day_notes[d]; });   // a date's note for drivers
  if (p.outside) add({ truck_id: null }, p.outside.rows);
  Object.keys(p.docs || {}).forEach(function (id) { out.docs[id] = (p.docs[id] || []).map(function (x) { return x.id; }).sort().join(","); });
  return out;
}
function pubDiff(pub, now) {
  var a = pubItems(pub && pub.payload, pub && pub.raw), b = pubItems(now && now.payload, now && now.raw);
  var orders = {}, n = { loads: 0, cells: 0, offs: 0, trucks: 0, docs: 0, days: 0, notes: 0 };
  function each(x, y, fn) { var k = {}; Object.keys(x).forEach(function (i) { k[i] = 1; }); Object.keys(y).forEach(function (i) { k[i] = 1; }); Object.keys(k).forEach(function (i) { if (x[i] !== y[i]) fn(i); }); }
  each(a.loads, b.loads, function (id) { n.loads++; orders[id] = 1; });
  var cells = {}, same = {};
  each(a.cells, b.cells, function (k) { if (k.indexOf("off|") === 0) n.offs++; else if (k.indexOf("daynote|") === 0) n.notes++; else { n.cells++; cells[k] = 1; } });
  Object.keys(a.cells).forEach(function (k) { if (a.cells[k] === b.cells[k]) same[k] = 1; });   // drivers have this cell exactly as it is now
  each(a.trucks, b.trucks, function () { n.trucks++; });
  each(a.docs, b.docs, function (id) { n.docs++; orders[id] = 1; });
  if (a.days !== b.days) n.days = 1;
  var parts = [], say = function (c, one, many) { if (c) parts.push(c + " " + (c === 1 ? one : many)); };
  say(n.loads, "load", "loads"); say(n.cells, "cell", "cells"); say(n.offs, "day off", "days off"); say(n.trucks, "truck", "trucks");
  say(n.docs, "paperwork change", "paperwork changes"); say(n.notes, "date note", "date notes"); if (n.days) parts.push("the days shown");
  return { n: n.loads + n.cells + n.offs + n.trucks + n.docs + n.days + n.notes, detail: parts.join(", "), orders: Object.keys(orders), cells: cells, same: same };
}
function pubRefresh(force) {
  if (!lastPushMs()) { PUB.base = 0; PUB.n = null; pubPaint(); return; }
  clearTimeout(PUB.timer);
  PUB.timer = setTimeout(pubCompare, force ? 300 : 2500);   // a few seconds after edits stop
}
function pubCompare() {
  if (PUB.busy) { PUB.again = true; return; }
  PUB.busy = true;
  api("publish/compare", { start_date: CW_START, days: CW_DAYS, truck_days: pubCustom() }).then(function (r) {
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
        '</span><br><span class="dnum">' + ds.slice(8) + "</span>" + holidayHtml(ds) +
        (dayNote(ds) && dayNote(ds).driver_text ? '<div class="daynote-txt daynote-drv">' + esc(dayNote(ds).driver_text) + "</div>" : "") + "</td>";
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
function currentWeekDates(n) {
  var out = [], d = new Date(CW_START + "T00:00:00Z"), guard = 0;
  n = n || CW_DAYS;   // a driver on their own number of days (Publish settings) passes it
  while (out.length < n && guard++ < 45) {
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
  // its appointments, worded like an external load's; a side on its own Load / Deliver half is left off, as on the driver's page
  // (with extra stops, every stop is listed in order: bagStopPlace)
  var bst = o.route_mode === "custom" ? orderStops(o.id) : [], bn = { pickup: 0, delivery: 0 }, bt = routeCounts(o.id);
  var apHtml = (bst.length ? bst.map(function (s) { return { w: s.stop_type === "pickup" ? "pick" : "drop", t: s.notes, at: bagStopPlace(o, s), n: bt[s.stop_type] > 1 ? " " + ++bn[s.stop_type] : "" }; })
    : ["pick", "drop"].map(function (w) { return { w: w, t: apptGet(o.id, w), n: "" }; })).map(function (a) {
    if ((!a.t && !a.at) || Object.keys(CELLS).some(function (k) { return dropOf(k) === o.id && legWhich(k) === a.w; })) return "";
    return '<div class="ls"><b>' + (a.w === "pick" ? "PICK" : "DROP") + a.n + ":</b> " + esc(a.at || "") + (a.t ? ' <span class="appt">APPT ' + esc(a.t) + "</span>" : "") + "</div>";
  }).join("");
  if (apHtml) apHtml = '<div style="margin-top:6px">' + apHtml + "</div>";
  return { html: esc(text).replace(/(\b07-\d{4}-\d{4}\b)/g, "<b>$1</b>") + apHtml + flagHtml,
    color: loc ? (DV_LEGEND[(loc.timing_window || "") + "|" + !!loc.is_umatilla] || null) : null };
}
// A stop on a bag (07) order with extra stops, as the driver reads it: a store on the order's paperwork is its name and city; any other place
// gets its address and phone too; a pick with no place is the bag plant. The same words as driver.js bagStopText.
function bagStopPlace(o, s, store) {
  var l = s.location_id ? locById(s.location_id) : null;
  if (!l) return s.stop_type === "pickup" ? "Bag Plant" : o.customer_name || "";
  if (l.party_id) return [l.name, l.city].filter(Boolean).join(", ");
  return dvPlace(l) + (l.phone ? ", " + String(l.phone).trim() : "");
}
// One side's appointment: on a multi-stop route it is typed on the stop itself (the first pick, the last drop).
function legApptText(o, which) {
  var st = o.route_mode === "custom" ? orderStops(o.id) : [];
  if (!st.length) return apptGet(o.id, which);
  var side = st.filter(function (s) { return s.stop_type === (which === "pick" ? "pickup" : "delivery"); }), x = side[which === "pick" ? 0 : side.length - 1];
  return x && x.notes ? String(x.notes) : "";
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
  if (!isExt(o) && o.route_mode === "custom") return loadMapsAll(o).map(function (m) { return { k: m.id, label: m.label, url: dvMapImg((locById(m.id) || {}).map_url), name: m.name }; });
  var loc = !isExt(o) && o.customer_party_id ? locFor(o.customer_party_id) : null, u = dvMapImg(loc && loc.map_url);
  return u ? [{ k: "store", label: "Store Map", url: u, name: o.customer_name || "Store" }] : [];
}
/* Every map on file for a load's places, for the side window: each pickup and drop of an external load (every stop of a
   multi-stop route) or internal freight, and a bag order's store (every stop's when it has extra stops). Same full-screen viewer as the drivers' Store Map. */
function loadMapsAll(o) {
  if (!o) return [];
  var out = [], seen = {}, add = function (lid, label) {
    var l = lid ? locById(lid) : null, u = l ? dvMapImg(l.map_url) : "";
    if (u && !seen[lid]) { seen[lid] = 1; out.push({ id: lid, label: label, name: l.name || label }); }
  };
  if (!isExt(o) && !o.is_transfer && o.route_mode !== "custom") { var sl = o.customer_party_id ? locFor(o.customer_party_id) : null; if (sl) add(sl.id, "Store Map"); return out; }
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
// A half of a load with extra stops: every stop on its side, in order ("" for a normal pick and drop), as on the driver's page (sideLines).
function sideLinesHtml(o, which) {
  var st = o.route_mode === "custom" ? orderStops(o.id).filter(function (s) { return (s.stop_type === "pickup") === (which === "pick"); }) : [], bag = o.kind === "internal" && !o.is_transfer;
  var store = bag && o.customer_party_id ? locFor(o.customer_party_id) : null;
  return st.map(function (s, i) {
    return "<b>" + (which === "pick" ? "PICK" : "DROP") + (st.length > 1 ? " " + (i + 1) : "") + ":</b> " +
      (bag ? esc(bagStopPlace(o, s, store)) : esc(dvPlace(locById(s.location_id))) + dvPhone(o, s.location_id)) + (s.notes ? ' <span class="appt">APPT ' + esc(s.notes) + "</span>" : "");
  }).join("<br>");
}
function dvSlotCellsHtml(key) {
  var dro = dropOf(key) && order(dropOf(key));
  if (dro) {   // a drop day: the drop card the driver gets, and the load's numbers (edited on the load)
    var dwh = legWhich(key), dp = legPlace(dro, dwh), dsc = [dp.city, dp.state].filter(Boolean).join(", "), dap = legApptText(dro, dwh), dbag = dro.kind === "internal" && !dro.is_transfer, dmore = sideLinesHtml(dro, dwh);
    return '<div class="dv-cell" data-key="' + key + '" draggable="true" data-half="' + key + '" style="cursor:grab" title="Drag to move this half"><div class="load-txt unfilled">' + (String(CELLS[key].text || "").trim() ? '<div class="drop-note">' + esc(CELLS[key].text) + "</div>" : "") +
      '<span class="drop-tag">' + legTag(legWhich(key)) + "</span>" + (dro.is_transfer ? "" : "<b>Broker/Customer:</b> ") + esc(dwh === "pick" && dbag ? String(dropWho(dro)).toUpperCase() : dropWho(dro)) + "<br>" +
      (dmore ? (dbag ? "<b>" + esc(dro.rexius_order_no || "no order #") + "</b><br>" : "") + dmore : dwh === "pick" && dbag ? "<b>" + esc(dro.rexius_order_no || "no order #") + "</b>" + (dap ? '<br><b>PICK:</b> <span class="appt">APPT ' + esc(dap) + "</span>" : "") :   // a bag order loads at the plant: its number and its appointment, no PICK place
      "<b>" + (dwh === "pick" ? "PICK:" : "DROP:") + "</b> " + esc([dp.name, dp.address, dsc].filter(Boolean).join(", ") || "(not set on the load)") +
      dvPhone(dro, dp.id) + (dap ? ' <span class="appt">APPT ' + esc(dap) + "</span>" : "")) +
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
    var oh = '<div class="off-hatch"' + (offFill(v) ? ' style="background:' + offFill(v) + '"' : "") + "></div>";
    return offTabCell(key, (v.text || "").trim() || "OFF", ' class="dv-cell dv-typed off-hatch" data-key="' + key + '"') + oh + oh + oh + oh + oh + oh;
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
  var dates = currentWeekDates(pubDaysFor(dvTruck.id));   // their own number of days when Publish settings gives them one
  // Every slot renders (an empty slot is still a drop target), with a day bar
  // between days exactly like the driver's page.
  for (var i = 0; i < dates.length; i++) {
    var day = dates[i], ds = iso(day);
    h += '<div class="day-bar' + (ds === TODAY ? " today" : "") + '" id="d-' + ds + '"><span class="dwk">' + DOW[day.getUTCDay()] +
      '</span><span class="dnum">' + isoToMdy(ds) + "</span>" + (holidayOf(ds) ? '<span class="holiday-tag">' + esc(holidayOf(ds)) + "</span>" : "") + (ds === TODAY ? '<span class="today-tag">Today</span>' : "") +
      (dayNote(ds) && dayNote(ds).driver_text ? '<div class="day-note">' + esc(dayNote(ds).driver_text) + "</div>" : "") + "</div>";
    if (OFFDAYS[dvTruck.id + "|" + ds]) {   // a day off: every row of the day says OFF (or PTO, ...), each under its own time label
      for (var so = 1, nO = Math.max(3, DAYSLOT[ds] || 0); so <= nO; so++) h += offTabCell(cellKey(dvTruck.id, ds, so), dayOffWord(dvTruck.id + "|" + ds), ' class="off-cell off-hatch" data-slot="' + (window.Dept12SlotName ? window.Dept12SlotName(so - 1, nO) : "") + '"');
      continue;
    }
    // 3 rows, or as many as the day has on the Scheduler (a 4th row shows here and on the driver's own page).
    for (var s = 1, nS = Math.max(3, DAYSLOT[ds] || 0); s <= nS; s++) h += dvSlotCellsHtml(cellKey(dvTruck.id, ds, s));
  }
  // Loads that go out early: picked up (a Load half) in these days, sitting on a later day. That day shows with only that load.
  var ahead = aheadForWindow(dates.map(function (x) { return iso(x); }))[dvTruck.id] || {};
  Object.keys(ahead).sort().forEach(function (ads) {
    var ad = new Date(ads + "T00:00:00Z");
    h += '<div class="day-bar" id="d-' + ads + '"><span class="dwk">' + DOW[ad.getUTCDay()] + '</span><span class="dnum">' + isoToMdy(ads) +
      '</span><span class="holiday-tag" title="This day is past what drivers see, but this load is picked up before then, so it goes out with Publish">Goes out with its pickup</span></div>';
    Object.keys(ahead[ads]).sort(function (a, b) { return a - b; }).forEach(function (sl) { h += dvSlotCellsHtml(cellKey(dvTruck.id, ads, +sl)); });
  });
  h += "</div></div></div>";
  return h;
}
