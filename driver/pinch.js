/* Two-finger zoom on the drivers' page (Current Week and a driver's tab). No buttons: pinch to zoom in or out, the
   spot between your fingers stays put, and two fingers also pan. The size is remembered on that device.
   It is done here rather than by the browser because the company app's built-in browser can't pinch-zoom pages.
   The size is the CSS variable --pinch on <body>; driver.css applies it to the schedule (zoom: var(--pinch)), so a
   redraw keeps it. The bag plant TV does not load this file (it has its own zoom).
   The load window (tap a load on Current Week, loadpop.js) pinches the same way with its own size, --lpop-pinch. */
(function () {
  "use strict";
  var MIN = 0.5, MAX = 2.5;
  // Two zoom sizes: the schedule's and the load window's, each remembered on this device.
  var ZONES = {
    page: { key: "dept12-drv-pinch", prop: "--pinch", min: MIN, z: 1 },
    pop: { key: "dept12-lpop-pinch", prop: "--lpop-pinch", min: 1, z: 1 }
  };
  Object.keys(ZONES).forEach(function (k) {
    var zn = ZONES[k];
    try { zn.z = Math.min(MAX, Math.max(zn.min, Number(localStorage.getItem(zn.key)) || 1)); } catch (e) {}
    apply(zn, zn.z);
  });
  function apply(zn, z) { zn.z = z; document.body.style.setProperty(zn.prop, String(Math.round(z * 1000) / 1000)); }

  var P = null;   // the pinch in progress
  function dist(t) { var dx = t[0].clientX - t[1].clientX, dy = t[0].clientY - t[1].clientY; return Math.sqrt(dx * dx + dy * dy) || 1; }
  function mid(t) { return { x: (t[0].clientX + t[1].clientX) / 2, y: (t[0].clientY + t[1].clientY) / 2 }; }
  function scroller(el) { return el && el.closest ? el.closest(".lpop-body, #main .grid-wrap, #main .drv-scroll") : null; }
  function zoneOf(sc) { return sc.classList.contains("lpop-body") ? ZONES.pop : ZONES.page; }

  document.addEventListener("touchstart", function (e) {
    if (e.touches.length !== 2) return;
    var sc = scroller(e.target); if (!sc) return;
    var zn = zoneOf(sc);
    P = { sc: sc, zn: zn, d0: dist(e.touches), z0: zn.z, last: mid(e.touches) };
  }, { passive: true });

  document.addEventListener("touchmove", function (e) {
    if (!P || e.touches.length !== 2) return;
    e.preventDefault();   // our zoom, not the browser's
    var sc = P.sc; if (!sc.isConnected) { P = null; return; }
    var zn = P.zn, Z = zn.z;
    var z = Math.min(MAX, Math.max(zn.min, P.z0 * dist(e.touches) / P.d0)), m = mid(e.touches);
    var r = sc.getBoundingClientRect(), mx = P.last.x - r.left, my = P.last.y - r.top;
    // the content point under the fingers before this step, in unzoomed units
    var cx = (sc.scrollLeft + mx) / Z, cy = (sc.scrollTop + my) / Z;
    apply(zn, z);
    // keep that point under the fingers (and follow a two-finger pan)
    sc.scrollLeft = cx * z - (m.x - r.left);
    sc.scrollTop = cy * z - (m.y - r.top);
    P.last = m;
  }, { passive: false });

  function end(e) {
    if (!P || (e.touches && e.touches.length >= 2)) return;
    var zn = P.zn; P = null;
    try { localStorage.setItem(zn.key, String(zn.z)); } catch (err) {}
  }
  document.addEventListener("touchend", end, { passive: true });
  document.addEventListener("touchcancel", end, { passive: true });
  // iPhone / iPad Safari: stop its own page zoom while ours is running on the schedule or the load window
  document.addEventListener("gesturestart", function (e) { if (scroller(e.target)) e.preventDefault(); });
})();
