/* Bag plant page, for the break room TV: "Fit All On Screen". Right-click the zoom buttons for the check box; it is remembered in that
   browser. While it is on, the whole posted schedule is on the screen with no scrolling: rows are only as tall as what is in them, and
   the text is as large as the screen allows. It works itself out again after every new schedule and every change of screen size.
   Its look: body.bp-fit at the end of driver/driver.css. */
(function () {
  var KEY = "dept12-bp-fit", on = false, done = null, menu = null;
  try { on = localStorage.getItem(KEY) === "1"; } catch (e) { /* storage is off: it starts unchecked */ }

  function parts() {
    var wrap = document.querySelector("#main .grid-wrap"), table = wrap && wrap.querySelector("table.grid");
    return table ? { wrap: wrap, table: table, cols: table.querySelectorAll("thead th.trkcol").length } : null;
  }
  function fit() {
    var p = parts(); document.body.classList.toggle("bp-fit", on);
    if (!p || !on || !p.cols || !p.wrap.clientHeight) return;
    done = p.table;
    var date = p.table.querySelector("th.corner"), W = p.wrap.clientWidth, H = p.wrap.clientHeight;
    var dateW = parseFloat(getComputedStyle(date).width) || 108;
    p.table.style.height = ""; p.table.classList.add("bp-measure");   // (the AM / PM labels keep their old heights until the rows settle: left out)
    // The size to try: columns share the width, then see whether every row fits the height.
    function fits(z) {
      p.table.style.zoom = z;
      p.wrap.style.setProperty("--col-w", Math.floor((W / z - dateW - 1) / p.cols * 100) / 100 + "px");
      return W / z - dateW > p.cols * 60 && p.wrap.scrollHeight <= H && p.wrap.scrollWidth <= W;
    }
    var lo = 0.25, hi = 4;
    for (var i = 0; i < 14; i++) { var mid = (lo + hi) / 2; if (fits(mid)) lo = mid; else hi = mid; }
    lo = Math.floor(lo * 200) / 200; fits(lo);
    // What is left over is shared between the rows.
    var h = Math.floor(H / lo);
    for (var j = 0; j < 6; j++) { p.table.style.height = h - j + "px"; if (p.wrap.scrollHeight <= H) break; }
    if (j === 6) p.table.style.height = "";
    p.table.classList.remove("bp-measure");
    var lbl = document.querySelector(".tv-zoom .lbl"); if (lbl) lbl.textContent = Math.round(lo * 100) + "%";
  }
  function set(v) {
    on = v; try { localStorage.setItem(KEY, on ? "1" : "0"); } catch (e) { /* not remembered on this screen */ }
    if (on) fit(); else { document.body.classList.remove("bp-fit"); done = null; }
    window.dispatchEvent(new Event("resize"));                   // the page draws itself again at its usual zoom, or fitted
  }
  function close() { if (menu) { menu.remove(); menu = null; } }

  document.addEventListener("contextmenu", function (e) {
    if (!e.target.closest || !e.target.closest(".tv-zoom")) return;
    e.preventDefault(); close();
    menu = document.createElement("div"); menu.className = "ctxmenu bp-fitmenu";
    menu.innerHTML = '<label><input type="checkbox"' + (on ? " checked" : "") + "> Fit All On Screen</label>";
    document.body.appendChild(menu);
    menu.style.left = Math.max(8, Math.min(e.clientX, window.innerWidth - menu.offsetWidth - 8)) + "px";
    menu.style.top = Math.max(8, Math.min(e.clientY, window.innerHeight - menu.offsetHeight - 8)) + "px";
    var box = menu.querySelector("input"); box.focus();
    box.addEventListener("change", function () { set(box.checked); setTimeout(close, 250); });
  });
  document.addEventListener("pointerdown", function (e) { if (menu && !menu.contains(e.target)) close(); }, true);
  document.addEventListener("keydown", function (e) { if (e.key === "Escape") close(); });
  // While it is on, the - and + buttons do nothing, so nobody knocks the TV off it.
  window.addEventListener("click", function (e) {
    if (on && e.target.closest && e.target.closest("[data-zoom]")) { e.preventDefault(); e.stopPropagation(); }
  }, true);

  // Every time the page draws the schedule again (a publish, a new day, a screen size change), before it is shown.
  new MutationObserver(function () { var p = parts(); if (on && p && p.table !== done) fit(); })
    .observe(document.getElementById("main"), { childList: true, subtree: true });
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(function () { if (on) fit(); });
  window.addEventListener("load", function () { if (on) fit(); });
})();
