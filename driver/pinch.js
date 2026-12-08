/* Two-finger zoom on the drivers' page (Current Week and a driver's tab). No buttons: pinch to zoom in or out, the
   spot between your fingers stays put, and two fingers also pan. The size is remembered on that device.
   It is done here rather than by the browser because the company app's built-in browser can't pinch-zoom pages.
   The size is the CSS variable --pinch on <body>; driver.css applies it to the schedule (zoom: var(--pinch)), so a
   redraw keeps it. The bag plant TV does not load this file (it has its own zoom). */
(function () {
  "use strict";
  var KEY = "dept12-drv-pinch", MIN = 0.5, MAX = 2.5;
  var Z = 1;
  try { Z = Math.min(MAX, Math.max(MIN, Number(localStorage.getItem(KEY)) || 1)); } catch (e) {}
  function apply(z) { Z = z; document.body.style.setProperty("--pinch", String(Math.round(z * 1000) / 1000)); }
  apply(Z);

  var P = null;   // the pinch in progress
  function dist(t) { var dx = t[0].clientX - t[1].clientX, dy = t[0].clientY - t[1].clientY; return Math.sqrt(dx * dx + dy * dy) || 1; }
  function mid(t) { return { x: (t[0].clientX + t[1].clientX) / 2, y: (t[0].clientY + t[1].clientY) / 2 }; }
  function scroller(el) { return el && el.closest ? el.closest("#main .grid-wrap, #main .drv-scroll") : null; }

  document.addEventListener("touchstart", function (e) {
    if (e.touches.length !== 2) return;
    var sc = scroller(e.target); if (!sc) return;
    P = { sc: sc, d0: dist(e.touches), z0: Z, last: mid(e.touches) };
  }, { passive: true });

  document.addEventListener("touchmove", function (e) {
    if (!P || e.touches.length !== 2) return;
    e.preventDefault();   // our zoom, not the browser's
    var sc = P.sc; if (!sc.isConnected) { P = null; return; }
    var z = Math.min(MAX, Math.max(MIN, P.z0 * dist(e.touches) / P.d0)), m = mid(e.touches);
    var r = sc.getBoundingClientRect(), mx = P.last.x - r.left, my = P.last.y - r.top;
    // the content point under the fingers before this step, in unzoomed units
    var cx = (sc.scrollLeft + mx) / Z, cy = (sc.scrollTop + my) / Z;
    apply(z);
    // keep that point under the fingers (and follow a two-finger pan)
    sc.scrollLeft = cx * z - (m.x - r.left);
    sc.scrollTop = cy * z - (m.y - r.top);
    P.last = m;
  }, { passive: false });

  function end(e) {
    if (!P || (e.touches && e.touches.length >= 2)) return;
    P = null;
    try { localStorage.setItem(KEY, String(Z)); } catch (err) {}
  }
  document.addEventListener("touchend", end, { passive: true });
  document.addEventListener("touchcancel", end, { passive: true });
  // iPhone / iPad Safari: stop its own page zoom while ours is running on the schedule
  document.addEventListener("gesturestart", function (e) { if (scroller(e.target)) e.preventDefault(); });
})();
