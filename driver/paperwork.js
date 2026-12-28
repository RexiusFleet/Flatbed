/* Flatbed Schedule — paperwork viewer and signature.
 *
 *   Dept12Paper.open({ title, getBytes() -> Promise<ArrayBuffer>, onDone(pdfBlob, pageCount) -> Promise,
 *                      saveKey, notesHeader })
 *
 * A PDF the office marked "Show To Driver" opens full screen. Sign turns the pen on: draw with a finger
 * or pencil on any page. Send Signed Copy stamps the drawing onto the PDF (vendor/pdf-lib) and hands the
 * new PDF to onDone, which uploads it the same way a scan goes. Nothing is changed on the original file.
 * pdf.js (to draw the pages) and pdf-lib (to stamp them) are not loaded with the page: they load when a
 * paper is first opened.
 *
 * Notes: typed notes go on a page added at the end of the copy (headed with notesHeader: driver, truck, order, time).
 * saveKey: after a copy is sent, the drawing and the notes are kept on this device under that key, so opening the same
 * paper again shows them; the driver can change them and send a new copy.
 */
(function () {
"use strict";

var BASE = new URL("../vendor/", document.currentScript.src).href;
var LOADING = {};
function loadScript(name) {
  if (LOADING[name]) return LOADING[name];
  return (LOADING[name] = new Promise(function (res, rej) {
    var s = document.createElement("script");
    s.src = BASE + name;
    s.onload = function () { res(); };
    s.onerror = function () { delete LOADING[name]; s.remove(); rej(new Error("Couldn't load " + name)); };
    document.head.appendChild(s);
  }));
}
function loadPdfJs() {
  return loadScript("pdf.min.js").then(function () {
    window.pdfjsLib.GlobalWorkerOptions.workerSrc = BASE + "pdf.worker.min.js";
  });
}
function loadPdfLib() { return window.PDFLib ? Promise.resolve() : loadScript("pdf-lib.min.js"); }

var INK = "#0b1d5c";
var PEN = 0.003;          // pen width as a fraction of the page's width, so the drawing is the same size on the screen and in the PDF
function esc(s) {
  return String(s == null ? "" : s).replace(/[&<>"]/g, function (c) {
    return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c];
  });
}

/* A point on the page as it is shown (u across, v down, both 0 to 1) → a point in the PDF's own space,
   for a page turned 0, 90, 180 or 270 degrees and a crop box that may not start at 0,0. */
function toPdf(u, v, box, rot) {
  var w = box.width, h = box.height, x, y;
  if (rot === 90) { x = v * w; y = u * h; }
  else if (rot === 180) { x = (1 - u) * w; y = v * h; }
  else if (rot === 270) { x = (1 - v) * w; y = (1 - u) * h; }
  else { x = u * w; y = (1 - v) * h; }
  return { x: box.x + x, y: box.y + y };
}

function open(opts) {
  if (document.querySelector(".paper")) return;
  var el = document.createElement("div");
  el.className = "paper"; el.setAttribute("role", "dialog"); el.setAttribute("aria-label", "Paperwork");
  // One slim bar: Close, the title (and page count when there is room), Notes, Sign, Send. Undo / Clear sit in a small strip at
  // the bottom that shows only while Sign is on; messages show as a line at the bottom, so the bar never grows.
  el.innerHTML =
    '<div class="paper-top"><button class="btn sm" data-pp="close" type="button">Close</button>' +
    '<div class="paper-title"><b>' + esc(opts.title || "Paperwork") + '</b><span data-pp="count"></span></div>' +
    '<div class="paper-tools"><a class="btn sm" data-pp="raw" target="_blank" rel="noopener" hidden>Open File</a>' +
    '<button class="btn sm" data-pp="notes" type="button" disabled>Notes</button>' +
    '<button class="btn sm" data-pp="sign" type="button" aria-pressed="false" disabled>Sign</button>' +
    '<button class="btn sm pri" data-pp="send" type="button" disabled><span class="pp-long">Send Signed Copy</span><span class="pp-short">Send</span></button></div></div>' +
    '<div class="paper-body" data-pp="body"></div>' +
    '<div class="paper-pen" data-pp="penbar" hidden><span>Draw with a finger or pencil</span>' +
    '<button class="btn sm" data-pp="undo" type="button" disabled>Undo</button>' +
    '<button class="btn sm" data-pp="clear" type="button" disabled>Clear</button>' +
    '<button class="btn sm pri" data-pp="sign" type="button">Done</button></div>' +
    '<div class="paper-msg" data-pp="status" role="status" aria-live="polite">Loading…</div>';
  document.body.appendChild(el);
  document.body.style.overflow = "hidden";

  var $ = function (sel) { return el.querySelector(sel); };
  var statusEl = $('[data-pp="status"]'), body = $('[data-pp="body"]'), countEl = $('[data-pp="count"]'), penBar = $('[data-pp="penbar"]');
  var bSign = $('.paper-tools [data-pp="sign"]'), bUndo = $('[data-pp="undo"]'), bClear = $('[data-pp="clear"]'), bSend = $('[data-pp="send"]');
  var pages = [], hist = [], bytes = null, busy = false, pen = false, dead = false, notesEl = null, notesCard = null;
  var fitW = 0, Z = 1, gen = 0;   // page width that fits the screen, the pinch zoom (1 = fit), the current drawing pass
  var saved = null;
  try { saved = opts.saveKey ? JSON.parse(localStorage.getItem(opts.saveKey) || "null") : null; } catch (e) { saved = null; }
  if (opts.readOnly) {      // a scan: view only, no pen
    ["sign", "undo", "clear", "notes", "send"].forEach(function (k) { [].forEach.call(el.querySelectorAll('[data-pp="' + k + '"]'), function (b) { b.hidden = true; }); });
  }
  if (saved) bSend.innerHTML = '<span class="pp-long">Send New Copy</span><span class="pp-short">Send</span>';

  // A message at the bottom of the screen (nothing when there is nothing to say).
  function say(t) { statusEl.textContent = t || ""; statusEl.hidden = !t; }
  function strokeCount() { return hist.length; }
  function drawn() { return pages.some(function (pg) { return pg.strokes.length; }); }
  function notesText() { return notesEl ? notesEl.value.trim() : ""; }
  function changed() { return drawn() || !!notesText(); }
  function sync() {
    bUndo.disabled = bClear.disabled = busy || !strokeCount();
    bSend.disabled = busy || !changed();
    bSign.disabled = busy || !pages.length;
    $('[data-pp="notes"]').disabled = busy || !pages.length;
    countEl.textContent = pages.length ? pages.length + " page" + (pages.length > 1 ? "s" : "") : "";
    if (opts.readOnly) { say(""); return; }
    bSign.classList.toggle("active", pen); bSign.setAttribute("aria-pressed", String(pen));
    body.classList.toggle("pen", pen);
    penBar.hidden = !pen;
    say(busy ? "Sending…" : pen ? "" : saved && saved.at ? "You sent a copy " + saved.at + ". Change it and send again; the office gets the new copy." : "");
  }
  function paint(pg) {
    var c = pg.over, ctx = c.getContext("2d"), cw = c.width, ch = c.height;
    ctx.clearRect(0, 0, cw, ch);
    ctx.strokeStyle = INK; ctx.fillStyle = INK; ctx.lineCap = "round"; ctx.lineJoin = "round";
    ctx.lineWidth = Math.max(1.6 * Math.max(1, cw / Math.max(1, pg.wrap ? pg.wrap.clientWidth : cw)), PEN * cw);
    pg.strokes.forEach(function (st) {
      if (st.length === 1) { ctx.beginPath(); ctx.arc(st[0].u * cw, st[0].v * ch, ctx.lineWidth / 2, 0, 6.2832); ctx.fill(); return; }
      ctx.beginPath(); ctx.moveTo(st[0].u * cw, st[0].v * ch);
      for (var i = 1; i < st.length; i++) ctx.lineTo(st[i].u * cw, st[i].v * ch);
      ctx.stroke();
    });
  }
  function bindPen(pg) {
    var cur = null;
    var pt = function (e) {
      var r = pg.over.getBoundingClientRect();
      return { u: Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)), v: Math.min(1, Math.max(0, (e.clientY - r.top) / r.height)) };
    };
    pg.over.addEventListener("pointerdown", function (e) {
      if (!pen || busy) return;
      e.preventDefault(); pg.over.setPointerCapture(e.pointerId);
      cur = [pt(e)]; pg.strokes.push(cur); hist.push(pg); paint(pg); sync();
    });
    pg.over.addEventListener("pointermove", function (e) {
      if (!cur) return;
      e.preventDefault(); cur.push(pt(e)); paint(pg);
    });
    var end = function () { cur = null; };
    pg.over.addEventListener("pointerup", end); pg.over.addEventListener("pointercancel", end);
  }

  /* Pages fit the screen's width (pinch to zoom in, up to 4x) and are drawn sharp for that size; turning the phone or a pinch
     draws them again. The drawing is kept as points on the page (0 to 1), so it stays in place at any size. */
  function pageWidth() { return Math.round(fitW * Z); }
  function sizePages() {
    var w = pageWidth();
    pages.forEach(function (pg) { pg.wrap.style.width = w + "px"; pg.wrap.style.height = Math.round(w * pg.ratio) + "px"; });
    if (notesCard) notesCard.style.width = fitW + "px";
  }
  function drawPages() {
    var my = ++gen, w = pageWidth(), dpr = Math.min(2, window.devicePixelRatio || 1);
    return pages.reduce(function (chain, pg) {
      return chain.then(function () {
        if (dead || my !== gen) return;
        var scale = w / pg.base.width * dpr, px = pg.base.width * scale * pg.base.height * scale;
        if (px > 16e6) scale *= Math.sqrt(16e6 / px);            // keep each page's picture a size a phone can hold
        var vp = pg.page.getViewport({ scale: scale }), cw = Math.round(vp.width), ch = Math.round(vp.height);
        if (pg.task) { try { pg.task.cancel(); } catch (e) { /* done already */ } }
        var tmp = document.createElement("canvas"); tmp.width = cw; tmp.height = ch;   // drawn off screen, then swapped in: no blank flash
        pg.task = pg.page.render({ canvasContext: tmp.getContext("2d"), viewport: vp });
        return pg.task.promise.then(function () {
          if (dead || my !== gen) return;
          pg.cv.width = cw; pg.cv.height = ch; pg.cv.getContext("2d").drawImage(tmp, 0, 0);
          if (pg.over.width !== cw || pg.over.height !== ch) { pg.over.width = cw; pg.over.height = ch; paint(pg); }
        }, function () { /* replaced by a newer pass */ });
      });
    }, Promise.resolve());
  }
  function render(doc) {
    fitW = Math.min(960, Math.max(260, body.clientWidth - 24));
    var chain = Promise.resolve();
    for (var n = 1; n <= doc.numPages; n++) (function (n) {
      chain = chain.then(function () { return doc.getPage(n); }).then(function (page) {
        if (dead) return;
        var base = page.getViewport({ scale: 1 });
        var wrap = document.createElement("div"); wrap.className = "paper-page";
        var cv = document.createElement("canvas"), over = document.createElement("canvas");
        cv.style.width = over.style.width = "100%"; cv.style.height = over.style.height = "100%";
        over.className = "paper-over"; over.setAttribute("aria-label", "Signature layer for page " + n);
        wrap.appendChild(cv); wrap.appendChild(over); body.appendChild(wrap);
        var pg = { page: page, base: base, ratio: base.height / base.width, wrap: wrap, cv: cv, over: over, strokes: [], dpr: 1, index: n - 1 };
        pages.push(pg); bindPen(pg);
      });
    })(n);
    return chain.then(function () {
      if (dead) return;
      sizePages();
      var drawn1 = drawPages();
      if (opts.readOnly) return drawn1;
      // The typed notes: a card after the last page, sent as the copy's last page.
      var card = notesCard = document.createElement("div"); card.className = "paper-notes"; card.style.width = fitW + "px";
      card.innerHTML = '<div class="paper-notes-hd"><b>Notes</b><span>Typed notes are added as the last page of the copy you send.</span></div>' +
        '<textarea data-pp-notes rows="6" placeholder="e.g. 2 pallets damaged on the left side. Receiver Jim signed."></textarea>';
      body.appendChild(card); notesEl = card.querySelector("textarea");
      notesEl.addEventListener("input", sync);
      // What was sent last time (this device): the drawing on each page and the notes.
      if (saved) {
        (saved.strokes || []).forEach(function (list, i) { var pg = pages[i]; if (!pg || !list) return; pg.strokes = list; list.forEach(function () { hist.push(pg); }); });
        notesEl.value = saved.notes || "";
      }
      return drawn1.then(function () { pages.forEach(paint); });
    });
  }

  // Turning the phone or resizing the window: fit the new width and draw again.
  var resizeT = null;
  function onResize() {
    clearTimeout(resizeT);
    resizeT = setTimeout(function () {
      if (dead || !pages.length) return;
      var w = Math.min(960, Math.max(260, body.clientWidth - 24)); if (w === fitW) return;
      fitW = w; sizePages(); drawPages();
    }, 200);
  }
  window.addEventListener("resize", onResize);

  // Two-finger zoom on the pages (not while signing): the spot between the fingers stays put; drawn sharp again after.
  var PZ = null;
  function tdist(t) { var dx = t[0].clientX - t[1].clientX, dy = t[0].clientY - t[1].clientY; return Math.sqrt(dx * dx + dy * dy) || 1; }
  function tmid(t) { return { x: (t[0].clientX + t[1].clientX) / 2, y: (t[0].clientY + t[1].clientY) / 2 }; }
  function zoomTo(z, mx, my) {
    z = Math.min(4, Math.max(1, z)); if (z === Z) return;
    var r = body.getBoundingClientRect(), x = mx - r.left, y = my - r.top;
    var cx = (body.scrollLeft + x) / Z, cy = (body.scrollTop + y) / Z;
    Z = z; sizePages();
    body.scrollLeft = cx * Z - x; body.scrollTop = cy * Z - y;
  }
  body.addEventListener("touchstart", function (e) {
    if (pen || e.touches.length !== 2 || !pages.length) return;
    PZ = { d0: tdist(e.touches), z0: Z, last: tmid(e.touches) };
  }, { passive: true });
  body.addEventListener("touchmove", function (e) {
    if (!PZ || e.touches.length !== 2) return;
    e.preventDefault();
    var m = tmid(e.touches);
    zoomTo(PZ.z0 * tdist(e.touches) / PZ.d0, PZ.last.x, PZ.last.y);
    body.scrollLeft -= m.x - PZ.last.x; body.scrollTop -= m.y - PZ.last.y;   // two fingers also pan
    PZ.last = m;
  }, { passive: false });
  function pinchEnd(e) { if (!PZ || (e.touches && e.touches.length >= 2)) return; PZ = null; drawPages(); }
  body.addEventListener("touchend", pinchEnd, { passive: true });
  body.addEventListener("touchcancel", pinchEnd, { passive: true });
  // On a computer: Ctrl + scroll wheel (or a trackpad pinch) zooms the same way.
  var wheelT = null;
  body.addEventListener("wheel", function (e) {
    if (!e.ctrlKey || !pages.length) return;
    e.preventDefault();
    zoomTo(Z * Math.exp(-e.deltaY / 200), e.clientX, e.clientY);
    clearTimeout(wheelT); wheelT = setTimeout(drawPages, 250);
  }, { passive: false });
  el.addEventListener("gesturestart", function (e) { e.preventDefault(); });

  // Text broken into lines that fit maxW at the given size (a word longer than a line is cut).
  function wrap(text, font, size, maxW) {
    var out = [];
    String(text).split(/\r?\n/).forEach(function (para) {
      var line = "";
      para.split(/\s+/).forEach(function (w) {
        if (!w) return;
        while (font.widthOfTextAtSize(w, size) > maxW) {
          var n = w.length; while (n > 1 && font.widthOfTextAtSize(w.slice(0, n), size) > maxW) n--;
          if (line) { out.push(line); line = ""; }
          out.push(w.slice(0, n)); w = w.slice(n);
        }
        var t = line ? line + " " + w : w;
        if (font.widthOfTextAtSize(t, size) > maxW) { out.push(line); line = w; } else line = t;
      });
      out.push(line);
    });
    return out;
  }
  // The notes as page(s) at the end of the copy, the same size as the paper's last page.
  function addNotes(doc) {
    var text = notesText(); if (!text) return Promise.resolve();
    var L = window.PDFLib;
    return Promise.all([doc.embedFont(L.StandardFonts.Helvetica), doc.embedFont(L.StandardFonts.HelveticaBold)]).then(function (f) {
      var last = doc.getPages()[doc.getPageCount() - 1], sz = last ? last.getSize() : { width: 612, height: 792 };
      var W = Math.min(sz.width, sz.height) === sz.width ? sz.width : 612, H = W === sz.width ? sz.height : 792;
      var m = 54, size = 12, lh = 17, maxW = W - 2 * m;
      // Helvetica only has Latin characters; anything else is dropped rather than failing the whole copy.
      var clean = function (s) { return String(s).replace(/[\u2018\u2019]/g, "'").replace(/[\u201C\u201D]/g, '"').replace(/[\u2013\u2014]/g, "-").replace(/[^\x20-\x7E\xA0-\xFF\n]/g, ""); };
      var lines = wrap(clean(text), f[0], size, maxW), page = null, y = 0;
      var newPage = function () {
        page = doc.addPage([W, H]); y = H - m;
        page.drawText(clean(opts.notesHeader || "Driver notes"), { x: m, y: y, size: 10, font: f[1] });
        y -= 8; page.drawLine({ start: { x: m, y: y }, end: { x: W - m, y: y }, thickness: 1 }); y -= 20;
      };
      newPage();
      lines.forEach(function (ln) { if (y < m) newPage(); if (ln) page.drawText(ln, { x: m, y: y, size: size, font: f[0] }); y -= lh; });
    });
  }

  // Stamp the drawing onto a copy of the PDF.
  function build() {
    return loadPdfLib().then(function () { return window.PDFLib.PDFDocument.load(bytes.slice(0)); }).then(function (doc) {
      var list = doc.getPages(), ink = window.PDFLib.rgb(0.043, 0.114, 0.361);
      pages.forEach(function (pg) {
        if (!pg.strokes.length) return;
        var page = list[pg.index]; if (!page) return;
        var box = page.getCropBox(), rot = ((page.getRotation().angle % 360) + 360) % 360;
        var shown = (rot === 90 || rot === 270) ? box.height : box.width, t = Math.max(0.8, PEN * shown);
        pg.strokes.forEach(function (st) {
          var a = toPdf(st[0].u, st[0].v, box, rot);
          if (st.length === 1) { page.drawCircle({ x: a.x, y: a.y, size: t / 2, color: ink, borderWidth: 0 }); return; }
          for (var i = 1; i < st.length; i++) {
            var b = toPdf(st[i].u, st[i].v, box, rot);
            page.drawLine({ start: a, end: b, thickness: t, color: ink, lineCap: window.PDFLib.LineCapStyle.Round });
            a = b;
          }
        });
      });
      return addNotes(doc).then(function () { return doc.save(); }).then(function (out) { return { blob: new Blob([out], { type: "application/pdf" }), pages: doc.getPageCount() }; });
    });
  }

  function finish() { dead = true; ++gen; window.removeEventListener("resize", onResize); el.remove(); document.body.style.overflow = ""; }
  function close() {
    if (changed() && !saved && !busy && !window.confirm("Close without sending your signature and notes?")) return;
    finish();
  }
  el.addEventListener("click", function (e) {
    var b = e.target.closest("[data-pp]"); if (!b || b.disabled) return;
    var k = b.getAttribute("data-pp");
    if (k === "close") close();
    else if (k === "sign") { pen = !pen; sync(); }
    else if (k === "undo") { var pg = hist.pop(); if (pg) { pg.strokes.pop(); paint(pg); } sync(); }
    else if (k === "clear") { pages.forEach(function (pg) { pg.strokes = []; paint(pg); }); hist = []; sync(); }
    else if (k === "notes") { pen = false; sync(); if (notesEl) { notesEl.scrollIntoView({ block: "center", behavior: "smooth" }); notesEl.focus(); } }
    else if (k === "send") {
      busy = true; pen = false; sync();
      build().then(function (r) { return opts.onDone(r.blob, r.pages); }).then(function () {
        if (opts.saveKey) {
          var d = new Date(), at = (d.getMonth() + 1) + "/" + d.getDate() + " " + ((d.getHours() % 12) || 12) + ":" + String(d.getMinutes()).padStart(2, "0") + (d.getHours() < 12 ? " AM" : " PM");
          try { localStorage.setItem(opts.saveKey, JSON.stringify({ at: at, notes: notesText(), strokes: pages.map(function (pg) { return pg.strokes; }) })); } catch (e) { /* no storage: nothing kept */ }
        }
        finish();
      }, function (err) { busy = false; sync(); say("Couldn't send it: " + ((err && err.message) || "try again") + "."); });
    }
  });

  // If the file downloaded but the drawing view can't start, the plain file still opens in the phone's own viewer.
  function plain() {
    if (!bytes || dead) return;
    var raw = $('[data-pp="raw"]');
    raw.href = URL.createObjectURL(new Blob([bytes], { type: "application/pdf" })); raw.hidden = false;
  }
  opts.getBytes().then(function (b) {
    bytes = b;
    return loadPdfJs().then(function () { return window.pdfjsLib.getDocument({ data: new Uint8Array(bytes.slice(0)), isEvalSupported: false }).promise; });
  }).then(render).then(function () { if (!dead) sync(); }, function (err) {
    plain();
    if (!dead) say("Couldn't open it: " + ((err && err.message) || "try again") + ".");
  });
}

window.Dept12Paper = { open: open, toPdf: toPdf };
})();
