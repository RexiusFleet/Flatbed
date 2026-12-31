/* ═══ 12-touch-boot ═══ */
/* ── Touch drag (D61) — hold-and-drag a chip like the Google Sheets app.
   A short long-press starts the drag (a quick swipe scrolls instead); a floating
   ghost follows the finger; drop onto an empty cell or the staging rail. Reuses
   the same drop actions as mouse DnD. */
var TOUCHDRAG = null;
document.addEventListener("touchstart", function (e) {
  if (e.touches.length !== 1) return;
  var chip = e.target.closest("[draggable=true][data-half],[draggable=true][data-oid]");  // broadened D137, see 11-toolbar.js dragstart; a Load / Deliver half too
  if (!chip) return;
  var t = e.touches[0];
  TOUCHDRAG = { oid: chip.dataset.oid, from: chip.dataset.half || chip.dataset.from, half: !!chip.dataset.half, chip: chip,
    x0: t.clientX, y0: t.clientY, started: false, target: null, clone: null, timer: null };
  TOUCHDRAG.timer = setTimeout(function () {
    if (TOUCHDRAG) startTouchDrag(TOUCHDRAG.x0, TOUCHDRAG.y0);
  }, 200);
}, { passive: true });
function startTouchDrag(x, y) {
  var chip = TOUCHDRAG.chip, r = chip.getBoundingClientRect();
  TOUCHDRAG.started = true;
  DRAG = TOUCHDRAG.half ? { kind: "half", from: TOUCHDRAG.from } : { kind: "load", oid: TOUCHDRAG.oid, from: TOUCHDRAG.from };
  chip.classList.add("dragging");
  var clone = chip.cloneNode(true);
  clone.className += " touch-ghost";
  clone.style.width = r.width + "px";
  TOUCHDRAG.offX = Math.min(r.width / 2, x - r.left); TOUCHDRAG.offY = y - r.top;
  clone.style.left = (x - TOUCHDRAG.offX) + "px"; clone.style.top = (y - TOUCHDRAG.offY) + "px";
  document.body.appendChild(clone); TOUCHDRAG.clone = clone;
  if (MOBILE_RAIL_OPEN) {   // phone: out of Staging onto the board, which is under the panel
    setMobileRail(false);
    if (HOLD) { clearTimeout(HOLD.timer); HOLD = null; }   // a load lifted out of Staging is a drag, never a held-still right-click
  }
  if (navigator.vibrate) try { navigator.vibrate(12); } catch (err) {}
}
document.addEventListener("touchmove", function (e) {
  if (!TOUCHDRAG) return;
  var t = e.touches[0];
  if (!TOUCHDRAG.started) {
    if (Math.abs(t.clientX - TOUCHDRAG.x0) > 8 || Math.abs(t.clientY - TOUCHDRAG.y0) > 8) {
      clearTimeout(TOUCHDRAG.timer); TOUCHDRAG = null;  // it's a scroll
    }
    return;
  }
  e.preventDefault();  // block scroll while dragging
  TOUCHDRAG.clone.style.left = (t.clientX - TOUCHDRAG.offX) + "px";
  TOUCHDRAG.clone.style.top = (t.clientY - TOUCHDRAG.offY) + "px";
  TOUCHDRAG.clone.style.display = "none";
  var el = document.elementFromPoint(t.clientX, t.clientY);
  TOUCHDRAG.clone.style.display = "";
  $$(".over").forEach(function (n) { n.classList.remove("over"); });
  var td = el && el.closest("[data-key]:not([data-field])");  // broadened D137, see 11-toolbar.js dragover
  var rail = el && el.closest("#rail,#rail-fab");
  // A text-only cell (no real load, D250) is a valid drop target too.
  if (TOUCHDRAG.half) {   // a half lands on a free cell only, never on Staging
    if (td && halfCanLand(TOUCHDRAG.from, td.dataset.key)) { td.classList.add("over"); TOUCHDRAG.target = { td: td }; } else TOUCHDRAG.target = null;
    return;
  }
  if (td && !cellHasLoad(td.dataset.key)) { td.classList.add("over"); TOUCHDRAG.target = { td: td }; }
  else if (rail && TOUCHDRAG.from !== "STAGE") { rail.classList.add("over"); TOUCHDRAG.target = { rail: 1 }; }
  else TOUCHDRAG.target = null;
}, { passive: false });
document.addEventListener("touchend", function (e) {
  if (!TOUCHDRAG) return;
  clearTimeout(TOUCHDRAG.timer);
  if (TOUCHDRAG.started) {
    e.preventDefault();  // suppress the synthetic click so the drawer doesn't open
    if (TOUCHDRAG.clone) TOUCHDRAG.clone.remove();
    TOUCHDRAG.chip.classList.remove("dragging");
    $$(".over").forEach(function (n) { n.classList.remove("over"); });
    var tgt = TOUCHDRAG.target;
    if (TOUCHDRAG.half) { if (tgt && tgt.td) moveHalf(TOUCHDRAG.from, tgt.td.dataset.key); }
    else if (tgt && tgt.td) dropLoadOnCell(TOUCHDRAG.oid, TOUCHDRAG.from, tgt.td);
    else if (tgt && tgt.rail && TOUCHDRAG.from && TOUCHDRAG.from !== "STAGE") dropLoadOnRail(TOUCHDRAG.oid, TOUCHDRAG.from);
    DRAG = null;
  }
  TOUCHDRAG = null;
}, { passive: false });
// The system took the touch away (a call, a gesture, a notification): clear the dragged copy without dropping anything.
document.addEventListener("touchcancel", function () {
  if (!TOUCHDRAG) return;
  clearTimeout(TOUCHDRAG.timer);
  if (TOUCHDRAG.started) {
    if (TOUCHDRAG.clone) TOUCHDRAG.clone.remove();
    TOUCHDRAG.chip.classList.remove("dragging");
    $$(".over").forEach(function (n) { n.classList.remove("over"); });
    DRAG = null;
  }
  TOUCHDRAG = null;
});
/* Press and hold = right-click (2026-12-08). iPhones and iPads never send a
   contextmenu event, so every right-click menu was out of reach on touch.
   Holding a finger still for HOLD_MS sends one at that spot, so each menu
   opens exactly as it does for a mouse. On a load chip the hold has already
   started a drag (200ms); if the finger hasn't moved by then, the drag is put
   down untouched and the menu opens instead (hold and move = drag, hold still
   = menu). Android sends its own contextmenu on a long press; then this one
   stands down. Fields keep the phone's own text selection. */
var HOLD_MS = 550, HOLD = null;
document.addEventListener("contextmenu", function (e) {
  if (!HOLD || !e.isTrusted) return;
  if (HOLD.cell) { e.preventDefault(); e.stopImmediatePropagation(); return; }   // Android's own comes too early on a cell (hold, then drag, picks a block): ours opens a moment later
  HOLD.native = true;
}, true);
document.addEventListener("touchstart", function (e) {
  if (HOLD) clearTimeout(HOLD.timer);
  HOLD = null;
  if (e.touches.length !== 1) return;
  var tg = e.target;
  if (!tg.closest || tg.closest("input,textarea,select,[contenteditable=true],#ctxmenu,#modal.on,#viewer.on,.sgn-win")) return;
  var t = e.touches[0];
  var cell = !!(TSEL && TSEL.td);                          // a grid cell: a little longer, so there is time to start dragging a block (10-select.js)
  HOLD = { x: t.clientX, y: t.clientY, tg: tg, fired: false, native: false, cell: cell, timer: null };
  HOLD.timer = setTimeout(function () {
    var h = HOLD; if (!h || h.native) return;
    if (TOUCHDRAG && TOUCHDRAG.started) {   // a still chip: put the drag down, nothing dropped
      if (TOUCHDRAG.clone) TOUCHDRAG.clone.remove();
      TOUCHDRAG.chip.classList.remove("dragging");
      $$(".over").forEach(function (n) { n.classList.remove("over"); });
      DRAG = null; TOUCHDRAG = null;
    }
    var ev = new MouseEvent("contextmenu", { bubbles: true, cancelable: true, clientX: h.x, clientY: h.y, button: 2, buttons: 2 });
    h.fired = !h.tg.dispatchEvent(ev);   // true only when a menu took it
    if (h.fired) touchSelEnd();
    if (h.fired && navigator.vibrate) try { navigator.vibrate(10); } catch (err) {}
  }, cell ? TOUCH_MENU_MS : HOLD_MS);
}, { passive: true });
document.addEventListener("touchmove", function (e) {
  if (!HOLD || HOLD.fired) return;
  var t = e.touches[0];
  if (Math.abs(t.clientX - HOLD.x) > 8 || Math.abs(t.clientY - HOLD.y) > 8) { clearTimeout(HOLD.timer); HOLD = null; }
}, { passive: true });
document.addEventListener("touchend", function (e) {
  if (!HOLD) return;
  clearTimeout(HOLD.timer);
  if (HOLD.fired) e.preventDefault();   // no tap after the menu opens (it would open the order or close the menu)
  HOLD = null;
}, { passive: false });
document.addEventListener("touchcancel", function () { if (HOLD) clearTimeout(HOLD.timer); HOLD = null; });

/* Phone Staging (2026-12-08). On the narrow layout the Staging rail slides in
   from the right: the Staging button (bottom right, with the count) or a swipe
   in from the right edge opens it; its ">" button, a tap outside, a swipe right
   or Escape closes it. Dragging a load out of it closes it so the board shows;
   dropping a load on the Staging button stages it. */
var MOBILE_RAIL_OPEN = false, RAIL_TOGGLE_APPLY = null;
function railAvailable() { var b = $("#bodywrap"); return !!b && !b.classList.contains("norail") && !document.body.classList.contains("pre-auth"); }
function setMobileRail(open) {
  MOBILE_RAIL_OPEN = !!open && mobileNavMode() && railAvailable();
  if (MOBILE_RAIL_OPEN && MOBILE_NAV_OPEN) closeMobileNav();
  document.body.classList.toggle("mobile-rail-open", MOBILE_RAIL_OPEN);
  var fab = $("#rail-fab"); if (fab) fab.setAttribute("aria-expanded", String(MOBILE_RAIL_OPEN));
}
document.addEventListener("click", function (e) {
  if (e.target.closest("#rail-fab")) setMobileRail(true);
  else if (e.target.closest("#rail-scrim")) setMobileRail(false);
  else if (MOBILE_RAIL_OPEN && e.target.closest("#navtoggle")) setMobileRail(false);  // the menu takes the screen instead
});
if (MOBILE_NAV_QUERY) {
  var railModeChanged = function () { setMobileRail(false); if (RAIL_TOGGLE_APPLY) RAIL_TOGGLE_APPLY(); };
  if (MOBILE_NAV_QUERY.addEventListener) MOBILE_NAV_QUERY.addEventListener("change", railModeChanged);
  else if (MOBILE_NAV_QUERY.addListener) MOBILE_NAV_QUERY.addListener(railModeChanged);
}

/* Phone swipes (2026-12-08). On the narrow layout: swipe right from the left
   edge opens the menu, swipe left on the open menu closes it, and swipe right
   on the full-width order side window closes it. The panel follows the finger
   and snaps open or shut on release. A swipe that starts in a field, or inside
   something that can still scroll sideways that way, is left to the page. */
var SWIPE = null;
function swipeScrollsX(el, stop, dir) {
  for (var e = el; e && e !== stop; e = e.parentElement) {
    if (e.scrollWidth > e.clientWidth + 1 && /(auto|scroll)/.test(getComputedStyle(e).overflowX)) {
      if (dir > 0 ? e.scrollLeft > 0 : e.scrollLeft + e.clientWidth < e.scrollWidth - 1) return true;
    }
  }
  return false;
}
document.addEventListener("touchstart", function (e) {
  SWIPE = null;
  if (e.touches.length !== 1 || !mobileNavMode()) return;
  if (document.querySelector("#modal.on,#viewer.on,.sgn-win")) return;
  var t = e.touches[0], tg = e.target, drawer = $("#drawer"), kind = null, panel = null;
  if (tg.closest("input,textarea,select,[contenteditable=true]")) return;
  if (drawer && drawer.classList.contains("on")) {
    if (drawer.contains(tg) && drawer.getBoundingClientRect().left <= 1 && !swipeScrollsX(tg, drawer, 1)) { kind = "drawer"; panel = drawer; }
  } else if (MOBILE_NAV_OPEN) {
    if (tg.closest("#sidenav,#nav-scrim")) { kind = "nav-close"; panel = $("#sidenav"); }
  } else if (MOBILE_RAIL_OPEN) {
    if (tg.closest("#rail-wrap,#rail-scrim") && !swipeScrollsX(tg, $("#rail-wrap"), 1)) { kind = "rail-close"; panel = $("#rail-wrap"); }
  } else if (t.clientX <= 20 && t.clientY > 52) { kind = "nav-open"; panel = $("#sidenav"); }
  else if (t.clientX >= innerWidth - 20 && t.clientY > 52 && railAvailable()) { kind = "rail-open"; panel = $("#rail-wrap"); }
  if (kind) SWIPE = { kind: kind, panel: panel, x0: t.clientX, y0: t.clientY, t0: Date.now(), dx: 0, live: false };
}, { passive: true });
document.addEventListener("touchmove", function (e) {
  if (!SWIPE || (TOUCHDRAG && TOUCHDRAG.started)) return;
  var t = e.touches[0], dx = t.clientX - SWIPE.x0, dy = t.clientY - SWIPE.y0;
  if (!SWIPE.live) {
    if (Math.abs(dy) > 12 && Math.abs(dy) > Math.abs(dx)) { SWIPE = null; return; }  // a scroll
    if (Math.abs(dx) < 12) return;
    var wantLeft = SWIPE.kind === "nav-close" || SWIPE.kind === "rail-open";
    if (wantLeft ? dx > 0 : dx < 0) { SWIPE = null; return; }
    SWIPE.live = true; SWIPE.panel.style.transition = "none";
  }
  e.preventDefault();
  var w = SWIPE.panel.getBoundingClientRect().width;
  SWIPE.dx = dx;
  if (SWIPE.kind === "drawer" || SWIPE.kind === "rail-close") SWIPE.panel.style.transform = "translateX(" + Math.max(0, dx) + "px)";
  else if (SWIPE.kind === "rail-open") SWIPE.panel.style.transform = "translateX(" + (w + Math.max(dx, -w)) + "px)";
  else if (SWIPE.kind === "nav-close") SWIPE.panel.style.transform = "translateX(" + Math.min(0, dx) + "px)";
  else SWIPE.panel.style.transform = "translateX(" + (Math.min(dx, w) - w) + "px)";
}, { passive: false });
function endSwipe(cancelled) {
  var s = SWIPE; SWIPE = null;
  if (!s || !s.live) return;
  var w = s.panel.getBoundingClientRect().width || 1, fast = Math.abs(s.dx) > 40 && Date.now() - s.t0 < 300;
  var go = !cancelled && (fast || Math.abs(s.dx) > w * 0.35);
  s.panel.style.transition = ""; s.panel.style.transform = "";
  if (!go) return;
  if (s.kind === "drawer") {
    if (document.activeElement && s.panel.contains(document.activeElement)) document.activeElement.blur();  // save what was being typed
    closeDrawer();
  } else if (s.kind === "nav-close") closeMobileNav();
  else if (s.kind === "rail-close") setMobileRail(false);
  else if (s.kind === "rail-open") setMobileRail(true);
  else { MOBILE_NAV_OPEN = true; renderSideNav(); }
}
document.addEventListener("touchend", function () { endSwipe(false); });
document.addEventListener("touchcancel", function () { endSwipe(true); });
/* D208: Escape closes the mobile navigation drawer without affecting the
   desktop rail's persisted collapsed/expanded preference. */
document.addEventListener("keydown", function (e) {
  if (e.key === "Escape" && mobileNavMode() && MOBILE_NAV_OPEN) closeMobileNav();
  else if (e.key === "Escape" && MOBILE_RAIL_OPEN && !$("#drawer.on")) setMobileRail(false);
});
document.addEventListener("click", function (e) {
  var z = e.target.closest("#rc-drop,#batch-drop,#dw-drop,#loose-drop");
  if (!z) return;
  if (z.id === "rc-drop") newExternalModal();
  else if (z.id === "batch-drop") $("#file-batch").click();
  else if (z.id === "loose-drop") $("#file-loose").click();
  else $("#file-doc").click();
});

/* Resizable staging rail (D44) — drag its left edge; width persists. */
(function () {
  var saved = parseInt(localStorage.getItem("railW"), 10);
  if (saved) document.documentElement.style.setProperty("--rail-w", Math.max(120, Math.min(1280, saved)) + "px");
  var h = $("#rail-resize"), dragging = false;
  h.addEventListener("mousedown", function (e) { dragging = true; h.classList.add("dragging");
    document.body.style.userSelect = "none"; e.preventDefault(); });
  document.addEventListener("mousemove", function (e) {
    if (!dragging) return;
    // up to 1280 wide (twice the old limit), always leaving 400px for the menu and the board on a smaller screen
    var w = Math.max(120, Math.min(1280, Math.max(640, window.innerWidth - 400), window.innerWidth - e.clientX));
    document.documentElement.style.setProperty("--rail-w", w + "px");
  });
  document.addEventListener("mouseup", function () {
    if (!dragging) return; dragging = false; h.classList.remove("dragging"); document.body.style.userSelect = "";
    localStorage.setItem("railW", parseInt(getComputedStyle(document.documentElement).getPropertyValue("--rail-w"), 10) || 276);
  });
})();

/* Resizable sidebar nav (D201) — drag its right edge; width persists
   separately for the expanded and collapsed states (a collapsed icon rail
   and an expanded labeled list want very different widths), mirroring the
   Staging rail's own --rail-w pattern (D44) above. Nate: "make it slightly
   wider so that in collapse mode it fits the text or let me drag it to
   whatever width i want" — collapsed defaults wider than a bare icon strip
   (96px, not 64px) specifically so a wrapped label like "Internal Freight"
   in the accordion has room to breathe. D205's plain 16px cycle glyphs let
   users drag the icon rail as far left as 44px without clipping the controls.
   applyNavWidth() is called on boot and again from toggleSideNav()
   (01-core.js) so switching states immediately shows that state's own
   saved width instead of carrying over the other state's. */
var NAV_W_EXP = Math.max(160, Math.min(360, parseInt(localStorage.getItem("navW"), 10) || 200));
var NAV_W_COL = Math.max(44, Math.min(200, parseInt(localStorage.getItem("navCW"), 10) || 96));
function applyNavWidth() {
  document.body.style.setProperty("--nav-w", (NAV_COLLAPSED ? NAV_W_COL : NAV_W_EXP) + "px");
}
(function () {
  applyNavWidth();
  var h = $("#sidenav-resize"), dragging = false;
  h.addEventListener("mousedown", function (e) { dragging = true; h.classList.add("dragging");
    document.body.style.userSelect = "none"; e.preventDefault(); });
  document.addEventListener("mousemove", function (e) {
    if (!dragging) return;
    var min = NAV_COLLAPSED ? 44 : 160, max = NAV_COLLAPSED ? 200 : 360;
    var w = Math.max(min, Math.min(max, e.clientX));
    if (NAV_COLLAPSED) NAV_W_COL = w; else NAV_W_EXP = w;
    document.body.style.setProperty("--nav-w", w + "px");
  });
  document.addEventListener("mouseup", function () {
    if (!dragging) return; dragging = false; h.classList.remove("dragging"); document.body.style.userSelect = "";
    localStorage.setItem(NAV_COLLAPSED ? "navCW" : "navW", NAV_COLLAPSED ? NAV_W_COL : NAV_W_EXP);
  });
})();

/* Collapsible staging rail (D199) — a dedicated header icon, left of the
   "Staging" label (Nate rejected D197's header button and D198's arrow-
   in-the-resize-handle in turn; this is the third, settled design: "a <>
   icon or something that lives on the staging area at the top to the
   left of 'staging' header"). Independent of the resize width above —
   collapsing never touches --rail-w, so whatever width was saved is
   exactly what comes back on expand.
   D201 replaced the static "<>" glyph with a single directional arrow,
   app-wide rule (Nate: "it should be > or < depending on the nav state...
   whichever direction the toggle takes the nav is the one that should be
   displayed"). The rail sits on the right edge, so collapsing shrinks it
   rightward (">" — collapse moves that way) and expanding grows it back
   out to the left ("<" — expand moves that way). D205 removes the button
   box: this is now the same small plain-glyph treatment as the nav cycler. */
(function () {
  var collapsed = localStorage.getItem("railCollapsed") === "1";
  var btn = $("#rail-toggle");
  function apply() {
    $("#bodywrap").classList.toggle("rail-collapsed", collapsed);
    var shut = collapsed && !mobileNavMode();  // on phones the button only closes the slide-in panel
    btn.title = shut ? "Show staging" : "Hide staging";
    btn.setAttribute("aria-label", btn.title);
    btn.textContent = shut ? "<" : ">";
  }
  apply();
  RAIL_TOGGLE_APPLY = apply;
  btn.addEventListener("click", function () {
    if (mobileNavMode()) { setMobileRail(false); return; }
    collapsed = !collapsed;
    document.body.classList.add("shell-animating");
    clearTimeout(btn._motionTimer);
    btn._motionTimer = setTimeout(function () { document.body.classList.remove("shell-animating"); }, 260);
    localStorage.setItem("railCollapsed", collapsed ? "1" : "0");
    apply();
  });
})();

/* ── Boot ────────────────────────────────────────────────────────────────── */
function bootDashboard() {
  document.body.classList.remove("pre-auth");  // undo renderLoginGate()'s hide; render() sets the real rail state
  return dashboardAuth.initialize().then(function (authState) {
    if (authState && authState.redirecting) return null;
    var user = dashboardAuth.user();
    if (user) {
      var meta = user.user_metadata || {};
      profileName = meta.full_name || meta.name || user.email || profileName;
      renderProfile();
    }
    if (LOCAL_AUTH.enabled && LOCAL_AUTH.user) {
      profileName = LOCAL_AUTH.user.username;
      renderProfile();
    }
    return reload();
  }).then(function (loaded) {
    if (loaded === null) return;
    DRIVER_VIEW = DB.trucks.length ? DB.trucks[0].id : null;
    setTimeout(function () { if (SUB === "sched") jumpTo(TODAY); }, 80);
  }).catch(function (e) {
    $("#conn").textContent = "offline";
    $("#main").innerHTML = '<div class="empty"><b>Cannot reach the server.</b><br>' + esc(e.message) +
      "<br><br>Check the Supabase URL/key in <span class=\"kbd\">config.js</span> and your connection.</div>";
  });
}
// A gate in front of the normal boot (D125) — only ever shows when the
// server's local-auth flag is on and no session cookie is present yet.
// Off (the default), localAuthCheck() reports {enabled:false} and this is a
// no-op straight into the existing boot path.
localAuthCheck().then(function (la) {
  if (la.enabled && !la.user) { renderLoginGate(); return; }
  return bootDashboard();
});
