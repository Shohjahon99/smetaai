/**
 * Hisoblash yadrosi — DETERMINISTIK kod. AI hech qachon arifmetika qilmaydi (TZ 6.1, 3-tamoyil).
 * Resurs usuli: har bir pozitsiya = hajm × (ish haqi + mashina + material) birlik narxlari.
 *
 * Yig'ma smeta tuzilishi O'zbekistondagi amaldagi amaliyot bo'yicha (ekspertizadan o'tgan
 * "Kayta ishlash sexi, Angor" yig'ma smetasi bilan solishtirib tekshirilgan, scripts/check-calc.ts):
 *   1. Materiallar + 5% transport, kabel mahsulotlari + 1.5%, uskunalar + 2%
 *   2. To'g'ridan-to'g'ri xarajatlar = ish haqi + mashina + materiallar + kabel + uskuna (transport bilan)
 *   2a. Cp — vaqtinchalik bino (ShNK 4.09.06) va qishki xarajat (ShNK 4.07.01-19): uskunasiz qismdan % (overheads.ts)
 *   3. Pudratchining boshqa xarajatlari (17%) — uskunasiz qism + Cp dan (ShNK 4.01.16-09: Pp=(Cm+Czp+Cem+Cp)×U)
 *   3a. Qo'shimcha ishlab chiqarish xarajatlari (VMQ 583: 2,5% / 5%) — shu bazadan; standart qoidada 0 (price-rules.ts)
 *   4. Sug'urta (0.32%) — (to'g'ridan-to'g'ri + pudratchi) dan
 *   5. Buyurtmachi xarajatlari (asos bilan, odatda 0%), kutilmagan xarajatlar (ixtiyoriy)
 *   6. QQS 12%
 *
 * Ish sharoiti koeffitsiyentlari (SRN 4.02.00-25, conditions.ts) faqat ish haqi va mashina xarajatlariga
 * qo'llanadi: birlik narxlari bazadagi (koeffitsiyentsiz) qoladi, jami = hajm × (ish haqi×Km + mashina×Kmash + material×Kmat).
 */
import { itemCoefs, type CondCtx, type CondItem } from "./conditions";

/** WORK — oddiy ish (ish haqi/mashina/material), CABLE — kabel-o'tkazgich mahsuloti, EQUIPMENT — uskuna. */
export type ItemKind = "WORK" | "CABLE" | "EQUIPMENT";
export const ITEM_KINDS: { code: ItemKind; name: string }[] = [
  { code: "WORK", name: "Ish / material" },
  { code: "CABLE", name: "Kabel mahsuloti" },
  { code: "EQUIPMENT", name: "Uskuna" },
];

export interface CalcItem extends CondItem {
  section: string;
  kind?: string;
  quantity: number;
  laborUnit: number;
  machineUnit: number;
  materialUnit: number;
}

export interface Rates {
  transportMatPct: number;
  transportCablePct: number;
  transportEquipPct: number;
  contractorPct: number;
  insurancePct: number;
  customerPct: number;
  contingencyPct: number;
  vatPct: number;
  /** qo'shimcha ishlab chiqarish xarajatlari (VMQ 583) */
  prodPct?: number;
}

export const DEFAULT_RATES: Rates = {
  transportMatPct: 5,
  transportCablePct: 1.5,
  transportEquipPct: 2,
  contractorPct: 17,
  insurancePct: 0.32,
  customerPct: 0,
  contingencyPct: 0,
  vatPct: 12,
  prodPct: 0,
};

export const RATE_FIELDS: { key: keyof Rates; label: string }[] = [
  { key: "transportMatPct", label: "Transport: materiallar %" },
  { key: "transportCablePct", label: "Transport: kabel %" },
  { key: "transportEquipPct", label: "Transport: uskuna %" },
  { key: "contractorPct", label: "Pudratchi xarajatlari %" },
  { key: "prodPct", label: "Qo'shimcha ishlab chiqarish %" },
  { key: "insurancePct", label: "Sug'urta %" },
  { key: "customerPct", label: "Buyurtmachi xarajatlari %" },
  { key: "contingencyPct", label: "Kutilmagan xarajatlar %" },
  { key: "vatPct", label: "QQS %" },
];

/**
 * Tender zararsizlik chegarasi uchun pudratchi foizi: 17% ning ichida pudratchining foydasi va
 * ustama xarajatlari bor. Haqiqiy xarajat qismi kompaniyaga qarab ~6-10% — 8% deb olindi.
 * ⚠ Har bir kompaniya o'z ko'rsatkichini kiritishi kerak (keyingi bosqich).
 */
export const BREAKEVEN_CONTRACTOR_PCT = 8;

/** Pozitsiyaning koeffitsiyentlar qo'llangan 1 birlik narxlari */
export function effUnits(i: CalcItem, ctx?: CondCtx | null) {
  const k = itemCoefs(i, ctx);
  return {
    labor: i.laborUnit * k.kLabor * (ctx?.laborK || 1),
    machine: i.machineUnit * k.kMachine,
    material: i.materialUnit * k.kMaterial,
    k,
  };
}

export const lineTotal = (i: CalcItem, ctx?: CondCtx | null) => {
  const u = effUnits(i, ctx);
  return i.quantity * (u.labor + u.machine + u.material);
};

const pct = (v: number, p: number) => (v * p) / 100;

/** Cp samarali foizlari (Estimate.cpTempPct / cpWinterPct — overheads.resolveCp natijasi) */
export interface CpRates { cpTempPct?: number | null; cpWinterPct?: number | null }

export function computeTotals(items: CalcItem[], r: Rates & CondCtx & CpRates) {
  let labor = 0, machine = 0, material = 0, cable = 0, equipment = 0;
  const bySection: Record<string, number> = {};
  for (const i of items) {
    const u = effUnits(i, r);
    labor += i.quantity * u.labor;
    machine += i.quantity * u.machine;
    const m = i.quantity * u.material;
    if (i.kind === "CABLE") cable += m;
    else if (i.kind === "EQUIPMENT") equipment += m;
    else material += m;
    bySection[i.section] = (bySection[i.section] ?? 0) + i.quantity * (u.labor + u.machine + u.material);
  }
  const transportMat = pct(material, r.transportMatPct);
  const transportCable = pct(cable, r.transportCablePct);
  const transportEquip = pct(equipment, r.transportEquipPct);
  const transport = transportMat + transportCable + transportEquip;

  const equipmentFull = equipment + transportEquip;
  const construction = labor + machine + material + transportMat + cable + transportCable; // uskunasiz
  const direct = construction + equipmentFull;

  const tempBuild = pct(construction, r.cpTempPct ?? 0);
  const winter = pct(construction, r.cpWinterPct ?? 0);
  const cp = tempBuild + winter;

  const contractor = pct(construction + cp, r.contractorPct);
  const prod = pct(construction + cp, r.prodPct ?? 0);
  const insurance = pct(direct + cp + contractor + prod, r.insurancePct);
  const customer = pct(direct + cp + contractor + prod + insurance, r.customerPct);
  const contingency = pct(direct + cp + contractor + prod + insurance + customer, r.contingencyPct);
  const beforeVat = direct + cp + contractor + prod + insurance + customer + contingency;
  const vat = pct(beforeVat, r.vatPct);
  const total = beforeVat + vat;
  return {
    labor, machine, material, cable, equipment,
    transportMat, transportCable, transportEquip, transport,
    construction, direct, tempBuild, winter, cp, contractor, prod, insurance, customer, contingency, beforeVat, vat, total, bySection,
  };
}

export type Totals = ReturnType<typeof computeTotals>;

/**
 * Tender narx strategiyasi (Broker, B-04).
 * minimum — pudratchi xarajatlari kompaniya ko'rsatkichiga (yo'q bo'lsa BREAKEVEN_CONTRACTOR_PCT) tushirilgan (foydasiz) holat; bundan pastga tushish zarar.
 */
export function tenderStrategy(items: CalcItem[], r: Rates & CondCtx & CpRates, discountPct: number, breakevenPct: number = BREAKEVEN_CONTRACTOR_PCT) {
  const t = computeTotals(items, r);
  // breakevenPct — kompaniyaning haqiqiy ustama xarajatlari (sozlamalarda), kiritilmagan bo'lsa 8% taxmin
  const floor = computeTotals(items, { ...r, contractorPct: Math.min(r.contractorPct, breakevenPct) });
  const bid = t.total * (1 - discountPct / 100);
  const minimum = floor.total;
  const margin = bid - minimum;
  const maxSafeDiscountPct = t.total > 0 ? Math.max(0, (1 - minimum / t.total) * 100) : 0;
  return { bid, minimum, margin, maxSafeDiscountPct, safe: bid >= minimum };
}
