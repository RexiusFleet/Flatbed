/* Dept 12 Dashboard - "Publish Schedule": builds what drivers and the bag plant see.
 *
 * Runs in the browser. Dept12BuildSchedule(d, rpc) reads the schedule window
 * (driver_week_dates / driver_week_data through rpc) and returns the payload
 * the driver and bag plant pages draw. Publishing saves it (supabase-api.js).
 * Nothing here talks to Google any more.
 *
 * The week-building half was converted from the retired sheets-push Edge Function's
 * payload.ts (kept in archive/, local only), so the dashboard's Driver Tabs view and
 * what drivers see stay column-for-column identical.
 */
(function () {
"use strict";

/* === Week payload (converted from payload.ts) ================================ */
const TRUCK_OFF_COLOR = "#000000";
const s = (v) => (v === null || v === void 0 ? "" : String(v)).trim();
function pyRound(x) {
  const f = Math.floor(x), diff = x - f;
  if (diff > 0.5) return f + 1;
  if (diff < 0.5) return f;
  return f % 2 === 0 ? f : f + 1;
}
function fmtLocation(name, address, city, state, phone) {
  const citystate = [s(city), s(state)].filter(Boolean).join(" ");
  return [s(name), s(address), citystate, s(phone)].filter(Boolean).join(", ");
}
function internalChipText(o, pallets = null) {
  const customer = o.customer_name || "(no customer)";
  const info = [s(o.cust_city), s(o.cust_state)].filter(Boolean).join(" ");   // the forklift is on the tag line
  let orderLine = o.rexius_order_no || "(no order #)";
  if (pallets !== null && pallets !== void 0) orderLine += ` - ${pallets} PAL`;
  return [customer, info.trim(), orderLine].filter(Boolean).join("\n");
}
// An internal freight load shows its Load Info box (the whole text). The department is not shown, and its PO / Instructions
// (po_number) goes in the driver's PO / PU # column, not here. A driver's own tab shows the Dispatch Note on its own Note line,
// so only the short Current Week text (compact) carries it.
function transferChipText(o, compact) {
  return [o.notes, compact || !o.notes ? o.driver_note : ""].filter(Boolean).join("\n") || "(no load info)";
}
// A Load or Deliver half (right-click a load > Load / Deliver Load, then paste it on any truck and day): only where the load is
// picked up (which "pick") or where it goes ("drop"). The driver's own tab gets the address, phone and appointment; Current
// Week a short line. The numbers and Dispatch Note ride in the row's own columns, like a load's. Older pages show this text.
function dropChipText(o, compact, which) {
  const bag = o.kind === "internal" && !o.is_transfer, pick = which === "pick";
  const name = pick ? o.pickup_name || "" : o.delivery_name || (bag ? o.customer_name : "") || "";
  const addr = pick ? o.pickup_address : o.delivery_address, phone = pick ? o.pickup_phone : o.delivery_phone;
  const city = pick ? o.pickup_city : o.delivery_city || (bag ? o.cust_city : ""), st = pick ? o.pickup_state : o.delivery_state || (bag ? o.cust_state : "");
  const who = o.is_transfer ? (o.notes || "Internal Freight") : o.kind === "external" ? (o.broker_name || "") : (o.customer_name || "");
  const tag = pick ? "LOAD" : "DELIVER", lbl = pick ? "PICK: " : "DROP: ";
  if (compact) return [tag + " \u00B7 " + (who || name || "load"), [s(name), [s(city), s(st)].filter(Boolean).join(", ")].filter(Boolean).join(" \u00B7 ")].filter(Boolean).join("\n");
  if (bag && pick) return [o.rexius_order_no || "(no order #)", who ? "Load: " + who : ""].filter(Boolean).join("\n\n");   // a bag order loads at the plant: its number, no PICK line
  return [lbl + (fmtLocation(name, addr, city, st, phone) || "(not set on the load)"), who ? "Load: " + who : ""].filter(Boolean).join("\n\n");
}
function driverChipText(o, pallets, stops) {
  if (o.is_transfer) return transferChipText(o, false);
  if (o.kind === "external") {
    const header = `${o.broker_name || "(no broker)"} - Rexius Order: ${o.rexius_order_no || ""} | Load: ${o.broker_load_no || ""}`;
    if (o.route_mode === "custom" && stops.length) {
      const lines = [header];
      for (const stop of stops) {
        const label = stop.stop_type === "pickup" ? "PICK" : "DROP";
        const ref = s(stop.reference_number);
        const address = fmtLocation(stop.name, stop.address, stop.city, stop.state, stop.phone);
        let line = `${stop.sequence}. ${label}: ${ref} | ${address}`;
        const extras = [stop.notes];
        if (stop.scheduled_at) extras.unshift("APPT " + stop.scheduled_at_label);
        if (stop.pallet_count !== null && stop.pallet_count !== void 0) extras.unshift(`${stop.pallet_count} PAL`);
        if (extras.some(Boolean)) line += " \u2014 " + extras.filter(Boolean).join(" \xB7 ");
        lines.push(line);
      }
      return lines.join("\n\n");
    }
    const pick = "PICK: " + fmtLocation(o.pickup_name, o.pickup_address, o.pickup_city, o.pickup_state, o.pickup_phone);
    const drop = "DROP: " + fmtLocation(o.delivery_name, o.delivery_address, o.delivery_city, o.delivery_state, o.delivery_phone);
    return [header, pick, drop].join("\n\n");
  }
  return internalChipText(o, pallets);
}
// "1 pick · 3 drops" on a load with extra stops.
function stopCount(stops) {
  const p = stops.filter((x) => x.stop_type === "pickup").length, d = stops.length - p;
  return `${p} pick${p === 1 ? "" : "s"} \u00B7 ${d} drop${d === 1 ? "" : "s"}`;
}
function currentWeekChipText(o, stops) {
  const loc = (name, city, state) => {
    const citystate = [s(city), s(state)].filter(Boolean).join(" ");
    return [s(name), citystate].filter(Boolean).join(", ");
  };
  if (o.is_transfer) return transferChipText(o, true);
  if (o.kind === "external") {
    const header = `${o.broker_name || "(no broker)"} - Load: ${o.broker_load_no || ""}`;
    if (o.route_mode === "custom" && stops.length) {
      const stopLines2 = [];
      stops.forEach((stop, i) => {
        const label = stop.stop_type === "pickup" ? "PICK" : "DROP";
        const place = loc(stop.name, stop.city, stop.state);
        if (place) stopLines2.push(`${i + 1}. ${label}: ${place}`);
      });
      return stopLines2.length ? [header, stopLines2.join("\n")].join("\n\n") : header;
    }
    const pick = loc(o.pickup_name, o.pickup_city, o.pickup_state);
    const drop = loc(o.delivery_name, o.delivery_city, o.delivery_state);
    const stopLines = [];
    if (pick) stopLines.push("PICK: " + pick);
    if (drop) stopLines.push("DROP: " + drop);
    return stopLines.length ? [header, stopLines.join("\n")].join("\n\n") : header;
  }
  return internalChipText(o, o.pallet_count) + (o.route_mode === "custom" && stops.length ? "\n" + stopCount(stops) : "");
}
function lightenHex(h, whiteMix = 0.78) {
  let x = (h || "").replace(/^#+/, "");
  if (x.length === 8) x = x.slice(0, 6);
  if (x.length !== 6) return null;
  return "#" + [0, 2, 4].map((i) => {
    const v = parseInt(x.slice(i, i + 2), 16);
    return pyRound(v + (255 - v) * whiteMix).toString(16).toUpperCase().padStart(2, "0");
  }).join("");
}
function chipFill(o, driverColor) {
  if (o.is_transfer) return o.transfer_department_color || null;
  if (o.kind === "external") return driverColor ? lightenHex(driverColor) : null;
  return o.bag_color || null;   // a bag (07) order: its customer's designation color from the Database (set in push)
}
// OFF or PTO typed on its own marks that cell off (the dashboard draws it with the same test: 04-views.js cellIsOff).
function offWord(t) { t = String(t == null ? "" : t).trim().toUpperCase(); return t === "OFF" || t === "PTO" ? t : ""; }
window.Dept12OffWord = offWord;
// The look given to a cell of time off (a paid holiday's design): its fill, text color, font, size and italic. Null when it has none.
function offLook(f) {
  f = f || {};
  const o = {}, size = parseInt(f.size, 10), font = String(f.font || "");
  if (f.fill) o.fill = f.fill;
  if (f.text) o.text_color = f.text;
  if (f.italic) o.italic = true;
  if (size > 0) o.size = size;
  if (font && font.length <= 160 && /^[A-Za-z0-9 ,'-]*$/.test(font)) o.font = font;
  return Object.keys(o).length ? o : null;
}
function buildPayload(dates, data) {
  const inRange = new Set(dates);
  const notesByKey = /* @__PURE__ */ new Map();
  for (const n of data.notes) notesByKey.set(`${n.truck_id}|${n.scheduled_date}|${n.slot}`, n);
  const offByKey = new Map(data.off_days.map((o) => [`${o.truck_id}|${o.off_date}`, o.word || "OFF"]));   // the day's word: OFF, PTO, ...
  const orders = new Map(data.orders.map((o) => [o.id, o]));
  const drops = {}, picks = {};   // "truck|date|slot" -> order id, for the drivers' page (a Deliver / Load half's card, Scan POD saved to the load)
  const stopsByLoad = /* @__PURE__ */ new Map();
  for (const st of data.stops) {
    if (!stopsByLoad.has(st.load_id)) stopsByLoad.set(st.load_id, []);
    stopsByLoad.get(st.load_id).push(st);
  }
  const byTruck = /* @__PURE__ */ new Map();
  for (const l of data.loads) {
    if (!byTruck.has(l.truck_id)) byTruck.set(l.truck_id, /* @__PURE__ */ new Map());
    const days = byTruck.get(l.truck_id);
    if (!days.has(l.scheduled_date)) days.set(l.scheduled_date, /* @__PURE__ */ new Map());
    days.get(l.scheduled_date).set(l.slot, l);
  }
  // Rows per day: 3, or more on a day with a load or a typed cell in a 4th row or lower (the Scheduler's added rows). Every day is
  // stored with the same number of rows (slots_per_day), so a page still running an older copy lines up; day_slots says how many
  // rows each day really shows, so the extra row appears only on the day that has one.
  const dayMax = /* @__PURE__ */ new Map();
  const bumpDay = (dt, slot) => { if (inRange.has(dt) && slot > (dayMax.get(dt) || 3) && slot <= 24) dayMax.set(dt, slot); };
  for (const l of data.loads) bumpDay(l.scheduled_date, l.slot);
  for (const n of data.notes) if (n.body || (n.fmt && (n.fmt.off || n.fmt.fill || n.fmt.drop || n.fmt.pick)) || n.cat_color) bumpDay(n.scheduled_date, n.slot);
  const daySlots = dates.map((dt) => dayMax.get(dt) || 3);
  // Loads that go out early (2026-12-16): a load whose Load half (its pickup) is in these days but which itself sits on a later
  // day. That day is added to the end of its truck's own tab with only that load on it (drivers[..].ahead = the extra days, and
  // their rows after the normal ones), so a driver who has loaded knows where and when it delivers before that day is published.
  const aheadBy = /* @__PURE__ */ new Map();
  for (const a of data.ahead || []) {
    if (!a.truck_id || inRange.has(a.date)) continue;
    if (!aheadBy.has(a.truck_id)) aheadBy.set(a.truck_id, /* @__PURE__ */ new Set());
    aheadBy.get(a.truck_id).add(a.date);
  }
  const perDay = Math.max(3, ...daySlots, ...(data.ahead || []).map((a) => (a.slot > 0 && a.slot <= 24 ? a.slot : 0)));
  const truckRows = (t, compact = false, only = null) => {
    var _a;
    const truckLoads = byTruck.get(t.truck_id) || /* @__PURE__ */ new Map();
    const out = [];
    for (const dt of only || dates) {
      if (!only && !inRange.has(dt)) continue;
      const dayLoads = truckLoads.get(dt) || /* @__PURE__ */ new Map();
      for (let slot = 1; slot <= perDay; slot++) {
        const ld = dayLoads.get(slot);
        const row = {
          date: dt,
          slot,
          chip: "",
          notes: "",
          pickup: "",
          drop: "",
          store_map: "",
          color: null,
          po_number: "",
          delivery_number: ""
        };
        const oid = ld && ld.order_ids && ld.order_ids.length ? ld.order_ids[0] : null;
        const o = oid ? orders.get(oid) : null;
        if (o) {
          const routeStops = ld ? stopsByLoad.get(ld.id) || [] : [];
          row.chip = compact ? currentWeekChipText(o, routeStops) : driverChipText(o, o.pallet_count, routeStops);
          row.color = chipFill(o, t.driver_color);
          if (!compact) {
            if (o.kind === "external") {   // internal freight included: its PO / Instructions goes in the PO / PU # column
              row.po_number = o.po_number || "";
              row.delivery_number = o.delivery_number || "";
              // Map links are not sent any more: drivers see the address as text.
            }
            // The note section on a driver's load is the ORDER's own note to the driver (the Dispatch Note), nothing else: customer notes never go out.
            row.notes = [o.driver_note].filter(Boolean).join(" \xB7 ");
          }
        } else if (!ld) {
          if (offByKey.has(`${t.truck_id}|${dt}`)) {
            row.chip = offByKey.get(`${t.truck_id}|${dt}`);
            row.color = TRUCK_OFF_COLOR;
            row.off = true;
            const on = notesByKey.get(`${t.truck_id}|${dt}|${slot}`), of = on && on.fmt || {}, look = offLook(of);
            if (look) row.look = look;
            if (on && s(on.body) && !of.drop && !of.pick) row.off_text = s(on.body);   // typed in this row on the Scheduler (HAPPY / NEW / YEAR)
            out.push(row);
            continue;
          }
          const note = notesByKey.get(`${t.truck_id}|${dt}|${slot}`);
          const nf = note && note.fmt || {};
          if (note && (nf.off || (offWord(note.body) && !nf.drop && !nf.pick))) {
            // one cell marked off (a partial day off), or just OFF / PTO typed in it: striped with the word in that cell only. off_cell, not off, so the rest of the day still shows.
            row.chip = s(note.body) || "OFF";
            row.color = TRUCK_OFF_COLOR;
            row.off_cell = true;
            const cl = offLook(nf);
            if (cl) row.look = cl;
          } else if (note && orders.get(nf.drop || nf.pick)) {
            // a Load or Deliver half: whatever is typed in the cell (a note for the driver: grab Wayne's trailer first) on top, then
            // where it is picked up or goes
            const which = nf.drop ? "drop" : "pick", dro = orders.get(nf.drop || nf.pick);
            row.chip = [s(note.body), dropChipText(dro, compact, which)].filter(Boolean).join("\n\n");
            row.drop_note = s(note.body);
            row.color = chipFill(dro, t.driver_color);
            row[which] = dro.id;   // row.drop / row.pick
            if (t.truck_id) (which === "drop" ? drops : picks)[`${t.truck_id}|${dt}|${slot}`] = dro.id;
            if (!compact) {
              if (dro.kind === "external") { row.po_number = dro.po_number || ""; row.delivery_number = dro.delivery_number || ""; }
              row.notes = [dro.driver_note].filter(Boolean).join(" \xB7 ");
            }
          } else if (note && (note.body || nf.fill || note.cat_color)) {
            // a typed cell, or a cell that is only colored: the color goes out with or without text
            row.chip = note.body || "";
            row.color = nf.fill ? nf.fill : (_a = note.cat_color) != null ? _a : null;
            // PO / PU # and Delivery # put on a note (right-click > Add numbers): the driver's own tab shows them like a load's.
            if (!compact) { row.po_number = String(nf.pu || "").trim(); row.delivery_number = String(nf.del || "").trim(); }
          }
        }
        out.push(row);
      }
    }
    return out;
  };
  const drivers = data.trucks.map((t) => {
    const ahead = [...(aheadBy.get(t.truck_id) || [])].sort();
    const out = {
      driver: t.driver_name,
      truck: t.number,
      equipment_type: t.eq,
      driver_color: t.driver_color,
      truck_id: t.truck_id,
      rows: truckRows(t)
    };
    if (ahead.length) { out.rows = out.rows.concat(truckRows(t, false, ahead)); out.ahead = ahead; }
    return out;
  });
  // A truck with no driver assigned is not on Current Week (assign a driver to put it back). The drivers' own tabs are unchanged.
  const currentWeek = data.trucks.filter((t) => t.driver_name).map((t) => ({
    header: [t.driver_name, t.number, t.eq].filter(Boolean).join(" "),
    driver: t.driver_name,
    truck: t.number,
    equipment_type: t.eq,
    driver_color: t.driver_color,
    truck_id: t.truck_id,
    rows: truckRows(t, true)
  }));
  // Loads given to an outside carrier have no truck: the bag plant page shows them as one extra column, with the carrier's name.
  const outside = data.loads.some((l) => !l.truck_id) ? { header: "Outside Carrier", rows: truckRows({ truck_id: null, driver_color: null }, true) } : null;
  return {
    week_start: dates[0],
    week_end: dates[dates.length - 1],
    days: dates.length,
    slots_per_day: perDay,
    day_slots: daySlots,
    dates,
    drivers,
    current_week: currentWeek,
    outside,
    drops,
    picks
  };
}
/* Before anything is published, every color must be a real hex color and every link a plain https:// address. The driver and
   bag plant pages put these into style="" and href="" attributes, so a bad value saved anywhere (a note's fill, a department
   color, a location's map link) is dropped here instead of reaching every iPad. */
const HEX = /^#([0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/i;
function cleanPayload(v, key) {
  if (Array.isArray(v)) return v.map((x) => cleanPayload(x, key));
  if (v && typeof v === "object") { const out = {}; Object.keys(v).forEach((k) => { out[k] = cleanPayload(v[k], k); }); return out; }
  if (typeof v !== "string" || !key) return v;
  if (/(^|_)(color|fill|edge|tint)$/i.test(key)) return HEX.test(v) ? v : null;
  if (/(^|_)(map|url|href|link)s?$/i.test(key) || /_map_url$|^map_/i.test(key)) return v === "" || /^https:\/\/[^\s"'<>]+$/i.test(v) ? v : "";
  return v;
}
async function push(d, rpc) {
  var start = d.start_date || null;
  if (start !== null && !/^\d{4}-\d{2}-\d{2}$/.test(String(start))) throw new Error("start_date must be YYYY-MM-DD");
  var dates = await rpc("driver_week_dates", { p_start: start, p_count: parseInt(d.days == null ? 3 : d.days, 10) || 3 });
  var data = await rpc("driver_week_data", { p_from: dates[0], p_to: dates[dates.length - 1] });
  // What each day off says (OFF, PTO, or what was typed over it): the dashboard knows.
  if (window.dept12DayOffWord && data && data.off_days) data.off_days.forEach(function (o) { o.word = window.dept12DayOffWord(o.truck_id, String(o.off_date).slice(0, 10)); });
  // A drop day whose load isn't in these days: the dashboard adds the load's details (they go out with the published copy).
  if (window.dept12DropOrders && data && data.notes && data.orders) {
    var have = {}; data.orders.forEach(function (o) { have[o.id] = 1; });
    var need = data.notes.map(function (n) { return n.fmt && (n.fmt.drop || n.fmt.pick); }).filter(function (id) { return id && !have[id]; });
    if (need.length) data.orders = data.orders.concat(window.dept12DropOrders(need.filter(function (id, i) { return need.indexOf(id) === i; })));
  }
  // A load that is picked up in these days (a Load half) but sits on a later day: the dashboard says where, and it goes out too.
  if (window.dept12AheadLoads && data && data.notes && data.loads && data.orders) {
    var picks = data.notes.map(function (n) { return n.fmt && !n.fmt.drop && n.fmt.pick; }).filter(Boolean);
    var ahead = picks.length ? window.dept12AheadLoads(picks, dates) : [];
    if (ahead.length) {
      var haveL = {}, haveO = {};
      data.loads.forEach(function (l) { haveL[l.id] = 1; }); data.orders.forEach(function (o) { haveO[o.id] = 1; });
      data.ahead = [];
      ahead.forEach(function (a) {
        if (haveL[a.load.id]) return;
        haveL[a.load.id] = 1; data.loads.push(a.load);
        if (!haveO[a.order.id]) { haveO[a.order.id] = 1; data.orders.push(a.order); }
        if (a.stops && a.stops.length) {   // multi-stop: every stop goes with it
          data.orders.forEach(function (o) { if (o.id === a.order.id) o.route_mode = "custom"; });
          data.stops = (data.stops || []).concat(a.stops);
        }
        data.ahead.push({ truck_id: a.load.truck_id, date: a.load.scheduled_date, slot: a.load.slot });
      });
    }
  }
  // Bag (07) orders take the color set for their customer in the Database, the same one the Scheduler shows; the color key on the
  // drivers' and bag plant pages goes out with them.
  if (window.dept12BagColor && data && data.orders) data.orders.forEach(function (o) { if (o.kind === "internal" && !o.is_transfer) o.bag_color = window.dept12BagColor(o); });
  // Stops that are a customer's store: a bag order's paperwork has their address, so its driver tab shows only the name and city.
  if (window.dept12IsStore && data && data.stops) data.stops.forEach(function (s) { if (window.dept12IsStore(s.location_id)) s.store = true; });
  var payload = buildPayload(dates, data);
  payload.bag_key = window.dept12BagKey ? window.dept12BagKey() : [];
  return cleanPayload(payload);
}

window.Dept12BuildSchedule = push;
})();

/* ── Is what was typed for a stop an appointment? (2026-12-31) ────────────────────────────────────────────
   A stop's Stop Info box holds an appointment ("7am", "1/5 9-11"), or anything else the driver should know there ("gate code 4411",
   "call 30 min out"). The APPT tag on a load is for the first kind only: a time, a window of hours or a date, or the word itself.
   Numbers that belong to something else (a gate, dock or PO number, minutes, pallets, a phone) are ignored. All three pages use it. */
window.Dept12ApptLike = function (text) {
  var t = String(text == null ? "" : text).toLowerCase();
  if (!t.trim()) return false;
  if (/\bapp(ts?|ointments?)\b/.test(t)) return true;
  if (/\bfcfs\b|first come/.test(t)) return false;                      // first come, first served: hours, not an appointment
  t = t.replace(/\(?\b\d{3}\)?[-.\s]\d{3}[-.\s]\d{4}\b/g, " ")
    .replace(/\b(gate|code|dock|door|bay|suite|ste|bldg|building|unit|po|pu|ref|load|exit|hwy|lane|row)\b[\s:#]*(code|number|no\.?|is)?[\s:#]*\w*\d\w*/g, " ").replace(/#\s*\w*\d\w*/g, " ")
    .replace(/\b\d{1,3}\s*(-\s*\d{1,3}\s*)?(min|mins|minutes?|hrs?|hours?|pal|pallets?|ft|feet|miles?|mi|lbs?|straps?|tarps?)\b/g, " ");
  return /\b\d{1,2}(:?\d{2})?\s*[ap]\.?m?\b/.test(t) || /\b\d{1,2}:\d{2}\b/.test(t) || /\bnoon\b|\bmidnight\b/.test(t) ||
    /\b\d{1,2}\s*(-|\u2013|to)\s*\d{1,2}\b/.test(t) || /\b\d{1,2}\/\d{1,2}\b/.test(t) || /(\b(at|by|before|after)|@)\s*\d{1,2}\b/.test(t) ||
    /^\s*\d{1,2}\s*$/.test(t) || /\b(0\d|1\d|2[0-3])[0-5]\d\b/.test(t);
};

/* ── Time of day on a day's rows (2026-12-18) ─────────────────────────────────────────────────────────────
   A day's rows read AM, MID AM, PM from the top; every row after the third is PM too (rows are only ever added at the
   bottom). Shown small at the right edge of the date column on every grid (Scheduler, Current Week, the drivers' Current
   Week, the bag plant page) and at the left of each row on Driver Tabs. This runs on all three pages and needs nothing
   from them: it finds the date cells after each redraw and lines the labels up with the rows' real heights. */
(function () {
  if (typeof document === "undefined") return;
  // i: the row, from 0; n: how many rows the day has
  function slotName(i, n) { return n < 2 ? "" : i === 0 ? "AM" : i === 1 && n > 2 ? "MID AM" : "PM"; }
  window.Dept12SlotName = slotName;
  var timer = null, working = false;
  function layout() {
    if (working) return; working = true;
    try {
      // 1. read every day's row heights first, then write (no layout thrash on a long Scheduler)
      var jobs = [];
      [].forEach.call(document.querySelectorAll("table.grid td.rowhd"), function (td) {
        var n = td.rowSpan || 1, box = td.querySelector(":scope > .slot-lbls");
        if (n < 2) { if (box) jobs.push({ box: box, drop: true }); return; }
        // each row's bottom edge, measured from the top of the date cell's inside, to a fraction of a pixel and with any zoom
        // divided out; each label is then centred on its own row (no lines are drawn in the date column: owner's choice)
        var tr = td.parentNode, box0 = td.getBoundingClientRect(), scale = td.offsetHeight ? box0.height / td.offsetHeight : 1, prev = 0, hs = [], line = "";
        if (!scale) return;
        for (var i = 0; i < n && tr; i++, tr = tr.nextElementSibling) {
          var bottom = Math.round(((tr.getBoundingClientRect().bottom - box0.top) / scale - td.clientTop) * 100) / 100; hs.push(Math.round((bottom - prev) * 100) / 100); prev = bottom;
        }
        // one label per name: several PM rows share one "PM"
        var parts = [];
        hs.forEach(function (h, i2) { var nm = slotName(i2, n), last = parts[parts.length - 1]; if (last && last.nm === nm) last.h += h; else parts.push({ nm: nm, h: h }); });
        var sig = line + "|" + parts.map(function (p) { return p.nm + p.h; }).join("|");
        if (box && box.getAttribute("data-sig") === sig) return;
        jobs.push({ td: td, box: box, sig: sig, parts: parts, line: line });
      });
      jobs.forEach(function (j) {
        if (j.drop) { j.box.remove(); return; }
        var box = j.box;
        if (!box) { box = document.createElement("div"); box.className = "slot-lbls"; box.setAttribute("aria-hidden", "true"); j.td.appendChild(box); }
        box.setAttribute("data-sig", j.sig);
        box.innerHTML = j.parts.map(function (p) {
          return '<span style="height:' + p.h + 'px">' + p.nm + "</span>";
        }).join("");
      });
      watch();
    } finally { working = false; }
  }
  function soon() { clearTimeout(timer); timer = setTimeout(layout, 80); }
  // rows can change height with no redraw (zoom, a font or row-height setting, text wrapping): watch each grid's size too
  // (measured in the same frame, so the labels never lag behind their rows)
  var sizes = typeof ResizeObserver === "function" ? new ResizeObserver(function () { layout(); }) : null;
  function watch() {
    if (!sizes) return;
    [].forEach.call(document.querySelectorAll("table.grid"), function (t) { if (!t.__slotWatch) { t.__slotWatch = 1; sizes.observe(t); } });
  }
  function start() {
    // A date cell that was just drawn gets its labels before the browser paints it, so they never blink out; anything else can wait.
    new MutationObserver(function (list) {
      for (var i = 0; i < list.length; i++) for (var a = list[i].addedNodes, j = 0; j < a.length; j++) {
        if (a[j].nodeType === 1 && a[j].isConnected && (a[j].matches("td.rowhd") || a[j].querySelector("td.rowhd"))) { layout(); return; }
      }
      soon();
    }).observe(document.body, { childList: true, subtree: true });
    window.addEventListener("resize", soon);
    soon();
  }
  if (document.body) start(); else document.addEventListener("DOMContentLoaded", start);
})();
