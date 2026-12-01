/* Flatbed Schedule — the Pick/Drop List for drivers, a location's details, photos and files, edit requests, and
 * Upload.
 *
 *   Dept12Places.init(ctx)    driver.js hands over what this needs (rpc, sign-in token, who is signed in, toast …)
 *   Dept12Places.listHtml()   the Pick/Drop List tab: every location A to Z, searchable
 *   Dept12Places.mounted()    after the tab is drawn (puts the search box and the scroll back)
 *   Dept12Places.arrowHtml(id)  the small › on a load's pick / drop / store line
 *
 * A location opens in a panel on the right (it stays open while the schedule redraws). From there: Photos & Docs, and
 * Edit Info Or Add Photos. To the driver an edit is simply saved: their new values show at once with a "Pending" tag.
 * Behind that it goes to the office (app_location_change) and the list itself changes when the office approves; the
 * driver's copy (kept on this device) goes away once the office has decided.
 * Upload (on each load next to Scan POD, and on the toolbar) opens a window like the scanner's: Take Photo / Upload Photo,
 * photos kept in colour (or PDFs), Done sends them to the office (app_office_upload).
 * Files go to the "location-files" storage folder: pending/… for an edit, inbox/… for an upload.
 */
(function () {
"use strict";

var C = null;                                    // from driver.js
var P = { find: {}, qFrame: 0, list: null, at: 0, loading: null, q: "", scroll: 0, open: null, edit: null, del: null, err: "" };
var CACHE = "dept12Places", MINE = "dept12PlacesMine";
// The driver's own saved changes, shown as if made until the office decides: { location id: { phone, dock_hours, appointment, note } }.
var MY = {};
try { MY = JSON.parse(localStorage.getItem(MINE) || "{}") || {}; } catch (e) { MY = {}; }
function saveMine() { try { localStorage.setItem(MINE, JSON.stringify(MY)); } catch (e) { /* no storage */ } }
// A location as this driver sees it: the list's values with their own pending changes on top.
function view(l) {
  var m = l && l.mine_pending && MY[l.id]; if (!m) return l;
  var v = Object.assign({}, l, { pend: {} });
  ["phone", "dock_hours", "appointment"].forEach(function (k) { if (m[k] !== undefined) { v[k] = m[k]; v.pend[k] = true; } });
  if (m.note) { v.notes = [l.notes, m.note].filter(Boolean).join(" | "); v.pend.notes = true; }
  if (m.files) v.pend.files = m.files;
  if (m.del) v.pend.del = true;
  return v;
}

function esc(s) {
  return String(s == null ? "" : s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; });
}
function $(s, r) { return (r || document).querySelector(s); }
function emp() { var w = C && C.who(); return w && w.emp; }
function byId(id) { return (P.list || []).filter(function (l) { return l.id === id; })[0] || null; }
function clientId() { return Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 10); }
function safeName(n) { return String(n || "file").replace(/[^\w.\-]+/g, "_").replace(/^_+/, "").slice(-80) || "file"; }

/* ── Loading the list ── */
function load(force) {
  if (!C || !emp()) return Promise.resolve(null);
  if (P.loading) return P.loading;
  if (!force && P.list && Date.now() - P.at < 5 * 60 * 1000) return Promise.resolve(P.list);
  if (!P.list) {
    try { var c = JSON.parse(localStorage.getItem(CACHE) || "null"); if (c && c.list) { P.list = c.list; P.at = 0; } } catch (e) { /* no cache */ }
  }
  P.loading = C.rpc("app_places", { p_emp: emp() }).then(function (list) {
    P.list = list || []; P.at = Date.now(); P.err = "";
    // The office has decided (approved or not): drop this device's copy of the change.
    Object.keys(MY).forEach(function (id) { var l = byId(id); if (!l || !l.mine_pending) delete MY[id]; }); saveMine();
    try { localStorage.setItem(CACHE, JSON.stringify({ list: P.list })); } catch (e) { /* too big or no storage: fine */ }
    return P.list;
  }, function (err) {
    P.err = (err && err.message) || "Couldn't load the list";
    return P.list;
  }).then(function (l) { P.loading = null; redrawOpen(); if (onTab()) C.redraw(); return l; });
  return P.loading;
}
function onTab() { return !!document.querySelector(".plc-list"); }

/* ── The tab ── */
// Every row is drawn once; the search only hides and shows rows (P.find: row id -> its search text), so typing stays smooth.
function rowsHtml() {
  var q = P.q.trim().toLowerCase(), last = "", h = "", n = 0;
  P.find = {};
  (P.list || []).forEach(function (l0) {
    var l = view(l0), text = [l.name, l.address, l.city, l.state, l.phone].join(" ").toLowerCase(), hit = !q || text.indexOf(q) >= 0;
    P.find[l.id] = text; if (hit) n++;
    var ch = String(l.name || "").charAt(0).toUpperCase(); ch = /[A-Z]/.test(ch) ? ch : "#";
    if (ch !== last) { h += '<tr class="plc-letter"' + (q ? " hidden" : "") + '><td colspan="8">' + ch + "</td></tr>"; last = ch; }
    h += '<tr data-place="' + esc(l.id) + '"' + (P.open === l.id ? ' class="on"' : "") + (hit ? "" : " hidden") + "><td>" + esc(l.name) +
      (l.pend ? ' <span class="plc-tag wait">' + (l.pend.del ? "Delete Suggested" : "Pending") + "</span>" : "") + "</td><td>" + esc(l.address) + "</td><td>" + esc(l.city) +
      "</td><td>" + esc(l.state) + "</td><td>" + esc(l.phone) + "</td><td>" + esc(l.dock_hours) + "</td><td>" + esc(l.appointment) +
      "</td><td>" + ((l.files || []).length || "") + "</td></tr>";
  });
  return { html: h, n: n };
}
function filterRows() {
  var body = $("#plc-rows"); if (!body) return;
  var q = P.q.trim().toLowerCase(), n = 0, rows = body.rows;
  for (var i = 0; i < rows.length; i++) {
    var tr = rows[i], id = tr.getAttribute("data-place");
    var show = id ? !q || (P.find[id] || "").indexOf(q) >= 0 : !q;     // the A, B, C… lines show only when not searching
    if (show && id) n++;
    if (tr.hidden === show) tr.hidden = !show;
  }
  var c = $("#plc-n"); if (c) c.textContent = n + " places";
}
function listHtml() {
  if (!P.list) load();
  var r = rowsHtml();
  return '<div class="plc-list"><div class="plc-tools"><input id="plc-q" type="search" placeholder="Search name, city, street, phone" autocomplete="off" value="' + esc(P.q) + '">' +
    '<span class="lbl" id="plc-n">' + (P.list ? r.n + " places" : "") + "</span>" +
    (P.err ? '<span class="plc-err">' + esc(P.err) + "</span>" : "") + "</div>" +
    '<div class="plc-scroll grid-wrap">' + (P.list ? '<table class="plc-tbl"><thead><tr><th>Company</th><th>Address</th><th>City</th><th>St</th><th>Phone</th><th>Dock Hours</th><th>Appt</th><th>Photos &amp; Docs</th></tr></thead><tbody id="plc-rows">' + r.html + "</tbody></table>"
      : '<div class="drv-note"><b>Loading the Pick/Drop List…</b></div>') + "</div></div>";
}
function mounted() {
  var sc = $(".plc-scroll"); if (sc) sc.scrollTop = P.scroll;
  if (P.focusSearch) { var q = $("#plc-q"); if (q) { q.focus(); q.setSelectionRange(q.value.length, q.value.length); } P.focusSearch = false; }
}
document.addEventListener("input", function (e) {
  if (e.target.id !== "plc-q") return;
  P.q = e.target.value;
  if (!P.qFrame) P.qFrame = requestAnimationFrame(function () { P.qFrame = 0; filterRows(); });   // at most once per screen frame
});
document.addEventListener("scroll", function (e) { if (e.target && e.target.classList && e.target.classList.contains("plc-scroll")) P.scroll = e.target.scrollTop; }, true);

/* ── The small › on a load ── */
function arrowHtml(id, cls) {
  return '<button type="button" class="loc-more' + (cls ? " " + cls : "") + '" data-place="' + esc(id) + '" aria-label="Dock hours, phone, photos and more" title="Dock hours, phone, photos and more">›</button>';
}

/* ── The location panel (outside the schedule, so a redraw never closes it or wipes what is being typed) ── */
function panel() {
  var el = $("#plc-panel");
  if (!el) {
    el = document.createElement("aside"); el.id = "plc-panel"; el.className = "plc-panel"; el.setAttribute("role", "dialog"); el.setAttribute("aria-label", "Location");
    document.body.appendChild(el);
  }
  return el;
}
function openPlace(id) {
  P.open = id; P.edit = null; P.del = null;
  var el = panel(); el.classList.add("on");
  drawPanel();
  if (!byId(id)) load(true);
  var tr = document.querySelector('tr[data-place="' + id + '"]');
  document.querySelectorAll(".plc-tbl tr.on").forEach(function (x) { x.classList.remove("on"); });
  if (tr) { tr.classList.add("on"); }
}
function closePlace() {
  if (P.edit && editChanged() && !window.confirm("Close without saving your changes?")) return;
  P.open = null; P.edit = null; P.del = null; dropPicks();
  var el = $("#plc-panel"); if (el) el.classList.remove("on");
  document.querySelectorAll(".plc-tbl tr.on").forEach(function (x) { x.classList.remove("on"); });
}
function redrawOpen() { if (P.open && !P.edit && !P.del && $("#plc-panel.on")) drawPanel(); }
function row(label, val, pend) { return '<div class="plc-row"><span>' + label + "</span><span>" + (val ? esc(val) : "—") + (pend ? ' <span class="plc-tag wait">Pending</span>' : "") + "</span></div>"; }
function drawPanel() {
  var l = view(byId(P.open)), el = panel();
  var top = '<div class="plc-top"><button class="btn" type="button" data-plc="close">Close</button><span style="flex:1"></span>' +
    (onTab() ? "" : '<button class="btn" type="button" data-plc="list">See In Pick/Drop List</button>') + "</div>";
  if (!l) { el.innerHTML = top + '<div class="plc-sec">' + (P.loading ? "Loading…" : "This location is not on the list.") + "</div>"; return; }
  if (P.edit) { el.innerHTML = top + editHtml(l); return; }      // l is the driver's view: they edit what they see
  if (P.del) { el.innerHTML = top + delHtml(l); return; }
  var n = (l.files || []).length;
  el.innerHTML = top + '<div class="plc-body"><div class="plc-hd"><h3>' + esc(l.name) + "</h3><p>" + esc([l.address, [l.city, l.state].filter(Boolean).join(" ")].filter(Boolean).join(", ")) + "</p></div>" +
    '<div class="plc-sec">' + row("Phone", l.phone, l.pend && l.pend.phone) + row("Dock Hours", l.dock_hours, l.pend && l.pend.dock_hours) +
    row("Appointment", l.appointment, l.pend && l.pend.appointment) + row("Notes", l.notes, l.pend && l.pend.notes) +
    (l.pend && l.pend.files ? row("Photos", l.pend.files + " added", true) : "") + "</div>" +
    '<div class="plc-btns">' + (mapUrl(l) ? '<button class="btn" type="button" data-plc="map">' + (l.store ? "Store Map" : "Map") + "</button>" : "") +
    '<button class="btn" type="button" data-plc="files"' + (n ? "" : " disabled") + ">Photos &amp; Docs" + (n ? " (" + n + ")" : "") + "</button>" +
    '<button class="btn pri" type="button" data-plc="edit">Edit Info Or Add Photos</button></div>' +
    '<div class="plc-btns plc-btns-del">' + (l.pend && l.pend.del ? '<span class="plc-tag wait">Delete Suggested</span>'
      : '<button class="btn bad" type="button" data-plc="del">Suggest Delete</button>') + "</div></div>";
}

/* ── Map: the location's picture link (Pick/Drop List -> Map, the same link as Bagger Customers -> Store Map) ──
   https picture links only, same rule as the schedule's Store Map. A github.com ".../blob/..." page link is turned into its raw picture. */
function mapUrl(l) {
  var u = String((l && l.map_url) || "").trim();
  var gh = /^https:\/\/github\.com\/([^\/]+)\/([^\/]+)\/(?:blob|raw)\/(.+)$/i.exec(u);
  if (gh) u = "https://raw.githubusercontent.com/" + gh[1] + "/" + gh[2] + "/" + gh[3].replace(/\?raw=true$/i, "");
  return /^https:\/\/[^\s"'<>]+$/i.test(u) && /\.(png|jpe?g|webp|gif)(\?|#|$)/i.test(u) ? u : "";
}
// Full screen, the same window (and Close / Escape) the schedule's Store Map uses (driver.js closes any .smap).
function openMap(l) {
  var u = mapUrl(l), label = l.store ? "Store Map" : "Map"; if (!u || document.querySelector(".smap")) return;
  var el = document.createElement("div");
  el.className = "smap"; el.setAttribute("role", "dialog"); el.setAttribute("aria-label", label);
  el.innerHTML = '<div class="smap-top"><button class="btn" data-smap-close>Close</button>' +
    '<div class="smap-title"><b>' + esc(l.name) + "</b><span>" + label + "</span></div>" +
    '<a class="btn" href="' + esc(u) + '" target="_blank" rel="noopener">Open Full Size</a></div>' +
    '<div class="smap-body"><img src="' + esc(u) + '" alt="' + esc(label + " for " + l.name) + '"></div>';
  document.body.appendChild(el);
  document.body.style.overflow = "hidden";
}

/* ── Suggest Delete: nothing is deleted; the office gets it under "Needs your OK" and decides ── */
function delHtml(l) {
  var d = P.del;
  return '<div class="plc-body"><div class="plc-hd"><h3>Suggest Deleting ' + esc(l.name) + "</h3><p>It stays on the list. The office gets your suggestion and decides.</p></div>" +
    '<div class="plc-sec"><label class="plc-field"><span>Why (optional)</span><textarea data-pdr rows="3" placeholder="Closed, moved, a duplicate…">' + esc(d.reason) + "</textarea></label></div>" +
    '<div class="plc-btns"><button class="btn" type="button" data-plc="delcancel">Cancel</button><button class="btn pri" type="button" data-plc="delsend"' + (d.busy ? " disabled" : "") + ">" +
    (d.busy ? "Sending…" : "Send Suggestion") + "</button></div></div>";
}
function sendDel() {
  var l0 = byId(P.open), d = P.del; if (!l0 || !d || d.busy) return;
  var ta = document.querySelector("#plc-panel [data-pdr]"); if (ta) d.reason = ta.value;
  d.busy = true; drawPanel();
  C.rpc("app_location_change", { p_emp: emp(), p_location_id: l0.id, p_changes: { delete: true, reason: d.reason.trim() }, p_files: [], p_client_id: d.id }).then(function () {
    var m = l0.mine_pending && MY[l0.id] ? MY[l0.id] : {};
    m.del = true; MY[l0.id] = m; saveMine();
    P.del = null; l0.mine_pending = true; drawPanel(); refreshRows();
    C.toast("Sent to the office.");
  }, function (err) {
    d.busy = false; drawPanel();
    C.toast((err && err.network) || /fetch|network|load failed/i.test((err && err.message) || "") ? "No signal. Send it again when you have signal." : "Couldn't send: " + ((err && err.message) || "try again") + ".", true);
  });
}

/* ── Edit request ── */
function editChanged() {
  var l = view(byId(P.open)), e = P.edit; if (!l || !e) return false;
  return e.phone !== (l.phone || "") || e.dock_hours !== (l.dock_hours || "") || e.appointment !== (l.appointment || "") || !!e.note.trim() || e.files.length > 0;
}
function editHtml(l) {
  var e = P.edit;
  var fld = function (k, label, was) {
    var val = e[k], ch = val !== (was || "");
    var input = k === "appointment"
      ? '<select data-pe="appointment"><option value=""></option><option' + (val === "Yes" ? " selected" : "") + ">Yes</option><option" + (val === "No" ? " selected" : "") + ">No</option></select>"
      : '<input data-pe="' + k + '" value="' + esc(val) + '"' + (k === "phone" ? ' inputmode="tel"' : "") + ">";
    return '<label class="plc-field' + (ch ? " ch" : "") + '"><span>' + label + "</span>" + input + (ch ? '<em>Now: ' + (esc(was) || "blank") + "</em>" : "") + "</label>";
  };
  return '<div class="plc-body"><div class="plc-hd"><h3>Edit ' + esc(l.name) + "</h3></div>" +
    '<div class="plc-sec">' + fld("phone", "Phone", l.phone) + fld("dock_hours", "Dock Hours", l.dock_hours) + fld("appointment", "Appointment", l.appointment) +
    '<label class="plc-field"><span>Add a note</span><textarea data-pe="note" rows="3" placeholder="Something the next driver should know">' + esc(e.note) + "</textarea></label></div>" +
    '<div class="plc-sec"><span class="lbl">Add photos or documents</span>' + picksHtml(e.files) +
    '<label class="plc-add">+ Take Photo Or Choose File<input type="file" accept="image/*,application/pdf" multiple data-pfile="edit" hidden></label></div>' +
    '<div class="plc-btns"><button class="btn" type="button" data-plc="cancel">Cancel</button><button class="btn pri" type="button" data-plc="send"' + (e.busy ? " disabled" : "") + ">" + (e.busy ? "Saving…" : "Save") + "</button></div></div>";
}
function picksHtml(files) {
  return files.length ? '<div class="plc-thumbs">' + files.map(function (f, i) {
    return '<div class="plc-thumb' + (f.kind === "document" ? " doc" : "") + '">' + (f.kind === "document" ? '<span>' + esc(f.name) + "</span>" : '<img alt="" src="' + f.url + '">') +
      '<button type="button" class="plc-x" data-prm="' + i + '" aria-label="Remove">×</button></div>';
  }).join("") + "</div>" : "";
}
function dropPicks() { (P.edit ? P.edit.files : []).forEach(function (f) { if (f.url) URL.revokeObjectURL(f.url); }); }

// A photo is made smaller before it goes (longest side 2000 px, JPEG), so it sends on a weak signal. PDFs go as they are.
function prepFile(file) {
  var isPdf = file.type === "application/pdf" || /\.pdf$/i.test(file.name);
  if (isPdf) return Promise.resolve({ blob: file, name: safeName(file.name), mime: "application/pdf", kind: "document" });
  return new Promise(function (res) {
    var url = URL.createObjectURL(file), img = new Image();
    img.onload = function () {
      var s = Math.min(1, 2000 / Math.max(img.naturalWidth, img.naturalHeight)), c = document.createElement("canvas");
      c.width = Math.round(img.naturalWidth * s); c.height = Math.round(img.naturalHeight * s);
      c.getContext("2d").drawImage(img, 0, 0, c.width, c.height); URL.revokeObjectURL(url);
      c.toBlob(function (b) { res({ blob: b || file, name: safeName(file.name).replace(/\.\w+$/, "") + ".jpg", mime: "image/jpeg", kind: "photo" }); }, "image/jpeg", 0.85);
    };
    img.onerror = function () { URL.revokeObjectURL(url); res({ blob: file, name: safeName(file.name), mime: file.type || "application/octet-stream", kind: "photo" }); };
    img.src = url;
  });
}
function upload(path, blob, mime) {
  var b = C.base();
  return C.token().then(function (token) {
    var h = { "apikey": b.key, "Content-Type": mime || "application/octet-stream", "x-upsert": "false" };
    if (token) h.Authorization = "Bearer " + token;
    return fetch(b.url + "/storage/v1/object/location-files/" + path.split("/").map(encodeURIComponent).join("/"), { method: "POST", headers: h, body: blob });
  }).then(function (r) {
    if (r.ok) return path;
    return r.text().then(function (t) {
      if (/"statusCode":"?409|Duplicate|already exists/i.test(t)) return path;      // an earlier try got this file there
      throw new Error("the upload failed (" + r.status + ")");
    });
  }, function (err) { err.network = true; throw err; });
}
function uploadAll(folder, files) {
  var list = [];
  return files.reduce(function (chain, f, i) {
    return chain.then(function () {
      var path = folder + "/" + (i + 1) + "-" + f.name;
      return upload(path, f.blob, f.mime).then(function () { list.push({ path: path, name: f.name, kind: f.kind, mime: f.mime }); });
    });
  }, Promise.resolve()).then(function () { return list; });
}
function sendEdit() {
  var l0 = byId(P.open), l = view(l0), e = P.edit; if (!l0 || !e || e.busy) return;
  readFields();
  if (!editChanged()) { C.toast("Nothing changed yet.", true); return; }
  var changes = {};
  if (e.phone !== (l.phone || "")) changes.phone = e.phone;
  if (e.dock_hours !== (l.dock_hours || "")) changes.dock_hours = e.dock_hours;
  if (e.appointment !== (l.appointment || "")) changes.appointment = e.appointment;
  if (e.note.trim()) changes.note = e.note.trim();
  e.busy = true; drawPanel();
  uploadAll("pending/" + e.id, e.files).then(function (files) {
    return C.rpc("app_location_change", { p_emp: emp(), p_location_id: l0.id, p_changes: changes, p_files: files, p_client_id: e.id });
  }).then(function () {
    var m = l0.mine_pending && MY[l0.id] ? MY[l0.id] : {};
    Object.keys(changes).forEach(function (k) { m[k] = k === "note" && m.note ? m.note + " | " + changes.note : changes[k]; });
    if (e.files.length) m.files = (m.files || 0) + e.files.length;
    MY[l0.id] = m; saveMine();
    dropPicks(); P.edit = null; l0.mine_pending = true; drawPanel(); refreshRows();
    C.toast("Saved.");
  }, function (err) {
    e.busy = false; drawPanel();
    C.toast((err && err.network) || /fetch|network|load failed/i.test((err && err.message) || "") ? "No signal. Your changes are still here; save again when you have signal." : "Couldn't save: " + ((err && err.message) || "try again") + ".", true);
  });
}
function refreshRows() { var body = $("#plc-rows"); if (body) body.innerHTML = rowsHtml().html; }

/* ── Photos & Docs ── */
function signedUrl(path) {
  var b = C.base();
  return C.token().then(function (token) {
    var h = { "apikey": b.key, "Content-Type": "application/json" };
    if (token) h.Authorization = "Bearer " + token;
    return fetch(b.url + "/storage/v1/object/sign/location-files/" + path.split("/").map(encodeURIComponent).join("/"), { method: "POST", headers: h, body: JSON.stringify({ expiresIn: 600 }) });
  }).then(function (r) { return r.json().then(function (j) { if (!r.ok) throw new Error(j.message || "Couldn't open it"); return j; }); })
    .then(function (j) { var u = j.signedURL || j.signedUrl || ""; return /^https?:/.test(u) ? u : b.url + "/storage/v1" + (u.charAt(0) === "/" ? "" : "/") + u; });
}
function openFiles(l, i) {
  var files = l.files || []; if (!files.length) return;
  var el = document.createElement("div"); el.className = "plc-gal"; el.setAttribute("role", "dialog"); el.setAttribute("aria-label", "Photos and documents");
  document.body.appendChild(el);
  var cur = i || 0;
  function draw() {
    var f = files[cur];
    el.innerHTML = '<div class="plc-gal-top"><b>' + esc(l.name) + " · Photos &amp; Docs (" + files.length + ')</b><button class="btn" type="button" data-pg="close">Close</button></div>' +
      '<div class="plc-gal-big" data-pg="big"><span class="plc-gal-wait">Loading…</span></div>' +
      '<div class="plc-gal-cap">' + esc(f.caption || f.name || "") + (f.by ? " · added by " + esc(f.by) : "") + (f.at ? " · " + esc(new Date(f.at).toLocaleDateString()) : "") + "</div>" +
      '<div class="plc-gal-strip">' + files.map(function (x, n) {
        return '<button type="button" class="plc-gal-t' + (n === cur ? " on" : "") + (x.kind === "document" ? " doc" : "") + '" data-pgi="' + n + '">' + esc(x.kind === "document" ? x.name : "Photo " + (n + 1)) + "</button>";
      }).join("") + "</div>";
    signedUrl(f.path).then(function (u) {
      var big = el.querySelector('[data-pg="big"]'); if (!big || files[cur] !== f) return;
      big.innerHTML = f.kind === "document" ? '<a class="btn pri" href="' + esc(u) + '" target="_blank" rel="noopener">Open ' + esc(f.name) + "</a>" : '<img alt="" src="' + esc(u) + '">';
    }, function (err) { var big = el.querySelector('[data-pg="big"]'); if (big) big.innerHTML = '<span class="plc-gal-wait">' + esc(err.message) + "</span>"; });
  }
  el.addEventListener("click", function (e) {
    var b = e.target.closest("[data-pg],[data-pgi]"); if (!b) return;
    if (b.getAttribute("data-pg") === "close") el.remove();
    else if (b.hasAttribute("data-pgi")) { cur = Number(b.getAttribute("data-pgi")); draw(); }
  });
  draw();
}

/* ── Upload: the same kind of window as Scan POD (Take Photo / Upload Photo), but photos stay as they are, in colour,
   and PDFs can be picked too. Done sends them to the office, tied to the load when it was opened from one. ── */
/* ── Messages: this driver's private chat with the office ──────────────────────────────────────────────────────────
   The header's Messages button (and a load's Upload button, which ties the message to that order) open it. Every 5 seconds
   while the page is open it asks for anything new (app_my_messages: only this driver's own conversation). A new message
   from the office pops up over the schedule; opening the chat marks the office's messages seen (the office sees "Seen").
   Photos and scans go up as before; past ones show as a label here (they are private to the office once sent). */
var CHAT = { list: [], loaded: false, unread: 0, busy: false, el: null, st: null, pops: [] };
function chatEmp() { return emp(); }
// Each check brings the whole conversation (at most 200 messages, a few KB), so a message the office deleted goes away here too.
function chatPoll(first) {
  if (!C || CHAT.busy || !chatEmp() || document.hidden) return;
  CHAT.busy = true;
  var emp0 = chatEmp();
  if (CHAT.emp !== emp0) { CHAT.emp = emp0; CHAT.list = []; CHAT.loaded = false; CHAT.unread = 0; chatPopsClear(); }    // someone else signed in
  C.rpc("app_my_messages", { p_emp: emp0, p_after: null }).then(function (rows) {
    rows = rows || [];
    if (chatEmp() !== emp0) return;
    var had = {}, now = Date.now();
    CHAT.list.forEach(function (x) { had[x.id] = x; });
    var fresh = CHAT.loaded ? rows.filter(function (m) { return !had[m.id]; }) : rows;
    // Just sent from here and not in this answer yet (it was on its way): keep it a little while.
    var pending = CHAT.list.filter(function (x) { return x.sentAt && now - x.sentAt < 15000 && !rows.some(function (m) { return m.id === x.id; }); });
    var gone = CHAT.loaded && CHAT.list.some(function (x) { return !x.sentAt && !rows.some(function (m) { return m.id === x.id; }); });
    CHAT.list = rows.concat(pending);
    CHAT.loaded = true;
    // Deleted by the office: its pop-up goes too.
    [].forEach.call(document.querySelectorAll("[data-chatpop]"), function (el) {
      if (!rows.some(function (m) { return m.id === el.getAttribute("data-chatpop"); })) el.remove();
    });
    var office = (first ? CHAT.list : fresh).filter(function (m) { return m.sender === "office" && !m.seen_at; });
    if (CHAT.el) { if (fresh.length || gone || first) chatDrawThread(fresh.length > 0 || first); if (office.length) chatSeen(); }
    else {
      CHAT.unread = CHAT.list.filter(function (m) { return m.sender === "office" && !m.seen_at; }).length;
      chatBadge();
      office.slice(-2).forEach(chatPop);
    }
  }, function () { /* no signal: try again in 5 seconds */ }).then(function () { CHAT.busy = false; });
}
setInterval(function () { chatPoll(false); }, 5000);
document.addEventListener("visibilitychange", function () { if (!document.hidden) chatPoll(false); });
function chatSeen() {
  CHAT.list.forEach(function (m) { if (m.sender === "office" && !m.seen_at) m.seen_at = new Date().toISOString(); });
  CHAT.unread = 0; chatBadge(); chatPopsClear();
  C.rpc("app_messages_seen", { p_emp: chatEmp() }).catch(function () { /* tried again next time it opens */ });
}
function chatUnread() { return CHAT.unread; }
function chatBadge() {
  var b = document.querySelector('#hdr [data-upload=""]'); if (!b) return;
  b.innerHTML = "Messages" + (CHAT.unread ? ' <span class="chat-n">' + CHAT.unread + "</span>" : "");
}
// A new message from the office, over whatever is on screen. Tap it to open the chat.
function chatPop(m) {
  var host = document.querySelector("#chat-pops");
  if (!host) { host = document.createElement("div"); host.id = "chat-pops"; host.className = "chat-pops"; document.body.appendChild(host); }
  var el = document.createElement("button"); el.type = "button"; el.className = "chat-pop"; el.setAttribute("data-chatpop", m.id);
  el.innerHTML = "<b>Office</b><span>" + esc(m.note || "Sent you a message") + "</span>";
  host.appendChild(el);
  while (host.children.length > 3) host.removeChild(host.firstChild);
}
function chatPopsClear() { var h = document.querySelector("#chat-pops"); if (h) h.innerHTML = ""; }
function chatWhen(iso) {
  var d = new Date(iso), t = d.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
  return d.toDateString() === new Date().toDateString() ? t : (d.getMonth() + 1) + "/" + d.getDate() + " " + t;
}
function chatBubble(m) {
  var mine = m.sender !== "office", files = m.files || [];
  var docs = files.filter(function (f) { return f.kind === "document"; }).length, pics = files.length - docs;
  var att = [pics ? (pics > 1 ? pics + " photos" : "Photo") : "", docs ? (docs > 1 ? docs + " scans" : "Scan") : ""].filter(Boolean).join(" · ");
  return '<div class="chat-b' + (mine ? " me" : "") + '">' + (m.note ? '<div class="chat-t">' + esc(m.note) + "</div>" : "") +
    (att ? '<div class="chat-att">' + att + "</div>" : "") + '<div class="chat-m">' + (mine ? "" : "Office · ") + chatWhen(m.created_at) + "</div></div>";
}
function chatDrawThread(toEnd) {
  if (!CHAT.el) return;
  var th = CHAT.el.querySelector("[data-chat-thread]"), atEnd = toEnd || th.scrollHeight - th.scrollTop - th.clientHeight < 60;
  th.innerHTML = !CHAT.loaded ? '<div class="chat-empty">Loading…</div>' : CHAT.list.length ? CHAT.list.map(chatBubble).join("") : '<div class="chat-empty">No messages yet.</div>';
  if (atEnd) th.scrollTop = th.scrollHeight;
}
function uploadOpen(orderId, title) {
  if (CHAT.el) return;
  var st = CHAT.st = { id: clientId(), files: [], busy: false, orderId: orderId || null };
  var el = CHAT.el = document.createElement("div");
  el.className = "scan chat"; el.id = "plc-up"; el.setAttribute("role", "dialog"); el.setAttribute("aria-modal", "true"); el.setAttribute("aria-label", "Messages");
  el.innerHTML = '<div class="scan-top"><button class="btn drv-hbtn" data-pu="cancel">Close</button>' +
    '<div class="scan-title"><b>Messages</b><span>' + esc(title || "") + "</span></div><span></span></div>" +
    '<div class="chat-thread" data-chat-thread></div>' +
    '<div class="scan-pages" data-pu-pages></div>' +
    '<div class="chat-compose"><textarea data-pu-text rows="2" maxlength="1000" placeholder="Message"></textarea>' +
    '<div class="chat-btns"><button class="btn" data-pu="camera">Take Photo</button>' + (window.Dept12Scanner ? '<button class="btn" data-pu="scan">Scan Document</button>' : "") +
    '<span style="flex:1"></span><button class="btn pri drv-hbtn" data-pu="done" disabled>Send</button></div></div>' +
    '<input type="file" data-pu-cam accept="image/*" capture="environment" hidden>';
  document.body.appendChild(el);
  function q(s) { return el.querySelector(s); }
  function text() { return q("[data-pu-text]").value.trim(); }
  function ready() { q("[data-pu=done]").disabled = st.busy || (!st.files.length && !text()); q("[data-pu=done]").textContent = st.busy ? "Sending…" : "Send"; }
  function paint() {
    ready();
    q("[data-pu-pages]").innerHTML = st.files.map(function (f, i) {
      return '<span class="scan-thumb plc-up-thumb">' + (f.url ? '<img alt="" src="' + f.url + '">' : "<em>" + (f.pages ? f.pages + (f.pages > 1 ? " pages" : " page") : "PDF") + "</em>") + "<span>" + (i + 1) + "</span>" +
        '<button type="button" class="plc-x" data-purm="' + i + '" aria-label="Remove">×</button></span>';
    }).join("");
  }
  function close() { st.files.forEach(function (f) { if (f.url) URL.revokeObjectURL(f.url); }); el.remove(); CHAT.el = null; CHAT.st = null; }
  el.addEventListener("input", function (e) { if (e.target.matches("[data-pu-text]")) ready(); });
  el.addEventListener("change", function (e) {
    var inp = e.target.closest("[data-pu-cam]"); if (!inp) return;
    addFiles(inp.files, st.files).then(function () { inp.value = ""; paint(); });
  });
  el.addEventListener("click", function (e) {
    var rm = e.target.closest("[data-purm]");
    if (rm) { var f = st.files.splice(Number(rm.getAttribute("data-purm")), 1)[0]; if (f && f.url) URL.revokeObjectURL(f.url); paint(); return; }
    var b = e.target.closest("[data-pu]"); if (!b || b.disabled) return;
    var k = b.getAttribute("data-pu");
    if (k === "camera") q("[data-pu-cam]").click();
    // Paperwork goes through the scanner (straightened, cleaned, one PDF), camera only.
    else if (k === "scan") window.Dept12Scanner.open({ heading: "Scan Document", title: title || "", noLibrary: true, onDone: function (pdf, pages) {
      var n = st.files.filter(function (f) { return f.kind === "document"; }).length + 1;
      st.files.push({ blob: pdf, name: "Scan" + n + ".pdf", mime: "application/pdf", kind: "document", pages: pages }); paint();
    } });
    else if (k === "cancel") { if ((!st.files.length && !text()) || window.confirm("Close without sending?")) close(); }
    else if (k === "done") {
      var note = text(); if (!note && !st.files.length) return;
      st.busy = true; ready();
      uploadAll("inbox/" + st.id, st.files).then(function (files) {
        return C.rpc("app_office_upload", { p_emp: emp(), p_order_id: st.orderId, p_note: note, p_files: files, p_client_id: st.id });
      }).then(function (r) {
        // Shows in the thread straight away; the next check brings the saved copy (same id, so it is not shown twice).
        CHAT.list.push({ id: r && r.id || st.id, sentAt: Date.now(), sender: "driver", note: note, created_at: new Date().toISOString(),
          files: st.files.map(function (f) { return { name: f.name, kind: f.kind }; }) });
        st.files.forEach(function (f) { if (f.url) URL.revokeObjectURL(f.url); });
        st.files = []; st.id = clientId(); st.busy = false; q("[data-pu-text]").value = ""; paint(); chatDrawThread(true);
      }, function (err) {
        st.busy = false; ready();
        C.toast((err && err.network) || /fetch|network|load failed/i.test((err && err.message) || "") ? "No signal. Your message is still here; hit Send again when you have signal." : "Couldn't send: " + ((err && err.message) || "try again") + ".", true);
      });
    }
  });
  paint(); chatDrawThread(true); chatSeen();
  chatPoll(!CHAT.loaded);
}
function addFiles(list, into) {
  return [].slice.call(list || []).reduce(function (chain, file) {
    return chain.then(function () { return prepFile(file); }).then(function (f) { if (f.kind === "photo") f.url = URL.createObjectURL(f.blob); into.push(f); });
  }, Promise.resolve());
}

/* ── Clicks ── */
document.addEventListener("click", function (e) {
  if (!C) return;
  var pl = e.target.closest("[data-place]");
  if (pl && !e.target.closest("#plc-panel")) { e.preventDefault(); openPlace(pl.getAttribute("data-place")); return; }
  if (e.target.closest("[data-chatpop]")) { chatPopsClear(); uploadOpen(null, ""); return; }
  var ub = e.target.closest("[data-upload]");
  if (ub) { uploadOpen(ub.getAttribute("data-upload") || null, ub.getAttribute("data-upload-title") || ""); return; }
  var b = e.target.closest("[data-plc]");
  if (b && !b.disabled) {
    var k = b.getAttribute("data-plc"), l = byId(P.open);
    if (k === "close") closePlace();
    else if (k === "list") { var id = P.open; P.q = ""; P.scroll = 0; C.openTab("pd"); setTimeout(function () { openPlace(id); var tr = document.querySelector('tr[data-place="' + id + '"]'); if (tr) tr.scrollIntoView({ block: "center" }); }, 0); }
    else if (k === "files" && l) openFiles(l, 0);
    else if (k === "map" && l) openMap(view(l));
    else if (k === "edit" && l) { var lv = view(l); P.edit = { id: clientId(), phone: lv.phone || "", dock_hours: lv.dock_hours || "", appointment: lv.appointment || "", note: "", files: [] }; drawPanel(); }
    else if (k === "cancel") { dropPicks(); P.edit = null; drawPanel(); }
    else if (k === "del" && l) { P.del = { id: clientId(), reason: "", busy: false }; drawPanel(); }
    else if (k === "delcancel") { P.del = null; drawPanel(); }
    else if (k === "delsend") sendDel();
    else if (k === "send") sendEdit();
    return;
  }
  var rm = e.target.closest("#plc-panel [data-prm]");
  if (rm && P.edit) { var f = P.edit.files.splice(Number(rm.getAttribute("data-prm")), 1)[0]; if (f && f.url) URL.revokeObjectURL(f.url); drawPanel(); }
});
// Typing updates the edit and marks that one field as changed in place. The form is never redrawn while it is used:
// a redraw would replace the box the driver just tapped and lose what they type next.
function markField(inp) {
  var k = inp.getAttribute("data-pe"), l = view(byId(P.open)); P.edit[k] = inp.value;
  if (k === "note" || !l) return;
  var was = l[k] || "", lab = inp.closest(".plc-field"), em = lab && lab.querySelector("em"), ch = inp.value !== was;
  if (!lab) return;
  lab.classList.toggle("ch", ch);
  if (ch && !em) { em = document.createElement("em"); lab.appendChild(em); }
  if (em) { if (ch) em.textContent = "Now: " + (was || "blank"); else em.remove(); }
}
document.addEventListener("change", function (e) {
  if (!P.edit) return;
  var inp = e.target.closest("#plc-panel [data-pe]");
  if (inp) { markField(inp); return; }
  var fi = e.target.closest("#plc-panel [data-pfile=edit]");
  if (fi) { readFields(); addFiles(fi.files, P.edit.files).then(drawPanel); }
});
document.addEventListener("input", function (e) {
  var t = e.target.closest("#plc-panel [data-pe]"); if (t && P.edit) markField(t);
});
function readFields() { [].forEach.call(document.querySelectorAll("#plc-panel [data-pe]"), function (i) { P.edit[i.getAttribute("data-pe")] = i.value; }); }
document.addEventListener("keydown", function (e) {
  if (e.key !== "Escape") return;
  var g = $(".plc-gal"); if (g) { g.remove(); return; }
  if ($("#plc-up")) return;
  if ($("#plc-panel.on")) closePlace();
});

window.Dept12Places = {
  init: function (ctx) { C = ctx; },
  listHtml: listHtml,
  mounted: mounted,
  arrowHtml: arrowHtml,
  load: load,
  openPlace: openPlace,
  chatUnread: chatUnread,
  isEditing: function () { return !!P.edit || !!CHAT.el; }
};
})();
