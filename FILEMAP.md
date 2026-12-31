# Dept 12 Dashboard — File Map

A quick guide to what's where. Search this page (⌘F) for a screen, a
button, or a word, and it points you to the file and the part of the file.

---

## 1. How it all connects

```
 Dashboard (dispatcher, signs in)       Driver page /driver/      Bag plant page /bagplant/
   https://rexiusfleet.github.io/Flatbed/   (Kevin's app, signs in)    (Kevin's app, read-only)
   │  index.html loads, in order:           │ driver/index.html         │ bagplant/index.html
   │    (vendor/*.js ─ PDF reading, merging, OCR: loaded on first use)   │   (both load driver/driver.js,
   │    config.js ─── which Supabase project (public URL + public key)  │    publish-schedule.js, config.js)
   │    publish-schedule.js ─ builds the schedule drivers/bag plant see │
   │    supabase-api.js ─ the "phone line" to Supabase: sign-in + data  │
   │    app.js ───── the whole dashboard (built from src/js/ by build.js)│
   │    app.css ──── how it looks (driver pages reuse it + driver.css)  │
   ▼                                        ▼                           ▼
 Supabase project  hejfskuvehauviocqhxu  (supabase.com dashboard)
   ├─ Authentication ─── the dashboard login (email + password)
   ├─ Database ───────── all the data (orders, loads, customers, trucks…)
   │    ├─ tables              → Table Editor
   │    ├─ api_* functions     → the dashboard's business rules (staff only, need sign-in)
   │    ├─ public_* functions  → read the published schedule, add notes, register scans, log views
   │    │                         (still open to the public key until the cutover SQL is run)
   │    └─ app_* functions     → the same, for the driver / bag plant pages signed in as the app login
   │                             (flatbedauth@rexius.com): they take an employee number and work out the driver
   ├─ Edge Functions ─── code that holds private keys, runs on Supabase's servers
   │    ├─ motive-sync         → ONE function, three jobs picked by `mode` in the request:
   │    │                          (no mode)       old per-order mileage fill
   │    │                          "days"         truck-days (miles, odometers, first on / last off, hours worked)
   │    │                          "unidentified" gives shop yard-move trips to Shop Mechanic 1 / 2 (see §8)
   │    ├─ ors                 → OpenRouteService: address lookup for a new Pick/Drop location
   │    └─ sheets-push         → unused (still deployed; to be deleted in Supabase, see §6)
   ├─ Edge Function Secrets ─ MOTIVE_API_KEY, ORS_API_KEY (GOOGLE_SERVICE_ACCOUNT_JSON is unused)
   └─ Storage ────────── "documents" bucket (private) for PDFs dropped in the app and driver scans
```

**The one rule:** the browser never holds a secret. Everything the browser
needs is public by design (`config.js`). Anything needing a private key
(Motive) goes through an Edge Function on Supabase. There is no Google
Sheets or Google Maps code any more.

**Publishing:** dispatch edits do NOT reach drivers or the bag plant until
**Publish Schedule** is pressed (Scheduler, Current Week, Driver Tabs). That
builds the week in the browser and saves it as the latest published copy;
the driver and bag plant pages check for it on load, on return to the tab and
every 2 minutes (a small "when was it last published" call; the full schedule
is loaded only when that is newer), with a full reload every 90 minutes as a
backup. There is no Refresh button.

**Live load details (no publish needed):** on loads that are already published, PO / PU #, Delivery #, Load #, Rexius
Order #, the Dispatch Note, the pick / drop appointment text, Tarp and Curtain Van come straight from the orders
(`public_live_order_details`, SQL 2026-12-08_03) and are laid over the published copy on the driver page
(`driver/driver.js` → `liveDetails`: after the schedule draws, every 2 minutes, and when the dashboard signals a change,
`supabase-api.js` → `detailsPing`, Realtime event `details`, `driver/live.js`). Where a load sits, cell notes and days off
still need a publish. Not on the bag plant page.

**Driver activity "Seen" / "Old"**: each full publish saves `truck_changed_at` in the published copy (`truckChangedAt` in
supabase-api.js): for every truck, when its part last changed (its tab and Current Week column from today on, its orders' paperwork
and Tarp / Curtain Van). A driver who opened the schedule after their own part last changed stays "Seen" (`seenState`), so a publish
that didn't touch their loads doesn't turn them "Old". Before the first publish that has it, the last publish time is used.

**Changes counter** (header, "Published … · N changes"): compares the latest published copy with what Publish Schedule
would send now (`supabase-api.js` route `publish/compare`, `04-views.js` → `pubItems` / `pubDiff` / `pubCompare`), a few
seconds after edits stop (`window.dept12AfterWrite`). It counts loads placed / moved / removed / changed, typed or colored
cells, days off, trucks, paperwork, and the days shown; the live details above never count. The tooltip lists them.

**Each driver's own days:** right-click **Publish Schedule** → Publish settings (`src/js/17-publish.js`): a driver can get
their own number of days (kept on that computer, `localStorage.pubTruckDays`). Publish Schedule then asks first, publishes
everyone as usual and swaps each such driver's tab for their own days with `api_publish_truck` (`supabase-api.js` →
`buildPublishOwn`, route `sheets/push-driver-tabs` with `truck_days`; the changes counter builds the same way). Their
Current Week column keeps everyone's days. Driver Tabs shows the driver's own days.

**Publish one driver:** Driver Tabs → Publish *Name* Only, pick the first day (today to
start) and how many days. Only that driver's tab (for those days) and their
column on Current Week (for the days everyone already has) are sent; every
other driver keeps what they had. That copy is marked `partial`, so the
dashboard's "last publish" and the Drivers See From window still follow the last full Publish Schedule
(the changes counter compares with the merged copy drivers have, so a one-driver publish clears that driver's part). Only that truck's loads count as
published (`loads.pushed_at`), and a chip goes back to the published look when
its own load is published after its last edit.

**Every dispatcher sees the same window:** each publish saves the Drivers See
From date and Days it was sent with (`payload.dash_window`), and every
dashboard switches to the newest one within 15 seconds (`adoptPublishedWindow`).

### What calls what

| When you… | The browser (file → function) | Which calls, on Supabase |
|---|---|---|
| open the site / sign in | `supabase-api.js` → `renderLoginGate`, `localAuthCheck` | Authentication (password sign-in) |
| open the dashboard | `app.js` → `reload()` → `api("bootstrap")` → `supabase-api.js` → `loadBootstrap` | `api_bootstrap_v2` (everything except 2025 history older than ~90 days); the view `dept12_boot_orders` lists columns explicitly, so newer `orders` columns are fetched separately (`loadWithColumns`, list `EXTRA_COLS`), except `transfer_no` (the IF number), which `2026-11-03_02` added to the view itself |
| save anything (then refresh) | same `api("bootstrap")` | `api_bootstrap_since` — only rows changed since the last fetch, found through the History log |
| scroll / jump / search back past ~90 days | `app.js` → `ensureHistory()` | `api_bootstrap_history` — the older history, once per session |
| change anything | `app.js` → `api("<route>", {...})` | `supabase-api.js` → `ROUTES["<route>"]` → a Database function or table |
| click **Sync Delivery Dates** (on the page bar of Scheduler, Current Week, Driver Tabs and the three order pages: `syncDatesBtnHtml`) | `app.js` → `runSyncAll` → `api("sync-delivery-dates")`, then `motEnsure` (pulls only Motive days not saved yet), then `mrvOpen` (the mileage review window: miles and cost per delivered order, Save confirms). The ELD miles for a card are matched by DRIVER (`motDriverDay`): the Motive rows that day listing the truck's scheduled driver (first name), so a driver in another truck still gets his real miles (the card says "drove truck 80"); no match, or two drivers sharing a first name, falls back to the truck's own row. On phones the button reads "Sync DD" and each order in the window is its own block | `api_sync_delivery_dates`; Edge Function `motive-sync` (mode "days") → Motive; `api_motive_days_save` / `_list` (table `motive_daily`); `api_freight`; `orders.miles_confirmed_at` |
| open **ELD** (sidebar, below Database; `motive` in the code) | `vMotive` (date presets `MOT_PER`, `motRangeHtml`, one Mon–Sun table per week `motWeekGrid`, the one-day view `motDayHtml`, a truck-day's orders `motOrdersHtml`), Pull From Motive → `motPullVisible` → `motPull` | `api_motive_days_list`; Pull From Motive → `motive-sync` (mode "days") → `api_motive_days_save` |
| click **Publish Schedule** | `api("sheets/push-driver-tabs")` (the route keeps its old name) → `buildPublish` → `publish-schedule.js` | `driver_week_dates` / `driver_week_data`, then `api_publish_schedule` (it also adds TARP / CURTAIN VAN per order, `payload.order_flags`) |
| **Publish one driver** (Driver Tabs) | `app.js` → `publishTruckAsk`, `publishTruckGo`, `publishTruckRun`; `api("sheets/publish-truck")` builds twice (`buildPublish`: the picked days, and everyone's days) | `public_published_schedule`, `driver_week_dates` / `driver_week_data`, then `api_publish_truck` |
| drop / view a PDF | `api("document")`, `openViewer`, `fetchStoredFile` | Storage bucket `documents` + `api_document_save` |
| open Reports | `vReports` → `api("report-rows")`; the cards (`rdxHtml`, from the list `RDX_CAT`) | `api_report_rows` (falls back to `api_report` "dump" if that function is missing); which cards show and their order is the saved row `__dashboard2` (`api_saved_report_*`) |
| open **Billing → Internal Transfers** | `vTransfers` (one spreadsheet, a row per order: Ready To Transfer → `trfDue`, untick a row to hold it back; Needs Miles Or Cost → `trfNoCost`, typed in the row; miles and $ are boxes on past batch lines too (`data-trfmiles` → `transfer/line-miles`, `data-trfline`); Transferred by year, month and batch; Delivered Since → `trfSince`), Mark Transfer Done → `trfMarkModal` | `api_transfer_list` / `_create` / `_lines` / `_delete`; Missing a cost saves through `api_freight` |
| export a report | `api("report/<name>")` or the pivot's Export CSV | Database function `api_report` → CSV built in the browser |
| open History | `13-history` section → `api("history…")` | `api_history_list` / `_preview` / `_revert` |
| driver opens `/driver/` or `/bagplant/` (signed in by the company app) | `driver/driver.js` → app mode (`appStart`, `appResolve`, `rpcPublic`); while the company app signs a driver in, a "Signing in…" card shows instead of the sign-in form (`vAppLoading`); drivers never see the email form (a failed or missing sign-in says to reopen from RexiusApp), and right-clicking that card shows it for the office; a RexiusApp pass is renewed early (past half its life or within 3 minutes of its end, and when the page comes back to the front: `renewEarly`), and a renewal that hits a server error (5xx) keeps the driver signed in and is retried, and a refused pass (401) is renewed once before signing out; when a sign-in ends, the card says why in small gray text (what RexiusApp answered, how long the pass lasted: `SIGNIN_DIAG`, kept on the device as `dept12-signin-diag`) | `app_driver_by_employee` (employee number → driver + current truck), `public_published_schedule`, `app_log_view` ("Seen by"), `app_add_driver_note`, `app_register_scan`, `public_driver_activity` |
| add / rename / switch / retire a driver in **Database → Fleet** | `app.js` → `addDriverModal`, the `data-truckdriver` blur handler, `spareDriversHtml`, `formerDriversHtml`, `data-driveractive` | `api("driver")` (adds a driver), `truck/driver` → `api_truck_driver` (puts a driver on a truck), `row` (rename, Active), `driver/employee-no`, `driver/phone`, `driver/delete` → `api_driver_delete`, `driver/former` (reads inactive drivers) |

---

## 2. Files in this repo

| File | What it is | Edit it when… |
|---|---|---|
| `index.html` | The page skeleton: header, sidebar, main area, Staging rail, drawer. Loads the scripts in order. | Adding a new script or a new always-there element. |
| `config.js` | Supabase project URL + publishable key. Public by design. | Moving to a different Supabase project. **Never put a secret key here.** |
| `supabase-api.js` | Sign-in (shared login), the Supabase request helpers, the route table that turns `api("…")` calls into Supabase calls, document storage helpers, report CSV builder, History labels. | Adding a new kind of save/load, or changing how login works. |
| `app.js` | The whole dashboard UI, about 18,000 lines in one file. **Built, do not edit by hand:** it is the files in `src/js/` joined in order (see §3). | Never directly; edit `src/js/`. |
| `src/js/` | The source of `app.js`: `head.js` (opens the one shared scope), one file per section `01-core.js` … `18-trackers.js`, `tail.js` (closes it). All sections share one private scope, so a function in one file is callable from every other. | Almost any change to screens, buttons, behavior. Then run `node build.js`. |
| `build.js` | Joins `src/js/*` into `app.js` and sets every `?v=` cache tag in the three html files to a short hash of that file, so a browser re-fetches a file exactly when it changed. `node build.js` rebuilds; `node build.js --check` changes nothing and fails if anything is out of date. Node only, no packages. | Adding a new section file (add it to `JS_PARTS`). |
| `publish-schedule.js` | Builds the week (each driver tab + Current Week) that **Publish Schedule** saves for the driver and bag plant pages. Global `Dept12BuildSchedule`. Keep it matching `vDriverView`. Also names a day's rows by time of day (**AM, MID AM, PM**; every added row is PM): `Dept12SlotName`, and the small labels it places in the date column of every grid (Scheduler, Current Week, the drivers' Current Week, the bag plant page). | Changing the driver-tab layout or the AM / MID AM / PM row names. |
| `ratecon-parser.js` | The rate con reader: `Dept12RateCon.parse(text, opts)` turns OCR text, a PDF text layer, or a pasted email into load #, PO, rate, broker, pickup, delivery (with appointment text), each marked `ok` or `check`. One handler per broker layout (Tradewinds, Nationwide, Aaron Wilson / Smokey Mountain, OpenRoad, Iosco, the ITS dispatch family, Oasis, Vanport, Inland, labeled-form brokers) plus a generic reader, an email reader, and a reader for a customer's own dispatch screen pasted from an email ("Dispatched 09/22/26", "Cust PO. #", fuel surcharge). It reads numbers, rate and the stops; it does not read notes. Runs in the browser and in node, so it can be tested on its own. | A new broker's rate cons read wrong: add or fix its handler. |
| `app.css` | All styling (colors, spacing, fonts). Design tokens at the top (`--brand`, `--fs-…`). Also used by the driver and bag plant pages. | Anything visual. |
| `driver/index.html`, `driver/driver.js`, `driver/driver.css`, `driver/scanner.js`, `driver/paperwork.js`, `driver/outbox.js`, `driver/pinch.js`, `driver/loadpop.js`, `driver/places.js`, `driver/live.js` | The driver page (`/driver/`): needs the app sign-in (`REQUIRE_APP_LOGIN` at the top of `driver.js`; `?app=1` forces it on). The company app passes the login and employee number in the link hash (`#access_token=…&refresh_token=…&emp=…`) or through `window.dept12App` (`setSession`, `setEmployee`, `signOut`); a sign-in form is the fallback. The employee number is checked in the database; no match = Current Week only, no personal tab. The old name picker is still in the code behind `NAME_PICKER`. Names show as first names (`dFirst`). `paperwork.js` is the paperwork viewer: a PDF the office marked **Show To Driver** is listed as a PDF file chip on the load (next to the scan's chip), opens full screen (one slim bar: Close, title, Notes, Sign, Send; Undo / Clear / Done in a strip at the bottom while signing; pages fit the width, two-finger pinch or Ctrl + wheel zooms up to 4x and redraws them sharp, as does turning the phone), and a driver can sign it with a finger or pencil; Send Signed Copy stamps the drawing onto a copy (pdf-lib) and uploads it like a scan (`sendScan`), so it arrives as that driver's POD. pdf.js and pdf-lib load only when one is opened. Every request has a time limit (`fetchTimeout`); the last schedule that loaded is kept on the phone (`cacheSave` / `cacheLoad`) so the page reopens with no signal; notes, scans and signed copies are saved on the phone first and sent by themselves (`driver/outbox.js`, `outboxFlush`, retried when the signal is back). The bag plant page (same file) shows a banner line, a zoom toggle (100% to start), and an Outside Carrier column. Current Week + own tab, notes, POD/BOL scanner (`scanner.js`: take a photo, drag the four corners onto the page, it straightens it and removes shadows; Adjust Edges after), "Seen by". Reads only the published schedule. Two-finger zoom on the schedule (`pinch.js`, no buttons; the size is `--pinch` on `<body>`, applied in `driver.css`, remembered on the phone as `dept12-drv-pinch`; not on the bag plant page). Email-and-password sign-ins (the bag plant's shared login, drivers who use the form) stay signed in: the pass is renewed by the device's own clock (`expires_in`), renewal first takes the newest key another copy of the page saved (`appKeptSession`; Supabase cancels a sign-in when a retired key is used after its 10-second grace), a refused request renews once and asks again before signing out, and a tab follows another tab's renewal (`storage` event). Rexius sign-ins are unchanged. `loadpop.js`: tap a load on Current Week for its full card (`popCard`). `places.js`: the Pick/Drop List tab, a location's photos and files, edit requests, and Messages with the office. `live.js`: hears a publish the moment it happens (the 2-minute check is the backup). A driver's own tab is one card layout on every screen, and text is the same size on every device. Also try `/driver/?demo` for sample data. `driver.js` has its own copy of the chip rendering (`dvCardHtml` / `dvChip` in `app.js` is the dashboard's copy of the same card; keep both in step). | Anything drivers see. |
| `bagplant/index.html` | The bag plant page (`/bagplant/`). Same `driver/driver.js` (and the same sign-in), switched to bag plant mode by `FLATBED_MODE`. Backhaul flags are hidden from it. | Rarely; look changes go in `driver.js`/`driver.css`. |
| `bagplant/fit.js` | Sizes the bag plant page for a TV. Look: `body.bp-fit` at the end of `driver/driver.css`. | Rarely. |
| `rexius-logo.png` | Header/login logo. | — |
| `vendor/pdf.min.js`, `pdf.worker.min.js` | pdf.js — reads text out of PDFs (rate cons, invoices). Always opened with `isEvalSupported: false` (a booby-trapped PDF could run code in this version otherwise). Not in index.html: `loadVendor("pdfjs")` in `src/js/02-chips-extract.js` loads it the first time a PDF is read. | Never (third-party). |
| `vendor/pdf-lib.min.js` | Splits and merges PDFs (invoice batches, billing packages, the signed copy) and builds the driver scanner's PDF. Loaded on first use: `loadVendor("pdflib")` on the dashboard, `loadPdfLib` in `driver/scanner.js` (starts when the scanner opens). | Never. |
| `vendor/tesseract*.js`, `worker.min.js`, `eng.traineddata.gz` | OCR for scanned PDFs with no text. Loaded on first use (`loadVendor("tess")` via `getOcrWorker`); opening External Orders warms it up. | Never. |
| `.gitignore` | Stops secret files and business data from ever being uploaded. | Rarely. Keep it. |

**Not in this repo (on purpose, local-only on the owner's computer):**
`DESIGN.md`, `CLAUDE.md`, `BACKLOG.md`, `archive/` (the removed Google Sheets
and Maps code), `supabase/sql/` (the dated SQL change files the owner pastes into
the SQL Editor), `.claude/` (local dev server `serve.py` and test pages),
`secrets/`, `guide/`, `imports/`, `outreach/`, and the side projects `east_portal/` and
`mass-draft-app/` (drops billing PDFs into Outlook drafts, files them on their orders and marks them billed; has its own README).
The Edge Function source is in `supabase/functions/` (local too). The original database setup
(`supabase/migrations/`) is not on this computer any more: read a function's current text in Supabase.

---

## 3. Inside `app.js` — section by section

Each section is its own file in `src/js/`, e.g. `04-views` is
`src/js/04-views.js` (a letter marks a continuation: `04b-orders.js`). `node build.js` joins them, in order, into `app.js`,
which keeps the same `═══ 04-views` banners, so a search there still lands in
the right place. Edit the `src/js/` file, never `app.js`. Everything shares
one private scope (one IIFE: `src/js/head.js` opens it, `src/js/tail.js`
closes it), so files call each other's functions freely and no name leaks
onto `window`. Two functions with the same name anywhere in `src/js/` would
silently override each other (the later file wins): search before naming.

| File in `src/js/` (banner in `app.js`) | What lives there | Key functions |
|---|---|---|
| `01-core.js` | Global state, helpers, preferences (theme, accent, font), sidebar navigation, keyboard shortcuts, order-number formatting. | `NAV` list (in 05), `renderSideNav`, `runShortcut`, `formatOrderNumber`, `toast` |
| `02-chips-extract.js` | Lookups (`order()`, `party()`), what a **chip** says and what color it is, date helpers, the lines a chip is made of (`ckNumsHtml`, `ckPlaceHtml`, `ckHalfHtml`), US federal holidays on the schedule's date column (`holidaysFor` / `holidayOf`, worked out per year, with the observed Friday or Monday for a weekend holiday; shown on Scheduler, Current Week and Driver Tabs), **PDF text + OCR + rate-con parsing** (`parseRateCon` wraps `ratecon-parser.js`), broker matching, and rate-con **autofill** (`afApply`, `afMatchLocation`). | `buildChip`, `chipHtml`, `pushColorFor`, `cellHasLoad`, `parseRateCon`, `extractInvoiceInfo`, `ocrPdf`, `mergePdfs` |
| `03-drawer-billing.js` | The **order drawer** (the panel that slides in when you click a chip or row), pickup/delivery pickers, billing packages. | `openOrder` (external), `openInternalOrder` (bag), `openTransferOrder` (internal freight), `rateInputHtml` (External Rate), `locCombo`, `partyCombo`, `doPackage`, `billDone` |
| `04-views.js` | **Dispatch screens and what every screen shares**: the toolbar, Scheduler, Current Week, Driver Tabs, the rolling calendar, driver activity. | `toolbarHtml`, `vScheduler`, `vCurrentWeek`, `vDriverView`, `currentWeekDates` |
| `04b-orders.js` | **The three order trackers** (External Orders, Bag Orders, Internal Freight) and Billing: sortable column headers via `tsortTh` / `tsortRows`, covering open and Delivered / Billed rows; a cancelled order goes in the Billed (External) or Delivered (Bag Orders, Internal Freight) section, not the open list; values compared by `sortKey` / `compareGridValues`, shared with the Database grids. Miles, Transfer $ and Batch cells. | `vOrders`, `vInternal`, `vInternalFreight`, `vBilling`, `extOrderRowHtml`, `bagOrderRowHtml`, `xferOrderRowHtml`, `milesCell`, `freightCell`, `batchCell` |
| `04c-database.js` | **Database grids**, the built-in lists and custom sheets. | `vDatabase`, `vBuiltin`, `vSheet`, `fieldTh` |
| `04d-reports-eld.js` | **Report data, ELD and the Dashboard** (totals, then Internal and External cards; Add Card, remove, drag to reorder). | `vReports`, `vMotive` |
| `04e-transfers.js` | **Billing → Internal Transfers.** | `vTransfers`, `trfDue`, `trfNoCost` |
| `04f-shop.js` | **DVIR & Shop** page. | |
| `05-settings-nav-search.js` | Settings pages, the Staging rail, the **`render()` dispatcher** (decides which screen to draw), `reload()`, global search box, **Sync Delivery Dates** and the Motive mileage review window (`MOT`, `motBuckets`, `mrvCalc`). | `render`, `reload`, `vSettings`, `renderRail`, `renderSearch`, `NAV`, `runSyncAll`, `mrvOpen` |
| `05b-staging.js` | **Picking several staged loads** (drag a box, Shift / Cmd-click) and the Staging right-click menus, for one load, several, or a whole group. | `RAILSEL`, `railMenu`, `stageHoldMany`, `stageRemoveMany` |
| `06-modals-grids.js` | Popups (add customer/location/truck, Add New Location, bulk add orders, day note, confirm; every popup drags by its top bar and stays on screen: `MODAL_DRAG`, `modalClamp`), document viewer, spreadsheet-style cell editing, Database column tools. | `openModal`, `addLocationModal`, `parseLocationText`, `routeSectionHtml`, `openViewer`, `startEdit`/`commitEdit` |
| `06b-ratecon-sign.js` | **Document ingestion** (rate con → order, its review window) and the sign / edit window for PDFs. | `ingestRateCon`, `signDocument`, `docChipHtml` |
| `06c-neworder-invoices.js` | New Order (header button), the billing queue, loose documents and invoice batches. | `ingestLoose`, `ingestBatch` |
| `07-events.js` | The big **click / change / keyboard handlers** — where each button's action is wired. | Search the button's id or `data-…` attribute here, e.g. `"motive-sync"`, `data-report`, `new-order` |
| `08-undo.js` | ⌘Z / ⌘⇧Z undo-redo, and the save helpers that record undo steps. | `histPush`, `moveLoad`, `scheduleNote`, `orderFieldSet`, `freightValueSet` |
| `09-color.js` | Scheduler cell colors, truck-off days, copy/paste of cells, right-click menus, adding/removing day rows. | `openCtxMenu`, `openDayMenu`, `setTruckOff`, `copyCell`/`pasteCell`, `addDayRow` |
| `10-select.js` | Multi-cell selection (one outline that glides as you drag: `selRingPaint`), fill handle, copy / paste (a block pastes whole from one cell, any grid), moving a selection by its edge (any grid). | `selStart`, `fillHandleDown`, `pasteSelection`, `cellPos`, `noteDragStart`, `touchSelDown` (a finger: hold, then drag) |
| `11-toolbar.js` | The formatting toolbar (fill, text color, bold, borders, font, size, zoom) and drag-and-drop of chips onto cells/Staging. | `renderFmtBar`, `applyFormat`, `applyZoom`, `dropLoadOnCell` |
| `12-touch-boot.js` | Touch-screen dragging, sidebar resize, and **startup** (`bootDashboard`). | `bootDashboard`, `startTouchDrag` |
| `13-history.js` | The admin **History** panel (list, group by day, revert). | `renderHistoryPanel`, `openHistoryRevertPreview` |
| `14-driver-inbox.js` | **What drivers send in**: changes to a Pick/Drop location waiting for an OK, the location window (photos, files), and the Messages window. | `inboxLoad`, `chgDecide`, `locWinOpen`, `msgOpen`, `msgSend` |
| `15-sheet-formulas.js` | **Custom Database sheets: formulas, sizes, insert / delete.** Drag a column letter's or row number's edge to resize (double-click fits); saved on `sheets.layout`. Right-click a cell, letter or number to insert / delete rows and columns (`api_sheet_shift`; formulas pointing past it are fixed, a deleted reference becomes #REF!). Toolbar adds Align and Wrap on sheets. **Formulas** (`=A2+B2`, `=SUM(B2:B10)`, IF, AVERAGE, MIN, MAX, COUNT, COUNTIF, SUMIF, VLOOKUP, ROUND, CONCAT, TODAY…). The cell keeps the formula, the grid shows the answer; copy / fill move plain references (`$A$1` stays). Sheet cells save in place (no reload) and a block pasted into one cell fills from there, growing the sheet. | `sheetShift`, `sheetAdjustRefs`, `sheetSaveLayout`, `sheetCompute`, `sheetShown`, `repaintSheetValues`, `cellRawValue`, `showCellValue`, `sheetShiftFormula`; paste in `10-select.js` → `pasteSelection` / `pasteBlockFrom` |
| `16-drops.js` | **Load and Deliver halves**: placing, drawing, dragging and removing them, and loads that go out early with their pickup. | `placeDrop`, `dropChipHtml`, `moveHalf`, `removeDrop`, `aheadLoads` |
| `17-publish.js` | **Publish settings**: each driver's own number of days (right-click Publish Schedule), and the Publish Schedule button itself. | `pubSettingsOpen`, `pubSettingsPaint`, `pubDaysFor`, `pubCustom`, `publishScheduleClick`, `publishScheduleRun` |
| `18-trackers.js` | **Order trackers as spreadsheets** (Bag Orders, Internal Freight, External Orders): column widths you can drag (double-click a heading's edge to fit, right-click a heading to fit all or reset; kept on this computer), and the fill square on the box you are in (drag to fill, one Undo). Internal Freight is one list across every year. | `tcolW`, `trackerTableOpen`, `tcolFit`, `tcolSet`, `trackerFocusTd`, `trackerFill` |

---

## 4. The app, screen by screen

| Sidebar → screen | Draws it (in `04-views`) | What it reads/writes on Supabase |
|---|---|---|
| **Dispatch → Scheduler** | `vScheduler`, `schedCellHtml`, `buildChip` | `api_schedule` (place/move/note/clear), `api_load_carrier`, `api_unschedule`, `api_cell_color`, `api_cell_format`, `api_truck_off`, `api_day_note` |
| **Dispatch → Current Week** | `vCurrentWeek` | same as Scheduler; **Publish Schedule** → `publish-schedule.js` → `api_publish_schedule` |
| **Dispatch → Driver Tabs** | `vDriverView`, `dvCardHtml` (the same card the driver gets, editable; mirrors what the driver page shows; keep in step with `driver/driver.js`) | same as Scheduler + `publish-schedule.js` |
| **Orders → Bag Orders** | `vInternal`, `bagOrderRowHtml` | `api_internal_order_add` (numbering), `api_order_update`, `api_freight`, **Sync Mileage & Dates** (`motive-sync`, `api_sync_delivery_dates`) |
| **Orders → Internal Freight** | `vInternalFreight`, `xferOrderRowHtml` (Load Info, PO / Instructions, Dispatch Note typed right in the row, IF # as the last column, optional Pickup / Drop from the Pick/Drop List) | `api_transfer_order_add`, `api_order_update`, `api_freight`; `orders.transfer_no` is set by the database |
| **Orders → External Orders** | `vOrders`, `extOrderRowHtml` | `api_order_create`, `api_order_update`, `api_order_route_save`, `api_order_copy`, `api_order_cancel`, `api_order_delete` |
| **Billing → Invoices & Packages** | `vBilling`, `billDocCardHtml` (To Match cards), `invoiceCandidates` / `readInvoiceBands` (the invoice reader), `ingestBatch`, `attachInvoiceDoc` | `api_document_save` / `_attach` / `_delete` + Storage; `orders.billed_date` |
| **Billing → Internal Transfers** | `vTransfers` (one spreadsheet: Ready To Transfer, Needs Miles Or Cost, Transferred by year, month and batch) | `api_transfer_list` / `_create` / `_lines` / `_delete`, `api_freight` |
| **Reports → Dashboard** | `vReports`, `rdxHtml` (cards, Add Card, remove, reorder) | `api_report_rows`, `api_report` (CSV), `api_saved_report_list` / `_save` |
| **ELD** (below Database; `motive` in the code) | `vMotive` (dates, trucks, Miles by day, one-day view, orders on a truck-day) | `api_motive_days_list`, `motive-sync`, `api_motive_days_save` |
| **Database** (tabs across the top) | `vDatabase` → `vBuiltin` (Bagger Customers, External Customers, Pick/Drop, Drivers (code name `fleet`: the trucks and their drivers), Internal Freight departments, and databases made with Add Database such as Equipment: their text cells are ordinary grid cells saved through `gridCellSet("records", …)`), `vSheet` (custom sheets). Rename a tab or column by double-click or right-click (`renameEntityAt` / `renameFieldAt` in `07-events.js`); add columns with the + header | `api_row_update`, `api_row_custom`, `api_grid_row_*`, `api_database_archive`, `api_grid_column_*`, `api_entity_*`, `api_field_*`, `api_record_*`, `api_sheet*` |
| **Settings** (gear, bottom left) | `vSettings` (General, Shortcuts) | `api_order_number_settings_save` |
| **History** (clock icon, toolbar) | `13-history` | `api_history_list`, `api_history_preview`, `api_history_revert` |
| **Order drawer** (click any chip/row) | `03-drawer-billing` → `openOrder` / `openInternalOrder` / `openTransferOrder` | `api_order_update`, `api_freight`, documents |

---

## 5. Inside `supabase-api.js`

| Search for | What it does |
|---|---|
| `renderLoginGate` / top-of-file comment | How sign-in works. Any signed-in account has full access (the database check `dept12_is_admin()` is simply "signed in"); who can sign in is managed in Supabase, with public sign-ups turned off. |
| `function sbFetch` | Every request to Supabase goes through here (adds the key + login token, refreshes the login when it expires). |
| `function rpc` / `function rest` | Call a Database function / read or write a table directly. |
| `loadBootstrap` | Dashboard data: first load, "only what changed" refreshes, packed-row unpacking, the older-history loader. Falls back to the old `api_bootstrap` if the new functions aren't in the database. |
| `var ROUTES` | **The route table.** `api("order/update")` → `ROUTES["order/update"]` → `api_order_update`. Look here to find what any button actually does on Supabase. |
| `HISTORY_LABELS` | The names shown in the History panel for each kind of change. |
| `REPORT_LABELS` | The column headers used in exported CSVs. |
| `storageUpload`, `storedFileUrl`, `fetchStoredFile` | PDFs in the private Storage bucket (short-lived links only). |

---

## 6. On Supabase (not in this repo)

| Where in the Supabase dashboard | What's there |
|---|---|
| **Table Editor** | The data. Main tables: `orders`, `loads`, `load_orders` (which order is on which load), `schedule_notes` (text in Scheduler cells), `truck_off_days`, `day_notes`, `parties` (customers + brokers + carriers), `locations` (Pick/Drop list + bagger stores), `trucks`, `drivers`, `driver_truck_assignments`, `departments`, `order_stops` / `load_stops` (multi-stop routes), `documents`, `categories` (cell colors), `entities` / `fields` / `records` (custom databases), `sheets` / `sheet_cells` (custom sheets), `audit_events` / `audit_changes` (History), `published_schedules` (what Publish Schedule saves), `driver_notes`, driver scan/view activity, `saved_reports` (the Reports dashboard layout). |
| **Database → Functions** | Every `api_…` function (the business rules), plus `dept12_…` helpers. No full copy in this folder: read the current text in Supabase, or the newest `supabase/sql/` file that changes it. |
| **Edge Functions** | `motive-sync` (in use: mileage, truck-days, shop trips). `ors` (in use: finds an address for a new Pick/Drop location, `address/lookup`). `sheets-push` is unused and still deployed (to be deleted). The source is pasted into Supabase by hand (Edge Functions → motive-sync → Deploy); the owner's local copies are `supabase/functions/motive-sync/index.ts` and `supabase/functions/ors/index.ts`, not in git. |
| **Edge Functions → Secrets** | `MOTIVE_API_KEY`, `ORS_API_KEY` (need an admin to add). |
| **Authentication → Users** | The logins. Add people here (turn "Allow new users to sign up" OFF: that is the whole gate). Every signed-in login is treated the same, including the company app's `flatbedauth@rexius.com`. The old `dept12_private.allowed_logins` / `app_logins` lists and `dept12_check_request()` exist but are not used. |
| **Storage → documents** | Uploaded PDFs, in folders named by order ID. |
| **SQL Editor** | Where we paste database changes. Files in `supabase/sql/` (local): `2026-10-19_01` employee numbers, `2026-10-21_01` driver phone, `_02` lock the public key out of everything but the open driver functions, `_03` app login (flatbedauth) + `app_*` functions, `_04` delete a driver, `_05` CUTOVER (closes the open driver functions; run only when the company app is live; use the newer `2026-12-28_01` instead, undo `2026-12-28_02`), `_06` rollback of the cutover, `_07` temporary dispatcher access for flatbedauth. `2026-10-23_02` lets a signed-in login download documents marked Show To Driver (function `dept12_doc_driver_visible`, storage rule `documents_driver_read`), `2026-10-23_05` adds each scan's file location to what drivers see back (`public_driver_activity`), so a scan opens from any phone, `2026-10-23_04` makes every signed-in login work the same on the driver functions and driver scans (`dept12_app_caller()` = signed in). `2026-10-23_07` lets any document be deleted, `_08` makes saving a note / registering a scan safe to repeat (no duplicates after a lost reply), `_10` and `_12` add outside-carrier loads to `driver_week_data` (`_12`: any load marked `is_carrier`, named or not), `_11` the page banner (`dept12_private.ticker`), `2026-10-23_13` transfer adjustments (`transfer_adjustments`: cost changes made after a transfer go out as plus / minus lines in the next batch). `2026-11-03_01` the Map column on the Pick/Drop List (`fields` row for `locations.map_url`) and the pickup / drop map links in Publish Schedule (`api_publish_schedule` keep-list). `2026-11-03_02` internal freight numbers: `orders.transfer_year`, `transfer_seq`, `transfer_no` (IF-YY-NN, year of the Ordered date, lowest free number, never edited) set by the trigger `orders_transfer_number` (`dept12_transfer_number`), and `transfer_no` added to `dept12_boot_orders`. `2026-12-03_01` a login meant only for the bag plant page (`dept12_private.page_only_logins`; undo `_02`), `_04` the Curtain Van column (`orders.curtain_van`, saved by `api_order_update`), `_05` Publish one driver (`api_publish_truck`) and TARP / CURTAIN VAN added by `api_publish_schedule`. `2026-11-20_03`, `2026-12-01_01` to `_03` drivers' Pick/Drop List, edit requests, files and messages. `2026-12-02_01` to `_05` delete a custom column, delete a bagger customer with its store, an order's own stop phone, copy an order, sync delivery dates through yesterday only. `2026-12-07_01` order number dashes. `2026-12-08_01`, `_02` custom sheet sizes, `_03` live load details. `2026-12-15_01` IF numbers without a year (replaces the numbering in `2026-11-03_02`), `_02` a copied order keeps only its customer and stops, `_03`, `_04` Chip Name on places. `2026-12-16_01` a date note for drivers. `2026-12-17_01` publish keeps the store map. `2026-12-18_01` transfer edits, `_02` a place's ZIP can be saved. `2026-12-31_01` extra stops on bag orders. |

---

## 7. Find it fast

Where it says `app.js` → a name, the code is in one of the `src/js/` files:
find it with `grep -n "function name" src/js/*.js`, edit it there, then run
`node build.js`.

| I want to change… | Go to |
|---|---|
| What a chip says or its color | `src/js/02-chips-extract.js` → `buildChip`, `chipHtml`, `pushColorFor` |
| A screen's layout or columns | `src/js/04-views.js` and its `04b`–`04f` files → the `v…` function in §4 |
| What a button does | `src/js/07-events.js` → search the button's id; then `supabase-api.js` → `ROUTES` |
| A rule (numbering, locks, what can be moved) | Supabase → the matching `api_…` function (§4 lists which) |
| A popup / form | `src/js/06-modals-grids.js` (and `06b`, `06c`) → `…Modal` |
| Colors, spacing, fonts | `app.css` (tokens at the top) |
| Rate-con reading (what it fills, what it misses) | `ratecon-parser.js` (per-broker handlers), then `app.js` → `ingestRateCon`, `ingestParsed`, `afApply` |
| The window that confirms a rate con or pasted load before an order is made (no tags in the side window any more) | `app.js` → `nxoOpen` (one window: Rate Con / Paste Text / Blank tabs, boxes from `afFormHtml` / `afFormBind`, stop list `afStopsHtml`), then `ingestParsed` and `afApply` (fills only blank boxes) |
| The **Sign window** (a window over the app): a dragged-in rate con (or a document's **Sign** button) beside the review boxes, with initials / date / text box stamps (`sgnGhost` preview, `sgnEditText`), the signed copy written in a worker (`SGN_WRITER`, `sgnBuild`) and shown as a draggable file chip | `app.js` → `sgnOpen` (section "Sign window"), `afFormHtml` / `afFormBind` (the boxes), `ingestRateCon`, `signDocument`, `sgnBuild` (pdf-lib), styles `.sgn*` in `app.css` |
| The PDF **file chip** on each document row (drag it out, or click to save) and the "what are these?" window for dropped files | `app.js` → `docRowHtml`, `docChipHtml`, `docPrefetch` (`DOCBLOB`), `dropDocType`, `docTypeChooser`; `packageDocs` (a signed copy replaces its original) |
| Paste Load Info | `app.js` → `pasteLoadModal` (opens the New External Order window on its Paste Text tab), `nxoRead` (pasted text fills numbers, rate and appointment times only; Pickup and Drop are left empty to pick by hand, since text guessed them wrong. Uploaded rate con PDFs still match them) |
| Live updates when a second dispatcher changes something | `app.js` → `livePoll`, `liveBusy`, `liveApply` (every 4 seconds); `supabase-api.js` → route `bootstrap/poll` (asks `api_bootstrap_since`, which reads the History log) |
| New Order button (header): External / Bag Order / Internal Freight | `app.js` → `newOrderModal`, `newExternalModal`, `newBagPanel`, `newBagGo` (rows of Order # / Customer / PAL: + Add Another, paste several numbers or Excel rows; one number on file opens it, several add every new one and skip ones on file; a customer not on file gets **+ Add Customer**, which opens `addCustomerModal` with a `done` callback). The bag order side window has an editable **Order #** (`openInternalOrder`). |
| **No Order #** button and list (header, right of New Order): orders still missing a Rexius order number, typed in right there | `src/js/06c-neworder-invoices.js` → `noNumList`, `noNumSync`, `noNumRowHtml` (the boxes are ordinary `data-oedit` boxes, saved by `07-events.js`); styles `.nn-*` in `app.css`; the red NO ORDER # on a Scheduler chip is `NO_NUM_TAG` in `02-chips-extract.js` |
| The + that files a note to a customer or pick/drop (writes the stamped line into the existing Notes column) | `app.js` → `pnTargets`, `pnOpen`, `pnGo`, `pnSectionHtml` |
| Staging rail: new orders added automatically, labeled groups, shared between dispatchers | `app.js` → `reload()` (`AUTOSTAGE_OFF`), `renderRail`, `stageFromDB` / `stageSyncUp`; the list is stored on the orders themselves (`orders.autofill._staged`, no extra table) and read back in `reload()` → `stageFromDB` |
| A chip going back to the plain look after an edit until you publish again | `app.js` → `PUB.dirty` (order id → time of its last edit), `pubSetDirty`, and the `pushed` check at the top of `chipHtml` (compares with that load's own `pushed_at`) |
| Driver page: loads and typed notes | `driver/driver.js` → `vDriverCards` (one layout on every screen), `cardUnderHtml`, `tabChipHtml`; `driver/driver.css` → `.dvx-note-card` |
| Invoice reading | `app.js` → `extractInvoiceInfo` |
| The PDF/OCR libraries loading on first use (none load with the page) | `app.js` → `loadVendor`, `VENDOR` (`src/js/02-chips-extract.js`); driver page: `driver/scanner.js` → `loadPdfLib` |
| Cache tags (`?v=…`) on the script and style links | Set by `node build.js`; never edit them by hand |
| Keyboard shortcuts | `src/js/01-core.js` → `BASE_SHORTCUTS`, `runShortcut` |
| Sidebar menu items | `src/js/05-settings-nav-search.js` → `var NAV` |
| Right-click menu on the sidebar (a tab's pages) | `src/js/01-core.js` → the `#sidenav` `contextmenu` listener, `navGo`; drawn by `openMenu` (`09-color.js`) |
| Tags on a chip (APPT, TARP, CURTAIN VAN, EARLY / ANYTIME, FORKLIFT, LOAD / DELIVER) | `src/js/02-chips-extract.js` → `chipTags`, `tagsHtml`; `driver/driver.js` → `ordTags`, `tagsHtml`; look: `.tags` in `app.css` (`--fs-tag`; 11px on driver tabs) |
| What each line of a chip says (order # and pallets, place and city, halves) | `src/js/02-chips-extract.js` → `ckNumsHtml`, `ckPlaceHtml`, `ckHalfHtml`; the same three in `driver/driver.js`; sizes: `.ck-*` in `app.css` |
| Stop Info on a driver's tab (as typed), and when a load gets the APPT tag | `publish-schedule.js` → `Dept12ApptLike` (is it an appointment?); `driver/driver.js` → `apptTag`, `hasAppt`; `src/js/02-chips-extract.js` → `stopInfoHtml`, `apptHas` |
| Extra stops on a bag (07) order | `driver/driver.js` → `bagStopText`, `sideLines`, `loadMaps`; `src/js/04-views.js` → `bagStopPlace`, `sideLinesHtml`, `dvMaps` |
| Bag (07) order colors, and the color key drivers see | `src/js/02-chips-extract.js` → `designationColor`, `dept12BagColor`, `dept12BagKey`; `publish-schedule.js` → `chipFill`, `bag_key`; `driver/driver.js` → `bagKeyHtml` |
| Colors and fonts on a day off (OFF / PTO cells) | `src/js/04-views.js` → `offFill`, `offLabelHtml`, `offTabCell`; `publish-schedule.js` → `offLook` (`row.look`, `row.off_text`); `driver/driver.js` → `offTdHtml`, `offTabHtml` |
| What drivers and the bag plant see | `publish-schedule.js` (the data) and `driver/driver.js` (the look); keep `vDriverView` in `app.js` matching |
| Pickup/Drop table, External Rate, backhaul | `src/js/06-modals-grids.js` → `routeSectionHtml` (the Pickup/Drop table with Add Stop and drag reorder, on external and bag orders), `routeApply` (an edit shows at once), `routeQueue` (saves go out one at a time), `routeSettle`; `src/js/03-drawer-billing.js` → `rateInputHtml` |
| Reports dashboard cards | `src/js/04d-reports-eld.js` → `RDX_CAT` (every card), `rdxFigure` (the numbers), `rdxCardHtml`, `rdxOrder` / `rdxOrderSave` (what shows, saved row `__dashboard2`), `rdxAddOpen` (Add Card), `rdxRemove` |
| Delete rules for orders | `app.js` → `canDeleteOrder` (and the matching `api_order_delete` rules in Supabase) |
| Report columns | Supabase → `api_report_rows` / `api_report`; headers in `supabase-api.js` → `REPORT_LABELS` |
| Who can sign in | Supabase → Authentication → Users (sign-ups off); every signed-in login has the same access |
| Paperwork drivers can open: the **Show To Driver** switch on a document (flag in the document's `extracted_fields.driver_visible`), the list sent to drivers, the viewer and signing | `src/js/06b-ratecon-sign.js` → `docRowHtml`, `docDriverOn`, `docPaperDirty` (the switch, counted as an unpublished change); `supabase-api.js` → route `document/driver-visible` and the `payload.docs` step in `sheets/push-driver-tabs` (sent with Publish Schedule); `driver/driver.js` → `paperDocs`, `paperChips`, `scanList` / `scanHtml` (every scan of the order as a chip: a name the driver typed, "Signed <file>" for a signed copy, else "<order #> scan1, scan2…"; the name rides in the stored file's name, `scanSafeName` / `scanNameOf`), `filesHtml`, `openPaper`; `driver/paperwork.js` (`Dept12Paper.open`, `toPdf` maps a drawn point onto a rotated / cropped PDF page); styles `.paper*`, `.chip-files` in `driver/driver.css`. Reading the file needs the storage rule `documents_driver_read` (local SQL file `2026-10-23_02_driver_paperwork.sql`) |
| Billing → Internal Transfers: the year picker (opens on the current year; everything counts deliveries in that year), Ready to transfer through a delivery date, What goes out (one row per department; open it for its orders, marked when the last transfer missed one or the cost changed after a transfer), adjustments in a batch, Add Miles And Costs and its window, the batch tag on orders | `src/js/04e-transfers.js` → `trfYear`, `trfDue`, `trfLineWhat`, `vTransfers`, `trfNoCost`, `ncOpen`, `trfMarkModal`, `trfCsv`, `freightCell` / `trfStatusHtml` (the batch tag); database `api_transfer_list / create / lines`, tables `transfer_batches`, `transfer_batch_orders` (one row per order: an order is never transferred twice), `transfer_adjustments` |
| Internal freight numbers (IF-1, IF-2 … one count, no year; IF-26-01 before 2026-12-15) | Database trigger `orders_transfer_number`; shown by `xferOrderRowHtml` (IF #), `openTransferOrder`, search (`05-settings-nav-search.js`), `syncOrderLabel`, `motOrdersHtml`, `trfCsv` |
| Internal freight Pickup / Drop and maps (Pick/Drop List → Map) | `src/js/04b-orders.js` → `xferOrderRowHtml` (`locCombo`); `src/js/04-views.js` → `dvMaps`, `dvStoreMapBtn`, `dvChip` (PICK / DROP lines); `src/js/03-drawer-billing.js` → `openTransferOrder`; `driver/driver.js` → `loadMaps`, `storeMapBtn`, `openStoreMap`, `tabChipHtml` |
| Internal freight **PO / Instructions** | Saved in `orders.po_number` (no new column; live to drivers like other PO numbers). Shown under the department on the dashboard's Scheduler chip (`chipHtml`) and the side window (`openTransferOrder`); drivers get it as their **PO / PU #**, not on the chip (`publish-schedule.js` → `row.po_number`, `driver/driver.js` → `liveDetails`; Driver Tabs `dvCardHtml`). A driver's own tab shows the Dispatch Note only on its Note line (`transferChipText`) |
| External chips on past days | `cellInner` (`04-views.js`) passes `"past"` to `chipHtml`: a load on a day before today always has the published look (the truck's driver color), even after it is moved or edited. Future loads still go back to the plain look when edited after a publish |
| Order tracker cells: pick, copy, paste, clear (Bag Orders, Internal Freight, External Orders) | `src/js/10-select.js` → `tagTrackerCells` (`td[data-tc]` = order id \| field), `trackerCellValue`, `trackerValueFor` (dropdowns, Pickup / Drop and customers match by name, dates read like the date boxes, Miles / Transfer $ via `freightValueSet`), `trackerPaste` (one Undo; asks first over delivered, billed or cancelled orders), the paste listener for a block pasted into one box; hooks in `selStart` / `selMove` (Shift+click, drag out of a box), `pasteSelection`, `deleteSelection`, `fillValueOf`, and `render()`'s `cellQ` |
| **Load and Deliver halves** (a load's pickup or drop on another day or truck: runs long, trailer swap, picked up early) | `src/js/16-drops.js`: right-click a load > **Pickup Load** or **Deliver Load** (black boxes at the top of the menu, above a line); the next right-click offers only **Paste Load / Paste Drop** or Cancel; a half's own menu has no Pickup Load / Deliver Load (only Open order, Remove) (`DROP_CLIP` = { oid, which }, `placeDrop`; Esc cancels). Right-click only: there is no side-window section. Kept on the cell's schedule note: `fmt.pick` or `fmt.drop` = order id (`dropOf`, `legWhich`); whatever is typed in the cell is the note for the driver, the half shows under it (`dropChipHtml`: one compact half chip on the dashboard, drivers' Current Week and the bag plant page: a bag order: LOAD / DELIVER, the store and the forklift tag on one line, then its order # and pallets; a 12 load: the tag line, then the place and its city, no broker or numbers; Internal Freight: its whole Load Info. Plain with a dashed outline until the publish compare confirms drivers have that exact half (`PUB.same`), then its color; a thin solid outline in a darker shade of its own color (`--hb`, never the black of a load's outline) and a striped color strip so it never reads as a load (an external half in a soft tint of the driver color; a bag order keeps its store color and Internal Freight its load color, at full strength)). Clicking a half opens its load. Publish: `publish-schedule.js` → `dropChipText`, `row.pick` / `row.drop`, `row.drop_note`, `payload.picks` / `payload.drops`; a load outside the published days is added by `window.dept12DropOrders`. Driver page: `driver/driver.js` → `S.dropKeys` (key → pick / drop), `dropCardHtml` (note, LOAD / DELIVER, PICK: or DROP: address, phone and that stop's appointment (a bag order: only the appointment), the load's numbers and Dispatch Note, Scan POD saved to the load). A split load on the drivers' tabs: when a side has its own half, the full load's card leaves that PICK or DROP line off (`splitOf` in `tabChipHtml`), so it never shows twice. Not a second load: miles, billing and trackers don't count it. No SQL. A half can be dragged to another cell (`moveHalf` / `halfCanLand`; `data-half` on the chip; drag handlers in `11-toolbar.js`, touch in `12-touch-boot.js`): it moves with its typed note, the load stays put, and it lands only on a cell with no load, half or day off. |
| **Loads that go out early** (a load whose Pickup Load is in the published days but which sits on a later day) | `src/js/16-drops.js` → `aheadLoads` / `dept12AheadLoads` (found by the order id the half holds; every stop of a multi-stop load goes with it); `publish-schedule.js` adds that day to the end of the truck's own tab (`drivers[..].ahead`, its rows after the normal ones); `driver/driver.js` → `tabWin`; the dashboard's Driver Tabs draws it with "Goes out with its pickup" (`aheadForWindow`). Current Week is unchanged | none |
| **Date notes** (right-click a date on the Scheduler) | `src/js/06-modals-grids.js` → `dayNoteModal`: a Private Note (dashboard only) and a Note For Drivers; `supabase-api.js` reads `day_notes.driver_text` beside the first load and Publish sends `payload.day_notes` ({ date: text }) for the published days; `driver/driver.js` → `dayNoteHtml` (Current Week's date column and each tab's day heading; Current Week also marks Today) | `api_day_note`, `day_notes.driver_text` |
| ELD → Timekeeping: Show / Hide Inactive Days, and a driver's day in the side window (click a name: the ELD numbers, then that day's loads as on the Scheduler; click one to open the order, with a button back) | `src/js/04d-reports-eld.js` → `motIdleDays`, `openDriverDay`, `motWhoLoads`; the back button is in `setDrawerHtml` (`03-drawer-billing.js`); state `MOT.who`, `MOT.idle` |
| ELD page (`motive` in the code): dates, trucks, Miles by day, a truck-day's orders, the one-day view | `src/js/04d-reports-eld.js` → `vMotive`, `motPerRange`, `motRangeHtml`, `motWeekGrid`, `motOrdersHtml`, `motDayHtml`, `motPullVisible`; state `MOT` in `05-settings-nav-search.js` |
| Banner on the drivers' page / bag plant page (typed on the dashboard's Current Week bar, 40 characters each, empty = hidden) | `src/js/04-views.js` → `tickerBoxesHtml`, `tickerLoadBoxes`; `supabase-api.js` → routes `ticker`, `ticker/get`; `driver/driver.js` → `tickerHtml`, `tickerLoad`. Database: `dept12_private.ticker`, `api_ticker_get/set`, `app_ticker()` |
| Bag plant TV: zoom (`ZOOMS`, `zoomHtml`) and the Outside Carrier column (`payload.outside` built in `publish-schedule.js`; `driver_week_data` now includes loads that have a carrier and no truck) | `driver/driver.js` → `vCurrentWeek`; `publish-schedule.js` → `outside` |
| No signal, waiting to send, saved copy (no banners: a waiting note or scan is marked on the item itself; the 2-minute check retries) | `driver/driver.js` → `OUTBOX`, `outboxFlush`, `cacheSave`; `driver/outbox.js` |
| Driver page sign-in (login form, hand-off, token refresh, employee check) | `driver/driver.js` → `REQUIRE_APP_LOGIN`, `appReadLink`, `appToken`, `appStart`, `appResolve`, `vAppLogin` |
| Fleet: add driver, add truck, put a driver on a truck, rename, Make Inactive / Reinstate, Former drivers | `app.js` → `addDriverModal`, `addTruckModal`, `spareDriversHtml`, `formerDriversHtml`; `supabase-api.js` → `driver/former` |
| Drivers shown by first name (Matt S. when two share one) | `app.js` and `driver/driver.js` → `dFirst` |
| Employee # and Phone boxes (Fleet) and their keyboard flow | `app.js` → `empInput`, `empEnsure`, `empBusy`, the `data-empno` / `data-empphone` handlers |
| Rexius order # dashes (typed as digits, saved as 12-1226-0026) | `01-core.js` → `fmtOrderNo` / `orderNoTyping` (shape from the numbering settings), `07-events.js` → `ORDER_NO_BOX` (every order # box), `supabase-api.js` → `orderNoDashes` (every save); the database repeats it on every save (trigger `orders_order_no_dashes`) |
| Tarp load / Curtain van checkboxes, the TARP and CURTAIN VAN boxes | Side window (`03-drawer-billing.js`), External Orders column (`04b-orders.js`, `tsortTh("ext", "curtain"…)`), chip flags (`02-chips-extract.js` → `buildChip`); `orders.curtain_van` is loaded with the extra columns (`supabase-api.js` → `EXTRA_COLS`); drivers see them from `payload.order_flags` (`driver/driver.js` → `loadFlags`) |
| Numbers on a Scheduler note (right-click → Edit numbers, shown only on a note that already has them; Add numbers is off the menu: PO / PU #, Delivery #) | `06c-neworder-invoices.js` → `noteNumbersModal`, `noteNumbersSave` (saved as `fmt.pu` / `fmt.del` on the note); `04-views.js` → `noteNumsHtml`; `publish-schedule.js` puts them on the driver's tab row; `driver/driver.js` → `vDriverCards` shows them in the PO / PU # and Delivery # spots |
| One driver's tab with its own days (after Publish one driver) | `driver/driver.js` → `tabWin` (used by `vDriverCards`, `popCard`) |
| Scheduler edits showing at once (typing, colors and formats, a load's driver note, moving a load): drawn first, saved behind, put back with the error if the save fails | `08-undo.js` → `scheduleNote` / `noteLocal`, `driverNoteSet`, `moveLoad`; `11-toolbar.js` → `fmtApply` |
| Header search finds numbers with or without dashes (1212260012 = 12-1226-0012) | `05-settings-nav-search.js` → `searchResults` (`has`, `qd`) |
| Side window stop list (Pick / Drop): one row per stop, Name / Address / Phone / Stop Info cells; Name, Address and Phone (no place yet) search the Pick/Drop List; click a cell to select it, Shift-click or a row number to copy several (tab-separated) | `06-modals-grids.js` → `routeSectionHtml`, `RT_CELL` / `RT_RANGE`, `rtPaintRange`, `rtCellText`; `03-drawer-billing.js` → `locCombo(…, show)` (`data-locshow`), `renderLocSuggest` (numbers match without dashes), `handleLocPick` |
| Staging sort menu (Oldest First, Newest First, A to Z, My Order) and dragging loads up / down (switches to My Order; kept on this computer: `railSort`, `railOrder` in localStorage) | `05-settings-nav-search.js` → `RAIL_SORT`, `RAIL_ORDER`, `railSorter`, `reorderStagedRow`, `#rail-sort` (in `index.html` → `#rail-sort-host`); the drop in `11-toolbar.js` (upper / lower half of the target chip) |
| Staging: pick several loads (drag a box over empty space, Shift-drag from a load, Shift / Cmd-click), the right-click menus (one load, several, a group's label) and the ON HOLD group | `05b-staging.js` → `railMenu`, `stageHoldMany` (`orders.autofill._hold`, cleared when it leaves Staging in `stageWrite`), `stageRemoveMany`; bulk cancel / delete are shared with the order trackers (`04b-orders.js` → `ordersCancelAsk`, `ordersDeleteAsk`); drag rules in `11-toolbar.js` (dropping in the list / under ON HOLD sets the hold, for every picked load) |
| OFF and PTO on the Scheduler (type over OFF, right-click Mark whole day off / PTO, or type OFF or PTO in any cell) | The day's word is `truck_off_days.note`: `04-views.js` → `dayOffWord`, `cellIsOff`; typing `06-modals-grids.js` → `offTyped`; menu `09-color.js` → `truckOffDays`; Publish `publish-schedule.js` → `offWord`, `offByKey` |
| Scheduler redraws: only the days and cells that changed are touched | `04-views.js` → `schedRefresh`, `SCHED_DRAWN`; `reload()` sets `SCHED_STALE` instead of rebuilding the board |
| Take a driver out of a truck, move or swap (Database → Drivers: click the name, then the buttons at the top) | `04c-database.js` → `fleetOut`, `fleetPut`, `fleetSet`, `FLEETSEL` |
| Drag a selected cell or block by its outer edge to move it (values, formulas, look; Scheduler loads too) — sheets, Database grids, Scheduler | `10-select.js` → `noteDragSourceTd`, `moveSources`, `noteDragStart`, `noteDragEnd` (`moveWrite`, `moveLoad`), the `note-grab` cursor; a redraw keeps the selected block (`render` → `selSetQ`) |
| Clicking a document's chip in the side window views it (a PDF in the sign / edit window, anything else in the viewer); Download is its own button | `06-modals-grids.js` / `06b-ratecon-sign.js` → `docChipHtml`, `docChipOpen`, `signDocument`, `openViewer` |
| Scheduler right-click → New order (goes in that cell) | `06c-neworder-invoices.js` → `newOrderModal(placeKey)`, `PLACE_INTO`; `05-settings-nav-search.js` → `reload()` places the first new order (`placeNewOrder`) |

---

## 8. Shop trips: giving "Yard Move in shop" trips to the shop drivers (Motive)

Happens **inside the Edge Function `motive-sync` (mode `"unidentified"`)**, and the dashboard triggers it from `app.js` → `motAssignShop(from, to)`, which `motPull` calls
before it reads each chunk of truck-days. So it runs on **every Pull From Motive** (and on Sync Delivery Dates, which pulls missing days through `motPull`). There is no separate button.

What it does, exactly:

1. Asks Motive for the **driving periods that have no driver** (`GET /v1/driving_periods?assigned_to_driver=false`) for the days being pulled.
2. **Fleet only.** The dashboard sends the truck numbers of the active trucks in the Fleet table (`DB.trucks`). A trip on any other vehicle is ignored completely. Without a fleet list the function refuses to assign in bulk.
3. **Only trips whose Motive note is exactly `Yard Move in shop`** (the note Motive's geofence puts on the trip; compared ignoring case and extra spaces). Trips with any other note, or no note, are never assigned.
4. **The note is never changed.** The assign call sends only the driver (`PUT /v1/driving_periods/{id}?driver_id=…`) and no `notes`.
5. Assigned to **Shop Mechanic 1**; if Mechanic 1 is already driving something at that time, to **Shop Mechanic 2**; if both are busy the trip is **skipped** (left unidentified). Both are Motive drivers in exempt mode (Motive only lets exempt drivers be assigned this way).
6. Also left alone: trips that are not finished (still in progress), trips that start **today (Pacific time)**, and trips within **15 minutes** of a real driver's own trip on the same truck (a driver rolling the truck just before logging in).
7. Without `apply: true` plus either `only_ids` or `apply_all` + the fleet list, the function only reports the plan and changes nothing in Motive. Debug requests (`debug: true`) also return the first raw Motive records and the shop drivers' own trips, so the note field and its exact text can be checked against real data.

After a pull the dashboard says how many trips were handed over ("gave N shop trips to the shop drivers"). Motive does not document an undo for an assignment; fix a wrong one in Motive's own screen.

## Time of day on a day's rows (AM, MID AM, PM)

- The names come from one place: `Dept12SlotName(i, n)` in `publish-schedule.js` (row 1 AM, row 2 MID AM, row 3 and every added row PM).
- Grids: the labels are added to the date column by `publish-schedule.js` after each redraw (`.slot-lbls`, styled in `app.css`; sizes for the drivers' and bag plant pages in `driver/driver.css`).
- Dashboard Driver Tabs: `vDriverView` / `dvSlotHtml` in `src/js/04-views.js`: the drivers' own `.slot-row` and `.slot-lbl`.
- A driver's own tab (`driver/driver.js`: `vDriverCards` on every screen, helpers `slotName`, `slotCardHtml`): every row of the day keeps its place (an empty row is a blank box), a day off says OFF (or PTO, or what was typed over it) in each row, a load's numbers sit two per row, and the tag line sits at the top of the load. Styles: the `.slot-*` rules in `driver/driver.css`.
