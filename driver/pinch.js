/* Two-finger zoom on the drivers' page (Current Week and a driver's tab). No buttons: pinch to zoom in or out, the
   spot between your fingers stays put, and two fingers also pan. The size is remembered on that device.
   It is done here rather than by the browser because the company app's built-in browser can't pinch-zoom pages.
   The size is the CSS variable --pinch on <body>; driver.css applies it to the schedule (zoom: var(--pinch)), so a
   redraw keeps it. The bag plant TV does not load this file (it has its own zoom).
   The load window (tap a load on Current Week, loadpop.js) pinches the same way with its own size, --lpop-pinch. */
(function () {
  "use strict";
  var MIN = 0.5, MAX = 2.5;
  var SPEED = 0.5;   // 1 = zoom exactly with the fingers; lower is slower and smoother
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
  function apply(zn, z) { zn.z = z; document.body.style.setProperty(zn.prop, String(Math.round(z * 1000) / 1000)); textCheck(zn); }

  /* On iPhones (Safari's engine, and the company app built on it) CSS zoom grew the boxes but not the text: the page's font
     sizes come from shared size settings (--fs-label...), and that engine doesn't zoom those. So the first time the page is
     zoomed, a hidden sample of text is measured inside the zoomed area and outside it. If the text didn't grow, <body> gets
     .pinch-text and driver.css scales the font sizes by the zoom itself. Browsers that already zoom text are left alone.
     (2026-12-10) */
  var TEXT_OK = null;   // null: not known yet; true: the browser zooms text; false: we scale it
  function textCheck(zn) {
    if (TEXT_OK !== null || Math.abs(zn.z - 1) < 0.15) return;
    var host = zn === ZONES.pop ? document.querySelector(".lpop-body > *") : document.querySelector("#main .grid-wrap > table.grid td, #main .drv-scroll > .drv-pad");
    if (!host) return;
    var mk = function () { var p = document.createElement("span"); p.style.cssText = "position:absolute;left:-9999px;top:0;visibility:hidden;white-space:nowrap;line-height:1;font-size:var(--fs-label)"; p.textContent = "MMMMMMMMMM"; return p; };
    var a = mk(), b = mk(); host.appendChild(a); document.body.appendChild(b);
    var inW = a.getBoundingClientRect().width, outW = b.getBoundingClientRect().width;
    a.remove(); b.remove();
    if (!inW || !outW) return;
    TEXT_OK = inW / outW > 1 + (zn.z - 1) * 0.5 || (zn.z < 1 && inW / outW < 1 - (1 - zn.z) * 0.5);
    if (!TEXT_OK) document.body.classList.add("pinch-text");
  }

  // a size remembered from before: check once the schedule is drawn, so the text is right from the start
  [800, 2500].forEach(function (ms) { setTimeout(function () { textCheck(ZONES.page); }, ms); });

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

  var FRAME = null;   // the latest finger position, drawn once per screen frame so a burst of touch events can't make it skip
  document.addEventListener("touchmove", function (e) {
    if (!P || e.touches.length !== 2) return;
    e.preventDefault();   // our zoom, not the browser's
    var t = [{ clientX: e.touches[0].clientX, clientY: e.touches[0].clientY }, { clientX: e.touches[1].clientX, clientY: e.touches[1].clientY }];
    var first = !FRAME; FRAME = t;
    if (first) requestAnimationFrame(function () { var f = FRAME; FRAME = null; if (P && f) step(f); });
  }, { passive: false });

  function step(touches) {
    var e = { touches: touches };
    var sc = P.sc; if (!sc.isConnected) { P = null; return; }
    var zn = P.zn, Z = zn.z;
    // Gradual (2026-12-10): the zoom grows with the square root of the finger spread, so spreading your fingers to twice as far
    // apart zooms about 1.4x instead of 2x. It felt like it jumped far in at the old 1:1 rate.
    var z = Math.min(MAX, Math.max(zn.min, P.z0 * Math.pow(dist(e.touches) / P.d0, SPEED))), m = mid(e.touches);
    var r = sc.getBoundingClientRect(), mx = P.last.x - r.left, my = P.last.y - r.top;
    // the content point under the fingers before this step, in unzoomed units
    var cx = (sc.scrollLeft + mx) / Z, cy = (sc.scrollTop + my) / Z;
    apply(zn, z);
    // keep that point under the fingers (and follow a two-finger pan)
    sc.scrollLeft = cx * z - (m.x - r.left);
    sc.scrollTop = cy * z - (m.y - r.top);
    P.last = m;
  }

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
