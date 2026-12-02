/* Driver page: tap a load on Current Week to see that load's full card in a pop-up (read only): the same card the driver
   of that truck sees on their own tab: pick and drop with addresses, appointments, the dispatch note, the order numbers and
   the Store Map. Close with Close, Escape, or a tap outside. When you may open that driver's tab too, a button does it.
   driver.js hands over the card (init), so nothing here knows how loads are drawn. */
(function () {
  var C = null;
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function close() {
    var el = document.querySelector(".lpop"); if (!el) return;
    el.classList.remove("on"); setTimeout(function () { if (el.parentNode) el.parentNode.removeChild(el); }, 160);
    document.body.style.overflow = "";
  }
  function open(key) {
    if (!C) return;
    var c = C.card(key); if (!c) return;
    close();
    var el = document.createElement("div");
    el.className = "lpop"; el.setAttribute("role", "dialog"); el.setAttribute("aria-label", "Load for " + c.driver);
    el.innerHTML = '<div class="lpop-card"><div class="lpop-top"><div class="lpop-title"><b>' + esc(c.driver) + "</b><span>" + esc(c.when) + (c.truck ? " · Truck " + esc(c.truck) : "") + "</span></div>" +
      '<button class="btn" type="button" data-lpop-close>Close</button></div>' +
      '<div class="lpop-body">' + c.html + "</div>" +
      (c.canOpen ? '<div class="lpop-ft"><button class="btn" type="button" data-lpop-tab="' + esc(c.truck) + '">Open ' + esc(c.driver) + "’s Tab</button></div>" : "") +
      "</div>";
    document.body.appendChild(el);
    document.body.style.overflow = "hidden";
    requestAnimationFrame(function () { el.classList.add("on"); });
  }
  document.addEventListener("click", function (e) {
    var t = e.target.closest && e.target.closest("[data-popkey]");
    if (t) { e.preventDefault(); open(t.getAttribute("data-popkey")); return; }
    if (e.target.closest && e.target.closest("[data-lpop-close]")) { close(); return; }
    var tb = e.target.closest && e.target.closest("[data-lpop-tab]");
    if (tb) { var tab = tb.getAttribute("data-lpop-tab"); close(); if (C && C.openTab) C.openTab(tab); return; }
    if (e.target.classList && e.target.classList.contains("lpop")) close();       // the dimmed area around the card
  });
  document.addEventListener("keydown", function (e) {
    if (!document.querySelector(".lpop")) {
      var k = e.target.closest && e.target.closest("[data-popkey]");                // a focused load: Enter / Space opens it
      if (k && (e.key === "Enter" || e.key === " ")) { e.preventDefault(); open(k.getAttribute("data-popkey")); }
      return;
    }
    if (e.key === "Escape" && !document.querySelector(".smap")) { e.preventDefault(); close(); }
  });
  window.Dept12LoadPop = { init: function (c) { C = c; }, close: close };
})();
