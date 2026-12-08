/* Driver and bag plant pages: hear "a new schedule was published" the moment dispatch presses Publish, instead of waiting
   for the 2-minute check. Supabase Realtime, channel "schedule-published" (the dashboard sends it; supabase-api.js
   publishPing). A ping only makes the page run its own "is there a newer schedule?" check (driver.js checkPublished),
   which reloads the schedule if so; the 2-minute check keeps running as the backup.
   driver.js calls init({ base, check }); base() gives the Supabase address and public key, check() runs the check. */
(function () {
  var C = null, ws = null, beat = null, retry = 0, wait = null, ref = 0;
  function send(msg) { try { if (ws && ws.readyState === 1) ws.send(JSON.stringify(msg)); } catch (e) { /* reconnect handles it */ } }
  function connect() {
    if (!C || (ws && (ws.readyState === 0 || ws.readyState === 1))) return;
    var b = C.base(); if (!b || !b.url || !b.key) return;
    clearTimeout(wait);
    try { ws = new WebSocket(b.url.replace(/^http/, "ws") + "/realtime/v1/websocket?apikey=" + encodeURIComponent(b.key) + "&vsn=1.0.0"); }
    catch (e) { later(); return; }
    ws.onopen = function () {
      retry = 0;
      send({ topic: "realtime:schedule-published", event: "phx_join", payload: { config: { broadcast: { self: false }, presence: { key: "" }, private: false } }, ref: String(++ref) });
      clearInterval(beat);
      beat = setInterval(function () { send({ topic: "phoenix", event: "heartbeat", payload: {}, ref: String(++ref) }); }, 25000);
      if (C.check) C.check();          // (re)connected: catch anything published while it was down
    };
    ws.onmessage = function (m) {
      var d; try { d = JSON.parse(m.data); } catch (e) { return; }
      // A ping that lands while the page is still loading the last one is skipped by the check: look again a moment later.
      if (d.event === "broadcast" && d.payload && d.payload.event === "published" && C.check) { C.check(); setTimeout(function () { C.check(); }, 5000); }
      // a number or note on a published load changed on the dashboard: fetch the live details now
      if (d.event === "broadcast" && d.payload && d.payload.event === "details" && C.details) C.details();
    };
    ws.onclose = function () { clearInterval(beat); ws = null; later(); };
    ws.onerror = function () { try { ws.close(); } catch (e) { /* onclose reconnects */ } };
  }
  // Lost connection (signal, the tablet slept): try again, a little slower each time, up to a minute.
  function later() { clearTimeout(wait); wait = setTimeout(connect, Math.min(60000, 2000 * Math.pow(2, retry++))); }
  document.addEventListener("visibilitychange", function () { if (!document.hidden) connect(); });
  window.addEventListener("online", connect);
  window.Dept12Live = { init: function (c) { C = c; connect(); } };
})();
