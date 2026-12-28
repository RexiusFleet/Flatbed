
/* ═══ 17-publish ═══
   Publish settings: how many days each driver gets (2026-12-15).
   Everyone gets the toolbar's Days unless a driver has their own number here. Right-click Publish Schedule (or hold it on a
   touch screen) to open the window; a driver's own number is kept on this computer (localStorage "pubTruckDays") until it is
   reset. When any driver has their own number, Publish Schedule first shows what will go out and asks.
   How it goes out: one normal Publish Schedule for everyone, then that driver's tab is swapped for their own days by the same
   database step Publish One Driver uses (api_publish_truck). Their column on Current Week keeps everyone's days. */
var PUB_DAYS = (function () {
  try { var o = JSON.parse(localStorage.getItem("pubTruckDays") || "{}"); return o && typeof o === "object" && !Array.isArray(o) ? o : {}; } catch (e) { return {}; }
})();
var PS = { edit: {} };
function pubDaysSave() { try { localStorage.setItem("pubTruckDays", JSON.stringify(PUB_DAYS)); } catch (e) { /* private mode */ } }
// Trucks that get a tab: the ones the driver page shows (active, in Fleet order).
function pubTrucks() { return (DB.trucks || []).filter(function (t) { return t.active !== false; }); }
function pubWho(t) { return dFirst(t.driver_name) || "Truck " + t.number; }
// The days one truck's tab gets: its own number, else everyone's. A number equal to everyone's is not "its own".
function pubDaysFor(truckId, map) {
  var n = parseInt((map || PUB_DAYS)[truckId], 10);
  return n >= 1 && n <= 14 && n !== CW_DAYS ? n : CW_DAYS;
}
// { truck id: days } for the trucks whose number differs from everyone's right now.
function pubCustom(map) {
  var out = {};
  pubTrucks().forEach(function (t) { var n = pubDaysFor(t.id, map); if (n !== CW_DAYS) out[t.id] = n; });
  return out;
}
function pubDayWord(n) { return n + " day" + (n === 1 ? "" : "s"); }
function pubRangeText(n) {
  var d = currentWeekDates(n); if (!d.length) return "";
  var a = isoToMdy(iso(d[0])), b = isoToMdy(iso(d[d.length - 1]));
  return a === b ? a : a + " through " + b;
}

/* ── The window: laid out like Current Week, one column per driver, the days going down. Each driver's Days box is in their
   column's heading; a day they don't get is crossed off in their column. ── */
function pubSettingsOpen() {
  PS.edit = {}; Object.keys(PUB_DAYS).forEach(function (k) { PS.edit[k] = PUB_DAYS[k]; });
  openModal('<div class="modal-hd"><h2>Publish settings</h2></div><div class="modal-body ps-body">' +
    '<p class="ps-lead">Everyone gets <b>' + pubDayWord(CW_DAYS) + "</b> from " + esc(isoToMdy(CW_START)) + " (Drivers See From and Days in the toolbar). " +
    "Give a driver their own number of days here. It stays until you reset it.</p>" +
    '<div class="ps-wrap" id="ps-grid"></div></div>' +
    '<div class="modal-ft"><button class="btn" id="ps-reset">Reset All</button><span style="flex:1"></span>' +
    '<button class="btn" id="modal-cancel">Cancel</button><button class="btn pri" id="ps-save">Save</button></div>');
  $("#modal").classList.add("wide-modal", "ps-modal");
  MODAL_DIRTY = function () { return JSON.stringify(pubCustom(PS.edit)) !== JSON.stringify(pubCustom()) ? "Close without saving the days you changed?" : ""; };
  pubSettingsPaint();
}
function pubCellHtml(truckId, ds) {
  if (OFFDAYS[truckId + "|" + ds]) return '<div class="ps-chip off">' + esc(dayOffWord(truckId + "|" + ds)) + "</div>";
  var lines = "";
  for (var s = 1, nS = Math.max(3, DAYSLOT[ds] || 0); s <= nS; s++) {
    var v = CELLS[cellKey(truckId, ds, s)], txt = "";
    if (v && v.oid) { var o = order(v.oid); txt = o ? (buildChip(o).title || "Load") : "Load"; }
    else if (v && v.text) txt = String(v.text).split("\n")[0];
    if (txt) lines += '<div class="ps-chip' + (v && v.oid ? "" : " note") + '">' + esc(txt) + "</div>";
  }
  return lines;
}
function pubSettingsPaint() {
  var grid = $("#ps-grid"); if (!grid) return;
  var ts = pubTrucks(), most = CW_DAYS, keep = grid.scrollLeft;
  ts.forEach(function (t) { most = Math.max(most, pubDaysFor(t.id, PS.edit)); });
  var dates = currentWeekDates(most);
  var h = '<table class="ps-tbl"><thead><tr><th class="ps-dcol">Day</th>' + ts.map(function (t) {
    var n = pubDaysFor(t.id, PS.edit), own = n !== CW_DAYS;
    return '<th class="' + (own ? "own" : "") + '"><span class="ps-name"><b>' + esc(pubWho(t)) + '</b><span class="ps-trk">' + esc(t.number) + "</span></span>" +
      '<span class="fb-fs" aria-label="Days for ' + esc(pubWho(t)) + '">' +
        '<button class="fb-fs-b" type="button" data-ps-step="-1" data-ps-truck="' + t.id + '" title="One fewer day"' + (n <= 1 ? " disabled" : "") + ">&minus;</button>" +
        '<input class="fb-fs-inp" type="text" inputmode="numeric" data-ps-days="' + t.id + '" value="' + n + '" title="Days (1–14)">' +
        '<button class="fb-fs-b" type="button" data-ps-step="1" data-ps-truck="' + t.id + '" title="One more day"' + (n >= 14 ? " disabled" : "") + ">+</button>" +
      "</span>" +
      '<span class="ps-own">' + (own ? '<button class="ps-x" type="button" data-ps-clear="' + t.id + '" title="Back to everyone\'s days">Reset</button>' : "Same as everyone") + "</span></th>";
  }).join("") + "</tr></thead><tbody>";
  dates.forEach(function (day, i) {
    var ds = iso(day);
    h += '<tr><th class="ps-dcol' + (ds === TODAY ? " today" : "") + '"><span>' + DOW[day.getUTCDay()] + "</span>" + esc(isoToMdy(ds).slice(0, 5)) + (i >= CW_DAYS ? '<small>extra day</small>' : "") + "</th>" +
      ts.map(function (t) {
        var n = pubDaysFor(t.id, PS.edit), cut = i >= n;
        return '<td class="' + (cut ? "cut" : "") + '">' + (cut ? '<div class="ps-cutnote">Not sent</div>' : "") + pubCellHtml(t.id, ds) + "</td>";
      }).join("") + "</tr>";
  });
  grid.innerHTML = h + "</tbody></table>";
  grid.scrollLeft = keep;
  var foot = $("#ps-foot"); if (foot) foot.remove();
  grid.insertAdjacentHTML("afterend", '<p class="ps-foot" id="ps-foot">A driver\'s own tab shows their days. Current Week keeps everyone\'s ' + pubDayWord(CW_DAYS) + " for every driver.</p>");
}
function pubSettingsSet(truckId, n) {
  n = Math.max(1, Math.min(14, parseInt(n, 10) || CW_DAYS));
  if (n === CW_DAYS) delete PS.edit[truckId]; else PS.edit[truckId] = n;
  pubSettingsPaint();
  var back = document.querySelector('[data-ps-days="' + truckId + '"]'); if (back && document.activeElement && document.activeElement.tagName === "BODY") back.focus();
}
document.addEventListener("contextmenu", function (e) {
  if (!(e.target.closest && e.target.closest("#push-driver-tabs"))) return;
  e.preventDefault(); pubSettingsOpen();
});
document.addEventListener("click", function (e) {
  var q = function (s) { return e.target.closest && e.target.closest(s); }, el;
  if (!q("#modal.ps-modal")) return;
  if ((el = q("[data-ps-clear]"))) { pubSettingsSet(el.dataset.psClear, CW_DAYS); return; }
  if ((el = q("[data-ps-step]"))) { pubSettingsSet(el.dataset.psTruck, pubDaysFor(el.dataset.psTruck, PS.edit) + parseInt(el.dataset.psStep, 10)); return; }
  if (q("#ps-reset")) { PS.edit = {}; pubSettingsPaint(); return; }
  if (q("#ps-save")) {
    PUB_DAYS = pubCustom(PS.edit); pubDaysSave(); MODAL_DIRTY = null; closeModal();
    var n = Object.keys(PUB_DAYS).length;
    toast(n ? n + " driver" + (n === 1 ? " has" : "s have") + " their own days. They go out with the next Publish Schedule." : "Everyone gets the same days.");
    pubRefresh(true); if (SUB === "driver") render();
    return;
  }
});
document.addEventListener("change", function (e) {
  var el = e.target.closest && e.target.closest("[data-ps-days]"); if (el) pubSettingsSet(el.dataset.psDays, el.value);
});
/* ── Publish Schedule ── */
// The button: with nobody on their own days it publishes at once, as always. Otherwise it shows what will go out first.
function publishScheduleClick(btn) {
  if (btn.disabled) return;
  var custom = pubCustom(), ids = Object.keys(custom);
  if (!ids.length) { publishScheduleRun(btn, {}); return; }
  openModal('<div class="modal-hd"><h2>Publish with these settings?</h2></div><div class="modal-body">' +
    '<table class="ps-sum"><tbody>' + pubTrucks().filter(function (t) { return custom[t.id]; }).map(function (t) {
      return "<tr><td><b>" + esc(pubWho(t)) + "</b></td><td>" + pubDayWord(custom[t.id]) + "</td><td>" + esc(pubRangeText(custom[t.id])) + "</td></tr>";
    }).join("") + "<tr class=\"ps-all\"><td>Everyone else</td><td>" + pubDayWord(CW_DAYS) + "</td><td>" + esc(pubRangeText(CW_DAYS)) + "</td></tr></tbody></table></div>" +
    '<div class="modal-ft"><button class="btn" id="ps-change">Change Settings</button><span style="flex:1"></span>' +
    '<button class="btn" id="modal-cancel">Cancel</button><button class="btn pri" id="ps-go">Publish Schedule</button></div>');
  $("#ps-change").addEventListener("click", function () { closeModal(); pubSettingsOpen(); });
  $("#ps-go").addEventListener("click", function () { closeModal(); publishScheduleRun($("#push-driver-tabs") || btn, custom); });
}
function publishScheduleRun(btn, custom) {
  btn.disabled = true;
  toast("Publishing the schedule…");
  api("sheets/push-driver-tabs", { start_date: CW_START, days: CW_DAYS, truck_days: custom })
    .then(function (r) {
      // The publish stamps loads.pushed_at server-side, which flips external chips over to the truck's driver-color tint
      // (pushColorFor); reload so the Scheduler / Current Week / Driver Tabs show it right away.
      return reload().then(function () {
        if (r.published_at) { try { localStorage.setItem("cwAdoptedAt", r.published_at); } catch (e) { /* private mode */ } }
        DRIVER_SIG = "x"; loadDriverActivity(); PUB.at = 0; PUB.n = 0; PUB.dirty = {};
        var own = (r.own_days || []).length, bad = r.own_failed || [];
        if (bad.length) toast("Schedule published, but " + bad.map(function (x) { return x.who; }).join(", ") + " got everyone's days: " + bad[0].error, true);
        else toast("Schedule published · " + r.pushed.length + " driver tab(s)" + (own ? " · " + own + " on their own days" : ""));
        if (own || bad.length) pubRefresh(true);
      });
    })
    .catch(function (err) { toast(err.message, true); })
    .then(function () { btn.disabled = false; var b = $("#push-driver-tabs"); if (b) b.disabled = false; });
}
