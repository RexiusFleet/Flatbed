/* ═══ 04f-shop ═══ DVIR & Shop ═══ */
/* ── DVIR & Shop (2026-12-08) ─────────────────────────────────────────────────────────────────────────────
   rexius-tools (the DVIR and shop system, its own Supabase project) shown inside the app: its Defect Report
   (Manager Portal), the shop's Work Orders, Inspections (Viewer), Vehicle History and Preventive Maintenance,
   each in a frame. They sit in #shop-host beside #main, not in it,
   because #main is redrawn on every save and live update and a frame that is redrawn loads again.
   Their server is only contacted while you are looking at one of their pages: only the tab on screen has a frame,
   and it is removed (the page stops, timers and all) when you switch tabs, leave DVIR & Shop, or the dashboard is
   hidden (another browser tab, the phone locked or another app). Coming back loads it fresh. Their Work Orders
   page reloads its data every 30 seconds and every page renews its sign-in, so a kept page would keep calling.
   The pages are on the same site as this app (rexiusfleet.github.io), so signing in there once keeps you signed in
   here and in their own tab. Nothing here reads or changes their data; it is their pages, as they are. */
var SHOP_BASE = "https://rexiusfleet.github.io/rexius-tools/";
var SHOP_TABS = [
  { k: "defects", t: "Defects", file: "rexius-fleet-manager.html", title: "Defect Report (rexius-tools Manager Portal)" },
  { k: "wo", t: "Work Orders", file: "rexius-work-orders.html", title: "Shop Work Orders (rexius-tools)" },
  { k: "insp", t: "Inspections", file: "rexius-viewer.html", title: "Inspections (rexius-tools Viewer)" },
  { k: "hist", t: "Vehicle History", file: "rexius-vehicle-history.html", title: "Vehicle History (rexius-tools)" },
  { k: "pm", t: "Maintenance", file: "rexius-pm.html", title: "Preventive Maintenance (rexius-tools)" }
];
var SHOP_TAB = shopTab(localStorage.getItem("shopTab")).k;
function shopTab(k) { return SHOP_TABS.filter(function (t) { return t.k === k; })[0] || SHOP_TABS[0]; }
function shopShow(on) {
  var host = $("#shop-host"); if (!host) return;
  document.body.classList.toggle("shop-on", !!on);
  host.hidden = !on;
  if (!on || document.hidden) { shopUnload(); return; }
  var tab = shopTab(SHOP_TAB);
  if (!host.firstChild) host.innerHTML = '<div class="shop-bar"></div><div class="shop-frames"></div>';
  var seg = '<span class="rpt-seg" role="group" aria-label="Show">' + SHOP_TABS.map(function (t) {
    return '<button type="button" class="' + (t.k === tab.k ? "on" : "") + '" data-shoptab="' + t.k + '" aria-pressed="' + (t.k === tab.k) + '">' + esc(t.t) + "</button>"; }).join("") + "</span>";
  host.querySelector(".shop-bar").innerHTML = toolbarHtml("DVIR & Shop", {
    className: "orders-toolbar shop-toolbar", context: seg,
    secondary: '<button class="btn sm" type="button" data-shopreload title="Load this page again">Reload</button>',
    primary: '<a class="btn pri sm" href="' + SHOP_BASE + tab.file + '" target="_blank" rel="noopener" title="Open ' + esc(tab.t) + ' in its own tab">Open in New Tab</a>'
  });
  var frames = host.querySelector(".shop-frames");
  var fr = frames.querySelector('iframe[data-shop="' + tab.k + '"]');
  if (!fr) {
    fr = document.createElement("iframe");
    fr.setAttribute("data-shop", tab.k);
    fr.title = tab.title;
    fr.src = SHOP_BASE + tab.file;
    frames.appendChild(fr);
  }
  [].slice.call(frames.children).forEach(function (f) { if (f !== fr) shopDrop(f); });   // only the page on screen runs
}
// Stop a page for good: blank it first (so its timers and requests end at once), then take it out of the page.
function shopDrop(f) { try { f.src = "about:blank"; } catch (e) {} if (f.parentNode) f.parentNode.removeChild(f); }
function shopUnload() { [].slice.call(document.querySelectorAll("#shop-host iframe")).forEach(shopDrop); }
document.addEventListener("visibilitychange", function () {
  if (document.hidden) shopUnload();
  else if (document.body.classList.contains("shop-on")) shopShow(true);
});
window.addEventListener("pagehide", shopUnload);
document.addEventListener("click", function (e) {
  var b = e.target.closest && e.target.closest("[data-shoptab],[data-shopreload]"); if (!b) return;
  if (b.hasAttribute("data-shopreload")) {
    var fr = document.querySelector('#shop-host iframe[data-shop="' + SHOP_TAB + '"]');
    if (fr) fr.src = fr.src;
    return;
  }
  SHOP_TAB = b.getAttribute("data-shoptab");
  localStorage.setItem("shopTab", SHOP_TAB);
  shopShow(true);
});
