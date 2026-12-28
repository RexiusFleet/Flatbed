/* ═══ 04c-database ═══ Database grids, built-in lists and custom sheets ═══ */
/* ── Metadata-driven Database grids (D85) ─────────────────────────────────────
   The four built-in databases are now described by `entities`/`fields` metadata
   and rendered by ONE generic renderer, so columns can be renamed/reordered/
   resized/retyped and conditional-formatted like a spreadsheet — while keeping
   their real backing tables and special cells (designation, equipment, driver,
   color). Custom columns still ride the grid_columns machinery (customTh/Td). */
function entityBySlug(slug) { return (DB.entities || []).filter(function (e) { return e.slug === slug; })[0]; }
function entityById(id) { return (DB.entities || []).filter(function (e) { return e.id === id; })[0]; }
/* Custom entities (D85 Phase 2) have no slug — addressed as "custom:<id>" in
   SUB/data-sub, same convention as sheets' "sheet:<id>". */
function entityByKey(key) {
  if (!key) return null;
  return key.indexOf("custom:") === 0 ? entityById(key.slice(7)) : entityBySlug(key);
}
function entityKey(ent) { return ent.slug || ("custom:" + ent.id); }
/* External Customers keeps the legacy grid key "external" for custom-column
   and row-selection APIs, but its stable metadata slug is "brokers". */
function entityForGrid(key) { return entityByKey(key === "external" ? "brokers" : key); }
function fieldBySlugKey(slug, key) {
  var ent = entityBySlug(slug);
  if (!ent) return null;
  return (DB.fields || []).filter(function (x) { return x.entity_id === ent.id && x.key === key; })[0] || null;
}
/* D85 Phase 3: lets UI outside the Database grid (drawer, etc.) show a field's
   current admin-set label instead of a hardcoded string, so a rename in
   Database → <entity> propagates everywhere that field is shown. Falls back
   to the literal if the entity/field isn't in metadata (defensive — can't
   blank a label). */
function fieldLabel(slug, key, fallback) {
  var f = fieldBySlugKey(slug, key);
  return f ? f.label : fallback;
}
function fieldsVisible(ent) {
  return (DB.fields || []).filter(function (f) { return f.entity_id === ent.id && !f.hidden; })
    .sort(function (a, b) { return a.sort_order - b.sort_order; });
}
/* The custom-column / selection "grid" key (external ≠ its slug 'brokers'). */
function gridKey(slug) { return slug === "brokers" ? "external" : slug; }
/* The three reusable directories archive rather than delete (D191/D192).
   Which half is visible is browser/session-local; the timestamps themselves
   are shared database state returned by bootstrap. */
var ARCHIVE_DATABASE_VIEW = { bagger: false, external: false, departments: false };
var ARCHIVE_DATABASE_CONFIG = {
  bagger: { singular: "Bagger Customer", plural: "customers", field: "customer_archived_at" },
  external: { singular: "External Customer", plural: "customers", field: "broker_archived_at" },
  departments: { singular: "Internal Freight department", plural: "departments", field: "archived_at" }
};
function archiveConfigForGrid(grid) { return ARCHIVE_DATABASE_CONFIG[grid] || null; }
function archiveViewForGrid(grid) { return !!ARCHIVE_DATABASE_VIEW[grid]; }
function databaseRowIsArchived(grid, id) {
  if (grid === "bagger" || grid === "external") {
    var p = party(id), cfg = archiveConfigForGrid(grid);
    return !!(p && p[cfg.field]);
  }
  if (grid === "departments") {
    var dpt = departmentById(id);
    return !!(dpt && dpt.archived_at);
  }
  return false;
}
/* Per-record context: for each backing table, the {id,obj} of this row. Bagger
   joins a party to its location; fleet's color/driver live on the truck row. */
function builtinRows(slug) {
  if (slug === "bagger") return DB.parties.filter(function (p) {
    return p.is_customer && (!!p.customer_archived_at === archiveViewForGrid("bagger"));
  })
    .map(function (p) { var l = locFor(p.id) || {}; return { parties: { id: p.id, obj: p }, locations: { id: l.id, obj: l } }; });
  if (slug === "brokers") return DB.parties.filter(function (p) {
    return p.is_broker && (!!p.broker_archived_at === archiveViewForGrid("external"));
  })
    .map(function (p) { return { parties: { id: p.id, obj: p } }; });
  if (slug === "pickdrop") return DB.locations.map(function (l) { return { locations: { id: l.id, obj: l } }; });
  if (slug === "fleet") return DB.trucks.map(function (t) { return { trucks: { id: t.id, obj: t } }; });
  if (slug === "departments") return DB.departments.filter(function (dpt) {
    return !!dpt.archived_at === archiveViewForGrid("departments");
  }).map(function (dpt) { return { departments: { id: dpt.id, obj: dpt } }; });
  return [];
}
/* Rows for a custom entity (D85 Phase 2) — generic `records`, sorted by
   sort_order, one per row context (no real backing table). */
function recordRows(entId) {
  return (DB.records || []).filter(function (r) { return r.entity_id === entId; })
    .sort(function (a, b) { return a.sort_order - b.sort_order; })
    .map(function (r) { return { records: { id: r.id, obj: r } }; });
}
/* A field cell backed by a custom entity's record jsonb (storage='json'),
   keyed by the field's stable id so a rename never orphans data. Mirrors
   customTd's type dispatch (text/number/date/select/checkbox). */
function jsonCell(f, ctx) {
  var rec = ctx.records;
  if (!rec) return '<td><div class="cell" style="color:var(--ink-3)">—</div></td>';
  var val = (rec.obj.data || {})[f.id], a = 'data-recfield="' + rec.id + "|" + f.id + '"';
  if (f.type === "select") {
    return '<td><div class="cell"><select class="cell-i" ' + a + '><option value=""></option>' +
      (f.options || []).map(function (o) {
        return "<option" + (String(val) === String(o) ? " selected" : "") + ">" + esc(o) + "</option>";
      }).join("") + "</select></div></td>";
  }
  if (f.type === "checkbox")
    return '<td><div class="cell"><input type="checkbox" ' + a + (val === "true" ? " checked" : "") + "></div></td>";
  if (f.type === "date")
    return '<td><div class="cell"><input class="cell-i" type="date" ' + a + ' value="' + esc(val == null ? "" : val) + '"></div></td>';
  // Text and number columns are ordinary spreadsheet cells, same as the built-in tabs: click to select,
  // double-click or type to edit, copy / paste / drag-fill / Delete / undo (gridCellSet "records").
  return dcell("records", rec.id, f.id, val == null ? "" : val, f.bold, condFmtColor(f, val));
}
/* Database header click sorts (temporary, this browser only, same as the order trackers); right-click
   has "Select column". The Sort button's dialog still has "Save as row order" for everyone. */
function dbSortFieldId(colref) {
  var p = String(colref).split(":");
  return p[0] === "custom" ? "gridcol:" + p[1] : p[1];
}
function dbSortArrow(grid, colref) {
  var s = GRIDSORT[grid];
  return s && s.fieldId === dbSortFieldId(colref)
    ? '<span class="tsort-arrow">' + (s.dir === "asc" ? "&uarr;" : "&darr;") + "</span>" : "";
}
function dbSortAttr(grid, colref) {
  var s = GRIDSORT[grid];
  return s && s.fieldId === dbSortFieldId(colref) ? ' aria-sort="' + (s.dir === "asc" ? "ascending" : "descending") + '"' : "";
}
function fieldTh(f, grid) {
  // Right-click for conditional formatting / hide / delete (D85 Phase 2) —
  // no inline menu button, keeps headers clean.
  return '<th draggable="true" data-colgrid="' + grid + '" data-colref="field:' + f.id + '" data-fieldid="' + f.id + '"' +
    (f.width ? ' style="width:' + f.width + 'px;white-space:nowrap"' : ' style="white-space:nowrap"') +
    dbSortAttr(grid, "field:" + f.id) +
    ' title="Click to sort · Right-click to select the column or for options · Drag to reorder">' + esc(f.label) +
    dbSortArrow(grid, "field:" + f.id) + '<span class="col-resize"></span></th>';
}
/* Per-column conditional formatting (D85 Phase 1 remaining item #2). `fields.
   conditional_format` is [{op,value,color}]; the first matching rule wins, top
   to bottom. A manual cell fmt.fill (gridFmtOf) always wins over this — same
   precedence as fmt.fill > category color elsewhere (CLAUDE.md). */
function matchCondRule(r, val) {
  var v = val == null ? "" : String(val), rv = r.value == null ? "" : String(r.value);
  switch (r.op) {
    case "eq": return v.toLowerCase() === rv.toLowerCase();
    case "neq": return v.toLowerCase() !== rv.toLowerCase();
    case "contains": return rv !== "" && v.toLowerCase().indexOf(rv.toLowerCase()) >= 0;
    case "empty": return v === "";
    case "not_empty": return v !== "";
    case "gt": return v !== "" && rv !== "" && parseFloat(v) > parseFloat(rv);
    case "lt": return v !== "" && rv !== "" && parseFloat(v) < parseFloat(rv);
    default: return false;
  }
}
function condFmtColor(f, val) {
  var rules = f.conditional_format || [];
  for (var i = 0; i < rules.length; i++) if (matchCondRule(rules[i], val)) return rules[i].color;
  return null;
}
/* Designation color is now the Bagger Designation column's conditional-format
   rule. This one source drives both the Database cell and Dispatch chip. */
function designationRuleColor(categoryId) {
  var cat = categoryId ? catById(categoryId) : null;
  if (!cat) return "";
  var field = fieldBySlugKey("bagger", "category_id");
  var color = field ? condFmtColor(field, cat.name) : null;
  if (!color) color = CATCOLOR[categoryId]; // defensive during an unmigrated bootstrap
  return isHex(color) ? color : "";
}
/* Employee numbers (drivers.employee_no). Not part of the normal bootstrap: read on demand through api_driver_employee_nos and
   kept in EMP.by {driver_id: number}. EMP.ok is false when that SQL has not been run yet (the column then says so). */
var EMP = { by: {}, phone: {}, at: 0, loading: false, ok: null, err: "", pending: false };
function empEnsure() {
  if (EMP.loading || EMP.ok === false || (EMP.at && Date.now() - EMP.at < 60000)) return;
  EMP.loading = true;
  api("driver/employee-nos").then(function (list) {
    EMP.by = {}; EMP.phone = {};
    (list || []).forEach(function (r) { if (r.employee_no) EMP.by[r.driver_id] = r.employee_no; if (r.phone) EMP.phone[r.driver_id] = r.phone; });
    EMP.ok = true; EMP.at = Date.now();
  }, function (e) { EMP.ok = false; EMP.err = e.message || ""; }).then(function () {
    EMP.loading = false;
    if (SEC === "database") render();       // render() itself waits while a number is being typed (empBusy)
  });
}
// kind "no" = the employee number box, "phone" = the phone box. Both belong to the driver, not the truck.
function empInput(driverId, kind) {
  if (EMP.ok === false) return '<span style="color:var(--ink-3)" title="Run the employee numbers SQL first">not set up</span>';
  var phone = kind === "phone", val = (phone ? EMP.phone : EMP.by)[driverId] || "";
  return '<input class="cell-i n" ' + (phone ? "data-empphone" : "data-empno") + '="' + esc(driverId) + '" data-was="' + esc(val) + '" placeholder="' + (phone ? "Phone" : "Employee #") +
    '" value="' + esc(val) + '" autocomplete="off"' + (phone ? ' inputmode="tel"' : "") + ">";
}
// A number or phone box is being typed in (focused, or holding text that is not saved yet): a redraw would wipe it, so render() waits.
function empBusy() {
  var ae = document.activeElement;
  if (ae && ae.dataset && (ae.dataset.empno != null || ae.dataset.empphone != null || ae.dataset.sparename != null || ae.dataset.truckdriver != null)) return true;
  return [].some.call(document.querySelectorAll("input[data-empno],input[data-empphone]"), function (i) { return i.value.trim() !== (i.dataset.was || ""); });
}
// Drivers with no truck right now (a spare driver) have no row in Fleet, so they get a small list of their own under it.
function spareDriversHtml() {
  empEnsure();
  var list = (DB.drivers || []).filter(function (d) { return d.active !== false && !d.truck; });
  if (!list.length) return "";
  var open = (DB.trucks || []).filter(function (t) { return !t.driver_id; });
  return '<div class="fleet-spare"><h3>Drivers without a truck</h3>' +
    '<div class="row hdr"><span>Full Name</span><span>Employee #</span><span>Phone</span><span>Truck</span><span></span></div>' +
    list.map(function (d) {
      return '<div class="row"><input data-sparename="' + esc(d.id) + '" data-fleetdrv="' + esc(d.id) + '"' + (FLEETSEL === d.id ? ' class="drv-pick"' : "") + ' value="' + esc(d.full_name) + '" aria-label="Full name"><div>' + empInput(d.id, "no") + "</div><div>" + empInput(d.id, "phone") + "</div>" +
        '<select data-sparetruck="' + esc(d.id) + '" data-name="' + esc(d.full_name) + '" aria-label="Put on a truck"><option value="">No truck</option>' +
        open.map(function (t) { return '<option value="' + esc(t.id) + '">Truck ' + esc(t.number) + "</option>"; }).join("") + "</select>" +
        '<span class="btns"><button class="btn sm" type="button" data-driveractive="' + esc(d.id) + '" data-to="0" data-name="' + esc(d.full_name) + '">Make Inactive</button>' +
        '<button class="btn del sm" type="button" data-deldriver="' + esc(d.id) + '" data-name="' + esc(d.full_name) + '">Delete</button></span></div>';
    }).join("") + "</div>";
}
/* ── Moving drivers between trucks (Database > Drivers) ───────────────────────────────────────────────────
   Click a driver's name (in a truck's row or under "Drivers without a truck") and the two buttons at the top right work on
   that driver: Take Out Of Truck, and Move To Truck (an open truck, or another driver's: two drivers in trucks trade, and a
   driver without one takes the truck while the other goes without). Each is one undo step. The name box still renames. */
var FLEETSEL = "";
function fleetDriver() { return FLEETSEL ? (DB.drivers || []).filter(function (d) { return d.id === FLEETSEL && d.active !== false; })[0] || null : null; }
function fleetTruckOf(driverId) { return (DB.trucks || []).filter(function (t) { return t.driver_id === driverId; })[0] || null; }
function fleetButtonsHtml() {
  var d = fleetDriver();
  return '<button class="btn sm" type="button" id="drv-out"' + (d && fleetTruckOf(d.id) ? "" : " disabled") + ' title="Click a driver\'s name first">Take Out Of Truck</button>' +
    '<button class="btn sm" type="button" id="drv-move"' + (d ? "" : " disabled") + ' title="Click a driver\'s name first">Move To Truck</button>';
}
function fleetPick(id) {
  if (FLEETSEL === id) return;
  FLEETSEL = id;
  [].forEach.call(document.querySelectorAll("[data-fleetdrv]"), function (i) { i.classList.toggle("drv-pick", i.dataset.fleetdrv === id); });
  var d = fleetDriver(), out = $("#drv-out"), mv = $("#drv-move");
  if (out) out.disabled = !(d && fleetTruckOf(d.id));
  if (mv) mv.disabled = !d;
}
/* Puts each truck's driver as listed ([{ truck, driver }], driver null = nobody): trucks being emptied first, one at a time.
   If one can't be saved, the trucks already changed go back to who they had. */
function fleetSet(want, label, done) {
  var was = want.map(function (w) { var t = truckById(w.truck); return { truck: w.truck, driver: (t && t.driver_id) || null }; });
  var run = function (list) {
    return serial(list.filter(function (w) { return !w.driver; }).concat(list.filter(function (w) { return w.driver; })),
      function (w) { return api("assign-truck", { truck_id: w.truck, driver_id: w.driver }); });
  };
  return run(want).then(reload, function (err) {
    return run(was).catch(function () {}).then(reload).then(function () { throw err; });
  }).then(function () {
    toast(done);
    histPush(label, function () { return run(was).then(reload); }, function () { return run(want).then(reload); });
  }).catch(function (err) { toast(err.message, true); });
}
function fleetPut(driverId, truckId) {
  var d = (DB.drivers || []).filter(function (x) { return x.id === driverId; })[0], from = fleetTruckOf(driverId), to = truckById(truckId);
  if (!d || !to || (from && from.id === to.id)) return Promise.resolve();
  var other = to.driver_id ? to.driver_name : "", want = [{ truck: to.id, driver: d.id }];
  if (from) want.push({ truck: from.id, driver: to.driver_id || null });
  return fleetSet(want, other && from ? "swap drivers" : "move driver", d.full_name + " is in truck " + to.number +
    (other ? (from ? ", " + other + " is in truck " + from.number : ". " + other + " has no truck now") : ""));
}
function fleetOut(driverId) {
  var t = fleetTruckOf(driverId); if (!t) return Promise.resolve();
  return fleetSet([{ truck: t.id, driver: null }], "take driver out of truck", t.driver_name + " is out of truck " + t.number + ", under Drivers without a truck");
}
function fleetMoveMenu(btn) {
  var d = fleetDriver(); if (!d) return;
  var from = fleetTruckOf(d.id), r = btn.getBoundingClientRect();
  var list = (DB.trucks || []).filter(function (t) { return !from || t.id !== from.id; });
  var items = list.filter(function (t) { return !t.driver_id; }).concat(list.filter(function (t) { return t.driver_id; })).map(function (t) {
    return { label: "Truck " + t.number + (!t.driver_id ? " (open)" : from ? ": swap with " + t.driver_name : ": take " + t.driver_name + "'s place"),
      run: function () { fleetPut(d.id, t.id); } };
  });
  if (items.length) openMenu(r.left, r.bottom + 4, items); else toast("No other truck to move to", true);
}
document.addEventListener("focusin", function (e) { var i = e.target.closest && e.target.closest("[data-fleetdrv]"); if (i) fleetPick(i.dataset.fleetdrv); });
document.addEventListener("pointerdown", function (e) {
  if (!FLEETSEL || !e.target.closest || e.target.closest("[data-fleetdrv],#drv-out,#drv-move,#ctxmenu,#modal")) return;
  fleetPick("");
});
// Pressing a button keeps the cursor in the name box until the click, so a waiting redraw can't take the button away first.
document.addEventListener("mousedown", function (e) { if (e.target.closest && e.target.closest("#drv-out,#drv-move")) e.preventDefault(); });
document.addEventListener("click", function (e) {
  var b = e.target.closest && e.target.closest("#drv-out,#drv-move"); if (!b || b.disabled) return;
  if (b.id === "drv-move") fleetMoveMenu(b);
  var ae = document.activeElement; if (ae && ae.dataset && ae.dataset.fleetdrv) ae.blur();   // saves a name being typed, and lets the page redraw
  if (b.id === "drv-out") fleetOut(FLEETSEL);
});
/* Former drivers: Active = false. They drop out of the normal load, so this list reads them separately. Their orders and Scheduler history stay on file; they
   can no longer open the driver page (the employee number check only finds active drivers). "Last day" is when their last truck assignment ended. */
var FORMER = { list: null, loading: false };
function formerEnsure() {
  if (FORMER.list || FORMER.loading) return;
  FORMER.loading = true;
  api("driver/former").then(function (l) { FORMER.list = l || []; }, function () { FORMER.list = []; }).then(function () {
    FORMER.loading = false; if (SEC === "database") render();
  });
}
function formerDriversHtml() {
  formerEnsure();
  if (!FORMER.list || !FORMER.list.length) return "";
  return '<div class="fleet-spare fleet-former"><h3>Former drivers</h3>' +
    '<div class="row hdr"><span>Full Name</span><span>Employee #</span><span>Phone</span><span>Last Day</span><span></span></div>' +
    FORMER.list.map(function (d) {
      return '<div class="row"><b>' + esc(d.full_name) + "</b><span>" + esc(d.employee_no || "—") + "</span><span>" + esc(d.phone || "—") + "</span>" +
        "<span>" + (d.last_day ? esc(prettyDate(String(d.last_day).slice(0, 10))) + (d.truck_id && truckById(d.truck_id) ? " · Truck " + esc(truckById(d.truck_id).number) : "") : "—") + "</span>" +
        '<span class="btns"><button class="btn sm" type="button" data-driveractive="' + esc(d.id) + '" data-to="1" data-name="' + esc(d.full_name) + '">Reinstate</button>' +
        '<button class="btn del sm" type="button" data-deldriver="' + esc(d.id) + '" data-name="' + esc(d.full_name) + '">Delete</button></span></div>';
    }).join("") + "</div>";
}
document.addEventListener("click", function (e) {
  var b = e.target.closest && e.target.closest("[data-driveractive]"); if (!b) return;
  var id = b.getAttribute("data-driveractive"), on = b.getAttribute("data-to") === "1", nm = b.getAttribute("data-name") || "This driver";
  var set = function (v) { return api("row", { table: "drivers", id: id, values: { active: v } }).then(function () { FORMER.list = null; EMP.at = 0; }).then(reload); };
  var go = function () {
    set(on).then(function () {
      toast(nm + (on ? " is back as a driver" : " is now a former driver"));
      histPush(on ? "reinstate driver" : "make driver inactive", function () { return set(!on); }, function () { return set(on); });
    }).catch(function (err) { toast(err.message, true); });
  };
  if (on) go(); else confirmModal("Make " + nm + " a former driver? Their orders and history stay, and they can no longer open the driver page. You can reinstate them any time.", go, "Make Inactive");
});
/* Spare driver rows: the name box renames the driver (one undo step); the Truck box puts them on an open truck. */
document.addEventListener("blur", function (e) {
  var i = e.target.closest && e.target.closest("[data-sparename]"); if (!i) return;
  var id = i.dataset.sparename, prev = i.defaultValue || "", next = i.value.trim();
  if (next === prev.trim()) { i.value = prev; return; }
  if (!next) { i.value = prev; toast("A driver needs a name", true); return; }
  var rename = function (n) { return api("row", { table: "drivers", id: id, values: { full_name: n } }); };
  rename(next).then(reload).then(function () {
    histPush("rename driver", function () { return rename(prev.trim()).then(reload); }, function () { return rename(next).then(reload); });
  }).catch(function (err) { i.value = prev; toast(err.message, true); });
}, true);
document.addEventListener("change", function (e) {
  var s = e.target.closest && e.target.closest("select[data-sparetruck]"); if (!s || !s.value) return;
  var tid = s.value, nm = s.dataset.name, truck = truckById(tid);
  api("truck/driver", { truck_id: tid, driver_name: nm }).then(reload).then(function () {
    toast(nm + " is on truck " + (truck ? truck.number : ""));
    histPush("put driver on truck",
      function () { return api("truck/driver", { truck_id: tid, driver_name: "" }).then(reload); },
      function () { return api("truck/driver", { truck_id: tid, driver_name: nm }).then(reload); });
  }).catch(function (err) { s.value = ""; toast(err.message, true); });
});
/* Delete a driver (the Drivers without a truck list). A driver who has never been on a Scheduler load goes completely; one who has can't be deleted without
   breaking the schedule history, so the answer offers Make Inactive, which hides them everywhere. */
document.addEventListener("click", function (e) {
  var b = e.target.closest && e.target.closest("[data-deldriver]"); if (!b) return;
  var id = b.getAttribute("data-deldriver"), nm = b.getAttribute("data-name") || "this driver";
  confirmModal("Delete " + nm + "? Their employee number, phone and truck history go with them. This can't be undone.", function () {
    api("driver/delete", { driver_id: id }).then(function () { FORMER.list = null; EMP.at = 0; }).then(reload).then(function () { toast(nm + " deleted"); }).catch(function (err) {
      var msg = (err && err.message) || "Couldn't delete.";
      if (/inactive instead/i.test(msg)) {
        setTimeout(function () {
          confirmModal(msg + " Make " + nm + " inactive?", function () {
            api("row", { table: "drivers", id: id, values: { active: false } }).then(function () { FORMER.list = null; }).then(reload).then(function () { toast(nm + " is now a former driver"); })
              .catch(function (e2) { toast(e2.message, true); });
          }, "Make Inactive");
        }, 0);
      } else toast(msg, true);
    });
  }, "Delete Driver");
});
/* One cell for a field in a record context — dispatches on the field's `ui`
   special-renderer, else a generic editable cell writing to its real column. */
function fieldCell(f, ctx) {
  if (f.ui === "designation") return designationSelect(ctx.locations ? ctx.locations.obj : null, true);
  if (f.ui === "equipment") { var t = ctx.trucks.obj; return '<td><div class="cell"><input class="cell-i" list="eqtypes" data-rowtable="trucks" data-rowid="' + ctx.trucks.id + '" data-rowfield="equipment_type" value="' + esc(t.eq || "") + '"></div></td>'; }
  if (f.ui === "employeeno") {
    // The number belongs to the DRIVER (reached through the truck's current driver), so a truck change never moves it.
    var t5 = ctx.trucks.obj; empEnsure();
    if (!t5.driver_id) return '<td><div class="cell" style="color:var(--ink-3)">—</div></td>';
    return '<td><div class="cell">' + empInput(t5.driver_id, "no") + "</div></td>";
  }
  if (f.ui === "driverphone") {
    var t6 = ctx.trucks.obj; empEnsure();
    if (!t6.driver_id) return '<td><div class="cell" style="color:var(--ink-3)">—</div></td>';
    return '<td><div class="cell">' + empInput(t6.driver_id, "phone") + "</div></td>";
  }
  if (f.ui === "truckdriver") { var t2 = ctx.trucks.obj; return '<td><div class="cell"><input class="cell-i' + (t2.driver_id && FLEETSEL === t2.driver_id ? " drv-pick" : "") + '" list="fleetdrivers"' + (t2.driver_id ? ' data-fleetdrv="' + esc(t2.driver_id) + '"' : "") + ' data-truckdriver="' + ctx.trucks.id + '" value="' + esc(t2.driver_name || "") + '"></div></td>'; }
  if (f.ui === "color") {
    // Fleet's driver color lives on `drivers`, reached through the truck's
    // CURRENT driver_id — the row context has no `ctx.drivers` slot, so this
    // one stays a special case instead of resolving through plain storage.
    if (f.storage === "column:drivers.color") {
      var t3 = ctx.trucks.obj;
      if (!t3.driver_id) return '<td><div class="cell" style="color:var(--ink-3)">—</div></td>';
      var col = (isHex(t3.driver_color)) ? t3.driver_color : "#888888";
      // A color chip that opens the toolbar's Sheets-style picker (D85), like the
      // internal designation cells — not a raw <input type=color>.
      return '<td><div class="cell" style="padding:0"><button class="colorchip" data-colorchip="' + t3.driver_id +
        '" style="background:' + col + ';color:' + textOn(col) + '">' + esc(col) + "</button></div></td>";
    }
    // Generic column-backed color field (D127 follow-up #2: per-department
    // Internal Freight chip color) — same Sheets-style picker, keyed by
    // table|id|field instead of Fleet's driver-id indirection, since the
    // color lives directly on the row here.
    var gparts = f.storage.indexOf("column:") === 0 ? f.storage.slice(7).split(".") : null;
    var gslot = gparts ? ctx[gparts[0]] : null;
    if (!gslot) return '<td><div class="cell" style="color:var(--ink-3)">—</div></td>';
    var gval = gslot.obj[gparts[1]];
    var gcol = (isHex(gval)) ? gval : "#888888";
    return '<td><div class="cell" style="padding:0"><button class="colorchip" data-colorchip-generic="' +
      gparts[0] + "|" + gslot.id + "|" + gparts[1] + '" style="background:' + gcol + ';color:' + textOn(gcol) +
      '">' + esc(gcol) + "</button></div></td>";
  }
  if (f.storage === "json") return jsonCell(f, ctx);
  var parts = f.storage.indexOf("column:") === 0 ? f.storage.slice(7).split(".") : null;
  if (!parts) return '<td><div class="cell" style="color:var(--ink-3)">—</div></td>';
  var slot = ctx[parts[0]], id = slot ? slot.id : null, val = (slot && slot.obj) ? slot.obj[parts[1]] : null;
  // A generic built-in field turned into a managed dropdown (D144) — options
  // Nate defines himself via the field's right-click menu, not a hardcoded
  // enum. Distinct from the `ui:'designation'` select above, which is its
  // own always-a-dropdown system tied to `categories`.
  if (f.type === "select") return selectFieldCell(parts[0], id, parts[1], val, f.options || []);
  return dcell(parts[0], id, parts[1], val, f.bold, condFmtColor(f, val));
}
/* A generic column-backed cell as a <select> instead of free-typed text —
   same td/data-table/data-id/data-field shape dcell() uses (so marquee
   select, copy/paste, and column sort all keep working on it unmodified).
   The <select> itself rides data-rowtable/data-rowid/data-rowfield — the
   existing generic "save one row field to /api/row" change handler
   (07-events.js, already used by Fleet's equipment picker and the
   designation select) — not a new save path. The row's current value is
   always offered even if it's since fallen off the configured option list
   (an old free-typed value, or an option since renamed/removed) —
   converting a field to a dropdown must never silently hide what's
   already there. */
function selectFieldCell(table, id, field, val, options) {
  if (!id) return '<td><div class="cell" style="color:var(--ink-3)">—</div></td>';
  var opts = options.slice();
  if (val && opts.indexOf(val) < 0) opts.push(val);
  return '<td data-key="' + table + "-" + id + "-" + field + '" data-table="' + table +
    '" data-id="' + id + '" data-field="' + field + '"><div class="cell" style="padding:0">' +
    '<select class="cell-i" data-rowtable="' + table + '" data-rowid="' + id + '" data-rowfield="' + field +
    '"><option value=""' + (!val ? " selected" : "") + ">—</option>" +
    opts.map(function (o) {
      return '<option value="' + esc(o) + '"' + (o === val ? " selected" : "") + ">" + esc(o) + "</option>";
    }).join("") + "</select></div></td>";
}
/* The same raw value fieldCell() would render, but as a comparable primitive
   instead of HTML — used to sort a grid by any visible field (Nate's ask),
   including the special `ui` renderers that don't ride plain column storage. */
function fieldRawValue(f, ctx) {
  if (f.customColumn) {
    var customSlot = ctx[f.backingTable];
    return customSlot && customSlot.obj ? (customSlot.obj.custom || {})[f.customKey] : "";
  }
  if (f.ui === "designation") {
    var loc = ctx.locations ? ctx.locations.obj : null;
    var cat = loc && loc.category_id ? catById(loc.category_id) : null;
    return cat ? cat.name : "";
  }
  if (f.ui === "truckdriver") return (ctx.trucks && ctx.trucks.obj.driver_name) || "";
  if (f.ui === "employeeno") return (ctx.trucks && EMP.by[ctx.trucks.obj.driver_id]) || "";
  if (f.ui === "driverphone") return (ctx.trucks && EMP.phone[ctx.trucks.obj.driver_id]) || "";
  if (f.ui === "color") {
    if (f.storage === "column:drivers.color") return (ctx.trucks && ctx.trucks.obj.driver_color) || "";
    var rparts = f.storage.indexOf("column:") === 0 ? f.storage.slice(7).split(".") : null;
    var rslot = rparts ? ctx[rparts[0]] : null;
    return (rslot && rslot.obj[rparts[1]]) || "";
  }
  if (f.ui === "equipment") return (ctx.trucks && ctx.trucks.obj.eq) || "";
  if (f.storage === "json") { var rec = ctx.records; return rec ? (rec.obj.data || {})[f.id] : ""; }
  var parts = f.storage.indexOf("column:") === 0 ? f.storage.slice(7).split(".") : null;
  if (!parts) return "";
  var slot = ctx[parts[0]];
  return (slot && slot.obj) ? slot.obj[parts[1]] : "";
}
function sortableFields(ent, gk) {
  var out = fieldsVisible(ent).slice();
  if (ent.kind !== "custom") gridCols(gk).forEach(function (c) {
    out.push({ id: "gridcol:" + c.id, label: c.label, type: c.type,
      customColumn: true, customKey: c.key, backingTable: ent.backing_table });
  });
  return out;
}
/* What a sort compares: what the cell shows. Extra spaces don't count (a name saved as "COASTAL FARM  WAREHOUSE" sorts like the
   one-space name on screen), a date typed as 1/4/2016 or 01/04/16 sorts as a date, and a number or amount kept as text ("1,250",
   "$4.15") sorts as a number. Used by the Database grids and the order pages. */
function sortKey(v) {
  if (v == null) return "";
  if (typeof v === "number" || typeof v === "boolean") return typeof v === "boolean" ? (v ? 1 : 0) : v;
  var s = String(v).replace(/\s+/g, " ").trim(), m;
  if ((m = /^(\d{1,2})\/(\d{1,2})\/(\d{2}|\d{4})$/.exec(s))) {
    var y = m[3].length === 2 ? "20" + m[3] : m[3];
    return y + "-" + ("0" + m[1]).slice(-2) + "-" + ("0" + m[2]).slice(-2);
  }
  if (/^-?\$?\s?\d{1,3}(,\d{3})*(\.\d+)?$|^-?\$?\s?\d+(\.\d+)?$/.test(s)) return Number(s.replace(/[$,\s]/g, ""));
  return s;
}
function compareGridValues(va, vb) {
  var a = sortKey(va), b = sortKey(vb);
  if (typeof a === "number" && typeof b === "number") return a - b;
  if (typeof a === "number") return -1;              // numbers before words in a mixed column
  if (typeof b === "number") return 1;
  return String(a).localeCompare(String(b), undefined, { numeric: true, sensitivity: "base" });
}
function sortRowsBy(rows, field, dir) {
  return rows.map(function (row, index) { return { row: row, index: index }; })
    .sort(function (a, b) {
      var va = fieldRawValue(field, a.row), vb = fieldRawValue(field, b.row);
      // Blank cells always go to the bottom, in either direction, like a spreadsheet.
      var ea = va == null || String(va).trim() === "", eb = vb == null || String(vb).trim() === "";
      if (ea !== eb) return ea ? 1 : -1;
      var cmp = compareGridValues(va, vb);
      return (dir === "desc" ? -cmp : cmp) || a.index - b.index;
    }).map(function (item) { return item.row; });
}
function rowIdForEntity(ctx, ent) {
  var slot = ctx[ent.kind === "custom" ? "records" : ent.backing_table];
  return slot && slot.id;
}
function storedOrderRows(rows, gk, ent) {
  var order = {}, found = false;
  (DB.grid_row_orders || []).forEach(function (r) {
    if (r.grid === gk) { order[r.row_id] = r.sort_order; found = true; }
  });
  if (!found) return rows;
  var placed = [], loose = [];
  rows.forEach(function (row) { (order[rowIdForEntity(row, ent)] == null ? loose : placed).push(row); });
  placed = placed.map(function (row, index) { return { row: row, index: index }; })
    .sort(function (a, b) { return order[rowIdForEntity(a.row, ent)] - order[rowIdForEntity(b.row, ent)] || a.index - b.index; })
    .map(function (item) { return item.row; });
  if (!loose.length || placed.length < 2) return placed.concat(loose);
  /* Rows with no saved position (a customer you just added) used to land at the bottom. If the saved order is a sort of one
     column (A to Z on Name, say), each new row goes where that sort puts it; a hand-dragged order has no rule, so they stay last. */
  var rule = savedOrderRule(placed, ent, gk);
  if (!rule) return placed.concat(loose);
  sortRowsBy(loose, rule.field, rule.dir).forEach(function (row) {
    var v = fieldRawValue(rule.field, row), at = placed.length;
    for (var i = 0; i < placed.length; i++) {
      var cmp = compareGridValues(v, fieldRawValue(rule.field, placed[i]));
      if ((rule.dir === "desc" ? -cmp : cmp) < 0) { at = i; break; }
    }
    placed.splice(at, 0, row);
  });
  return placed;
}
/* Which column (and direction) the saved row order is sorted by, if any. Checked in column order, so Name wins when several fit. */
function savedOrderRule(placed, ent, gk) {
  var flds = sortableFields(ent, gk);
  for (var fi = 0; fi < flds.length; fi++) {
    var vals = placed.map(function (r) { return fieldRawValue(flds[fi], r); });
    if (vals.every(function (v) { return v == null || v === ""; })) continue;
    var asc = true, desc = true;
    for (var i = 1; i < vals.length && (asc || desc); i++) {
      var c = compareGridValues(vals[i - 1], vals[i]);
      if (c > 0) asc = false;
      if (c < 0) desc = false;
    }
    if (asc || desc) return { field: flds[fi], dir: asc ? "asc" : "desc" };
  }
  return null;
}
function sortRows(rows, flds, gk) {
  var s = GRIDSORT[gk], f = s && flds.filter(function (x) { return x.id === s.fieldId; })[0];
  if (!f) return rows;
  return sortRowsBy(rows, f, s.dir);
}
function databaseColumns(ent, gk) {
  var cols = fieldsVisible(ent).map(function (f) {
    return { kind: "field", id: f.id, sort_order: f.sort_order, width: f.width || 120, obj: f };
  });
  if (ent.kind !== "custom") gridCols(gk).forEach(function (c) {
    cols.push({ kind: "custom", id: c.id, sort_order: c.sort_order, width: c.width || 140, obj: c });
  });
  return cols.sort(function (a, b) {
    return a.sort_order - b.sort_order || (a.kind === "field" ? -1 : 1);
  });
}
function vBuiltin(ent) {
  var custom = ent.kind === "custom", slug = ent.slug;
  var gk = custom ? entityKey(ent) : gridKey(slug), flds = fieldsVisible(ent);
  var sortFlds = sortableFields(ent, gk);
  var cols = databaseColumns(ent, gk);
  var baseRows = custom ? recordRows(ent.id) : builtinRows(slug);
  var rows = sortRows(storedOrderRows(baseRows, gk, ent), sortFlds, gk);
  var addBtn = custom ? '<button class="btn pri sm" data-addrow="' + gk + '">Add Row</button>' :
    { bagger: '<button class="btn pri sm" data-addcust="bagger">Add Customer</button>',
      brokers: '<button class="btn pri sm" data-addcust="external">Add Customer</button>',
      pickdrop: '<button class="btn sm" id="chip-names-open" title="Short names for the load chips, busiest places first">Chip Names</button><button class="btn pri sm" id="add-pickdrop">Add Location</button>',
      fleet: '<button class="btn sm" id="add-driver">Add Driver</button><button class="btn pri sm" id="add-truck">Add Truck</button>',
      departments: '<button class="btn pri sm" id="add-department">Add Department</button>' }[slug];
  // Fixed layout (via .gridfixed) so column drag-resize is pixel-precise; table
  // width is the exact sum of column widths so a column grows the table, not its
  // neighbours (D85). Custom-column widths default to 140. Custom entities
  // don't ride the legacy grid_columns system — their fields ARE `fields`.
  var locOpen = slug === "pickdrop";              // the Open column: the location's window (photos, files, drivers' changes)
  var tblW = 44 + (locOpen ? 44 : 0) + cols.reduce(function (s, c) { return s + c.width; }, 0) + 38;
  var srt = GRIDSORT[gk], srtFld = srt && sortFlds.filter(function (f) { return f.id === srt.fieldId; })[0];
  var selectedRows = (ROWSEL[gk] || []).length;
  var rowAction;
  var archiveViewButton = "";
  var archiveCfg = archiveConfigForGrid(gk), archivedView = archiveViewForGrid(gk);
  if (archiveCfg) {
    var backing = gk === "departments" ? DB.departments : DB.parties.filter(function (p) {
      return gk === "bagger" ? p.is_customer : p.is_broker;
    });
    var archiveCount = backing.filter(function (row) { return !!row[archiveCfg.field]; }).length;
    var activeCount = backing.length - archiveCount;
    archiveViewButton = '<button class="btn sm" data-archiveview="' + gk + '|' +
      (archivedView ? "active" : "archived") + '">' +
      (archivedView ? "Show Active (" + activeCount + ")" : "Show Archived (" + archiveCount + ")") +
      "</button>";
    rowAction = '<button class="btn sm" data-archiverows="' + gk + '" data-archive-mode="' +
      (archivedView ? "restore" : "archive") + '"' + (selectedRows ? "" : " disabled") + ">" +
      (archivedView ? "Restore Selected" : "Archive Selected") +
      (selectedRows ? " (" + selectedRows + ")" : "") + "</button>" +
      (archivedView ? '<button class="btn sm del" data-delarchived="' + gk + '"' + (selectedRows ? "" : " disabled") + ">" +
        (selectedRows ? "Delete Selected (" + selectedRows + ")" : "Delete Selected") + "</button>" : "");
  } else {
    rowAction = '<button class="btn sm del" data-delrows="' + gk + '"' + (selectedRows ? "" : " disabled") + ">" +
      (selectedRows ? "Delete Selected (" + selectedRows + ")" : "Delete Selected") + "</button>";
  }
  // Sort's highlight when a custom sort is active is a status indicator, not
  // a call to action — .active (outline, not fill) so it never competes with
  // the one real primary button (D172's "exactly one .btn.pri" contract).
  var h = toolbarHtml(ent.name, {
    secondary: (srtFld ? '<button class="btn sm active" data-sortsave="' + gk + '" title="Make this the saved row order for everyone">Save Order</button>' +
        '<button class="btn sm" data-sortclear="' + gk + '" title="Back to the normal order">Clear Sort</button>' : "") +
      archiveViewButton + rowAction + (slug === "fleet" ? fleetButtonsHtml() : ""),
    primary: addBtn
  });
  if (slug === "fleet") {
    var eqTypes = [];
    DB.trucks.forEach(function (t) { if (t.eq && eqTypes.indexOf(t.eq) < 0) eqTypes.push(t.eq); });
    ["F", "BT", "CV"].forEach(function (x) { if (eqTypes.indexOf(x) < 0) eqTypes.push(x); });
    h += '<datalist id="fleetdrivers">' + (DB.drivers || []).filter(function (d) { return d.active !== false; }).map(function (d) { return '<option value="' + esc(d.full_name) + '">'; }).join("") + "</datalist>";
    h += '<datalist id="eqtypes">' + eqTypes.map(function (x) { return '<option value="' + esc(x) + '">'; }).join("") + "</datalist>";
  }
  h += '<div class="grid-wrap"><table class="data gridfixed' + (locOpen ? " has-open" : "") + '" style="width:' + tblW + 'px"><thead><tr>' + selTh(gk) + (locOpen ? locOpenTh() : "") +
    cols.map(function (c) { return c.kind === "field" ? fieldTh(c.obj, gk) : customThCol(c.obj, gk); }).join("") +
    '<th class="col-plus-h" data-addcol="' + gk + '" title="Add ' + (custom ? "field" : "column") + '">+</th></tr></thead><tbody>';
  rows.forEach(function (ctx, i) {
    var base = custom ? ctx.records : (ctx[ent.backing_table] || {});
    h += '<tr' + (ent.backing_table ? ' data-histrow="' + ent.backing_table + "|" + base.id + '"' : "") + ">" +
      selTd(gk, base.id, i + 1) + (locOpen ? locOpenTd(base.id) : "") +
      cols.map(function (c) {
        return c.kind === "field" ? fieldCell(c.obj, ctx) :
          customTdCol(c.obj, ent.backing_table, base.id, base.obj && base.obj.custom);
      }).join("") + '<td class="col-plus-cell"></td></tr>';
  });
  h += "</tbody></table>";
  if (slug === "fleet") h += spareDriversHtml() + formerDriversHtml();
  if (!rows.length) h += emptyStateHtml(
    archiveCfg && archivedView ? "No archived " + archiveCfg.plural : "No rows yet");
  return h + "</div>";
}
function vDatabase(which) {
  if (which && which.indexOf("sheet:") === 0) return vSheet(which.slice(6));
  var ent = entityByKey(which);
  return ent ? vBuiltin(ent) : "";
}
/* Shared fmt → inline styles for a formatted cell (scheduler/sheet/grid). `bold`
   is the structural bold (e.g. name columns), kept unless fmt overrides it. */
function fmtStyles(fmt, bold) {
  fmt = fmt || {};
  var td = "", cell = "";
  if (isHex(fmt.fill)) td += "background-color:" + fmt.fill + ";";
  cell += cellBorderCss({ fmt: fmt });
  if (isHex(fmt.text)) cell += "color:" + fmt.text + ";";
  else if (isHex(fmt.fill)) cell += "color:" + textOn(fmt.fill) + ";";
  if (fmt.bold || bold) cell += "font-weight:" + (fmt.bold ? "700" : "600") + ";";
  if (fmt.italic) cell += "font-style:italic;";
  if (fmt.size) { var _fs = parseInt(fmt.size, 10); if (_fs > 0) cell += "font-size:" + _fs + "px;"; }
  if (cssFont(fmt.font)) cell += "font-family:" + cssFont(fmt.font) + ";";
  return { td: td, cell: cell };
}
function dcell(table, id, field, val, bold, condColor) {
  if (!id) return '<td><div class="cell" style="color:var(--ink-3)">—</div></td>';
  var fmt = gridFmtOf(table, id, field);
  if (condColor && !(fmt && fmt.fill)) { fmt = Object.assign({}, fmt, { fill: condColor }); }
  var st = fmtStyles(fmt, bold);
  return '<td data-key="' + table + "-" + id + "-" + field + '" data-table="' + table +
    '" data-id="' + id + '" data-field="' + field + '"' + (bold ? ' data-bold="1"' : "") +
    (st.td ? ' style="' + st.td + '"' : "") + '><div class="cell"' +
    (st.cell ? ' style="' + st.cell + '"' : "") + ">" + cellDisplayHtml(val) + "</div></td>";
}
/* In-place repaint of one built-in grid cell after a format change (D76). */
function repaintGridCell(table, id, field) {
  var td = document.querySelector('td[data-table="' + table + '"][data-id="' + id + '"][data-field="' + field + '"]');
  if (!td) return;
  var st = fmtStyles(gridFmtOf(table, id, field), td.dataset.bold === "1");
  td.style.cssText = st.td;
  var cell = td.querySelector(".cell");
  if (cell) { var txt = cell.textContent; cell.style.cssText = st.cell; cell.innerHTML = cellDisplayHtml(txt); }
}
/* A Bagger Customer's designation cell (D72) — a dropdown of the legend
   categories, tinted with the chosen color so the row shows the chip color it
   drives. Persists via the generic /api/row change handler (data-row*). */
function designationSelect(l, gridMode) {
  if (!l || !l.id) return '<td><div class="cell" style="color:var(--ink-3)">—</div></td>';
  var cur = l.category_id || "";
  var col = designationRuleColor(cur);
  var opts = '<option value="">—</option>' + (DB.categories || []).map(function (c) {
    return '<option value="' + c.id + '"' + (c.id === cur ? " selected" : "") + ">" + esc(c.name) + "</option>";
  }).join("");
  var st = "width:100%;border:0;" + (col ? "background:" + col + ";color:" + textOn(col) + ";" : "");
  // Same td/data-table/data-id/data-field shape selectFieldCell() uses
  // (D144/D145) — this predates that convention (D72) and was never
  // retrofitted, which meant it sat outside the generic marquee/select
  // system entirely: Tab from this select fell through to the browser's
  // native tab order instead of the app's own cell-to-cell navigation
  // (Nate, live — "two selected cells," Tab only ever cycling through
  // dropdowns). Adding the attributes joins it to the same system Fork/
  // equipment already use successfully. Gated by `gridMode` — the drawer's
  // customer-info table (03-drawer-billing.js) reuses this same renderer
  // outside any real grid, and mousedown's generic td[data-key] handler
  // isn't scoped to an actual grid ancestor, so an ungated data-key there
  // would let a drawer click paint a stray .sel ring with nothing to
  // navigate to (keyboard shortcuts are separately blocked by DRAWER_OID,
  // but the visual ring isn't).
  var gridAttrs = gridMode ? ' data-key="locations-' + l.id + '-category_id" data-table="locations" data-id="' +
    l.id + '" data-field="category_id"' : "";
  return '<td' + gridAttrs + '><div class="cell" style="padding:0">' +
    '<select class="cell-i" data-rowtable="locations" data-rowid="' + l.id +
    '" data-rowfield="category_id" style="' + st + '">' + opts + "</select></div></td>";
}
/* One sheet cell (D74/D75). Keeps the Database-grid attrs (data-table/id/field)
   so editing/selection work unchanged, PLUS data-sheet/r/c so the toolbar can
   target it for per-cell formatting, and renders its fmt (fill/text/bold/italic/
   size/border) like the scheduler. */
function sheetCellStyles(fmt) {
  fmt = fmt || {};
  var td = "", cell = "";
  if (isHex(fmt.fill)) td += "background-color:" + fmt.fill + ";";
  cell += cellBorderCss({ fmt: fmt });
  if (isHex(fmt.text)) cell += "color:" + fmt.text + ";";
  else if (isHex(fmt.fill)) cell += "color:" + textOn(fmt.fill) + ";";
  if (fmt.bold) cell += "font-weight:700;";
  if (fmt.italic) cell += "font-style:italic;";
  if (fmt.size) { var _fs = parseInt(fmt.size, 10); if (_fs > 0) cell += "font-size:" + _fs + "px;"; }
  if (cssFont(fmt.font)) cell += "font-family:" + cssFont(fmt.font) + ";";
  if (fmt.align === "left" || fmt.align === "center" || fmt.align === "right") cell += "text-align:" + fmt.align + ";";
  if (fmt.wrap) cell += "white-space:pre-wrap;overflow-wrap:anywhere;";
  return { td: td, cell: cell };
}
function sheetCellHtml(sid, r, c, cell) {
  var raw = cell ? cell.value : "", fx = sheetIsFormula(raw), val = sheetShown(sid, r, c), st = sheetCellStyles(cell && cell.fmt);
  return '<td data-key="sheet-' + sid + "-" + r + "|" + c + '" data-table="sheet" data-id="' + sid +
    '" data-field="' + r + "|" + c + '" data-sheet="' + sid + '" data-r="' + r + '" data-c="' + c + '"' +
    (fx ? ' class="sheet-fx' + (SHEET_ERRS.indexOf(val) >= 0 ? " sheet-err" : "") + '" title="' + esc(raw) + '"' : "") +
    (st.td ? ' style="' + st.td + '"' : "") + '><div class="cell"' + (st.cell ? ' style="' + st.cell + '"' : "") +
    ">" + cellDisplayHtml(val) + "</div></td>";
}
/* In-place repaint of one sheet cell so multi-cell formatting keeps the
   selection (replacing the <td> would drop .sel/.selrange and stale SELSET). */
function repaintSheetCell(sid, r, c) {
  var td = document.querySelector('td[data-sheet="' + sid + '"][data-r="' + r + '"][data-c="' + c + '"]');
  if (!td) return;
  var sc = (SHEETCELLS[sid] || {})[r + "|" + c] || { value: null, fmt: {} };
  var st = sheetCellStyles(sc.fmt);
  td.style.background = ""; td.style.cssText = st.td;
  var cell = td.querySelector(".cell");
  if (cell) { cell.style.cssText = st.cell; cell.innerHTML = cellDisplayHtml(sheetShown(sid, r, c)); }
}
/* A custom spreadsheet sheet (D74) — a blank grid the user grows at will. Cells
   reuse the Database grid machinery (data-key/table/id/field), so selection,
   arrow-key navigation, and type-to-edit all work for free; saves route through
   gridCellSet's `table==="sheet"` branch. */
function vSheet(id) {
  var sh = sheetById(id);
  if (!sh) return '<div class="card"><p>Sheet not found.</p></div>';
  var cells = SHEETCELLS[id] || {};
  SHEET_SHOWN[id] = sheetCompute(id);
  var h = '<div class="grid-wrap"><table class="data sheet" style="width:' + sheetTableWidth(sh) +
    'px"><thead><tr><th class="sheet-corner"></th>';
  // Each letter / number has a grab edge: drag to resize, double-click to fit (15-sheet-formulas.js).
  for (var c = 0; c < sh.n_cols; c++) h += '<th class="sheet-colh" data-sid="' + id + '" data-c="' + c + '" style="width:' + sheetColW(sh, c) + 'px">' + colLetter(c) +
    '<span class="sheet-rs sheet-rs-w" data-sid="' + id + '" data-axis="w" data-i="' + c + '" title="Drag to resize, double-click to fit"></span></th>';
  h += '<th class="sheet-plus" data-sheet-addcol="' + id + '" title="Add column">+</th>';
  h += "</tr></thead><tbody>";
  for (var r = 0; r < sh.n_rows; r++) {
    var rh = sheetRowH(sh, r);
    h += '<tr' + (rh ? ' style="height:' + rh + 'px"' : "") + '><td class="sheet-rowh" data-sid="' + id + '" data-r="' + r + '">' + (r + 1) +
      '<span class="sheet-rs sheet-rs-h" data-sid="' + id + '" data-axis="h" data-i="' + r + '" title="Drag to resize, double-click to reset"></span></td>';
    for (var cc = 0; cc < sh.n_cols; cc++) {
      var cell = cells[r + "|" + cc];
      h += sheetCellHtml(id, r, cc, cell);
    }
    h += '<td class="sheet-plusgap"></td></tr>';
  }
  h += '<tr><td class="sheet-plus" data-sheet-addrow="' + id + '" title="Add row">+</td>' +
    '<td colspan="' + (sh.n_cols + 1) + '"></td></tr>';
  return h + "</tbody></table></div>";
}
