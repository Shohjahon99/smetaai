/**
 * DEMO dvigatel — Claude API kaliti bo'lmaganda ishlaydi.
 * Tavsifdan maydon/qavat/o'lchamlarni ajratib, odatiy nisbatlar bo'yicha taxminiy hajmlar tuzadi.
 * Natija past ishonch (0.35) bilan belgilanadi.
 */
import type { Draft, DraftItem, DraftVar, ProjectInput } from "./types";
import { NORMS } from "../catalog";
import { evalFormula, evalVars } from "../formula";

function parseNumbers(text: string) {
  const t = text.toLowerCase().replace(/,/g, ".");
  const floorsM = t.match(/(\d+)\s*(?:-?\s*)?(?:qavat|этаж|etaj)/);
  const dimsM = t.match(/(\d+(?:\.\d+)?)\s*[x×х\*]\s*(\d+(?:\.\d+)?)/);
  const areaM = t.match(/(\d+(?:\.\d+)?)\s*(?:m²|m2|кв|kv)/);
  const floors = floorsM ? Math.max(1, Math.min(25, parseInt(floorsM[1]))) : 1;
  let footprint: number | null = null;
  let area: number | null = null;
  if (dimsM) footprint = parseFloat(dimsM[1]) * parseFloat(dimsM[2]);
  if (areaM) area = parseFloat(areaM[1]);
  if (footprint && !area) area = footprint * floors;
  if (area && !footprint) footprint = area / floors;
  return {
    floors,
    area: area ?? 150,
    footprint: footprint ?? (area ?? 150) / floors,
    found: Boolean(dimsM || areaM),
  };
}

export function runDemo(input: ProjectInput, extraText: string): Draft {
  const parsed = parseNumbers(`${input.description}\n${extraText}`);
  const { floors } = parsed;
  const A = input.area ?? parsed.area;
  const Fp = input.area ? input.area / floors : parsed.footprint;
  const found = parsed.found || Boolean(input.area);
  const isRepair = input.workType === "CAPITAL_REPAIR" || input.workType === "CURRENT_REPAIR";
  const items: DraftItem[] = [];
  const src = found ? "tavsif" : "taxmin";
  // Hajmlar hisobi: asosiy o'lchamlar — foydalanuvchi o'zgartirsa barcha hajmlar qayta hisoblanadi
  const variables: DraftVar[] = [
    { name: "S_umum", value: String(Math.round(A * 100) / 100), unit: "m²", description: "Umumiy maydon", source: src },
    { name: "n_qavat", value: String(floors), unit: "dona", description: "Qavatlar soni", source: src },
    { name: "S_iz", value: "S_umum/n_qavat", unit: "m²", description: "Qurilish izi (1 qavat maydoni)", source: "hisob" },
    { name: "P_tashqi", value: "round(4*sqrt(S_iz)*1.1; 2)", unit: "m", description: "Tashqi perimetr (kvadratga yaqin reja × 1.1)", source: "taxmin" },
    { name: "H_qavat", value: "3", unit: "m", description: "Qavat balandligi", source: "taxmin" },
    { name: "S_devor", value: "P_tashqi*H_qavat*n_qavat", unit: "m²", description: "Tashqi devorlar maydoni (teshiklar bilan)", source: "hisob" },
    { name: "V_transheya", value: "P_tashqi*1.0*1.5", unit: "m³", description: "Poydevor transheyasi: perimetr × 1.0 × 1.5 m", source: "taxmin" },
  ];
  const values = evalVars(variables.map((v) => ({ name: v.name, expr: v.value })));

  const add = (code: string, formula: string, note: string) => {
    const n = NORMS.find((x) => x.code === code)!;
    items.push({
      section: n.section,
      name: n.name,
      unit: n.unit,
      quantity: evalFormula(formula, values).value,
      formula,
      normCode: code,
      estimatedUnitPrice: null,
      confidence: 0.35,
      source: "Tavsif (demo hisob)",
      note,
    });
  };

  if (isRepair) {
    add("D-01", "S_umum", "pol maydoni = umumiy maydon");
    add("D-02", "S_umum*2.5", "devor maydoni ≈ 2.5 × pol maydoni");
    add("D-04", "ceil(S_umum/15)", "har 15 m² ga 1 ta eshik/deraza");
    add("D-05", "S_umum*0.08", "≈ 0.08 t / m²");
    if (input.workType === "CAPITAL_REPAIR") {
      add("O-01", "S_umum*0.12", "derazalar ≈ 12% pol maydonidan");
      add("L-01", "S_umum", "elektr tarmog'i — umumiy maydon");
      add("S-01", "S_umum", "suv-kanalizatsiya — umumiy maydon");
      add("H-01", "S_umum", "isitish — umumiy maydon");
    }
  } else {
    add("E-01", "V_transheya", "transheya: perimetr × 1.0 m × 1.5 m");
    add("E-03", "V_transheya*0.4", "qayta ko'mish ≈ 40% qazilgan gruntdan");
    add("E-04", "V_transheya*0.6", "ortiqcha grunt ≈ 60%");
    add("F-01", "P_tashqi*0.8*0.1", "perimetr × 0.8 m × 0.1 m");
    add("F-02", "P_tashqi*0.5*1.2", "perimetr × 0.5 m × 1.2 m");
    add("F-05", "P_tashqi*1.2*2", "poydevor ikki yon tomoni");
    add("W-01", "S_devor*0.85*0.38", "devor maydoni × 0.85 (teshiklarsiz) × 0.38 m");
    add("K-03", "P_tashqi*n_qavat*0.38*0.3", "antiseysmik belbog' har qavatda 0.38 × 0.3 m");
    if (floors > 1) add("K-02", "S_iz*(n_qavat-1)*0.18", "qavatlararo yopma 18 sm");
    if (floors > 1) add("K-05", "(n_qavat-1)*2.5", "har qavatga ≈ 2.5 m³ zina");
    add("W-03", "S_umum*0.6", "ichki to'siqlar ≈ 0.6 × maydon");
    add("R-01", "S_iz*1.2", "tom maydoni ≈ 1.2 × qurilish izi");
    add("R-02", "S_iz*1.3", "qoplama ≈ 1.3 × qurilish izi");
    add("R-04", "P_tashqi", "perimetr bo'ylab");
    add("O-01", "S_umum*0.12", "derazalar ≈ 12% pol maydonidan");
    add("O-03", "ceil(S_umum/15)", "har 15 m² ga 1 ta ichki eshik");
    add("O-04", "1", "1 ta kirish eshigi");
    add("O-05", "S_umum*0.12/1.5*1.2", "deraza soni × 1.2 m");
    add("A-01", "S_devor*0.85", "fasad maydoni (teshiklarsiz)");
    add("A-04", "S_devor", "fasad maydoni");
    add("D-05", "S_umum*0.05", "qurilish chiqindisi ≈ 0.05 t / m²");
  }
  add("P-01", "S_umum", "styajka — umumiy maydon");
  add("P-02", "S_umum*0.3", "ho'l zonalar va koridor ≈ 30%");
  add("P-03", "S_umum*0.7", "xonalar ≈ 70%");
  add("I-01", "S_umum*2.6", "devorlar ≈ 2.6 × maydon");
  add("I-02", "S_umum*2.3", "bo'yaladigan devorlar");
  add("I-03", "S_umum*2.3", "bo'yaladigan devorlar");
  add("I-04", "S_umum*0.3", "ho'l zonalar devori");
  add("I-06", "S_umum", "ship — umumiy maydon");
  if (!isRepair) {
    add("L-01", "S_umum", "elektr tarmog'i — umumiy maydon");
    add("L-02", "ceil(S_umum/6)", "har 6 m² ga 1 ta chiroq");
    add("L-03", "n_qavat", "har qavatga 1 ta shchit");
    add("S-01", "S_umum", "suv-kanalizatsiya — umumiy maydon");
    add("S-02", "max(1; ceil(S_umum/60))", "har 60 m² ga 1 komplekt");
    add("H-01", "S_umum", "isitish — umumiy maydon");
    if (A <= 400) add("H-02", "1", "1 ta gaz qozon");
  }

  const assumptions: Draft["assumptions"] = [
    {
      text: "Bu smeta DEMO rejimida (AI'siz) tuzilgan: hajmlar odatiy nisbatlar bo'yicha taxmin qilingan. Aniq natija uchun ANTHROPIC_API_KEY ulang.",
      severity: "RISK",
    },
    {
      text: found
        ? `Tavsifdan olingan: umumiy maydon ≈ ${A.toFixed(0)} m², ${floors} qavat, qurilish izi ≈ ${Fp.toFixed(0)} m².`
        : "Tavsifda maydon yoki o'lcham topilmadi — standart 150 m², 1 qavat olindi.",
      severity: found ? "INFO" : "RISK",
    },
    { text: "Devor materiali pishiq g'isht, tom — yog'och sinch + metallocherepitsa deb olindi.", severity: "CHECK" },
    { text: "Me'yoriy baza narxlari DEMO (taxminiy) — rasmiy narxlar ulanmagan.", severity: "RISK" },
  ];

  return {
    summary: `${input.name}: ${A.toFixed(0)} m², ${floors} qavatli obyekt uchun taxminiy (demo) smeta. ${items.length} ta pozitsiya.`,
    variables,
    items,
    assumptions,
  };
}
