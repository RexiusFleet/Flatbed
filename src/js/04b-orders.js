/* ═══ 04b-orders ═══ the three order trackers (External Orders, Bag Orders, Internal Freight) and the Billing page ═══ */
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
/* Cancel or delete several orders at once (the trackers' picked rows, the picked loads in Staging): asks first, skips the ones
   that can't be, and says so. after runs once they are done, before the redraw. */
function ordersManyRun(ids, route, body, word, after) {
  var fail = 0, why = "";
  Promise.all(ids.map(function (id) {
    return api(route, Object.assign({ id: id }, body)).catch(function (err) { fail++; why = err.message; });
  })).then(function () {
    STAGED = STAGED.filter(function (id) { return ids.indexOf(id) < 0; });
    if (word === "deleted" && DRAWER_OID && ids.indexOf(DRAWER_OID) >= 0) closeDrawer();
    if (after) after();
    return reload();
  }).then(function () {
    var ok = ids.length - fail;
    toast(ok + " order" + (ok === 1 ? "" : "s") + " " + word + (fail ? " · " + fail + " could not be " + word + ": " + why : ""), fail > 0);
  }).catch(function (err) { toast(err.message, true); });
}
function ordersDeleteAsk(sel, after) {
  var ids = sel.filter(function (id) { var o = order(id); return o && canDeleteOrder(o); }), skipped = sel.length - ids.length;
  if (!ids.length) { toast("Those stay on file: billed external orders and delivered bag orders with an order number can't be deleted", true); return; }
  var delivered = ids.filter(function (id) { return order(id).delivery_date; }).length;
  confirmModal("Permanently delete " + ids.length + " order" + (ids.length > 1 ? "s" : "") +
    "? Scheduler placement and attached documents are also deleted. This cannot be undone." +
    (delivered ? " " + delivered + (delivered > 1 ? " of them are" : " of them is") + " already delivered." : "") +
    (skipped ? " (" + skipped + " selected order" + (skipped > 1 ? "s stay" : " stays") + " on file because billed external orders and delivered bag orders with an order number can't be deleted.)" : ""),
    function () { ordersManyRun(ids, "order/delete", {}, "deleted", after); }, "Delete " + ids.length + " Order" + (ids.length > 1 ? "s" : ""));
}
function ordersCancelAsk(sel, after) {
  var ids = sel.filter(function (id) { var o = order(id); return o && canCancelOrder(o); }), skipped = sel.length - ids.length;
  if (!ids.length) { toast("Selected orders can't be cancelled (already cancelled, delivered, or billed)", true); return; }
  confirmModal("Cancel " + ids.length + " order" + (ids.length > 1 ? "s" : "") + "? You can restore them later." +
    (skipped ? " (" + skipped + " selected order" + (skipped > 1 ? "s" : "") + " can't be cancelled and will be skipped.)" : ""),
    function () { ordersManyRun(ids, "order/cancel", { cancelled: true }, "cancelled", after); },
    "Cancel " + ids.length + " Order" + (ids.length > 1 ? "s" : ""), false, "Never Mind");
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
  var s = TSORT[TSORT_GROUP[grid]], on = s && s.key === key, w = tcolW(grid, key, width);
  (TCOL_LIST[grid] = TCOL_LIST[grid] || []).push(w);   // the table is as wide as its columns added up (trackerTableOpen)
  return '<th class="tsortable' + (cls ? " " + cls : "") + '" style="width:' + w + 'px" data-tsort="' + grid + "|" + key +
    '" data-tcol="' + grid + "|" + key + '" data-tcoldef="' + width +
    '" title="Click to sort (again to flip it, a third time to clear). Drag the right edge to resize, double-click it to fit"' +
    (on ? ' aria-sort="' + (s.dir > 0 ? "ascending" : "descending") + '"' : "") + '><div class="th-in"><span class="th-lab">' + label + "</span>" +
    (on ? '<span class="tsort-arrow">' + (s.dir > 0 ? "&uarr;" : "&darr;") + "</span>" : "") +
    '</div><span class="col-resize prev"></span><span class="col-resize"></span></th>';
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
    case "batch": var tbb = TRF.amt[o.id]; return tbb ? String(tbb.batch_no || "Sent") : null;
    case "dept": return o.transfer_department_name || "";
    case "ifno": var im = /^IF-(?:(\d+)-)?(\d+)$/.exec(o.transfer_no || ""); return im ? (+im[1] || 0) * 100000 + +im[2] : null;   // IF-12 (and the old IF-26-01)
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
function trackerCollapseToggleRow(key, label, count, colspan, cls) {
  var open = !!TRACKER_COLLAPSED_OPEN[key];
  return '<tr class="tracker-collapse-row' + (cls ? " " + cls : "") + '"><td colspan="' + colspan + '">' +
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
/* The finished orders of a tracker (Billed / Delivered), every year in one list (2026-12-15, no year picker): a row per year,
   a row per month under it, and a month's orders are only drawn once that month is opened (a page at a time). The month is
   the one the load delivered in (billed or ordered date when it has none). The newest year starts open. */
var TRACKER_MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
function trackerDoneMonth(o) { return String(o.delivery_date || o.billed_date || o.order_date || "").slice(0, 7) || "none"; }
function trackerDoneSectionsHtml(key, rows, startIndex, rowFn, colspan) {
  var by = {}, months = [];
  rows.forEach(function (o) { var m = trackerDoneMonth(o); if (!by[m]) { by[m] = []; months.push(m); } by[m].push(o); });
  months.sort(function (a, b) { return a === "none" ? 1 : b === "none" ? -1 : b.localeCompare(a); });
  var h = "", idx = startIndex, lastYear = null;
  months.forEach(function (m, mi) {
    var y = m === "none" ? "none" : m.slice(0, 4), yk = key + ":" + y;
    if (y !== lastYear) {
      lastYear = y;
      if (TRACKER_COLLAPSED_OPEN[yk] === undefined && mi === 0) TRACKER_COLLAPSED_OPEN[yk] = true;
      var total = 0; months.forEach(function (x) { if ((x === "none" ? "none" : x.slice(0, 4)) === y) total += by[x].length; });
      h += trackerCollapseToggleRow(yk, y === "none" ? "No Date" : y, total, colspan, "tc-year");
    }
    if (TRACKER_COLLAPSED_OPEN[yk]) {
      var mk = key + ":" + m;
      if (m !== "none") h += trackerCollapseToggleRow(mk, TRACKER_MONTHS[+m.slice(5, 7) - 1] + " " + y, by[m].length, colspan, "tc-month");
      if (m === "none" || TRACKER_COLLAPSED_OPEN[mk]) h += trackerCollapsedRowsHtml(mk, by[m], idx, rowFn, colspan);
    }
    idx += by[m].length;
  });
  return h;
}
/* External Orders: a load billed from this day on stays in the top list until its rate is typed (a quiet reminder; nothing is
   blocked). Loads billed before it are left where they were. */
var EXT_RATE_FROM = "2026-12-15";
function extWaitsForRate(o) {
  return !!o.billed_date && o.stage !== "cancelled" && !(Number(o.external_rate) > 0) && String(o.billed_date).slice(0, 10) >= EXT_RATE_FROM;
}
// Is this order in its page's folded Billed / Delivered list?
function trackerOrderDone(o) {
  if (o.stage === "cancelled") return true;
  if (o.kind === "external" && !o.is_transfer) return !!o.billed_date && !extWaitsForRate(o);
  return !!o.delivery_date;
}
// Opens the year and month an order is filed under, so its row is on the page (Show On Order Page).
function trackerRevealOrder(o) {
  if (!trackerOrderDone(o)) return;
  var key = o.is_transfer ? "xfer-delivered" : o.kind === "internal" ? "int-delivered" : "ext-billed", m = trackerDoneMonth(o);
  TRACKER_COLLAPSED_OPEN[key] = true; TRACKER_COLLAPSED_OPEN[key + ":" + (m === "none" ? "none" : m.slice(0, 4))] = true;
  TRACKER_COLLAPSED_OPEN[key + ":" + m] = true; TRACKER_COLLAPSED_SHOWN[key + ":" + m] = 5000;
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
    return o.kind === "external" && !o.is_transfer && !isHistorical(o);   // every year (2026-12-15)
  }).sort(externalOrderCompare);
  // A cancelled order is done too: it sits with the billed ones, off the active list (still shows Cancelled, with Restore).
  // The top list also keeps a billed load whose rate isn't typed yet (extWaitsForRate).
  var liveRows = rows.filter(function (o) { return !trackerOrderDone(o); });
  var billedRows = rows.filter(trackerOrderDone);
  if (!OCR_WORKER && !OCR_WARMED) {   // load the PDF reader and OCR engine now so the first rate con doesn't wait for them
    OCR_WARMED = true;
    setTimeout(function () { loadVendor("pdfjs").catch(function () {}); getOcrWorker().catch(function () {}); }, 1500);
  }
  var h = toolbarHtml("External Orders", {
    className: "orders-toolbar", context: "",
    secondary: syncDatesBtnHtml() + trackerBulkButtonsHtml("ext"),
    primary: '<button class="btn pri sm orders-primary-btn" id="new-order">New Order</button>'
  });
  h += '<div class="drop" id="rc-drop" style="margin:8px 14px 10px"><b>Drop a rate con here</b> or click for a new external order</div>';
  TCOL_LIST.ext = [];
  h += trackerTableOpen("ext", "external-tracker",
    trackerSelTh("ext") +
    trackerOpenTh() +
    '<th class="order-actions-col" style="width:220px">Status / Stage</th>' +
    tsortTh("ext", "order", "Order #", 120) + tsortTh("ext", "load", "Load #", 120) +
    tsortTh("ext", "broker", "Broker / Customer", 300) + tsortTh("ext", "po", "PO / PU #", 135) +
    tsortTh("ext", "delnum", "Delivery #", 150) + tsortTh("ext", "rate", "Rate", 100) + tsortTh("ext", "notes", "Private notes", 300) +
    tsortTh("ext", "tarp", "Tarp", 70) + tsortTh("ext", "curtain", "Curtain Van", 124) + tsortTh("ext", "backhaul", "Backhaul", 106) +
    tsortTh("ext", "pickup", "Pickup", 300) + tsortTh("ext", "drop", "Drop", 280) +
    tsortTh("ext", "ordered", "Ordered", 110) + tsortTh("ext", "delivered", "Delivered", 110) +
    tsortTh("ext", "docs", "Docs", 72));
  tsortRows("ext-billed", liveRows).forEach(function (o, i) { h += extOrderRowHtml(o, i, pm); });
  if (billedRows.length) {
    h += trackerCollapseToggleRow("ext-billed", "Billed", billedRows.length, EXT_TRACKER_COLS);
    if (TRACKER_COLLAPSED_OPEN["ext-billed"])
      h += trackerDoneSectionsHtml("ext-billed", tsortRows("ext-billed", billedRows), liveRows.length,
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
    // One small mark after the number, always the same size so the column never has to grow for it:
    // a filled dot = the ELD's miles; a ring = typed over (click it to go back to the ELD's miles).
    (o.miles_adjusted
      ? '<button type="button" class="fr-mark typed" data-frreset="' + o.id + '" title="Typed over' +
        (o.motive_miles != null ? " (the ELD says " + esc(o.motive_miles) + "). Click to go back to the ELD miles" : ". Click to clear back to the ELD miles") +
        '" aria-label="Typed over. Go back to the ELD miles"></button>'
      : (o.motive_miles != null ? '<span class="fr-mark eld" title="From the ELD" role="img" aria-label="From the ELD"></span>' : "")) +
    "</div></td>";
}
function freightCell(o) {
  if (!TRF.loaded && !TRF.loading) trfLoad();
  return '<td data-frcell="1"><div class="cell freight-cell"><input class="cell-i n" data-frorder="' + o.id +
    '" data-frfield="freight_amount" value="' + (o.internal_freight_amount == null ? "" : o.internal_freight_amount) +
    '"></div></td>';
}
// Which transfer the load went out in: its own column, so Transfer $ is only ever the amount.
function batchCell(o) {
  var tb = TRF.amt[o.id];
  return '<td><div class="cell n trf-batch"' + (tb ? ' title="Transferred ' + esc(trfMoney(tb.amount)) + (tb.batch_no ? " in batch " + esc(tb.batch_no) : "") + '"' : "") + ">" +
    (tb ? esc(tb.batch_no || "Sent") : "") + "</div></td>";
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
  // A finished order sits in its year and month section: redraw instead of moving the row by hand.
  if (o.kind !== "internal" || trackerOrderDone(o)) { render(); return; }
  var bucket = orders().filter(function (x) {
    return x.kind === "internal" && !trackerOrderDone(x);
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
    truckCell(o) + milesCell(o) + freightCell(o) + batchCell(o) + "</tr>";
}
var INT_TRACKER_COLS = 14;  // keep in sync with vInternal's <thead> — colspan for the Delivered toggle row
function vInternal() {
  var pm = placement();
  var rows = orders().filter(function (o) {
    return o.kind === "internal";   // every year (2026-12-15)
  }).sort(bagOrderCompare);
  // A cancelled order is done too: it sits with the delivered ones, off the active list (still shows Cancelled, with Restore).
  var liveRows = rows.filter(function (o) { return !o.delivery_date && o.stage !== "cancelled"; });
  var deliveredRows = rows.filter(function (o) { return o.delivery_date || o.stage === "cancelled"; });

  var h = toolbarHtml("Bag Orders", {
    className: "orders-toolbar", context: "",
    secondary: syncDatesBtnHtml() + '<button class="btn sm" id="int-add" title="Add a bag order (the next free number is filled in)">Add One Order</button>' + trackerBulkButtonsHtml("int"),
    primary: '<button class="btn pri sm orders-primary-btn" id="int-bulk">Add Orders</button>'
  });

  TCOL_LIST.int = [];
  h += trackerTableOpen("int", "internal-tracker",
    trackerSelTh("int") +
    trackerOpenTh() +
    '<th class="order-actions-col" style="width:220px">Status / Stage</th>' +
    tsortTh("int", "order", "Order #", 130) + tsortTh("int", "pal", "PAL", 64) +
    tsortTh("int", "customer", esc(fieldLabel("bagger", "name", "Customer")), 260) +
    tsortTh("int", "window", esc(fieldLabel("bagger", "category_id", "Time Window")), 130) +
    tsortTh("int", "ordered", "Ordered", 110) + tsortTh("int", "delivered", "Delivered", 110) +
    tsortTh("int", "notes", "Notes", 300) + tsortTh("int", "truck", "Truck", 80) + tsortTh("int", "miles", "Miles", 110) +
    tsortTh("int", "freight", "Transfer $", 110) + tsortTh("int", "batch", "Batch", 120));

  tsortRows("int-delivered", liveRows).forEach(function (o, i) { h += bagOrderRowHtml(o, i, pm); });
  if (deliveredRows.length) {
    h += trackerCollapseToggleRow("int-delivered", "Delivered", deliveredRows.length, INT_TRACKER_COLS);
    if (TRACKER_COLLAPSED_OPEN["int-delivered"])
      h += trackerDoneSectionsHtml("int-delivered", tsortRows("int-delivered", deliveredRows), liveRows.length,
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
    '<td><div class="cell n if-no" title="Set automatically, can\'t be changed">' + esc(o.transfer_no || "") + "</div></td>" + batchCell(o) + "</tr>";
}
var XFER_TRACKER_COLS = 16;  // keep in sync with vInternalFreight's <thead> — colspan for the Delivered toggle row
function vInternalFreight() {
  /* Transfers are never treated as "2025 historical" (D221 continued,
     2026-09-12) — that read-only-history concept is for the old bag/external
     import backlog; this tracker always shows a transfer under its real
     delivered-date year via the ordinary Year picker, no separate season
     concept (Nate: the year picker already does that job). */
  // Every internal freight load, whatever the year (2026-12-15): the open ones newest first, then one rolling Delivered list
  // that runs across years, the latest delivery on top. No year picker here.
  var rows = orders().filter(function (o) { return o.is_transfer; })
    .sort(function (a, b) { return String(b.order_date || "").localeCompare(String(a.order_date || "")) || (b.transfer_seq || 0) - (a.transfer_seq || 0); });
  // Transfers are never billed (no solomon #, no customer/broker, ever —
  // orders_transfer_shape) so "handled" here reads delivery_date instead of
  // billed_date, unlike External Orders' Billed group (Nate: "same with
  // internal freight if its delivered collapse it").
  // A cancelled order is done too: it sits with the delivered ones, off the active list (still shows Cancelled, with Restore).
  var liveRows = rows.filter(function (o) { return !o.delivery_date && o.stage !== "cancelled"; });
  var deliveredRows = rows.filter(function (o) { return o.delivery_date || o.stage === "cancelled"; })
    .sort(function (a, b) { return String(b.delivery_date || b.order_date || "").localeCompare(String(a.delivery_date || a.order_date || "")); });
  var depts = departmentsForPicker(null);
  var h = toolbarHtml("Internal Freight", {
    className: "orders-toolbar", context: "",
    secondary: syncDatesBtnHtml() + '<button class="btn sm" id="xfer-add" title="Add one internal freight load">Add One Order</button>' + trackerBulkButtonsHtml("xfer"),
    primary: '<button class="btn pri sm orders-primary-btn" id="xfer-bulk">Add Orders</button>'
  });
  TCOL_LIST.xfer = [];
  h += trackerTableOpen("xfer", "",
    trackerSelTh("xfer") +
    trackerOpenTh() +
    '<th class="order-actions-col" style="width:220px">Status / Stage</th>' +
    tsortTh("xfer", "notes", "Load Info", 320) +
    tsortTh("xfer", "po", "PO / Instructions", 180) + tsortTh("xfer", "dnote", "Dispatch Note", 300) + tsortTh("xfer", "dept", "Department", 140) +
    tsortTh("xfer", "pickup", "Pickup", 160) + tsortTh("xfer", "drop", "Drop", 160) +
    tsortTh("xfer", "ordered", "Ordered", 110) + tsortTh("xfer", "delivered", "Delivered", 110) +
    tsortTh("xfer", "truck", "Truck", 80) + tsortTh("xfer", "miles", "Miles", 110) +
    tsortTh("xfer", "freight", "Transfer $", 110) + tsortTh("xfer", "ifno", "IF #", 84) + tsortTh("xfer", "batch", "Batch", 120));
  var pm = placement();          // worked out once for the whole table, not once per row
  tsortRows("xfer-delivered", liveRows).forEach(function (o, i) { h += xferOrderRowHtml(o, i, pm); });
  if (deliveredRows.length) {
    h += trackerCollapseToggleRow("xfer-delivered", "Delivered", deliveredRows.length, XFER_TRACKER_COLS);
    if (TRACKER_COLLAPSED_OPEN["xfer-delivered"])
      h += trackerDoneSectionsHtml("xfer-delivered", tsortRows("xfer-delivered", deliveredRows), liveRows.length,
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
