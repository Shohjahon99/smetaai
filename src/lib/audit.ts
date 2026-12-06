/**
 * AI-auditor: tayyor smetani (Forma 5 + resurs smetasi xlsx) tekshirish.
 *
 * Qoidalar ekspertiza izohlaridan olingan (Angor, "ответ_на_замечания.xlsx"):
 *   - jamilar qatorlar yig'indisiga teng bo'lishi;            → ARITH, LINE
 *   - narxlar joriy narxlar / katalog asosida bo'lishi;        → BASE_PRICE, CONFLICT, ZERO
 *   - ish haqi stavkasi tasdiqlangan stavkada bo'lishi;        → LABOR
 *   - montaj hajmi va uskuna soni bir xil bo'lishi (22 ↔ 6);   → QTY, NO_WORK
 *   - beton/qorishma markalari ko'rsatilishi;                  → GRADE
 *   - buyurtmachi xarajatlari (3,2%) uchun asos bo'lishi.      → RATES
 * Qo'shimcha: AI tushib qolgan ishlarni qidiradi (ixtiyoriy)     → AI
 */
import type { PrismaClient } from "@prisma/client";
import { DEFAULT_RATES, type Rates } from "./calc";
import { folderOf, nameKey, priceKey, type ParseResult } from "./ersn";

export type Severity = "ERROR" | "WARN" | "INFO";
export type Category = "ARITH" | "LINE" | "CONFLICT" | "ZERO" | "BASE_PRICE" | "LABOR" | "QTY" | "NO_WORK" | "GRADE" | "RATES" | "AI";

export interface Finding {
  severity: Severity;
  category: Category;
  title: string;
  detail: string;
  file?: string;
  /** Pulga ta'siri, so'm (musbat — smeta oshirilgan) */
  impact?: number;
}

export const CATEGORY_LABEL: Record<Category, string> = {
  ARITH: "Jamilar xatosi",
  LINE: "Qator arifmetikasi",
  CONFLICT: "Bir resurs — turli narx",
  ZERO: "Narxi ko'rsatilmagan resurs",
  BASE_PRICE: "Narx bazadan farq qiladi",
  LABOR: "Ish haqi stavkasi",
  QTY: "Montaj hajmi ↔ uskuna soni",
  NO_WORK: "Uskuna montajsiz",
  GRADE: "Marka/o'lcham ko'rsatilmagan",
  RATES: "Ustama foizlari",
  AI: "AI tekshiruvi",
};
export const SEVERITY_LABEL: Record<Severity, string> = { ERROR: "Xato", WARN: "Diqqat", INFO: "Ma'lumot" };

export interface AuditOptions {
  region: string;
  date: string;
  /** Smetada qo'llangan ustama foizlari (kiritilgan bo'lsa tekshiriladi) */
  rates?: Partial<Rates>;
  /** Tasdiqlangan ish haqi stavkasi, so'm/kishi-soat (kiritilgan bo'lsa tekshiriladi) */
  laborRate?: number;
  /** Bazadan farq chegarasi, % */
  priceTolerancePct?: number;
}

export interface AuditStats {
  files: number;
  totals: { labor: number; machine: number; material: number; cable: number; equipment: number; all: number };
  resources: number;
  inBase: number;
  normsUsed: number;
  counts: Record<Severity, number>;
  /** Smetani oshirgan deb topilgan summalar (jamilar xatosi + bazadan qimmat narxlar) */
  overpriced: number;
  underpriced: number;
}

const fmt = (v: number) => Math.round(v).toLocaleString("ru-RU");
const pct = (v: number) => `${v > 0 ? "+" : ""}${(v * 100).toFixed(1)}%`;

/** Nomdagi so'z o'zaklari (5 harf): montaj ishini uskuna bilan bog'lash uchun. Umumiy so'zlar olib tashlanadi. */
const STOP = new Set(["МОНТА", "УСТАН", "КРЕПЛ", "ПРОКЛ", "ВЫСОТ", "МАССО", "РАЗМЕ", "ДИАМЕ", "ТОЛЩИ", "ЧИСЛО", "КОЛИЧ", "ОТДЕЛ", "ВКЛЮЧ", "НАПРЯ", "МОЩНО", "ПЛОЩА", "ШИРИН", "ДЛИНО", "ДЛИНА", "УСТРО", "СТЕНЕ", "СТЕНЫ", "ПОТОЛ", "КОРПУ", "МЕТАЛ", "ПЛАСТ", "НАРУЖ", "ВНУТР", "УЛИЧН"]);
function stemsOf(name: string) {
  const words = nameKeyWords(name).filter((w) => w.length >= 5).map((w) => w.slice(0, 5));
  return [...new Set(words.filter((w) => !STOP.has(w)))];
}
/** Bosh so'z (uskuna nomining birinchi so'zi): "КАМЕРА" → "КАМЕР", "ВИДЕОРЕГИСТРАТОР" → "ВИДЕОР", "ЩИТ" → "ЩИТ" */
function headOf(name: string) {
  const w = nameKeyWords(name).find((x) => x.length >= 3);
  if (!w) return null;
  return w.length <= 4 ? w : w.slice(0, Math.min(6, w.length - 1));
}
const nameKeyWords = (s: string) => s.toUpperCase().replace(/Ё/g, "Е").split(/[^А-Я]+/);
const PIECE = /^(ШТ|КОМПЛ|КОМПЛЕКТ|dona|komplekt)/i;

/** Deterministik tekshiruvlar (AI siz). Baza narxlari bilan solishtirish uchun prisma kerak. */
export async function runAudit(prisma: PrismaClient, r: ParseResult, opts: AuditOptions) {
  const findings: Finding[] = [];
  const tol = (opts.priceTolerancePct ?? 15) / 100;

  // 1. Jamilar: faylda yozilgan ИТОГО ↔ qatorlar yig'indisi
  for (const m of r.checks.mismatchList)
    findings.push({
      severity: "ERROR", category: "ARITH", file: m.file, impact: m.declared - m.computed,
      title: `${m.section}: jami noto'g'ri`,
      detail: `Faylda ${fmt(m.declared)} so'm, qatorlar yig'indisi ${fmt(m.computed)} so'm (farq ${fmt(m.declared - m.computed)}). Yig'ma smetaga noto'g'ri jami o'tgan bo'lishi mumkin.`,
    });
  for (const e of r.checks.lineErrors)
    findings.push({
      severity: "ERROR", category: "LINE", file: e.file, impact: e.total - e.expected,
      title: `${e.name.slice(0, 80)}: miqdor × narx ≠ jami`,
      detail: `${e.qty} × ${fmt(e.price)} = ${fmt(e.expected)}, faylda ${fmt(e.total)}.`,
    });

  // 2. Bir resurs turli narxda, narxsiz resurslar
  const linesByKey = new Map<string, typeof r.priceLines>();
  for (const l of r.priceLines) {
    const k = priceKey(l.name, l.unit);
    linesByKey.set(k, [...(linesByKey.get(k) ?? []), l]);
  }
  for (const c of r.checks.conflictList) {
    const min = Math.min(...c.prices);
    const extra = (linesByKey.get(priceKey(c.name, c.unit)) ?? []).reduce((s, l) => s + (l.price - min) * l.qty, 0);
    findings.push({
      severity: "WARN", category: "CONFLICT", impact: extra, file: c.files.join(", "),
      title: `${c.name.slice(0, 80)} (${c.unit})`,
      detail: `Bir xil resurs turli bo'limlarda turli narxda: ${c.prices.map(fmt).join(" / ")} so'm. Eng arzon narxda farq ${fmt(extra)} so'm.`,
    });
  }
  if (r.checks.zeroPriced.length)
    findings.push({
      severity: "INFO", category: "ZERO",
      title: `${r.checks.zeroPriced.length} ta resursga narx qo'yilmagan`,
      detail: r.checks.zeroPriced.slice(0, 25).map((z) => `${z.name} (${z.unit})`).join("; ") + (r.checks.zeroPriced.length > 25 ? " ..." : ""),
    });

  // 3. Narxlar bazaga nisbatan (hudud koeffitsiyenti nisbiy)
  const [base, regions] = await Promise.all([
    prisma.resourcePrice.findMany({ where: { nameKey: { in: r.prices.map((p) => p.key) } } }),
    prisma.region.findMany(),
  ]);
  const coef = new Map(regions.map((x) => [x.code, x.coef]));
  const factor = (from: string) => (coef.get(opts.region) ?? 1) / (coef.get(from) ?? 1);
  const baseByKey = new Map<string, typeof base>();
  for (const b of base) baseByKey.set(b.nameKey, [...(baseByKey.get(b.nameKey) ?? []), b]);
  let inBase = 0, overpriced = 0, underpriced = 0;
  const priceFindings: Finding[] = [];
  for (const p of r.prices) {
    const cands = baseByKey.get(p.key);
    if (!cands?.length) continue;
    inBase++;
    if (cands.some((b) => Math.abs(b.price * factor(b.region) - p.price) / p.price < 0.005)) continue; // xuddi shu narx bazada bor
    const latest = [...cands].sort((a, b) => b.priceDate.localeCompare(a.priceDate))[0];
    const ref = latest.price * factor(latest.region);
    const dev = (p.price - ref) / ref;
    if (Math.abs(dev) <= tol) continue;
    const qty = (linesByKey.get(p.key) ?? []).reduce((s, l) => s + l.qty, 0);
    const impact = (p.price - ref) * qty;
    if (impact > 0) overpriced += impact; else underpriced += -impact;
    if (Math.abs(impact) < 10_000) continue; // arzimas summalarni ko'rsatmaymiz
    priceFindings.push({
      severity: dev > 0 ? "WARN" : "INFO", category: p.kind === "LABOR" ? "LABOR" : "BASE_PRICE", impact, file: p.files.join(", "),
      title: `${p.name.slice(0, 80)} (${p.unit}): ${pct(dev)}`,
      detail: `Smetada ${fmt(p.price)} so'm, bazada ${fmt(ref)} so'm (${latest.region} ${latest.priceDate}, "${latest.source.slice(0, 60)}"). Hajm ${+qty.toFixed(3)} — farq ${fmt(impact)} so'm.${opts.date < latest.priceDate ? " Smeta narxlari bazadagidan eski." : ""}`,
    });
  }
  priceFindings.sort((a, b) => Math.abs(b.impact ?? 0) - Math.abs(a.impact ?? 0));
  findings.push(...priceFindings.slice(0, 40));
  if (priceFindings.length > 40)
    findings.push({ severity: "INFO", category: "BASE_PRICE", title: `Yana ${priceFindings.length - 40} ta narx farqi`, detail: "Eng katta ta'sirlilari ko'rsatildi." });

  // 4. Ish haqi stavkasi (ekspert: "Иш хаққи 25882,11 сум/чел-час +12% қабул қилинсин")
  if (opts.laborRate && opts.laborRate > 0) {
    for (const p of r.prices.filter((x) => x.kind === "LABOR" && /^ЧЕЛ/i.test(x.unit))) {
      const dev = (p.price - opts.laborRate) / opts.laborRate;
      if (Math.abs(dev) <= 0.005) continue;
      const qty = (linesByKey.get(p.key) ?? []).reduce((s, l) => s + l.qty, 0);
      findings.push({
        severity: "WARN", category: "LABOR", impact: (p.price - opts.laborRate) * qty, file: p.files.join(", "),
        title: `${p.name.slice(0, 60)}: ${fmt(p.price)} so'm/kishi-soat (${pct(dev)})`,
        detail: `Tasdiqlangan stavka ${fmt(opts.laborRate)} so'm. ${fmt(qty)} kishi-soat uchun farq ${fmt((p.price - opts.laborRate) * qty)} so'm.`,
      });
    }
  }

  // 5. Montaj hajmi ↔ uskuna soni (bir papka ichida). Har bir uskuna eng ko'p umumiy so'zi bor montaj ishiga bog'lanadi.
  const kindByKey = new Map(r.prices.map((p) => [p.key, p.kind]));
  const folders = new Set([...r.projectLines.map((l) => folderOf(l.file)), ...r.occurrences.map((o) => folderOf(o.file))]);
  for (const fo of folders) {
    const works = r.occurrences.filter((o) => folderOf(o.file) === fo);
    const workText = new Map(works.map((w) => [w.code, nameKeyWords(w.name).join(" ")]));
    const byCode = new Map<string, { qty: number; name: string; unit: string; equip: number; names: string[]; parts: number[] }>();
    for (const w of works) {
      const g = byCode.get(w.code) ?? { qty: 0, name: w.name, unit: w.unit, equip: 0, names: [], parts: [] };
      g.qty += w.qty;
      byCode.set(w.code, g);
    }
    const orphan: string[] = [];
    for (const l of r.projectLines.filter((x) => folderOf(x.file) === fo && PIECE.test(x.unit))) {
      if (kindByKey.get(priceKey(l.name, l.unit)) !== "EQUIPMENT") continue;
      const head = headOf(l.name);
      if (!head) continue;
      const st = stemsOf(l.name);
      // faqat bosh so'zi uchragan ishlar orasidan eng ko'p umumiy so'zlisi
      let best: string | null = null, bestScore = 0;
      for (const [code, text] of workText) {
        if (!text.split(" ").some((w) => w.includes(head))) continue;
        const score = 1 + st.filter((x) => text.includes(x)).length;
        if (score > bestScore) { best = code; bestScore = score; }
      }
      if (!best) { orphan.push(`${l.name.slice(0, 70)} (${+l.qty.toFixed(2)} ${l.unit})`); continue; }
      const g = byCode.get(best)!;
      g.equip += l.qty;
      g.parts.push(l.qty);
      g.names.push(l.name);
    }
    for (const [code, g] of byCode) {
      if (!g.names.length || !PIECE.test(g.unit) || Math.abs(g.qty - g.equip) < 0.01) continue;
      // bitta uskuna qatori montaj hajmiga teng bo'lsa — qolganlari boshqa me'yor bilan o'rnatilgan deb hisoblaymiz
      if (g.parts.some((q) => Math.abs(q - g.qty) < 0.01)) continue;
      findings.push({
        severity: "WARN", category: "QTY", file: fo,
        title: `${code}: montaj ${+g.qty.toFixed(2)} dona, uskuna ${+g.equip.toFixed(2)} dona`,
        detail: `${g.name.slice(0, 90)} ↔ ${g.names.slice(0, 3).join("; ").slice(0, 160)}. Ekspertiza shunday farqni "qayta ko'rib chiqilsin" deb qaytargan.`,
      });
    }
    if (orphan.length)
      findings.push({
        severity: "INFO", category: "NO_WORK", file: fo,
        title: `${fo || "Smeta"}: ${orphan.length} ta uskunaga mos montaj me'yori topilmadi`,
        detail: `Montaj boshqa nom bilan yozilgan bo'lishi yoki tushib qolgan bo'lishi mumkin: ${orphan.slice(0, 8).join("; ")}${orphan.length > 8 ? " ..." : ""}`,
      });
  }

  // 6. Beton/qorishma markasi ko'rsatilmagan
  const noGrade = r.prices.filter(
    (p) => p.kind === "MATERIAL" && /БЕТОН|РАСТВОР/i.test(p.name) && !/БЕТОНН|\b[МВ]\s?-?\d|КЛАСС|МАРК/i.test(p.name.toUpperCase()),
  );
  if (noGrade.length)
    findings.push({
      severity: "INFO", category: "GRADE",
      title: `${noGrade.length} ta beton/qorishma markasiz yozilgan`,
      detail: `Ekspertiza talabi: barcha bo'limlarda beton va qorishma markalari ko'rsatilsin. ${noGrade.slice(0, 10).map((p) => p.name).join("; ")}`,
    });

  // 7. Ustama foizlari
  const rt = opts.rates ?? {};
  const rateRule = (key: keyof Rates, check: (v: number) => string | null, sev: Severity = "WARN") => {
    const v = rt[key];
    if (v == null || !Number.isFinite(v)) return;
    const msg = check(v);
    if (msg) findings.push({ severity: sev, category: "RATES", title: `${RATE_TITLE[key]}: ${v}%`, detail: msg });
  };
  rateRule("customerPct", (v) => (v > 0 ? `Buyurtmachi va boshqa xarajatlar uchun asos (hisob-kitob, buyruq) talab qilinadi — ekspertiza 3,2% ni "asos taqdim etilsin yoki olib tashlansin" deb qaytargan. Standart: ${DEFAULT_RATES.customerPct}%.` : null));
  rateRule("contractorPct", (v) => (v > DEFAULT_RATES.contractorPct ? `Standartdan (${DEFAULT_RATES.contractorPct}%) yuqori — asos kerak.` : null));
  rateRule("insurancePct", (v) => (Math.abs(v - DEFAULT_RATES.insurancePct) > 0.001 ? `Odatda ${DEFAULT_RATES.insurancePct}%.` : null), "INFO");
  rateRule("vatPct", (v) => (Math.abs(v - DEFAULT_RATES.vatPct) > 0.001 ? `QQS stavkasi ${DEFAULT_RATES.vatPct}%.` : null));
  rateRule("transportMatPct", (v) => (v > DEFAULT_RATES.transportMatPct ? `Materiallar transporti odatda ${DEFAULT_RATES.transportMatPct}%.` : null), "INFO");
  rateRule("contingencyPct", (v) => (v > 0 ? "Kutilmagan xarajatlar foizi uchun asos tekshirilsin." : null), "INFO");

  const totals = r.fileTotals.reduce(
    (a, t) => ({ labor: a.labor + t.labor, machine: a.machine + t.machine, material: a.material + t.material, cable: a.cable + t.cable, equipment: a.equipment + t.equipment }),
    { labor: 0, machine: 0, material: 0, cable: 0, equipment: 0 },
  );
  for (const m of r.checks.mismatchList) if (m.declared > m.computed) overpriced += m.declared - m.computed;
  const stats: AuditStats = {
    files: r.fileTotals.length + new Set(r.occurrences.map((o) => o.file)).size,
    totals: { ...totals, all: totals.labor + totals.machine + totals.material + totals.cable + totals.equipment },
    resources: r.prices.length,
    inBase,
    normsUsed: new Set(r.occurrences.map((o) => o.code)).size,
    counts: countBySeverity(findings),
    overpriced,
    underpriced,
  };
  return { findings, stats };
}

const RATE_TITLE: Record<keyof Rates, string> = {
  transportMatPct: "Materiallar transporti",
  transportCablePct: "Kabel transporti",
  transportEquipPct: "Uskuna transporti",
  contractorPct: "Pudratchi xarajatlari",
  prodPct: "Qo'shimcha ishlab chiqarish xarajatlari",
  insurancePct: "Sug'urta",
  customerPct: "Buyurtmachi xarajatlari",
  contingencyPct: "Kutilmagan xarajatlar",
  vatPct: "QQS",
};

export function countBySeverity(f: Finding[]): Record<Severity, number> {
  return { ERROR: f.filter((x) => x.severity === "ERROR").length, WARN: f.filter((x) => x.severity === "WARN").length, INFO: f.filter((x) => x.severity === "INFO").length };
}

/** AI ga yuboriladigan matn: faqat ish nomlari, birliklar va hajmlar (obyekt nomi, shaxslar yo'q). */
export function auditDigest(r: ParseResult, maxChars = 60_000) {
  const folders = [...new Set([...r.occurrences.map((o) => folderOf(o.file)), ...r.projectLines.map((l) => folderOf(l.file))])];
  const parts: string[] = [];
  for (const fo of folders) {
    const works = r.occurrences.filter((o) => folderOf(o.file) === fo).map((o) => `  ${o.code} | ${o.name.slice(0, 140)} | ${o.unit} | ${+o.qty.toFixed(3)}`);
    const res = r.projectLines.filter((l) => folderOf(l.file) === fo).map((l) => `  [resurs] ${l.name.slice(0, 120)} | ${l.unit} | ${+l.qty.toFixed(3)}`);
    parts.push(`### ${fo || "smeta"}\n${[...works, ...res].join("\n")}`);
  }
  const text = parts.join("\n\n");
  return text.length > maxChars ? text.slice(0, maxChars) + "\n... (qisqartirildi)" : text;
}
