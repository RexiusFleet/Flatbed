/* ── Custom sheet formulas ─────────────────────────────────────────────────
   A sheet cell that starts with "=" is a formula, like Google Sheets: =A2+B2, =SUM(B2:B10), =IF(C2>100,"High","OK").
   The cell keeps the formula (SHEETCELLS[sid]["r|c"].value); the grid shows the answer. Editing a cell shows the formula.
   References: A1, $A$1 (fixed), ranges A1:B5, whole columns A:A. Operators: + - * / ^ & = <> < > <= >= and ( ).
   Errors show as #REF!, #DIV/0!, #NAME?, #VALUE!, #CIRC! (a formula that reads itself) or #ERROR! (can't be read).
   Copying / filling a formula moves its plain references with it (A1 -> A2 one row down); $ references stay put. */

function sheetColIndex(letters) {
  var n = 0; letters = letters.toUpperCase();
  for (var i = 0; i < letters.length; i++) n = n * 26 + (letters.charCodeAt(i) - 64);
  return n - 1;
}
function sheetIsFormula(v) { return typeof v === "string" && v.length > 1 && v.charAt(0) === "="; }

function SheetErr(code) { this.code = code; }
function sheetErr(code) { return new SheetErr(code); }

/* Tokens: numbers, "strings", refs (A1 / $A$1 / A:A as part of a range), names (functions, TRUE/FALSE), operators. */
function sheetTokens(src) {
  var out = [], i = 0, m;
  var re = {
    space: /^\s+/,
    num: /^(\d+\.?\d*|\.\d+)(e[+-]?\d+)?%?/i,
    str: /^"((?:[^"]|"")*)"/,
    ref: /^\$?[A-Za-z]{1,3}\$?\d+/,
    col: /^\$?[A-Za-z]{1,3}(?=:)/,
    name: /^[A-Za-z_][A-Za-z0-9_.]*/,
    op: /^(<>|<=|>=|[-+*\/^&=<>(),:%])/
  };
  while (i < src.length) {
    var s = src.slice(i);
    if ((m = re.space.exec(s))) { i += m[0].length; continue; }
    if (/^#REF!/i.test(s)) { out.push({ t: "err", v: "#REF!" }); i += 5; continue; }   // left by a deleted row / column
    if ((m = re.num.exec(s))) {
      var nv = parseFloat(m[1] + (m[2] || ""));
      if (/%$/.test(m[0])) nv /= 100;
      out.push({ t: "num", v: nv }); i += m[0].length; continue;
    }
    if ((m = re.str.exec(s))) { out.push({ t: "str", v: m[1].replace(/""/g, '"') }); i += m[0].length; continue; }
    if ((m = re.ref.exec(s)) && !/^[A-Za-z0-9_(]/.test(s.slice(m[0].length))) { out.push({ t: "ref", v: m[0] }); i += m[0].length; continue; }
    if (out.length && out[out.length - 1].v === ":" && (m = /^\$?[A-Za-z]{1,3}(?![A-Za-z0-9_(])/.exec(s))) { out.push({ t: "col", v: m[0] }); i += m[0].length; continue; }
    if ((m = re.col.exec(s))) { out.push({ t: "col", v: m[0] }); i += m[0].length; continue; }
    if ((m = re.name.exec(s))) { out.push({ t: "name", v: m[0].toUpperCase() }); i += m[0].length; continue; }
    if ((m = re.op.exec(s))) { out.push({ t: "op", v: m[0] }); i += m[0].length; continue; }
    throw sheetErr("#ERROR!");
  }
  return out;
}

/* Parser → small tree. Precedence (low→high): comparison, &, + -, * /, ^, unary -, primary. */
function sheetParse(src) {
  var tk = sheetTokens(src), p = 0;
  function peek(v) { var t = tk[p]; return t && t.t === "op" && (v === undefined || t.v === v) ? t : null; }
  function eat(v) { if (!peek(v)) throw sheetErr("#ERROR!"); p++; }
  function cmp() {
    var l = cat();
    while (peek("=") || peek("<>") || peek("<") || peek(">") || peek("<=") || peek(">=")) { var o = tk[p++].v; l = { k: "bin", o: o, l: l, r: cat() }; }
    return l;
  }
  function cat() { var l = add(); while (peek("&")) { p++; l = { k: "bin", o: "&", l: l, r: add() }; } return l; }
  function add() { var l = mul(); while (peek("+") || peek("-")) { var o = tk[p++].v; l = { k: "bin", o: o, l: l, r: mul() }; } return l; }
  function mul() { var l = pow(); while (peek("*") || peek("/")) { var o = tk[p++].v; l = { k: "bin", o: o, l: l, r: pow() }; } return l; }
  function pow() { var l = una(); while (peek("^")) { p++; l = { k: "bin", o: "^", l: l, r: una() }; } return l; }
  function una() {
    if (peek("-")) { p++; return { k: "neg", e: una() }; }
    if (peek("+")) { p++; return una(); }
    return prim();
  }
  function refOrRange(first) {
    if (peek(":")) {
      p++; var t2 = tk[p++];
      if (!t2 || (t2.t !== "ref" && t2.t !== "col")) throw sheetErr("#ERROR!");
      return { k: "range", a: first, b: t2.v };
    }
    if (first.charAt(first.length - 1).match(/\d/)) return { k: "ref", v: first };
    throw sheetErr("#ERROR!");
  }
  function prim() {
    var t = tk[p++]; if (!t) throw sheetErr("#ERROR!");
    if (t.t === "err") return { k: "err", v: t.v };
    if (t.t === "num") return { k: "num", v: t.v };
    if (t.t === "str") return { k: "str", v: t.v };
    if (t.t === "ref" || t.t === "col") return refOrRange(t.v);
    if (t.t === "name") {
      if (peek("(")) {
        p++; var args = [];
        if (!peek(")")) { args.push(cmp()); while (peek(",")) { p++; args.push(cmp()); } }
        eat(")");
        return { k: "fn", n: t.v, a: args };
      }
      if (t.v === "TRUE" || t.v === "FALSE") return { k: "bool", v: t.v === "TRUE" };
      if (peek(":") && /^[A-Z]{1,3}$/.test(t.v)) return refOrRange(t.v);
      throw sheetErr("#NAME?");
    }
    if (t.t === "op" && t.v === "(") { var e = cmp(); eat(")"); return e; }
    throw sheetErr("#ERROR!");
  }
  var tree = cmp();
  if (p !== tk.length) throw sheetErr("#ERROR!");
  return tree;
}

function sheetRefRC(ref) {
  var m = /^\$?([A-Za-z]{1,3})\$?(\d+)$/.exec(ref); if (!m) throw sheetErr("#REF!");
  return { r: +m[2] - 1, c: sheetColIndex(m[1]) };
}
/* A typed value as the formula sees it: a number when it reads as one ($1,200.50 and 15% too), else text. */
function sheetScalar(v) {
  if (v == null || v === "") return null;
  if (typeof v === "number" || typeof v === "boolean") return v;
  var s = String(v).trim(), m = /^(-)?\$?\s*(-)?([\d,]*\.?\d+)(%)?$/.exec(s);
  if (m && (!/,/.test(m[3]) || /^\d{1,3}(,\d{3})*(\.\d+)?$/.test(m[3]))) {
    var n = parseFloat(m[3].replace(/,/g, "")); if (m[1] || m[2]) n = -n; if (m[4]) n /= 100; return n;
  }
  return s;
}
function sheetNum(v) {
  if (v instanceof SheetErr) throw v;
  if (v == null || v === "") return 0;
  if (typeof v === "boolean") return v ? 1 : 0;
  if (typeof v === "number") return v;
  var n = sheetScalar(v); if (typeof n === "number") return n;
  throw sheetErr("#VALUE!");
}
function sheetText(v) {
  if (v instanceof SheetErr) throw v;
  if (v == null) return "";
  if (typeof v === "boolean") return v ? "TRUE" : "FALSE";
  if (typeof v === "number") return sheetNumText(v);
  return String(v);
}
function sheetTruth(v) {
  if (v instanceof SheetErr) throw v;
  if (typeof v === "boolean") return v;
  if (v == null || v === "") return false;
  if (typeof v === "number") return v !== 0;
  var s = String(v).toUpperCase(); if (s === "TRUE") return true; if (s === "FALSE") return false;
  var n = sheetScalar(v); if (typeof n === "number") return n !== 0;
  throw sheetErr("#VALUE!");
}
function sheetNumText(n) {
  if (!isFinite(n)) return "#NUM!";
  var r = Math.round(n * 1e10) / 1e10;
  return String(Object.is(r, -0) ? 0 : r);
}
/* Every value inside the function's arguments, ranges flattened (blank cells kept as null). */
function sheetFlat(args, ctx) {
  var out = [];
  args.forEach(function (a) {
    var v = sheetEval(a, ctx);
    if (v && v.range) v.vals.forEach(function (x) { out.push({ v: x, cell: true }); });
    else out.push({ v: v, cell: false });
  });
  return out;
}
function sheetNums(args, ctx) {
  var out = [];
  sheetFlat(args, ctx).forEach(function (x) {
    if (x.v instanceof SheetErr) throw x.v;
    if (x.cell) { var s = sheetScalar(x.v); if (typeof s === "number") out.push(s); }   // text in a range is skipped, like Sheets
    else out.push(sheetNum(x.v));
  });
  return out;
}
/* COUNTIF / SUMIF criteria: 5, ">5", "<>0", "=Yes", "Ye*" (wildcards), or plain text. */
function sheetCrit(c) {
  if (c instanceof SheetErr) throw c;
  var s = c == null ? "" : String(c), m = /^(<>|<=|>=|=|<|>)(.*)$/.exec(s), op = m ? m[1] : "=", rhs = m ? m[2] : s;
  var rn = sheetScalar(rhs);
  return function (v) {
    var x = sheetScalar(v);
    if (typeof rn === "number" && typeof x === "number") {
      return op === "=" ? x === rn : op === "<>" ? x !== rn : op === "<" ? x < rn : op === ">" ? x > rn : op === "<=" ? x <= rn : x >= rn;
    }
    if (op !== "=" && op !== "<>") return false;
    var a = x == null ? "" : String(x).toLowerCase(), b = String(rhs).toLowerCase();
    var eq = /[*?]/.test(b) ? new RegExp("^" + b.replace(/[.+^${}()|[\]\\]/g, "\\$&").replace(/\*/g, ".*").replace(/\?/g, ".") + "$").test(a) : a === b;
    return op === "=" ? eq : !eq;
  };
}
var SHEET_FN = {
  SUM: function (a, c) { return sheetNums(a, c).reduce(function (s, n) { return s + n; }, 0); },
  AVERAGE: function (a, c) { var n = sheetNums(a, c); if (!n.length) throw sheetErr("#DIV/0!"); return n.reduce(function (s, x) { return s + x; }, 0) / n.length; },
  MIN: function (a, c) { var n = sheetNums(a, c); return n.length ? Math.min.apply(null, n) : 0; },
  MAX: function (a, c) { var n = sheetNums(a, c); return n.length ? Math.max.apply(null, n) : 0; },
  COUNT: function (a, c) { return sheetFlat(a, c).filter(function (x) { return typeof sheetScalar(x.v) === "number"; }).length; },
  COUNTA: function (a, c) { return sheetFlat(a, c).filter(function (x) { return x.v != null && x.v !== ""; }).length; },
  COUNTBLANK: function (a, c) { return sheetFlat(a, c).filter(function (x) { return x.v == null || x.v === ""; }).length; },
  ROUND: function (a, c) { var n = sheetNum(sheetEval(a[0], c)), d = a[1] ? sheetNum(sheetEval(a[1], c)) : 0, f = Math.pow(10, d); return Math.round(n * f) / f; },
  ROUNDUP: function (a, c) { var n = sheetNum(sheetEval(a[0], c)), d = a[1] ? sheetNum(sheetEval(a[1], c)) : 0, f = Math.pow(10, d); return (n < 0 ? -1 : 1) * Math.ceil(Math.abs(n) * f) / f; },
  ROUNDDOWN: function (a, c) { var n = sheetNum(sheetEval(a[0], c)), d = a[1] ? sheetNum(sheetEval(a[1], c)) : 0, f = Math.pow(10, d); return (n < 0 ? -1 : 1) * Math.floor(Math.abs(n) * f) / f; },
  ABS: function (a, c) { return Math.abs(sheetNum(sheetEval(a[0], c))); },
  IF: function (a, c) { return sheetTruth(sheetEval(a[0], c)) ? (a[1] ? sheetEval(a[1], c) : true) : (a[2] ? sheetEval(a[2], c) : false); },
  IFERROR: function (a, c) { try { var v = sheetEval(a[0], c); if (v instanceof SheetErr) throw v; return v; } catch (e) { if (e instanceof SheetErr) return a[1] ? sheetEval(a[1], c) : ""; throw e; } },
  AND: function (a, c) { return sheetFlat(a, c).every(function (x) { return sheetTruth(x.v); }); },
  OR: function (a, c) { return sheetFlat(a, c).some(function (x) { return sheetTruth(x.v); }); },
  NOT: function (a, c) { return !sheetTruth(sheetEval(a[0], c)); },
  CONCAT: function (a, c) { return sheetFlat(a, c).map(function (x) { return sheetText(x.v); }).join(""); },
  CONCATENATE: function (a, c) { return SHEET_FN.CONCAT(a, c); },
  LEN: function (a, c) { return sheetText(sheetEval(a[0], c)).length; },
  UPPER: function (a, c) { return sheetText(sheetEval(a[0], c)).toUpperCase(); },
  LOWER: function (a, c) { return sheetText(sheetEval(a[0], c)).toLowerCase(); },
  TRIM: function (a, c) { return sheetText(sheetEval(a[0], c)).replace(/\s+/g, " ").trim(); },
  LEFT: function (a, c) { return sheetText(sheetEval(a[0], c)).slice(0, a[1] ? sheetNum(sheetEval(a[1], c)) : 1); },
  RIGHT: function (a, c) { var s = sheetText(sheetEval(a[0], c)), n = a[1] ? sheetNum(sheetEval(a[1], c)) : 1; return n ? s.slice(-n) : ""; },
  TODAY: function () { var d = TODAY.split("-"); return +d[1] + "/" + +d[2] + "/" + d[0]; },
  COUNTIF: function (a, c) {
    var r = sheetEval(a[0], c), ok = sheetCrit(sheetEval(a[1], c)), vals = r && r.range ? r.vals : [r];
    return vals.filter(function (v) { return ok(v); }).length;
  },
  SUMIF: function (a, c) {
    var r = sheetEval(a[0], c), ok = sheetCrit(sheetEval(a[1], c)), vals = r && r.range ? r.vals : [r];
    var s = a[2] ? sheetEval(a[2], c) : r, sv = s && s.range ? s.vals : [s], t = 0;
    vals.forEach(function (v, i) { if (ok(v)) { var n = sheetScalar(sv[i]); if (typeof n === "number") t += n; } });
    return t;
  },
  VLOOKUP: function (a, c) {
    var key = sheetEval(a[0], c), r = sheetEval(a[1], c), col = sheetNum(sheetEval(a[2], c)), approx = a[3] ? sheetTruth(sheetEval(a[3], c)) : false;
    if (!r || !r.range || col < 1 || col > r.w) throw sheetErr("#REF!");
    var k = sheetScalar(key), best = -1;
    for (var i = 0; i < r.h; i++) {
      var v = sheetScalar(r.vals[i * r.w]);
      if (typeof k === "number" && typeof v === "number" ? v === k : String(v == null ? "" : v).toLowerCase() === String(k == null ? "" : k).toLowerCase()) return r.vals[i * r.w + col - 1];
      if (approx && typeof k === "number" && typeof v === "number" && v <= k) best = i;
    }
    if (approx && best >= 0) return r.vals[best * r.w + col - 1];
    throw sheetErr("#N/A");
  }
};
function sheetEval(n, ctx) {
  switch (n.k) {
    case "num": case "str": case "bool": return n.v;
    case "err": throw sheetErr(n.v);
    case "neg": return -sheetNum(sheetEval(n.e, ctx));
    case "ref": var rc = sheetRefRC(n.v); return ctx.get(rc.r, rc.c);
    case "range": return ctx.range(n.a, n.b);
    case "fn":
      var f = SHEET_FN[n.n]; if (!f) throw sheetErr("#NAME?");
      return f(n.a, ctx);
    case "bin":
      var l = sheetEval(n.l, ctx), r = sheetEval(n.r, ctx);
      if (l && l.range) l = l.vals[0]; if (r && r.range) r = r.vals[0];
      if (l instanceof SheetErr) throw l; if (r instanceof SheetErr) throw r;
      switch (n.o) {
        case "+": return sheetNum(l) + sheetNum(r);
        case "-": return sheetNum(l) - sheetNum(r);
        case "*": return sheetNum(l) * sheetNum(r);
        case "/": var d = sheetNum(r); if (d === 0) throw sheetErr("#DIV/0!"); return sheetNum(l) / d;
        case "^": return Math.pow(sheetNum(l), sheetNum(r));
        case "&": return sheetText(l) + sheetText(r);
      }
      var a = sheetScalar(l), b = sheetScalar(r), c;
      if (typeof a === "number" && typeof b === "number") c = a - b;
      else { var as = sheetText(a).toLowerCase(), bs = sheetText(b).toLowerCase(); c = as < bs ? -1 : as > bs ? 1 : 0; }
      return n.o === "=" ? c === 0 : n.o === "<>" ? c !== 0 : n.o === "<" ? c < 0 : n.o === ">" ? c > 0 : n.o === "<=" ? c <= 0 : c >= 0;
  }
  throw sheetErr("#ERROR!");
}

/* Work out every cell of one sheet: { "r|c": shown text }. Formulas can read other formulas; a loop is #CIRC!. */
var SHEET_PARSED = {};   // formula text -> tree (or SheetErr)
function sheetCompute(sid) {
  var sh = sheetById(sid), cells = SHEETCELLS[sid] || {}, done = {}, busy = {};
  var nRows = sh ? sh.n_rows : 0, nCols = sh ? sh.n_cols : 0;
  function raw(r, c) { var x = cells[r + "|" + c]; return x ? x.value : null; }
  function get(r, c) {
    if (r < 0 || c < 0) return sheetErr("#REF!");
    var k = r + "|" + c, v = raw(r, c);
    if (!sheetIsFormula(v)) return sheetScalar(v);
    if (k in done) return done[k];
    if (busy[k]) return sheetErr("#CIRC!");
    busy[k] = true;
    var out;
    try {
      var tree = SHEET_PARSED[v];
      if (tree === undefined) { try { tree = sheetParse(v.slice(1)); } catch (e) { tree = e instanceof SheetErr ? e : sheetErr("#ERROR!"); } SHEET_PARSED[v] = tree; }
      if (tree instanceof SheetErr) throw tree;
      out = sheetEval(tree, ctx);
      if (out && out.range) out = out.vals[0];
      if (out == null) out = 0;
    } catch (e) { out = e instanceof SheetErr ? e : sheetErr("#ERROR!"); }
    busy[k] = false; done[k] = out;
    return out;
  }
  function range(a, b) {
    var full = function (x) { return /^\$?[A-Za-z]{1,3}$/.test(x); };
    var ra = full(a) ? { r: 0, c: sheetColIndex(a.replace(/\$/g, "")) } : sheetRefRC(a);
    var rb = full(b) ? { r: nRows - 1, c: sheetColIndex(b.replace(/\$/g, "")) } : sheetRefRC(b);
    var r0 = Math.min(ra.r, rb.r), r1 = Math.max(ra.r, rb.r), c0 = Math.min(ra.c, rb.c), c1 = Math.max(ra.c, rb.c);
    if ((r1 - r0 + 1) * (c1 - c0 + 1) > 200000) throw sheetErr("#REF!");
    var vals = [];
    for (var r = r0; r <= r1; r++) for (var c = c0; c <= c1; c++) vals.push(get(r, c));
    return { range: true, vals: vals, h: r1 - r0 + 1, w: c1 - c0 + 1 };
  }
  var ctx = { get: get, range: range }, shown = {};
  Object.keys(cells).forEach(function (k) {
    var v = cells[k].value; if (!sheetIsFormula(v)) return;
    var rc = k.split("|"), out = get(+rc[0], +rc[1]);
    shown[k] = out instanceof SheetErr ? out.code : sheetText(out);
  });
  return shown;
}
var SHEET_ERRS = ["#REF!", "#DIV/0!", "#NAME?", "#VALUE!", "#CIRC!", "#ERROR!", "#N/A", "#NUM!"];
var SHEET_SHOWN = {};   // sid -> { "r|c": answer } for formula cells, refreshed on every repaint
function sheetShown(sid, r, c) {
  var sc = (SHEETCELLS[sid] || {})[r + "|" + c], v = sc ? sc.value : null;
  if (!sheetIsFormula(v)) return v == null ? "" : String(v);
  var m = SHEET_SHOWN[sid]; if (!m) m = SHEET_SHOWN[sid] = sheetCompute(sid);
  return m[r + "|" + c] != null ? m[r + "|" + c] : "";
}
/* Repaint every formula cell on screen (and the one that changed). */
function repaintSheetValues(sid) {
  SHEET_SHOWN[sid] = sheetCompute(sid);
  [].forEach.call(document.querySelectorAll('td[data-sheet="' + sid + '"]'), function (td) {
    if (td.classList.contains("editing")) return;
    var sc = (SHEETCELLS[sid] || {})[td.dataset.r + "|" + td.dataset.c], v = sc ? sc.value : null, cell = td.querySelector(".cell");
    if (!cell) return;
    var shown = sheetShown(sid, +td.dataset.r, +td.dataset.c), want = cellDisplayHtml(shown);
    td.classList.toggle("sheet-fx", sheetIsFormula(v));
    td.classList.toggle("sheet-err", sheetIsFormula(v) && SHEET_ERRS.indexOf(shown) >= 0);
    if (sheetIsFormula(v)) td.title = v; else td.removeAttribute("title");
    if (td.dataset.shown !== shown || cell.innerHTML !== want) { cell.innerHTML = want; td.dataset.shown = shown; }
  });
}
/* What a cell really holds (the formula, not its answer): what editing, copy, fill and undo work with. */
function cellRawValue(td) {
  if (td && td.dataset && td.dataset.sheet) {
    var sc = (SHEETCELLS[td.dataset.sheet] || {})[td.dataset.r + "|" + td.dataset.c];
    return sc && sc.value != null ? String(sc.value) : "";
  }
  var c = td && td.querySelector(".cell"); return c ? c.textContent : "";
}
/* Show a value in a grid cell: a sheet works out its formulas, every other grid shows the text. */
function showCellValue(td, val) {
  if (td && td.dataset && td.dataset.sheet) { repaintSheetValues(td.dataset.sheet); return; }
  var c = td && td.querySelector(".cell"); if (c) c.innerHTML = cellDisplayHtml(val == null ? "" : String(val));
}
/* Move a formula's plain references by dr rows / dc columns ($ parts stay). A reference pushed off the sheet becomes #REF!. */
function sheetShiftFormula(f, dr, dc) {
  if (!sheetIsFormula(f) || (!dr && !dc)) return f;
  var out = "", i = 0, s = f;
  while (i < s.length) {
    var ch = s.charAt(i);
    if (ch === '"') { var j = i + 1; while (j < s.length) { if (s.charAt(j) === '"') { if (s.charAt(j + 1) === '"') { j += 2; continue; } break; } j++; } out += s.slice(i, j + 1); i = j + 1; continue; }
    var m = /^(\$?)([A-Za-z]{1,3})(\$?)(\d+)/.exec(s.slice(i));
    var prev = i ? s.charAt(i - 1) : "";
    if (m && !/[A-Za-z0-9_.]/.test(prev) && !/^[A-Za-z0-9_(]/.test(s.slice(i + m[0].length))) {
      var c = sheetColIndex(m[2]) + (m[1] ? 0 : dc), r = +m[4] - 1 + (m[3] ? 0 : dr);
      out += c < 0 || r < 0 ? "#REF!" : m[1] + colLetter(c) + m[3] + (r + 1);
      i += m[0].length; continue;
    }
    var w = /^[A-Za-z_][A-Za-z0-9_.]*/.exec(s.slice(i));
    if (w) { out += w[0]; i += w[0].length; continue; }
    out += ch; i++;
  }
  return out;
}

/* ── Sheet layout: column widths, row heights, insert / delete rows and columns ─────────────
   Sizes live on the sheet (sheets.layout = {w: {col: px}, h: {row: px}}) and save when a drag ends.
   Drag a column letter's right edge or a row number's bottom edge; double-click the edge to fit the contents.
   Insert / delete (right-click a cell, letter or number) moves the cells on the server (api_sheet_shift) and
   fixes every formula that pointed past it, like Sheets (a reference to a deleted row becomes #REF!). */
var SHEET_COL_W = 96, SHEET_ROW_H = 26;
function sheetLayout(sh) { var l = (sh && sh.layout) || {}; return { w: l.w || {}, h: l.h || {} }; }
function sheetColW(sh, c) { var v = +sheetLayout(sh).w[c]; return v > 0 ? v : SHEET_COL_W; }
function sheetRowH(sh, r) { var v = +sheetLayout(sh).h[r]; return v > 0 ? v : 0; }
function sheetSaveLayout(sh, prev) {
  var next = JSON.parse(JSON.stringify(sh.layout || {}));
  return api("sheet", { id: sh.id, layout: next }).then(function () {
    histPush("resize sheet",
      function () { sh.layout = JSON.parse(JSON.stringify(prev)); render(); return api("sheet", { id: sh.id, layout: prev }); },
      function () { sh.layout = JSON.parse(JSON.stringify(next)); render(); return api("sheet", { id: sh.id, layout: next }); });
  }).catch(function (err) { toast(err.message, true); });
}
function sheetTableWidth(sh) { var w = 44 + 30; for (var c = 0; c < sh.n_cols; c++) w += sheetColW(sh, c); return w; }
var SHEET_RS = null;   // the drag in progress: { sh, axis, i, start, base, prev, el }
document.addEventListener("pointerdown", function (e) {
  var hd = e.target.closest && e.target.closest(".sheet-rs"); if (!hd) return;
  var sh = sheetById(hd.dataset.sid); if (!sh) return;
  e.preventDefault(); e.stopPropagation();
  var axis = hd.dataset.axis, i = +hd.dataset.i;
  var cur = axis === "w" ? sheetColW(sh, i) : (sheetRowH(sh, i) || hd.closest("tr").getBoundingClientRect().height / (ZOOM || 1));
  SHEET_RS = { sh: sh, axis: axis, i: i, start: axis === "w" ? e.clientX : e.clientY, base: cur, prev: JSON.parse(JSON.stringify(sh.layout || {})), moved: false };
  document.body.classList.add(axis === "w" ? "sheet-rs-col" : "sheet-rs-row");
}, true);
document.addEventListener("pointermove", function (e) {
  if (!SHEET_RS) return;
  var R = SHEET_RS, d = ((R.axis === "w" ? e.clientX : e.clientY) - R.start) / (ZOOM || 1);
  var v = Math.max(R.axis === "w" ? 24 : 18, Math.round(R.base + d));
  if (Math.abs(d) > 1) R.moved = true;
  var lay = R.sh.layout = R.sh.layout || {}; (lay[R.axis] = lay[R.axis] || {})[R.i] = v;
  var sid = R.sh.id;
  if (R.axis === "w") {
    var th = document.querySelector('th.sheet-colh[data-sid="' + sid + '"][data-c="' + R.i + '"]'); if (th) th.style.width = v + "px";
    var tb = th && th.closest("table"); if (tb) tb.style.width = sheetTableWidth(R.sh) + "px";
  } else {
    var tr = document.querySelector('td.sheet-rowh[data-sid="' + sid + '"][data-r="' + R.i + '"]'); tr = tr && tr.closest("tr"); if (tr) tr.style.height = v + "px";
  }
  if (typeof positionFillHandle === "function") positionFillHandle();
});
document.addEventListener("pointerup", function () {
  if (!SHEET_RS) return;
  var R = SHEET_RS; SHEET_RS = null;
  document.body.classList.remove("sheet-rs-col", "sheet-rs-row");
  if (R.moved) sheetSaveLayout(R.sh, R.prev);
});
/* Double-click an edge: fit the column to its widest text, or the row back to its natural height. */
document.addEventListener("dblclick", function (e) {
  var hd = e.target.closest && e.target.closest(".sheet-rs"); if (!hd) return;
  var sh = sheetById(hd.dataset.sid); if (!sh) return;
  e.preventDefault(); e.stopPropagation();
  var prev = JSON.parse(JSON.stringify(sh.layout || {})), lay = sh.layout = sh.layout || {}, i = +hd.dataset.i;
  if (hd.dataset.axis === "w") {
    var widest = 40;
    [].forEach.call(document.querySelectorAll('td[data-sheet="' + sh.id + '"][data-c="' + i + '"] .cell'), function (c) {
      if (!c.textContent) return;
      var probe = c.cloneNode(true); probe.style.cssText += ";position:absolute;visibility:hidden;width:auto;white-space:pre";
      c.parentNode.appendChild(probe); widest = Math.max(widest, Math.ceil(probe.getBoundingClientRect().width / (ZOOM || 1)) + 4); probe.remove();
    });
    (lay.w = lay.w || {})[i] = Math.min(widest, 600);
  } else if (lay.h) delete lay.h[i];
  render(); sheetSaveLayout(sh, prev);
}, true);

/* After rows / columns move, fix a formula: references at or past `at` move by `delta`; one pointing at a deleted
   row / column becomes #REF! (a range just shrinks). Fixed ($) references move too, the same as Sheets. */
function sheetAdjustRefs(f, axis, at, delta) {
  if (!sheetIsFormula(f)) return f;
  var re = /(\$?)([A-Za-z]{1,3})(\$?)(\d+)(?::(\$?)([A-Za-z]{1,3})(\$?)(\d+))?/g, out = "", last = 0, m;
  function inStr(pos) { var q = 0; for (var k = 0; k < pos; k++) if (f.charAt(k) === '"') q++; return q % 2 === 1; }
  function mv(n, isEnd, single) {   // n: 0-based index along the axis
    if (n < at) return n;
    if (delta < 0 && n === at) return single ? null : (isEnd ? n - 1 : n);
    return n + delta;
  }
  while ((m = re.exec(f))) {
    var pre = m.index ? f.charAt(m.index - 1) : "", post = f.charAt(m.index + m[0].length);
    if (/[A-Za-z0-9_.]/.test(pre) || /[A-Za-z0-9_(]/.test(post) || inStr(m.index)) continue;
    var single = !m[6], ends = [[m[1], m[2], m[3], m[4]]].concat(single ? [] : [[m[5], m[6], m[7], m[8]]]), parts = [], bad = false;
    ends.forEach(function (p, idx) {
      var c = sheetColIndex(p[1]), r = +p[3] - 1;
      if (axis === "row") { r = mv(r, idx === 1, single); if (r == null) bad = true; }
      else { c = mv(c, idx === 1, single); if (c == null) bad = true; }
      parts.push(p[0] + colLetter(Math.max(c, 0)) + p[2] + (Math.max(r, 0) + 1));
    });
    if (!single) {   // a range whose rows / columns were all deleted
      var a = parts[0].replace(/\$/g, ""), b = parts[1].replace(/\$/g, "");
      var ra = sheetRefRC(a), rb = sheetRefRC(b); if (ra.r > rb.r || ra.c > rb.c) bad = true;
    }
    out += f.slice(last, m.index) + (bad ? "#REF!" : parts.join(":")); last = m.index + m[0].length;
  }
  return out + f.slice(last);
}
/* Insert (delta 1, before `at`) or delete (delta -1, `at` itself) a row or column. One undo step. */
function sheetShift(sid, axis, at, delta) {
  var sh = sheetById(sid); if (!sh) return;
  var cells = SHEETCELLS[sid] || {}, before = JSON.parse(JSON.stringify(cells)), layoutBefore = JSON.parse(JSON.stringify(sh.layout || {}));
  function fixFormulas(ax, a, d) {
    var m = SHEETCELLS[sid] || {}, jobs = [];
    Object.keys(m).forEach(function (k) {
      var v = m[k].value, nv = sheetAdjustRefs(v, ax, a, d);
      if (nv !== v) { var rc = k.split("|"); sheetCellPut(sid, rc[0], rc[1], { value: nv, fmt: m[k].fmt }); jobs.push(api("sheet/cell", { sheet_id: sid, r: +rc[0], c: +rc[1], value: nv })); }
    });
    return Promise.all(jobs);
  }
  function run(ax, a, d) {
    return api("sheet/shift", { id: sid, axis: ax, at: a, delta: d }).then(reload).then(function () { return fixFormulas(ax, a, d); }).then(function () { render(); });
  }
  var lost = Object.keys(before).filter(function (k) { var rc = k.split("|"); return delta < 0 && +(axis === "row" ? rc[0] : rc[1]) === at; });
  run(axis, at, delta).then(function () {
    var what = (delta > 0 ? "insert " : "delete ") + (axis === "row" ? "row" : "column");
    histPush(what,
      function () {   // put it back exactly: shift back, then restore every cell that was there before (values, formulas, formats)
        return api("sheet/shift", { id: sid, axis: axis, at: at, delta: -delta }).then(function () {
          var jobs = [];
          Object.keys(before).forEach(function (k) {
            var rc = k.split("|"), b = before[k];
            jobs.push(api("sheet/cell", { sheet_id: sid, r: +rc[0], c: +rc[1], value: b.value == null ? "" : b.value, fmt: b.fmt || {}, replace: true }));
          });
          return Promise.all(jobs).then(function () { return api("sheet", { id: sid, layout: layoutBefore }); });
        }).then(reload).then(function () { render(); });
      },
      function () { return run(axis, at, delta); });
    if (lost.length) toast("Deleted. Undo (Cmd+Z) brings it back.");
  }).catch(function (err) { toast(err.message, true); });
}
/* Right-click menu for sheet cells, column letters and row numbers. */
function sheetMenuItems(sid, r, c) {
  var items = [];
  if (r != null) items.push(
    { label: "Insert row above", run: function () { sheetShift(sid, "row", r, 1); } },
    { label: "Insert row below", run: function () { sheetShift(sid, "row", r + 1, 1); } });
  if (c != null) items.push(
    { label: "Insert column left", run: function () { sheetShift(sid, "col", c, 1); } },
    { label: "Insert column right", run: function () { sheetShift(sid, "col", c + 1, 1); } });
  if (r != null) items.push({ label: "Delete row " + (r + 1), danger: true, run: function () { sheetShift(sid, "row", r, -1); } });
  if (c != null) items.push({ label: "Delete column " + colLetter(c), danger: true, run: function () { sheetShift(sid, "col", c, -1); } });
  return items;
}
document.addEventListener("contextmenu", function (e) {
  var t = e.target.closest && e.target.closest('td[data-sheet],th.sheet-colh[data-sid],td.sheet-rowh[data-sid]'); if (!t) return;
  e.preventDefault(); e.stopImmediatePropagation();
  var sid = t.dataset.sheet || t.dataset.sid, items = [];
  if (t.matches("td[data-sheet]")) {
    var inSel = selectionCells().indexOf(t) >= 0;
    if (!inSel) { if (typeof EDITING !== "undefined" && EDITING) commitEdit(); setSel([]); selectCell(t); }
    items.push({ label: "Copy", run: function () { copySelection(); } });
    if (VALCLIP) items.push({ label: "Paste", run: function () { pasteSelection(); } });
    items.push({ label: "Clear", run: function () { deleteSelection(); } });
    items = items.concat(sheetMenuItems(sid, +t.dataset.r, +t.dataset.c));
  } else if (t.matches("th")) items = sheetMenuItems(sid, null, +t.dataset.c);
  else items = sheetMenuItems(sid, +t.dataset.r, null);
  openMenu(e.clientX, e.clientY, items);
}, true);
