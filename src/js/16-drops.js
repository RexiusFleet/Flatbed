
/* ── Load and Deliver halves (2026-12-09) ─────────────────────────────────
   A load that runs into another day (picked up 12/8, delivered 12/9), a load another driver finishes (a trailer swap), or one
   picked up ahead of time: right-click the load > Load (its pickup) or Deliver Load (its drop); the next right-click only
   offers Paste Load / Paste Drop (or Cancel). Or use the load's side window. The cell shows a half chip under whatever is
   typed in it (the typed text is the note for the driver), linked to the load: fmt.pick = order id for a Load, fmt.drop for a
   Deliver. Publish sends it as a card on that driver's page: the pickup or delivery name, address, phone and appointment, the
   load's numbers and Dispatch Note, and Scan POD (saved to the load). It is not a second load: miles, billing and the trackers
   don't count it. (Named "drop" in the code because Deliver came first.) */
var DROP_CLIP = null;   // { oid, which: "pick" | "drop" } after Load / Deliver Load, until it is pasted or cancelled
// The load a half in this cell belongs to (either kind), and which kind it is.
function dropOf(key) {
  var cv = CELLS[key];
  return cv && !cv.oid && cv.fmt ? (cv.fmt.drop || cv.fmt.pick || null) : null;
}
function legWhich(key) { var cv = CELLS[key]; return cv && cv.fmt && cv.fmt.pick && !cv.fmt.drop ? "pick" : "drop"; }
function legTag(which) { return which === "pick" ? "LOAD" : "DELIVER"; }
function locOut(loc, fallbackName) {
  loc = loc || {};
  return { id: loc.id || null, name: loc.name || fallbackName || "", address: loc.address || "", city: loc.city || "", state: loc.state || "",
           phone: loc.phone || "", map_url: loc.map_url || "" };
}
// Where the load is delivered: its Drop, the last drop of a multi-stop route, or a bag order's store.
function dropPlace(o) {
  var loc = null;
  if (!o) return {};
  if (o.route_mode === "custom") {
    var ds = orderStops(o.id).filter(function (s) { return s.stop_type === "delivery"; });
    if (ds.length) loc = locById(ds[ds.length - 1].location_id);
  }
  if (!loc && o.delivery_location_id) loc = locById(o.delivery_location_id);
  if (!loc && o.kind === "internal" && !o.is_transfer && o.customer_party_id) loc = locFor(o.customer_party_id);
  return locOut(loc, o.kind === "internal" && !o.is_transfer ? o.customer_name : "");
}
// Where the load is picked up: its Pickup, or the first pickup of a multi-stop route.
function pickPlace(o) {
  var loc = null;
  if (!o) return {};
  if (o.route_mode === "custom") {
    var ps = orderStops(o.id).filter(function (s) { return s.stop_type === "pickup"; });
    if (ps.length) loc = locById(ps[0].location_id);
  }
  if (!loc && o.pickup_location_id) loc = locById(o.pickup_location_id);
  return locOut(loc, "");
}
function legPlace(o, which) { return which === "pick" ? pickPlace(o) : dropPlace(o); }
function dropWho(o) { return o.is_transfer ? (o.notes || "Internal Freight") : isExt(o) ? (o.broker_name || "(no customer)") : (o.customer_name || "(no customer)"); }
function legAddress(p) { return [p.name, p.address, [p.city, p.state].filter(Boolean).join(", ")].filter(Boolean).join(", "); }
function dropLabel(o, which) {
  var p = legPlace(o, which || "drop");
  return [p.name, [p.city, p.state].filter(Boolean).join(", ")].filter(Boolean).join(" · ") || dropWho(o);
}
// The numbers line, like a load chip's: Load # and Rexius Order on an external load, the order # on a bag order, IF # on internal freight.
// One short line: "Load # · Rexius Order" on an external load (labels are in the tooltip and on the driver's card).
function legNumsText(o) {
  if (o.is_transfer) return "";   // Internal Freight: no number line (the IF # isn't needed here)
  if (isExt(o)) return [o.broker_load_no || "no load #", o.rexius_order_no || "no order #"].join(" \u00b7 ");
  return o.rexius_order_no || "no order #";
}
// The arrow points at the full load: down when it is on a later day, up when it is on an earlier day, sideways on the same day.
// None when the load isn't on the board (Staging). Worked out live, so moving the load flips it.
function legArrow(oid, key) {
  var at = placement()[oid]; if (!at || !key) return "";
  var d0 = String(at).split("|")[1], d1 = String(key).split("|")[1];
  return d0 > d1 ? "\u2193" : d0 < d1 ? "\u2191" : "\u2192";
}
// The bottom half of the cell (whatever is typed in the cell shows above it). With `note`: one chip, the note inside on top,
// the way drivers see it (Current Week). Same outline and color strip as a load chip, colored like the load would be in that
// cell: an external load in the truck's driver color (the tint of a published load), a bag order or Internal Freight in its fill.
function dropChipHtml(o, note, key) {
  var which = key ? legWhich(key) : "drop", st, cls = "dropchip" + (o.is_transfer ? " leg-xfer" : "");   // leg-xfer: the whole Load Info shows   // kept short on purpose: it is not the full load (the address is on the driver's card)
  var t = key ? truckById(String(key).split("|")[0]) : null, dc = t && isHex(t.driver_color) ? t.driver_color : "";
  // lighter than the load itself: a half never reads as a second load (dashed outline, striped strip, softer fill)
  if (isExt(o) && !o.is_transfer) st = "--edge:" + (dc || "var(--ext)") + (dc ? ";background:color-mix(in srgb," + dc + " 9%,var(--panel))" : "");
  else {
    var f = o.is_transfer ? transferChipColor(o) : designationColor(o);
    // a bag order keeps its store's color and Internal Freight its load color, at full strength like the load itself;
    // the striped strip is drawn in the text color so it still shows on the fill
    var tc = isHex(f) ? textOn(f) : "";
    st = isHex(f) ? "--edge:color-mix(in srgb," + tc + " 45%,transparent);background:" + f + ";color:" + tc : "--edge:var(--rule-2)";
  }
  return '<div class="' + cls + '" style="' + st + '" title="' + (which === "pick" ? "Load (pickup) for " : "Deliver for ") + esc(orderLabel(o)) +
    '. Click to open the load, right-click for more">' +
    (note && String(note).trim() ? '<div class="drop-note">' + esc(note) + "</div>" : "") +
    '<div class="who"><span class="drop-tag leg-tag">' + legTag(which) + (legArrow(o.id, key) ? " " + legArrow(o.id, key) : "") + "</span>" + esc(dropWho(o)) + "</div>" +
    (legNumsText(o) ? '<div class="meta leg-nums">' + esc(legNumsText(o)) + "</div>" : "") + "</div>";   // no APPT / TARP / CURTAIN VAN boxes here: drivers get those
}
function dropCellFree(key) {
  var p = key.split("|"), cv = CELLS[key];
  if (OFFDAYS[p[0] + "|" + p[1]]) return false;
  return !(cv && (cv.oid || (cv.fmt && (cv.fmt.off || cv.fmt.drop || cv.fmt.pick))));   // a typed note is fine: it stays on top, the half goes under it
}
function dropTruckName(tid) { var t = truckById(tid); return t ? (dFirst(t.driver_name) || "Truck " + t.number) + (t.number ? " (" + t.number + ")" : "") : "Truck"; }
function legPatch(which, oid) { var p = {}; p[which] = oid; return p; }
// Put a Load or Deliver for this order in a cell. One Undo takes it back off.
function placeDrop(key, oid, which) {
  which = which || "drop";
  var o = order(oid), word = which === "pick" ? "Load" : "Drop";
  if (!o) { toast("That load isn't on file any more.", true); return Promise.resolve(false); }
  if (!dropCellFree(key)) { toast("Pick a cell with no load, load / drop half or day off in it.", true); return Promise.resolve(false); }
  var t = { key: key };
  function put() { return fmtApply(t, legPatch(which, oid), false).then(function () { dropRefresh(oid); }); }
  function take() { return fmtApply(t, legPatch(which, null), false).then(function () { dropRefresh(oid); }); }
  return put().then(function () {
    histPush("add " + word.toLowerCase(), take, put);
    var p = key.split("|");
    toast(word + " added: " + dropTruckName(p[0]) + ", " + isoToMdy(p[1]).slice(0, 5) + ". Drivers see it after Publish.");
    return true;
  }).catch(function (e) { toast(e.message, true); return false; });
}
// Delete on a cell with a half: the whole cell (the typed note and the half) is cleared.
function dropClearOp(key) {
  var oid = dropOf(key); if (!oid) return null;
  var cv = CELLS[key], text = cv.text, fm = JSON.parse(JSON.stringify(cv.fmt || {})), rest = JSON.parse(JSON.stringify(fm)), t = { key: key };
  delete rest.drop; delete rest.pick;
  return { do: function () { return scheduleNote(key, "").then(function () { return fmtSetFull(t, rest); }).then(function () { dropRefresh(oid); }); },
           undo: function () { return scheduleNote(key, text).then(function () { return fmtSetFull(t, fm); }).then(function () { dropRefresh(oid); }); } };
}
// Remove load / Remove drop: the half comes off; anything typed in the cell stays.
function removeDrop(key) {
  var oid = dropOf(key); if (!oid) return;
  var which = legWhich(key), t = { key: key }, word = which === "pick" ? "Load" : "Drop";
  function take() { return fmtApply(t, legPatch(which, null), false).then(function () { dropRefresh(oid); }); }
  function put() { return fmtApply(t, legPatch(which, oid), false).then(function () { dropRefresh(oid); }); }
  take().then(function () { histPush("remove " + word.toLowerCase(), put, take); toast(word + " removed"); }).catch(function (e) { toast(e.message, true); });
}
function dropKeysFor(oid) { return Object.keys(CELLS).filter(function (k) { return dropOf(k) === oid; }).sort(function (a, b) { return a.split("|")[1] < b.split("|")[1] ? -1 : 1; }); }
// The side window's Load / Drop Days: where this load's halves are placed, and a quick way to add one.
function dropDaysHtml(oid) {
  var o = order(oid); if (!o) return "";
  var list = dropKeysFor(oid), at = placement()[oid], p = at ? at.split("|") : null;
  var day = p && p[1] ? iso(addDays(new Date(p[1] + "T00:00:00Z"), 1)) : iso(addDays(new Date(TODAY + "T00:00:00Z"), 1));
  var tid = p && DB.trucks.some(function (t) { return t.id === p[0]; }) ? p[0] : (DB.trucks[0] || {}).id;
  return '<div class="drop-days"><div class="sec-h">Load / Drop Days</div>' +
    (list.length ? list.map(function (k) {
      var q = k.split("|"), d = new Date(q[1] + "T00:00:00Z");
      return '<div class="drop-day-row"><span class="drop-tag">' + legTag(legWhich(k)) + "</span><span><b>" + DOW[d.getUTCDay()].charAt(0) + DOW[d.getUTCDay()].slice(1).toLowerCase() + " " +
        isoToMdy(q[1]).slice(0, 5) + "</b> · " + esc(dropTruckName(q[0])) + '</span><button class="btn sm del" data-dropdel="' + esc(k) + '">Remove</button></div>';
    }).join("") : '<p class="drop-hint">For a load picked up or delivered on another day, or by another driver: that driver gets a card with the pickup or delivery info, numbers and Scan POD.</p>') +
    '<div class="drop-add"><input type="text" inputmode="numeric" placeholder="MM/DD/YYYY" data-smartdate id="drop-day" data-last-iso="' + day + '" value="' + isoToMdy(day) + '">' +
    '<select id="drop-truck">' + DB.trucks.map(function (t) {
      return '<option value="' + t.id + '"' + (t.id === tid ? " selected" : "") + ">" + esc(dropTruckName(t.id)) + "</option>";
    }).join("") + "</select></div>" +
    '<div class="drop-add"><button class="btn sm" data-dropadd="' + oid + '" data-dropwhich="pick">Add Load Day</button>' +
    '<button class="btn sm" data-dropadd="' + oid + '" data-dropwhich="drop">Add Drop Day</button></div></div>';
}
function dropRefresh(oid) {
  var el = document.querySelector("#drawer .drop-days");
  if (el && DRAWER_OID === oid) el.outerHTML = dropDaysHtml(oid);
}
// Add Load Day / Add Drop Day: the first open row of that truck's day.
function dropAddFromDrawer(oid, which) {
  var di = $("#drop-day"), ts = $("#drop-truck"), ds = di && di.dataset.lastIso, tid = ts && ts.value;
  if (!ds || !tid) { toast("Pick a day and a truck.", true); return; }
  if (OFFDAYS[tid + "|" + ds]) { toast("That truck is off that day.", true); return; }
  var n = Math.max(3, DAYSLOT[ds] || 0, DAYADD[ds] || 0), key = null;
  for (var s = 1; s <= n && !key; s++) if (dropCellFree(cellKey(tid, ds, s))) key = cellKey(tid, ds, s);
  if (!key) { toast("That truck's day is full. Add a row on the Scheduler, or paste it into a cell.", true); return; }
  placeDrop(key, oid, which);
}
// Clicking a half opens its load in the side window.
document.addEventListener("click", function (e) {
  var c = e.target.closest && e.target.closest("#main .dropchip");
  var td = c && c.closest("td[data-key]"), oid = td && dropOf(td.dataset.key);
  if (oid && !(e.metaKey || e.ctrlKey || e.shiftKey)) openOrder(oid);
});
// Esc cancels a Load / Deliver Load that hasn't been put anywhere yet.
document.addEventListener("keydown", function (e) {
  if (e.key === "Escape" && DROP_CLIP && !$("#ctxmenu") && !$("#modal.on")) { DROP_CLIP = null; toast("Cancelled"); }
});
document.addEventListener("click", function (e) {
  var a = e.target.closest && e.target.closest("[data-dropadd],[data-dropdel]");
  if (!a) return;
  if (a.dataset.dropadd) dropAddFromDrawer(a.dataset.dropadd, a.dataset.dropwhich);
  else removeDrop(a.dataset.dropdel);
});
// Publish: a half whose load isn't in the published days still needs the load's details, in the same shape driver_week_data sends.
window.dept12DropOrders = function (ids) {
  return (ids || []).map(function (id) {
    var o = order(id); if (!o) return null;
    var pl = pickPlace(o), dp = dropPlace(o), il = o.customer_party_id ? locFor(o.customer_party_id) || {} : {};
    var dpt = o.transfer_department_id ? departmentById(o.transfer_department_id) || {} : {};
    var t = function (v) { return v == null ? null : String(v).slice(0, 5); };
    return {
      id: o.id, kind: o.kind, is_transfer: !!o.is_transfer, route_mode: "standard", rexius_order_no: o.rexius_order_no || null,
      broker_load_no: o.broker_load_no || null, notes: o.notes || null, driver_note: o.driver_note || null, po_number: o.po_number || null,
      delivery_number: o.delivery_number || null, pallet_count: o.pallet_count == null ? null : o.pallet_count, transfer_no: o.transfer_no || null,
      pick_appt_date: o.pick_appt_date || null, pick_appt_from: t(o.pick_appt_from), pick_appt_to: t(o.pick_appt_to),
      drop_appt_date: o.drop_appt_date || null, drop_appt_from: t(o.drop_appt_from), drop_appt_to: t(o.drop_appt_to),
      pick_appt_text: o.pick_appt_text || null, drop_appt_text: o.drop_appt_text || null,
      pickup_location_id: pl.id, delivery_location_id: dp.id, customer_location_id: il.id || null,
      customer_name: o.customer_name || null, broker_name: o.broker_name || null,
      transfer_department_name: o.transfer_department_name || null, transfer_department_color: transferChipColor(o) || dpt.color || null,
      pickup_name: pl.name || null, pickup_address: pl.address || null, pickup_city: pl.city || null, pickup_state: pl.state || null,
      pickup_phone: pl.phone || null, pickup_map_url: pl.map_url || null,
      delivery_name: dp.name || null, delivery_address: dp.address || null, delivery_city: dp.city || null, delivery_state: dp.state || null,
      delivery_phone: dp.phone || null, delivery_map_url: dp.map_url || null,
      cust_city: il.city || null, cust_state: il.state || null, cust_forklift: il.forklift || null, cust_timing: il.timing_window || null, cust_umatilla: !!il.is_umatilla
    };
  }).filter(Boolean);
};
