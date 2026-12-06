/**
 * Haqiqiy smeta fayllarini o'qish (ERSN me'yorlari + resurs narxlari). CLI importer, "Me'yoriy baza"
 * sahifasi va benchmark shu modulni ishlatadi.
 *
 *   bv*.xlsx              — "Локальная ресурсная ведомость" (Forma 5): ERSN kodi + 1 birlikka resurs tarkibi
 *   *_vrmu.xlsx, r*.xlsx  — "Локальная ресурсная смета": resurslarning joriy narxlari (nomi bo'yicha)
 * Narxlar transportsiz saqlanadi (transport calc.ts da qo'shiladi).
 */
import ExcelJS from "exceljs";
import type { PrismaClient } from "@prisma/client";
import { normUnit } from "./units";
export { normUnit };

export type ResKind = "LABOR" | "MACHINE" | "MATERIAL" | "CABLE" | "EQUIPMENT";
type Row = string[];

export interface SmetaFile {
  /** Nisbiy yo'l yoki nom (masalan "2-Ventilyatsiya/5123_vrmu.xlsx") — fayl turi nomidan aniqlanadi */
  name: string;
  data: Buffer | ArrayBuffer;
}

export const fileRole = (name: string): "PRICE" | "NORM" | null => {
  const base = name.split(/[\\/]/).pop() ?? name;
  if (/_vrmu\.xlsx$/i.test(base) || /^r\d+\.xlsx$/i.test(base)) return "PRICE";
  if (/^bv\d+\.xlsx$/i.test(base)) return "NORM";
  return null;
};
export const folderOf = (name: string) => name.split(/[\\/]/).slice(0, -1).join("/");

// ---------- yordamchilar ----------
const LAT2CYR: Record<string, string> = { A: "А", B: "В", C: "С", E: "Е", H: "Н", K: "К", M: "М", O: "О", P: "Р", T: "Т", X: "Х", Y: "У" };
/** Nomlarni solishtirish uchun: katta harf, lotin-kirill o'xshash harflar, faqat harf/raqam. */
export const nameKey = (s: string) =>
  s.toUpperCase().replace(/[ABCEHKMOPTXY]/g, (c) => LAT2CYR[c]).replace(/Ё/g, "Е").replace(/[^А-Я0-9]/g, "");
export const unitKey = (u: string) => nameKey(u).replace(/^ТН$/, "Т");
export const priceKey = (name: string, unit: string) => `${nameKey(name)}|${unitKey(unit)}`;
const clean = (s: unknown) => String(s ?? "").replace(/\s+/g, " ").trim();
const num = (s: string) => {
  const n = Number(String(s).replace(/\s/g, "").replace(",", "."));
  return Number.isFinite(n) ? n : NaN;
};

async function readRows(data: Buffer | ArrayBuffer): Promise<Row[]> {
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(data as ArrayBuffer);
  const ws = wb.worksheets[0];
  const rows: Row[] = [];
  if (!ws) return rows;
  ws.eachRow({ includeEmpty: false }, (row) => {
    const vals: string[] = [];
    row.eachCell({ includeEmpty: false }, (cell) => {
      const v = cell.value as unknown;
      let t: unknown = v;
      if (v && typeof v === "object") {
        const o = v as { result?: unknown; richText?: { text: string }[]; text?: string };
        t = o.result ?? (o.richText ? o.richText.map((r) => r.text).join("") : o.text ?? "");
      }
      const s = clean(t);
      if (s) vals.push(s);
    });
    // birlashtirilgan kataklar bir xil qiymatni takrorlaydi — ketma-ket takrorlarni olib tashlaymiz
    const dedup = vals.filter((x, i) => i === 0 || x !== vals[i - 1] || /^[\d.,-]+$/.test(x));
    if (dedup.length) rows.push(dedup);
  });
  return rows;
}

// ---------- birlik va bo'lim ----------
export function sectionOf(code: string, name: string): string {
  const n = name.toUpperCase();
  const col = Number(code.slice(1, 3));
  if (code.startsWith("Ц")) {
    // montaj to'plamlari: 07 — ventilyatsiya/kompressor, 08 — elektr, 10 — aloqa, 11 — avtomatika
    if (col === 7 || /ВЕНТИЛЯ|КОНДИЦИОН/.test(n)) return "HVAC";
    if (/НАСОС|ТРУБОПРОВОД|ВОДО/.test(n)) return "PLUMBING";
    return "ELECTRIC";
  }
  if (/ДЕМОНТАЖ|РАЗБОРК|СНОС/.test(n)) return "DEMOLITION";
  if (col === 1) return "EARTH";
  if (/ФУНДАМЕНТ|ПОДГОТОВК|ОСНОВАНИ/.test(n) && col <= 8) return "FOUNDATION";
  if (/ГИДРОИЗОЛЯЦ/.test(n)) return "FOUNDATION";
  if (col === 6 || col === 7 || col === 9) return "FRAME";
  if (col === 8) return "WALLS";
  if (col === 10 && /ОКН|ДВЕР|ВОРОТ|БЛОК/.test(n)) return "OPENINGS";
  if (/ОКОН|ОКНА|ДВЕР|ВИТРАЖ|ПОДОКОН/.test(n)) return "OPENINGS";
  if (col === 12) return "ROOF";
  if (col === 11) return "FLOORS";
  if (col === 15 && /ФАСАД|НАРУЖН/.test(n)) return "FACADE";
  if (col === 13 || col === 15) return "FINISH";
  if (col === 16 || col === 17 || col === 22 || col === 23) return "PLUMBING";
  if (col === 18 || col === 19 || col === 20) return "HVAC";
  if (col === 21 || col === 33 || /КАБЕЛ|ПРОВОД|СВЕТИЛЬН|ЭЛЕКТР|ЗАЗЕМЛ|ВЫКЛЮЧАТ|РОЗЕТ/.test(n)) return "ELECTRIC";
  if (col === 27 || col === 47 || /ПОКРЫТИ.*АСФАЛЬТ|ТРОТУАР|ОЗЕЛЕН|ГАЗОН|ОГРАЖДЕН|БОРДЮР/.test(n)) return "SITE";
  if (col === 10) return "FRAME";
  return "OTHER";
}

function headerKind(text: string): { kind: ResKind; project: boolean } | null {
  const t = text.toUpperCase();
  if (/^ИТОГО|^ВСЕГО/.test(t)) return null;
  if (t.startsWith("ЗАТРАТЫ ТРУДА")) return { kind: "LABOR", project: false };
  if (t.startsWith("СТРОИТЕЛЬНЫЕ МАШИНЫ")) return { kind: "MACHINE", project: false };
  if (t.startsWith("СТРОИТЕЛЬНЫЕ МАТЕРИАЛЫ")) return { kind: "MATERIAL", project: false };
  if (t.startsWith("РЕСУРСЫ ПО ПРОЕКТУ")) return { kind: "MATERIAL", project: true };
  if (t.startsWith("КАБЕЛЬНО-ПРОВОДНИКОВАЯ")) return { kind: "CABLE", project: true };
  if (t.startsWith("ОБОРУДОВАНИЕ")) return { kind: "EQUIPMENT", project: true };
  return null;
}

/** ERSN kodlari: "Е" — qurilish ishlari, "Ц" — uskunalarni montaj qilish (elektr, aloqa, ventilyatsiya) */
const CODE_RE = /^([ЕEЦ])(\d{4})-(\d{3})-(\d{2})/;

// ---------- natija turlari ----------
export interface PriceEntry { key: string; name: string; unit: string; kind: ResKind; project: boolean; price: number; files: string[] }
/** Narx faylidagi bitta qator (benchmark etaloni uchun) */
export interface PriceLine { file: string; name: string; unit: string; kind: ResKind; project: boolean; qty: number; price: number; total: number }
export interface NormRes { code: string; name: string; unit: string; qty: number; kind: ResKind; price: number | null }
export interface NormRow {
  code: string; section: string; name: string; unit: string;
  laborUnit: number; machineUnit: number; materialUnit: number;
  keywords: string; priceDate: string; source: string; priceRegion: string; resources: string; complete: boolean;
  /** JSON Companion[] — Forma 5 da shu me'yordan keyin keladigan hisobga olinmagan materiallar */
  companions: string;
}
/**
 * Hisobga olinmagan material (loyiha resursi), ERSN qatoridan keyin keladi: beton → armatura, fermalar → profil quvur.
 * ratio — me'yor hajmining 1 asosiy birligiga (m³, t ...) to'g'ri keladigan resurs miqdori (asosiy birlikda), n — namunalar soni.
 */
export interface Companion { key: string; name: string; unit: string; ratio: number; n: number }

const median = (xs: number[]) => {
  const s = [...xs].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};

/** Ikki companion ro'yxatini birlashtiradi (bir xil resurs — namunalar soniga qarab o'rtacha). */
export function mergeCompanions(a: Companion[], b: Companion[]): Companion[] {
  const out = new Map(a.map((c) => [c.key, { ...c }]));
  for (const c of b) {
    const ex = out.get(c.key);
    if (!ex) out.set(c.key, { ...c });
    else out.set(c.key, { ...ex, ratio: (ex.ratio * ex.n + c.ratio * c.n) / (ex.n + c.n), n: ex.n + c.n });
  }
  return [...out.values()];
}
export const parseCompanions = (json: string | null | undefined): Companion[] => {
  try {
    const v = JSON.parse(json || "[]");
    return Array.isArray(v) ? v : [];
  } catch {
    return [];
  }
};
/** Me'yoriy qatorning loyihadagi uchrashi: hajm normallashtirilgan birlikda (m³, m² ...) */
export interface NormOccurrence { file: string; code: string; qty: number; name: string; unit: string }
/** Forma 5 dagi me'yorsiz qator (loyiha resursi: uskuna, material) — hajmlarni solishtirish uchun */
export interface ProjectLine { file: string; name: string; unit: string; qty: number }
/** Auditor uchun tuzilgan tekshiruv ma'lumotlari */
export interface ParseChecks {
  mismatchList: { file: string; section: string; declared: number; computed: number }[];
  lineErrors: { file: string; name: string; qty: number; price: number; total: number; expected: number }[];
  zeroPriced: { name: string; unit: string; files: string[] }[];
  conflictList: { name: string; unit: string; prices: number[]; files: string[] }[];
}

export interface ParseResult {
  prices: PriceEntry[];
  priceLines: PriceLine[];
  norms: NormRow[];
  occurrences: NormOccurrence[];
  fileTotals: { file: string; labor: number; machine: number; material: number; cable: number; equipment: number }[];
  warnings: { mismatches: string[]; unparsed: string[]; conflicts: string[]; skipped: string[] };
  ignoredFiles: string[];
  projectLines: ProjectLine[];
  checks: ParseChecks;
}

/** Fayllarni o'qib, narxlar va ERSN me'yorlarini 1 birlikka keltirilgan holda qaytaradi (bazaga yozmaydi). */
export async function parseSmetaFiles(files: SmetaFile[], opts: { region: string; date: string }): Promise<ParseResult> {
  const prices = new Map<string, PriceEntry>();
  const zeroPrices = new Map<string, { name: string; unit: string; files: string[] }>();
  const checks: ParseChecks = { mismatchList: [], lineErrors: [], zeroPriced: [], conflictList: [] };
  const conflictMap = new Map<string, ParseChecks["conflictList"][number]>();
  const projectLines: ProjectLine[] = [];
  const priceLines: PriceLine[] = [];
  const fileTotals: ParseResult["fileTotals"] = [];
  const mismatches: string[] = [], unparsed: string[] = [], conflicts: string[] = [], skipped: string[] = [];
  const ignoredFiles: string[] = [];

  const priceFiles = files.filter((f) => fileRole(f.name) === "PRICE");
  const normFiles = files.filter((f) => fileRole(f.name) === "NORM");
  for (const f of files) if (!fileRole(f.name)) ignoredFiles.push(f.name);

  // 1. Narxlar
  for (const f of priceFiles) {
    const rows = await readRows(f.data);
    let cur: { kind: ResKind; project: boolean } | null = null;
    const tot = { file: f.name, labor: 0, machine: 0, material: 0, cable: 0, equipment: 0 };
    let secSum = 0;
    for (const v of rows) {
      if (/^ИТОГО/i.test(v[0]) && cur) {
        const want = num(v[v.length - 1]);
        if (Number.isFinite(want) && Math.abs(want - secSum) > 1) {
          checks.mismatchList.push({ file: f.name, section: v[0].slice(0, 60), declared: want, computed: secSum });
          mismatches.push(`${f.name} · ${v[0].slice(0, 40)}: faylda ${Math.round(want).toLocaleString("ru-RU")}, qatorlar yig'indisi ${Math.round(secSum).toLocaleString("ru-RU")}`);
        }
        secSum = 0;
        continue;
      }
      if (v.length === 1) {
        const h = headerKind(v[0]);
        if (h) { cur = h; secSum = 0; }
        continue;
      }
      if (/^СОСТАВИЛ/i.test(v[0])) break;
      if (!cur || v.every((x) => /^[\d.,-]+$/.test(x))) continue;
      // narxi 0 bo'lgan resurs: "N | nomi | birlik | miqdor | 0" (jami ustuni bo'sh)
      const L = v.length;
      if (/^\d+\.?$/.test(v[0]) && (L === 5 || L === 6) && num(v[L - 1]) === 0 && !Number.isFinite(num(v[L - 3]))) {
        const zk = priceKey(v[L - 4], v[L - 3]);
        const z = zeroPrices.get(zk) ?? { name: v[L - 4], unit: v[L - 3], files: [] };
        if (!z.files.includes(f.name)) z.files.push(f.name);
        zeroPrices.set(zk, z);
        continue;
      }
      // oxiridan: ... nomi | birlik | miqdor | narx | jami (tartib raqami ba'zan yo'q)
      if (L < 5) { unparsed.push(`${f.name}: ${v.join(" | ").slice(0, 120)}`); continue; }
      const total = num(v[L - 1]), price = num(v[L - 2]), qty = num(v[L - 3]);
      const unit = v[L - 4], name = v[L - 5];
      if (![total, price, qty].every(Number.isFinite) || /^[\d.,]+$/.test(name)) {
        unparsed.push(`${f.name}: ${v.join(" | ").slice(0, 120)}`);
        continue;
      }
      const key = { LABOR: "labor", MACHINE: "machine", MATERIAL: "material", CABLE: "cable", EQUIPMENT: "equipment" }[cur.kind] as "labor";
      tot[key] += total;
      secSum += total;
      priceLines.push({ file: f.name, name, unit, kind: cur.kind, project: cur.project, qty, price, total });
      // qator arifmetikasi: miqdor × narx = jami (yaxlitlash farqi 1 so'm va 0,1% gacha)
      const expected = qty * price;
      if (price > 0 && Math.abs(expected - total) > Math.max(1, Math.abs(total) * 0.001))
        checks.lineErrors.push({ file: f.name, name, qty, price, total, expected });
      if (price <= 0) continue; // masalan "Затраты труда машинистов" — mashina narxida
      const k = priceKey(name, unit);
      const ex = prices.get(k);
      if (ex) {
        if (!ex.files.includes(f.name)) ex.files.push(f.name);
        if (Math.abs(ex.price - price) / ex.price > 0.001) {
          conflicts.push(`${name} (${unit}): ${ex.price} ↔ ${price} (${f.name})`);
          const c = conflictMap.get(k) ?? { name, unit, prices: [ex.price], files: [...ex.files] };
          if (!c.prices.includes(price)) c.prices.push(price);
          if (!c.files.includes(f.name)) c.files.push(f.name);
          conflictMap.set(k, c);
        }
        ex.project ||= cur.project;
      } else {
        prices.set(k, { key: k, name, unit, kind: cur.kind, project: cur.project, price, files: [f.name] });
      }
    }
    fileTotals.push(tot);
  }

  // 2. ERSN me'yorlari
  interface Norm { code: string; name: string; rawUnit: string; res: NormRes[]; file: string }
  const norms = new Map<string, Norm>();
  const rawOcc: { file: string; code: string; qty: number; rawUnit: string; name: string }[] = [];
  const compRaw = new Map<string, Map<string, { name: string; unit: string; ratios: number[] }>>();
  const byNameUnit = new Map<string, PriceEntry>();
  for (const p of prices.values()) byNameUnit.set(`${nameKey(p.name)}|${unitKey(p.unit)}`, p);

  for (const f of normFiles) {
    const rows = await readRows(f.data);
    let cur: Norm | null = null;
    // oxirgi ERSN qatori (hajmi asosiy birlikda) — undan keyingi me'yorsiz qatorlar shu ishning materiallari
    let lastOcc: { code: string; qty: number } | null = null;
    for (const v of rows) {
      if (/^ИТОГО ПО ЛОКАЛЬНОЙ/i.test(v[0])) break;
      const m = v[1] ? CODE_RE.exec(v[1]) : null;
      if (/^\d+$/.test(v[0]) && m) {
        const code = `${m[1] === "E" ? "Е" : m[1]}${m[2]}-${m[3]}-${m[4]}`;
        const name = v[2] ?? "";
        const coef = /К=\s*[\d.,]+/.test(v[1]);
        const minus = /^ВЫЧИТАЕТСЯ/i.test(name);
        if (coef || minus) skipped.push(`${code} (${coef ? "koeffitsiyent bilan" : "ayiriladigan"})`);
        else rawOcc.push({ file: f.name, code, qty: num(v[4] ?? ""), rawUnit: v[3] ?? "", name });
        const occQty = num(v[4] ?? "") * normUnit(v[3] ?? "").mult;
        lastOcc = coef || minus || !(occQty > 0) ? null : { code, qty: occQty };
        cur = coef || minus || norms.has(code) ? null : { code, name, rawUnit: v[3] ?? "", res: [], file: f.name };
        if (cur) norms.set(code, cur);
        continue;
      }
      if (/^\d+$/.test(v[0])) {
        // me'yorsiz qator (loyiha resursi): N | nomi | birlik | 1 birlikka | loyiha bo'yicha
        cur = null;
        const q = num(v[v.length - 1]);
        // "N | С124-21 | nomi | birlik | ..." — resurs kodi bilan; "N | nomi | birlik | ..." — kodsiz
        const hasCode = /^[СC]\d+(-\d+)*$/.test(v[1] ?? "") && v.length >= 5;
        const pName = hasCode ? v[2] : v[1], pUnit = (hasCode ? v[3] : v[2]) ?? "";
        if (v.length >= 4 && Number.isFinite(q) && !/^[\d.,]+$/.test(pName)) {
          projectLines.push({ file: f.name, name: pName, unit: pUnit, qty: q });
          // "Е310-1005 ... К=0,49" kabi koeffitsiyentli ish qatorlari material emas
          if (lastOcc && q > 0 && !/^[ЕEЦ]\d/.test(pName) && !/^[ЕEЦ]\d/.test(v[1] ?? "")) {
            const u = normUnit(pUnit);
            const key = priceKey(pName, pUnit);
            const byCode = compRaw.get(lastOcc.code) ?? new Map();
            const c = byCode.get(key) ?? { name: pName, unit: pUnit, ratios: [] };
            c.ratios.push((q * u.mult) / lastOcc.qty);
            byCode.set(key, c);
            compRaw.set(lastOcc.code, byCode);
          }
        }
        continue;
      }
      if (!cur || !/^\d+\.\d+$/.test(v[0]) || v.length < 6) continue;
      const [, rcode, rname, runit, perUnit] = v;
      const qty = num(perUnit);
      if (!Number.isFinite(qty) || qty <= 0) continue;
      const pk = priceKey(rname, runit);
      const p = prices.get(pk) ?? byNameUnit.get(pk);
      const zero = !p && zeroPrices.has(pk);
      const u = runit.toUpperCase();
      const kind: ResKind = p?.kind ?? (u.startsWith("ЧЕЛ") ? "LABOR" : u.startsWith("МАШ") ? "MACHINE" : "MATERIAL");
      if (kind === "LABOR" && /МАШИНИСТ/i.test(rname)) continue; // mashinistlar mehnati mashina narxida
      cur.res.push({ code: rcode, name: rname, unit: runit, qty, kind, price: zero ? 0 : p?.price ?? null });
    }
  }

  const normRows: NormRow[] = [...norms.values()].map((n) => {
    const { mult, unit, extra } = normUnit(n.rawUnit);
    let labor = 0, machine = 0, material = 0, missing = 0;
    for (const r of n.res) {
      if (r.price == null) { missing++; continue; }
      const v = (r.qty * r.price) / mult;
      if (r.kind === "LABOR") labor += v;
      else if (r.kind === "MACHINE") machine += v;
      else material += v;
    }
    const name = extra ? `${n.name} (birlik: ${unit} ${extra})` : n.name;
    return {
      code: n.code,
      section: sectionOf(n.code, n.name),
      name: name.slice(0, 300),
      unit,
      laborUnit: labor,
      machineUnit: machine,
      materialUnit: material,
      keywords: n.file,
      priceDate: opts.date,
      source: "ERSN",
      priceRegion: opts.region,
      resources: JSON.stringify(n.res.map((r) => ({ ...r, qty: r.qty / mult }))),
      complete: missing === 0 && n.res.length > 0,
      companions: JSON.stringify(
        [...(compRaw.get(n.code)?.entries() ?? [])].map(([key, c]) => ({ key, name: c.name, unit: c.unit, ratio: median(c.ratios), n: c.ratios.length })),
      ),
    };
  });

  const occurrences = rawOcc
    .filter((o) => Number.isFinite(o.qty))
    .map((o) => {
      const u = normUnit(o.rawUnit);
      return { file: o.file, code: o.code, qty: o.qty * u.mult, name: o.name, unit: u.unit };
    });
  checks.zeroPriced = [...zeroPrices.entries()].filter(([k]) => !prices.has(k)).map(([, z]) => z);
  checks.conflictList = [...conflictMap.values()];

  return {
    prices: [...prices.values()],
    priceLines,
    norms: normRows,
    occurrences,
    fileTotals,
    warnings: { mismatches, unparsed, conflicts, skipped },
    ignoredFiles,
    projectLines,
    checks,
  };
}

/** Natijani bazaga yozadi. Bir xil nom+birlik+hudud+sana narxi yangilanadi, me'yor kodi bo'yicha upsert. */
export async function saveParseResult(prisma: PrismaClient, r: ParseResult, opts: { region: string; date: string; source: string }) {
  const existing = await prisma.resourcePrice.findMany({ select: { code: true } });
  let seq = existing.reduce((m, x) => Math.max(m, Number(x.code.slice(1)) || 0), 0);
  let created = 0, updated = 0;
  for (const p of r.prices) {
    const data = { name: p.name, unit: p.unit, kind: p.kind, project: p.project, price: p.price, source: opts.source };
    const found = await prisma.resourcePrice.findUnique({
      where: { nameKey_region_priceDate: { nameKey: p.key, region: opts.region, priceDate: opts.date } },
    });
    if (found) { await prisma.resourcePrice.update({ where: { id: found.id }, data }); updated++; }
    else {
      await prisma.resourcePrice.create({ data: { ...data, nameKey: p.key, region: opts.region, priceDate: opts.date, code: `R${String(++seq).padStart(4, "0")}` } });
      created++;
    }
  }
  let normsNew = 0;
  for (const n of r.norms) {
    const ex = await prisma.normItem.findUnique({ where: { code: n.code }, select: { code: true } });
    if (!ex) normsNew++;
    // companionlar boshqa obyektlar smetalaridan ham to'planadi — ustiga yozilmaydi, birlashtiriladi
    const prev = ex ? await prisma.normItem.findUnique({ where: { code: n.code }, select: { companions: true } }) : null;
    const data = prev ? { ...n, companions: JSON.stringify(mergeCompanions(parseCompanions(prev.companions), parseCompanions(n.companions))) } : n;
    await prisma.normItem.upsert({ where: { code: n.code }, update: data, create: data });
  }
  return { pricesCreated: created, pricesUpdated: updated, norms: r.norms.length, normsNew };
}
