import "server-only";
import { prisma } from "./db";
import { baseUnitPrice } from "./units";
import { parseCompanions } from "./ersn";

/**
 * Narxlar kitobi: kod (ERSN "Е....", DEMO "W-01", resurs "R0001") → 1 birlik narxi loyiha hududi uchun.
 * Narxlar qaysi hudud uchun yozilgan bo'lsa (priceRegion), hudud koeffitsiyenti NISBIY qo'llanadi:
 * Surxondaryo narxi Surxondaryo loyihasida o'zgarmaydi, Toshkentda esa koef(TAS)/koef(SUR) ga ko'paytiriladi.
 */
export interface PricedLine {
  code: string;
  section: string | null; // resurslar uchun null — AI/foydalanuvchi bo'limi qoladi
  name: string;
  unit: string;
  kind: "WORK" | "CABLE" | "EQUIPMENT";
  laborUnit: number;
  machineUnit: number;
  materialUnit: number;
  base: string; // narx bazasi tavsifi
}

export async function loadPriceBook(projectRegion: string) {
  const [norms, resources, regions] = await Promise.all([
    prisma.normItem.findMany(),
    prisma.resourcePrice.findMany({ orderBy: { priceDate: "desc" } }),
    prisma.region.findMany(),
  ]);
  const coef = new Map(regions.map((r) => [r.code, r.coef]));
  const target = coef.get(projectRegion) ?? 1;
  const factor = (from: string) => target / (coef.get(from) ?? 1);

  const normByCode = new Map(norms.map((n) => [n.code, n]));
  const resByCode = new Map(resources.map((r) => [r.code, r]));

  function price(rawCode: string | null | undefined): PricedLine | null {
    if (!rawCode) return null;
    const code = rawCode.trim().replace(/^E/, "Е"); // lotin E → kirill Е
    const n = normByCode.get(code);
    if (n) {
      const f = factor(n.priceRegion);
      return {
        code: n.code,
        section: n.section,
        name: n.name,
        unit: n.unit,
        kind: "WORK",
        laborUnit: n.laborUnit * f,
        machineUnit: n.machineUnit * f,
        materialUnit: n.materialUnit * f,
        base:
          n.source === "ERSN"
            ? `ERSN, joriy narxlar ${n.priceRegion} ${n.priceDate}`
            : n.source === "SRN"
              ? `SRN resurs normalari (tmsiti.uz), narxlar ${n.priceRegion} ${n.priceDate}${n.complete ? "" : " + AI taxmini"}`
              : `DEMO yiriklashtirilgan ${n.priceDate}`,
      };
    }
    const r = resByCode.get(code.toUpperCase());
    if (r) {
      const f = factor(r.region);
      const bu = baseUnitPrice(r.unit, r.price * f); // "1000М" → 1 m narxi
      const kind = r.kind === "CABLE" ? "CABLE" : r.kind === "EQUIPMENT" ? "EQUIPMENT" : "WORK";
      return {
        code: r.code,
        section: null,
        name: r.name,
        unit: bu.unit,
        kind,
        laborUnit: r.kind === "LABOR" ? bu.price : 0,
        machineUnit: r.kind === "MACHINE" ? bu.price : 0,
        materialUnit: ["MATERIAL", "CABLE", "EQUIPMENT"].includes(r.kind) ? bu.price : 0,
        base: r.source === "mkinfo.uz" ? `Milliy klassifikator katalogi (mkinfo.uz) ${r.priceDate}` : `Resurs narxlari ${r.region} ${r.priceDate}`,
      };
    }
    return null;
  }

  const resByKey = new Map<string, (typeof resources)[number]>();
  for (const r of resources) if (!resByKey.has(r.nameKey)) resByKey.set(r.nameKey, r); // eng yangi sana birinchi

  /** ERSN me'yorining hisobga olinmagan materiallari, bazadagi resurs kodi bilan (narxi yo'q bo'lsa resCode = null). */
  function companions(code: string) {
    const n = normByCode.get(code);
    if (!n) return [];
    return parseCompanions(n.companions).map((c) => ({ ...c, resCode: resByKey.get(c.key)?.code ?? null }));
  }

  return { price, companions, targetCoef: target };
}

/** Qo'lda qo'shish ro'yxati uchun: me'yorlar + loyiha resurslari (SRN — 11 ming, ro'yxatga sig'maydi: kod bilan qo'shiladi). */
export async function catalogOptions() {
  const [norms, resources] = await Promise.all([
    prisma.normItem.findMany({ where: { source: { not: "SRN" } }, orderBy: [{ source: "desc" }, { code: "asc" }], select: { code: true, name: true, unit: true } }),
    prisma.resourcePrice.findMany({ where: { project: true }, orderBy: { name: "asc" }, select: { code: true, name: true, unit: true } }),
  ]);
  return [...norms, ...resources.map((r) => ({ ...r, unit: baseUnitPrice(r.unit, 0).unit }))];
}
