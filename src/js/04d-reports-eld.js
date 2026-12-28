/* ═══ 04d-reports-eld ═══ report data, the ELD (Motive) page and the Dashboard ═══ */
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
    h += '<tr data-motwho="' + esc(x.t) + "|" + day + '"' + (motWhoIs(x.t, day) ? ' class="sel"' : "") + '><td><button type="button" class="tk-name">' + esc(x.who || "No driver") + "</button></td><td><b>" + esc(x.t) + "</b></td>" +
      '<td class="n">' + odo(r.start_odo) + '</td><td class="n">' + odo(r.end_odo) + '</td><td class="n">' + Math.round(Number(r.miles) * 10) / 10 + "</td>" +
      '<td class="n">' + motFmtTime(r.first_on) + '</td><td class="n">' + motFmtTime(r.last_off) + "</td></tr>";
  });
  return h + "</tbody></table></div>";
}
/* Finished days in these dates that were pulled and on which no truck moved. Hidden unless Show Inactive Days is on (kept on this
   computer); a day that isn't pulled yet always shows, since nobody knows yet. */
function motIdleDays(r) {
  var last = motYesterday();
  return motDaysBetween(r.from, r.to > last ? last : r.to).filter(function (d) { return MOT.pulled[d] && !motTkRows(d).some(function (x) { return motNum(x.r.miles) > 0; }); });
}
function motIdleShown() {
  if (MOT.idle == null) { try { MOT.idle = localStorage.getItem("dept12MotIdle") === "show"; } catch (e) { MOT.idle = false; } }
  return MOT.idle;
}
/* --- one driver's day in the side window: click a name on Timekeeping. The ELD's numbers, then what was on that truck's row of the
   Scheduler that day, drawn the same (loads, Load / Deliver halves, typed notes), and any order delivered that day that sat on another day.
   Click a load to open it; the order's window then has a button back to the driver (setDrawerHtml, 03-drawer-billing.js). --- */
function motWhoIs(t, d) { return !!MOT.who && MOT.who.t === String(t) && MOT.who.d === d; }
function motWhoName() { var r = MOT.who && motRow(MOT.who.t, MOT.who.d); return (r && r.drivers) || (MOT.who ? motTruckDriver(MOT.who.t) || "Truck " + MOT.who.t : ""); }
function motWhoMark() {
  [].forEach.call(document.querySelectorAll("tr[data-motwho]"), function (tr) { var p = tr.dataset.motwho.split("|"); tr.classList.toggle("sel", motWhoIs(p[0], p[1])); });
}
function motWhoLoads(t, d) {
  var trk = (DB.trucks || []).filter(function (x) { return String(x.number) === String(t); })[0], seen = {}, h = "";
  // the chip as drawn on the Scheduler, minus dragging and its own click
  var put = function (label, oid, html) {
    html = html.replace(/ draggable="true"| data-oid="[^"]*"| data-half="[^"]*"/g, "").replace(/ title="[^"]*"/, "");
    h += '<span class="slot">' + label + "</span>" + (oid ? '<div class="tk-load" role="button" tabindex="0" data-motorder="' + esc(oid) + '" title="Open this order">' + html + "</div>" : '<div class="tk-note">' + html + "</div>");
  };
  for (var s = 1, n = Math.max(3, DAYSLOT[d] || 0); trk && s <= n; s++) {
    var key = cellKey(trk.id, d, s), v = CELLS[key], lab = window.Dept12SlotName ? window.Dept12SlotName(s - 1, n) : ""; if (!v || cellIsOff(key)) continue;
    var o = v.oid && order(v.oid), half = dropOf(key), ho = half && order(half);
    if (o) { seen[o.id] = 1; put(lab, o.id, cellInner(key).replace(/ data-from="[^"]*"/, "")); }
    else if (ho) { seen[ho.id] = 1; put(lab, ho.id, dropChipHtml(ho, v.text, key)); }
    else if (String(v.text || "").trim()) put(lab, "", esc(v.text.trim()));
  }
  motOrdersFor(t, d).forEach(function (o) { if (!seen[o.id]) put("Delivered", o.id, drawerChipMarkup(o)); });
  return h;
}
function openDriverDay(t, d) {
  var r = motRow(t, d); if (!r) { closeDrawer(); return; }
  DRAWER_OID = null; MOT.who = { t: String(t), d: d };
  var odo = function (v) { return v != null ? Number(v).toLocaleString() : "—"; }, hrs = motNum(r.hours), loads = motWhoLoads(t, d);
  setDrawerHtml('<div class="dw-hd"><div style="flex:1"><h2 id="dw-title">' + esc(motWhoName()) + '</h2><div class="sub">' + esc(fmtLongDay(d)) + " · Truck " + esc(t) + "</div></div>" +
    '<button class="btn" id="dw-close">Close</button></div><div class="dw-body"><div class="tk-facts">' +
    [["Time In", motFmtTime(r.first_on)], ["Time Out", motFmtTime(r.last_off)], ["Hours", hrs != null ? (Math.round(hrs * 10) / 10).toFixed(1) : "—"],
      ["Miles", (Math.round(Number(r.miles) * 10) / 10).toLocaleString()], ["Odometer In", odo(r.start_odo)], ["Odometer Out", odo(r.end_odo)]]
      .map(function (x) { return '<div class="mot-tile"><i>' + x[0] + "</i><b>" + x[1] + "</b></div>"; }).join("") + "</div>" +
    (loads ? '<div class="tk-day">' + loads + "</div>" : '<div class="mute">No loads on this truck that day.</div>') + "</div>");
  $("#drawer").classList.add("on"); $("#scrim").classList.add("on"); $("#drawer").setAttribute("aria-hidden", "false");
  motWhoMark();
}
function motTkHtml(r) {
  var last = motYesterday(), done = motDaysBetween(r.from, r.to > last ? last : r.to).reverse(), h = "";
  if (!done.length) return '<div class="mot-wkempty mot-pad">Today isn\'t finished yet.</div>';
  var missing = done.filter(function (d) { return !MOT.pulled[d]; });
  if (missing.length) h += '<div class="note-bar mot-miss">' + missing.length + " finished day" + (missing.length === 1 ? " isn't" : "s aren't") + " pulled from ELD yet.</div>";
  var idle = {}; if (!motIdleShown()) motIdleDays(r).forEach(function (d) { idle[d] = 1; });
  if (done.every(function (d) { return idle[d]; })) return h + '<div class="mot-wkempty mot-pad">No trucks ran on these dates.</div>';
  done.forEach(function (d) {
    if (idle[d]) return;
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
  var nIdle = !day && MOT.mode === "daily" ? motIdleDays(r).length : 0;
  var h = toolbarHtml("ELD", {
    className: "orders-toolbar rpt-toolbar mot-toolbar", context: ctx,
    secondary: (nIdle ? '<button class="btn sm" data-motidle>' + (motIdleShown() ? "Hide" : "Show") + " Inactive Days (" + nIdle + ")</button>" : "") +
      '<button class="btn sm" data-mot="all" title="Every truck-day saved from ELD, all the data, as one CSV">Download All ELD</button>',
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
  if (e.target.closest && e.target.closest("[data-motback]") && MOT.who) { openDriverDay(MOT.who.t, MOT.who.d); return; }
  var wh = e.target.closest && e.target.closest("tr[data-motwho]");
  if (wh) { var wp = wh.dataset.motwho.split("|"); openDriverDay(wp[0], wp[1]); return; }
  if (e.target.closest && e.target.closest("[data-motidle]")) { MOT.idle = !motIdleShown(); try { localStorage.setItem("dept12MotIdle", MOT.idle ? "show" : ""); } catch (x) { /* not saved on this device */ } render(); return; }
  var op = e.target.closest && e.target.closest("[data-motopen]");
  if (op) { MOT.open[op.dataset.motopen] = !MOT.open[op.dataset.motopen]; render(); return; }
  var mm = e.target.closest && e.target.closest("[data-motmode]");
  if (mm) { MOT.mode = mm.dataset.motmode; MOT.cell = ""; try { localStorage.setItem("dept12MotMode", MOT.mode); } catch (x) { /* not saved on this device */ } render(); return; }
  if (e.target.closest && e.target.closest('[data-mot="back"]')) { MOT.view = "range"; MOT.pick = null; motCalClose(); render(); }
});
document.addEventListener("keydown", function (e) {   // a load in the driver's window with the keyboard
  if ((e.key === "Enter" || e.key === " ") && e.target.matches && e.target.matches(".tk-load[data-motorder]")) { e.preventDefault(); openOrder(e.target.dataset.motorder); }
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
  if (row && row.config && row.config.per) cfg.per = row.config.per;   // each card's own dates
  RDX_GROUPS.forEach(function (x) { cfg[x[0]] = x[0] === g ? order : rdxOrder(x[0]); });
  if (row) row.config = cfg; else REP.saved = (REP.saved || []).concat([{ id: null, name: "__dashboard2", config: cfg }]);
  RDX_SAVE = RDX_SAVE.then(function () {
    var r = rdxOrderRow(), body = { name: "__dashboard2", config: r.config };
    if (r.id) body.id = r.id;
    return api("saved-report", body).then(function (res) { var rr = rdxOrderRow(); if (rr && res && res.id) rr.id = res.id; });
  }).catch(function (err) { toast("The dashboard didn't save: " + err.message, true); });
}
/* A card's own dates (2026-12-15): any card can show a different period from the rest of the dashboard: This Month, Last 3 Months,
   Year To Date or two dates of its own. Kept with the dashboard's layout (config.per[card id]); none = it follows the dashboard. */
var RDX_PER = [["month", "This Month"], ["3m", "Last 3 Months"], ["ytd", "Year To Date"]];
function rdxCardPer(id) { var row = rdxOrderRow(), per = row && row.config && row.config.per; return (per && per[id]) || null; }
function rdxCardRange(id) { var p = rdxCardPer(id); return p ? rptRange(p.per, p.from, p.to) : null; }
// The dates a card is showing, always on the card ("09/16 – 12/15"; the year too when it isn't this year): its own, or the dashboard's.
function rdxCardPerLabel(id) {
  var r = rdxCardRange(id) || rptDashRange(); return isoToMdy(r.from).slice(0, 5) + " – " + isoToMdy(r.to).slice(0, 5) + (r.from.slice(0, 4) !== TODAY.slice(0, 4) || r.to.slice(0, 4) !== TODAY.slice(0, 4) ? " " + r.to.slice(0, 4) : "");
}
function rdxCardPerSet(id, val) {
  var c = rdxCard(id); if (!c) return;
  var row = rdxOrderRow(), per = Object.assign({}, row && row.config && row.config.per || {});
  if (val) per[id] = val; else delete per[id];
  if (!row) { REP.saved = (REP.saved || []).concat([{ id: null, name: "__dashboard2", config: { v: 2 } }]); row = rdxOrderRow(); RDX_GROUPS.forEach(function (x) { row.config[x[0]] = rdxOrder(x[0]); }); }
  row.config = Object.assign({}, row.config, { per: per });
  rdxOrderSave(c.g, rdxOrder(c.g)); RDX.fig = {}; render();
}
function rdxCardPerMenu(btn, id) {
  var c = rdxCard(id), r = btn.getBoundingClientRect(), cur = rdxCardPer(id);
  var items = [{ label: (cur ? "" : "✓ ") + "Same As Dashboard", run: function () { rdxCardPerSet(id, null); } }].concat(RDX_PER.map(function (x) {
    return { label: (cur && cur.per === x[0] ? "✓ " : "") + x[1], run: function () { rdxCardPerSet(id, { per: x[0] }); } };
  })).concat([{ label: (cur && cur.per === "custom" ? "✓ " : "") + "Custom Dates…", run: function () {
    var rr = rdxCardRange(id) || rptDashRange();
    var box = function (k, lab, iso) { return '<label class="setting-field"><span>' + lab + '</span><input type="text" inputmode="numeric" placeholder="MM/DD/YYYY" data-smartdate id="rdx-per-' + k + '" data-last-iso="' + iso + '" value="' + esc(isoToMdy(iso)) + '"></label>'; };
    openModal('<div class="modal-hd"><h2>Dates for ' + esc(c.title) + '</h2></div><div class="modal-body"><p class="mrv-lead">Only this card uses these dates. The rest of the dashboard keeps its own.</p>' +
      box("from", "From", rr.from) + box("to", "To", rr.to) + '</div><div class="modal-ft"><span style="flex:1"></span><button class="btn" id="modal-cancel">Cancel</button><button class="btn pri" id="rdx-per-save" data-id="' + esc(id) + '">Save</button></div>');
  } }]);
  openMenu(r.left, r.bottom + 4, items);
}
document.addEventListener("click", function (e) {
  var b = e.target.closest && e.target.closest("[data-rdxper]");
  if (b) { e.preventDefault(); e.stopPropagation(); rdxCardPerMenu(b, b.dataset.rdxper); return; }
  var s2 = e.target.closest && e.target.closest("#rdx-per-save");
  if (s2) {
    var f = $("#rdx-per-from"), t = $("#rdx-per-to"), a = f && f.dataset.lastIso, z = t && t.dataset.lastIso;
    if (!a || !z) { toast("Type both dates first.", true); return; }
    closeModal(); rdxCardPerSet(s2.dataset.id, { per: "custom", from: a <= z ? a : z, to: a <= z ? z : a });
  }
}, true);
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
  var c = rdxCard(id), body, own = rdxCardRange(id);
  if (own) {   // this card's own dates: its figures and the period before it, worked out once per set of dates
    var pk = own.from + "|" + own.to, F = RDX.fig = RDX.fig || {};
    if (!F[pk]) { var pv = rdxPrev(own); F[pk] = { o: rdxFigure(own), b: rdxFigure(pv) }; }
    o = F[pk].o; b = F[pk].b; days = Math.round((new Date(own.to + "T12:00:00") - new Date(own.from + "T12:00:00")) / 864e5) + 1;
  }
  if (c.kind === "num") {
    var v = rdxValue(id, o), sub = v[2] != null ? v[2] : rdxCmp(v[1], rdxValue(id, b)[1], days);
    if (RDX_ELD[id] && o.unpulled) sub = '<span class="rdx-warn">' + o.unpulled + " day" + (o.unpulled === 1 ? "" : "s") + " not pulled from the ELD</span>";
    body = '<div class="rdx-big">' + v[0] + '</div><div class="rdx-sub">' + (sub || "&nbsp;") + "</div>";
  }
  else { var m = rdxListMap(id, o); body = rdxList(m[0], m[1], id); }
  return '<section class="rdx-card' + (c.kind === "list" ? " list" : "") + '" data-rdx="' + g + "|" + id + '"><div class="rdx-hd"><h3>' + esc(c.title) + '</h3><span class="rdx-acts">' +
'<button type="button" class="rdx-per' + (own ? " on" : "") + '" data-rdxper="' + id + '" title="' + (own ? "This card has its own dates. Click to change them." : "The dashboard's dates. Click to give this card its own.") + '">' + esc(rdxCardPerLabel(id)) + "</button>" +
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
  // the ELD days are read once for everything on the page: the dashboard's dates and any card's own dates (and the period before each)
  var lo = p.from, hi = r.to;
  RDX_GROUPS.forEach(function (x) { rdxOrder(x[0]).forEach(function (id) { var cr = rdxCardRange(id); if (!cr) return; var cp = rdxPrev(cr); if (cp.from < lo) lo = cp.from; if (cr.to > hi) hi = cr.to; }); });
  if (hi > TODAY) hi = TODAY;
  rdxEld({ from: r.from, to: hi }, { from: lo, to: p.to });
  RDX.fig = {};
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
