/**
 * Hajmlar hisobi formulalari: xavfsiz ifoda tahlilchisi (eval ishlatilmaydi).
 *
 *   Sonlar:        12  3.5  3,5   (vergul — o'nli kasr)
 *   Amallar:       + - * / ^ ( )   ×  ÷  ham qabul qilinadi
 *   O'zgaruvchilar: P_tashqi, H_qavat, n ...  (asosiy o'lchamlar jadvalidan)
 *   Funksiyalar:   round(x; n)  ceil(x)  floor(x)  min(a; b; ...)  max(...)  sqrt(x)  abs(x)  pi
 *                  argumentlar ";" bilan ajratiladi. Agar chaqiruvda ";" bo'lmasa, "," ajratuvchi: max(1,2) = 2.
 *
 * Bir xil AST dan: qiymat, "ochiq ko'rinish" (o'zgaruvchilar o'rniga sonlar) va Excel formulasi olinadi.
 */

export type Node =
  | { t: "num"; v: number }
  | { t: "var"; name: string }
  | { t: "neg"; a: Node }
  | { t: "bin"; op: "+" | "-" | "*" | "/" | "^"; a: Node; b: Node }
  | { t: "fn"; name: Fn; args: Node[] };

type Fn = "round" | "ceil" | "floor" | "min" | "max" | "sqrt" | "abs" | "pi";
const FNS: Record<Fn, { min: number; max: number }> = {
  round: { min: 1, max: 2 }, ceil: { min: 1, max: 1 }, floor: { min: 1, max: 1 },
  min: { min: 1, max: 30 }, max: { min: 1, max: 30 }, sqrt: { min: 1, max: 1 }, abs: { min: 1, max: 1 }, pi: { min: 0, max: 0 },
};
export const RESERVED = new Set(Object.keys(FNS));

export const NAME_RE = /^[A-Za-zА-Яа-яЁё_][A-Za-z0-9А-Яа-яЁё_]{0,39}$/;

export class FormulaError extends Error {}

type Tok = { k: "num"; v: number } | { k: "id"; v: string } | { k: "op"; v: string };

function tokenize(src: string): Tok[] {
  const out: Tok[] = [];
  let i = 0;
  const s = src.replace(/×/g, "*").replace(/÷/g, "/").replace(/−/g, "-");
  // qavslar steki. Funksiya chaqiruvida ";" bo'lsa vergul — kasr (round(P*0,38; 2)),
  // aks holda vergul — argument ajratuvchi (max(1,2) = 2, 1.2 emas)
  const parens: ("semi" | "comma" | "grp")[] = [];
  const inFn = () => { for (let k = parens.length - 1; k >= 0; k--) if (parens[k] !== "grp") return parens[k] === "comma"; return false; };
  const usesSemicolon = (from: number) => {
    let depth = 0;
    for (let k = from + 1; k < s.length; k++) {
      if (s[k] === "(") depth++;
      else if (s[k] === ")") { if (depth === 0) return false; depth--; }
      else if (s[k] === ";" && depth === 0) return true;
    }
    return false;
  };
  while (i < s.length) {
    const c = s[i];
    if (/\s/.test(c)) { i++; continue; }
    const num = (inFn() ? /^\d+(?:\.\d+)?/ : /^\d+(?:[.,]\d+)?/).exec(s.slice(i));
    if (num) { out.push({ k: "num", v: Number(num[0].replace(",", ".")) }); i += num[0].length; continue; }
    const id = /^[A-Za-zА-Яа-яЁё_][A-Za-z0-9А-Яа-яЁё_]*/.exec(s.slice(i));
    if (id) { out.push({ k: "id", v: id[0] }); i += id[0].length; continue; }
    if (c === "(") {
      const prev = out[out.length - 1];
      parens.push(prev?.k === "id" && prev.v.toLowerCase() in FNS ? (usesSemicolon(i) ? "semi" : "comma") : "grp");
    }
    if (c === ")") parens.pop();
    if (c === "," && inFn()) { out.push({ k: "op", v: ";" }); i++; continue; }
    if ("+-*/^();".includes(c)) { out.push({ k: "op", v: c }); i++; continue; }
    throw new FormulaError(`Tushunarsiz belgi: "${c}"`);
  }
  return out;
}

export function parse(src: string): Node {
  const toks = tokenize(src);
  if (!toks.length) throw new FormulaError("Formula bo'sh");
  let p = 0;
  const peek = () => toks[p];
  const isOp = (v: string) => peek()?.k === "op" && peek()!.v === v;
  const expect = (v: string) => { if (!isOp(v)) throw new FormulaError(`"${v}" kutilgan edi`); p++; };

  function expr(): Node {
    let a = term();
    while (isOp("+") || isOp("-")) { const op = toks[p++].v as "+" | "-"; a = { t: "bin", op, a, b: term() }; }
    return a;
  }
  function term(): Node {
    let a = unary();
    while (isOp("*") || isOp("/")) { const op = toks[p++].v as "*" | "/"; a = { t: "bin", op, a, b: unary() }; }
    return a;
  }
  function unary(): Node {
    if (isOp("-")) { p++; return { t: "neg", a: unary() }; }
    if (isOp("+")) { p++; return unary(); }
    return power();
  }
  function power(): Node {
    const a = atom();
    if (isOp("^")) { p++; return { t: "bin", op: "^", a, b: unary() }; }
    return a;
  }
  function atom(): Node {
    const tk = peek();
    if (!tk) throw new FormulaError("Formula to'liq emas");
    if (tk.k === "num") { p++; return { t: "num", v: tk.v }; }
    if (tk.k === "id") {
      p++;
      const lower = tk.v.toLowerCase() as Fn;
      if (lower in FNS) {
        const args: Node[] = [];
        if (isOp("(")) {
          p++;
          if (!isOp(")")) { args.push(expr()); while (isOp(";")) { p++; args.push(expr()); } }
          expect(")");
        }
        const f = FNS[lower];
        if (args.length < f.min || args.length > f.max)
          throw new FormulaError(`${lower}() argumentlari soni noto'g'ri (argumentlar ";" bilan, kasr — nuqta yoki vergul)`);
        return { t: "fn", name: lower, args };
      }
      return { t: "var", name: tk.v };
    }
    if (tk.v === "(") { p++; const e = expr(); expect(")"); return e; }
    throw new FormulaError(`Kutilmagan "${tk.v}"`);
  }

  const node = expr();
  if (p < toks.length) throw new FormulaError(`Ortiqcha: "${toks[p].v}"${toks[p].v === "," ? " (funksiya argumentlari ; bilan ajratiladi)" : ""}`);
  return node;
}

export function varsOf(n: Node, acc = new Set<string>()): Set<string> {
  if (n.t === "var") acc.add(n.name);
  else if (n.t === "neg") varsOf(n.a, acc);
  else if (n.t === "bin") { varsOf(n.a, acc); varsOf(n.b, acc); }
  else if (n.t === "fn") n.args.forEach((a) => varsOf(a, acc));
  return acc;
}

export function evaluate(n: Node, get: (name: string) => number): number {
  switch (n.t) {
    case "num": return n.v;
    case "var": return get(n.name);
    case "neg": return -evaluate(n.a, get);
    case "bin": {
      const a = evaluate(n.a, get), b = evaluate(n.b, get);
      if (n.op === "+") return a + b;
      if (n.op === "-") return a - b;
      if (n.op === "*") return a * b;
      if (n.op === "/") { if (b === 0) throw new FormulaError("Nolga bo'lish"); return a / b; }
      return a ** b;
    }
    case "fn": {
      const v = n.args.map((x) => evaluate(x, get));
      switch (n.name) {
        case "round": { const k = 10 ** (v[1] ?? 0); return Math.round(v[0] * k) / k; }
        case "ceil": return Math.ceil(v[0] - 1e-9);
        case "floor": return Math.floor(v[0] + 1e-9);
        case "min": return Math.min(...v);
        case "max": return Math.max(...v);
        case "sqrt": if (v[0] < 0) throw new FormulaError("Manfiy sondan ildiz"); return Math.sqrt(v[0]);
        case "abs": return Math.abs(v[0]);
        case "pi": return Math.PI;
      }
    }
  }
}

const PREC: Record<string, number> = { "+": 1, "-": 1, "*": 2, "/": 2, "^": 3 };

/** AST → matn. leaf(var) o'zgaruvchini nima bilan almashtirishni belgilaydi (son, Excel katak manzili, nomning o'zi). */
function print(n: Node, leaf: (name: string) => string, excel: boolean, parentPrec = 0, right = false, inFn = false): string {
  // funksiya ichida kasr nuqta bilan (u yerda vergul — argument ajratuvchi), tashqarida vergul bilan
  const fmt = (x: number) => (excel ? String(x) : fmtNum(x, inFn));
  const P = (x: Node, pp = 0, r = false) => print(x, leaf, excel, pp, r, inFn);
  let s: string, prec = 9;
  switch (n.t) {
    case "num": s = fmt(n.v); break;
    case "var": s = leaf(n.name); break;
    case "neg": s = "-" + P(n.a, 4); prec = 4; break;
    case "bin": {
      prec = PREC[n.op];
      const op = excel ? n.op : n.op === "*" ? " × " : n.op === "/" ? " / " : n.op === "^" ? "^" : ` ${n.op === "-" ? "−" : "+"} `;
      // daraja: o'ng tomoni (Excel chapdan hisoblaydi: 2^3^2 = 64) va manfiy asos har doim qavsda
      s = n.op === "^"
        ? (n.a.t === "neg" ? `(${P(n.a)})` : P(n.a, prec)) + op + (n.b.t === "bin" || n.b.t === "neg" ? `(${P(n.b)})` : P(n.b, prec, true))
        : P(n.a, prec) + op + P(n.b, prec, true);
      break;
    }
    case "fn": {
      const a = n.args.map((x) => print(x, leaf, excel, 0, false, true));
      if (excel) {
        s = n.name === "round" ? `ROUND(${a[0]},${a[1] ?? 0})`
          : n.name === "ceil" ? `ROUNDUP(${a[0]},0)`
          : n.name === "floor" ? `ROUNDDOWN(${a[0]},0)`
          : n.name === "pi" ? "PI()"
          : `${n.name.toUpperCase()}(${a.join(",")})`;
      } else s = n.name === "pi" ? "pi" : `${n.name}(${a.join("; ")})`;
    }
  }
  const needParen = prec < parentPrec || (right && prec === parentPrec && prec < 3);
  return needParen ? `(${s})` : s;
}

export const fmtNum = (x: number, dot = false) => {
  const r = String(Math.round(x * 1000) / 1000);
  return dot ? r : r.replace(".", ",");
};

/** Formulaning o'zi (o'zgaruvchi nomlari bilan), chiroyli ko'rinishda. */
export const pretty = (n: Node) => print(n, (v) => v, false);
/** Ochiq ko'rinish: o'zgaruvchilar o'rniga qiymatlar — ekspert qo'lda tekshira oladi. */
export const expand = (n: Node, get: (name: string) => number) => print(n, (v) => fmtNum(get(v)), false);
/** Excel formulasi: o'zgaruvchilar katak manzillariga almashtiriladi. */
export const toExcel = (n: Node, ref: (name: string) => string) => print(n, ref, true);

/** Formuladagi o'zgaruvchi nomini almashtirish (nom o'zgartirilganda). Formula tuzilishi saqlanadi. */
export function renameVar(src: string, from: string, to: string) {
  // tokenizer bilan bir xil qoida: identifikator harf yoki _ dan boshlanadi va butunligicha olinadi
  return src.replace(/[A-Za-zА-Яа-яЁё_][A-Za-z0-9А-Яа-яЁё_]*/g, (m) => (m === from ? to : m));
}

/** Faqat son bo'lsa (formulasiz kiritish). */
export function plainNumber(src: string): number | null {
  const t = src.trim().replace(/\s/g, "").replace(",", ".");
  return /^\d+(\.\d+)?$/.test(t) ? Number(t) : null;
}

export interface VarDef { name: string; expr: string }
export interface VarResult { value: number | null; error: string | null; node: Node | null }

/** O'zgaruvchilarni bir-biriga bog'liqligi bilan hisoblash; aylanma bog'liqlik aniqlanadi. */
export function evalVars(defs: VarDef[]): Map<string, VarResult> {
  const byName = new Map(defs.map((d) => [d.name, d]));
  const res = new Map<string, VarResult>();
  const parsed = new Map<string, Node | FormulaError>();
  for (const d of defs) {
    try { parsed.set(d.name, parse(d.expr)); } catch (e) { parsed.set(d.name, e instanceof FormulaError ? e : new FormulaError(String(e))); }
  }
  const stack = new Set<string>();
  const get = (name: string): number => {
    const done = res.get(name);
    if (done) { if (done.value == null) throw new FormulaError(`"${name}" hisoblanmadi`); return done.value; }
    if (!byName.has(name)) throw new FormulaError(`Noma'lum o'lcham: ${name}`);
    if (stack.has(name)) throw new FormulaError(`Aylanma bog'liqlik: ${[...stack, name].join(" → ")}`);
    const node = parsed.get(name)!;
    if (node instanceof FormulaError) { res.set(name, { value: null, error: node.message, node: null }); throw new FormulaError(`"${name}": ${node.message}`); }
    stack.add(name);
    try {
      const v = evaluate(node, get);
      if (!Number.isFinite(v)) throw new FormulaError("Natija son emas");
      res.set(name, { value: v, error: null, node });
      return v;
    } catch (e) {
      res.set(name, { value: null, error: e instanceof Error ? e.message : String(e), node });
      throw e;
    } finally {
      stack.delete(name);
    }
  };
  for (const d of defs) { try { get(d.name); } catch { /* xato res ga yozilgan */ } }
  return res;
}

/** Pozitsiya formulasini o'lchamlar bilan hisoblash. */
export function evalFormula(src: string, vars: Map<string, VarResult>): { value: number; node: Node } {
  const node = parse(src);
  const value = evaluate(node, (name) => {
    const v = vars.get(name);
    if (!v) throw new FormulaError(`Noma'lum o'lcham: ${name}`);
    if (v.value == null) throw new FormulaError(`"${name}" o'lchamida xato: ${v.error}`);
    return v.value;
  });
  if (!Number.isFinite(value)) throw new FormulaError("Natija son emas");
  if (value < 0) throw new FormulaError(`Natija manfiy (${fmtNum(value)})`);
  return { value, node };
}
