
/* ── Drop days (2026-12-09) ───────────────────────────────────────────────
   A load that runs into another day (picked up 12/8, delivered 12/9), or a load another driver finishes (a trailer swap):
   right-click the load > Copy Drop, then right-click an empty cell on any truck and day > Paste Drop. Or use Add Drop Day in
   the load's side window. The cell shows a DROP chip linked to the load. Publish sends it as a drop card on that driver's
   page: the delivery name, address and phone, the drop appointment, the load's numbers and its Dispatch Note, and Scan POD
   (saved to the load). A drop is kept as a schedule note on the cell: its text ("DROP: ...") is what older pages show, and
   fmt.drop links it to the order. It is not a second load: miles, billing and the trackers don't count it. */
var DROP_CLIP = null;   // the order id Copy Drop took
function dropOf(key) {
  var cv = CELLS[key];
  return cv && !cv.oid && cv.fmt && cv.fmt.drop ? cv.fmt.drop : null;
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
  loc = loc || {};
  return { id: loc.id || null, name: loc.name || (o.kind === "internal" && !o.is_transfer ? o.customer_name || "" : ""),
           address: loc.address || "", city: loc.city || "", state: loc.state || "", phone: loc.phone || "", map_url: loc.map_url || "" };
}
function dropWho(o) { return o.is_transfer ? (o.notes || "Internal Freight") : isExt(o) ? (o.broker_name || "(no customer)") : (o.customer_name || "(no customer)"); }
function dropLabel(o) {
  var p = dropPlace(o);
  return "DROP: " + ([p.name, [p.city, p.state].filter(Boolean).join(", ")].filter(Boolean).join(" · ") || dropWho(o));
}
// The bottom half of the cell (whatever is typed in the cell shows above it). With `note`: one chip, the note inside on top,
// the way drivers see it (Current Week).
// Colored like the load would be in that cell: an external load in the truck's driver color (the soft tint of a published load),
// a bag order or Internal Freight in its own fill.
function dropChipHtml(o, note, key) {
  var p = dropPlace(o), cs = [p.city, p.state].filter(Boolean).join(", "), st;
  var t = key ? truckById(String(key).split("|")[0]) : null, dc = t && isHex(t.driver_color) ? t.driver_color : "";
  if (isExt(o) && !o.is_transfer) st = "--edge:" + (dc || "var(--ext)") + (dc ? ";background:color-mix(in srgb," + dc + " 17%,var(--panel))" : "");
  else {
    var f = o.is_transfer ? transferChipColor(o) : designationColor(o);
    st = isHex(f) ? "--edge:" + f + ";background:" + f + ";color:" + textOn(f) : "--edge:var(--rule-2)";
  }
  return '<div class="dropchip" style="' + st + '" title="Drop for ' + esc(orderLabel(o)) + '. Click to open the load, right-click for more">' +
    (note && String(note).trim() ? '<div class="drop-note">' + esc(note) + "</div>" : "") +
    '<div class="who"><span class="drop-tag">DELIVER</span>' + esc(dropWho(o)) + "</div>" +
    '<div class="meta"><span>' + esc([p.name, cs].filter(Boolean).join(" · ") || "(no drop on the load)") + "</span></div>" +
    (o.rexius_order_no || o.broker_load_no ? '<div class="meta"><span class="nowrap">' + esc(o.rexius_order_no || o.broker_load_no) + "</span></div>" : "") + "</div>";
}
function dropCellFree(key) {
  var p = key.split("|"), cv = CELLS[key];
  if (OFFDAYS[p[0] + "|" + p[1]]) return false;
  return !(cv && (cv.oid || (cv.fmt && (cv.fmt.off || cv.fmt.drop))));   // a typed note is fine: it stays on top, the Deliver goes under it
}
function dropTruckName(tid) { var t = truckById(tid); return t ? (dFirst(t.driver_name) || "Truck " + t.number) + (t.number ? " (" + t.number + ")" : "") : "Truck"; }
// Put a drop for this order in an empty cell. One Undo takes it back off.
function placeDrop(key, oid) {
  var o = order(oid);
  if (!o) { toast("That load isn't on file any more.", true); return Promise.resolve(false); }
  if (!dropCellFree(key)) { toast("Pick a cell with no load, drop or day off in it.", true); return Promise.resolve(false); }
  var t = { key: key };
  function put() { return fmtApply(t, { drop: oid }, false).then(function () { dropRefresh(oid); }); }
  function take() { return fmtApply(t, { drop: null }, false).then(function () { dropRefresh(oid); }); }
  return put().then(function () {
    histPush("add drop", take, put);
    var p = key.split("|");
    toast("Drop added: " + dropTruckName(p[0]) + ", " + isoToMdy(p[1]).slice(0, 5) + ". Drivers see it after Publish.");
    return true;
  }).catch(function (e) { toast(e.message, true); return false; });
}
function dropClearOp(key) {
  var oid = dropOf(key); if (!oid) return null;
  var cv = CELLS[key], text = cv.text, fm = JSON.parse(JSON.stringify(cv.fmt || {})), rest = JSON.parse(JSON.stringify(fm)), t = { key: key };
  delete rest.drop;
  return { do: function () { return scheduleNote(key, "").then(function () { return fmtSetFull(t, rest); }).then(function () { dropRefresh(oid); }); },
           undo: function () { return scheduleNote(key, text).then(function () { return fmtSetFull(t, fm); }).then(function () { dropRefresh(oid); }); } };
}
// Remove deliver: the Deliver comes off; anything typed in the cell stays.
function removeDrop(key) {
  var oid = dropOf(key); if (!oid) return;
  var t = { key: key };
  function take() { return fmtApply(t, { drop: null }, false).then(function () { dropRefresh(oid); }); }
  function put() { return fmtApply(t, { drop: oid }, false).then(function () { dropRefresh(oid); }); }
  take().then(function () { histPush("remove drop", put, take); toast("Drop removed"); }).catch(function (e) { toast(e.message, true); });
}
function dropKeysFor(oid) { return Object.keys(CELLS).filter(function (k) { return dropOf(k) === oid; }).sort(function (a, b) { return a.split("|")[1] < b.split("|")[1] ? -1 : 1; }); }
// The side window's Drop Days: where this load's drop is placed, and a quick way to add one.
function dropDaysHtml(oid) {
  var o = order(oid); if (!o) return "";
  var list = dropKeysFor(oid), at = placement()[oid], p = at ? at.split("|") : null;
  var day = p && p[1] ? iso(addDays(new Date(p[1] + "T00:00:00Z"), 1)) : iso(addDays(new Date(TODAY + "T00:00:00Z"), 1));
  var tid = p && DB.trucks.some(function (t) { return t.id === p[0]; }) ? p[0] : (DB.trucks[0] || {}).id;
  return '<div class="drop-days"><div class="sec-h">Drop Days</div>' +
    (list.length ? list.map(function (k) {
      var q = k.split("|"), d = new Date(q[1] + "T00:00:00Z");
      return '<div class="drop-day-row"><span><b>' + DOW[d.getUTCDay()].charAt(0) + DOW[d.getUTCDay()].slice(1).toLowerCase() + " " + isoToMdy(q[1]).slice(0, 5) + "</b> · " +
        esc(dropTruckName(q[0])) + '</span><button class="btn sm del" data-dropdel="' + esc(k) + '">Remove</button></div>';
    }).join("") : '<p class="drop-hint">For a load that runs into another day, or that another driver finishes: that driver gets a drop card with the delivery info, numbers and Scan POD.</p>') +
    '<div class="drop-add"><input type="text" inputmode="numeric" placeholder="MM/DD/YYYY" data-smartdate id="drop-day" data-last-iso="' + day + '" value="' + isoToMdy(day) + '">' +
    '<select id="drop-truck">' + DB.trucks.map(function (t) {
      return '<option value="' + t.id + '"' + (t.id === tid ? " selected" : "") + ">" + esc(dropTruckName(t.id)) + "</option>";
    }).join("") + '</select><button class="btn sm" data-dropadd="' + oid + '">Add Drop Day</button></div></div>';
}
function dropRefresh(oid) {
  var el = document.querySelector("#drawer .drop-days");
  if (el && DRAWER_OID === oid) el.outerHTML = dropDaysHtml(oid);
}
// Add Drop Day: the first empty row of that truck's day.
function dropAddFromDrawer(oid) {
  var di = $("#drop-day"), ts = $("#drop-truck"), ds = di && di.dataset.lastIso, tid = ts && ts.value;
  if (!ds || !tid) { toast("Pick a day and a truck.", true); return; }
  if (OFFDAYS[tid + "|" + ds]) { toast("That truck is off that day.", true); return; }
  var n = Math.max(3, DAYSLOT[ds] || 0, DAYADD[ds] || 0), key = null;
  for (var s = 1; s <= n && !key; s++) if (dropCellFree(cellKey(tid, ds, s))) key = cellKey(tid, ds, s);
  if (!key) { toast("That truck's day is full. Add a row on the Scheduler, or paste the drop into a cell.", true); return; }
  placeDrop(key, oid);
}
// Clicking a drop opens its load in the side window.
document.addEventListener("click", function (e) {
  var c = e.target.closest && e.target.closest("#main .dropchip");
  var td = c && c.closest("td[data-key]"), oid = td && dropOf(td.dataset.key);
  if (oid && !(e.metaKey || e.ctrlKey || e.shiftKey)) openOrder(oid);
});
// Esc cancels a Deliver Load that hasn't been put anywhere yet.
document.addEventListener("keydown", function (e) {
  if (e.key === "Escape" && DROP_CLIP && !$("#ctxmenu") && !$("#modal.on")) { DROP_CLIP = null; toast("Deliver cancelled"); }
});
document.addEventListener("click", function (e) {
  var a = e.target.closest && e.target.closest("[data-dropadd],[data-dropdel]");
  if (!a) return;
  if (a.dataset.dropadd) dropAddFromDrawer(a.dataset.dropadd);
  else removeDrop(a.dataset.dropdel);
});
// Publish: a drop whose load isn't in the published days still needs the load's details, in the same shape driver_week_data sends.
window.dept12DropOrders = function (ids) {
  return (ids || []).map(function (id) {
    var o = order(id); if (!o) return null;
    var pl = locById(o.pickup_location_id) || {}, dp = dropPlace(o), il = o.customer_party_id ? locFor(o.customer_party_id) || {} : {};
    var dpt = o.transfer_department_id ? departmentById(o.transfer_department_id) || {} : {};
    var t = function (v) { return v == null ? null : String(v).slice(0, 5); };
    return {
      id: o.id, kind: o.kind, is_transfer: !!o.is_transfer, route_mode: "standard", rexius_order_no: o.rexius_order_no || null,
      broker_load_no: o.broker_load_no || null, notes: o.notes || null, driver_note: o.driver_note || null, po_number: o.po_number || null,
      delivery_number: o.delivery_number || null, pallet_count: o.pallet_count == null ? null : o.pallet_count,
      drop_appt_date: o.drop_appt_date || null, drop_appt_from: t(o.drop_appt_from), drop_appt_to: t(o.drop_appt_to),
      pick_appt_text: o.pick_appt_text || null, drop_appt_text: o.drop_appt_text || null,
      pickup_location_id: o.pickup_location_id || null, delivery_location_id: dp.id, customer_location_id: il.id || null,
      customer_name: o.customer_name || null, broker_name: o.broker_name || null,
      transfer_department_name: o.transfer_department_name || null, transfer_department_color: transferChipColor(o) || dpt.color || null,
      pickup_name: pl.name || null, pickup_address: pl.address || null, pickup_city: pl.city || null, pickup_state: pl.state || null, pickup_phone: pl.phone || null,
      delivery_name: dp.name || null, delivery_address: dp.address || null, delivery_city: dp.city || null, delivery_state: dp.state || null,
      delivery_phone: dp.phone || null, delivery_map_url: dp.map_url || null,
      cust_city: il.city || null, cust_state: il.state || null, cust_forklift: il.forklift || null, cust_timing: il.timing_window || null, cust_umatilla: !!il.is_umatilla
    };
  }).filter(Boolean);
};
