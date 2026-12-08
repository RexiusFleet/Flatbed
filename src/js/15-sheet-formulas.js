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
