/* ═══ 06c-neworder-invoices ═══ New Order, the billing queue and invoice batches ═══ */
/* ── New Order (header button) ──────────────────────────────────────────────────────────────────────
   Pick the kind, then it starts that kind's own process: External from a rate con (file or pasted text) or a blank
   order; Bag Order by its order number (opens the order if the number is already there, adds it if not); Internal
   Freight adds a new transfer. */
function bagNumberRegex() {
  var pattern = orderNumberSettings().internal_pattern || "07-{MM}{YY}-{####}";
  var esc2 = pattern.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  esc2 = esc2.replace(/\\\{MM\\\}/gi, "\\d{2}").replace(/\\\{YYYY\\\}/gi, "\\d{4}").replace(/\\\{YY\\\}/gi, "\\d{2}").replace(/\\\{(#+)\\\}/g, function (m, h) { return "\\d{" + h.length + "}"; });
  try { return new RegExp("^" + esc2 + "$", "i"); } catch (e) { return /^07-\d{4}-\d{4}$/; }
}
// "07-1026-0123", "07 1026 0123" and "0710260123" all mean the same number.
function normalizeBagNumber(raw) {
  var t = String(raw || "").trim().toUpperCase().replace(/\s+/g, "-").replace(/[–—_]/g, "-");
  return fmtOrderNo(t, "internal");
}
/* placeKey: a Scheduler cell (right-click > New order). The first order made from this window goes straight into that cell
   instead of Staging (reload() places it). From the header button there is no cell. */
var PLACE_INTO = null;   // { key, at }
// Cancel (any of its windows) or closing the side window forgets the cell, so a later order never lands there by surprise.
document.addEventListener("click", function (e) { if (PLACE_INTO && e.target.closest && e.target.closest("#modal-cancel,#afr-cancel,#dw-close")) PLACE_INTO = null; }, true);
// note: { text } when the cell holds a typed note being turned into a load (right-click > Turn into load): any kind of order
// can be made, and it takes the note's place (Undo brings the note back).
function newOrderModal(placeKey, note) {
  PLACE_INTO = placeKey ? { key: placeKey, at: Date.now(), note: note ? { text: String(note.text || "") } : null } : null;
  var where = "";
  if (placeKey) {
    var pk = placeKey.split("|"), pt = DB.trucks.filter(function (x) { return x.id === pk[0]; })[0];
    where = '<p style="font-size:var(--fs-label);color:var(--ink-3);margin:0 0 10px">It goes in ' + esc(pt ? (dFirst(pt.driver_name) || "Truck " + pt.number) + "'s" : "the") +
      " cell on " + esc(prettyDate(pk[1])) + (note ? " in place of the note" : "") + " once it's made.</p>";
  }
  openModal('<div class="modal-hd"><h2>' + (note ? "Turn Note Into Load" : "New Order") + '</h2></div><div class="modal-body">' + where + '<div class="no-grid">' +
    '<button class="no-pick" id="no-ext" type="button"><b>External Order</b><span>From a rate con, pasted text, or blank</span></button>' +
    '<button class="no-pick" id="no-bag" type="button"><b>Bag Order</b><span>Open it by order number, or add it</span></button>' +
    '<button class="no-pick" id="no-xfer" type="button"><b>Internal Freight</b><span>A one-off transfer to a department</span></button>' +
    '</div></div><div class="modal-ft"><button class="btn" id="modal-cancel">Cancel</button></div>');
}
/* ── New External Order: one window, three ways in ────────────────────────────────────────────────────────
   Rate Con, Paste Text and Blank are tabs on the same window with the same boxes and the same Pickup / Drop block
   (afFormHtml). Paste Text keeps the pasted text on the left (Read Text fills the empty boxes from it); Rate Con is a drop
   box until a PDF is given, then the PDF opens beside the same boxes (the Sign window, sgnOpen, which carries the same tabs).
   Switching tabs keeps what is already typed. Nothing is saved until Create Order. */
var NXO = null;
function extWayTabsHtml(on) {
  return '<div class="rt-seg nxo-tabs">' + [["ratecon", "Rate Con"], ["paste", "Paste Text"], ["blank", "Blank"]].map(function (w) {
    return '<button type="button" data-extway="' + w[0] + '"' + (w[0] === on ? ' class="on"' : "") + ">" + w[1] + "</button>";
  }).join("") + "</div>";
}
function nxoClose(result) {
  var N = NXO; if (!N) return; NXO = null;
  N.el.remove(); N.resolve(result || null);
}
function nxoKeep() { var N = NXO; if (N && N.form) { N.p = N.form.collect(); N.p._blank = true; } var ta = N && N.el.querySelector("#nxo-text"); if (ta) N.text = ta.value; }
function nxoPaint(focusFirst) {
  var N = NXO; if (!N) return;
  var win = N.el.querySelector(".nxo-win"), body = N.el.querySelector("#nxo-body");
  win.classList.toggle("solo", N.way === "blank");
  [].forEach.call(N.el.querySelectorAll("[data-extway]"), function (b) { b.classList.toggle("on", b.dataset.extway === N.way); });
  var src = N.way === "paste" ? '<div class="nxo-src"><div class="nxo-src-hd"><b>' + (N.noteKey ? "The note" : "Pasted text") + '</b><span style="flex:1"></span>' +
      '<button class="btn sm" id="nxo-read" type="button" title="Fills the empty boxes on the right from this text">Read Text</button></div>' +
      '<textarea id="nxo-text" placeholder="Paste the email or text for the load here, then press Read Text">' + esc(N.text || "") + "</textarea></div>"
    : N.way === "ratecon" ? '<div class="nxo-src"><div class="nxo-src-hd"><b>Rate con</b></div><div class="nxo-dropwrap">' +
      '<button class="no-pick no-drop" id="nxo-drop" type="button"><b>Upload a Rate Con</b><span>Drag the PDF here (from Outlook or a folder), or click to choose it. It opens beside these boxes and fills them in.</span></button></div></div>' : "";
  body.innerHTML = src + '<div class="sgn-side"><div class="scroll af-review' + (N.way === "blank" ? " afr-wide" : "") + '" id="nxo-form">' + afFormHtml(N.p) + "</div>" +
    '<div class="sgn-ft"><div class="row"><span class="nxo-sum">Nothing is saved until you create the order.</span><span style="flex:1"></span>' +
    '<button class="btn" id="nxo-cancel" type="button">Cancel</button><button class="btn pri" id="nxo-go" type="button">Create Order</button></div></div></div>';
  N.form = afFormBind(body.querySelector("#nxo-form"), N.p);
  if (focusFirst) setTimeout(function () { if (NXO !== N) return; var f = N.el.querySelector(N.way === "paste" && !N.text ? "#nxo-text" : '[data-afr="broker"]'); if (f) f.focus(); }, 0);
}
// Read Text: what the reader finds goes into the boxes that are still empty (never over something typed).
function nxoRead() {
  var N = NXO; if (!N) return; nxoKeep();
  if (String(N.text || "").replace(/\s/g, "").length < 20) { toast("Paste the load info first.", true); return; }
  var p = parseRateCon(N.text, ""), cur = N.p;
  if (!(p.load_no || p.po || p.rate != null || p.pickup || p.delivery)) { toast("Could not find any load info in that text.", true); return; }
  ["broker", "solomon", "load_no", "po", "delivery_number"].forEach(function (k) { if (!cur[k] && p[k]) cur[k] = p[k]; });
  if (cur.rate == null && p.rate != null) cur.rate = p.rate;
  // Pasted text guessed the wrong Pickup / Drop too often (2026-12-09): only the appointment times are taken; pick the places yourself.
  var st = cur.stops || [cur.pickup || { stop_type: "pickup" }, cur.delivery || { stop_type: "delivery" }];
  [["pickup", 0], ["delivery", st.length - 1]].forEach(function (k) { var rs = p[k[0]]; if (rs && rs.appt && st[k[1]] && !st[k[1]].appt) st[k[1]] = Object.assign({}, st[k[1]], { appt: rs.appt }); });
  cur.stops = st.map(function (x, i) { return Object.assign({ stop_type: i === 0 ? "pickup" : "delivery" }, x); });
  N.p = cur; nxoPaint();
  toast("Read. Check every box, then pick the Pickup and Drop.");
}
/* way: "ratecon" | "paste" | "blank". opts: { p (boxes to start with), text (pasted text / a note), noteKey (a Scheduler note
   being turned into a load: no tabs) }. Resolves to { p, way } on Create Order, null on Cancel. */
function nxoOpen(way, opts) {
  opts = opts || {};
  return new Promise(function (resolve) {
    if (NXO) nxoClose(null);
    closeModal();
    var el = document.createElement("div"); el.className = "sgn nxo"; el.id = "nxo";
    NXO = { el: el, way: way, p: Object.assign({ _blank: true }, opts.p || {}), text: opts.text || "", noteKey: opts.noteKey || "", resolve: resolve, form: null };
    el.innerHTML = '<div class="sgn-win nxo-win"><div class="sgn-hd"><div><h2>' + (opts.noteKey ? "Turn Note Into Load" : "New External Order") + "</h2></div>" +
      (opts.noteKey ? "" : extWayTabsHtml(way)) + '<span style="flex:1"></span><button class="btn" id="nxo-close" type="button">Close</button></div>' +
      '<div class="nxo-body" id="nxo-body"></div></div>';
    document.body.appendChild(el);
    el.tabIndex = -1;
    // Keys stay in the window (the dashboard's own shortcuts behind it never see them). Escape closes it unless a list is open.
    el.addEventListener("keydown", function (e) { e.stopPropagation(); if (e.key === "Escape" && NXO && NXO.el === el) nxoClose(null); });
    ["keyup", "keypress"].forEach(function (t) { el.addEventListener(t, function (e) { e.stopPropagation(); }); });
    el.addEventListener("click", function (e) {
      var t = e.target.closest("button"); if (!t || !NXO) return;
      if (t.id === "nxo-close" || t.id === "nxo-cancel") { nxoClose(null); return; }
      if (t.id === "nxo-go") { var out = NXO.form.collect(); if (afBagOnlyStop(out)) return; nxoClose({ p: out, way: NXO.way }); return; }
      if (t.id === "nxo-read") { nxoRead(); return; }
      if (t.id === "nxo-drop") { $("#file-ratecon").click(); return; }
    });
    el.addEventListener("dragover", function (e) { var z = e.target.closest("#nxo-drop"); if (!z) return; e.preventDefault(); e.stopPropagation(); if (e.dataTransfer) e.dataTransfer.dropEffect = "copy"; z.classList.add("over"); });
    el.addEventListener("dragleave", function (e) { var z = e.target.closest("#nxo-drop"); if (z && !z.contains(e.relatedTarget)) z.classList.remove("over"); });
    el.addEventListener("drop", function (e) {
      var z = e.target.closest("#nxo-drop"); if (!z) return;
      e.preventDefault(); e.stopPropagation(); z.classList.remove("over");
      var files = [].slice.call((e.dataTransfer && e.dataTransfer.files) || []);
      var pdf = files.filter(function (f) { return f.type === "application/pdf" || /\.pdf$/i.test(f.name || ""); })[0];
      if (pdf) { nxoClose(null); ingestRateCon(pdf); return; }
      toast(files.length ? "That isn't a PDF. Drop the rate con PDF." :
        "Nothing came through. If Outlook won't drag it here, save the attachment first and drag it from the folder.", true);
    });
    nxoPaint(true);
  });
}
// A PDF chosen with the file chooser from the Rate Con tab: this window gives way to the one with the PDF beside the boxes.
document.addEventListener("change", function (e) { if (e.target && e.target.id === "file-ratecon" && e.target.files && e.target.files[0] && NXO) nxoClose(null); }, true);
/* The tabs. In this window they switch the left side and keep the boxes; in the rate con (PDF) window they leave the PDF and
   carry the boxes over. */
document.addEventListener("click", function (e) {
  var b = e.target.closest && e.target.closest("[data-extway]"); if (!b) return;
  var way = b.dataset.extway;
  if (NXO && NXO.el.contains(b)) { if (way !== NXO.way) { nxoKeep(); NXO.way = way; nxoPaint(true); } return; }
  if (SGN && SGN.el.contains(b) && way !== "ratecon") {
    var keep = SGN.form ? SGN.form.collect() : null;
    sgnCancel(); if (SGN) return;                       // it asked "Discard Changes?" first: press the tab again to go
    newExternalWindow(way, { p: keep });
  }
});
// Opens the window and, on Create Order, saves the order the one way every new external order is saved.
function newExternalWindow(way, opts) {
  opts = opts || {};
  return nxoOpen(way, opts).then(function (res) {
    if (!res) return null;
    return newExternalSave(res.p, opts.noteKey ? "Order created from the note." : res.way === "paste" ? "Order created from the pasted text." : "Order created.",
      opts.noteKey ? function (o) { return noteToLoadPlace(opts.noteKey, o); } : null);
  });
}
function newExternalModal() { newExternalWindow("ratecon"); }
/* New Bag Order: one row per order (Order #, Customer, PAL). The first row starts at the next free number; + Add Another adds
   the number after the last one; pasting several numbers, or rows copied from Excel (number, customer, PAL separated by tabs),
   into an Order # box makes one row each. One row with only a number works as before: an existing number opens that order.
   Several rows add every new number (with its customer and PAL) and skip any already on file. */
function newBagNext(prev) {
  var pat = orderNumberSettings().internal_pattern || "07-{MM}{YY}-{####}", mm = TODAY.slice(5, 7), yy = String(YEAR);
  var m = /^(.*?)(\d+)$/.exec(String(prev || ""));
  if (m) return m[1] + String(+m[2] + 1).padStart(m[2].length, "0");
  return formatOrderNumber(pat, mm, yy, nextInternalOrderStart(mm, yy));
}
function newBagRowHtml(num, cust, pal) {
  return '<div class="nb-row"><input class="nb-num" type="text" autocomplete="off" value="' + esc(num || "") + '" placeholder="Order #" aria-label="Order number">' +
    '<input class="nb-cust" type="text" list="nb-custs" autocomplete="off" value="' + esc(cust || "") + '" placeholder="Customer (optional)" aria-label="Customer">' +
    '<input class="nb-pal" type="text" inputmode="numeric" autocomplete="off" value="' + esc(pal || "") + '" placeholder="PAL" aria-label="Pallets">' +
    '<button class="nb-x" type="button" title="Remove this row" aria-label="Remove this row">&times;</button>' +
    // Shown when the typed customer isn't on file: opens the Add Customer window with the name filled in.
    '<button class="nb-addc" type="button" hidden></button></div>';
}
/* The "+ Add Customer" link under a row: shown while the typed name isn't a customer on file. */
function newBagCustCheck(row) {
  if (!row) return;
  var v = row.querySelector(".nb-cust").value.trim(), btn = row.querySelector(".nb-addc");
  var show = !!v && newBagCustomerId(v) === undefined;
  btn.hidden = !show;
  if (show) btn.textContent = "+ Add Customer \u201c" + v + "\u201d";
}
function newBagCustOptions() {
  var dl = $("#nb-custs"); if (!dl) return;
  dl.innerHTML = partySubsetFor("customer_party_id").map(function (p) { return '<option value="' + esc(p.name) + '">'; }).join("");
}
function newBagPanel() {
  closeModal(); DRAWER_OID = null;
  var mm = TODAY.slice(5, 7), first = formatOrderNumber(orderNumberSettings().internal_pattern || "07-{MM}{YY}-{####}", mm, String(YEAR), nextInternalOrderStart(mm, String(YEAR)));
  var custs = partySubsetFor("customer_party_id").map(function (p) { return '<option value="' + esc(p.name) + '">'; }).join("");
  setDrawerHtml('<div class="dw-hd"><div style="flex:1"><h2 id="dw-title">New Bag Order</h2><div class="sub">One order number, or several</div></div>' +
    '<button class="btn" id="dw-close">Close</button></div><div class="dw-body"><div><div class="sec-h">Orders</div>' +
    '<datalist id="nb-custs">' + custs + "</datalist>" +
    '<div class="nb-head"><span>Order #</span><span>Customer</span><span>PAL</span><span></span></div>' +
    '<div id="nb-rows">' + newBagRowHtml(first) + "</div>" +
    '<button class="btn sm" id="nb-add" type="button">+ Add Another</button></div>' +
    '<p style="font-size:var(--fs-label);color:var(--ink-3);margin:0">The next free number is filled in; type over it for one you already have. ' +
    "Paste several numbers (or rows from Excel) into an Order # box to add them all. One number already on file opens that order; with several, those are skipped.</p>" +
    '<div><button class="btn pri" id="no-bag-go" type="button">Open Or Add</button></div></div>');
  $("#drawer").classList.add("on"); $("#scrim").classList.add("on"); $("#drawer").setAttribute("aria-hidden", "false");
  setTimeout(function () { var i = document.querySelector("#nb-rows .nb-num"); if (i) { i.focus(); i.select(); } }, 60);
}
function newBagRows() {
  return [].map.call(document.querySelectorAll("#nb-rows .nb-row"), function (r) {
    return { el: r, num: normalizeBagNumber(r.querySelector(".nb-num").value), cust: r.querySelector(".nb-cust").value.trim(), pal: r.querySelector(".nb-pal").value.trim() };
  }).filter(function (x) { return x.num || x.cust || x.pal; });
}
function newBagGoLabel() {
  var n = newBagRows().length, go = $("#no-bag-go"); if (!go) return;
  go.textContent = n > 1 ? "Add " + n + " Orders" : "Open Or Add";
}
function newBagAddRow(num, cust, pal, focus) {
  var host = $("#nb-rows"); if (!host) return null;
  host.insertAdjacentHTML("beforeend", newBagRowHtml(num, cust, pal));
  var row = host.lastElementChild;
  if (focus) { var i = row.querySelector(".nb-num"); i.focus(); i.select(); }
  newBagGoLabel();
  return row;
}
document.addEventListener("click", function (e) {
  if (e.target.closest("#nb-add")) {
    var nums = [].map.call(document.querySelectorAll("#nb-rows .nb-num"), function (i) { return i.value.trim(); }).filter(Boolean);
    newBagAddRow(newBagNext(nums[nums.length - 1]), "", "", true); return;
  }
  var ac = e.target.closest(".nb-addc");
  if (ac) {
    var row = ac.closest(".nb-row"), ci = row.querySelector(".nb-cust");
    // The same Add Customer window as everywhere else; once saved, the new name goes in this row.
    addCustomerModal("bagger", { name: ci.value.trim(), done: function (name) {
      newBagCustOptions();
      if (row.isConnected) { ci.value = name; newBagCustCheck(row); }
    } });
    return;
  }
  var x = e.target.closest(".nb-x");
  if (x) {
    var rows = document.querySelectorAll("#nb-rows .nb-row");
    if (rows.length > 1) x.closest(".nb-row").remove();
    else [].forEach.call(x.closest(".nb-row").querySelectorAll("input"), function (i) { i.value = ""; });
    newBagGoLabel();
  }
});
document.addEventListener("input", function (e) {
  if (!(e.target.closest && e.target.closest("#nb-rows"))) return;
  newBagGoLabel();
  if (e.target.classList.contains("nb-cust")) newBagCustCheck(e.target.closest(".nb-row"));
});
// Pasting several numbers (or Excel rows: number, customer, PAL) into an Order # box: one row each.
document.addEventListener("paste", function (e) {
  var inp = e.target.closest && e.target.closest("#nb-rows .nb-num"); if (!inp) return;
  var text = (e.clipboardData && e.clipboardData.getData("text/plain")) || "";
  var lines = text.replace(/\r/g, "").split("\n").map(function (l) { return l.trim(); }).filter(Boolean);
  var rows = [];
  if (lines.length > 1 || /\t/.test(text)) lines.forEach(function (l) { var c = l.split("\t"); rows.push([c[0] || "", c[1] || "", c[2] || ""]); });
  else if (/[,;]|\s\S/.test(text.trim())) text.trim().split(/[\s,;]+/).forEach(function (n) { if (n) rows.push([n, "", ""]); });
  if (rows.length < 2 && !/\t/.test(text)) return;   // one plain number: the box pastes it normally
  e.preventDefault();
  var cur = inp.closest(".nb-row");
  rows.forEach(function (r, i) {
    var row = i === 0 ? cur : newBagAddRow("", "", "", false);
    row.querySelector(".nb-num").value = normalizeBagNumber(r[0]);
    if (r[1]) { row.querySelector(".nb-cust").value = r[1].trim(); newBagCustCheck(row); }
    if (r[2]) row.querySelector(".nb-pal").value = r[2].replace(/[^\d]/g, "");
  });
  newBagGoLabel();
  toast(rows.length + " rows ready. Check them, then " + (rows.length > 1 ? "Add " + rows.length + " Orders." : "Open Or Add."));
}, true);
function newBagCustomerId(name) {
  if (!name) return null;
  var k = name.trim().toLowerCase().replace(/\s+/g, " ");
  var hit = partySubsetFor("customer_party_id").filter(function (p) { return (p.name || "").trim().toLowerCase().replace(/\s+/g, " ") === k; })[0];
  return hit ? hit.id : undefined;   // undefined: typed but not on file
}
function newBagGo() {
  var rows = newBagRows();
  if (!rows.length) { toast("Enter the order number", true); return; }
  var bad = rows.filter(function (r) { return !r.num || !bagNumberRegex().test(r.num); });
  if (bad.length) {
    var ex = formatOrderNumber(orderNumberSettings().internal_pattern, TODAY.slice(5, 7), String(YEAR), 1);
    toast(bad[0].num ? "“" + bad[0].num + "” doesn't look like a bag order number, like " + ex : "A row has no order number", true);
    var bi = bad[0].el.querySelector(".nb-num"); bi.focus(); bi.select(); return;
  }
  var seen = {}, dup = rows.filter(function (r) { if (seen[r.num]) return true; seen[r.num] = 1; return false; })[0];
  if (dup) { toast(dup.num + " is in the list twice", true); return; }
  var unknown = rows.filter(function (r) { return r.cust && newBagCustomerId(r.cust) === undefined; })[0];
  if (unknown) { newBagCustCheck(unknown.el); toast("“" + unknown.cust + "” isn't a customer on file. Pick one from the list, or click + Add Customer under it.", true); unknown.el.querySelector(".nb-cust").focus(); return; }
  var have = function (num) { return orders().filter(function (o) { return String(o.rexius_order_no || "").toUpperCase() === num; })[0]; };
  // One number already on file: open it (as before).
  if (rows.length === 1 && have(rows[0].num)) {
    var h0 = have(rows[0].num); closeModal(); openOrder(h0.id);
    toast(isExt(h0) || h0.is_transfer ? "That number is " + (h0.is_transfer ? "an internal freight" : "an external") + " order" : "Opened order " + rows[0].num);
    return;
  }
  var skip = rows.filter(function (r) { return have(r.num); }), todo = rows.filter(function (r) { return !have(r.num); });
  var go = $("#no-bag-go"); if (go) go.disabled = true;
  var made = [], failed = [];
  todo.reduce(function (pr, r) {
    return pr.then(function () {
      return api("order/ingest", { kind: "internal", rexius_order_no: r.num }).then(function (o) {
        var patch = { id: o.id }, cid = newBagCustomerId(r.cust), pal = parseInt(r.pal, 10);
        if (cid) patch.customer_party_id = cid;
        if (pal > 0) patch.pallet_count = pal;
        made.push({ id: o.id, num: r.num });
        return Object.keys(patch).length > 1 ? api("order/update", patch) : null;
      }).catch(function (err) { failed.push(r.num + " (" + err.message + ")"); });
    });
  }, Promise.resolve()).then(function () {
    closeModal();
    return reload();
  }).then(function () {
    if (made.length === 1 && !skip.length && !failed.length) { openOrder(made[0].id); toast("Added bag order " + made[0].num + " — fill it in"); return; }
    var msg = made.length ? "Added " + made.length + " bag order" + (made.length === 1 ? "" : "s") + " (" + made[0].num + (made.length > 1 ? " … " + made[made.length - 1].num : "") + ")." : "Nothing new was added.";
    if (skip.length) msg += " Already on file: " + skip.map(function (r) { return r.num; }).join(", ") + ".";
    if (failed.length) msg += " Couldn't add: " + failed.join(", ") + ".";
    toast(msg, !!failed.length);
  }).catch(function (err) { toast(err.message, true); if (go) go.disabled = false; });
}
document.addEventListener("click", function (e) {
  var so = e.target.closest("[data-showorder]");
  if (so) {   // jump from the side window to this order's row on its Orders page
    var soid = so.getAttribute("data-showorder"), oo = order(soid); if (!oo) return;
    closeDrawer(); SEC = "orders"; SUB = oo.is_transfer ? "xfer" : (oo.kind === "internal" ? "int" : "ext"); SEL = null;
    // The order pages hold every year now: open the year and month the order is filed under, so its row is there.
    trackerRevealOrder(oo);
    render();
    setTimeout(function () {
      var tr = document.querySelector('tr[data-roworder="' + soid + '"]');
      if (!tr) { toast("That order isn't on this page.", true); return; }
      tr.scrollIntoView({ block: "center" }); tr.classList.add("row-flash"); setTimeout(function () { tr.classList.remove("row-flash"); }, 1800);
    }, 60);
    return;
  }
  var t = e.target.closest("button"); if (!t) return;
  if (t.id === "hdr-new-order") { newOrderModal(); return; }
  if (t.id === "no-ext") {
    // a note: the external window opens with the note's text and puts the order in the cell itself
    if (PLACE_INTO && PLACE_INTO.note) { var pn = PLACE_INTO; PLACE_INTO = null; closeModal(); pasteLoadModal(pn.key, pn.note.text); return; }
    newExternalModal(); return;
  }
  if (t.id === "no-bag") { newBagPanel(); return; }
  if (t.id === "no-back") { newOrderModal(); return; }
  if (t.id === "no-xfer") { closeModal(); addTransferOrder(); return; }
  if (t.id === "no-bag-go") newBagGo();
});
// Enter in a New Bag Order box adds the orders (in a Customer box with its list open, the browser picks the name first).
document.addEventListener("keydown", function (e) { if (e.key === "Enter" && e.target && e.target.closest && e.target.closest("#nb-rows")) { e.preventDefault(); newBagGo(); } });

/* ── Billing queue: drag over rows to tick them (or untick, if the row you started on was ticked), like a spreadsheet.
   Shift-click ticks everything between the last row you clicked and this one. The checkboxes still work on their own. ── */
var BDRAG = null, BILL_LAST = null;
function billRows(tr) { return [].slice.call(tr.closest("tbody").querySelectorAll("tr.bill-row")); }
function billRowAt(rows, y) {
  if (y <= rows[0].getBoundingClientRect().top) return 0;
  for (var i = 0; i < rows.length; i++) { var r = rows[i].getBoundingClientRect(); if (y >= r.top && y <= r.bottom) return i; }
  return rows.length - 1;
}
function billSet(tr, on) {
  var cb = tr.querySelector("[data-group]"); if (!cb || cb.checked === on) return;
  cb.checked = on; cb.dispatchEvent(new Event("change", { bubbles: true }));
}
function billApply(B) {
  var cur = billRowAt(B.rows, B.lastY), lo = Math.min(B.a, cur), hi = Math.max(B.a, cur);
  B.rows.forEach(function (tr, i) { billSet(tr, i >= lo && i <= hi ? B.state : B.orig[i]); });
}
function billScroller(tr) {
  for (var el = tr.closest(".grid-wrap"); el; el = el.parentElement && el.parentElement.closest(".grid-wrap")) if (el.scrollHeight > el.clientHeight + 2) return el;
  return tr.closest(".grid-wrap");
}
document.addEventListener("pointerdown", function (e) {
  if (e.pointerType === "touch" || (e.button !== 0 && e.pointerType === "mouse")) return;
  var tr = e.target.closest && e.target.closest("tr.bill-row"); if (!tr) return;
  var rows = billRows(tr), a = rows.indexOf(tr), cb = tr.querySelector("[data-group]"); if (!cb) return;
  if (e.shiftKey && BILL_LAST != null && rows[BILL_LAST]) {   // shift-click: the whole stretch in between
    e.preventDefault();
    var lo = Math.min(BILL_LAST, a), hi = Math.max(BILL_LAST, a), st = rows[BILL_LAST].querySelector("[data-group]").checked;
    rows.forEach(function (r, i) { if (i >= lo && i <= hi) billSet(r, st); });
    // The browser's own click would then flip the row you shift-clicked back (A..D ended up A..C): swallow it.
    var eat = function (ev) { ev.stopPropagation(); ev.preventDefault(); document.removeEventListener("click", eat, true); };
    document.addEventListener("click", eat, true); setTimeout(function () { document.removeEventListener("click", eat, true); }, 400);
    return;
  }
  if (e.target.closest("button,a,select,textarea,.bill-x,[data-open],input:not([data-group])")) return;   // those keep their own clicks
  if ((e.metaKey || e.ctrlKey || e.altKey) && e.target !== cb) { e.preventDefault(); BILL_LAST = a; billSet(tr, !cb.checked); return; }   // one row at a time
  BILL_LAST = a;
  BDRAG = { rows: rows, a: a, state: !cb.checked, orig: rows.map(function (r) { return r.querySelector("[data-group]").checked; }),
    scroller: billScroller(tr), lastX: e.clientX, lastY: e.clientY, x0: e.clientX, y0: e.clientY, moved: false, timer: 0, onCheckbox: e.target === cb };
}, true);
document.addEventListener("pointermove", function (e) {
  var B = BDRAG; if (!B) return;
  B.lastX = e.clientX; B.lastY = e.clientY;
  if (!B.moved) {
    if (Math.abs(e.clientY - B.y0) < 5) return;
    B.moved = true; document.body.classList.add("bill-dragging");
    B.timer = setInterval(function () { if (BDRAG && edgeAutoScroll(B.scroller, B.lastX, B.lastY)) billApply(B); }, 16);
  }
  e.preventDefault(); billApply(B);
}, true);
function billDragEnd() {
  var B = BDRAG; if (!B) return;
  clearInterval(B.timer); document.body.classList.remove("bill-dragging");
  BDRAG = null;
  if (B.moved) { var swallow = function (ev) { ev.stopPropagation(); ev.preventDefault(); }; document.addEventListener("click", swallow, true); setTimeout(function () { document.removeEventListener("click", swallow, true); }, 0); }
}
document.addEventListener("pointerup", billDragEnd, true);
document.addEventListener("pointercancel", billDragEnd, true);

/* Paste Load Info — most loads arrive as an email, not a PDF. Paste the email (or any text with the load on it);
   it goes through the same reader and fills an order the same way, with the same tags. */
// noteKey: a scheduler cell holding a typed note (right-click > Turn Into Load). The note's text is in the box to edit or add to,
// and the new order is put in that cell in place of the note.
function pasteLoadModal(noteKey, noteText) {
  newExternalWindow("paste", { text: noteText || "", noteKey: noteKey || "" });
}
/* Numbers on a Scheduler note (right-click > Add numbers): a PO / PU # and a Delivery # for the driver, kept on the note
   (fmt.pu, fmt.del) and shown on the driver's tab like a load's. Undo puts the old numbers back. */
function noteNumbersModal(key) {
  var fm = (CELLS[key] && CELLS[key].fmt) || {};
  openModal('<div class="modal-hd"><h2>Numbers For The Driver</h2></div><div class="modal-body">' +
    '<p style="font-size:var(--fs-label);color:var(--ink-3);margin-bottom:10px">They show on the driver\'s tab with this note, like a load\'s numbers. ' +
    "They go out with Publish Schedule.</p>" +
    '<label class="mf"><span>PO / PU #</span><input id="nn-pu" type="text" maxlength="60" autocomplete="off" value="' + esc(fm.pu || "") + '"></label>' +
    '<label class="mf"><span>Delivery #</span><input id="nn-del" type="text" maxlength="60" autocomplete="off" value="' + esc(fm.del || "") + '"></label></div>' +
    '<div class="modal-ft"><button class="btn" id="modal-cancel">Cancel</button><button class="btn pri" id="nn-save" data-key="' + esc(key) + '">Save</button></div>');
  setTimeout(function () { var i = $("#nn-pu"); if (i) i.focus(); }, 0);
}
function noteNumbersSave() {
  var b = $("#nn-save"); if (!b) return;
  var key = b.dataset.key, t = { key: key };
  var before = JSON.parse(JSON.stringify((CELLS[key] && CELLS[key].fmt) || {}));
  var patch = { pu: ($("#nn-pu").value || "").trim(), del: ($("#nn-del").value || "").trim() };
  closeModal();
  fmtApply(t, patch, false).then(function () {
    histPush("note numbers", function () { return fmtSetFull(t, before); }, function () { return fmtApply(t, patch, false); });
  }).catch(function (e) { toast(e.message, true); });
}
document.addEventListener("click", function (e) { if (e.target.closest("#nn-save")) noteNumbersSave(); });
document.addEventListener("keydown", function (e) { if (e.key === "Enter" && e.target && (e.target.id === "nn-pu" || e.target.id === "nn-del")) { e.preventDefault(); noteNumbersSave(); } });
// Puts the order made from a note into the note's cell (the note goes away; Undo brings it back and stages the order).
function noteToLoadPlace(key, o) {
  var cv = CELLS[key], text = cv && !cv.oid ? (cv.text || "") : "";
  var toStage = function () { if (STAGED.indexOf(o.id) < 0) STAGED.push(o.id); renderRail(); };
  if (cv && cv.oid) { toStage(); toast("That cell has a load in it now, so the order was put in Staging.", true); return null; }
  if (placement()[o.id] || o.delivery_date) { toast("Filled in order " + (o.rexius_order_no || o.broker_load_no || "") + ". It is already on the schedule, so the note was left as it is.", true); return null; }
  return moveLoad(o.id, "STAGE", key).then(function () {
    render();
    histPush("turn note into load",
      function () { return moveLoad(o.id, key, "STAGE").then(function () { return text ? scheduleNote(key, text) : null; }); },
      function () { return moveLoad(o.id, "STAGE", key); });
    return true;
  }).catch(function (e) { toStage(); toast("The order was made but couldn't go in that cell, so it is in Staging: " + e.message, true); });
}
/* New external order, typed in: the same window as pasted text and a rate con, with empty boxes. */
function newExternalBlank() { newExternalWindow("blank"); }
// The one save step for a new external order from the review window (blank or pasted text; the PDF one also attaches the file, ingestRateCon).
function newExternalSave(p2, doneMsg, after) {
  if (!p2) return null;                                // cancelled: nothing was created
  busyStart("Saving order…");
  // With a broker or a number it goes through the same match-or-create as a rate con (a load already on file is filled in, not doubled).
  var made = (p2.broker || p2.load_no || p2.solomon || p2.po) ? ingestParsed(p2, "") :
    api("order", { kind: "external" }).then(function (o) { o._match = "created"; return afApply(o, p2); });
  return made.then(function (r) {
    // into a note's cell: the new order goes straight there, never through Staging (the two saves raced and left it in both)
    if (after) AUTOSTAGE_OFF = true;
    return reload().then(function () {
      busyEnd();
      var o = order(r.o.id) || r.o;
      if (after) return Promise.resolve(after(o)).then(function (placed) { openOrder(r.o.id); if (placed) toast("Order created from the note, in that cell."); });
      openOrder(r.o.id);
      toast(r.o._match && r.o._match !== "created" ? "Filled in order " + (r.o.rexius_order_no || r.o.broker_load_no || "") + "." : doneMsg);
    });
  }).catch(function (e) { busyEnd(); toast("Couldn't save the order: " + e.message, true); });
}
document.addEventListener("click", function (e) {
});

/* A loose document (POD, BOL, single invoice, etc.) — extract just enough to
   match it to an existing order (D7), else it lands in the unmatched queue
   (Phase 4). Unlike a rate con, this never creates an order. */
function guessDocType(name) {
  var n = (name || "").toLowerCase();
  if (/\b(pod|bol|delivery)\b/.test(n)) return "pod";
  if (/\b(inv|invoice)\b/.test(n)) return "invoice";
  if (/\brate|ratecon|rate.?con\b/.test(n)) return "rate_con";
  return "other";
}
function ingestLoose(file) {
  toast("Reading document…");
  return fileB64(file).then(function (b64) {
    return pdfText(b64).then(function (text) {
      var p = parseRateCon(text, file.name); // reuse extraction just for the match keys
      return api("document", {
        doc_type: guessDocType(file.name), filename: file.name, b64: b64,
        extracted_fields: { solomon: p.solomon, load_no: p.load_no }
      });
    });
  }).then(function (doc) {
    return reload().then(function () {
      if (doc.order_id) { openOrder(doc.order_id); toast("Matched to an order (" + (doc.matched_by || "") + ")"); }
      else { render(); toast("No match — parked in the unmatched queue below.", true); }
    });
  }).catch(function (e) { toast("Document failed: " + e.message, true); });
}

/* ── Invoice batch (Rexius invoices printed as one PDF) ───────────────────
   Two pages per invoice; the second is the back of the paper and is dropped.
   Every invoice is saved the moment it's read (nothing waits in the browser
   to be lost on a refresh), matched to its load by what's printed on it, and
   listed in the batch review so a person can double-check or fix it. */
var BATCH_REVIEW = null;   // { name, total, done } while a batch is being read
function queueOrders() {
  return orders().filter(function (o) { return isExt(o) && !o.is_transfer && !o.billed_date && !isHistorical(o); });
}
// Which load an invoice belongs to, from its text: Rexius order # first, then
// the broker's load #, PO / PU #, Delivery #. Loads still waiting to bill win
// ties; if a number fits more than one load, leave it for a person.
function matchInvoiceText(text) {
  var T = " " + String(text || "").toUpperCase().replace(/\s+/g, " ") + " ";
  var exts = orders().filter(function (o) { return isExt(o) && !o.is_transfer && !isHistorical(o); });
  var sols = String(text || "").match(/\d{2}-\d{4}-\d{4}/g) || [];
  (String(text || "").match(/\b12(?:0[1-9]|1[0-2])\d{2}\d{4}\b/g) || []).forEach(function (x) {   // printed with no dashes on the invoice form
    var d = x.slice(0, 2) + "-" + x.slice(2, 6) + "-" + x.slice(6); if (sols.indexOf(d) < 0) sols.push(d);
  });
  function has(v) {
    v = String(v || "").trim().toUpperCase(); if (v.replace(/[^A-Z0-9]/g, "").length < 4) return false;
    return new RegExp("[^A-Z0-9]" + v.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "[^A-Z0-9]").test(T);
  }
  var tiers = [
    ["Rexius order #", "rexius_order_no", function (o) { return o.rexius_order_no && sols.indexOf(o.rexius_order_no) >= 0; }],
    ["Load #", "broker_load_no", function (o) { return has(o.broker_load_no); }],
    ["PO / PU #", "manual", function (o) { return has(o.po_number); }],
    ["Delivery #", "manual", function (o) { return has(o.delivery_number); }]
  ];
  for (var k = 0; k < tiers.length; k++) {
    var hits = exts.filter(tiers[k][2]); if (!hits.length) continue;
    var open = hits.filter(function (o) { return !o.billed_date; });
    var pick = open.length === 1 ? open[0] : (!open.length && hits.length === 1 ? hits[0] : null);
    if (pick) return { order: pick, how: tiers[k][0], matchedBy: tiers[k][1] };
    return { order: null, how: "More than one load has that " + tiers[k][0], ambiguous: true };
  }
  return { order: null, how: sols.length ? "No load has order # " + sols[0] : "No order, load or PO number found" };
}
function ingestBatch(file) {
  busyStart("Splitting batch…");
  return Promise.all([file.arrayBuffer(), loadVendor("pdflib")]).then(function (r) { return PDFLib.PDFDocument.load(r[0]); }).then(function (pdf) {
    var total = pdf.getPageCount(), count = Math.ceil(total / 2), tally = { auto: 0, suggested: 0, open: 0, failed: 0 };
    BATCH_REVIEW = { name: file.name, total: count, done: 0 };
    render();
    var chain = Promise.resolve();
    for (var i = 0; i < count; i++) (function (idx) {
      chain = chain.then(function () {
        busyStart("Reading invoice " + (idx + 1) + " of " + count + "…");
        return PDFLib.PDFDocument.create().then(function (doc) {
          return doc.copyPages(pdf, [idx * 2]).then(function (pgs) { doc.addPage(pgs[0]); return doc.save(); });
        }).then(function (bytes) {
          var b64 = b64FromBytes(bytes);
          return extractInvoiceInfo(b64).then(function (info) {
            // 1. an order #, load #, PO or delivery # printed on the invoice that fits exactly one load: attach it.
            // 2. otherwise score the loads; a clear best one is saved as a suggestion to confirm. Nothing is guessed silently.
            var m = matchInvoiceText(info.text || ""), cands = m.order ? [] : invoiceCandidates(info);
            var best = cands[0], second = cands[1] ? cands[1].score : 0, suggest = best && best.score >= 5 && best.score - second >= 3;
            var body = { doc_type: "invoice", filename: (info.invoiceNum ? "Invoice " + info.invoiceNum : "Invoice " + (idx + 1)) + ".pdf", b64: b64,
              extracted_fields: { invoiceNum: info.invoiceNum || null, read_order_no: info.solomon || null, match_how: m.how, batch: file.name,
                suggested: cands.slice(0, 3) } };
            if (m.order) { body.order_id = m.order.id; body.matched_by = m.matchedBy; }
            return api("document", body).then(function () {
              if (m.order) {
                tally.auto++;
                if (info.solomon && !m.order.rexius_order_no) return api("order/update", { id: m.order.id, rexius_order_no: info.solomon }).catch(function () {});
              } else if (suggest) tally.suggested++; else tally.open++;
            });
          });
        }).then(function () { BATCH_REVIEW.done++; },
          function (err) { BATCH_REVIEW.done++; tally.failed++; console.error("Invoice " + (idx + 1) + " failed", err); });
      });
    })(i);
    return chain.then(reload).then(function () {
      BATCH_REVIEW = null; busyEnd(); render();
      toast(count + " invoices read: " + tally.auto + " matched" + (tally.suggested ? ", " + tally.suggested + " suggested" : "") +
        (tally.open ? ", " + tally.open + " to match by hand" : "") + (tally.failed ? ", " + tally.failed + " failed" : "") + ".");
    });
  }).catch(function (e) { BATCH_REVIEW = null; busyEnd(); toast("Split failed: " + e.message, true); });
}
// Attach an invoice to a load (confirming a suggestion, or after a drag). If the load has no order # yet, the one read off the invoice goes on it.
function attachInvoiceDoc(docId, oid) {
  var d = (DB.documents || []).filter(function (x) { return x.id === docId; })[0], o = order(oid);
  var read = d && d.extracted_fields && d.extracted_fields.read_order_no, fill = !!(read && o && !o.rexius_order_no);
  return api("document/attach", { id: docId, order_id: oid }).then(function () {
    return fill ? api("order/update", { id: oid, rexius_order_no: read }) : null;
  }).then(reload).then(function () {
    toast("Attached to " + orderLabel(order(oid)) + (fill ? " · order # filled from the invoice" : ""));
  }).catch(function (e) { toast(e.message, true); });
}
var BILL_DRAG = null;
document.addEventListener("click", function (e) {
  var c = e.target.closest && e.target.closest("[data-confirm-doc]");
  if (c) { e.preventDefault(); var p = c.getAttribute("data-confirm-doc").split("|"); attachInvoiceDoc(p[0], p[1]); return; }
  var u = e.target.closest && e.target.closest("[data-unmatch-doc]");
  if (u) {
    e.preventDefault();
    api("document/unassign", { id: u.getAttribute("data-unmatch-doc") }).then(reload).then(function () { toast("Sent back to To Match"); }).catch(function (er) { toast(er.message, true); });
    return;
  }
});
document.addEventListener("dragstart", function (e) {
  var d = e.target.closest && e.target.closest("[data-dragdoc]");
  if (!d) return;
  BILL_DRAG = d.getAttribute("data-dragdoc");
  e.dataTransfer.setData("text/plain", "doc:" + BILL_DRAG); e.dataTransfer.effectAllowed = "move";
  d.classList.add("dragging");
});
document.addEventListener("dragover", function (e) {
  if (!BILL_DRAG) return;
  var r = e.target.closest("[data-bill]");
  if (r) { e.preventDefault(); r.classList.add("over"); }
});
document.addEventListener("drop", function (e) {
  if (!BILL_DRAG) return;
  var r = e.target.closest("[data-bill]");
  if (r) { e.preventDefault(); e.stopPropagation(); r.classList.remove("over"); var id = BILL_DRAG; BILL_DRAG = null; attachInvoiceDoc(id, r.getAttribute("data-bill")); }
}, true);
document.addEventListener("dragend", function () { BILL_DRAG = null; });
/* Group merge — ported from legacy :3090, including the multi-broker guard. */
function groupMerge() {
  if (GROUP.length < 2) { toast("Tick at least two loads for the same customer to combine.", true); return; }
  var os = GROUP.map(order).filter(Boolean);
  var keys = {};
  os.forEach(function (o) { keys[normBroker(buildChip(o).title)] = 1; });
  if (Object.keys(keys).length > 1) {
    toast("Those loads are for different customers. One combined PDF can only go to one customer.", true);
    return;
  }
  var all = [];
  os.forEach(function (o) { packageDocs(o.id).forEach(function (d) { all.push(d); }); });
  if (!all.length) { toast("No documents to merge.", true); return; }
  toast("Merging " + all.length + " documents from " + os.length + " orders…");
  Promise.all(all.map(fetchDocB64)).then(mergePdfs).then(function (m) {
    var nm = normBroker(buildChip(os[0]).title).replace(/\s+/g, "") || "Group";
    saveBlob(nm + "_" + os.length + "_loads.pdf", bytesFromB64(m));
    toast("Combined PDF downloaded · " + os.length + " loads, " + all.length + " documents");
    askMarkBilled(os.map(function (o) { return o.id; }));
  }).catch(function (e) { toast("Group merge failed: " + e.message, true); });
}
/* ── Orders with no Rexius order number (2026-12-31, the owner's ask) ──
   A button right of New Order with how many there are; it opens a list with a box on each to type the number in. The boxes are ordinary order
   boxes (data-oedit), so dashes, saving, Undo and the chip on the Scheduler work as they do everywhere else. The button is gone when none are left.
   Listed: every order with no number that is on the Scheduler from 30 days back on (the ones whose chip says NO ORDER #), and any other that is still open.
   Left out: Internal Freight (never has one), cancelled orders, and older ones already billed or brought over delivered from the old spreadsheets. */
var NN = { open: false };
function noNumNeeds(o) {
  return !o.is_transfer && !String(o.rexius_order_no || "").trim() && o.stage !== "cancelled" && !isHistorical(o) && !sheetImportUnresolved(o);
}
function noNumList() {
  var pm = placement(), from = iso(addDays(new Date(TODAY + "T00:00:00Z"), -30));
  return orders().filter(function (o) {
    if (!noNumNeeds(o)) return false;
    return pm[o.id] && pm[o.id].split("|")[1] >= from || !(o.billed_date || (isSheetImport(o) && o.delivery_date));
  }).map(function (o) {
    var at = (pm[o.id] || "").split("|"), ds = at[1] || "", tk = ds ? truckById(at[0]) : null;
    return { o: o, ds: ds, when: ds ? DOW[new Date(ds + "T00:00:00Z").getUTCDay()] + " " + isoToMdy(ds) + (tk ? " \u00b7 " + (dFirst(tk.driver_name) || "Truck " + tk.number) : "") : STAGED.indexOf(o.id) >= 0 ? "In Staging" : o.delivery_date ? "Delivered " + isoToMdy(String(o.delivery_date).slice(0, 10)) : "Not scheduled" };
  }).sort(function (a, b) {   // today and later first, then the ones not on the Scheduler, then past days, latest first
    var g = function (x) { return !x.ds ? 1 : x.ds >= TODAY ? 0 : 2; }, d = g(a) - g(b); if (d) return d;
    return a.ds === b.ds ? 0 : (a.ds < b.ds) === (g(a) === 0) ? -1 : 1;
  });
}
function noNumRowHtml(x) {
  var o = x.o, bag = o.kind === "internal", ch = buildChip(o);
  var what = bag ? [bagCity(o), o.pallet_count ? o.pallet_count + " PAL" : ""] : [ch.routeA !== "?" || ch.routeB !== "?" ? ch.routeA + " \u2192 " + ch.routeB : "", o.broker_load_no ? "Load # " + o.broker_load_no : ""];
  if (!what.filter(Boolean).length && o.notes) what = [o.notes];   // nothing else to tell it by: the private note
  var ph = bag ? formatOrderNumber(orderNumberSettings().internal_pattern || "07-{MM}{YY}-{####}", TODAY.slice(5, 7), String(YEAR), 1) : externalOrderPlaceholder();
  return '<div class="nn-row" data-nn="' + o.id + '"><button type="button" class="nn-what" data-nnopen="' + o.id + '" title="Open this order"><b>' + esc(ch.title) + "</b><span>" +
    esc([x.when].concat(what).filter(Boolean).join(" \u00b7 ")) + '</span></button><input class="nn-in" data-oedit="' + o.id + '" data-field="rexius_order_no" value="" placeholder="' + esc(ph) +
    '" aria-label="Rexius order number for ' + esc(ch.title) + '" autocomplete="off" spellcheck="false" inputmode="numeric"><span class="nn-ok" aria-live="polite"></span></div>';
}
// Draws the button, and the list while it is open. A box being typed in is never redrawn: its row is only marked saved.
function noNumSync() {
  var w = $("#nn-wrap"); if (!w || !DB || !DB.orders) return;
  var pop = $("#nn-pop"), list = noNumList(), n = list.length;
  if (!NN.open) { w.innerHTML = n ? noNumBtnHtml(n) : ""; return; }
  if (!pop) { w.innerHTML = noNumBtnHtml(n) + '<div class="nn-pop pop-in" id="nn-pop" role="dialog" aria-label="Orders with no order number"><div class="nn-hd">Orders With No Order #</div><div class="nn-list">' + list.map(noNumRowHtml).join("") + "</div></div>"; return; }
  $("#hdr-nonum").outerHTML = noNumBtnHtml(n);
  var box = pop.querySelector(".nn-list"), have = {};
  [].forEach.call(box.children, function (row) {
    var o = order(row.dataset.nn), inp = row.querySelector("input"), done = !o || !noNumNeeds(o); have[row.dataset.nn] = 1;
    row.classList.toggle("ok", done); row.querySelector(".nn-ok").textContent = done ? "Saved" : "";
    if (done) row.classList.remove("bad");
    if (inp !== document.activeElement && done && o) inp.value = o.rexius_order_no || "";
    else if (inp !== document.activeElement && !done && row.dataset.was) inp.value = "";   // Undo took the number away again
    if (done) row.dataset.was = "1"; else delete row.dataset.was;
  });
  list.forEach(function (x) { if (!have[x.o.id]) box.insertAdjacentHTML("beforeend", noNumRowHtml(x)); });
}
function noNumBtnHtml(n) {
  return '<button class="btn sm nn-btn" id="hdr-nonum" type="button" aria-expanded="' + NN.open + '" aria-haspopup="dialog" title="Orders that still need a Rexius order number"><span class="nn-lbl">No Order #</span><span class="nn-ct">' + n + "</span></button>";
}
function noNumClose(focus) {
  if (!NN.open) return;
  var a = document.activeElement; if (a && a.closest && a.closest("#nn-pop")) a.blur();   // saves what is typed in it
  NN.open = false; noNumSync(); if (focus && $("#hdr-nonum")) $("#hdr-nonum").focus();
}
// What to say when an order number is refused: in words when it is already on another order.
function orderNoError(err) { return /orders_solomon_unique|duplicate key/i.test(err.message) ? "That order number is already on another order" : err.message; }
// A number that didn't save (already used, no connection): the box keeps it, outlined red, under the message that says why.
function noNumFailed(oid) { var r = document.querySelector('.nn-row[data-nn="' + oid + '"]'); if (r) { r.classList.add("bad"); r.querySelector(".nn-ok").textContent = "Not saved"; } }
document.addEventListener("click", function (e) {
  if (!e.target.closest) return;
  if (e.target.closest("#hdr-nonum")) { if (NN.open) { noNumClose(); return; } NN.open = true; noNumSync(); var f = $("#nn-pop .nn-in"); if (f) f.focus(); return; }
  var op = e.target.closest("[data-nnopen]"); if (op) { var id = op.dataset.nnopen; noNumClose(); openOrder(id); return; }
  if (NN.open && !e.target.closest("#nn-pop") && !e.target.closest("#toast")) noNumClose();
});
document.addEventListener("keydown", function (e) {
  if (!NN.open) return;
  if (e.key === "Escape" && !document.querySelector("#modal.on,#viewer.on")) { e.preventDefault(); e.stopPropagation(); noNumClose(true); return; }
  var t = e.target; if (e.key !== "Enter" || !t.classList || !t.classList.contains("nn-in")) return;
  e.preventDefault(); e.stopPropagation(); t.value = fmtOrderNo(t.value, orderNoKind(t));   // Enter: save and go to the next box
  var all = [].slice.call(document.querySelectorAll("#nn-pop .nn-row:not(.ok) .nn-in")), next = all[all.indexOf(t) + 1];
  if (next) next.focus(); else t.blur();
}, true);
