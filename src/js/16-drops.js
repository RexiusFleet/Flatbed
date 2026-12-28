
/* ── Load and Deliver halves (2026-12-09) ─────────────────────────────────
   A load that runs into another day (picked up 12/8, delivered 12/9), a load another driver finishes (a trailer swap), or one
   picked up ahead of time: right-click the load > Load (its pickup) or Deliver Load (its drop); the next right-click only
   offers Paste Load / Paste Drop (or Cancel). Right-click only (no side-window section). The cell shows a half chip under whatever is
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
  if (isExt(o)) return [o.rexius_order_no || "no order #", o.broker_load_no || "no load #"].join(" \u00b7 ");   // Rexius Order # first, like a full load
  return o.rexius_order_no || "no order #";
}
// The arrow points at the full load: down when it is on a later day, up when it is on an earlier day, sideways on the same day.
// None when the load isn't on the board (Staging). Worked out live, so moving the load flips it.
function legArrow(oid, key) {
  var at = placement()[oid]; if (!at || !key) return "";
  var d0 = String(at).split("|")[1], d1 = String(key).split("|")[1];
  return d0 > d1 ? "\u2193" : d0 < d1 ? "\u2191" : "";   // same day: no arrow
}
// The bottom half of the cell (whatever is typed in the cell shows above it). With `note`: one chip, the note inside on top,
// the way drivers see it (Current Week). Same outline and color strip as a load chip, colored like the load would be in that
// cell: an external load in the truck's driver color (the tint of a published load), a bag order or Internal Freight in its fill.
/* One half chip everywhere (2026-12-11; the drivers' Current Week and the bag plant page draw the same one in driver.js):
   line 1 the black LOAD / DELIVER tag, (dashboard only) an arrow toward the full load on another day, and the customer (Internal
   Freight: its whole load name, wrapped); line 2 the place: where it loads, or where it delivers; line 3 (dashboard only) the numbers.
   Compact: only as tall as its text. Until the publish compare confirms drivers have this exact half it is plain with a dashed
   outline (any kind of load); then its color: external the driver color tint, bag orders and Internal Freight their own color. */
function legPlaceName(o, which) {
  var bc = bagCity(o); if (bc) return bc;   // a bag order: the store's city (its name is already on line 1), on a Load half too
  var p = legPlace(o, which); return p.name || [p.city, p.state].filter(Boolean).join(", ");
}
function dropChipHtml(o, note, key) {
  var which = key ? legWhich(key) : "drop", st, cls = "dropchip leg2" + (o.is_transfer ? " leg-xfer" : "");
  var t = key ? truckById(String(key).split("|")[0]) : null, dc = t && isHex(t.driver_color) ? t.driver_color : "";
  var ds = key ? String(key).split("|")[1] : "";
  var unpub = !!key && ds >= TODAY && ((typeof lastPushMs === "function" && !lastPushMs()) || (PUB.same !== null && !PUB.same[key]));
  if (unpub) { cls += " leg-unpub"; st = ""; }
  else if (isExt(o) && !o.is_transfer) st = "--edge:" + (dc || "var(--ext)") + ";--hb:color-mix(in srgb," + (dc || "var(--ext)") + " 55%,var(--ink))" + (dc ? ";background:color-mix(in srgb," + dc + " 9%,var(--panel))" : "");
  else {
    var f = o.is_transfer ? transferChipColor(o) : designationColor(o), tc = isHex(f) ? textOn(f) : "";
    st = isHex(f) ? "--edge:color-mix(in srgb," + tc + " 45%,transparent);--hb:color-mix(in srgb," + f + " 55%,var(--ink));background:" + f + ";color:" + tc : "";
  }
  var arrow = legArrow(o.id, key), place = legPlaceName(o, which), nums = legNumsText(o);
  return '<div class="' + cls + '" style="' + st + '"' + (key ? ' draggable="true" data-half="' + key + '"' : "") + ' title="' + (which === "pick" ? "Load (pickup) for " : "Deliver for ") + esc(orderLabel(o)) +
    (unpub ? ". Not published yet" : "") + '. Click to open the load, drag to move it, right-click for more">' +
    (note && String(note).trim() ? '<div class="drop-note">' + esc(note) + "</div>" : "") +
    '<div class="leg-l1"><span class="drop-tag leg-tag">' + legTag(which) + "</span>" + (arrow ? '<span class="leg-arrow" aria-hidden="true">' + arrow + "</span>" : "") +
      '<span class="leg-who">' + esc(dropWho(o)) + "</span></div>" +
    (place ? '<div class="leg-place">' + esc(place) + "</div>" : "") +
    (nums ? '<div class="meta leg-nums">' + (which === "pick" && o.kind === "internal" && !o.is_transfer ? "<b>" + esc(nums) + "</b>" : esc(nums)) + "</div>" : "") + "</div>";   // a bag order's Load: its number in bold
}
function dropCellFree(key) {
  var p = key.split("|"), cv = CELLS[key];
  if (OFFDAYS[p[0] + "|" + p[1]]) return false;
  return !(cv && (cv.oid || cellIsOff(key) || (cv.fmt && (cv.fmt.drop || cv.fmt.pick))));   // a typed note is fine: it stays on top, the half goes under it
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
  function put() { return fmtApply(t, legPatch(which, oid), false); }
  function take() { return fmtApply(t, legPatch(which, null), false); }
  return put().then(function () {
    histPush("add " + word.toLowerCase(), take, put);
    var p = key.split("|");
    toast(word + " added: " + dropTruckName(p[0]) + ", " + isoToMdy(p[1]).slice(0, 5) + ". Drivers see it after Publish.");
    return true;
  }).catch(function (e) { toast(e.message, true); return false; });
}
// Drag a half to another cell (2026-12-18): the half and the note typed with it move together; the load itself stays where it is.
// The cell it lands on must have no load, half or day off, and no note of its own when the half brings one. One Undo puts it back.
function halfCanLand(from, to) {
  if (!to || to === from || !dropOf(from) || !dropCellFree(to)) return false;
  var note = String((CELLS[from] || {}).text || "").trim(), there = String((CELLS[to] || {}).text || "").trim();
  return !(note && there);
}
function moveHalf(from, to) {
  var oid = dropOf(from);
  if (!oid || to === from) return;
  if (!dropCellFree(to)) { toast("Pick a cell with no load, load / drop half or day off in it.", true); return; }
  if (!halfCanLand(from, to)) { toast("That cell already has a note. Clear it first, or drop the half on an empty cell.", true); return; }
  var which = legWhich(from), note = String(CELLS[from].text || ""), word = which === "pick" ? "Load" : "Drop";
  function go(a, b) {
    return fmtApply({ key: a }, legPatch(which, null), false)
      .then(function () { return note.trim() ? scheduleNote(a, "") : null; })
      .then(function () { return note.trim() ? scheduleNote(b, note) : null; })
      .then(function () { return fmtApply({ key: b }, legPatch(which, oid), false); });
  }
  confirmHistoricalMove(from, to, function () {
    go(from, to).then(function () {
      histPush("move " + word.toLowerCase(), function () { return go(to, from); }, function () { return go(from, to); });
      var p = to.split("|");
      toast(word + " moved: " + dropTruckName(p[0]) + ", " + isoToMdy(p[1]).slice(0, 5) + ". Drivers see it after Publish.");
    }).catch(function (e) { toast(e.message, true); });
  });
}
// Delete on a cell with a half: the whole cell (the typed note and the half) is cleared.
function dropClearOp(key) {
  var oid = dropOf(key); if (!oid) return null;
  var cv = CELLS[key], text = cv.text, fm = JSON.parse(JSON.stringify(cv.fmt || {})), rest = JSON.parse(JSON.stringify(fm)), t = { key: key };
  delete rest.drop; delete rest.pick;
  return { do: function () { return scheduleNote(key, "").then(function () { return fmtSetFull(t, rest); }); },
           undo: function () { return scheduleNote(key, text).then(function () { return fmtSetFull(t, fm); }); } };
}
// Remove load / Remove drop: the half comes off; anything typed in the cell stays.
function removeDrop(key) {
  var oid = dropOf(key); if (!oid) return;
  var which = legWhich(key), t = { key: key }, word = which === "pick" ? "Load" : "Drop";
  function take() { return fmtApply(t, legPatch(which, null), false); }
  function put() { return fmtApply(t, legPatch(which, oid), false); }
  take().then(function () { histPush("remove " + word.toLowerCase(), put, take); toast(word + " removed"); }).catch(function (e) { toast(e.message, true); });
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
      pickup_phone: pl.phone || null, pickup_map_url: pl.map_url || null, pickup_chip: (pl.id && locChipName(pl)) || null, delivery_chip: (dp.id && locChipName(dp)) || null,
      delivery_name: dp.name || null, delivery_address: dp.address || null, delivery_city: dp.city || null, delivery_state: dp.state || null,
      delivery_phone: dp.phone || null, delivery_map_url: dp.map_url || null,
      customer_map_url: il.map_url || null,   // the store picture, so the Store Map button shows on a half too
      cust_city: il.city || null, cust_state: il.state || null, cust_forklift: il.forklift || null, cust_timing: il.timing_window || null, cust_umatilla: !!il.is_umatilla
    };
  }).filter(Boolean);
};
/* Loads that go out early (2026-12-16). A load whose Load half (its pickup) is in the published days but which itself sits on a
   later day goes out anyway, on its own day, on that truck's tab only: once it is on the truck, the driver needs to know where it
   delivers and when. It is found by the order: the half holds the load's order id (fmt.pick), and the load is wherever that same
   order sits on the Scheduler. `oids` = the orders with a Load half in the days being published, `dates` = those days. */
function aheadLoads(oids, dates) {
  var inWin = {}, last = "", at = placement(), seen = {}, out = [];
  (dates || []).forEach(function (d) { d = String(d).slice(0, 10); inWin[d] = 1; if (d > last) last = d; });
  (oids || []).forEach(function (oid) {
    if (seen[oid] || !at[oid]) return; seen[oid] = 1;
    var p = String(at[oid]).split("|"), o = order(oid);
    if (!o || p[0] === CARRIER_TID || inWin[p[1]] || p[1] < last) return;   // on an outside carrier, already in these days, or before them
    var l = (DB.loads || []).filter(function (x) { return (x.order_ids || []).indexOf(oid) >= 0 && String(x.scheduled_date).slice(0, 10) === p[1]; })[0];
    if (l) out.push({ oid: oid, load_id: l.id, truck_id: p[0], date: p[1], slot: +p[2] });
  });
  return out;
}
// The same, for the days the dashboard shows drivers now: { truck id: { date: { slot: 1 } } } (Driver Tabs draws it).
function aheadForWindow(dates) {
  var inWin = {}, oids = [], out = {};
  dates.forEach(function (d) { inWin[d] = 1; });
  Object.keys(CELLS || {}).forEach(function (k) {
    var cv = CELLS[k], oid = cv && !cv.oid && cv.fmt && !cv.fmt.drop && cv.fmt.pick;
    if (oid && inWin[k.split("|")[1]]) oids.push(oid);
  });
  aheadLoads(oids, dates).forEach(function (a) { var t = out[a.truck_id] = out[a.truck_id] || {}; (t[a.date] = t[a.date] || {})[a.slot] = 1; });
  return out;
}
window.dept12AheadLoads = function (oids, dates) {
  return aheadLoads(oids, dates).map(function (a) {
    var o = window.dept12DropOrders([a.oid])[0]; if (!o) return null;
    // a multi-stop load goes out with every stop, in order (all shown on the load's day)
    var oo = order(a.oid), stops = (oo && oo.route_mode === "custom" ? orderStops(a.oid) : []).map(function (st) {
      var l = locById(st.location_id) || {}, at = st.scheduled_at ? new Date(st.scheduled_at) : null;
      return { id: st.id, load_id: a.load_id, order_id: a.oid, sequence: st.sequence, stop_type: st.stop_type, location_id: st.location_id || null,
        reference_number: st.reference_number || null, pallet_count: st.pallet_count == null ? null : st.pallet_count, notes: st.notes || null,
        scheduled_at: st.scheduled_at || null,
        scheduled_at_label: at && !isNaN(at) ? at.toLocaleString("en-US", { timeZone: "America/Los_Angeles", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hour12: true }).replace(",", "") : null,
        name: l.name || "", address: l.address || "", city: l.city || "", state: l.state || "", phone: l.phone || "", map_url: l.map_url || "", chip: (l.id && locChipName(l)) || null };
    });
    if (stops.length) o.route_mode = "custom";
    return { load: { id: a.load_id, truck_id: a.truck_id, scheduled_date: a.date, slot: a.slot, order_ids: [a.oid] }, order: o, stops: stops };
  }).filter(Boolean);
};
