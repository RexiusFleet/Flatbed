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
  delete m.dataset.keyConfirming; m.classList.remove("route-modal", "wide-modal", "sync-modal", "rpt-modal", "ps-modal");
  m.innerHTML = '<div class="modal-card">' + html + "</div>";
  m.classList.add("on"); $("#scrim").classList.add("on");
}
/* Drag a window by its top bar to see what's behind it (2026-12-10). It moves until it closes; the next window opens in the
   usual spot. Buttons and boxes in the top bar still work as usual.
   It can never be lost: the whole window stays on screen side to side (a window wider than the screen keeps its left edge in
   view), and its top bar stays fully on screen top to bottom. A smaller browser window pulls it back in. The drag follows the
   mouse even outside the browser (pointer capture) and ends cleanly if the window closes or is redrawn mid-drag. */
var MODAL_DRAG = null;
function modalTx(card) { var m = /translate\((-?[\d.]+)px,\s*(-?[\d.]+)px\)/.exec(card.style.transform || ""); return m ? [+m[1], +m[2]] : [0, 0]; }
// the closest allowed offset to (tx, ty) for this window
function modalClamp(card, tx, ty) {
  var cur = modalTx(card), r = card.getBoundingClientRect(), hd = card.querySelector(".modal-hd");
  var bl = r.left - cur[0], bt = r.top - cur[1], w = r.width, hh = hd ? hd.getBoundingClientRect().height : 48;
  var W = window.innerWidth, H = window.innerHeight, pad = 4;
  var minX = pad - bl, maxX = W - pad - w - bl;
  if (maxX < minX) maxX = minX;                           // wider than the screen: its left edge stays in view
  var minY = pad - bt, maxY = H - pad - hh - bt;
  if (maxY < minY) maxY = minY;
  return [Math.round(Math.max(minX, Math.min(maxX, tx))), Math.round(Math.max(minY, Math.min(maxY, ty)))];
}
function modalPlace(card, tx, ty) { var c = modalClamp(card, tx, ty); card.style.transform = c[0] || c[1] ? "translate(" + c[0] + "px, " + c[1] + "px)" : ""; }
document.addEventListener("pointerdown", function (e) {
  if (e.button !== 0 || MODAL_DRAG) return;
  var hd = e.target.closest && e.target.closest("#modal .modal-hd"); if (!hd) return;
  if (e.target.closest("button,a,input,select,textarea,label,[contenteditable]")) return;
  var card = hd.closest(".modal-card"); if (!card) return;
  var cur = modalTx(card);
  MODAL_DRAG = { card: card, hd: hd, id: e.pointerId, x0: e.clientX, y0: e.clientY, dx: cur[0], dy: cur[1] };
  try { hd.setPointerCapture(e.pointerId); } catch (x) { /* older browser: document events still work */ }
  card.classList.add("dragging");   // (no preventDefault: the mousedown it would cancel is what "click outside closes" checks; the CSS stops text selection)
});
document.addEventListener("pointermove", function (e) {
  var d = MODAL_DRAG; if (!d || e.pointerId !== d.id) return;
  if (!d.card.isConnected) { modalDragEnd(); return; }   // closed or redrawn mid-drag
  modalPlace(d.card, d.dx + e.clientX - d.x0, d.dy + e.clientY - d.y0);
});
function modalDragEnd() {
  var d = MODAL_DRAG; if (!d) return; MODAL_DRAG = null;
  d.card.classList.remove("dragging");
  try { if (d.hd.hasPointerCapture && d.hd.hasPointerCapture(d.id)) d.hd.releasePointerCapture(d.id); } catch (x) { /* already released */ }
}
document.addEventListener("pointerup", modalDragEnd);
document.addEventListener("pointercancel", modalDragEnd);
document.addEventListener("lostpointercapture", function (e) { if (MODAL_DRAG && e.pointerId === MODAL_DRAG.id) modalDragEnd(); }, true);
window.addEventListener("blur", modalDragEnd);
// a smaller browser window (or zoom) pulls a moved window back on screen
window.addEventListener("resize", function () {
  var card = document.querySelector("#modal.on .modal-card"); if (!card || !card.style.transform) return;
  var t = modalTx(card); modalPlace(card, t[0], t[1]);
});
/* ── Pickup / Drop in the side window ─────────────────────────────────────
   A small spreadsheet: one numbered row per stop. Column 1 is the number (click it to select the row, then
   press Delete), column 2 a Pick | Drop toggle, column 3 the Pick/Drop List search (name, with the full
   address under it), column 4 a free-text appointment. Every order opens with a Pick on top (locked) and a
   Drop under it; "+ Add Stop" adds a Drop row that can be flipped to a Pick. Every edit saves right away. */
var ROUTE_SEL = null;   // { oid, i }: the highlighted row
/* A route edit shows at once and saves behind it (2026-12-31). Every edit sends the whole list of stops; it is put into the loaded data
   right away (routeLocal), so the side window, the chips and the next edit all start from it, and the saves go out one at a time
   (routeQueue). Before, each edit waited for its save and a full reload: a second click added another stop, and typing was split
   between two rows. ROUTE_WANT holds the newest wanted list until it is saved (a reload in between puts it back: routeKeep);
   ROUTE_SEQ skips a save that a newer edit already covers. */
var ROUTE_WANT = {}, ROUTE_SEQ = {}, ROUTE_CHAIN = {}, ROUTE_SETTLE = null;
function routeCopy(stops) { return stops.map(function (s) { return Object.assign({}, s); }); }
function routeIsSimple(stops) { return stops.length === 2 && stops[0].stop_type === "pickup" && stops[1].stop_type === "delivery"; }
function routeField(custom, i) { return custom ? "stop:" + i : i === 0 ? "pickup_location_id" : "delivery_location_id"; }
/* The stops as they are now. typed: a name typed in a Place box and not picked yet; it moves with its stop when rows are added, moved or deleted. */
function drawerRouteStops(o) {
  var custom = o.route_mode === "custom", list = ROUTE_WANT[o.id] ? routeCopy(ROUTE_WANT[o.id]) : custom ? orderStops(o.id).map(function (s) {
    return { stop_type: s.stop_type, location_id: s.location_id, reference_number: s.reference_number || "", appt: s.notes || "",
      scheduled_at: s.scheduled_at, appointment_required: s.appointment_required, pallet_count: s.pallet_count };
  }) : [
    { stop_type: "pickup", location_id: o.pickup_location_id, reference_number: o.po_number || "", appt: o.pick_appt_text || "" },
    { stop_type: "delivery", location_id: o.delivery_location_id, reference_number: o.delivery_number || "", appt: o.drop_appt_text || "" }
  ];
  list.forEach(function (s, i) { s.typed = LOC_TYPED[o.id + "|" + routeField(custom, i)] || ""; });
  return list;
}
// Puts a list of stops into the loaded data, the way the database saves it. Returns the order's own changed fields.
function routeLocal(oid, stops) {
  var simple = routeIsSimple(stops), picks = stops.filter(function (s) { return s.stop_type === "pickup"; }), drops = stops.filter(function (s) { return s.stop_type === "delivery"; });
  var a = picks[0], b = drops[drops.length - 1];
  DB.order_stops = (DB.order_stops || []).filter(function (s) { return s.order_id !== oid; }).concat(stops.map(function (s, i) {
    return { order_id: oid, sequence: i + 1, stop_type: s.stop_type, location_id: s.location_id || null, reference_number: s.reference_number || null,
      notes: simple ? null : s.appt || null, scheduled_at: s.scheduled_at || null, appointment_required: !!s.appointment_required, pallet_count: s.pallet_count == null ? null : s.pallet_count };
  }));
  var row = { route_mode: simple ? "simple" : "custom", pickup_location_id: a.location_id || null, delivery_location_id: b.location_id || null,
    po_number: a.reference_number || null, delivery_number: b.reference_number || null };
  if (simple) { row.pick_appt_text = a.appt || null; row.drop_appt_text = b.appt || null; }
  return row;
}
// After a reload: lists still on their way to the database go back on top of what came in.
function routeKeep() {
  (DB.orders || []).forEach(function (o) { if (ROUTE_WANT[o.id]) Object.assign(o, routeLocal(o.id, ROUTE_WANT[o.id])); });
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
/* The lines under a place's name, the same wherever a pick or drop is shown as a block (side window, new-order window):
   street, then "City, ST ZIP". */
function locAddrLinesHtml(l) {
  if (!l) return "";
  var cs = [[l.city, l.state].filter(Boolean).join(", "), l.postal_code].filter(Boolean).join(" ");
  return [l.address, cs].filter(Boolean).map(esc).join("<br>");
}
/* The same two lines in the side window, as boxes that look like the plain text: any part can be selected and copied, and
   typing in one saves it to the place on the Pick/Drop List (a missing ZIP can be added right there). Tab skips them, so
   Tab still goes name -> phone -> appointment. */
function locAddrEditHtml(l) {
  if (!l) return "";
  var box = function (f, ph, w, cls) {
    var v = String(l[f] == null ? "" : l[f]).trim();
    return '<input class="rt-ed' + (cls ? " " + cls : "") + '" type="text" tabindex="-1" autocomplete="off" spellcheck="false" data-locfield="' + f + '" data-locid="' + esc(l.id) + '" placeholder="' + ph + '" aria-label="' + ph + '" title="Saves to ' + esc(l.name) + ' on the Pick/Drop List" value="' + esc(v) + '"' +
      (w ? ' style="width:' + w + '"' : "") + ">";
  };
  var city = String(l.city || "").trim();
  return '<div class="rt-addr rt-lines rt-edit">' + box("address", "Street address", "", "rt-ed-street") +
    '<div class="rt-ed-l2">' + box("city", "City", "calc(" + Math.max(city.length, 4) + "ch + 6px)") + '<span>,</span>' + box("state", "ST", "calc(3ch + 6px)") + box("postal_code", "ZIP", "calc(6ch + 6px)") + "</div></div>";
}
// Text with its emails and web links made clickable (a place's Notes: the email or page used to set an appointment).
function linkifyHtml(t) {
  return esc(t).replace(/(https?:\/\/[^\s<]+[^\s<.,;:)])|([\w.+-]+@[\w-]+(?:\.[\w-]+)+)/gi, function (m, url, mail) {
    return url ? '<a href="' + url + '" target="_blank" rel="noopener">' + url + "</a>" : '<a href="mailto:' + mail + '">' + mail + "</a>";
  });
}
/* What the Pick/Drop List says about getting in: for a place marked Appointment = Yes, "Appointment required", its Dock Hours
   and its Notes in full (links and emails clickable); for any other place just its dock hours. hasAppt: an appointment is
   already typed for this stop, so the line goes quiet. */
function locApptHtml(l, hasAppt, box) {
  if (!l) return "";
  var dock = String(l.appointment_note || "").trim(), notes = String(l.notes || "").trim();
  // box (the side window): a tick box that marks the place as needing an appointment on the Pick/Drop List
  var tick = box ? '<input type="checkbox" tabindex="-1" data-locappt="' + esc(l.id) + '"' + (locNeedsAppt(l) ? " checked" : "") + ' title="Saves to ' + esc(l.name) + ' on the Pick/Drop List">' : "";
  if (!locNeedsAppt(l)) return (dock ? '<div class="rt-addr rt-apptreq set">Dock hours ' + esc(dock) + "</div>" : "") +
    (box ? '<label class="rt-addr rt-apptbox">' + tick + "Needs appointment</label>" : "");
  return '<' + (box ? "label" : "div") + ' class="rt-addr rt-apptreq' + (box ? " rt-apptbox" : "") + (hasAppt ? " set" : "") + '">' + tick + "Appointment required" + (dock ? "<span> · Dock hours " + esc(dock) + "</span>" : "") + (box ? "</label>" : "</div>") +
    (notes ? '<div class="rt-addr rt-note">' + linkifyHtml(notes) + "</div>" : "");
}
/* opts.simple: internal freight. Same block, always one Pick and one Drop (no extra stops, no reordering);
   opts.dropFallback: a place shown as the Drop while the order has none of its own (a bag order's customer). */
function routeSectionHtml(o, sug, locked, opts) {
  opts = opts || {}; sug = sug || {};
  var oid = o.id, stops = drawerRouteStops(o), custom = o.route_mode === "custom" && !opts.simple;
  if (opts.simple) { stops = stops.slice(0, 2); locked = false; }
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
    '<th style="width:54px">Type</th><th>Place</th><th class="rt-phone-h" style="width:112px">Phone</th><th style="width:21%" title="An appointment, or anything the driver should know at this stop. Drivers see it just as you type it">Stop Info</th></tr></thead><tbody>';
  stops.forEach(function (st, i) {
    var fb = !st.location_id && i === 1 && opts.dropFallback ? opts.dropFallback : null;
    var l = st.location_id ? locById(st.location_id) : fb, isP = st.stop_type === "pickup", lockType = i === 0 || locked || !!opts.simple;
    var field = custom ? "stop:" + i : (i === 0 ? "pickup_location_id" : "delivery_location_id");
    var suggest = custom ? null : (i === 0 ? sug.pickup : sug.delivery);
    var canDrag = i >= 1 && !locked && !opts.simple;
    var rowCls = "rt-row" + (sel === i ? " rt-sel" : ""), needAppt = locNeedsAppt(l);
    h += '<tr class="' + rowCls + '" data-rtrow="' + i + '"><td class="rowgut' + (sel === i ? " on" : "") + (canDrag ? " rt-drag" : "") + '" data-rtsel="' + i + '"' +
      (canDrag ? ' draggable="true" title="Click to select this row (Cmd+C copies it), drag to reorder"' : ' title="Click to select this row (Cmd+C copies it)"') + ">" + (i + 1) + "</td>" +
      // One button: shows this stop's type, a click switches Pick <-> Drop (the first stop is always the Pick)
      '<td class="rt-type"><button type="button" tabindex="-1" class="rt-tog ' + (isP ? "pick" : "drop") + '" data-routetype="' + i + "|" + (isP ? "delivery" : "pickup") + '"' +
        (lockType ? " disabled" : ' title="Click to make it a ' + (isP ? "Drop" : "Pick") + '"') + ">" + (isP ? "Pick" : "Drop") + "</button></td>" +
      // Place: the name (a box: click it and type to search the Pick/Drop List or add a place), its street and "City, ST ZIP",
      // then what the list says about appointments there.
      '<td class="rt-loc rt-place" data-rtcol="0"' + (l ? ' data-rtfull="' + esc([l.name, routeAddr(l)].filter(Boolean).join(", ")) + '"' : "") + ">" + locCombo(oid, field, l ? l.id : null, suggest) +
        (locTyped(oid, field, st.location_id) != null ? '<div class="rt-addr rt-unsaved">Not on the Pick/Drop List yet. Click the name to add it.</div>' : "") +
        (l ? locAddrEditHtml(l) : "") +
        (fb ? '<div class="rt-addr">The customer\'s own address</div>' : "") +
        locApptHtml(l, !!st.appt, true) + "</td>" +
      // Phone: with a place set it is that place's phone (typing saves it to the Pick/Drop List); with none it searches by phone.
      '<td class="rt-phone" data-rtcol="1">' + (l ? '<input class="cell-i" type="text" maxlength="40" data-stopphone="' + i + '" data-locid="' + esc(l.id) +
        '" placeholder="Phone" value="' + esc(stopPhone(o, l.id)) + '" title="Saves to ' + esc(l.name) + ' on the Pick/Drop List">'
        : locCombo(oid, field, null, null, "phone")) + "</td>" +
      '<td class="rt-appt" data-rtcol="2"><input class="cell-i' + (needAppt && !st.appt ? " appt-need" : "") + '" type="text" maxlength="200" data-stopappt="' + i + '" value="' + esc(st.appt || "") + '"' +
        (needAppt ? ' placeholder="Required"' : "") + (st.appt || needAppt ? ' title="' + esc(st.appt || l.name + ": " + locApptNote(l)) + '"' : "") + ">" +
        "</td></tr>";
  });
  h += "</tbody></table></div>";
  if (opts.simple) return h;
  if (!locked) {
    h += '<div class="rt-tools"><button class="btn sm" data-stop-add="1">+ Add Stop</button>' +
      '<span class="rt-hint">' + (sel != null ? "Row " + (sel + 1) + " selected: press Delete to remove it" : "Drag a row number to reorder, or click it and press Delete") + "</span></div>";
  } else {
    h += '<div class="note-bar" style="margin-top:7px">This order is delivered or billed, so its route is locked: no extra stops. Open an order that is not delivered yet to add stops.</div>';
  }
  if (prefilled) h += '<div class="note-bar" style="margin-top:7px">Prefilled from the rate con — confirm each or pick from the list.</div>';
  return h;
}
/* Draw the side window again. setDrawerHtml keeps the scroll position, the box you are in and what is typed in it; focusSel puts the
   cursor in another box instead. Never opens a window you have closed or left, and waits while the mouse button is down or a row is
   being dragged: drawing in the middle of a click would swallow it. */
var ROUTE_PTR = false;
document.addEventListener("pointerdown", function () { ROUTE_PTR = true; }, true);
["pointerup", "pointercancel", "blur"].forEach(function (n) { window.addEventListener(n, function (e) { if (n !== "blur" || e.target === window) ROUTE_PTR = false; }, true); });
function routeReopen(oid, focusSel) {
  if (DRAWER_OID !== oid) return;
  if (ROUTE_PTR || RT_DRAG) { setTimeout(function () { routeReopen(oid, focusSel); }, 60); return; }
  openOrder(oid);
  var el = focusSel && document.querySelector(focusSel);
  if (el) el.focus({ preventScroll: true });
}
// After a place is picked, the cursor goes on to that stop's Stop Info.
function routeInfoSel(field) { var m = /^stop:(\d+)$/.exec(field); return '[data-stopappt="' + (m ? m[1] : field === "pickup_location_id" ? 0 : 1) + '"]'; }
// Save a changed list of stops right away (every edit saves). sel = the row to keep highlighted afterwards. quiet: only the text of a box
// changed, so the side window isn't drawn again.
function routeApply(oid, stops, sel, focusSel, quiet) {
  stops[0].stop_type = "pickup";
  if (!routeValid(stops)) { toast("A route needs a Pick first and at least one Drop.", true); routeReopen(oid); return; }
  ROUTE_SEL = sel == null ? null : { oid: oid, i: sel };
  var custom = !routeIsSimple(stops);
  Object.keys(LOC_TYPED).forEach(function (k) { if (k.indexOf(oid + "|stop:") === 0 || k === oid + "|pickup_location_id" || k === oid + "|delivery_location_id") delete LOC_TYPED[k]; });
  stops.forEach(function (s, i) { if (s.typed) LOC_TYPED[oid + "|" + routeField(custom, i)] = s.typed; delete s.typed; });
  ROUTE_WANT[oid] = routeCopy(stops);
  patchOrderLocal(oid, routeLocal(oid, stops));
  if (!quiet) routeReopen(oid, focusSel);
  routeQueue(oid, function () { return routeSaveNow(oid, ROUTE_WANT[oid] || stops); });
}
/* One save at a time per order. `save` is skipped when a newer edit of the same order is waiting: every route save carries the whole
   list. one: a save of a single field, never skipped. */
function routeQueue(oid, save, one) {
  var seq = one ? 0 : ROUTE_SEQ[oid] = (ROUTE_SEQ[oid] || 0) + 1, newer = function () { return !one && seq !== ROUTE_SEQ[oid]; };
  return ROUTE_CHAIN[oid] = (ROUTE_CHAIN[oid] || Promise.resolve()).then(function () {
    if (newer()) return;
    return save().then(function () {
      if (newer()) return;
      if (!one) delete ROUTE_WANT[oid];
      routeSettle();
    });
  }).catch(function (err) {
    if (newer()) return;                                       // the newer edit saves the whole list
    if (!one) delete ROUTE_WANT[oid];
    toast(err.message, true);
    return reload().then(function () { routeReopen(oid); }, function () {});
  });
}
// Everything else on the page catches up once you stop typing and nothing is still saving.
function routeSettle() {
  clearTimeout(ROUTE_SETTLE);
  ROUTE_SETTLE = setTimeout(function () {
    if (Object.keys(ROUTE_WANT).length || API_WRITES.open || RELOADING || ROUTE_PTR || RT_DRAG || liveBusy()) return routeSettle();
    AUTOSTAGE_OFF = true; reload().catch(function () {});
  }, 1500);
}
// Saves a list of stops.
function routeSaveNow(oid, stops) {
  var simple = routeIsSimple(stops);
  var clean = stops.map(function (s) {
    return { stop_type: s.stop_type, location_id: s.location_id || null, reference_number: s.reference_number || "",
      scheduled_at: s.scheduled_at || null, appointment_required: !!s.appointment_required,
      pallet_count: s.pallet_count == null ? "" : s.pallet_count, notes: simple ? "" : (s.appt || "") };
  });
  return api("order/route", { order_id: oid, stops: clean, route_mode: simple ? "simple" : "custom" })
    .then(function () { return simple ? api("order/update", { id: oid, pick_appt_text: stops[0].appt || "", drop_appt_text: stops[1].appt || "" }) : null; });
}
/* ── Chip names ───────────────────────────────────────────────────────────────────────────────────────────
   The short name a load chip shows for a place ("SPI Eugene"), dashboard only (drivers never get it). It is the Chip Name
   typed for the place (Pick/Drop List column, locations.custom.c_chip_name) or, with none typed, a guess:
   1. a tag the name ends with after a dash ("Sierra Pacific Eugene - SPI") + the city: "SPI Eugene";
   2. what was typed for another place of the same company: once one Roseburg place is "RFP Dillard", every other place whose
      name starts the same way is "RFP " + its city;
   3. otherwise the start of the name up to its first filler word (Lumber, Products, Co, a number...) + the city.
   The place search matches chip names too, so typing "RFP" lists every Roseburg place. */
var CHIP_FILLER = /^(lumber|forest|products?|company|co|inc|llc|corp|corporation|ltd|industries|industrial|trading|group|the|of|and|&|#?\d[\w-]*)$/i;
function locChipTyped(l) { return l ? String((l.custom || {}).c_chip_name || "").trim() : ""; }
function chipWords(s) { return String(s || "").replace(/[,.()]/g, " ").split(/\s+/).filter(Boolean); }
// The company part of a name: its words up to the first filler word, without the city ("Hampton Lumber 12 Randle" -> "Hampton").
function locChipBase(l) {
  var name = String(l.name || "").replace(/\s+-\s+\S.*$/, ""), city = String(l.city || "").trim().toLowerCase();
  var cw = chipWords(city), w = chipWords(name), out = [];
  for (var i = 0; i < w.length; i++) {
    if (CHIP_FILLER.test(w[i])) { if (out.length) break; continue; }
    if (cw.length && w.slice(i, i + cw.length).join(" ").toLowerCase() === cw.join(" ")) { if (out.length) break; i += cw.length - 1; continue; }
    out.push(w[i]);
    if (out.join(" ").length >= 16) break;
  }
  return out.join(" ") || w[0] || "";
}
var CHIP_LEARN = { src: null, map: {} };
// company part (lower case) -> the short form typed for one of its places ("roseburg" -> "RFP")
function chipLearned() {
  if (CHIP_LEARN.src === DB.locations) return CHIP_LEARN.map;
  var map = {};
  (DB.locations || []).forEach(function (l) {
    var t = locChipTyped(l); if (!t) return;
    var city = String(l.city || "").trim(), st = String(l.state || "").trim(), short = t;
    // the typed name ends "City, ST": the part before it is the company's short form
    if (st && new RegExp(",?\\s*" + st + "$", "i").test(short)) short = short.replace(new RegExp(",?\\s*" + st + "$", "i"), "");
    t = short;
    if (city && t.toLowerCase().slice(-city.length) === city.toLowerCase()) short = t.slice(0, t.length - city.length).replace(/[\s,]+$/, "");
    var key = locChipBase(l).toLowerCase();
    if (short && key && !map[key]) map[key] = short;
  });
  CHIP_LEARN = { src: DB.locations, map: map };
  return map;
}
function chipLearnReset() { CHIP_LEARN.src = null; }
// "BI-MART" -> "Bi-Mart", "EUGENE" -> "Eugene". Short all-capital words in a name (SPI, ABC, DC) are left as they are.
function chipCase(s, all) {
  return String(s || "").replace(/[A-Z][A-Z'&-]*[A-Z]/g, function (w) {
    return !all && w.length < 5 ? w : w.toLowerCase().replace(/(^|[-\s])([a-z])/g, function (m, a, b) { return a + b.toUpperCase(); });
  });
}
function locChipGuess(l) {
  if (!l) return "";
  var name = String(l.name || "").trim(), city = chipCase(String(l.city || "").trim(), true);
  // a tag after a dash ("- SPI"), but not the one-letter marks some store names end with ("#605 - U")
  var tag = /\s+-\s+([A-Za-z0-9&]{2,8})\s*$/.exec(name), base = locChipBase(l);
  var short = tag ? tag[1] : (chipLearned()[base.toLowerCase()] || chipCase(base));
  // a store number right after the company ("BI-MART #601", "WILCO 423") stays on the chip: "Bi-Mart 601 Eugene"
  var store = tag ? null : new RegExp("^" + base.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "\\s+#?(\\d{3,5})\\b", "i").exec(name);
  if (store) short += " " + store[1];
  var state = String(l.state || "").trim().toUpperCase(), tail = state ? ", " + state : "";   // every chip name ends "City, ST"
  if (!city) return short + (short ? tail : "");
  // the name already says the city, or its last word ("Hydro Dalles" in The Dalles): no city added
  var last = chipWords(city).pop().toLowerCase();
  if (!tag && short.toLowerCase().indexOf(last) >= 0) return short + tail;
  return (short ? short + " " + city : city) + tail;
}
function locChipName(l) { return locChipTyped(l) || locChipGuess(l); }
// Saves a place's Chip Name (empty = back to the guess). The place is updated at once so chips and guesses follow.
function locChipSave(locId, text) {
  var l = locById(locId); if (!l) return Promise.resolve();
  var v = String(text || "").trim();
  if (v === locChipTyped(l)) return Promise.resolve();
  return api("row/custom", { table: "locations", id: locId, key: "c_chip_name", value: v }).then(function () {
    l.custom = Object.assign({}, l.custom || {}); if (v) l.custom.c_chip_name = v; else delete l.custom.c_chip_name;
    chipLearnReset();
  });
}
/* Chip Names window (Database -> Pick/Drop List -> Chip Names): the places loads actually go to, busiest first (or the companies
   with the most places first), each with its Chip Name box. Gray text is the guess; typing one company's short form once
   ("RFP Dillard") changes the guess for its other places as you go. Each box saves when you leave it. */
var CHIPWIN = { sort: "loads" };
function chipNamesRows() {
  var n = {};
  orders().forEach(function (o) {
    if (!isExt(o) || o.is_transfer) return;
    var ids = o.route_mode === "custom" ? orderStops(o.id).map(function (x) { return x.location_id; }) : [o.pickup_location_id, o.delivery_location_id];
    ids.forEach(function (id) { if (id) n[id] = (n[id] || 0) + 1; });
  });
  var co = {};
  (DB.locations || []).forEach(function (l) { if (l.party_id) return; var k = locChipBase(l).toLowerCase(); co[k] = (co[k] || 0) + 1; });
  var rows = (DB.locations || []).filter(function (l) { return !l.party_id || n[l.id]; }).map(function (l) {
    return { l: l, loads: n[l.id] || 0, co: co[locChipBase(l).toLowerCase()] || 1 };
  });
  rows.sort(CHIPWIN.sort === "company"
    ? function (a, b) { return b.co - a.co || locChipBase(a.l).localeCompare(locChipBase(b.l)) || b.loads - a.loads; }
    : function (a, b) { return b.loads - a.loads || String(a.l.name).localeCompare(String(b.l.name)); });
  return rows;
}
function chipNamesBodyHtml() {
  var rows = chipNamesRows(), named = rows.filter(function (r) { return locChipTyped(r.l); }).length;
  return '<p class="cn-note">' + named + " of " + rows.length + " places have a name typed. The rest show the guess in gray until you type one. Only you see these: drivers still get the city.</p>" +
    '<div class="grid-wrap cn-wrap"><table class="data cn-tbl"><thead><tr><th>Place</th><th style="width:150px">City</th><th style="width:64px">Loads</th><th style="width:190px">Chip Name</th></tr></thead><tbody>' +
    rows.slice(0, 400).map(function (r) {
      var l = r.l;
      return "<tr><td>" + esc(l.name) + "</td><td>" + esc([l.city, l.state].filter(Boolean).join(", ")) + '</td><td class="cn-n">' + (r.loads || "") + "</td>" +
        '<td class="cn-in"><input class="cell-i" type="text" maxlength="40" data-chipname="' + esc(l.id) + '" value="' + esc(locChipTyped(l)) + '" placeholder="' + esc(locChipGuess(l)) + '"></td></tr>';
    }).join("") + "</tbody></table></div>";
}
function chipNamesModal() {
  openModal('<div class="modal-hd"><h2>Chip Names</h2><span style="flex:1"></span><div class="rt-seg nxo-tabs" id="cn-sort">' +
    '<button type="button" data-cnsort="loads"' + (CHIPWIN.sort === "loads" ? ' class="on"' : "") + '>Most Loads</button>' +
    '<button type="button" data-cnsort="company"' + (CHIPWIN.sort === "company" ? ' class="on"' : "") + ">Biggest Companies</button></div></div>" +
    '<div class="modal-body" id="cn-body">' + chipNamesBodyHtml() + "</div>" +
    '<div class="modal-ft"><button class="btn" id="modal-cancel">Close</button></div>');
  var m = $("#modal"); if (m) m.classList.add("wide-modal");
}
document.addEventListener("click", function (e) {
  var t = e.target.closest && e.target.closest("#chip-names-open,[data-cnsort]"); if (!t) return;
  if (t.id === "chip-names-open") { chipNamesModal(); return; }
  CHIPWIN.sort = t.dataset.cnsort; chipNamesModal();
});
/* Right-click a stop's place (side window or the new-order window): copy its name, address or phone, paste a name in to
   search, or edit its chip name. */
function locChipEditModal(locId) {
  var l = locById(locId); if (!l) return;
  openModal('<div class="modal-hd"><h2>Chip Name</h2></div><div class="modal-body">' +
    '<p class="cn-note">The short name the load chip shows for <b>' + esc(l.name) + "</b>. Only you see it; drivers still get the city. Leave it empty to use the guess.</p>" +
    '<label class="mf"><span>Chip Name</span><input id="chip-edit-in" type="text" maxlength="40" autocomplete="off" value="' + esc(locChipTyped(l)) + '" placeholder="' + esc(locChipGuess(l)) + '"></label></div>' +
    '<div class="modal-ft"><button class="btn" id="modal-cancel">Cancel</button><button class="btn pri" id="chip-edit-save" data-loc="' + esc(locId) + '">Save</button></div>');
  setTimeout(function () { var i = $("#chip-edit-in"); if (i) { i.focus(); i.select(); } }, 0);
}
function locChipEditSave() {
  var b = $("#chip-edit-save"), i = $("#chip-edit-in"); if (!b || !i) return;
  locChipSave(b.dataset.loc, i.value).then(function () {
    closeModal(); render(); if (DRAWER_OID && $("#drawer.on")) refreshDrawerChipPreview(); toast("Chip name saved");
  }).catch(function (err) { toast(err.message, true); });
}
document.addEventListener("click", function (e) { if (e.target.closest && e.target.closest("#chip-edit-save")) locChipEditSave(); });
document.addEventListener("keydown", function (e) { if (e.key === "Enter" && e.target && e.target.id === "chip-edit-in") { e.preventDefault(); e.stopPropagation(); locChipEditSave(); } }, true);
document.addEventListener("contextmenu", function (e) {
  var td = e.target.closest && e.target.closest(".route-tbl td.rt-place"); if (!td) return;
  var box = td.querySelector("input[data-locid]"), l = box && box.dataset.locid ? locById(box.dataset.locid) : null;
  e.preventDefault(); e.stopPropagation();
  var copy = function (text, what) {
    (navigator.clipboard && navigator.clipboard.writeText ? navigator.clipboard.writeText(text) : Promise.reject()).then(function () { toast("Copied " + what); }, function () { toast("Couldn't copy here.", true); });
  };
  var items = [];
  if (l) {
    items.push({ label: "Copy name", run: function () { copy(l.name || "", "the name"); } });
    if (routeAddr(l)) items.push({ label: "Copy address", run: function () { copy(routeAddr(l), "the address"); } });
    if (routeAddr(l)) items.push({ label: "Copy name and address", run: function () { copy([l.name, routeAddr(l)].filter(Boolean).join(", "), "the name and address"); } });
    if (l.phone) items.push({ label: "Copy phone", run: function () { copy(String(l.phone).trim(), "the phone"); } });
  }
  if (box && !box.disabled) items.push({ label: "Paste and search", run: function () {
    (navigator.clipboard && navigator.clipboard.readText ? navigator.clipboard.readText() : Promise.reject()).then(function (t) {
      t = String(t || "").replace(/\s+/g, " ").trim(); if (!t) { toast("Nothing to paste.", true); return; }
      box.focus(); box.value = t; box.dispatchEvent(new Event("input", { bubbles: true }));
    }, function () { toast("Couldn't read the clipboard. Click the box and press Cmd+V.", true); });
  } });
  if (l) items.push({ label: "Edit chip name…", run: function () { locChipEditModal(l.id); } });
  if (items.length) openMenu(e.clientX, e.clientY, items);
}, true);
/* A Chip Name box in the Chip Names window: saves when you leave it, then every other box's gray guess and the chips follow. */
document.addEventListener("change", function (e) {
  var inp = e.target.closest && e.target.closest("[data-chipname]"); if (!inp) return;
  locChipSave(inp.getAttribute("data-chipname"), inp.value).then(function () {
    [].forEach.call(document.querySelectorAll("[data-chipname]"), function (b) { var l = locById(b.getAttribute("data-chipname")); if (l) { b.placeholder = locChipGuess(l); if (b !== document.activeElement) b.value = locChipTyped(l); } });
    render();
  }).catch(function (err) { toast(err.message, true); });
});
// The route line of an external chip: "Pick -> Drop" on one line, the Drop on a second line only when the two don't fit.
function chipRouteHtml(a, b, more) {
  return '<span class="route-line"><span class="rl-part">' + esc(a) + '</span> <span class="rl-part">→ ' + esc(b) + (more ? " · " + esc(more) : "") + "</span></span>";
}
// A location picked in one of the stop boxes ("stop:<index>").
// A place marked Appointment = Yes on the Pick/Drop List. The order's stop list and the new-order review window say so the
// moment that place is the pick or the drop, with its dock hours.
function locNeedsAppt(l) { return !!l && /^\s*y/i.test(String((l.custom || {}).c_appointment || "")); }
function locApptNote(l) { return "Appointment required" + (l.appointment_note ? " · Dock hours " + l.appointment_note : ""); }
function drawerStopPick(oid, field, locId, focusSel) {
  var o = order(oid); if (!o) return;
  var i = field === "pickup_location_id" ? 0 : field === "delivery_location_id" ? 1 : +field.split(":")[1], w = drawerRouteStops(o); if (!w[i]) return;
  w[i].typed = ""; w[i].location_id = locId || null;
  routeApply(oid, w, ROUTE_SEL && ROUTE_SEL.oid === oid ? ROUTE_SEL.i : null, focusSel || (locId ? routeInfoSel(field) : null));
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
    if (e.detail > 1) return;     // a double-click adds one stop, not two
    var w = drawerRouteStops(o), cl = o.route_mode !== "custom" && o.kind === "internal" && !o.is_transfer && o.customer_party_id ? locFor(o.customer_party_id) : null;
    if (cl) w.forEach(function (s) { if (s.stop_type === "delivery" && !s.location_id) s.location_id = cl.id; });   // a bag order's first extra stop: its customer's store becomes a stop of its own
    w.push({ stop_type: "delivery", location_id: null, reference_number: "", appt: "" });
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
  if (td && td.getAttribute("data-rtfull")) return td.getAttribute("data-rtfull");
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
  // a click on the cell's padding (not its box) still goes into that cell's box, never the neighbour's
  if (e.target === td) { var cin = td.querySelector("input:not([disabled])"); if (cin) { e.preventDefault(); cin.focus(); } }
}, true);
document.addEventListener("keydown", function (e) {
  if (!(e.metaKey || e.ctrlKey) || String(e.key).toLowerCase() !== "c" || !DRAWER_OID) return;
  var a = document.activeElement, typing = a && /^(INPUT|TEXTAREA)$/.test(a.tagName) && a.selectionStart !== a.selectionEnd;
  var r0, r1, c0, c1;
  if (RT_RANGE) {
    r0 = Math.min(RT_RANGE.a.r, RT_RANGE.b.r); r1 = Math.max(RT_RANGE.a.r, RT_RANGE.b.r);
    c0 = Math.min(RT_RANGE.a.c, RT_RANGE.b.c); c1 = Math.max(RT_RANGE.a.c, RT_RANGE.b.c);
  } else if (!typing && ROUTE_SEL && ROUTE_SEL.oid === DRAWER_OID && document.querySelector("#drawer .route-tbl")) {
    r0 = r1 = ROUTE_SEL.i; c0 = 0; c1 = 2;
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
  if (o.route_mode !== "custom" && !ROUTE_WANT[o.id]) {
    var side = i === 0 ? "pick" : "drop", now = {}; now[APPT_TEXT[side]] = text || null;
    patchOrderLocal(o.id, now);          // on the order at once, so an extra stop added right after keeps it
    now[APPT_TEXT[side]] = text; now.id = o.id;
    routeQueue(o.id, function () { return api("order/update", now); }, true);
    return;
  }
  var w4 = drawerRouteStops(o); if (!w4[i]) return; w4[i].appt = text;
  routeApply(o.id, w4, ROUTE_SEL && ROUTE_SEL.oid === o.id ? ROUTE_SEL.i : null, null, true);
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
/* Street, city, state or ZIP typed under a stop's name: saves to that place on the Pick/Drop List, like the Phone box. */
document.addEventListener("change", function (e) {
  if (!DRAWER_OID) return;
  var inp = e.target.closest && e.target.closest("#drawer [data-locfield]"); if (!inp) return;
  var oid = DRAWER_OID, locId = inp.getAttribute("data-locid"), f = inp.getAttribute("data-locfield"), l = locId ? locById(locId) : null; if (!l) return;
  var v = inp.value.trim(); if (f === "state") v = v.toUpperCase();
  if (v === String(l[f] == null ? "" : l[f]).trim()) { inp.value = v; return; }   // nothing to save; show it tidied (wa -> WA)
  var vals = {}; vals[f] = v || null;
  api("row", { table: "locations", id: locId, values: vals }).then(function (row) {
    // The database answers with the saved place. No such field in the answer means it did not take the change
    // (a ZIP, before the 2026-12-18 place ZIP SQL is run): say so instead of "Saved".
    if (!row || row[f] === undefined) {
      inp.value = String(l[f] == null ? "" : l[f]);
      toast(f === "postal_code" ? "ZIP not saved. Run the 2026-12-18 place ZIP SQL first" : "Not saved: the database did not take that change", true);
      return;
    }
    patchLocalRow("locations", locId, row);
    render(); routeReopen(oid); refreshDrawerChipPreview();
    toast("Saved to " + l.name + " on the Pick/Drop List");
  }).catch(function (err) { inp.value = String(l[f] == null ? "" : l[f]); toast(err.message, true); });
});
/* The appointment tick box under a stop: marks the place (Pick/Drop List -> Appointment) as needing one, or not. */
document.addEventListener("change", function (e) {
  if (!DRAWER_OID) return;
  var cb = e.target.closest && e.target.closest("#drawer [data-locappt]"); if (!cb) return;
  var oid = DRAWER_OID, locId = cb.getAttribute("data-locappt"), l = locById(locId); if (!l) return;
  var col = gridCols("pickdrop").filter(function (c) { return c.key === "c_appointment"; })[0], opts = (col && col.options) || [];
  var yes = opts.filter(function (o) { return /^\s*y/i.test(o); })[0] || "Yes", no = opts.filter(function (o) { return /^\s*n/i.test(o); })[0] || "";
  var on = cb.checked;
  customValueSet("locations", locId, "c_appointment", on ? yes : no).then(function () {
    routeReopen(oid); refreshDrawerChipPreview();
    toast(l.name + (on ? " now needs an appointment" : " no longer needs an appointment"));
  }).catch(function (err) { cb.checked = !on; toast(err.message, true); });
});
// Enter in one of those boxes saves it (leaves the box).
document.addEventListener("keydown", function (e) {
  if (e.key === "Enter" && e.target.matches && e.target.matches("#drawer [data-locfield]")) { e.preventDefault(); e.target.blur(); }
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
  // Two notes on a date (2026-12-16): a private one (only the dashboard), and one for drivers that goes out with Publish Schedule.
  openModal('<div class="modal-hd"><h2>Notes for ' + esc(isoToMdy(ds)) + '</h2></div>' +
    '<div class="modal-body">' +
    '<label class="mf"><span>Private Note</span><textarea id="daynote-text" rows="3">' + esc(existing ? existing.text || "" : "") + '</textarea></label>' +
    '<p class="modal-note">Only on the dashboard. Drivers never see it.</p>' +
    '<label class="mf"><span>Note For Drivers</span><textarea id="daynote-drv" rows="3" maxlength="200">' + esc(existing ? existing.driver_text || "" : "") + '</textarea></label>' +
    '<p class="modal-note">Shows under this date on the drivers\' and bag plant pages after the next Publish Schedule.</p></div>' +
    '<div class="modal-ft">' +
    (existing ? '<button class="btn del" id="daynote-clear" style="margin-right:auto">Delete Both</button>' : "") +
    '<button class="btn" id="modal-cancel">Cancel</button>' +
    '<button class="btn pri" id="daynote-save">Save</button></div>');
  function submit(text, drv) {
    var lost = false;
    api("day-note", { note_date: ds, text: text, driver_text: drv }).then(function (r) {
      lost = !!drv.trim() && !(r && "driver_text" in r);   // the database hasn't had its update yet: it kept only the private note
      closeModal(); return reload();
    }).then(function () {
      if (lost) toast("The private note is saved. The note for drivers needs the database update first (2026-12-16_01).", true);
      else toast(text.trim() || drv.trim() ? (drv.trim() ? "Saved. Drivers see their note after Publish." : "Note saved") : "Notes cleared");
      pubRefresh();
    }).catch(function (err) { toast(err.message, true); });
  }
  $("#daynote-save").addEventListener("click", function () { submit($("#daynote-text").value, $("#daynote-drv").value); });
  var clearBtn = $("#daynote-clear");
  if (clearBtn) clearBtn.addEventListener("click", function () { submit("", ""); });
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
  // Chip Name: the short name the load chip shows. Left empty it is guessed (the gray text, which follows the name and city as you type).
  var body = find + mfield("name", "Company Name", "text", { value: f.name }) +
    mfield("c_chip_name", "Chip Name", "text", { placeholder: locChipGuess({ name: f.name, city: f.city, state: f.state }) }) +
    mfield("address", "Address", "text", { value: f.address }) +
    '<div class="mf-row csz">' + mfield("city", "City", "text", { value: f.city }) + mfield("state", "State", "text", { value: f.state }) +
    mfield("postal_code", "ZIP", "text", { value: f.zip }) + "</div>" +
    mfield("phone", "Phone", "text") +
    (apptHtml ? '<div class="mf-row">' + dock + apptHtml + "</div>" : dock) +
    mfield("notes", "Notes", "text") + customFieldsHtml("pickdrop", ["c_appointment", "c_chip_name"]);
  openModal('<div class="modal-hd"><h2>Add Pick/Drop Location</h2></div>' +
    '<div class="modal-body">' + body + "</div>" +
    '<div class="modal-ft"><button class="btn" id="modal-cancel">Cancel</button>' +
    '<button class="btn pri" id="modal-save-loc">Add Location</button></div>');
  // Put the cursor on the first box still empty so you can just keep typing.
  // The cursor starts in Company Name (opened from a load, it already holds the typed name: carry on to Address), or in the
  // first box still empty. Search is there to save typing, but nothing pops up unless you type in it (Nate).
  var first = ["name", "address", "city", "state", "postal_code"].filter(function (k) { return !f[k === "postal_code" ? "zip" : k]; })[0] || "phone";
  setTimeout(function () {
    var chipBox = document.querySelector('#modal [data-cf="c_chip_name"]');
    if (chipBox) { chipBox.maxLength = 40; chipBox.title = "The short name on the load chip (only you see it). Leave it empty to use the guess."; }
    ["name", "city", "state"].forEach(function (k) {
      var el = document.querySelector('#modal [data-cf="' + k + '"]'); if (!el || !chipBox) return;
      el.addEventListener("input", function () {
        chipBox.placeholder = locChipGuess({ name: (document.querySelector('#modal [data-cf="name"]') || {}).value, city: (document.querySelector('#modal [data-cf="city"]') || {}).value, state: (document.querySelector('#modal [data-cf="state"]') || {}).value });
      });
    });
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
// The word showing in a cell with no text of its own (marked off, or the middle of a day off), so it can be typed over.
function offTextIn(key) {
  if (!key || key.split("|").length !== 3) return "";
  var p = key.split("|"), day = p[0] + "|" + p[1];
  return cellIsOff(key) ? "OFF" : OFFDAYS[day] && +p[2] === offMidSlot(p[1]) ? dayOffWord(day) : "";
}
// What typing in a cell saves: pto -> PTO, and OFF over the OFF of a cell marked off is no change.
function offTyped(cur, val) {
  val = offWord(val) || val;
  return val === "OFF" && cur && !String(cur.text || "").trim() && cur.fmt && cur.fmt.off ? "" : val;
}
function startEdit(td, seed) {
  if (EDITING) commitEdit();
  EDITING = { td: td };
  td.classList.add("editing");
  var cellState = CELLS[td.dataset.key] || {};
  var cellO = cellState.oid ? order(cellState.oid) : null;
  var cur = td.dataset.field ? cellRawValue(td) :
    cellO ? (cellO.driver_note || "") : (cellState.text || offTextIn(td.dataset.key));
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
    val = offTyped(cur, val);
    if (offDayType(key, val, prevT) || val === prevT) return;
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
  if (dropOf(k)) return dropClearOp(k);   // a drop day goes away whole (its link too)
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
  if (td.dataset.tc) return trackerCellValue(td);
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
  if (els.some(function (td) { return td.dataset && td.dataset.tc; })) { trackerPaste(gridShape(els), true); return; }   // order tracker cells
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
  if (e.key === "Escape" && (DRAWER_OID || MOT.who) && !EDITING) {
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
  if (DRAWER_OID || MOT.who) return;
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

