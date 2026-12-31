/* ═══ 06b-ratecon-sign ═══ rate con → order, its review window and the sign window ═══ */
/* ── Rate con → order ────────────────────────────────────────────────────── */
/* ── Review window for a rate con or pasted load ──────────────────────────────────────────────────────────
   The reader never creates anything on its own: it opens this window with what it found (every box editable, ones it was unsure of
   outlined, ones it could not find empty), and only "Create Order" / "Fill In Order" puts it on an order. Cancel creates nothing. */
function afFindExisting(p) {
  return orders().filter(function (o) { return isExt(o) && !o.is_transfer && ((p.solomon && o.rexius_order_no === p.solomon) || (p.load_no && o.broker_load_no === p.load_no)); })[0] || null;
}
/* The boxes of a new external order, the same in every way of making one (rate con beside its PDF, pasted text, blank):
   the order's own boxes, then the same Pickup / Drop block as the side window (afStopsHtml). */
function afFormHtml(p) {
  var conf = (p.rc && p.rc.conf) || {};
  function row(label, key, val, opts) {
    opts = opts || {};
    var low = opts.low || (val === "" || val == null ? false : conf[key] === "check");
    return "<label>" + esc(label) + '</label><div' + (opts.full ? ' class="afr-full"' : "") + '><input data-afr="' + key + '"' + (opts.type ? ' type="' + opts.type + '"' : "") + ' value="' + esc(val == null ? "" : val) +
      '" placeholder="' + (opts.ph != null ? opts.ph : (p._blank ? "" : "Not found")) + '"' +
      (opts.list ? ' list="' + opts.list + '"' : "") + (low ? ' class="afr-check" title="The reader was not sure of this one. Check it."' : "") + ' autocomplete="off">' +
      (opts.hint ? '<div class="afr-hint" id="afr-hint-' + opts.hint + '"></div>' : "") + "</div>";
  }
  function tick(key, label, title) {
    return '<label class="afr-tick"' + (title ? ' title="' + esc(title) + '"' : "") + '><input type="checkbox" data-afr="' + key + '"' + (p[key] ? " checked" : "") + "> " + label + "</label>";
  }
  var brokers = brokerList().map(function (b) { return '<option value="' + esc(b.name) + '">'; }).join("");
  return '<datalist id="afr-brokers">' + brokers + "</datalist>" +
    '<div class="sec-h">Order</div><div class="fields">' + row("Broker / Customer", "broker", p.broker || "", { list: "afr-brokers", hint: "broker", full: true }) +
    row("Rexius Order #", "solomon", p.solomon || "", { ph: "12-xxxx-xxxx" }) +
    row("Load #", "load_no", p.load_no || "") + row("PU / PO", "po", p.po || "") + row("Delivery #", "delivery_number", p.delivery_number || "") +
    row("Rate", "rate", p.rate == null ? "" : fmtMoney(p.rate), { low: p.rate != null && (p.rate > 3000 || p.rate < 150) || (p.rate != null && conf.rate === "check") }) +
    row("Ordered", "order_date", p.order_date || pacificToday(), { type: "date", ph: "" }) +
    row("Private Notes", "notes", p.notes || "", { full: true, ph: "Only you can see this" }) +
    '<span></span><div class="afr-full afr-ticks">' + tick("tarp", "Tarp load") + tick("curtain_van", "Curtain van") + tick("backhaul", "Backhaul", "Only you see this. It never goes to drivers or the bag plant.") + "</div>" +
    row("Dispatch Note", "driver_note", p.driver_note || "", { full: true, ph: "Note to driver" }) + "</div>" +
    '<div class="sec-h">Pickup / Drop</div><div class="afr-stops" data-afstops></div>';
}
/* One stop of a new order, from what the reader found (or what was already picked): a place on the Pick/Drop List when it
   matches one, otherwise the name as typed, with the read address kept to show and to start Add Location from. */
function afStopInit(s, type) {
  s = s || {};
  var mt = !s.location_id && (s.name || s.address) ? afMatchLocation(s) : null, id = s.location_id || (mt ? mt.id : "");
  if (id && !locById(id)) id = "";
  var read = !id && (s.name || s.address) ? { name: s.name || "", address: s.address || "", city: s.city || "", state: s.state || "", zip: s.zip || "", phone: s.phone || "" } : null;
  return { t: type, locId: id, typed: read ? read.name : "", read: read, appt: s.appt || "" };
}
// The Pickup / Drop block of a new order: the side window's stop list (same table, same Place cell), for an order not saved yet.
function afStopsHtml(stops) {
  var h = '<div class="grid-wrap route-wrap"><table class="data route-tbl afr-tbl"><thead><tr><th class="rowgut-h" style="width:26px">#</th>' +
    '<th style="width:54px">Type</th><th>Place</th><th class="rt-phone-h" style="width:112px">Phone</th><th style="width:21%">Stop Info</th></tr></thead><tbody>';
  stops.forEach(function (st, i) {
    var l = st.locId ? locById(st.locId) : null, isP = st.t === "pickup", need = locNeedsAppt(l), r = st.read;
    var readLines = !l && r ? [r.address, [[r.city, r.state].filter(Boolean).join(", "), r.zip].filter(Boolean).join(" ")].filter(Boolean).map(esc).join("<br>") : "";
    h += '<tr class="rt-row"><td class="rowgut">' + (i + 1) + "</td>" +
      '<td class="rt-type"><button type="button" tabindex="-1" class="rt-tog ' + (isP ? "pick" : "drop") + '" data-aftype="' + i + '"' +
        (i === 0 ? " disabled" : ' title="Click to make it a ' + (isP ? "Drop" : "Pick") + '"') + ">" + (isP ? "Pick" : "Drop") + "</button></td>" +
      '<td class="rt-loc rt-place"><div class="loccombo afr-loc-wrap"><input class="cell-i loc-in afr-loc' + (!l && st.typed ? " loc-unsaved" : "") + '" data-afloc="' + i + '" data-locid="' + (l ? l.id : "") +
        '" value="' + esc(l ? l.name : st.typed) + '" placeholder="Search Picks and Drops" autocomplete="off"><div class="addr-sug afr-sug" hidden></div></div>' +
        (l ? (locAddrLinesHtml(l) ? '<div class="rt-addr rt-lines">' + locAddrLinesHtml(l) + "</div>" : "") + locApptHtml(l, !!st.appt)
          : st.typed ? (readLines ? '<div class="rt-addr rt-lines">' + readLines + "</div>" : "") + '<div class="rt-addr rt-unsaved">Not on the Pick/Drop List yet. Click the name to add it.</div>' : "") + "</td>" +
      '<td class="rt-phone"><div class="afr-phone">' + esc(l && l.phone ? String(l.phone).trim() : "") + "</div></td>" +
      '<td class="rt-appt"><input class="cell-i' + (need && !st.appt ? " appt-need" : "") + '" type="text" maxlength="120" data-afappt="' + i + '" value="' + esc(st.appt) + '"' + (need ? ' placeholder="Required"' : "") + "></td></tr>";
  });
  return h + '</tbody></table></div><div class="rt-tools"><button class="btn sm" type="button" data-afadd="1">+ Add Stop</button>' +
    (stops.length > 2 ? '<button class="btn sm" type="button" data-afdel="1">Remove Last Stop</button>' : "") +
    '<span class="rt-hint">The first row is always the Pick.</span></div>';
}
// The typed name is a bagger customer that is not on the External Customers list: an external order can't be made for it.
function afBagOnly(name) {
  var lc = String(name || "").trim().toLowerCase(); if (!lc) return false;
  var same = function (c) { return String(c.name || "").trim().toLowerCase() === lc; };
  return partySubsetFor("customer_party_id").some(same) && !brokerList().some(same);
}
function afBagOnlyStop(p) {
  if (!p || !afBagOnly(p.broker)) return false;
  toast("“" + p.broker + "” is a bagger customer. Pick an external customer, or add it to External Customers first.", true);
  return true;
}
// Wires the boxes inside `root`: the hints under them, the stop list, and collect() which returns the (possibly edited) values as the reader's own shape.
function afFormBind(root, p) {
  var q = function (k) { var e = root.querySelector('[data-afr="' + k + '"]'); return e ? (e.type === "checkbox" ? e.checked : e.value.trim()) : ""; };
  function brokerHit(name) {
    var lc = String(name).toLowerCase(), exact = brokerList().filter(function (b) { return String(b.name).toLowerCase() === lc; })[0];
    if (exact) return { b: exact, how: "exact" };
    if (afBagOnly(name)) return null;   // a bagger customer's exact name is never swapped for a look-alike external one
    var f = name ? findBroker(name) : null; return f && f.broker ? { b: f.broker, how: "close" } : null;
  }
  var stops = p.stops && p.stops.length >= 2 ? p.stops.map(function (s) { return afStopInit(s, s.stop_type === "pickup" ? "pickup" : "delivery"); })
    : [afStopInit(p.pickup, "pickup"), afStopInit(p.delivery, "delivery")];
  stops[0].t = "pickup";
  var host = root.querySelector("[data-afstops]");
  function paint(focusSel) { if (!host) return; host.innerHTML = afStopsHtml(stops); if (focusSel) { var f = host.querySelector(focusSel); if (f) f.focus(); } }
  paint();
  function locBox(i) { return root.querySelector('[data-afloc="' + i + '"]'); }
  function stopOut(st) {
    if (st.locId) { var l = locById(st.locId) || {}; return { stop_type: st.t, location_id: st.locId, name: l.name || "", address: l.address || "", city: l.city || "", state: l.state || "", zip: l.postal_code || "", appt: st.appt, conf: "ok" }; }
    // a name that was never picked or added: the stop is left for the side window (its read address is kept to offer there)
    return st.appt || st.typed ? Object.assign({ stop_type: st.t, appt: st.appt, unset: true }, st.read || { name: st.typed }) : { stop_type: st.t, unset: true };
  }
  function hints() {
    var bh = root.querySelector("#afr-hint-broker"), name = q("broker"), hit = name ? brokerHit(name) : null;
    if (bh) bh.textContent = !name ? "" : hit ? (hit.how === "exact" ? "Existing customer" : "Closest match: " + hit.b.name + ". It will be used.") : afBagOnly(name) ? "That is a bagger customer. Pick an external customer." : "A new customer will be added";
  }
  hints();
  // The Pick/Drop List search on a stop's name: what's typed matches names, streets, cities, ZIPs and phones; "+ Add New
  // Location" opens the Add Location window (with what was typed or read), and the new place fills the row. One list at a time.
  var SUG = { box: null, list: [], on: -1, i: -1 };
  function sugHide() { if (SUG.box) SUG.box.hidden = true; SUG.box = null; SUG.list = []; SUG.on = -1; }
  function sugPaint() {
    if (!SUG.box) return;
    SUG.box.hidden = !SUG.list.length;
    SUG.box.innerHTML = SUG.list.map(function (x, i) {
      return x.add ? '<div class="loc-opt create' + (i === SUG.on ? " on" : "") + '" data-afpick="' + i + '">+ Add New Location<span class="c">' + esc(x.text) + "</span></div>"
        : '<div class="loc-opt' + (i === SUG.on ? " on" : "") + '" data-afpick="' + i + '"><b>' + esc(x.l.name) + "</b>" + (locNeedsAppt(x.l) ? '<i class="afr-apt">Appt required</i>' : "") +
          '<span class="c">' + esc(routeAddr(x.l)) + "</span></div>";
    }).join("");
  }
  function sugOpen(inp) {
    var qv = inp.value.trim().toLowerCase(), qd = /\d/.test(qv) ? qv.replace(/[\s\-.()\/]+/g, "") : "";
    if (qd.length < 3) qd = "";
    SUG.box = inp.parentNode.querySelector(".afr-sug"); SUG.i = +inp.dataset.afloc;
    var hits = !qv ? [] : (DB.locations || []).filter(function (l) {
      var hay = [l.name, l.address, l.city, l.state, l.postal_code, l.phone, locChipName(l)].filter(Boolean).join(" ").toLowerCase();
      return hay.indexOf(qv) >= 0 || (qd && hay.replace(/[\s\-.()\/]+/g, "").indexOf(qd) >= 0);
    }).slice(0, 8).map(function (l) { return { l: l }; });
    SUG.list = (qv ? [{ add: true, text: inp.value.trim() }] : []).concat(hits);
    var exact = hits.filter(function (x) { return String(x.l.name || "").trim().toLowerCase() === qv; })[0];
    SUG.on = exact ? SUG.list.indexOf(exact) : -1;
    sugPaint();
  }
  function setPlace(i, locId) { var st = stops[i]; if (!st) return; st.locId = locId; st.typed = ""; st.read = null; sugHide(); paint('[data-afappt="' + i + '"]'); }
  function sugPick(k) {
    var x = SUG.list[k], i = SUG.i, st = stops[i]; if (!x || !st) return;
    if (!x.add) { setPlace(i, x.l.id); return; }
    // Add Location opens over this window, starting from the typed name (and the address the reader found, if any).
    var r = st.read, text = r && String(r.name || "").trim().toLowerCase() === x.text.toLowerCase()
      ? [r.name, r.address, [r.city, r.state, r.zip].filter(Boolean).join(" ")].filter(Boolean).join(", ") : x.text;
    sugHide();
    addLocationModal(text, { cb: function (locId) { setPlace(i, locId); } });
  }
  root.addEventListener("input", function (e) {
    var t = e.target; if (!t || !t.dataset) return;
    if (t.dataset.afappt != null) {
      var st = stops[+t.dataset.afappt]; if (!st) return; var had = !!st.appt; st.appt = t.value.trim();
      if (had !== !!st.appt) {                          // the "Appointment required" line and the box's outline follow what's typed
        var l = st.locId ? locById(st.locId) : null; t.classList.toggle("appt-need", locNeedsAppt(l) && !st.appt);
        var line = t.closest("tr").querySelector(".rt-apptreq"); if (line && locNeedsAppt(l)) line.classList.toggle("set", !!st.appt);
      }
      return;
    }
    if (t.dataset.afloc != null) {
      var s2 = stops[+t.dataset.afloc]; if (!s2) return;
      s2.locId = ""; s2.typed = t.value; t.dataset.locid = ""; t.classList.toggle("loc-unsaved", !!t.value.trim());
      sugOpen(t); return;
    }
    if (t.dataset.afr) { t.classList.remove("afr-check"); hints(); }
  });
  root.addEventListener("focusin", function (e) {
    var t = e.target; if (!t || !t.dataset || t.dataset.afloc == null) return;
    if (!t.dataset.locid && t.value.trim() && !(SUG.box && !SUG.box.hidden && SUG.i === +t.dataset.afloc)) sugOpen(t);   // a name not on the list yet: the list (with + Add New Location) opens on the click
  });
  root.addEventListener("keydown", function (e) {
    var inp = e.target.closest && e.target.closest("[data-afloc]"); if (!inp) return;
    if (!SUG.box || SUG.box.hidden) {                 // list closed: Enter / Down open it again (Enter never creates the order here)
      if (e.key === "Enter" || e.key === "ArrowDown") { e.preventDefault(); e.stopPropagation(); if (inp.value.trim()) sugOpen(inp); }
      return;
    }
    if (e.key === "ArrowDown" || e.key === "ArrowUp") { e.preventDefault(); SUG.on = (SUG.on + (e.key === "ArrowDown" ? 1 : SUG.list.length - 1)) % SUG.list.length; sugPaint(); }
    else if (e.key === "Enter") { e.preventDefault(); e.stopPropagation(); if (SUG.on >= 0) sugPick(SUG.on); else sugHide(); }
    else if (e.key === "Tab") { if (SUG.on >= 0) { e.preventDefault(); sugPick(SUG.on); } else sugHide(); }
    else if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); sugHide(); }
  }, true);
  root.addEventListener("mousedown", function (e) {
    var o = e.target.closest && e.target.closest("[data-afpick]"); if (!o) return;
    e.preventDefault(); sugPick(+o.getAttribute("data-afpick"));
  });
  root.addEventListener("click", function (e) {
    var b = e.target.closest && e.target.closest("[data-aftype],[data-afadd],[data-afdel]"); if (!b || b.disabled) return;
    if (b.dataset.aftype != null) { var st = stops[+b.dataset.aftype]; if (st) { st.t = st.t === "pickup" ? "delivery" : "pickup"; paint(); } return; }
    if (b.dataset.afadd) { stops.push({ t: "delivery", locId: "", typed: "", read: null, appt: "" }); paint('[data-afloc="' + (stops.length - 1) + '"]'); return; }
    if (b.dataset.afdel && stops.length > 2) { stops.pop(); paint(); }
  });
  root.addEventListener("focusout", function (e) { if (e.target.closest && e.target.closest("[data-afloc]")) setTimeout(function () { if (SUG.box && !SUG.box.contains(document.activeElement) && !(document.activeElement && document.activeElement.dataset && document.activeElement.dataset.afloc != null && +document.activeElement.dataset.afloc === SUG.i)) sugHide(); }, 150); });
  return { hints: hints, collect: function () {
    var out = Object.assign({}, p), name = q("broker"), hit = name ? brokerHit(name) : null;
    out.broker = hit ? hit.b.name : name; out.broker_id = hit ? hit.b.id : undefined;
    out.solomon = fmtOrderNo(q("solomon"), "external"); out.load_no = q("load_no"); out.po = q("po"); out.delivery_number = q("delivery_number");
    var rt = String(q("rate")).replace(/[^0-9.]/g, ""); out.rate = rt === "" || isNaN(Number(rt)) ? null : Number(rt);
    out.order_date = q("order_date") || ""; out.notes = q("notes"); out.driver_note = q("driver_note");
    out.tarp = !!q("tarp"); out.curtain_van = !!q("curtain_van"); out.backhaul = !!q("backhaul");
    // Pickup = the first stop; Drop = the last Drop. More than one Pick and one Drop goes on as a full stop list (afApply).
    var all = stops.map(stopOut), drops = all.filter(function (s, i) { return i > 0 && s.stop_type === "delivery"; });
    var clean = function (s) { return s && (s.location_id || s.appt || s.name) ? s : null; };
    out.pickup = clean(all[0]); out.delivery = clean(drops[drops.length - 1] || null);
    out.stops = all.length === 2 && all[1].stop_type === "delivery" ? null : all;
    return out;
  } };
}
/* ── Sign window: a rate con (or any PDF on an order) beside the boxes, with initials, date and text written into a copy ─────────
   Opens when a rate con is dragged in (instead of the small review window) and from the Sign button on a document. The PDF is on the
   left; on the right are what the reader found (for a rate con), every box editable; the tools put your initials, today's date or
   typed text wherever you click on the page. The signed copy is a new PDF (the original is never changed): drag the file chip out to
   the desktop or an email, or click it to save. Initials are set up once (typed in a script font, or drawn) and kept on this computer. */
var SGN = null, SGN_INK = "#0b1d5c";
function sgnToday() { return isoToMdy(pacificToday()); }
function sgnInitials() { try { return JSON.parse(localStorage.getItem("sgnInitials") || "null"); } catch (e) { return null; } }
function sgnSaveInitials(o) { try { localStorage.setItem("sgnInitials", JSON.stringify(o)); } catch (e) { /* private mode */ } }
function sgnTrim(cv) {
  var c = cv.getContext("2d"), w = cv.width, h = cv.height, d = c.getImageData(0, 0, w, h).data, x0 = w, y0 = h, x1 = 0, y1 = 0;
  for (var y = 0; y < h; y++) for (var x = 0; x < w; x++) if (d[(y * w + x) * 4 + 3] > 8) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  if (x1 <= x0 || y1 <= y0) return null;
  var pad = 6, o = document.createElement("canvas"); o.width = x1 - x0 + 1 + pad * 2; o.height = y1 - y0 + 1 + pad * 2;
  o.getContext("2d").drawImage(cv, x0, y0, x1 - x0 + 1, y1 - y0 + 1, pad, pad, x1 - x0 + 1, y1 - y0 + 1);
  return { url: o.toDataURL("image/png"), w: o.width, h: o.height };
}
function sgnQ(s) { return SGN && SGN.el ? SGN.el.querySelector(s) : null; }
// opts: { kind: "intake" | "doc", bytes: Uint8Array, name, oid, doc }. Intake resolves { p, signed, scanned } or null (cancelled); doc mode resolves null when closed.
function sgnOpen(opts) {
  return new Promise(function (resolve) {
    sgnClose(true);
    var el = document.createElement("div"); el.className = "sgn"; el.id = "sgn";
    SGN = { fontSize: 12, ghost: null, el: el, kind: opts.kind, oid: opts.oid || null, doc: opts.doc || null, bytes: opts.bytes, name: opts.name, resolve: resolve, done: false, pdf: null, pages: [], scale: 1, fit: 1, tool: null,
      stamps: [], sel: null, words: [], parsed: null, form: null, nextId: 1, blobUrl: "", signedBytes: null, scanned: false, readDone: false, keep: true, timer: null, discard: false, reading: false, failed: "" };
    var intake = opts.kind === "intake";
    el.innerHTML = '<div class="sgn-win"><div class="sgn-hd"><div><h2>' + (intake ? "New External Order" : "Sign " + esc(({ rate_con: "Rate Con", pod: "POD / BOL", invoice: "Invoice", delivery_receipt: "Delivery Receipt" })[opts.doc.doc_type] || "Document")) + '</h2><div class="sub">' + esc(opts.name) + "</div></div>" + (intake ? extWayTabsHtml("ratecon") : "") +
      '<span style="flex:1"></span><button class="btn" id="sgn-setup" type="button" title="Type or draw your initials once; they are remembered on this computer">Set Up Initials</button><button class="btn" id="sgn-close" type="button">Close</button></div>' +
      '<div class="sgn-body"><div class="sgn-view"><div class="sgn-tools">' +
      '<button class="btn sm" data-sgntool="initials" type="button">Initials</button>' +
      '<span class="sep"></span>' +
      '<button class="btn sm" data-sgntool="date" type="button">Date</button><button class="btn sm" data-sgntool="text" type="button">Text Box</button>' +
      '<button class="btn sm" id="sgn-fsm" type="button" title="Smaller text">A&minus;</button><button class="btn sm" id="sgn-fsp" type="button" title="Bigger text">A+</button><span class="sep"></span>' +
      '<button class="btn sm" id="sgn-zout" type="button" title="Zoom out">&minus;</button><span id="sgn-zl" class="zl">100%</span><button class="btn sm" id="sgn-zin" type="button" title="Zoom in">+</button>' +
      '<span class="hint" id="sgn-hint"></span></div><div class="sgn-scroll" id="sgn-scroll"></div></div>' +
      '<div class="sgn-side"><div class="scroll" id="sgn-form"></div><div class="sgn-ft" id="sgn-ft-chip"></div><div class="sgn-ft" id="sgn-ft-btns"></div></div></div></div>';
    document.body.appendChild(el);
    sgnHint(); sgnFooter(); sgnChip();
    el.addEventListener("click", sgnClick); el.addEventListener("pointerdown", sgnPointer); el.addEventListener("dblclick", function (e) { var st = e.target.closest(".sgn-st"); if (st) sgnEditText(+st.dataset.id); });
    el.addEventListener("focusin", sgnFocus);
    el.addEventListener("pointermove", sgnGhost); el.addEventListener("pointerleave", sgnGhostOff);
    // Keys are handled on the window itself and stop there, so the dashboard's own shortcuts behind it (Delete on a selected cell, Esc, typing into a cell) never see them.
    el.tabIndex = -1;
    el.addEventListener("keydown", function (e) {
      e.stopPropagation();
      if (!SGN) return;
      var ae = document.activeElement, typing = ae && (/INPUT|TEXTAREA|SELECT/.test(ae.tagName) || ae.isContentEditable);
      if (e.key === "Escape") { if (sgnQ("#sgn-pop")) sgnClosePop(); else if (SGN.tool) sgnArm(null); else sgnCancel(); return; }
      if ((e.key === "Delete" || e.key === "Backspace") && SGN.sel && !typing) { sgnRemove(SGN.sel); e.preventDefault(); }
    });
    ["keyup", "keypress"].forEach(function (t) { el.addEventListener(t, function (e) { e.stopPropagation(); }); });
    setTimeout(function () { if (SGN && SGN.el === el) el.focus(); }, 0);
    var side = sgnQ("#sgn-form");
    side.innerHTML = intake ? '<p class="note"><span class="spin" style="display:inline-block;vertical-align:-2px;margin-right:6px"></span>Reading the rate con…</p>' :
      '<p class="note">Add your initials and date on the page, then save the signed copy on this order, or drag the file out. The original stays as it is.</p>' +
      '<p class="note" style="margin-top:12px">Is this a rate con you want read? <button class="btn sm" id="sgn-read" type="button">Read As Rate Con</button></p>';
    loadVendor("pdfjs").then(function () {
      loadVendor("pdflib").catch(function () {});   // ready for Save before it's clicked
      return pdfjsLib.getDocument({ data: opts.bytes.slice(0), isEvalSupported: false }).promise;
    }).then(function (pdf) {
      SGN.pdf = pdf; var jobs = []; for (var i = 1; i <= pdf.numPages; i++) jobs.push(pdf.getPage(i)); return Promise.all(jobs);
    }).then(function (pgs) {
      if (!SGN) return;
      SGN.pages = pgs.map(function (pg) { return { pg: pg, vp1: pg.getViewport({ scale: 1 }) }; });
      sgnFit(); sgnPages();
      if (intake) sgnRead();   // a dragged-in rate con is read at once; a document opened to sign is read only if you press Read As Rate Con (reading a scan takes a while)
    }).catch(function (e) {
      if (!SGN) return; SGN.failed = e && e.message || "unreadable";
      sgnQ("#sgn-scroll").innerHTML = '<div class="empty" style="padding:30px;text-align:center;color:var(--ink-3)">This PDF could not be opened (' + esc(SGN.failed) + ").</div>";
      if (intake) { SGN.readDone = true; sgnShowForm({ broker: "", load_no: "", solomon: "", po: "", rate: null, pickup: null, delivery: null, rc: { conf: {} } }); }
    });
  });
}
function sgnClose(silent) {
  if (!SGN) return;
  var S = SGN; SGN = null;
  clearTimeout(S.timer); clearTimeout(S.discardT); if (S.worker) { S.worker.terminate(); S.worker = null; }
  if (S.blobUrl) URL.revokeObjectURL(S.blobUrl);
  if (S.el.parentNode) S.el.remove();
  if (!S.done && S.resolve) { S.done = true; S.resolve(null); }
}
function sgnCancel() {
  var S = SGN; if (!S) return;
  if (S.stamps.length && !S.discard) {
    S.discard = true; var b = sgnQ("#sgn-cancel") || sgnQ("#sgn-close"); if (b) b.textContent = "Discard Changes?";
    clearTimeout(S.discardT); S.discardT = setTimeout(function () { if (SGN === S) { S.discard = false; var b2 = sgnQ("#sgn-cancel") || sgnQ("#sgn-close"); if (b2) b2.textContent = S.kind === "intake" && b2.id === "sgn-cancel" ? "Cancel" : "Close"; } }, 3500);
    return;
  }
  sgnClose();
}
function sgnHint() {
  var h = sgnQ("#sgn-hint"); if (!h) return;
  h.innerHTML = SGN.tool ? "Click on the page where the <b>" + (SGN.tool === "date" ? "date" : SGN.tool) + "</b> goes. Esc to cancel." : "Pick <b>Initials</b>, <b>Date</b> or <b>Text</b>, then click where it goes. Drag to move.";
}
function sgnFit() {
  var w = sgnQ("#sgn-scroll").clientWidth - 40, p = SGN.pages[0];
  SGN.fit = p ? Math.max(0.4, Math.min(1.6, w / p.vp1.width)) : 1; SGN.scale = SGN.fit; sgnQ("#sgn-zl").textContent = "100%";
}
function sgnZoom(mul) {
  var S = SGN; S.scale = Math.max(S.fit * 0.5, Math.min(S.fit * 2.5, S.scale * mul)); sgnQ("#sgn-zl").textContent = Math.round(S.scale / S.fit * 100) + "%"; sgnPages();
}
function sgnPages() {
  var S = SGN, sc = sgnQ("#sgn-scroll"); sc.innerHTML = ""; S.renderTok = (S.renderTok || 0) + 1; var tok = S.renderTok, r = Math.min(2, window.devicePixelRatio || 1), chain = Promise.resolve();
  S.pages.forEach(function (p, i) {
    var vp = p.pg.getViewport({ scale: S.scale }), box = document.createElement("div");
    box.className = "sgn-page"; box.style.width = vp.width + "px"; box.style.height = vp.height + "px";
    var cv = document.createElement("canvas"); cv.width = Math.floor(vp.width * r); cv.height = Math.floor(vp.height * r); cv.style.width = vp.width + "px"; cv.style.height = vp.height + "px";
    var ov = document.createElement("div"); ov.className = "sgn-ov"; ov.dataset.page = i;
    box.appendChild(cv); box.appendChild(ov); sc.appendChild(box);
    // Page one paints first and the rest follow, so the window is usable at once.
    chain = chain.then(function () {
      if (!SGN || S.renderTok !== tok) return;
      return p.pg.render({ canvasContext: cv.getContext("2d"), viewport: p.pg.getViewport({ scale: S.scale * r }) }).promise.catch(function () { /* a page that won't draw stays blank */ });
    });
  });
  S.stamps.forEach(sgnDraw);
}
function sgnDraw(st) {
  var S = SGN, ov = S.el.querySelector('.sgn-ov[data-page="' + st.page + '"]'); if (!ov) return;
  var el = S.el.querySelector('.sgn-st[data-id="' + st.id + '"]'); if (el) el.remove();
  el = document.createElement("div"); el.className = "sgn-st" + (S.sel === st.id ? " sel" : ""); el.dataset.id = st.id;
  el.style.left = st.x * S.scale + "px"; el.style.top = st.y * S.scale + "px";
  if (st.type === "img") el.innerHTML = '<img alt="" src="' + st.dataUrl + '" style="width:' + st.w * S.scale + "px;height:" + st.h * S.scale + 'px">';
  else { el.style.fontSize = st.size * S.scale + "px"; var tx = document.createElement("span"); tx.className = "t"; tx.dataset.ph = "Type here"; tx.textContent = st.text; el.appendChild(tx); if (st.box) el.classList.add("box"); }
  var x = document.createElement("span"); x.className = "x"; x.textContent = "×"; x.title = "Remove"; el.appendChild(x);
  ov.appendChild(el);
}
function sgnSelect(id) { SGN.sel = id; [].forEach.call(SGN.el.querySelectorAll(".sgn-st"), function (e) { e.classList.toggle("sel", +e.dataset.id === id); }); }
function sgnArm(tool) {
  var S = SGN; S.tool = S.tool === tool ? null : tool; sgnGhostOff();
  [].forEach.call(S.el.querySelectorAll("[data-sgntool]"), function (b) { b.classList.toggle("active", b.dataset.sgntool === S.tool); });
  S.el.classList.toggle("arm", !!S.tool); sgnHint();
}
/* A faint preview of the initials / date / text box follows the pointer over the page, so you see where it will land before you click. */
function sgnGhostOff() { var S = SGN; if (S && S.ghost) { S.ghost.remove(); S.ghost = null; } }
function sgnGhost(e) {
  var S = SGN; if (!S || !S.tool || e.buttons) return;
  var ov = e.target.closest && e.target.closest(".sgn-ov");
  if (!ov || e.target.closest(".sgn-st")) { sgnGhostOff(); return; }
  var r = ov.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top, g = S.ghost;
  if (!g || g.parentNode !== ov || g.dataset.tool !== S.tool) {
    sgnGhostOff(); g = document.createElement("div"); g.className = "sgn-ghost"; g.dataset.tool = S.tool; ov.appendChild(g); S.ghost = g;
    if (S.tool === "initials") {
      var ini = sgnInitials();
      if (ini) { var w = 70, h = Math.round(70 * ini.h / ini.w); g.dataset.w = w; g.dataset.h = h; g.innerHTML = '<img alt="" src="' + ini.url + '" style="width:' + w * S.scale + "px;height:" + h * S.scale + 'px">'; }
      else g.textContent = "Set up your initials first";
    } else if (S.tool === "date") { g.style.fontSize = S.fontSize * S.scale + "px"; g.textContent = sgnToday(); }
    else { g.classList.add("box"); g.style.fontSize = S.fontSize * S.scale + "px"; g.textContent = "Type here"; }
  }
  var gw = +g.dataset.w || 0, gh = +g.dataset.h || 0;
  g.style.left = (gw ? x - gw * S.scale / 2 : x - 2 * S.scale) + "px"; g.style.top = (gh ? y - gh * S.scale / 2 : y - 7 * S.scale) + "px";
}
function sgnChanged() { SGN.discard = false; clearTimeout(SGN.timer); SGN.signedBytes = null; sgnChip(); SGN.timer = setTimeout(sgnRebuild, 900); }
function sgnPlace(pageIdx, cssX, cssY, keep) {
  var S = SGN, id = S.nextId++, st;
  if (S.tool === "initials") {
    var ini = sgnInitials(); if (!ini) { sgnArm(null); sgnSetup(); return; }
    var w = 70, h = Math.round(70 * ini.h / ini.w);
    st = { id: id, page: pageIdx, type: "img", dataUrl: ini.url, w: w, h: h, x: cssX / S.scale - w / 2, y: cssY / S.scale - h / 2 };
  } else st = { id: id, page: pageIdx, type: "text", text: S.tool === "date" ? sgnToday() : "", box: S.tool === "text", size: S.fontSize, x: cssX / S.scale - 2, y: cssY / S.scale - 7 };
  S.stamps.push(st); sgnDraw(st); sgnSelect(id);
  if (!keep) sgnArm(S.tool);
  if (st.type === "text" && st.box) { setTimeout(function () { if (SGN === S) sgnEditText(id); }, 0); return; }   // a new text box waits for typing; the copy is rebuilt when it is filled in
  sgnChanged();
}
function sgnRemove(id) {
  var S = SGN; S.stamps = S.stamps.filter(function (s) { return s.id !== id; }); var el = S.el.querySelector('.sgn-st[data-id="' + id + '"]'); if (el) el.remove();
  if (S.sel === id) S.sel = null; sgnChanged();
}
// Type straight onto the page: a text box with a caret and a faint placeholder. Enter starts a new line in a text box (Esc, Ctrl+Enter or a click elsewhere finishes it);
// a date finishes on Enter. An empty box is dropped.
function sgnEditText(id) {
  var S = SGN, el = S.el.querySelector('.sgn-st[data-id="' + id + '"]'), st = S.stamps.filter(function (s) { return s.id === id; })[0]; if (!el || !st || st.type !== "text") return;
  var t = el.querySelector(".t"); if (!t) return;
  t.contentEditable = "plaintext-only"; if (t.contentEditable !== "plaintext-only") t.contentEditable = "true";
  el.classList.add("editing"); t.focus();
  var r = document.createRange(); r.selectNodeContents(t); var sel = getSelection(); sel.removeAllRanges(); sel.addRange(r);
  t.onblur = function () {
    t.contentEditable = "false"; el.classList.remove("editing");
    var v = String(t.innerText || "").replace(/\u00a0/g, " ").replace(/\s+$/, "");
    if (SGN !== S) return;
    if (!v.trim()) { sgnRemove(id); return; }
    st.text = v; sgnDraw(st); sgnChanged();
  };
  t.onkeydown = function (e) {
    if (e.key === "Escape" || (e.key === "Enter" && (!st.box || e.ctrlKey || e.metaKey))) { e.preventDefault(); t.blur(); }
    e.stopPropagation();
  };
}
function sgnPointer(e) {
  var S = SGN; if (!S) return;
  var st = e.target.closest(".sgn-st"), ov = e.target.closest(".sgn-ov");
  if (e.target.classList.contains("x")) { sgnRemove(+e.target.parentNode.dataset.id); return; }
  var tEl = st && st.querySelector(".t");
  if (st && !(tEl && tEl.isContentEditable)) {
    var id = +st.dataset.id, s = S.stamps.filter(function (x) { return x.id === id; })[0]; sgnSelect(id);
    var sx = e.clientX, sy = e.clientY, ox = s.x, oy = s.y, moved = false;
    var mv = function (ev) { moved = true; s.x = ox + (ev.clientX - sx) / S.scale; s.y = oy + (ev.clientY - sy) / S.scale; st.style.left = s.x * S.scale + "px"; st.style.top = s.y * S.scale + "px"; };
    var up = function () { document.removeEventListener("pointermove", mv); document.removeEventListener("pointerup", up); if (moved && SGN === S) sgnChanged(); };
    document.addEventListener("pointermove", mv); document.addEventListener("pointerup", up); e.preventDefault(); return;
  }
  if (ov && S.tool) { e.preventDefault(); var r = ov.getBoundingClientRect(); sgnPlace(+ov.dataset.page, e.clientX - r.left, e.clientY - r.top, e.shiftKey); return; }
  if (!st && ov) sgnSelect(null);
}
// A+ / A-: the selected text, and the size the next new text starts at.
function sgnFontStep(d) {
  var S = SGN; if (!S) return;
  var st = S.stamps.filter(function (x) { return x.id === S.sel && x.type === "text"; })[0];
  S.fontSize = Math.max(7, Math.min(48, (st ? st.size : S.fontSize) + d));
  if (st) { st.size = S.fontSize; sgnDraw(st); sgnSelect(st.id); sgnChanged(); }
}
function sgnClick(e) {
  var S = SGN; if (!S) return;
  var t = e.target.closest("button, .sgn-chip.ready, [data-sgnmode]"); if (!t) return;
  if (t.dataset.sgntool) { if (t.dataset.sgntool === "initials" && !sgnInitials()) { sgnSetup(); return; } sgnArm(t.dataset.sgntool); return; }
  switch (t.id) {
    case "sgn-close": case "sgn-cancel": sgnCancel(); break;
    case "sgn-setup": sgnSetup(); break;
    case "sgn-fsm": case "sgn-fsp": sgnFontStep(t.id === "sgn-fsp" ? 1 : -1); break;
    case "sgn-zin": sgnZoom(1.2); break;
    case "sgn-zout": sgnZoom(1 / 1.2); break;
    case "sgn-read": sgnReadAsRateCon(); break;
    case "sgn-go": sgnGo(); break;
    case "sgn-fill": sgnFill(); break;
    case "sgn-save": sgnSaveCopy(); break;
  }
  if (t.classList.contains("sgn-chip") && S.blobUrl) sgnSaveFile();
}
/* The signed copy as a file chip: drag it out to the desktop or an email (Chrome and Edge), or click it to save. */
function sgnFileName() { return "Signed " + String(SGN.name || "document").replace(/\.pdf$/i, "").replace(/[\\/:*?"<>|]+/g, "-") + ".pdf"; }
function sgnChip() {
  var S = SGN; if (!S) return; var box = sgnQ("#sgn-ft-chip"); if (!box) return;
  if (!S.stamps.length) { box.innerHTML = '<span class="sgn-chip off">' + icon("pdf") + '<span class="nm">Add initials or a date to make a signed copy</span></span>'; return; }
  if (!S.blobUrl || !S.signedBytes) { box.innerHTML = '<span class="sgn-chip off">' + icon("pdf") + '<span class="nm">Writing the signed copy…</span></span>'; return; }
  box.innerHTML = '<span class="sgn-chip ready" draggable="true" id="sgn-file" title="Drag it onto your desktop or into an email. Click to save.">' + icon("pdf") + '<span class="nm">' + esc(sgnFileName()) + "</span></span>";
  var c = box.querySelector("#sgn-file");
  c.addEventListener("dragstart", function (ev) {
    if (!SGN || !SGN.blobUrl) { ev.preventDefault(); return; }
    ev.dataTransfer.effectAllowed = "copy";
    ev.dataTransfer.setData("DownloadURL", "application/pdf:" + sgnFileName().replace(/:/g, "-") + ":" + SGN.blobUrl);
    ev.dataTransfer.setData("text/plain", sgnFileName());
  });
}
function sgnSaveFile() {
  var a = document.createElement("a"); a.href = SGN.blobUrl; a.download = sgnFileName(); document.body.appendChild(a); a.click(); a.remove(); toast("Saved " + sgnFileName());
}
function sgnRebuild() {
  var S = SGN; if (!S || !S.stamps.length) return;
  sgnBuild().then(function (bytes) {
    if (SGN !== S) return; if (S.blobUrl) URL.revokeObjectURL(S.blobUrl);
    S.signedBytes = bytes; S.blobUrl = URL.createObjectURL(new Blob([bytes], { type: "application/pdf" })); sgnChip();
  }, function (err) { if (SGN === S && err.message !== "superseded") { sgnQ("#sgn-ft-chip").innerHTML = '<span class="sgn-chip off">' + icon("pdf") + '<span class="nm">Couldn\'t write the PDF: ' + esc(err.message) + "</span></span>"; } });
}
function sgnWinAnsi(t) { return String(t).replace(/[^\x20-\x7e\xa0-\xff\n]/g, "?"); }
/* Writing the signed copy is the slow part (the whole PDF is read and written again), so it runs in a background worker and the page never freezes while
   you place or move initials. The positions go through the page's own transform first (on this side, where pdf.js knows the page), so a rotated scan
   still comes out upright and where it was placed. If a worker can't start, the same job runs here. */
var SGN_WRITER = "self.onmessage = async function (e) { var m = e.data; try { importScripts(m.lib); var doc = await PDFLib.PDFDocument.load(m.bytes);" +
  " var font = await doc.embedFont(PDFLib.StandardFonts.Helvetica), ink = PDFLib.rgb(0.043, 0.114, 0.361);" +
  " for (var i = 0; i < m.jobs.length; i++) { var j = m.jobs[i], page = doc.getPage(j.page);" +
  " if (j.type === 'img') { var img = await doc.embedPng(j.dataUrl); page.drawImage(img, { x: j.x, y: j.y, width: j.w, height: j.h, rotate: PDFLib.degrees(j.theta) }); }" +
  " else page.drawText(j.text, { x: j.x, y: j.y, size: j.size, font: font, color: ink, rotate: PDFLib.degrees(j.theta), lineHeight: j.size * 1.15 }); }" +
  " var out = await doc.save(); self.postMessage({ ok: true, bytes: out }, [out.buffer]); } catch (err) { self.postMessage({ ok: false, error: String((err && err.message) || err) }); } };";
function sgnJobs() {
  var S = SGN;
  return S.stamps.map(function (st) {
    var vp = S.pages[st.page].vp1, o = vp.convertToPdfPoint(st.x, st.y), rx = vp.convertToPdfPoint(st.x + 1, st.y), theta = Math.atan2(rx[1] - o[1], rx[0] - o[0]) * 180 / Math.PI;
    if (st.type === "img") { var org = vp.convertToPdfPoint(st.x, st.y + st.h); return { page: st.page, type: "img", dataUrl: st.dataUrl, x: org[0], y: org[1], w: st.w, h: st.h, theta: theta }; }
    var base = vp.convertToPdfPoint(st.x, st.y + st.size * 0.82);
    return { page: st.page, type: "text", text: sgnWinAnsi(st.text), x: base[0], y: base[1], size: st.size, theta: theta };
  });
}
function sgnBuild() {
  var S = SGN, jobs = sgnJobs();
  S.buildTok = (S.buildTok || 0) + 1; var tok = S.buildTok;
  if (S.worker) { S.worker.terminate(); S.worker = null; }        // a newer change makes the older write pointless
  var viaWorker = new Promise(function (ok, fail) {
    if (!window.Worker) { fail(new Error("no worker")); return; }
    var url = URL.createObjectURL(new Blob([SGN_WRITER], { type: "text/javascript" })), w;
    try { w = new Worker(url); } catch (e) { URL.revokeObjectURL(url); fail(e); return; }
    S.worker = w;
    w.onmessage = function (ev) { URL.revokeObjectURL(url); w.terminate(); if (S.worker === w) S.worker = null; if (ev.data && ev.data.ok) ok(ev.data.bytes); else fail(new Error((ev.data && ev.data.error) || "write failed")); };
    w.onerror = function (ev) { URL.revokeObjectURL(url); w.terminate(); if (S.worker === w) S.worker = null; fail(new Error((ev && ev.message) || "worker error")); };
    w.postMessage({ lib: new URL("vendor/pdf-lib.min.js", location.href).href, bytes: S.bytes.slice(), jobs: jobs });
  });
  return viaWorker.then(function (bytes) { return bytes; }, function (err) {
    if (SGN !== S || S.buildTok !== tok) return Promise.reject(new Error("superseded"));
    return sgnBuildHere(jobs);
  });
}
function sgnBuildHere(jobs) {
  var S = SGN;
  return loadVendor("pdflib").then(function () { return PDFLib.PDFDocument.load(S.bytes); }).then(function (doc) {
    return doc.embedFont(PDFLib.StandardFonts.Helvetica).then(function (font) {
      var ink = PDFLib.rgb(0.043, 0.114, 0.361);
      return jobs.reduce(function (chain, j) {
        return chain.then(function () {
          var page = doc.getPage(j.page);
          if (j.type === "img") return doc.embedPng(j.dataUrl).then(function (img) { page.drawImage(img, { x: j.x, y: j.y, width: j.w, height: j.h, rotate: PDFLib.degrees(j.theta) }); });
          page.drawText(j.text, { x: j.x, y: j.y, size: j.size, font: font, color: ink, rotate: PDFLib.degrees(j.theta), lineHeight: j.size * 1.15 });
        });
      }, Promise.resolve()).then(function () { return doc.save(); });
    });
  });
}
/* My initials: typed (rendered in a script font) or drawn. */
function sgnClosePop() { var p = sgnQ("#sgn-pop"); if (p) p.remove(); }
function sgnSetup() {
  sgnClosePop(); var cur = sgnInitials(), mode = "type", pop = document.createElement("div"); pop.className = "sgn-pop"; pop.id = "sgn-pop";
  pop.innerHTML = '<h4>My initials</h4><div class="tabs"><button class="btn sm active" data-m="type" type="button">Type</button><button class="btn sm" data-m="draw" type="button">Draw</button></div>' +
    '<div id="sgn-pm-type"><input id="sgn-ini-text" maxlength="4" placeholder="NL" value="' + esc(cur && cur.text || "") + '" autocomplete="off"></div>' +
    '<div id="sgn-pm-draw" hidden><canvas class="pad" id="sgn-pad" width="660" height="220"></canvas></div>' +
    '<div class="prev"><img id="sgn-ini-prev" alt="" ' + (cur ? 'src="' + cur.url + '"' : "hidden") + '></div>' +
    '<div class="acts"><button class="btn sm" id="sgn-ini-clear" type="button">Clear</button><button class="btn sm" id="sgn-ini-cancel" type="button">Cancel</button><button class="btn sm pri" id="sgn-ini-save" type="button">Save Initials</button></div>';
  (sgnQ(".sgn-win") || SGN.el).appendChild(pop);
  var pad = pop.querySelector("#sgn-pad"), pc = pad.getContext("2d"), made = null, drawn = false, down = false;
  pc.lineWidth = 5; pc.lineCap = "round"; pc.lineJoin = "round"; pc.strokeStyle = SGN_INK;
  function preview() {
    var cv = document.createElement("canvas"), t = pop.querySelector("#sgn-ini-text").value.trim(), res = null;
    if (mode === "type" && t) {
      cv.width = 800; cv.height = 300; var c = cv.getContext("2d"); c.fillStyle = SGN_INK;
      c.font = "italic 190px 'Snell Roundhand','Brush Script MT','Segoe Script','Lucida Handwriting',cursive"; c.textBaseline = "middle"; c.fillText(t, 20, 160); res = sgnTrim(cv); if (res) res.text = t;
    } else if (mode === "draw" && drawn) res = sgnTrim(pad);
    made = res; var im = pop.querySelector("#sgn-ini-prev"); if (res) { im.src = res.url; im.hidden = false; } else im.hidden = true;
  }
  pop.addEventListener("click", function (e) {
    var b = e.target.closest("[data-m]"); if (!b) return; mode = b.dataset.m;
    [].forEach.call(pop.querySelectorAll("[data-m]"), function (x) { x.classList.toggle("active", x === b); });
    pop.querySelector("#sgn-pm-type").hidden = mode !== "type"; pop.querySelector("#sgn-pm-draw").hidden = mode !== "draw"; preview();
  });
  pop.querySelector("#sgn-ini-text").oninput = preview;
  function pt(e) { var r = pad.getBoundingClientRect(); return [(e.clientX - r.left) * pad.width / r.width, (e.clientY - r.top) * pad.height / r.height]; }
  pad.onpointerdown = function (e) { down = true; try { pad.setPointerCapture(e.pointerId); } catch (x) { /* synthetic pointer */ } var p = pt(e); pc.beginPath(); pc.moveTo(p[0], p[1]); pc.lineTo(p[0] + 0.1, p[1]); pc.stroke(); drawn = true; };
  pad.onpointermove = function (e) { if (!down) return; var p = pt(e); pc.lineTo(p[0], p[1]); pc.stroke(); };
  pad.onpointerup = function () { down = false; preview(); };
  pop.querySelector("#sgn-ini-clear").onclick = function () { pc.clearRect(0, 0, pad.width, pad.height); drawn = false; pop.querySelector("#sgn-ini-text").value = ""; preview(); };
  pop.querySelector("#sgn-ini-cancel").onclick = sgnClosePop;
  pop.querySelector("#sgn-ini-save").onclick = function () { preview(); if (!made) { toast("Type or draw your initials first.", true); return; } sgnSaveInitials(made); sgnClosePop(); toast("Initials saved on this computer."); };
  preview(); var f = pop.querySelector("#sgn-ini-text"); if (f) f.focus();
}
/* Reading the rate con (OCR when it is a scan), keeping where each word sits so a box on the right can light up its spot on the left. */
function sgnRead() {
  var S = SGN; if (!S || S.reading) return Promise.resolve(); S.reading = true;
  return Promise.all(S.pages.map(function (p) { return p.pg.getTextContent(); })).then(function (tcs) {
    var text = tcs.map(function (tc) { return tc.items.map(function (i) { return i.str; }).join(" "); }).join("\n");
    if (text.replace(/\s/g, "").length >= 40) {
      S.words = tcs.map(function (tc, pi) {
        var vp = S.pages[pi].vp1;
        return tc.items.filter(function (i) { return i.str && i.str.trim(); }).map(function (i) { var tx = pdfjsLib.Util.transform(vp.transform, i.transform), h = Math.abs(tx[3]) || i.height; return { str: i.str, x: tx[4], y: tx[5] - h, w: i.width, h: h }; });
      });
      return text;
    }
    S.scanned = true;
    return getOcrWorker().then(function (w) {
      var all = "", chain = Promise.resolve();
      S.pages.slice(0, 3).forEach(function (p, pi) {
        chain = chain.then(function () {
          if (SGN !== S) return;
          var vp = p.pg.getViewport({ scale: 2.5 }), cv = document.createElement("canvas"); cv.width = vp.width; cv.height = vp.height;
          return p.pg.render({ canvasContext: cv.getContext("2d"), viewport: vp }).promise.then(function () { return w.recognize(cv); }).then(function (r) {
            all += "\n" + (r.data.text || "");
            S.words[pi] = (r.data.words || []).filter(function (x) { return x.text && x.text.trim(); }).map(function (x) { return { str: x.text, x: x.bbox.x0 / 2.5, y: x.bbox.y0 / 2.5, w: (x.bbox.x1 - x.bbox.x0) / 2.5, h: (x.bbox.y1 - x.bbox.y0) / 2.5 }; });
          });
        });
      });
      return chain.then(function () { return all; });
    });
  }).then(function (text) {
    if (SGN !== S) return;
    S.thin = String(text || "").replace(/\s/g, "").length < 40;
    S.reading = false; S.readDone = true; sgnShowForm(parseRateCon(text || "", S.name));
  }, function () { if (SGN === S) { S.reading = false; S.readDone = true; sgnShowForm(parseRateCon("", S.name)); } });
}
function sgnReadAsRateCon() {
  var S = SGN; if (!S) return; var side = sgnQ("#sgn-form");
  side.innerHTML = '<p class="note"><span class="spin" style="display:inline-block;vertical-align:-2px;margin-right:6px"></span>Reading it as a rate con…</p>'; S.asRc = true; sgnRead();
}
function sgnShowForm(p) {
  var S = SGN; if (!S) return; S.parsed = p;
  var ex = S.kind === "doc" ? order(S.oid) : afFindExisting(p), side = sgnQ("#sgn-form"); S.existing = ex;
  var note = S.kind === "doc" ? '<p class="note">This is what was read from this rate con. <b>Fill In Blank Boxes</b> puts it on the order; nothing already on the order is changed.</p>' :
    ex ? '<div class="note-bar" style="margin:0 0 10px">This matches order <b>' + esc(ex.rexius_order_no || ex.broker_load_no || "") + "</b>. Only its blank boxes will be filled in; nothing already on it is changed.</div>" :
    '<p class="note">Read from the rate con on the left. Check every box and fix anything (click a box and its spot on the PDF lights up); add your initials and date if needed. Nothing is saved until you create the order.</p>';
  side.innerHTML = note + '<div class="af-review">' + afFormHtml(p) + "</div>";
  S.form = afFormBind(side, p); sgnFooter();
}
function sgnFocus(e) {
  var S = SGN, i = e.target.closest && e.target.closest("[data-afr]"); if (!S || !i) return;
  [].forEach.call(S.el.querySelectorAll(".sgn-hit"), function (h) { h.remove(); });
  var spot = sgnFind(i.value); if (!spot) return;
  var d = document.createElement("div"); d.className = "sgn-hit"; d.style.left = (spot.x - 3) * S.scale + "px"; d.style.top = (spot.y - 3) * S.scale + "px"; d.style.width = (spot.w + 6) * S.scale + "px"; d.style.height = (spot.h + 6) * S.scale + "px";
  var ov = S.el.querySelector('.sgn-ov[data-page="' + spot.page + '"]'); if (!ov) return; ov.appendChild(d); d.scrollIntoView({ block: "center", behavior: "smooth" });
}
function sgnFind(value) {
  var S = SGN, needle = String(value || "").toLowerCase().replace(/[$,\s]/g, "");
  if (needle.length < 3) return null;
  for (var pi = 0; pi < (S.words || []).length; pi++) {
    var ws = S.words[pi] || [];
    for (var a = 0; a < ws.length; a++) {
      var acc = "", first = ws[a].str.toLowerCase().replace(/[$,\s]/g, "").length;
      for (var b = a; b < Math.min(ws.length, a + 8); b++) {
        acc += ws[b].str.toLowerCase().replace(/[$,\s]/g, "");
        var at = acc.indexOf(needle);
        if (at >= 0 && at < first) {                       // the match must start inside the first word, so no stray words come along
          var sel = ws.slice(a, b + 1), x0 = Math.min.apply(null, sel.map(function (q) { return q.x; })), y0 = Math.min.apply(null, sel.map(function (q) { return q.y; })),
            x1 = Math.max.apply(null, sel.map(function (q) { return q.x + q.w; })), y1 = Math.max.apply(null, sel.map(function (q) { return q.y + q.h; }));
          return { page: pi, x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
        }
        if (acc.length > needle.length + 40) break;
      }
    }
  }
  return null;
}
/* Footer: what the buttons are depends on how the window was opened. */
function sgnFooter() {
  var S = SGN; if (!S) return; var box = sgnQ("#sgn-ft-btns"); if (!box) return;
  var keep = '';
  if (S.kind === "intake") {
    box.innerHTML = '<label class="keep"><input type="checkbox" id="sgn-keep" ' + (S.keep ? "checked" : "") + '> Keep the signed copy on the order</label>' +
      '<div class="row"><button class="btn" id="sgn-cancel" type="button">Cancel</button><span style="flex:1"></span><button class="btn pri" id="sgn-go" type="button"' + (S.readDone ? "" : " disabled") + ">" + (S.existing ? "Fill In Order" : "Create Order") + "</button></div>";
    var k = box.querySelector("#sgn-keep"); if (k) k.onchange = function () { S.keep = k.checked; };
    return;
  }
  var rc = !!S.parsed;
  box.innerHTML = '<div class="row"><span style="flex:1"></span>' +
    '<button class="btn' + (rc ? "" : " pri") + '" id="sgn-save" type="button" title="Adds the signed copy to this order\'s documents (the original stays)">Save Copy On Order</button>' +
    (rc ? '<button class="btn pri" id="sgn-fill" type="button">Fill In Blank Boxes</button>' : "") + "</div>";
}
// Intake: hand back the edited boxes and (if wanted) the signed copy; the caller creates the order and attaches the files.
function sgnGo() {
  var S = SGN; if (!S || !S.form || !S.readDone) return;
  var p2 = S.form.collect();
  if (afBagOnlyStop(p2)) return;
  var wantSigned = S.keep && S.stamps.length;
  var finish = function (bytes) { var res = { p: p2, signed: bytes || null, signedName: sgnFileName(), scanned: !!S.thin }; S.done = true; sgnClose(); S.resolve(res); };
  if (!wantSigned) { finish(null); return; }
  (S.signedBytes ? Promise.resolve(S.signedBytes) : sgnBuild()).then(finish, function (err) { toast("Couldn't write the signed PDF: " + err.message, true); });
}
function sgnFill() {
  var S = SGN; if (!S || !S.form) return; var o = order(S.oid); if (!o) { toast("That order is gone.", true); return; }
  var p2 = S.form.collect(), oid = S.oid;
  if (afBagOnlyStop(p2)) return;
  busyStart("Filling in the order…");
  afApply(o, p2).then(reload).then(function () { busyEnd(); sgnClose(); openOrder(oid); toast("Blank boxes filled in from the rate con."); })
    .catch(function (e) { busyEnd(); toast(e.message, true); });
}
function sgnSaveCopy() {
  var S = SGN; if (!S) return;
  if (!S.stamps.length) { toast("Add your initials or a date first.", true); return; }
  var oid = S.oid, d = S.doc, name = sgnFileName();
  (S.signedBytes ? Promise.resolve(S.signedBytes) : sgnBuild()).then(function (bytes) {
    busyStart("Saving the signed copy…");
    return api("document", { order_id: oid, doc_type: d.doc_type, filename: name, b64: b64FromBytes(bytes), extracted_fields: { signed: true, of_name: d.original_filename || "" }, matched_by: "manual" });
  }).then(reload).then(function () { busyEnd(); sgnClose(); openOrder(oid); toast("Signed copy saved on the order."); })
    .catch(function (e) { busyEnd(); toast(e.message || "Couldn't save the signed copy.", true); });
}
/* A document already on an order, opened to read or sign. */
function signDocument(docId) {
  var d = (DB.documents || []).filter(function (x) { return x.id === docId; })[0]; if (!d) return;
  if (!/\.pdf$/i.test(d.original_filename || "")) { toast("Only PDFs can be signed here.", true); return; }
  busyStart("Opening the document…");
  var ready = DOCBLOB[d.storage_path];
  (ready ? fetch(ready) : fetchStoredFile(d.storage_path)).then(function (r) { return r.arrayBuffer(); }).then(function (buf) {
    busyEnd(); return sgnOpen({ kind: "doc", bytes: new Uint8Array(buf), name: d.original_filename, oid: DRAWER_OID || d.order_id, doc: d });
  }).catch(function (e) { busyEnd(); toast("Couldn't open it: " + e.message, true); });
}
/* The file chip on each document: the PDF icon and its title. Drag it onto the desktop or into an email (Chrome and Edge), or click it to view it. The
   file is fetched ahead of time (it has to be on hand the moment a drag starts). */
var DOCBLOB = {};
// One line in an order's Documents list: the file chip (drag it out, or click to view it), then Sign (it is also the viewer; View only for a file that isn't a PDF),
// Show To Driver, Download and Delete. No type label.
function docRowHtml(d) {
  var nm = d.original_filename || "", pdf = /\.pdf$/i.test(nm), real = !!(d.order_id && !d.proto);
  return '<div class="docrow">' + docChipHtml(d) +
    (pdf ? '<button class="btn sm" data-signdoc="' + esc(d.id) + '" type="button" title="Open it in a window to read it, add initials, a date or text, or read it as a rate con">Sign</button>'
      : '<button class="btn sm" data-viewpath="' + esc(d.storage_path) + '" data-viewname="' + esc(nm) + '">View</button>') +
    (real && pdf ? '<label class="tgl" title="' + (docDriverOn(d) ? "Drivers can open this from the load once the schedule is published." : "Let the driver open this from the load on their tab. Publish Schedule sends it.") + '">' +
      '<input type="checkbox" data-docdriver="' + esc(d.id) + '"' + (docDriverOn(d) ? " checked" : "") + '><span class="tgl-ui"></span><span class="tgl-t">Show To Driver</span></label>' : "") +
    '<button class="btn sm" type="button" data-filepath="' + esc(d.storage_path) + '" data-filename="' + esc(nm) + '" data-filemode="download" title="Save a copy of the file">Download</button>' +
    (real ? '<button class="btn del sm" type="button" data-docdel="' + esc(d.id) + '">Delete</button>' : "") + "</div>";
}
// Delete a document from the order: asks first; the file is removed too.
document.addEventListener("click", function (e) {
  var b = e.target.closest && e.target.closest("[data-docdel]"); if (!b) return;
  var id = b.getAttribute("data-docdel"), d = (DB.documents || []).filter(function (x) { return x.id === id; })[0]; if (!d) return;
  confirmModal('Delete "' + (d.original_filename || "this file") + '" from the order? The file is removed and this can\'t be undone.', function () {
    var oid = DRAWER_OID;
    api("document/delete", { id: id }).then(function () { return reload(); }).then(function () {
      if (oid && DRAWER_OID === oid) openOrder(oid);
      toast("Document deleted");
    }).catch(function (err) { toast(err.message, true); });
  }, "Delete Document");
});
document.addEventListener("click", function (e) { var b = e.target.closest && e.target.closest("[data-signdoc]"); if (b) signDocument(b.getAttribute("data-signdoc")); });
// Clicking a document's chip views it: an order's own PDF opens in the sign / edit window, anything else (another file type, a
// driver's scan) in the viewer. It never downloads; that's the Download button.
function docChipOpen(c) {
  var path = c.getAttribute("data-docchip"), name = c.getAttribute("data-filename") || "", id = c.getAttribute("data-docopen");
  var d = id ? (DB.documents || []).filter(function (x) { return x.id === id; })[0] : null;
  if (d && /\.pdf$/i.test(d.original_filename || "")) signDocument(d.id); else openViewer(path, name);
}
document.addEventListener("click", function (e) { var c = e.target.closest && e.target.closest("[data-docchip]"); if (c) { e.preventDefault(); docChipOpen(c); } });
document.addEventListener("keydown", function (e) {
  if (e.key !== "Enter" && e.key !== " ") return;
  var c = e.target.closest && e.target.closest("[data-docchip]"); if (c) { e.preventDefault(); docChipOpen(c); }
});
function docDriverOn(d) { return !!(d && d.extracted_fields && d.extracted_fields.driver_visible === true); }
/* "Show To Driver" is a switch. The flag is kept in the document's own extracted_fields. The order's load chip gets a "Not Published" badge until Publish Schedule
   sends it (the publish counter and the chip repaint at once, without waiting for the next history check). */
function docPaperDirty(oid) { if (!oid) return; PUB.dirty[oid] = Date.now(); pubRefresh(true); pubRepaintChips([oid]); }
document.addEventListener("click", function (e) {
  var b = e.target.closest && e.target.closest("[data-docdriver]"); if (!b) return;
  var id = b.getAttribute("data-docdriver"), d = (DB.documents || []).filter(function (x) { return x.id === id; })[0];
  if (!d || b.disabled) { if (b) e.preventDefault(); return; }
  var ef = Object.assign({}, d.extracted_fields || {}), on = !!b.checked;
  if (on) ef.driver_visible = true; else delete ef.driver_visible;
  b.disabled = true;
  api("document/driver-visible", { id: id, extracted_fields: ef }).then(function () { return reload(); }).then(function () {
    docPaperDirty(d.order_id);
    toast(on ? "Paperwork is on for the driver. Publish Schedule to send it." : "Paperwork is off for the driver. Publish Schedule to update them.");
    histPush(on ? "show document to driver" : "hide document from driver",
      function () { return api("document/driver-visible", { id: id, extracted_fields: d.extracted_fields || {} }).then(reload).then(function () { docPaperDirty(d.order_id); }); },
      function () { return api("document/driver-visible", { id: id, extracted_fields: ef }).then(reload).then(function () { docPaperDirty(d.order_id); }); });
  }).catch(function (err) { b.checked = !on; b.disabled = false; toast(err.message, true); });
});
function docChipHtml(d) {
  var path = d.storage_path, ready = !!DOCBLOB[path], nm = d.original_filename || "(file)";
  // A click opens it here (a PDF in the sign / edit window, anything else in the viewer); Download is its own button.
  return '<span class="pdfchip' + (ready ? "" : " wait") + '" draggable="true" role="button" tabindex="0" data-docchip="' + esc(path) + '" data-docopen="' + esc(d.id || "") + '" data-filename="' + esc(nm) + '" ' +
    'title="Click to view it. Drag it onto your desktop or into an email.">' + icon("pdf") + '<span class="nm">' + esc(nm) + "</span></span>";
}
function docMime(name) { var x = String(name || "").split(".").pop().toLowerCase(); return ({ pdf: "application/pdf", png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", gif: "image/gif", webp: "image/webp", txt: "text/plain", csv: "text/csv" })[x] || "application/octet-stream"; }
function docPrefetch(path) {
  if (DOCBLOB[path]) return Promise.resolve(DOCBLOB[path]);
  if (!path || DOCBLOB[path] === 0) return Promise.resolve(null);
  DOCBLOB[path] = 0;
  return fetchStoredFile(path).then(function (r) { return r.blob(); }).then(function (b) {
    DOCBLOB[path] = URL.createObjectURL(new Blob([b], { type: docMime(path) }));
    [].forEach.call(document.querySelectorAll('[data-docchip]'), function (c) { if (c.getAttribute("data-docchip") === path) c.classList.remove("wait"); });
    return DOCBLOB[path];
  }, function () { delete DOCBLOB[path]; return null; });
}
// The PDF libraries are not part of the page load; they start loading in the background once an order with a PDF is open, so Sign opens at once.
var SGN_WARM = false;
function sgnWarm() {
  if (SGN_WARM) return; SGN_WARM = true;
  setTimeout(function () { loadVendor("pdfjs").then(function () { return loadVendor("pdflib"); }).catch(function () { SGN_WARM = false; }); }, 600);
}
function docPrefetchAll() {
  [].forEach.call(document.querySelectorAll("[data-docchip]"), function (c) { docPrefetch(c.getAttribute("data-docchip")); });
  if (document.querySelector("[data-signdoc]")) sgnWarm();
}
document.addEventListener("dragstart", function (e) {
  var c = e.target.closest && e.target.closest("[data-docchip]"); if (!c) return;
  var path = c.getAttribute("data-docchip"), url = DOCBLOB[path], name = (c.getAttribute("data-filename") || "document.pdf").replace(/:/g, "-");
  if (!url) { e.preventDefault(); docPrefetch(path); toast("Getting the file ready. Try again in a second.", false); return; }
  e.dataTransfer.effectAllowed = "copy";
  e.dataTransfer.setData("DownloadURL", docMime(name) + ":" + name + ":" + url);
  e.dataTransfer.setData("text/plain", name);
}, false);
document.addEventListener("pointerenter", function (e) { var c = e.target.closest && e.target.closest("[data-docchip]"); if (c) docPrefetch(c.getAttribute("data-docchip")); }, true);
function ingestRateCon(file) {
  var b64 = null, bytes = null;
  return file.arrayBuffer().then(function (buf) {
    bytes = new Uint8Array(buf); b64 = b64FromBytes(bytes);
    // The PDF opens beside the boxes (reading it, with OCR for a scan, happens inside the window); nothing is created until Create Order.
    return sgnOpen({ kind: "intake", bytes: bytes, name: file.name });
  }).then(function (res) {
    if (!res) return null;                              // cancelled: nothing was created
    var p2 = res.p;
    busyStart("Saving order…");
    return ingestParsed(p2, file.name).then(function (r) {
      return api("document", {
        order_id: r.o.id, doc_type: "rate_con", filename: file.name, b64: b64,
        extracted_fields: p2, matched_by: res.scanned ? "filename" : "document_text"
      }).then(function () {
        if (!res.signed) return null;
        return api("document", { order_id: r.o.id, doc_type: "rate_con", filename: res.signedName, b64: b64FromBytes(res.signed),
          extracted_fields: { signed: true, of_name: file.name }, matched_by: "manual" });
      }).then(function () { return { o: r.o, p: p2, n: r.n, scanned: res.scanned, signed: !!res.signed }; });
    });
  }).then(function (r) {
    if (!r) { busyEnd(); return; }
    return reload().then(function () {
      busyEnd();
      openOrder(r.o.id);
      if (r.o._match && r.o._match !== "created") {
        toast("Filled in order " + (r.o.rexius_order_no || r.o.broker_load_no || "") + " — rate con attached" + (r.signed ? " with your signed copy." : "."));
      } else {
        toast(r.scanned ? "Order created. The scan had little text, so check the boxes." : "Order created from the rate con" + (r.signed ? ", signed copy attached." : "."));
      }
    });
  }).catch(function (e) { busyEnd(); toast("Rate con failed: " + e.message, true); });
}
/* A spinner with a label in the header while something slow runs, so a long read never looks like it silently failed. */
function busyStart(label) {
  var b = $("#busy");
  if (!b) { var r = $(".hdr-right"); if (!r) return; b = document.createElement("span"); b.id = "busy"; b.className = "busy"; r.insertBefore(b, r.firstChild); }
  b.innerHTML = '<span class="spin" aria-hidden="true"></span><span class="busy-t">' + esc(label) + "</span>";
  b.setAttribute("role", "status"); b.style.display = "";
}
function busyEnd() { var b = $("#busy"); if (b) b.style.display = "none"; }
// Create (or match) the order for a parsed rate con / pasted load info, then fill what it can.
function ingestParsed(p, filename) {
  return api("order/ingest", {
    kind: "external", broker_name: p.broker, broker_load_no: p.load_no,
    rexius_order_no: p.solomon, po_number: p.po, filename: filename || ""
  }).then(function (o) { return afApply(o, p).then(function (r) { r.o._match = o._match; return r; }); });
}

