/* Dept 12 Dashboard — Supabase data layer (no SDK, no build step).
 *
 * The dashboard used to call a local Python server at /api/<route>. This file
 * keeps that exact contract — app.js still calls api("order/update", {...}) —
 * and maps every route onto Supabase:
 *
 *   • Postgres functions (POST /rest/v1/rpc/api_*) for anything with business
 *     rules or several statements (numbering, locks, scheduling, history…).
 *     They are ports of the old Python handlers; see
 *     supabase/migrations/20260924000002_api_functions.sql.
 *   • Plain REST (/rest/v1/<table>) for simple single-row CRUD.
 *   • Storage (/storage/v1, private "documents" bucket) for PDFs.
 *   • Edge Functions (/functions/v1/*) ONLY for Motive, because it needs a
 *     secret the browser must never see. Publish Schedule builds what drivers
 *     and the bag plant see in the browser (publish-schedule.js) and saves it
 *     through api_publish_schedule; the driver and bag plant pages read it back
 *     through the no-login public_* functions.
 *
 * Access: every signed-in account has full access — there are no in-app
 * roles or per-page permissions. Who can sign in is managed in Supabase:
 * create the account under Authentication → Users and keep public
 * sign-ups turned off: that is the whole gate. Any signed-in account (a
 * person, or the company app's login) works the same way everywhere.
 */
(function () {
"use strict";

var CFG = window.DEPT12_CONFIG || {};
var SB_URL = String(CFG.supabaseUrl || "").replace(/\/+$/, "");
var SB_KEY = String(CFG.supabaseKey || "");
var BUCKET = "documents";
var SESSION_KEY = "dept12-supabase-session";

// ── Session ───────────────────────────────────────────────────────────────
var SESSION = null;
try { SESSION = JSON.parse(localStorage.getItem(SESSION_KEY) || "null"); } catch (e) { SESSION = null; }
function saveSession(s) {
  SESSION = s;
  try {
    if (s) localStorage.setItem(SESSION_KEY, JSON.stringify(s));
    else localStorage.removeItem(SESSION_KEY);
  } catch (e) { /* private mode: session lives for this tab only */ }
}
function sessionFrom(j) {
  return {
    access_token: j.access_token, refresh_token: j.refresh_token,
    expires_at: j.expires_at || (Math.floor(Date.now() / 1000) + (j.expires_in || 3600)),
    user: j.user || null
  };
}
function authRequest(path, body) {
  return fetch(SB_URL + "/auth/v1/" + path, {
    method: "POST",
    headers: { "apikey": SB_KEY, "Content-Type": "application/json" },
    body: JSON.stringify(body)
  }).then(function (r) {
    return r.json().catch(function () { return {}; }).then(function (j) {
      if (!r.ok) {
        var e = new Error(j.error_description || j.msg || j.message || j.error || ("Sign-in failed (" + r.status + ")"));
        e.status = r.status; throw e;
      }
      return j;
    });
  });
}
var REFRESHING = null;
function refreshSession() {
  if (!SESSION || !SESSION.refresh_token) return Promise.reject(new Error("Signed out"));
  if (!REFRESHING) {
    REFRESHING = authRequest("token?grant_type=refresh_token", { refresh_token: SESSION.refresh_token })
      .then(function (j) { saveSession(sessionFrom(j)); return SESSION; })
      // Only a "no" from the sign-in server ends the session. No connection (a laptop waking up before Wi-Fi is back) keeps it,
      // so the next try works.
      .catch(function (e) { if (authRejected(e)) saveSession(null); throw e; })
      .then(function (s) { REFRESHING = null; return s; }, function (e) { REFRESHING = null; throw e; });
  }
  return REFRESHING;
}
function authRejected(e) { return !!(e && e.status >= 400 && e.status < 500 && e.status !== 429); }
// A token with under a minute left is refreshed before use.
function accessToken() {
  if (!SESSION) return Promise.reject(signedOutError());
  if ((SESSION.expires_at || 0) - 60 > Date.now() / 1000) return Promise.resolve(SESSION.access_token);
  return refreshSession().then(function (s) { return s.access_token; }, function (e) {
    if (authRejected(e)) { signedOut(); throw signedOutError(); }
    throw e;
  });
}
function signedOutError() {
  var e = new Error("Your session ended — sign in again."); e.signedOut = true; return e;
}
function signedOut() {
  saveSession(null);
  if (!document.querySelector(".login-gate")) location.reload();
}

// ── Low-level fetch ───────────────────────────────────────────────────────
function errorFrom(r) {
  return r.text().then(function (t) {
    var j = null; try { j = JSON.parse(t); } catch (e) { /* not JSON */ }
    // Postgres `raise exception 'msg'` arrives as {message:"msg"} — the same
    // text the Python server used to return as {error:"msg"}.
    var msg = (j && (j.message || j.error_description || j.msg || j.error)) || t || ("Request failed (" + r.status + ")");
    var e = new Error(String(msg)); e.status = r.status; e.body = j;
    return e;
  });
}
function sbFetch(path, opts, retried) {
  opts = opts || {};
  return accessToken().then(function (tok) {
    var h = { "apikey": SB_KEY, "Authorization": "Bearer " + tok };
    Object.keys(opts.headers || {}).forEach(function (k) { h[k] = opts.headers[k]; });
    return fetch(SB_URL + path, { method: opts.method || "GET", headers: h, body: opts.body });
  }).then(function (r) {
    if (r.status === 401 && !retried) {
      return refreshSession().then(function () { return sbFetch(path, opts, true); },
                                   function (e) { if (!authRejected(e)) throw e; signedOut(); throw signedOutError(); });
    }
    if (!r.ok) return errorFrom(r).then(function (e) { if (e.body && e.body.code === "page_only") pageOnlyOut(e.message); throw e; });
    return r;
  });
}
/* A bag plant login (dept12_private.page_only_logins) signed in here: the database refuses it everything but the bag plant
   page. Forget it on this computer only (no /logout: that would sign out everyone sharing the login) and say why. */
var PAGE_ONLY_OUT = false;
function pageOnlyOut(msg) {
  if (PAGE_ONLY_OUT) return;
  PAGE_ONLY_OUT = true;
  saveSession(null);
  BOOT = null;
  renderLoginGate();
  var er = document.querySelector("#login-err");
  if (er) er.textContent = (msg || "This login is only for the bag plant page.") + " Sign in with your own login.";
}
function jsonOf(r) {
  return r.text().then(function (t) { return t ? JSON.parse(t) : null; });
}
function rpc(name, args, hist) {
  return sbFetch("/rest/v1/rpc/" + name, {
    method: "POST", headers: Object.assign({ "Content-Type": "application/json" }, hist || {}),
    body: JSON.stringify(args || {})
  }).then(jsonOf);
}
function rest(method, tableQuery, body, hist, prefer) {
  var h = Object.assign({ "Content-Type": "application/json", "Prefer": prefer || "return=representation" }, hist || {});
  return sbFetch("/rest/v1/" + tableQuery, {
    method: method, headers: h, body: body === undefined ? undefined : JSON.stringify(body)
  }).then(jsonOf);
}
// A REST insert or update returns a list of rows; most callers want just the first one.
function one(rows) { return Array.isArray(rows) ? (rows[0] || null) : rows; }
function edgeFunction(name, body, hist) {
  return sbFetch("/functions/v1/" + name, {
    method: "POST", headers: Object.assign({ "Content-Type": "application/json" }, hist || {}),
    body: JSON.stringify(body || {})
  }).then(jsonOf).then(function (j) {
    if (j && j.error) throw new Error(j.error);
    return j;
  });
}

// ── Storage (private "documents" bucket) ─────────────────────────────────
function objectPath(path) {
  return String(path).split("/").map(encodeURIComponent).join("/");
}
function storageUpload(path, blob, contentType) {
  return sbFetch("/storage/v1/object/" + BUCKET + "/" + objectPath(path), {
    method: "POST",
    headers: { "Content-Type": contentType || blob.type || "application/octet-stream", "x-upsert": "false" },
    body: blob
  });
}
function storageMove(from, to) {
  return sbFetch("/storage/v1/object/move", {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ bucketId: BUCKET, sourceKey: from, destinationKey: to })
  });
}
function storageRemove(paths) {
  paths = (paths || []).filter(Boolean);
  if (!paths.length) return Promise.resolve();
  return sbFetch("/storage/v1/object/" + BUCKET, {
    method: "DELETE", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ prefixes: paths })
  }).catch(function (e) {
    // The database row is already gone; an orphaned object is harmless and
    // can be cleaned up from the Storage dashboard. Don't fail the action.
    console.warn("Storage cleanup failed for", paths, e);
  });
}
// Short-lived (5 min) signed URL — the bucket is private, so this is the
// only way a browser can read a document.
/* Driver POD/BOL scans are in their own private bucket, "driver-scans". Their
   storage_path is "driver-scan:<order id>/<file>.pdf" inside the dashboard; every
   other document is in the "documents" bucket. */
function bucketAndKey(path) {
  // A driver's photo or file (Send To Office, a Pick/Drop location) is "location-file:<path>" in the "location-files" bucket.
  if (/^location-file:/.test(path)) return { bucket: "location-files", key: String(path).slice("location-file:".length) };
  return /^driver-scan:/.test(path) ? { bucket: "driver-scans", key: String(path).slice("driver-scan:".length) }
                                    : { bucket: BUCKET, key: path };
}
function storedFileUrl(path) {
  var b = bucketAndKey(path);
  return sbFetch("/storage/v1/object/sign/" + b.bucket + "/" + objectPath(b.key), {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ expiresIn: 300 })
  }).then(jsonOf).then(function (j) {
    var u = j.signedURL || j.signedUrl;
    if (!u) throw new Error("Could not open that document.");
    return /^https?:/.test(u) ? u : SB_URL + "/storage/v1" + (u.charAt(0) === "/" ? "" : "/") + u;
  });
}
function fetchStoredFile(path) {
  var b = bucketAndKey(path);
  return sbFetch("/storage/v1/object/authenticated/" + b.bucket + "/" + objectPath(b.key));
}
function mimeFor(name) {
  var ext = String(name || "").split(".").pop().toLowerCase();
  return ({ pdf: "application/pdf", png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg",
            gif: "image/gif", webp: "image/webp", bmp: "image/bmp", svg: "image/svg+xml",
            avif: "image/avif", txt: "text/plain", csv: "text/csv" })[ext] || "application/pdf";
}
function blobFromB64(b64, type) {
  var bin = atob(b64), bytes = new Uint8Array(bin.length);
  for (var i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new Blob([bytes], { type: type });
}

// Errors show in the app's own toast, never a browser popup.
function showError(msg) {
  var t = document.getElementById("toast"); if (!t) return;
  t.textContent = msg; t.className = "show bad";
  clearTimeout(t._h); t._h = setTimeout(function () { t.className = ""; }, 4000);
}
// Download/open links for stored documents: <a data-filepath data-filemode>.
document.addEventListener("click", function (e) {
  var a = e.target.closest && e.target.closest("[data-filepath]");
  if (!a) return;
  e.preventDefault(); e.stopPropagation();
  var path = a.getAttribute("data-filepath"), name = a.getAttribute("data-filename") || path.split("/").pop();
  if (a.getAttribute("data-filemode") === "download") {
    fetchStoredFile(path).then(function (r) { return r.blob(); }).then(function (b) {
      var u = URL.createObjectURL(b), l = document.createElement("a");
      l.href = u; l.download = name; document.body.appendChild(l); l.click(); l.remove();
      setTimeout(function () { URL.revokeObjectURL(u); }, 4000);
    }).catch(function (err) { showError(err.message); });
    return;
  }
  var w = window.open("", "_blank");   // opened synchronously so popup blockers allow it
  storedFileUrl(path).then(function (u) { if (w) w.location = u; else location.href = u; })
    .catch(function (err) { if (w) w.close(); showError(err.message); });
}, true);

// ── History labels (was HISTORY_LABELS / _history_scope in server.py) ─────
// Sent as request headers; the audit trigger turns them into the event the
// admin History panel shows (see 20260924000001_supabase_platform.sql).
var HISTORY_LABELS = {
  "order": "Create order", "order/ingest": "Ingest order",
  "internal-order": "Add bag order", "order/transfer": "Add internal freight order",
  "order/update": "Edit order", "order/route": "Edit order route",
  "order/cancel": "Cancel order", "order/delete": "Delete order",
  "order/copy": "Copy order", "order/bill": "Change billing status",
  "document": "Save document", "document/attach": "Attach document", "document/driver-visible": "Show document to driver", "ticker": "Change page banner",
  "document/delete": "Delete document", "document/unassign": "Unassign document", "schedule": "Edit schedule",
  "load/carrier": "Schedule outside carrier", "unschedule": "Unschedule load",
  "cell/color": "Color scheduler cell", "cell/format": "Format scheduler cell",
  "truck/off": "Change truck availability", "day-note": "Edit day note",
  "saved-report": "Save report", "saved-report/delete": "Delete report", "saved-report/list": "List saved reports",
  "freight": "Edit freight", "motive/sync-miles": "Sync Motive mileage",
  "internal-freight-rate": "Change internal freight rate",
  "internal-freight-rate/calculate": "Calculate internal freight charges",
  "transfer/create": "Mark transfer done", "transfer/delete": "Undo transfer", "transfer/edit": "Change a transfer", "transfer/line-miles": "Change a transfer",
  "sync-delivery-dates": "Sync delivery dates", "driver": "Add driver",
  "truck": "Add truck", "assign-truck": "Assign truck",
  "truck/driver": "Change truck driver", "driver/employee-no": "Set employee number", "driver/phone": "Set driver phone", "driver/delete": "Delete driver", "location": "Add location",
  "location-change/decide": "Decide a driver's Pick/Drop change", "driver-upload/done": "File a driver upload", "driver-upload/delete": "Delete a driver message", "driver-message/send": "Message a driver", "location-file/add": "Add a location photo or file", "location-file/delete": "Delete a location photo or file",
  "department": "Add department", "customer": "Add customer",
  "category": "Edit scheduler category", "sheet": "Change sheet",
  "sheet/cell": "Edit sheet cell", "sheet/shift": "Insert or delete sheet rows / columns", "grid/cell-fmt": "Format database cell",
  "row": "Edit database row", "row/custom": "Edit custom field",
  "grid/column": "Add database column", "grid/column/update": "Edit database column",
  "grid/column/delete": "Delete database column", "entity": "Add database",
  "entity/update": "Edit database", "entity/delete": "Delete database",
  "field": "Add database field", "field/update": "Edit database field",
  "field/rename-option": "Rename dropdown option",
  "field/delete": "Delete database field", "record": "Add database record",
  "record/update": "Edit database record", "record/delete": "Delete database record",
  "grid/row": "Add database row", "grid/row/delete": "Delete database row", "database/delete": "Delete archived database row",
  "database/archive": "Archive or restore database row",
  "grid/row/reorder": "Reorder database rows",
  "admin/order-number-settings": "Change order numbering",
  "sheets/push-driver-tabs": "Publish schedule", "sheets/publish-truck": "Publish one driver"
};
function dbNow() { return (window.DEPT12_DB && window.DEPT12_DB()) || {}; }
function findById(list, id) {
  for (var i = 0; i < (list || []).length; i++) if (list[i].id === id) return list[i];
  return null;
}
function orderSub(id) {
  var o = findById(dbNow().orders, id);
  if (!o) return "ext";
  return o.is_transfer ? "xfer" : (o.kind === "internal" ? "int" : "ext");
}
function tableSub(table, id) {
  if (table === "trucks" || table === "drivers") return "fleet";
  if (table === "locations") return "pickdrop";
  if (table === "departments") return "departments";
  if (table === "parties") { var p = findById(dbNow().parties, id); return p && p.is_broker ? "brokers" : "bagger"; }
  return null;
}
function gridSub(grid) { return grid === "external" ? "brokers" : grid; }
// Port of API_PERMISSIONS: which (section, sub) a route belongs to.
function scopeFor(route, d) {
  d = d || {};
  var s = {
    "order": ["orders", d.kind === "internal" ? "int" : "ext"],
    "order/ingest": ["orders", d.kind === "internal" ? "int" : "ext"],
    "internal-order": ["orders", "int"], "order/transfer": ["orders", "xfer"],
    "order/route": ["orders", orderSub(d.order_id)],
    "order/bill": ["billing", "bill"], "document": ["billing", "bill"],
    "document/attach": ["billing", "bill"], "document/delete": ["billing", "bill"], "document/unassign": ["billing", "bill"], "document/driver-visible": ["billing", "bill"], "ticker": ["dispatch", "sched"],
    "schedule": ["dispatch", "sched"], "load/carrier": ["dispatch", "sched"],
    "cell/color": ["dispatch", "sched"], "cell/format": ["dispatch", "sched"],
    "truck/off": ["dispatch", "sched"], "unschedule": ["dispatch", "sched"],
    "day-note": ["dispatch", "sched"],
    "driver": ["database", "fleet"], "truck": ["database", "fleet"],
    "assign-truck": ["database", "fleet"], "truck/driver": ["database", "fleet"], "driver/employee-no": ["database", "fleet"], "driver/phone": ["database", "fleet"], "driver/delete": ["database", "fleet"],
    "location": ["database", "pickdrop"], "department": ["database", "departments"],
    "location-change/decide": ["database", "pickdrop"], "location-file/add": ["database", "pickdrop"], "location-file/delete": ["database", "pickdrop"],
    "customer": ["database", d.kind === "external" ? "brokers" : "bagger"]
  }[route];
  if (s) return s;
  if (/^order\/(update|cancel|delete)$/.test(route)) return ["orders", orderSub(d.id)];
  if (route === "order/copy" || route === "freight") return ["orders", orderSub(d.order_id)];
  if (route === "row/custom" && d.table === "orders") return ["orders", orderSub(d.id)];
  if (/^(row|row\/custom|grid\/cell-fmt)$/.test(route)) return ["database", tableSub(d.table, d.id)];
  if (/^(grid\/row|grid\/row\/delete|database\/archive|grid\/row\/reorder)$/.test(route)) return ["database", gridSub(d.grid || "")];
  if (route === "record") return ["database", "custom:" + d.entity_id];
  if (route === "sheet/shift") return ["database", "sheet:" + d.id];
  if (route === "sheet/cell") return ["database", "sheet:" + d.sheet_id];
  if (/^admin\//.test(route)) return ["settings", "appearance"];
  return [null, null];
}
function histHeaders(route, d, extra) {
  d = d || {};
  var label = HISTORY_LABELS[route] ||
    route.split("/").pop().replace(/-/g, " ").replace(/\b\w/g, function (c) { return c.toUpperCase(); });
  var ident = d.rexius_order_no || d.broker_load_no;
  if (ident) label += " " + ident;
  var scope = scopeFor(route, d);
  var h = { "x-dept12-route": "/api/" + route, "x-dept12-label": label.replace(/[^\x20-\x7e]/g, "") };
  if (scope[0]) h["x-dept12-section"] = scope[0];
  if (scope[1]) h["x-dept12-sub"] = String(scope[1]);
  return Object.assign(h, extra || {});
}

// ── Reports → CSV (was _csv / _REPORT_LABELS in server.py) ────────────────
var REPORT_LABELS = {
  dump: {
    rexius_order_no: "Order #", department: "Department Code",
    pivot_department: "Pivot Department", kind: "Kind", is_transfer: "Is Transfer",
    broker_load_no: "Load #", po_number: "PU_PO", delivery_number: "Delivery #",
    customer: "Customer", customer_rexius_no: "Customer Rexius #",
    customer_phone: "Customer Phone", customer_ap_email: "Customer AP Email",
    customer_manager: "Customer Manager",
    broker: "Broker", broker_rexius_no: "Broker Rexius #", broker_phone: "Broker Phone",
    broker_ap_email: "Broker AP Email", broker_manager: "Broker Manager",
    pallet_count: "PAL", stage: "Stage", load_info: "Load Info",
    driver_note: "Driver Tab Note", tarp: "Tarp", curtain_van: "Curtain Van",
    order_date: "Ordered", release_date: "Released",
    requested_delivery_date: "Requested Delivery", delivery_date: "Delivered",
    billed_date: "Billed",
    scheduled_date: "Scheduled Date", slot: "Slot", load_status: "Load Status",
    route_mode: "Route Mode", pushed_at: "Pushed At",
    iso_year: "ISO Year", iso_week: "ISO Week", year_month: "Year-Month",
    season: "Season",
    truck_number: "Truck #", equipment_type: "Equipment Type",
    driver_name: "Driver", driver_color: "Driver Color",
    miles: "Miles", order_motive_miles: "Motive Miles",
    order_miles_adjusted: "Miles Adjusted",
    internal_freight_amount: "Transfer $", external_revenue_load: "External Revenue (Load)",
    orders_on_load: "Orders On Load", external_revenue_share: "External Revenue Share",
    is_carrier: "Is Carrier", carrier_name: "Carrier", carrier_cost: "Carrier Cost",
    pickup_name: "Pickup Name", pickup_address: "Pickup Address",
    pickup_city: "Pickup City", pickup_state: "Pickup State",
    pickup_zip: "Pickup Zip", pickup_phone: "Pickup Phone",
    delivery_name: "Delivery Name", delivery_address: "Delivery Address",
    delivery_city: "Delivery City", delivery_state: "Delivery State",
    delivery_zip: "Delivery Zip", delivery_phone: "Delivery Phone",
    customer_loc_city: "Customer Location City", customer_loc_state: "Customer Location State",
    customer_forklift: "Forklift", customer_timing_window: "Time Window",
    customer_standard_miles: "Standard Miles",
    rate_con_count: "Rate Con Count", pod_count: "POD Count",
    invoice_doc_count: "Invoice Doc Count", day_note: "Day Note"
  },
  freight: { truck_number: "Truck #", department: "Department", load_count: "Load Count", total_amount: "Total $" },
  mileage: { bucket: "Type", customer_or_dept: "Customer_Department", order_count: "Order Count",
             orders_with_miles: "Orders With Miles", total_miles: "Total Miles" },
  customers: {
    name: "Customer", address: "Address", city: "City", state: "State",
    forklift: "Forklift", timing_window: "Time Window", designation: "Designation",
    standard_miles: "Miles", miles_from_umatilla: "Umatilla Miles",
    is_umatilla: "Is Umatilla", appointment_note: "Dock Hours",
    notes: "Notes", phone: "Phone", manager_name: "Manager"
  },
  brokers: { name: "Broker", rexius_customer_no: "Rexius #", ap_email: "AP Email",
             phone: "Phone", manager_name: "Manager", notes: "Notes" },
  fleet: { truck: "Truck #", equipment_type: "Equipment Type", active: "Active", current_driver: "Driver" }
};
var REPORT_ORDER = ["orders", "loads", "missing_pod", "customers", "brokers", "fleet",
                    "customer_order_counts", "documents", "dump", "freight", "mileage"];
function csvOf(rep, labels) {
  var rows = rep && rep.rows && rep.rows.filter(function (r) { return r.stage !== "cancelled"; }), numeric = {};   // cancelled orders are never exported
  if (!rows || !rows.length) return "";
  (rep.numeric_columns || []).forEach(function (c) { numeric[c] = true; });
  var cols = Object.keys(rows[0]); labels = labels || {};
  function cell(v, c) {
    // Match Python's str() exactly: True/False, and numeric columns went
    // through float() so whole numbers print as "255.0".
    var s = v === null || v === undefined ? "" : v === true ? "True" : v === false ? "False"
      : typeof v === "object" ? JSON.stringify(v)
      : numeric[c] && Number.isInteger(Number(v)) ? String(Number(v)) + ".0"
      : numeric[c] ? String(Number(v))
      // Python isoformat always prints 6 microsecond digits; Postgres trims zeros.
      : typeof v === "string" ? v.replace(/^(\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.)(\d{1,5})(?=[+-]\d\d:\d\d$)/,
          function (m, a, f) { return a + (f + "00000").slice(0, 6); })
      : String(v);
    // a text value starting with = + - @ would run as a formula in Excel: show it as text instead
    if (!numeric[c] && /^[=+\-@\t\r]/.test(s) && !/^-?\d+(\.\d+)?$/.test(s)) s = "'" + s;
    return /[",\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
  }
  return [cols.map(function (c) { return labels[c] || c; }).join(",")]
    .concat(rows.map(function (r) { return cols.map(function (c) { return cell(r[c], c); }).join(","); }))
    .join("\n");
}
function buildReport(name, from, to) {
  if (name === "everything") {
    return REPORT_ORDER.reduce(function (p, k) {
      return p.then(function (out) {
        return buildReport(k).then(function (csv) { return out.concat(["### " + k.toUpperCase(), csv, ""]); });
      });
    }, Promise.resolve([])).then(function (parts) { return parts.join("\n"); });
  }
  return rpc("api_report", { p_name: name, p_from: from || null, p_to: to || null })
    .then(function (rows) { return csvOf(rows, REPORT_LABELS[name]); });
}

// ── Dashboard data: first load, then only what changed ────────────────────
// The first load (api_bootstrap_v2) leaves out 2025 spreadsheet history
// older than HISTORY_DAYS; loadHistory() fetches it when someone scrolls or
// jumps back that far. After that, every "bootstrap" asks the server only for
// rows changed since the last fetch (api_bootstrap_since) and merges them into
// the copy kept here. The big tables arrive packed as {c: [columns],
// r: [[values]]} and are unpacked back into normal row objects.
var HISTORY_DAYS = 90;
var FULL_REFRESH_MS = 10 * 60 * 1000;   // safety net: a complete reload at least this often
var BIG_TABLES = ["orders", "loads", "notes", "locations", "documents"];
var BOOT = null;          // { data, cursor, cutoff, history, at }
var BOOT_DIRTY = false;   // set after a failed save: the next load is a complete one
var HISTORY_PENDING = null;
var LEGACY_BOOT = false;  // the new functions aren't in the database yet: use api_bootstrap

function unpack(p) {
  if (!p || !p.r) return [];
  var cols = p.c || [];
  return p.r.map(function (vals) {
    var row = {};
    for (var i = 0; i < cols.length; i++) row[cols[i]] = vals[i];
    return row;
  });
}
function historyCutoff() {
  var d = new Date(); d.setDate(d.getDate() - HISTORY_DAYS);
  return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
}
// Newly added rows go where the full load would have put them.
var BIG_SORT = {
  orders: function (a, b) { return Date.parse(b.created_at) - Date.parse(a.created_at); },
  locations: function (a, b) { return String(a.name || "").localeCompare(String(b.name || "")); },
  documents: function (a, b) { return Date.parse(b.uploaded_at) - Date.parse(a.uploaded_at); }
};
function mergeRows(table, rows, deletedIds) {
  var list = BOOT.data[table], at = {}, added = false;
  list.forEach(function (r, i) { at[r.id] = i; });
  rows.forEach(function (r) {
    if (r.id in at) list[at[r.id]] = r;
    else { at[r.id] = list.length; list.push(r); added = true; }
  });
  if (deletedIds && deletedIds.length) {
    var gone = {};
    deletedIds.forEach(function (id) { gone[id] = true; });
    list = BOOT.data[table] = list.filter(function (r) { return !gone[r.id]; });
  }
  if (added && BIG_SORT[table]) list.sort(BIG_SORT[table]);
}
// What the app gets: fresh arrays each time, so nothing it does to them can
// touch the copy kept here.
function bootView() {
  var out = Object.assign({}, BOOT.data);
  BIG_TABLES.forEach(function (k) { out[k] = BOOT.data[k].slice(); });
  out.history_cutoff = BOOT.history ? null : BOOT.cutoff;
  return out;
}
function bootFull() {
  var cutoff = BOOT && BOOT.history ? null : historyCutoff();
  return rpc("api_bootstrap_v2", { d: { cutoff: cutoff } }).then(function (res) {
    var data = res.small || {};
    BIG_TABLES.forEach(function (k) { data[k] = unpack(res[k]); });
    BOOT = { data: data, cursor: res.cursor, cutoff: cutoff, history: !cutoff, at: Date.now() };
    BOOT_DIRTY = false;
    return bootView();
  });
}
function bootChanges() {
  return rpc("api_bootstrap_since", { d: { since: BOOT.cursor } }).then(function (res) {
    if (res.full) return bootFull();
    Object.assign(BOOT.data, res.small || {});
    BIG_TABLES.forEach(function (k) { mergeRows(k, unpack(res[k]), res.deleted && res.deleted[k]); });
    BOOT.cursor = res.cursor;
    return bootView();
  });
}
function loadBootstrap() {
  if (LEGACY_BOOT) return rpc("api_bootstrap", {});
  var load = (!BOOT || BOOT_DIRTY || Date.now() - BOOT.at > FULL_REFRESH_MS) ? bootFull() : bootChanges();
  return load.catch(function (err) {
    // If this page is published before the fast-loading SQL has been run in
    // Supabase, keep working the old way instead of breaking.
    if (!/api_bootstrap_(v2|since)|PGRST202|Could not find the function/i.test(String(err && err.message))) throw err;
    LEGACY_BOOT = true; BOOT = null;
    return rpc("api_bootstrap", {});
  });
}
// Adds the older history to the kept copy; resolves true if anything was
// fetched. The app follows it with api("bootstrap") to pick it up.
function loadHistory() {
  if (!BOOT || BOOT.history) return Promise.resolve(false);
  if (!HISTORY_PENDING) {
    HISTORY_PENDING = rpc("api_bootstrap_history", { d: { cutoff: BOOT.cutoff } }).then(function (res) {
      ["orders", "loads", "notes"].forEach(function (k) { mergeRows(k, unpack(res[k]), null); });
      BOOT.history = true;
      return true;
    }).finally(function () { HISTORY_PENDING = null; });
  }
  return HISTORY_PENDING;
}

// ── Route table ───────────────────────────────────────────────────────────
function viaRpc(fn) {
  return function (d, route) { return rpc(fn, { d: d || {} }, histHeaders(route, d)); };
}
function pick(d, keys) {
  var out = {};
  keys.forEach(function (k) { if (d[k] !== undefined) out[k] = d[k]; });
  return out;
}
// Order columns the main load (which lists orders' columns on the server) may leave out: appointments, rate and backhaul.
var RATE_FIELDS = ["backhaul", "external_rate", "external_rate_source", "external_rate_original"];
var APPT_FIELDS = ["pick_appt_text", "drop_appt_text"];
// The columns the main load leaves out of orders, each fetched with one small query. On the first load they are all asked for at
// the same time as the main load (nothing says yet which are missing); later loads ask only for the ones still missing, all at once.
var EXTRA_COLS = [
  { has: function (o) { return APPT_FIELDS[0] in o; },
    q: "orders?select=id," + APPT_FIELDS.join(",") + "&or=(" + APPT_FIELDS.map(function (f) { return f + ".not.is.null"; }).join(",") + ")",
    apply: function (orders, rows) { var byId = {}; rows.forEach(function (r) { byId[r.id] = r; });
      orders.forEach(function (o) { var r = byId[o.id]; APPT_FIELDS.forEach(function (f) { o[f] = r ? r[f] : null; }); }); } },
  { has: function (o) { return RATE_FIELDS[0] in o; },
    q: "orders?select=id," + RATE_FIELDS.join(",") + "&or=(backhaul.eq.true,external_rate.not.is.null)",
    apply: function (orders, rows) { var byId = {}; rows.forEach(function (r) { byId[r.id] = r; });
      orders.forEach(function (o) { var r = byId[o.id]; RATE_FIELDS.forEach(function (f) { o[f] = r ? r[f] : (f === "backhaul" ? false : null); }); }); } },
  // the Staging mark lives in autofill and someone else may have just changed it, so it is read on every load
  { always: true, q: "orders?select=id,autofill&autofill=not.is.null",
    apply: function (orders, rows) { var byId = {}; rows.forEach(function (r) { byId[r.id] = r.autofill; });
      orders.forEach(function (o) { o.autofill = byId[o.id] || null; }); } },
  // An Internal Freight load's own color (custom.color; the rest of custom isn't loaded): read on every load, like Staging
  { always: true, q: "orders?select=id,custom->>color&is_transfer=eq.true&custom->>color=like.%23*",     // "#…" only: the 2026 sheet import kept its cell colors there as FFRRGGBB
    apply: function (orders, rows) { var byId = {}; rows.forEach(function (r) { byId[r.id] = r.color; });
      orders.forEach(function (o) {
        if (byId[o.id]) o.custom = Object.assign({}, o.custom || {}, { color: byId[o.id] });
        else if (o.custom && o.custom.color) { o.custom = Object.assign({}, o.custom); delete o.custom.color; }
      }); } },
  { has: function (o) { return "miles_confirmed_at" in o; },
    q: "orders?select=id,miles_confirmed_at&miles_confirmed_at=not.is.null",
    apply: function (orders, rows) { var byId = {}; rows.forEach(function (r) { byId[r.id] = r.miles_confirmed_at; });
      orders.forEach(function (o) { o.miles_confirmed_at = byId[o.id] || null; }); } },
  // Curtain Van (orders.curtain_van, 2026-12-03_04): only the ticked orders come back
  { has: function (o) { return "curtain_van" in o; },
    q: "orders?select=id&curtain_van=is.true",
    apply: function (orders, rows) { var on = {}; rows.forEach(function (r) { on[r.id] = true; });
      orders.forEach(function (o) { o.curtain_van = !!on[o.id]; }); } }
];
/* Tell every driver / bag plant page that's open that a new schedule is out (Supabase Realtime, channel "schedule-published").
   They then check the publish time and reload the schedule within a second or two; the ping itself changes nothing, so a
   stray one only costs them one small read. If it doesn't get through, the pages still check every 2 minutes. */
function publishPing(at) {
  accessToken().then(function (tok) {
    return fetch(SB_URL + "/realtime/v1/api/broadcast", { method: "POST",
      headers: { "apikey": SB_KEY, "Authorization": "Bearer " + tok, "Content-Type": "application/json" },
      body: JSON.stringify({ messages: [{ topic: "schedule-published", event: "published", payload: { at: at || new Date().toISOString() } }] }) });
  }).catch(function () { /* the 2-minute check covers it */ });
}
/* A detail drivers see on a load changed (a number, the Dispatch Note, an appointment, Tarp / Curtain Van): open driver pages
   fetch the live details right away (driver.js liveDetails). Several edits close together send one signal. */
var PUB_COPY = { at: null, data: null };   // the latest published copy, kept until a newer one is published
var LIVE_FIELDS = ["po_number", "delivery_number", "broker_load_no", "rexius_order_no", "driver_note", "pick_appt_text", "drop_appt_text", "tarp", "curtain_van"];
var DETAILS_PING = null;
function detailsPing() {
  clearTimeout(DETAILS_PING);
  DETAILS_PING = setTimeout(function () {
    accessToken().then(function (tok) {
      return fetch(SB_URL + "/realtime/v1/api/broadcast", { method: "POST",
        headers: { "apikey": SB_KEY, "Authorization": "Bearer " + tok, "Content-Type": "application/json" },
        body: JSON.stringify({ messages: [{ topic: "schedule-published", event: "details", payload: { at: new Date().toISOString() } }] }) });
    }).catch(function () { /* the drivers' 2-minute check covers it */ });
  }, 1200);
}
function extraRows(q) { return rest("GET", q).catch(function () { return null; }); }
function loadWithColumns() {
  var early = !BOOT ? EXTRA_COLS.map(function (c) { return extraRows(c.q); }) : null;
  return loadBootstrap().then(function (d) {
    var orders = d && d.orders;
    if (!orders || !orders.length) return d;
    return Promise.all(EXTRA_COLS.map(function (c, i) {
      // Every order must have these, not just the first: a changed order that came back from the "since" load has none of
      // them, and showed Rate / Backhaul / appointments blank (a later route edit then saved the blanks for real).
      if (!c.always && orders.every(c.has)) return null;
      return early ? early[i] : extraRows(c.q);
    })).then(function (res) { res.forEach(function (rows, i) { if (rows) EXTRA_COLS[i].apply(orders, rows); }); return d; });
  }).then(function (d) {
    // A date's note for drivers (day_notes.driver_text, 2026-12-16_01): the first load only sends the private note, so this is
    // read beside it. Before that SQL is run the column isn't there and nothing is added.
    if (!d || !Array.isArray(d.day_notes)) return d;
    return extraRows("day_notes?select=id,note_date,driver_text&driver_text=not.is.null").then(function (rows) {
      if (!rows) return d;
      var by = {}; rows.forEach(function (r) { by[String(r.note_date).slice(0, 10)] = r; });
      d.day_notes.forEach(function (n) { var k = String(n.note_date).slice(0, 10); n.driver_text = by[k] ? by[k].driver_text : null; delete by[k]; });
      Object.keys(by).forEach(function (k) { d.day_notes.push({ id: by[k].id, note_date: k, text: "", driver_text: by[k].driver_text }); });
      return d;
    });
  }).then(function (d) {
    // A place's ZIP (locations.postal_code): the load does not send it, so a ZIP typed in the side window saved but was gone
    // again after the next reload. Read beside the load, every time, and set on every place (blank when it has none).
    if (!d || !Array.isArray(d.locations)) return d;
    return extraRows("locations?select=id,postal_code&postal_code=not.is.null").then(function (rows) {
      if (!rows) return d;
      var zip = {}; rows.forEach(function (r) { zip[r.id] = r.postal_code; });
      d.locations.forEach(function (l) { l.postal_code = zip[l.id] || null; });
      return d;
    });
  });
}
/* What Publish Schedule sends, for a start date and a number of days: { payload, raw }. Also used by Publish one driver. */
/* When each truck's part of the schedule last changed: { truck id: ISO time } (2026-12-11), saved in the published copy. The
   dashboard's driver activity says "Seen" for a driver who opened the schedule after THEIR part last changed, so a publish that
   didn't touch their loads doesn't turn them "Old". A truck's part = its own tab, its Current Week column, and the paperwork and
   Tarp / Curtain Van flags of its orders. Unchanged since the copy drivers had: that copy's time for it (or the copy's own time). */
// JSON with keys sorted at every level: the database stores the published copy with its keys in its own order
function stableJson(v) {
  if (Array.isArray(v)) return "[" + v.map(stableJson).join(",") + "]";
  if (v && typeof v === "object") return "{" + Object.keys(v).sort().map(function (k) { return JSON.stringify(k) + ":" + stableJson(v[k]); }).join(",") + "}";
  return JSON.stringify(v === undefined ? null : v);
}
function truckSigs(pub) {
  var p = (pub && pub.payload) || {}, raw = (pub && pub.raw) || {}, sig = {}, oids = {};
  // only today and later, and only rows with something in them: the window rolling forward a day (a past day dropping off, an
  // empty day added) is not a change for anyone
  var d0 = new Date(), today = d0.getFullYear() + "-" + String(d0.getMonth() + 1).padStart(2, "0") + "-" + String(d0.getDate()).padStart(2, "0");
  var live = function (rows) {
    return (rows || []).filter(function (x) {
      if (!x || String(x.date || "") < today) return false;
      return Object.keys(x).some(function (k) { return k !== "date" && k !== "slot" && x[k] !== "" && x[k] != null && x[k] !== false; });
    });
  };
  (raw.loads || []).forEach(function (l) { if (l.truck_id && String(l.scheduled_date || "") >= today) (oids[l.truck_id] = oids[l.truck_id] || []).push.apply(oids[l.truck_id], l.order_ids || []); });
  (p.drivers || []).forEach(function (t) {
    if (!t || !t.truck_id) return;
    var cw = (p.current_week || []).filter(function (c) { return c.truck_id === t.truck_id; })[0] || null;
    var ids = (oids[t.truck_id] || []).concat(live(t.rows).map(function (x) { return x.drop || x.pick; }).filter(Boolean)).sort();
    sig[t.truck_id] = stableJson([live(t.rows), t.driver, t.truck, t.equipment_type, t.driver_color, live(cw && cw.rows), cw && cw.header,
      ids.map(function (id) { return [id, (p.docs || {})[id] || null, (p.order_flags || {})[id] || null]; })]);
  });
  return sig;
}
function truckChangedAt(b, prev) {
  var now = new Date().toISOString(), out = {}, a = truckSigs({ payload: b.payload, raw: b.raw });
  var was = prev ? truckSigs(prev.data) : {}, wasAt = (prev && prev.data && prev.data.payload && prev.data.payload.truck_changed_at) || {};
  Object.keys(a).forEach(function (tid) { out[tid] = prev && was[tid] === a[tid] ? (wasAt[tid] || prev.at) : now; });
  return out;
}
/* Publish settings: some drivers get their own number of days ({ truck id: days }). Builds everyone's copy (base), one more
   copy per different number of days, and "merged": what drivers end up with once each of those drivers' tabs is swapped in
   (their rows and days; their loads and orders added to the raw list). -> { base, own: { truck id: { build, who } }, merged } */
function buildPublishOwn(start, days, truckDays) {
  var want = {}, counts = {};
  Object.keys(truckDays || {}).forEach(function (tid) {
    var n = parseInt(truckDays[tid], 10);
    if (n >= 1 && n <= 14 && n !== days) { want[tid] = n; counts[n] = 1; }
  });
  var ns = Object.keys(counts);
  return Promise.all([buildPublish(start, days)].concat(ns.map(function (n) { return buildPublish(start, +n); }))).then(function (bs) {
    var base = bs[0], byN = {}, own = {};
    ns.forEach(function (n, i) { byN[n] = bs[i + 1]; });
    var merged = { payload: Object.assign({}, base.payload), raw: Object.assign({}, base.raw) };
    var drivers = (base.payload.drivers || []).slice(), loads = ((base.raw && base.raw.loads) || []).slice(), orders = ((base.raw && base.raw.orders) || []).slice();
    var haveL = {}, haveO = {};
    loads.forEach(function (l) { haveL[l.id] = 1; }); orders.forEach(function (o) { haveO[o.id] = 1; });
    Object.keys(want).forEach(function (tid) {
      var b = byN[want[tid]], i = -1, tab = null;
      drivers.forEach(function (x, k) { if (x.truck_id === tid) i = k; });
      ((b.payload && b.payload.drivers) || []).forEach(function (x) { if (x.truck_id === tid) tab = x; });
      if (i < 0 || !tab) return;                       // not on the drivers' page (no tab to give days to)
      own[tid] = { build: b, who: tab.driver || tab.truck || "" };
      drivers[i] = Object.assign({}, tab, { dates: b.payload.dates, slots_per_day: b.payload.slots_per_day, day_slots: b.payload.day_slots });
      var oids = {};
      ((b.raw && b.raw.loads) || []).forEach(function (l) {
        if (l.truck_id !== tid) return;
        (l.order_ids || []).forEach(function (id) { oids[id] = 1; });
        if (!haveL[l.id]) { haveL[l.id] = 1; loads.push(l); }
      });
      ((b.raw && b.raw.orders) || []).forEach(function (o) { if (oids[o.id] && !haveO[o.id]) { haveO[o.id] = 1; orders.push(o); } });
      ["docs", "order_flags"].forEach(function (col) {
        var add = (b.payload && b.payload[col]) || {}, cur = merged.payload[col] = Object.assign({}, merged.payload[col] || {});
        Object.keys(add).forEach(function (id) { if (oids[id] && !(id in cur)) cur[id] = add[id]; });
      });
    });
    merged.payload.drivers = drivers; merged.raw.loads = loads; merged.raw.orders = orders;
    return { base: base, own: own, merged: merged };
  });
}
function buildPublish(start, days) {
  var raw = null;
  var capture = function (fn, args) {
    return rpc(fn, args).then(function (r) {
      if (fn === "driver_week_data") {
        raw = r;
        // An Internal Freight load with its own color (custom.color, set in the dashboard) shows that color, not its department's.
        var own = {};
        (dbNow().orders || []).forEach(function (o) { var c = o.is_transfer && o.custom && o.custom.color; if (c && /^#[0-9a-f]{6}$/i.test(c)) own[o.id] = c; });
        ((r && r.orders) || []).forEach(function (o) { if (own[o.id]) o.transfer_department_color = own[o.id]; });
      }
      return r;
    });
  };
  return window.Dept12BuildSchedule({ start_date: start, days: days }, capture).then(function (payload) {
    // Paperwork marked "Show To Driver": { order id: [{ id, name, path, type }] }. The driver page opens it from the load.
    payload.docs = {};
    (dbNow().documents || []).forEach(function (x) {
      var ef = x.extracted_fields, nm = x.original_filename || x.storage_path || "";
      if (!x.order_id || !x.storage_path || !ef || ef.driver_visible !== true || !/\.pdf$/i.test(nm)) return;
      (payload.docs[x.order_id] = payload.docs[x.order_id] || []).push({ id: x.id, name: x.original_filename || "Paperwork", path: x.storage_path, type: x.doc_type || "" });
    });
    // Tarp / Curtain Van for each published load: { order id: { tarp, curtain_van } }. The driver and bag plant pages show them as
    // TARP / CURTAIN VAN boxes (the published order rows keep only a fixed list of fields, so these ride here, like the paperwork).
    payload.order_flags = {};
    var pubIds = {}; ((raw && raw.orders) || []).forEach(function (o) { pubIds[o.id] = true; });
    (dbNow().orders || []).forEach(function (o) {
      if (!pubIds[o.id] || !(o.tarp || o.curtain_van)) return;
      payload.order_flags[o.id] = { tarp: !!o.tarp, curtain_van: !!o.curtain_van };
    });
    // A date's note for drivers ({ date: text }), for the days being published. The private date note never goes out.
    payload.day_notes = {};
    var inDays = {}; (payload.dates || []).forEach(function (x) { inDays[String(x).slice(0, 10)] = 1; });
    (dbNow().day_notes || []).forEach(function (n) {
      var k = String(n.note_date).slice(0, 10), t = String(n.driver_text || "").trim();
      if (t && inDays[k]) payload.day_notes[k] = t;
    });
    // The Drivers See From date and Days this was published with, so every dispatcher's dashboard can show the same window.
    payload.dash_window = { start_date: start || null, days: days == null ? null : days };
    return { payload: payload, raw: raw };
  });
}
var ROUTES = {
  "bootstrap": loadWithColumns,
  "order": viaRpc("api_order_create"),
  "order/ingest": viaRpc("api_order_ingest"),
  "internal-order": viaRpc("api_internal_order_add"),
  "order/transfer": viaRpc("api_transfer_order_add"),
  "order/update": viaRpc("api_order_update"),
  "order/route": viaRpc("api_order_route_save"),
  "order/cancel": viaRpc("api_order_cancel"),
  "order/copy": viaRpc("api_order_copy"),
  "order/delete": function (d, route) {
    return rpc("api_order_delete", { d: d }, histHeaders(route, d)).then(function (r) {
      return storageRemove(r.storage_paths).then(function () { return { id: r.id }; });
    });
  },
  "order/bill": function (d, route) {
    var billed = d.billed === undefined ? true : !!d.billed;
    return rest("PATCH", "orders?id=eq." + encodeURIComponent(d.id) + "&select=id,billed_date",
                { billed_date: billed ? new Date().toISOString() : null }, histHeaders(route, d)).then(one);
  },

  // Documents: the RPC owns the row + D7 matching; the bytes go to Storage.
  "document": function (d, route) {
    var meta = Object.assign({}, d); delete meta.b64;
    return rpc("api_document_save", { d: meta }, histHeaders(route, d)).then(function (row) {
      var type = mimeFor(row.original_filename);
      return storageUpload(row.storage_path, blobFromB64(d.b64 || "", type), type).then(function () { return row; },
        function (err) {
          // Compensate: never leave a documents row pointing at no file.
          return rest("DELETE", "documents?id=eq." + row.id, undefined, histHeaders(route, d), "return=minimal")
            .then(function () { throw err; }, function () { throw err; });
        });
    });
  },
  "document/attach": function (d, route) {
    var doc = findById(dbNow().documents, d.id);
    var from = doc && doc.storage_path;
    var get = from ? Promise.resolve(from)
      : rest("GET", "documents?id=eq." + encodeURIComponent(d.id) + "&select=storage_path").then(function (rows) {
          if (!rows || !rows.length) throw new Error("document not found");
          return rows[0].storage_path;
        });
    return get.then(function (oldPath) {
      var newPath = d.order_id + "/" + oldPath.split("/").pop();
      var moved = newPath === oldPath ? Promise.resolve(false) : storageMove(oldPath, newPath).then(function () { return true; });
      return moved.then(function (didMove) {
        return rpc("api_document_attach", { d: Object.assign({}, d, { storage_path: newPath }) }, histHeaders(route, d))
          .catch(function (err) {
            if (!didMove) throw err;
            return storageMove(newPath, oldPath).then(function () { throw err; }, function () { throw err; });
          });
      });
    });
  },
  // Take a document off its load (a wrong auto-match): it moves back to
  // Unmatched documents, file and all. Nothing is deleted.
  "document/unassign": function (d, route) {
    return rest("GET", "documents?id=eq." + encodeURIComponent(d.id) + "&select=storage_path").then(function (rows) {
      if (!rows || !rows.length) throw new Error("document not found");
      var oldPath = rows[0].storage_path, newPath = "unmatched/" + oldPath.split("/").pop();
      var moved = newPath === oldPath ? Promise.resolve(false) : storageMove(oldPath, newPath).then(function () { return true; });
      return moved.then(function (didMove) {
        return rest("PATCH", "documents?id=eq." + encodeURIComponent(d.id),
          { order_id: null, load_id: null, load_stop_id: null, matched_by: "unmatched", matched_at: null, storage_path: newPath },
          histHeaders(route, d)).then(one).catch(function (err) {
            if (!didMove) throw err;
            return storageMove(newPath, oldPath).then(function () { throw err; }, function () { throw err; });
          });
      });
    });
  },
  // "Show To Driver": the flag lives in the document's own extracted_fields; the caller sends the whole updated object.
  "document/driver-visible": function (d, route) {
    return rest("PATCH", "documents?id=eq." + encodeURIComponent(d.id), { extracted_fields: d.extracted_fields || {} }, histHeaders(route, d)).then(one);
  },
  "document/delete": function (d, route) {
    return rpc("api_document_delete", { d: d }, histHeaders(route, d)).then(function (r) {
      return storageRemove([r.storage_path]).then(function () { return { ok: true, id: r.id }; });
    });
  },

  "schedule": viaRpc("api_schedule"),
  "load/carrier": viaRpc("api_load_carrier"),
  "cell/color": viaRpc("api_cell_color"),
  "cell/format": viaRpc("api_cell_format"),
  "truck/off": viaRpc("api_truck_off"),
  "unschedule": viaRpc("api_unschedule"),
  "day-note": viaRpc("api_day_note"),
  "category": viaRpc("api_category"),
  "freight": viaRpc("api_freight"),
  "internal-freight-rate": viaRpc("api_internal_freight_rate_save"),
  "sync-delivery-dates": viaRpc("api_sync_delivery_dates"),
  // The Reports data: api_report_rows (adds the order id, rate and backhaul columns) once its SQL has been run,
  // otherwise the plain Export Everything report.
  // Live updates: look for what someone else changed since the last fetch (the History log), fold it into the kept copy, and say
  // whether anything changed and which orders. The app then redraws from that copy (a normal "bootstrap").
  "bootstrap/poll": function () {
    if (LEGACY_BOOT || !BOOT) return Promise.resolve({ changed: false, orders: [] });
    // After a failed call the kept copy may be behind: ask for a complete reload instead of going quiet until the next save.
    if (BOOT_DIRTY) return Promise.resolve({ changed: true, orders: [], all: true });
    var before = BOOT.cursor;
    return rpc("api_bootstrap_since", { d: { since: before } }).then(function (res) {
      if (res.full) return bootFull().then(function () { return { changed: true, orders: [], all: true }; });
      var ids = {}, any = false;
      BIG_TABLES.forEach(function (k) {
        var rows = unpack(res[k]), gone = (res.deleted && res.deleted[k]) || [];
        if (rows.length || gone.length) any = true;
        if (k === "orders") { rows.forEach(function (r) { ids[r.id] = 1; }); gone.forEach(function (id) { ids[id] = 1; }); }
        mergeRows(k, rows, gone);
      });
      // a small table that changed comes back in res.small. (The cursor is the server's clock, so it is new on every call and
      // says nothing about changes: comparing it made every 4-second check look like a change and reloaded everything.)
      if (res.small && typeof res.small === "object" && Object.keys(res.small).length) any = true;
      Object.assign(BOOT.data, res.small || {});
      BOOT.cursor = res.cursor;
      return { changed: any, orders: Object.keys(ids) };
    });
  },
  "report-rows": function () {
    // Cancelled orders stay on file but are never counted in any report.
    return rpc("api_report_rows", {}).catch(function () { return rpc("api_report", { p_name: "dump", p_from: null, p_to: null }); })
      .then(function (j) { if (j && j.rows) j.rows = j.rows.filter(function (r) { return r.stage !== "cancelled"; }); return j; });
  },
  "saved-report/list": viaRpc("api_saved_report_list"),
  "saved-report": viaRpc("api_saved_report_save"),
  "saved-report/delete": viaRpc("api_saved_report_delete"),
  // Motive truck-days: pull from Motive (Edge Function motive-days), save to / read from Supabase (motive_daily).
  "motive/unidentified": function (d) { return edgeFunction("motive-sync", Object.assign({ mode: "unidentified" }, d || {})); },
  "motive/days": function (d) { return edgeFunction("motive-sync", Object.assign({ mode: "days" }, d || {})); },
  "motive/days-save": function (d) { return rpc("api_motive_days_save", { d: d || {} }); },
  "motive/days-list": function (d) { return rpc("api_motive_days_list", { d: d || {} }); },
  "transfer/list": function (d) { return rpc("api_transfer_list", { d: d || {} }); },
  "transfer/lines": function (d) { return rpc("api_transfer_lines", { d: d || {} }); },
  "transfer/create": viaRpc("api_transfer_create"),
  "transfer/delete": viaRpc("api_transfer_delete"),
  "transfer/edit": viaRpc("api_transfer_edit"),
  "transfer/line-miles": function (d, route) {
    return rest("PATCH", "transfer_batch_orders?order_id=eq." + encodeURIComponent(d.order_id) + "&select=order_id,miles", { miles: d.miles }, histHeaders(route, d))
      .then(function (rows) { if (!rows || !rows.length) throw new Error("That order is not in a batch any more. Reload and try again."); return rows[0]; });
  },
  // Publish Schedule: builds what drivers and the bag plant see (the same data the
  // old Google push built, now read-only) and saves it as the latest published copy.
  "sheets/push-driver-tabs": function (d) {
    d = d || {};
    // the copy drivers have now (or nothing): which trucks' parts this publish actually changes
    var prev = rpc("public_published_at", {}).then(function (ts) {
      if (!ts) return null;
      return rpc("public_published_schedule", {}).then(function (p) { return p ? { at: ts, data: p } : null; });
    }).catch(function () { return null; });
    // d.truck_days = { truck id: days } for drivers on their own number of days (Publish settings). Everyone is published as
    // usual; then each of those drivers' tabs is swapped for their own days, the way Publish One Driver does (api_publish_truck).
    return Promise.all([buildPublishOwn(d.start_date, d.days, d.truck_days), prev]).then(function (r) {
      var b = r[0].base, own = r[0].own;
      // "last changed" is worked out on the copy drivers end up with (own days included), so a driver on their own days
      // isn't marked changed by every publish
      b.payload.truck_changed_at = truckChangedAt(r[0].merged, r[1]);
      return rpc("api_publish_schedule", { d: { payload: b.payload, raw: b.raw } }).then(function (res) {
        var out = { pushed: b.payload.drivers.map(function (x) { return x.truck; }), week_start: b.payload.week_start,
                    published_at: res && res.published_at, own_days: [], own_failed: [] };
        return Object.keys(own).reduce(function (p, tid) {
          return p.then(function () {
            return rpc("api_publish_truck", { d: { truck_id: tid, tab: own[tid].build, cw: b } }).then(function (tr) {
              if (tr && tr.published_at) out.published_at = tr.published_at;
              out.own_days.push(tid);
            }, function (err) { out.own_failed.push({ truck_id: tid, who: own[tid].who, error: (err && err.message) || String(err) }); });
          });
        }, Promise.resolve()).then(function () { publishPing(out.published_at); return out; });
      });
    });
  },
  // (truckChangedAt, above: when each truck's part last changed, kept in the published copy for the dashboard's "last seen")
  // Publish one driver: their tab is built for the days picked in the popup ({ truck_id, start_date, days }), and their
  // Current Week column for the days everyone has now. The server swaps in only this truck's parts (api_publish_truck).
  "sheets/publish-truck": function (d) {
    d = d || {};
    return rpc("public_published_schedule", {}).then(function (pub) {
      if (!pub || !pub.payload) throw new Error("Nothing is published yet. Use Publish Schedule first.");
      var w = pub.payload.dash_window || {}, start = w.start_date || pub.payload.week_start, days = w.days != null ? w.days : pub.payload.days;
      return Promise.all([buildPublish(d.start_date, d.days), buildPublish(start, days)]).then(function (b) {
        return rpc("api_publish_truck", { d: { truck_id: d.truck_id, tab: b[0], cw: b[1] } });
      });
    }).then(function (res) { publishPing(res && res.published_at); return res; });
  },
  // The publish counter: what drivers have now (the latest published copy, downloaded again only when a newer publish exists)
  // and what Publish Schedule would send right now. The dashboard compares the two (pubDiff in app.js).
  "publish/compare": function (d) {
    d = d || {};
    return rpc("public_published_at", {}).then(function (ts) {
      if (!ts) return { pub: null };
      var have = PUB_COPY.at === ts && PUB_COPY.data ? Promise.resolve(PUB_COPY.data)
        : rpc("public_published_schedule", {}).then(function (p) { PUB_COPY = { at: ts, data: p }; return p; });
      // drivers on their own number of days are built with their days, the way the publish sends them
      return Promise.all([have, buildPublishOwn(d.start_date, d.days, d.truck_days)]).then(function (r) { return { pub: r[0], now: r[1].merged }; });
    });
  },
  // What drivers did: notes, scans, and when each truck last looked (plus the last publish time).
  "driver/activity": function (d) {
    return Promise.all([
      rpc("api_driver_activity", { d: d || {} }),
      rest("GET", "published_schedules?select=published_at,win:payload->dash_window&payload->partial=is.null&order=published_at.desc&limit=1")
        .catch(function () { return []; })
    ]).then(function (r) {
      var out = r[0] || {}, last = r[1] && r[1][0];
      out.last_publish = last ? last.published_at : null; out.last_window = last ? last.win || null : null; return out;
    });
  },
  "driver/scan-bill": function (d) { return rpc("api_scan_bill_set", { d: d || {} }); },
  // Mark driver notes / scans as read (the person-icon menu). {ids: [...]}
  "driver/read": function (d) { return rpc("api_driver_activity_read", { d: d || {} }); },

  // Fleet / directory
  "driver": function (d, route) {
    return rest("POST", "drivers", { full_name: d.full_name, color: d.color === undefined ? null : d.color },
                histHeaders(route, d)).then(one);
  },
  "truck": viaRpc("api_truck_add"),
  "assign-truck": function (d, route) { return rpc("api_assign_truck", { d: d || {} }, histHeaders(route, d)).then(function (r) { BOOT_DIRTY = true; return r; }); },
  "truck/driver": function (d, route) { return rpc("api_truck_driver", { d: d || {} }, histHeaders(route, d)).then(function (r) { BOOT_DIRTY = true; return r; }); },
  // Former drivers (Active = false are left out of the normal load): [{id, full_name, employee_no, phone, last_day, truck}]
  "driver/former": function () {
    return rest("GET", "drivers?active=eq.false&select=id,full_name,employee_no,phone&order=full_name.asc").then(function (rows) {
      rows = rows || [];
      if (!rows.length) return [];
      var ids = rows.map(function (r) { return r.id; }).join(",");
      return rest("GET", "driver_truck_assignments?driver_id=in.(" + ids + ")&select=driver_id,effective_to,truck_id&order=effective_to.desc.nullsfirst")
        .then(function (as) { return as || []; }, function (e) { try { console.warn("former drivers: last day not readable", e && e.message); } catch (x) {} return []; })
        .then(function (as) {
          return rows.map(function (r) {
            var a = as.filter(function (x) { return x.driver_id === r.id; })[0];
            return { id: r.id, full_name: r.full_name, employee_no: r.employee_no || "", phone: r.phone || "",
                     last_day: a && a.effective_to || "", truck_id: a && a.truck_id || "" };
          });
        });
    });
  },
  // The banner typed on the Current Week bar (drivers' page and bag plant page).
  "ticker": viaRpc("api_ticker_set"),
  // What drivers sent: changes to Pick/Drop locations waiting for approval, and Send To Office uploads (supabase/sql/2026-11-20_03).
  "driver-inbox": function () {
    return Promise.all([
      rest("GET", "location_change_requests?status=eq.pending&order=created_at.desc&limit=200"),
      rest("GET", "driver_uploads?status=eq.new&order=created_at.desc&limit=200")
    ]).then(function (r) { return { changes: r[0] || [], uploads: r[1] || [] }; },
      function (e) { if (/location_change_requests|driver_uploads|does not exist|schema cache/i.test(e.message || "")) return { changes: [], uploads: [], missing: true }; throw e; });
  },
  "location-change/decide": viaRpc("api_location_change_decide"),
  "driver-upload/done": viaRpc("api_driver_upload_done"),
  // Address autofill for a new Pick/Drop location: OpenRouteService through the Supabase function "ors" (it holds the key).
  "address/lookup": function (d) { return edgeFunction("ors", { action: "find", text: d.text }); },
  // The office writes to a driver (supabase/sql/2026-12-01_03): {emp, driver_name, truck, note, by, client_id}.
  "driver-message/send": viaRpc("api_driver_message_send"),
  // The Messages window: every message a driver sent (Message Office), read or not, oldest first.
  "driver-messages": function () {
    return rest("GET", "driver_uploads?order=created_at.asc&limit=2000").catch(function (e) {
      if (/driver_uploads|does not exist|schema cache/i.test(e.message || "")) return []; throw e;
    });
  },
  // Delete a message. Its photos are removed too, unless they were attached to an order or saved to a Pick/Drop site (d.paths lists the ones to remove).
  "driver-upload/delete": function (d, route) {
    return rest("DELETE", "driver_uploads?id=eq." + encodeURIComponent(d.id), undefined, histHeaders(route, d), "return=minimal").then(function () {
      if (!d.paths || !d.paths.length) return;
      return sbFetch("/storage/v1/object/location-files", { method: "DELETE", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ prefixes: d.paths }) }).catch(function () { /* the message is gone; a leftover file is harmless */ });
    });
  },
  // A Pick/Drop location's photos and files (the location_files list, files in the "location-files" bucket).
  "location-files": function (d) {
    return rest("GET", "location_files?location_id=eq." + encodeURIComponent(d.location_id) + "&order=created_at.desc");
  },
  "location-file/add": function (d, route) {
    var name = String(d.name || "file").replace(/[^\w.\-]+/g, "_").slice(-80) || "file";
    var path = "loc/" + d.location_id + "/" + Date.now() + "-" + name;
    return sbFetch("/storage/v1/object/location-files/" + objectPath(path), {
      method: "POST", headers: { "Content-Type": d.blob.type || "application/octet-stream", "x-upsert": "false" }, body: d.blob
    }).then(function () {
      return rest("POST", "location_files", { location_id: d.location_id, storage_path: path, file_name: d.name || name,
        mime_type: d.blob.type || null, kind: /pdf$/i.test(d.blob.type || "") || /\.pdf$/i.test(d.name || "") ? "document" : "photo",
        uploaded_by: d.by || null }, histHeaders(route, d)).then(one);
    });
  },
  "location-file/delete": function (d, route) {
    return rest("DELETE", "location_files?id=eq." + encodeURIComponent(d.id), undefined, histHeaders(route, d), "return=minimal").then(function () {
      return sbFetch("/storage/v1/object/location-files", { method: "DELETE", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ prefixes: [d.path] }) }).catch(function () { /* the list entry is gone; a leftover file is harmless */ });
    });
  },
  "location-file/url": function (d) { return storedFileUrl("location-file:" + d.path).then(function (u) { return { url: u }; }); },
  "ticker/get": function (d) { return rpc("api_ticker_get", { d: d || {} }); },
  "driver/employee-nos": function (d) { return rpc("api_driver_employee_nos", { d: d || {} }); },
  "driver/employee-no": viaRpc("api_driver_employee_no_set"),
  "driver/phone": viaRpc("api_driver_phone_set"),
  "driver/delete": viaRpc("api_driver_delete"),
  "location": function (d, route) {
    return rest("POST", "locations",
      pick(d, ["name", "address", "city", "state", "postal_code", "phone", "appointment_note", "notes"]),
      histHeaders(route, d)).then(one);
  },
  "department": function (d, route) {
    return rest("POST", "departments", { name: d.name }, histHeaders(route, d)).then(one);
  },
  "customer": viaRpc("api_customer_add"),

  // Database grids, custom databases, in-app sheets (not Google Sheets)
  // The database function reads the edited fields straight off the request
  // ({table, id, name: ...}); the app sends them under "values". Send both so
  // a rename (or any grid edit) actually lands.
  "row": function (d, route) {
    return rpc("api_row_update", { d: Object.assign({}, d.values || {}, d) }, histHeaders(route, d));
  },
  "row/custom": viaRpc("api_row_custom"),
  "grid/cell-fmt": viaRpc("api_grid_cell_fmt"),
  "grid/column": viaRpc("api_grid_column_add"),
  "grid/column/update": viaRpc("api_grid_column_update"),
  "grid/column/delete": viaRpc("api_grid_column_delete"),
  "entity": viaRpc("api_entity_create"),
  "entity/update": viaRpc("api_entity_update"),
  "entity/delete": viaRpc("api_entity_delete"),
  "field": viaRpc("api_field_create"),
  "field/update": viaRpc("api_field_update"),
  "field/rename-option": viaRpc("api_field_rename_option"),
  "field/delete": viaRpc("api_field_delete"),
  "record": viaRpc("api_record_create"),
  "record/update": viaRpc("api_record_update"),
  "record/delete": function (d, route) {
    return rest("DELETE", "records?id=eq." + encodeURIComponent(d.id), undefined, histHeaders(route, d), "return=minimal")
      .then(function () { return { ok: true }; });
  },
  "grid/row": viaRpc("api_grid_row_add"),
  "grid/row/delete": viaRpc("api_grid_row_delete"),
  "database/delete": viaRpc("api_database_delete"),
  "database/archive": viaRpc("api_database_archive"),
  "grid/row/reorder": viaRpc("api_grid_row_reorder"),
  "sheet": viaRpc("api_sheet"),
  "sheet/cell": viaRpc("api_sheet_cell"),
  "sheet/shift": viaRpc("api_sheet_shift"),

  // Settings
  "admin/order-number-settings": viaRpc("api_order_number_settings_save"),

  // History and reports
  "history": function (d, route, q) {
    return rpc("api_history_list", { p_limit: parseInt(q.limit || "60", 10),
                                     p_before: q.before ? parseInt(q.before, 10) : null });
  },
  "history/preview": function (d) { return rpc("api_history_preview", { d: d }); },
  "history/revert": function (d) { return rpc("api_history_revert", { d: d }); }
};

var API_WRITES = { seq: 0, open: 0, data: 0 };
// Saves that change nothing you'd undo (marking driver activity read, the ticker, saved report cards, the order-number
// settings): they don't count as "a change Cmd+Z skipped" (API_WRITES.data, used by the undo history).
var QUIET_WRITES = { "driver/read": 1, "driver-messages/read": 1, "ticker/set": 1, "saved-report": 1, "saved-report/delete": 1, "order-number-settings": 1 };
// Routes that only read. A failed read leaves nothing on screen that did not stick, and never holds up the live-update check.
var READ_ROUTES = { "publish/compare": 1, "bootstrap": 1, "bootstrap/poll": 1, "history": 1, "history/preview": 1, "driver/employee-nos": 1, "driver/former": 1,
  "driver/activity": 1, "driver-inbox": 1, "driver-messages": 1, "address/lookup": 1, "location-files": 1, "location-file/url": 1, "ticker/get": 1, "motive/days-list": 1, "transfer/list": 1, "transfer/lines": 1, "saved-report/list": 1 };
// The single entry point app.js uses (unchanged signature from the Python era).
// A Rexius order # typed as 10 digits is saved with its dashes (12-1226-0026); the database does the same.
function orderNoDashes(v) {
  if (typeof v !== "string") return v;
  var d = v.trim().replace(/[\s._\u2013\u2014-]+/g, "");
  return /^\d{10}$/.test(d) ? d.slice(0, 2) + "-" + d.slice(2, 6) + "-" + d.slice(6) : v;
}
function api(path, body) {
  if (body && typeof body === "object") {
    if ("rexius_order_no" in body) body.rexius_order_no = orderNoDashes(body.rexius_order_no);
    if (body.values && typeof body.values === "object" && "rexius_order_no" in body.values) body.values.rexius_order_no = orderNoDashes(body.values.rexius_order_no);
  }
  var qi = path.indexOf("?"), route = qi < 0 ? path : path.slice(0, qi), q = {};
  if (qi >= 0) new URLSearchParams(path.slice(qi + 1)).forEach(function (v, k) { q[k] = v; });
  if (route.indexOf("report/") === 0) {
    return buildReport(route.slice(7), q.from, q.to).then(function (csv) { return { csv: csv }; });
  }
  var fn = ROUTES[route];
  if (!fn) return Promise.reject(new Error("no route /api/" + route));
  // Saves in flight / saves started: the live-update check waits for these so it never redraws around your own save.
  var isRead = READ_ROUTES[route] === 1 || route.indexOf("report") === 0;
  if (!isRead) { API_WRITES.seq++; API_WRITES.open++; if (!QUIET_WRITES[route]) API_WRITES.data++; }
  var livePing = route === "order/update" && body && LIVE_FIELDS.some(function (k) { return k in body; });
  return Promise.resolve().then(function () { return fn(body || {}, route, q); })
    .then(function (res) {
      if (livePing) detailsPing();
      if (!isRead && typeof window.dept12AfterWrite === "function") { try { window.dept12AfterWrite(route); } catch (e) { /* never block a save */ } }
      return res;
    })
    .finally(function () { if (!isRead) API_WRITES.open--; })
    .catch(function (err) {
      // A failed save may leave something on screen that didn't stick; make
      // the next load a complete one so the screen matches the database.
      if (!isRead) BOOT_DIRTY = true;
      throw err;
    });
}

// ── Login gate ────────────────────────────────────────────────────────────
var LOCAL_AUTH = { enabled: true, user: null };
function localAuthCheck() {
  if (!SB_URL || !SB_KEY) {
    document.querySelector("#main").innerHTML = '<div class="empty"><b>Not connected to Supabase yet.</b><br>' +
      'Fill in <span class="kbd">config.js</span> with your project URL and publishable key.</div>';
    return new Promise(function () {});
  }
  LOCAL_AUTH.user = SESSION ? { username: (SESSION.user && SESSION.user.email) || "Signed in" } : null;
  return Promise.resolve(LOCAL_AUTH);
}
function localLogout() {
  var tok = SESSION && SESSION.access_token;
  saveSession(null);
  BOOT = null;
  if (!tok) return Promise.resolve();
  // scope=local: only this computer's sign-in ends (two people may share a login on other devices).
  return fetch(SB_URL + "/auth/v1/logout?scope=local", { method: "POST", headers: { "apikey": SB_KEY, "Authorization": "Bearer " + tok } })
    .catch(function () {});
}
function renderLoginGate() {
  var main = document.querySelector("#main") || document.body;
  document.body.classList.add("pre-auth");
  main.innerHTML = '<div class="login-gate"><div class="login-card">' +
    '<div class="brand" aria-label="Flatbed Trucking">' +
    '<span class="brand-mark"><img src="rexius-logo.svg" alt="Rexius"></span>' +
    '<span class="brand-copy"><b>Flatbed Trucking</b></span></div>' +
    '<h2>Sign in</h2>' +
    '<input id="login-email" type="email" autocomplete="username" placeholder="Email">' +
    '<input id="login-password" type="password" autocomplete="current-password" placeholder="Password">' +
    '<button class="btn pri" id="login-go">Continue</button>' +
    '<div id="login-err" class="login-err"></div></div></div>';
  var go = function () {
    var email = (document.querySelector("#login-email").value || "").trim();
    var pw = document.querySelector("#login-password").value || "";
    if (!email || !pw) return;
    document.querySelector("#login-err").textContent = "";
    authRequest("token?grant_type=password", { email: email, password: pw }).then(function (j) {
      saveSession(sessionFrom(j));
      location.reload();
    }).catch(function (e) { document.querySelector("#login-err").textContent = e.message; });
  };
  document.querySelector("#login-go").addEventListener("click", go);
  ["#login-email", "#login-password"].forEach(function (sel) {
    document.querySelector(sel).addEventListener("keydown", function (e) { if (e.key === "Enter") go(); });
  });
  document.querySelector("#login-email").focus();
}
var dashboardAuth = {
  config: { enabled: true, outlookEnabled: false },
  initialize: function () { return Promise.resolve({ configured: true, session: SESSION }); },
  user: function () { return SESSION && SESSION.user; },
  session: function () { return SESSION; },
  signOut: localLogout
};

// Globals app.js relies on.
window.api = api;
window.API_WRITES = API_WRITES;
// The next load is a complete one (a driver put on / taken off a truck isn't in the quick "what changed" load).
window.bootNextFull = function () { BOOT_DIRTY = true; };
window.dept12LoadHistory = loadHistory;
window.dept12HistoryLoaded = function () { return !!(BOOT && BOOT.history); };
window.dashboardAuth = dashboardAuth;
window.LOCAL_AUTH = LOCAL_AUTH;
window.localAuthCheck = localAuthCheck;
window.localLogout = localLogout;
window.renderLoginGate = renderLoginGate;
window.storedFileUrl = storedFileUrl;
window.fetchStoredFile = fetchStoredFile;
})();
