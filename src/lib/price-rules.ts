/**
 * Narx qoidasi — pudratchi xarajatlari va ish haqi stavkasi qaysi hujjat bo'yicha olinadi. Toza modul (client ham ishlatadi).
 *
 *  - "" (standart): ShNK 4.01.16-09 amaliyoti — pudratchining boshqa xarajatlari 17% (ekspertizadan o'tgan yig'ma smetalar).
 *  - VMQ583: Vazirlar Mahkamasining 21.10.2026 yildagi 583-son qarori, 2027-yil 1-yanvardan. Budjet tizimi hisobidan va
 *    davlat ulushi ≥50% korxonalar buyurtmasidagi qurilish, rekonstruksiya va ta'mirlash:
 *      boshqa xarajatlar 20% + rentabellik 7% = to'g'ridan-to'g'ri xarajatlarning 27%;
 *      qo'shimcha ishlab chiqarish xarajatlari 2,5% (tog'li, cho'l, borish qiyin hududlarda 5%);
 *      qurilish ishchisining 1 kishi-soati = MHTEMning 5% (ijtimoiy soliq bilan), respublika bo'yicha yagona.
 *  - VMQ583_NEW: faoliyati 1 yildan kam, balansi topshirilmagan pudratchi — 10% + 7%.
 *
 * ⚠ Raqamlar qaror sharhlaridan (norma.uz, buxgalter.uz, anhor.uz) olingan; asl matn (normativ/VMQ_583_...pdf) bilan
 * solishtirilishi kerak. Foiz bazasi — amaldagi amaliyot kabi uskunasiz qism + Cp (calc.ts).
 */

/** Mehnatga haq to'lashning eng kam miqdori, so'm/oy (2026) — o'zgarganda shu yerda yangilanadi */
export const MHTEM = 1_360_000;
export const MHTEM_DATE = "2026";
/** VMQ 583: 1 kishi-soat = MHTEM × 5% */
export const VMQ583_LABOR_RATE = MHTEM * 0.05;

export type PriceRule = "" | "VMQ583" | "VMQ583_NEW";

export interface PriceRuleDef {
  code: PriceRule;
  name: string;
  short: string;
  /** pudratchi xarajatlari (boshqa xarajatlar + rentabellik), % */
  contractorPct: number;
  overheadPct: number;
  profitPct: number;
  /** qo'shimcha ishlab chiqarish xarajatlari: oddiy / tog'li-cho'l hudud */
  prodPct: number;
  prodRemotePct: number;
  /** ish haqi stavkasi so'm/kishi-soat; null — narx bazasidagi stavka */
  laborRate: number | null;
  ref: string;
}

export const PRICE_RULES: PriceRuleDef[] = [
  {
    code: "",
    name: "Standart (ShNK 4.01.16-09 amaliyoti)",
    short: "ShNK 4.01.16-09",
    contractorPct: 17,
    overheadPct: 17,
    profitPct: 0,
    prodPct: 0,
    prodRemotePct: 0,
    laborRate: null,
    ref: "ShNK 4.01.16-09; ekspertizadan o'tgan yig'ma smetalar amaliyoti",
  },
  {
    code: "VMQ583",
    name: "Davlat obyekti, 2027-yildan (VMQ 583)",
    short: "VMQ 583",
    contractorPct: 27,
    overheadPct: 20,
    profitPct: 7,
    prodPct: 2.5,
    prodRemotePct: 5,
    laborRate: VMQ583_LABOR_RATE,
    ref: "VMQ 21.10.2026 yildagi 583-son qarori",
  },
  {
    code: "VMQ583_NEW",
    name: "Davlat obyekti, yangi pudratchi (1 yildan kam, VMQ 583)",
    short: "VMQ 583 (yangi pudratchi)",
    contractorPct: 17,
    overheadPct: 10,
    profitPct: 7,
    prodPct: 2.5,
    prodRemotePct: 5,
    laborRate: VMQ583_LABOR_RATE,
    ref: "VMQ 21.10.2026 yildagi 583-son qarori",
  },
];

export const priceRuleOf = (code: string | null | undefined) => PRICE_RULES.find((r) => r.code === (code ?? "")) ?? PRICE_RULES[0];
