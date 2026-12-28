/* ═══ 04e-transfers ═══ Billing → Internal Transfers ═══ */
/* ── Billing → Internal Transfers ─────────────────────────────────────────
   Every delivered bag and internal freight order carries a dollar amount (miles × the Internal Rate). Roughly once a week
   (sometimes mid-week) all departments are transferred together. This tab lists what is due since the last transfer, by
   department and truck, up to a chosen delivery date; Mark Transfer Done saves it as one batch with your batch number, and
   those orders drop off the list for good. Undo removes a batch and its orders become due again. */
var TRF = { linesLoading: {}, hold: {}, since: null, loaded: false, loading: false, err: "", batches: [], done: {}, amt: {}, adj: {}, from: "", through: "", past: false, open: {}, lines: {}, sel: {}, nsel: {}, settled: {}, view: null };
function trfLoad() {
  if (TRF.loading) return; TRF.loading = true;
  api("transfer/list", {}).then(function (r) {
    TRF.batches = (r && r.batches) || []; TRF.done = {}; ((r && r.done) || []).forEach(function (id) { TRF.done[id] = 1; }); TRF.err = "";
    // What each transferred order was sent for, and what has been adjusted since (so a later change to the cost can be seen).
    TRF.amt = {}; ((r && r.amounts) || []).forEach(function (x) { TRF.amt[x.id] = { amount: Number(x.amount) || 0, batch_no: x.batch_no, batch_id: x.batch_id }; });
    // Orders marked done by hand (no transfer needed): never due, and off Needs Miles Or Cost.
    TRF.settled = {}; ((r && r.settled) || []).forEach(function (x) { TRF.settled[x.id] = x; });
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
/* "Delivered since": the first delivery date the page looks at (orders delivered before it are left alone: the years before transfers
   were kept here). Kept on this computer; until one is picked it is the first day the earliest transfer covers. */
function trfSince() {
  if (TRF.since == null) { try { TRF.since = localStorage.getItem("dept12TrfSince") || ""; } catch (e) { TRF.since = ""; } }
  if (TRF.since) return TRF.since;
  var first = TRF.batches.length ? TRF.batches[TRF.batches.length - 1] : null;
  return first ? String(first.from_date || first.through_date).slice(0, 10) : TODAY.slice(0, 8) + "01";
}
function trfYear() { return TRF.year || TODAY.slice(0, 4); }
function trfYears() {
  var ys = {}; ys[TODAY.slice(0, 4)] = 1;
  (REP.data || []).forEach(function (r) { if ((r.order_type === "Bag Order" || r.order_type === "Internal Freight") && r.delivery_date) ys[String(r.delivery_date).slice(0, 4)] = 1; });
  return Object.keys(ys).sort().reverse();
}
function trfDue() {
  var thru = TRF.through || motYesterday(), last = TRF.batches[0], lastThru = last ? String(last.through_date).slice(0, 10) : "", since = trfSince();
  var out = { lines: [], missing: [], late: [], changes: [], adjust: [], held: [], heldAdj: [], later: 0, depts: {}, total: 0, miles: 0, from: "" };
  // every year (2026-12-15, no year picker): delivered on or before the Through date; orders (not cost changes) also on or after "Delivered since"
  var inRange = function (d) { return !!d && d <= thru && !(TRF.from && d < TRF.from); };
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
      if (A.inRange && TRF.hold["a" + id]) { out.heldAdj.push(A); return; }
      if (A.inRange) { out.adjust.push(A); out.total += A.diff; if (!out.from || d < out.from) out.from = d; bump(dep, trk, A.diff, 0, true); }
      return;
    }
    var amt = rptNum(r.internal_freight_amount);
    if (id && TRF.settled[id]) return;
    if (r.stage === "cancelled" || !d || d < since) return;
    if (!inRange(d)) { if (d > thru && amt > 0) out.later++; return; }
    if (!(amt > 0)) { out.missing.push({ truck: trk, no: no }); return; }
    var L = { order_id: id, no: no, department: dep, truck_number: trk, delivery_date: d, miles: mi, amount: amt };
    if (id && TRF.hold[id]) { out.held.push(L); return; }   // unticked: held back from this transfer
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
    return motIsInternal(o) && !isHistorical(o) && o.stage !== "cancelled" && d && d <= last && d >= trfSince() && !TRF.done[o.id] && !TRF.settled[o.id] && !(motNum(o.internal_freight_amount) > 0);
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
/* The page is one spreadsheet (2026-12-15), one row per order, in three sections like the order pages:
   Ready To Transfer (open; a subtotal per department; untick a row to hold it back), Needs Miles Or Cost (type the miles or the cost
   in the row and it becomes ready), Transferred (by year, month and batch; open a batch for its orders; Undo on the batch row).
   The toolbar has the two dates (Delivered since / through), the total going out, Download CSV and Mark Transfer Done. */
var TRF_COLS = 11;
function trfCells(i, c) {
  return '<tr class="' + (c.cls || "") + '"><td class="rownum">' + i + '</td><td class="trf-tick">' + (c.tick || "") + "</td>" +
    '<td class="trf-no"' + (c.oid ? ' data-open="' + c.oid + '" title="Open this order"' : "") + ">" + esc(c.no || "—") + "</td><td>" + esc(c.type) + "</td><td>" + esc(c.dept || "") + "</td>" +
    '<td class="trf-who">' + (c.whoHtml != null ? c.whoHtml : esc(c.who || "")) + "</td><td>" + esc(c.truck || "") + "</td><td>" + esc(c.date ? isoToMdy(c.date) : "") + "</td>" +
    (c.milesHtml != null ? c.milesHtml : '<td class="n">' + (c.miles ? Math.round(c.miles).toLocaleString() : "") + "</td>") +
    (c.amtHtml != null ? c.amtHtml : '<td class="n trf-amt-c">' + (c.signed ? trfSigned(c.amount) : trfMoney(c.amount)) + "</td>") + (c.batchHtml != null ? c.batchHtml : "<td>" + esc(c.batch || "") + "</td>") + "</tr>";
}
/* By Department or By Truck (kept on this computer): how Ready To Transfer is grouped. By Truck is one fold-out row per truck with its
   orders, miles and total; open it for the same rows. */
function trfView() {
  if (TRF.view == null) { try { TRF.view = localStorage.getItem("dept12TrfView") === "truck" ? "truck" : "dept"; } catch (e) { TRF.view = "dept"; } }
  return TRF.view;
}
// Past batches as <option>s, newest first ("Batch 123 · through 12/10/2026").
function trfBatchOptions(skipId) {
  return TRF.batches.filter(function (b) { return b.id !== skipId; }).map(function (b) {
    return '<option value="' + esc(b.id) + '">Batch ' + esc(b.batch_no || "(no number)") + " · through " + esc(isoToMdy(String(b.through_date).slice(0, 10))) + "</option>"; }).join("");
}
// Every change to a past batch or the marked-done list goes through one database function (2026-12-18 SQL).
function trfEdit(body, okMsg) {
  return api("transfer/edit", body).then(function () {
    TRF.sel = {}; TRF.nsel = {}; TRF.lines = {}; TRF.loaded = false; trfLoad(); if (okMsg) toast(okMsg);
  }, function (err) {
    toast(/api_transfer_edit|schema cache|does not exist/i.test(err.message) ? "Run the 2026-12-18 transfers SQL first, then try again." : err.message, true); throw err;
  });
}
// Miles and Transfer $ typed straight into a row (the cost follows the Internal Rate when only the miles change).
function trfEditCells(id, miles, amount, ready) {
  return {
    milesHtml: '<td class="trf-in' + (ready ? " trf-ed" : "") + '"><input class="cell-i n" inputmode="decimal" data-trfset="' + id + '|m" aria-label="Miles" placeholder="miles" value="' + (miles != null && miles !== "" ? esc(miles) : "") + '"></td>',
    amtHtml: '<td class="trf-in' + (ready ? " trf-ed trf-amt-c" : "") + '"><input class="cell-i n" inputmode="decimal" data-trfset="' + id + '|c" aria-label="Transfer $" ' +
      (ready ? 'value="' + esc(trfMoney(amount)) + '"' : 'placeholder="' + (amount != null ? fmtMoney(amount) : "$0.00") + '"') + "></td>"
  };
}
function trfOrderType(id) { var o = id ? order(id) : null; return o && o.is_transfer ? "Internal Freight" : "Bag Order"; }
function vTransfers() {
  if (!REP.data && !REP.loading && !REP.err) rptDataLoad(); else if (REP.stale && !REP.loading) rptDataLoad();
  if (!TRF.loaded && !TRF.loading) trfLoad();
  if (!TRF.through) TRF.through = motYesterday();
  var ready = TRF.loaded && REP.data && !TRF.err && !REP.err, due = ready ? trfDue() : null, plural = function (n, w) { return n.toLocaleString() + " " + w + (n === 1 ? "" : "s"); };
  var h = toolbarHtml("Internal Transfers", {
    className: "orders-toolbar rpt-toolbar",
    context: !ready ? "" : '<span class="trf-dates"><span class="lbl">Delivered Since</span>' +
      '<input type="text" inputmode="numeric" placeholder="MM/DD/YYYY" data-smartdate data-trfsince class="rpt-date" aria-label="Delivered since" title="Orders delivered before this date are left off this page" data-last-iso="' + trfSince() + '" value="' + esc(isoToMdy(trfSince())) + '">' +
      '<span class="lbl">Through</span><span class="rpt-seg" role="group" aria-label="Through">' +
      [[motYesterday(), "Yesterday"], [TODAY, "Today"]].map(function (x) { return '<button class="' + (TRF.through === x[0] ? "on" : "") + '" data-trfthru="' + x[0] + '">' + x[1] + "</button>"; }).join("") + "</span>" +
      '<input type="text" inputmode="numeric" placeholder="MM/DD/YYYY" data-smartdate data-trfdate class="rpt-date" aria-label="Delivered through" data-last-iso="' + TRF.through + '" value="' + esc(isoToMdy(TRF.through)) + '"></span>' +
      '<span class="trf-out"><span class="lbl">Going Out</span><b>' + trfMoney(due.total) + "</b></span>",
    secondary: '<span class="rpt-seg trf-view" role="group" aria-label="Group Ready To Transfer">' +
      [["dept", "By Department"], ["truck", "By Truck"]].map(function (x) { return '<button class="' + (trfView() === x[0] ? "on" : "") + '" data-trfview="' + x[0] + '">' + x[1] + "</button>"; }).join("") + "</span>" +
      '<button class="btn sm" data-trf="csv" title="What is going out, one line per order, as a CSV">Download CSV</button>',
    primary: '<button class="btn pri sm" data-trf="mark">Mark Transfer Done</button>'
  }) + '<div class="grid-wrap trf-sheet-wrap">';
  if (TRF.err) return h + '<div class="note-bar">' + esc(TRF.err) + "</div></div>";
  if (REP.err) return h + '<div class="note-bar">Couldn\'t load the orders: ' + esc(REP.err) + "</div></div>";
  if (!ready) return h + '<div class="empty">Loading…</div></div>';
  var OPEN = TRACKER_COLLAPSED_OPEN, i = 0, late = {};
  if (OPEN["trf-ready"] === undefined) OPEN["trf-ready"] = true;
  due.late.forEach(function (l) { if (l.order_id) late[l.order_id] = 1; });
  h += '<table class="data trf-sheet"><colgroup><col style="width:44px"><col style="width:36px"><col style="width:130px"><col style="width:124px"><col style="width:150px"><col><col style="width:70px"><col style="width:104px"><col style="width:90px"><col style="width:116px"><col style="width:130px"></colgroup>' +
    '<thead><tr><th>#</th><th></th><th>Order # / IF #</th><th>Type</th><th>Department</th><th>Customer / Load Info</th><th>Truck</th><th>Delivered</th><th class="n">Miles</th><th class="n">Transfer $</th><th>Batch</th></tr></thead><tbody>';

  // 1. Ready To Transfer
  var nReady = due.lines.length + due.adjust.length + due.held.length + due.heldAdj.length;
  h += trackerCollapseToggleRow("trf-ready", "Ready To Transfer", plural(due.lines.length + due.adjust.length, "row") + " · " + trfMoney(due.total), TRF_COLS);
  if (OPEN["trf-ready"]) {
    var byTruck = trfView() === "truck", byDep = {};
    var put = function (r, row) { var g = byTruck ? (r.truck_number || "(no truck)") : r.department; (byDep[g] = byDep[g] || []).push(row); };
    due.lines.forEach(function (l) { put(l, { l: l, on: true }); });
    due.held.forEach(function (l) { put(l, { l: l, on: false }); });
    due.adjust.forEach(function (a) { put(a, { a: a, on: true }); });
    due.heldAdj.forEach(function (a) { put(a, { a: a, on: false }); });
    Object.keys(byDep).sort(function (a, b) { return a.localeCompare(b, undefined, { numeric: true }); }).forEach(function (dep) {
      // the group's own totals: rows that are ticked (going out)
      var D = { orders: 0, adj: 0, miles: 0, amount: 0 };
      byDep[dep].forEach(function (x) { if (!x.on) return; if (x.a) { D.adj++; D.amount += x.a.diff; } else { D.orders++; D.miles += x.l.miles; D.amount += x.l.amount; } });
      var sumTxt = plural(D.orders, "order") + (D.adj ? " + " + D.adj + " adj" : "");
      if (byTruck) {
        var tk = "trf-trk:" + dep;
        h += trackerCollapseToggleRow(tk, "Truck " + dep, sumTxt + " · " + Math.round(D.miles).toLocaleString() + " mi · " + trfMoney(D.amount), TRF_COLS, "tc-month trf-trk");
        if (!OPEN[tk]) return;
      }
      byDep[dep].sort(function (x, y) { var p = x.l || x.a, q = y.l || y.a; return (x.a ? 1 : 0) - (y.a ? 1 : 0) || String(p.delivery_date).localeCompare(String(q.delivery_date)) || String(p.truck_number).localeCompare(String(q.truck_number), undefined, { numeric: true }); })
        .forEach(function (x) {
          var r = x.l || x.a, key = x.a ? "a" + r.order_id : r.order_id, ed = !x.a && r.order_id ? trfEditCells(r.order_id, r.miles ? Math.round(r.miles * 10) / 10 : "", r.amount, true) : {};
          h += trfCells(++i, { cls: "trf-row" + (x.on ? "" : " trf-held") + (x.a ? " trf-adj" : ""), oid: r.order_id, no: r.no, type: x.a ? "Adjustment" : trfOrderType(r.order_id), dept: r.department, truck: r.truck_number, date: r.delivery_date,
            tick: key ? '<input type="checkbox" data-trfhold="' + esc(key) + '"' + (x.on ? " checked" : "") + ' aria-label="In this transfer" title="Untick to hold this row back from this transfer">' : "",
            whoHtml: x.a ? '<span class="trf-note">cost changed after batch ' + esc(r.batch_no || "") + ": was " + trfMoney(r.from_amount) + ", now " + trfMoney(r.to_amount) + "</span>"
              : esc(trfLineWhat(r)) + (late[r.order_id] ? ' <span class="trf-note">missed by the last transfer</span>' : ""),
            miles: x.a ? 0 : r.miles, amount: x.a ? r.diff : r.amount, signed: !!x.a, milesHtml: ed.milesHtml, amtHtml: ed.amtHtml });
        });
      if (!byTruck) h += '<tr class="trf-sub"><td colspan="8">' + esc(dep) + " · " + sumTxt + '</td><td class="n">' + Math.round(D.miles).toLocaleString() + '</td><td class="n">' + trfMoney(D.amount) + "</td><td></td></tr>";
    });
    if (!nReady) h += '<tr class="trf-empty"><td colspan="' + TRF_COLS + '">Nothing to transfer through ' + esc(isoToMdy(TRF.through)) + ".</td></tr>";
    if (due.later) h += '<tr class="trf-empty"><td colspan="' + TRF_COLS + '">' + plural(due.later, "more order") + " delivered after " + esc(isoToMdy(TRF.through)) + " wait for the next transfer.</td></tr>";
  }

  // 2. Needs Miles Or Cost: type either one in the row
  var need = trfNoCost();
  h += trackerCollapseToggleRow("trf-need", "Needs Miles Or Cost", plural(need.length, "row"), TRF_COLS);
  if (OPEN["trf-need"]) {
    var shown = Math.min(TRACKER_COLLAPSED_SHOWN["trf-need"] || TRACKER_COLLAPSE_PAGE, need.length);
    var nTick = need.filter(function (o) { return TRF.nsel[o.id]; }).length;
    // ticked rows: mark them done (no transfer needed), or say which past batch they already went out in
    if (nTick) h += '<tr class="trf-act"><td colspan="' + TRF_COLS + '"><span class="trf-act-in"><b>' + plural(nTick, "row") + ' ticked</b><select class="rb-sel" data-trfneedgo aria-label="Mark the ticked rows">' +
      '<option value="">Mark As…</option><option value="done">Done (no transfer needed)</option>' + (TRF.batches.length ? '<optgroup label="Already transferred in">' + trfBatchOptions() + "</optgroup>" : "") +
      '</select><button class="btn sm" data-trfneedclear>Clear</button></span></td></tr>';
    need.slice(0, shown).forEach(function (o) {
      var m = motNum(o.miles), auto = m != null ? motFreightCost(m) : null, lab = syncOrderLabel(o), ed = trfEditCells(o.id, m != null ? o.miles : "", auto, false);
      h += trfCells(++i, { cls: "trf-row trf-need", oid: o.id, no: o.is_transfer ? (o.transfer_no || "") : (o.rexius_order_no || ""), type: o.is_transfer ? "Internal Freight" : "Bag Order",
        tick: '<input type="checkbox" data-trfneed="' + o.id + '"' + (TRF.nsel[o.id] ? " checked" : "") + ' aria-label="Tick to mark it done or already transferred" title="Tick to mark it done or already transferred">',
        dept: o.is_transfer ? (o.transfer_department_name || "") : trfDept(o.department), who: o.is_transfer ? (o.notes || "") : (lab[1] || ""), truck: o.truck_number || "", date: String(o.delivery_date).slice(0, 10),
        milesHtml: ed.milesHtml, amtHtml: ed.amtHtml });
    });
    h += trackerCollapseMoreRow("trf-need", shown, need.length, TRF_COLS);
    if (!need.length) h += '<tr class="trf-empty"><td colspan="' + TRF_COLS + '">Every delivered order since ' + esc(isoToMdy(trfSince())) + " has a cost.</td></tr>";
    // marked done by hand: folded, each with Undo
    var settled = orders().filter(function (o) { return TRF.settled[o.id] && !TRF.done[o.id]; });
    if (settled.length) {
      h += trackerCollapseToggleRow("trf-settled", "Marked Done", plural(settled.length, "row"), TRF_COLS, "tc-month");
      if (OPEN["trf-settled"]) settled.forEach(function (o, k) {
        var lab2 = syncOrderLabel(o), ed2 = trfEditCells(o.id, motNum(o.miles) != null ? o.miles : "", motNum(o.internal_freight_amount) || 0, true);
        h += trfCells(k + 1, { cls: "trf-row trf-held", oid: o.id, no: o.is_transfer ? (o.transfer_no || "") : (o.rexius_order_no || ""), type: o.is_transfer ? "Internal Freight" : "Bag Order",
          dept: o.is_transfer ? (o.transfer_department_name || "") : trfDept(o.department), who: o.is_transfer ? (o.notes || "") : (lab2[1] || ""), truck: o.truck_number || "", date: String(o.delivery_date || "").slice(0, 10),
          milesHtml: ed2.milesHtml, amtHtml: ed2.amtHtml,
          batchHtml: '<td class="trf-undo"><button class="btn sm" data-trfunsettle="' + o.id + '">Undo</button></td>' });
      });
    }
  }

  // 3. Transferred: year, month, batch
  var sent = TRF.batches.reduce(function (a, b) { return a + (Number(b.total) || 0); }, 0);
  h += trackerCollapseToggleRow("trf-done", "Transferred", plural(TRF.batches.length, "transfer") + " · " + trfMoney(sent), TRF_COLS);
  if (OPEN["trf-done"]) {
    var lastY = "", lastM = "";
    TRF.batches.forEach(function (b, bi) {
      var m = String(b.through_date).slice(0, 7), y = m.slice(0, 4), yk = "trf-done:" + y, mk = "trf-done:" + m, bk = "trf-b:" + b.id;
      var inY = TRF.batches.filter(function (x) { return String(x.through_date).slice(0, 4) === y; }), inM = TRF.batches.filter(function (x) { return String(x.through_date).slice(0, 7) === m; });
      var sum = function (list) { return trfMoney(list.reduce(function (a, x) { return a + (Number(x.total) || 0); }, 0)); };
      if (y !== lastY) { lastY = y; if (OPEN[yk] === undefined && bi === 0) OPEN[yk] = true; h += trackerCollapseToggleRow(yk, y, plural(inY.length, "transfer") + " · " + sum(inY), TRF_COLS, "tc-year"); }
      if (!OPEN[yk]) return;
      if (m !== lastM) { lastM = m; if (OPEN[mk] === undefined && bi === 0) OPEN[mk] = true; h += trackerCollapseToggleRow(mk, TRACKER_MONTHS[+m.slice(5, 7) - 1] + " " + y, plural(inM.length, "transfer") + " · " + sum(inM), TRF_COLS, "tc-month"); }
      if (!OPEN[mk]) return;
      var open = !!OPEN[bk];
      h += '<tr class="tracker-collapse-row tc-batch"><td colspan="' + (TRF_COLS - 1) + '"><button class="tracker-collapse-hd" data-tracker-collapse="' + esc(bk) + '" aria-expanded="' + open + '"><span><span class="tracker-collapse-arrow">&darr;</span>' +
        "Batch " + esc(b.batch_no || "(no number)") + " · done " + esc(isoToMdy(trfDay(b.done_at))) + " · " + esc((b.from_date ? isoToMdy(String(b.from_date).slice(0, 10)) + " – " : "through ") + isoToMdy(String(b.through_date).slice(0, 10))) +
        '</span><span class="tracker-collapse-ct">' + plural(Number(b.order_count) || 0, "order") + " · " + trfMoney(b.total) + '</span></button></td><td class="trf-undo"><button class="btn sm" data-trfundo="' + b.id + '">Undo</button></td></tr>';
      if (!open) return;
      var ls = TRF.lines[b.id];
      if (!ls) {
        if (!TRF.linesLoading[b.id]) { TRF.linesLoading[b.id] = 1; api("transfer/lines", { batch_id: b.id }).then(function (r) { TRF.lines[b.id] = r || []; }, function () { TRF.lines[b.id] = []; }).then(function () { delete TRF.linesLoading[b.id]; if (SUB === "transfers") render(); }); }
        h += '<tr class="trf-empty"><td colspan="' + TRF_COLS + '">Loading…</td></tr>'; return;
      }
      var picked = ls.filter(function (l) { return !l.adjustment && TRF.sel[l.order_id]; }).length;
      // ticked lines: move them to another batch, or take them out (they become due again)
      if (picked) h += '<tr class="trf-act"><td colspan="' + TRF_COLS + '"><span class="trf-act-in"><b>' + plural(picked, "order") + ' ticked</b><select class="rb-sel" data-trfmove="' + esc(b.id) + '" aria-label="Move the ticked orders">' +
        '<option value="">Move To…</option><option value="ready">Ready To Transfer (take out of this batch)</option>' + (TRF.batches.length > 1 ? '<optgroup label="Another batch">' + trfBatchOptions(b.id) + "</optgroup>" : "") +
        '</select><button class="btn sm" data-trfselclear>Clear</button></span></td></tr>';
      ls.forEach(function (l, k) {
        var o = l.order_id ? order(l.order_id) : null, no = l.order_no || l.no || (o ? (o.is_transfer ? o.transfer_no : o.rexius_order_no) : "") || "";
        h += trfCells(k + 1, { cls: "trf-row" + (l.adjustment ? " trf-adj" : ""), oid: o ? o.id : "", no: no, type: l.adjustment ? "Adjustment" : (o ? trfOrderType(o.id) : ""), dept: l.department, truck: l.truck_number, date: l.delivery_date ? String(l.delivery_date).slice(0, 10) : "",
          whoHtml: l.adjustment ? '<span class="trf-note">cost changed: was ' + trfMoney(l.from_amount) + ", now " + trfMoney(l.to_amount) + "</span>" : esc(l.order_id ? trfLineWhat(l) : ""),
          tick: l.adjustment || !l.order_id ? "" : '<input type="checkbox" data-trfsel="' + esc(l.order_id) + '"' + (TRF.sel[l.order_id] ? " checked" : "") + ' aria-label="Tick to move this order" title="Tick to move this order to another batch">',
          amtHtml: l.adjustment || !l.order_id ? null : '<td class="trf-in trf-ed trf-amt-c"><input class="cell-i n" inputmode="decimal" data-trfline="' + esc(l.order_id) + '" aria-label="Transferred $" title="What this order was transferred for. Changing it also sets the order\'s cost." value="' + esc(trfMoney(Number(l.amount) || 0)) + '"></td>',
          milesHtml: l.adjustment || !l.order_id ? null : '<td class="trf-in trf-ed"><input class="cell-i n" inputmode="decimal" data-trfmiles="' + esc(l.order_id) + '" aria-label="Miles" placeholder="miles" title="Changing the miles leaves the transferred $ as it is" value="' + (Number(l.miles) > 0 ? Math.round(Number(l.miles) * 10) / 10 : "") + '"></td>',
          miles: l.adjustment ? 0 : Number(l.miles) || 0, amount: Number(l.amount) || 0, signed: !!l.adjustment, batch: b.batch_no || "" });
      });
    });
    if (!TRF.batches.length) h += '<tr class="trf-empty"><td colspan="' + TRF_COLS + '">No transfers yet.</td></tr>';
  }
  return h + "</tbody></table></div>";
}
// Untick a row: it is held back from this transfer (until the page is reloaded or it is ticked again).
document.addEventListener("change", function (e) {
  var el = e.target;
  if (el.matches && el.matches("[data-trfhold]")) { if (el.checked) delete TRF.hold[el.dataset.trfhold]; else TRF.hold[el.dataset.trfhold] = 1; render(); return; }
  if (el.matches && el.matches("[data-trfsince]") && el.dataset.lastIso) { TRF.since = el.dataset.lastIso; try { localStorage.setItem("dept12TrfSince", TRF.since); } catch (e2) {} render(); return; }
  if (el.matches && el.matches("[data-trfneed]")) { if (el.checked) TRF.nsel[el.dataset.trfneed] = 1; else delete TRF.nsel[el.dataset.trfneed]; render(); return; }
  if (el.matches && el.matches("[data-trfsel]")) { if (el.checked) TRF.sel[el.dataset.trfsel] = 1; else delete TRF.sel[el.dataset.trfsel]; render(); return; }
  // Ticked Needs Miles Or Cost rows: done by hand, or already transferred in a past batch (they join it at $0.00; type the amount on the line there).
  if (el.matches && el.matches("[data-trfneedgo]") && el.value) {
    var nids = Object.keys(TRF.nsel), nv = el.value; if (!nids.length) return;
    if (nv === "done") { trfEdit({ action: "settle", order_ids: nids }, nids.length + " marked done").catch(function () {}); return; }
    var nlines = nids.map(function (id) { var o = order(id) || {}; return { order_id: id, department: o.is_transfer ? (o.transfer_department_name || "") : trfDept(o.department), truck_number: o.truck_number || "",
      delivery_date: String(o.delivery_date || "").slice(0, 10), miles: motNum(o.miles) != null ? String(o.miles) : "", amount: "0" }; });
    trfEdit({ action: "add", to_batch_id: nv, lines: nlines }, nids.length + " added to the batch").catch(function () {});
    return;
  }
  // Ticked lines in a past batch: to another batch, or out of it.
  if (el.matches && el.matches("[data-trfmove]") && el.value) {
    var from = el.dataset.trfmove, mv = el.value, mids = (TRF.lines[from] || []).filter(function (l) { return !l.adjustment && TRF.sel[l.order_id]; }).map(function (l) { return l.order_id; });
    if (!mids.length) return;
    if (mv === "ready") { el.value = ""; confirmModal("Take " + mids.length + " order" + (mids.length === 1 ? "" : "s") + " out of this batch? They become due again.", function () {
      trfEdit({ action: "remove", order_ids: mids }, mids.length + " taken out of the batch").catch(function () {}); }, "Take Out"); return; }
    trfEdit({ action: "move", to_batch_id: mv, order_ids: mids }, mids.length + " moved").catch(function () {});
    return;
  }
  // The amount on a transferred line: corrects the batch and sets the order's cost to match (so no adjustment shows up for it).
  if (el.matches && el.matches("[data-trfline]")) {
    var lid = el.dataset.trfline, lraw = String(el.value).replace(/[^0-9.]/g, ""), ln = Number(lraw); if (lraw === "" || isNaN(ln)) { render(); return; }
    el.disabled = true;
    api("transfer/edit", { action: "amount", order_id: lid, amount: String(ln) })
      .then(function () { return api("freight", { order_id: lid, freight_amount: String(Math.round((ln + (TRF.adj[lid] || 0)) * 100) / 100) }); })
      .then(function () { return reload(); }).then(function () { REP.stale = true; rptDataLoad(); TRF.lines = {}; TRF.loaded = false; trfLoad(); toast("Saved"); })
      .catch(function (err) { el.disabled = false; toast(/api_transfer_edit|schema cache|does not exist/i.test(err.message) ? "Run the 2026-12-18 transfers SQL first, then try again." : err.message, true); });
    return;
  }
  // Miles on a transferred line: corrects the batch line and the order. The money already sent stays as it is (type the $ to change that).
  if (el.matches && el.matches("[data-trfmiles]")) {
    var mid = el.dataset.trfmiles, mn = Number(String(el.value).replace(/[^0-9.]/g, "")), mo = order(mid); if (!(mn > 0)) { render(); return; }
    var keep = mo ? motNum(mo.internal_freight_amount) : TRF.amt[mid] ? TRF.amt[mid].amount + (TRF.adj[mid] || 0) : null;
    el.disabled = true;
    api("transfer/line-miles", { order_id: mid, miles: mn })
      .then(function () { return api("freight", { order_id: mid, miles: String(mn), freight_amount: keep == null ? "" : String(keep) }); })
      .then(function () { return api("order/update", { id: mid, miles_confirmed_at: new Date().toISOString() }); })
      .then(function () { return reload(); }).then(function () { REP.stale = true; rptDataLoad(); TRF.lines = {}; TRF.loaded = false; trfLoad(); toast("Saved"); })
      .catch(function (err) { el.disabled = false; toast(err.message, true); });
    return;
  }
  // Miles or a cost typed on a Needs Miles Or Cost row: saved to the order (the cost follows the Internal Rate from the miles), and the row becomes ready.
  if (el.matches && el.matches("[data-trfset]")) {
    var p = el.dataset.trfset.split("|"), n = Number(String(el.value).replace(/[^0-9.]/g, "")); if (!(n > 0)) { render(); return; }   // blank or 0: back to what it was
    var body = { order_id: p[0] }; if (p[1] === "m") body.miles = String(n); else body.freight_amount = String(n);
    el.disabled = true;
    api("freight", body).then(function () { return body.miles ? api("order/update", { id: p[0], miles_confirmed_at: new Date().toISOString() }) : null; })
      .then(function () { return reload(); }).then(function () { REP.stale = true; rptDataLoad(); toast("Saved"); render(); })
      .catch(function (err) { el.disabled = false; toast(err.message, true); });
  }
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
    (TRF.batches.length ? '<label class="setting-field" style="margin-top:14px"><span>Save as</span><select id="trf-into" class="rb-sel"><option value="">A new batch</option><optgroup label="Add to a past batch">' + trfBatchOptions() + "</optgroup></select></label>" : "") +
    '<label class="setting-field" id="trf-batch-f" style="margin-top:14px"><span>Batch number</span><input type="text" id="trf-batch" placeholder="e.g. the journal entry or batch number" autocomplete="off"></label></div>' +
    '<div class="modal-ft"><span style="flex:1"></span><button class="btn" id="modal-cancel">Cancel</button><button class="btn pri" id="trf-confirm">Mark Done</button></div>');
  var inp = $("#trf-batch"); if (inp) inp.focus();
  var into = $("#trf-into");
  if (into) into.addEventListener("change", function () { $("#trf-batch-f").style.display = into.value ? "none" : ""; $("#trf-confirm").textContent = into.value ? "Add To Batch" : "Mark Done"; });
  var go = function () {
    var btn = $("#trf-confirm"); if (btn.disabled) return; btn.disabled = true;
    if (into && into.value) {
      trfEdit({ action: "add", to_batch_id: into.value, lines: due.lines, adjustments: due.adjust }, "Added to the batch · " + trfMoney(due.total))
        .then(function () { closeModal(); TRF.hold = {}; }, function () { btn.disabled = false; });
      return;
    }
    api("transfer/create", { batch_no: ($("#trf-batch").value || "").trim(), through_date: TRF.through, from_date: due.from, lines: due.lines, adjustments: due.adjust })
      .then(function (b) { closeModal(); toast("Transfer marked done · " + trfMoney(b.total)); TRF.hold = {}; TRF.loaded = false; TRF.lines = {}; trfLoad(); })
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
  var vw = e.target.closest && e.target.closest("[data-trfview]");
  if (vw) { TRF.view = vw.dataset.trfview; try { localStorage.setItem("dept12TrfView", TRF.view); } catch (e2) {} render(); return; }
  if (e.target.closest && e.target.closest("[data-trfneedclear]")) { TRF.nsel = {}; render(); return; }
  if (e.target.closest && e.target.closest("[data-trfselclear]")) { TRF.sel = {}; render(); return; }
  var us = e.target.closest && e.target.closest("[data-trfunsettle]");
  if (us) { trfEdit({ action: "unsettle", order_ids: [us.dataset.trfunsettle] }, "Back on Needs Miles Or Cost").catch(function () {}); return; }
  var th = e.target.closest && e.target.closest("[data-trfthru]"); if (th) { TRF.through = th.dataset.trfthru; render(); return; }
  var u = e.target.closest && e.target.closest("[data-trfundo]");
  if (u) { var id = u.dataset.trfundo; confirmModal("Undo this transfer? Its orders become due again.", function () {
    api("transfer/delete", { id: id }).then(function () { TRF.loaded = false; TRF.lines = {}; trfLoad(); toast("Transfer undone"); }).catch(function (err) { toast(err.message, true); });
  }, "Undo Transfer"); return; }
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

