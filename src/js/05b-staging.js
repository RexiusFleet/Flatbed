/* ═══ 05b-staging ═══ */
/* ── Picking several staged loads and the Staging right-click menus ───────────────────────────────────────
   Drag on an empty part of the rail (or hold Shift and drag from anywhere in it) to draw a box over loads; Cmd / Ctrl-click
   adds or removes one, Shift-click picks everything between two. Right-click any picked load for the menu that acts on all
   of them. A plain drag of a load still moves that one load. Escape or a click elsewhere lets go. */
var RAILSEL = [], RAILSEL_AT = null, RAILBOX = null, RAILBOX_ATE = false;
function railChips() { return [].slice.call(document.querySelectorAll('#rail .chip[data-from="STAGE"][data-oid]')); }
function railSelPaint() {
  railChips().forEach(function (c) {
    var on = RAILSEL.indexOf(c.dataset.oid) >= 0;
    c.classList.toggle("railsel", on);
    if (c.parentNode.classList.contains("rail-held")) c.parentNode.classList.toggle("railsel-in", on);
  });
}
function railSelSet(ids) { RAILSEL = ids; railSelPaint(); }
/* After every redraw: only loads you can still see stay picked (not one filtered out, folded away or scheduled meanwhile). */
function railSelKeep() {
  if (!RAILSEL.length) return;
  var seen = {}; railChips().forEach(function (c) { seen[c.dataset.oid] = 1; });
  railSelSet(RAILSEL.filter(function (id) { return seen[id]; }));
}
document.addEventListener("pointerdown", function (e) {
  if (!e.target.closest || e.target.closest("#ctxmenu,#modal")) return;
  var rail = e.target.closest("#rail");
  if (!rail) { if (RAILSEL.length) railSelSet([]); return; }
  if (e.button !== 0 || e.pointerType === "touch") return;
  var chip = e.target.closest(".chip"), add = e.shiftKey || e.metaKey || e.ctrlKey;
  if (chip && !e.shiftKey) return;                                    // a load: click opens it, dragging moves it
  var r = rail.getBoundingClientRect();
  if (e.clientX > r.left + rail.clientWidth) return;                  // the scroll bar
  RAILBOX = { rail: rail, x0: e.clientX, y0: e.clientY, s0: rail.scrollTop, x: e.clientX, y: e.clientY, base: add ? RAILSEL.slice() : [], chip: chip, moved: false, box: null };
  RAILBOX.timer = setInterval(function () { if (RAILBOX && RAILBOX.moved && edgeAutoScroll(rail, RAILBOX.x, RAILBOX.y)) railBoxDraw(); }, 16);
  if (!add) railSelSet([]);
});
function railBoxDraw() {
  var b = RAILBOX, r = b.rail.getBoundingClientRect(), ay = b.y0 + (b.s0 - b.rail.scrollTop);
  var L = Math.min(b.x0, b.x), R = Math.max(b.x0, b.x), T = Math.min(ay, b.y), B = Math.max(ay, b.y);
  var vL = Math.max(L, r.left), vT = Math.max(T, r.top);
  if (!b.box) { b.box = document.createElement("div"); b.box.className = "marquee"; document.body.appendChild(b.box); }
  b.box.style.cssText = "left:" + vL + "px;top:" + vT + "px;width:" + Math.max(0, Math.min(R, r.right) - vL) + "px;height:" + Math.max(0, Math.min(B, r.bottom) - vT) + "px";
  var hit = railChips().filter(function (c) { var q = c.getBoundingClientRect(); return q.left < R && q.right > L && q.top < B && q.bottom > T; }).map(function (c) { return c.dataset.oid; });
  railSelSet(b.base.concat(hit.filter(function (id) { return b.base.indexOf(id) < 0; })));
}
document.addEventListener("pointermove", function (e) {
  if (!RAILBOX) return;
  RAILBOX.x = e.clientX; RAILBOX.y = e.clientY;
  if (!RAILBOX.moved && Math.abs(e.clientX - RAILBOX.x0) + Math.abs(e.clientY - RAILBOX.y0) < 5) return;
  RAILBOX.moved = true; e.preventDefault();
  railBoxDraw();
});
function railBoxEnd() {
  if (!RAILBOX) return;
  clearInterval(RAILBOX.timer); if (RAILBOX.box) RAILBOX.box.remove();
  if (RAILBOX.moved) { RAILBOX_ATE = true; setTimeout(function () { RAILBOX_ATE = false; }, 0); }   // the click that ends a drag opens or folds nothing
  RAILBOX = null;
}
document.addEventListener("pointerup", railBoxEnd);
document.addEventListener("pointercancel", railBoxEnd);
window.addEventListener("blur", railBoxEnd);
// Shift-drag from a load draws the box instead of picking the load up; and no text gets selected under the box.
document.addEventListener("dragstart", function (e) { if (RAILBOX) { e.preventDefault(); e.stopImmediatePropagation(); LIVE.drag = false; } }, true);
document.addEventListener("selectstart", function (e) { if (RAILBOX) e.preventDefault(); });
document.addEventListener("click", function (e) {
  if (!e.target.closest || !e.target.closest("#rail")) return;
  if (RAILBOX_ATE) { e.preventDefault(); e.stopImmediatePropagation(); return; }
  var c = e.target.closest('.chip[data-from="STAGE"]'); if (!c) return;
  var id = c.dataset.oid;
  if (!e.shiftKey && !e.metaKey && !e.ctrlKey) { RAILSEL_AT = id; railSelSet([]); return; }   // a plain click opens the load, as always
  e.preventDefault(); e.stopImmediatePropagation();
  var ids = railChips().map(function (x) { return x.dataset.oid; }), a = ids.indexOf(RAILSEL_AT), b = ids.indexOf(id);
  if (e.shiftKey && a >= 0) railSelSet(ids.slice(Math.min(a, b), Math.max(a, b) + 1));
  else { RAILSEL_AT = id; railSelSet(RAILSEL.indexOf(id) >= 0 ? RAILSEL.filter(function (x) { return x !== id; }) : RAILSEL.concat([id])); }
}, true);
document.addEventListener("keydown", function (e) {
  if (e.key === "Escape" && RAILSEL.length && !DRAWER_OID && !document.querySelector("#ctxmenu,#modal.on")) railSelSet([]);
});

/* Hold on or off for one load or several, in one undo step. Shown at once, saved behind it; one that can't be saved goes back. */
function stageHoldMany(ids, on, quiet) {
  var todo = ids.filter(function (id) { var o = order(id); return o && stageOnHold(o) !== on; });
  if (!todo.length) return Promise.resolve();
  var failed = [], why = "";
  var saves = todo.map(function (id) {
    var o = order(id), was = o.autofill, cur = Object.assign({}, was || {});
    if (on) cur._hold = true; else delete cur._hold;
    o.autofill = Object.keys(cur).length ? cur : null;
    return api("order/update", { id: id, autofill: o.autofill }).catch(function (e) { var now = order(id); if (now) now.autofill = was; failed.push(id); why = e.message; });
  });
  renderRail();
  return Promise.all(saves).then(function () {
    if (failed.length) { renderRail(); if (quiet) throw new Error(why); toast(why, true); }
    var ok = todo.filter(function (id) { return failed.indexOf(id) < 0; });
    if (ok.length && !quiet) histPush((on ? "put on hold" : "take off hold") + (ok.length > 1 ? " (" + ok.length + ")" : ""),
      function () { return stageHoldMany(ok, !on, true); }, function () { return stageHoldMany(ok, on, true); });
  });
}
function stageRemoveMany(ids) {
  var held = ids.filter(function (id) { return stageOnHold(order(id)); });
  var out = function () { STAGED = STAGED.filter(function (id) { return ids.indexOf(id) < 0; }); renderRail(); };
  out();
  histPush("remove from Staging" + (ids.length > 1 ? " (" + ids.length + ")" : ""), function () {
    held.forEach(function (id) { var o = order(id); if (o) o.autofill = Object.assign({}, o.autofill || {}, { _hold: true }); });   // goes back on hold with the same save
    STAGED = STAGED.concat(ids.filter(function (id) { return order(id) && STAGED.indexOf(id) < 0; })); renderRail();
  }, out);
}
/* The right-click menu for one load, several picked ones, or a group's label. */
function railMenu(e) {
  var chip = e.target.closest('#rail [data-from="STAGE"][data-oid]');
  if (chip) {
    var so = order(chip.dataset.oid); if (!so) return false;
    var sid = so.id, many = RAILSEL.length > 1 && RAILSEL.indexOf(sid) >= 0;
    if (!many) railSelSet([sid]);                                     // shows which load the menu is for
    openMenu(e.clientX, e.clientY, many ? railManyItems(RAILSEL.slice()) : railOneItems(so));
    return true;
  }
  var grp = e.target.closest("#rail .rail-div[data-railgrp]");
  if (grp) {
    var name = grp.dataset.railgrp, ids = [];
    for (var n = grp.nextElementSibling; n && !n.matches(".rail-div"); n = n.nextElementSibling) { var c = n.matches(".chip") ? n : n.querySelector(".chip"); if (c) ids.push(c.dataset.oid); }
    if (!ids.length) return false;                                    // folded: open it first
    var held = name === "On Hold", w = ids.length === 1 ? "1 order" : "all " + ids.length;
    openMenu(e.clientX, e.clientY, [
      { label: "Select " + w, run: function () { railSelSet(ids); } },
      { label: held ? "Take " + w + " off hold" : "Put " + w + " on hold", run: function () { stageHoldMany(ids, !held); } }
    ]);
    return true;
  }
  return false;
}
function railOneItems(so) {
  var sid = so.id, held = stageOnHold(so), items = [
    { label: "Open order", run: function () { openOrder(sid); } },
    { label: "Copy order", run: function () { copyOrderRun(sid); } },
    { label: held ? "Take off hold" : "Put on hold", run: function () { stageHoldMany([sid], !held); } },
    { label: "Remove from Staging", run: function () { stageRemoveMany([sid]); } }
  ];
  if (canCancelOrder(so)) items.push({ label: "Cancel order", danger: true, run: function () {
    confirmModal("Cancel " + (so.rexius_order_no || so.broker_load_no || buildChip(so).title || "this order") + "? It stays on file, comes off Staging and every report, and can be restored later.", function () {
      api("order/cancel", { id: sid, cancelled: true }).then(function () { STAGED = STAGED.filter(function (x) { return x !== sid; }); return reload(); })
        .then(function () { toast("Order cancelled. It stays on file."); }).catch(function (err) { toast(err.message, true); });
    }, "Cancel Order", false, "Never Mind");
  } });
  if (canDeleteOrder(so)) items.push({ label: "Delete order…", danger: true, run: function () { delOrderModal(sid); } });
  return items;
}
function railManyItems(ids) {
  var n = ids.length, held = ids.filter(function (id) { return stageOnHold(order(id)); }), free = ids.filter(function (id) { return held.indexOf(id) < 0; });
  var items = [];
  if (free.length) items.push({ label: "Put " + free.length + " on hold", run: function () { stageHoldMany(free, true); } });
  if (held.length) items.push({ label: "Take " + held.length + " off hold", run: function () { stageHoldMany(held, false); } });
  items.push({ label: "Remove " + n + " from Staging", run: function () { stageRemoveMany(ids); } });
  if (ids.some(function (id) { return canCancelOrder(order(id)); })) items.push({ label: "Cancel " + n + " orders…", danger: true, run: function () { ordersCancelAsk(ids); } });
  if (ids.some(function (id) { return canDeleteOrder(order(id)); })) items.push({ label: "Delete " + n + " orders…", danger: true, run: function () { ordersDeleteAsk(ids); } });
  return items;
}
