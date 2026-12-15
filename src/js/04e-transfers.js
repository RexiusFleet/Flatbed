/* ═══ 04e-transfers ═══ Billing → Internal Transfers ═══ */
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

