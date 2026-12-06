import "server-only";
import ExcelJS from "exceljs";
import { SECTIONS, labelOf, OBJECT_TYPES, WORK_TYPES } from "./catalog";
import { computeTotals, lineTotal } from "./calc";
import type { Estimate, EstimateItem, EstimateVar, Assumption, Project } from "@prisma/client";
import { addVolumeSheet, VOLUME_SHEET } from "./volume-sheet";
import { conditionOf, itemCoefs, splitCodes } from "./conditions";
import { resolveCp } from "./overheads";
import { reviewLine } from "./review";

const KIND_XLS: Record<string, string> = { WORK: "ish", CABLE: "kabel", EQUIPMENT: "uskuna" };

type Full = Estimate & { items: EstimateItem[]; assumptions: Assumption[]; project: Project; vars: EstimateVar[] };

const MONEY = '#,##0';

/** Smeta → .xlsx (formulalar bilan, tahrirlanadigan). */
export async function estimateToXlsx(e: Full, regionName: string, watermark = false): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  wb.creator = "Smeta AI";
  const ws = wb.addWorksheet("Smeta", { pageSetup: { orientation: "landscape", fitToPage: true, fitToWidth: 1, fitToHeight: 0 } });

  // Hajmlar hisobi — 2-varaq; smetadagi hajm kataklari unga havola qiladi
  const vs = wb.addWorksheet(VOLUME_SHEET);
  const qtyRef = addVolumeSheet(vs, { title: `Obyekt: ${e.project.name} · Versiya ${e.version}`, items: e.items, vars: e.vars });

  ws.columns = [
    { key: "n", width: 6 },
    { key: "code", width: 9 },
    { key: "name", width: 52 },
    { key: "unit", width: 9 },
    { key: "qty", width: 11 },
    { key: "labor", width: 14 },
    { key: "machine", width: 14 },
    { key: "material", width: 14 },
    { key: "unitTotal", width: 15 },
    { key: "total", width: 18 },
    { key: "kind", width: 9 },
    { key: "kL", width: 8 },
    { key: "kM", width: 8 },
    { key: "kMat", width: 8 },
    { key: "kNote", width: 40 },
  ];

  const title = (e.project.mode === "PRO" ? "LOKAL SMETA" : "TAXMINIY (YIRIKLASHTIRILGAN) SMETA") + (watermark ? " — SINOV NUSXASI (Smeta AI bepul tarif)" : "");
  ws.mergeCells("A1:J1");
  ws.getCell("A1").value = title;
  ws.getCell("A1").font = { bold: true, size: 14 };
  ws.getCell("A1").alignment = { horizontal: "center" };
  const meta = [
    `Obyekt: ${e.project.name}`,
    `Turi: ${labelOf(OBJECT_TYPES, e.project.objectType)} · ${labelOf(WORK_TYPES, e.project.workType)} · Hudud: ${regionName} (koef. ${e.regionCoef})`,
    `Narxlar: ${e.priceBase || "—"} · Versiya ${e.version} · ${e.engine === "DEMO" ? "DEMO hisob" : "AI yordamida tayyorlangan"}${e.reviewStatus === "APPROVED" || e.reviewStatus === "SELF" ? "" : " — mutaxassis tekshiruvi talab qilinadi"}`,
  ];
  const conds = [conditionOf(e.condMain), ...splitCodes(e.condExtra).map(conditionOf)].filter((c) => !!c);
  if (conds.length)
    meta[2] += ` · Sharoit koef. (SRN 4.02.00-25, ${conds[0]!.set === "NEW" ? "3" : "5"}-ilova): ${conds.map((c) => `${c!.ref}-b. ×${c!.k}`).join(", ")}${e.condReason ? ` — asos: ${e.condReason}` : ""}`;
  const cp = resolveCp(e.project, e);
  if (cp.tempText || cp.winterText)
    meta[1] += ` · Cp: ${[cp.tempText && `vaqtinchalik bino — ${cp.tempText}`, cp.winterText && `qishki — ${cp.winterText}`].filter(Boolean).join("; ")}`;
  meta.push(reviewLine(e));
  meta.forEach((m, i) => {
    ws.mergeCells(`A${i + 2}:J${i + 2}`);
    ws.getCell(`A${i + 2}`).value = m;
  });
  ws.getCell("A5").font = { bold: true, color: { argb: e.reviewStatus === "APPROVED" || e.reviewStatus === "SELF" ? "FF15803D" : "FFB91C1C" } };

  const header = ws.getRow(6);
  header.values = ["№", "Kod", "Ishlar nomi", "Birlik", "Hajm", "Ish haqi, so'm/birl.", "Mashina, so'm/birl.", "Material / uskuna, so'm/birl.", "1 birlik narxi (K bilan)", "Jami, so'm", "Turi", "K ish haqi", "K mashina", "K material", "Koeffitsiyent asosi"];
  header.font = { bold: true, color: { argb: "FFFFFFFF" } };
  header.alignment = { wrapText: true, vertical: "middle", horizontal: "center" };
  header.height = 32;
  header.eachCell((c) => (c.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF0B3D6B" } }));

  const firstItemRow = 7;
  let r = 7;
  let n = 1;
  const lk = e.laborK || 1; // ish haqi stavkasi (VMQ 583) — narx o'zgarishi, koeffitsiyent emas
  for (const s of SECTIONS) {
    const rows = e.items.filter((i) => i.section === s.code).sort((a, b) => a.order - b.order);
    if (!rows.length) continue;
    ws.mergeCells(`A${r}:J${r}`);
    ws.getCell(`A${r}`).value = s.name;
    ws.getCell(`A${r}`).font = { bold: true };
    ws.getCell(`A${r}`).fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFD6E6F4" } };
    r++;
    const first = r;
    for (const it of rows) {
      const row = ws.getRow(r);
      row.values = [n++, it.normCode ?? "—", it.name, it.unit, it.quantity, it.laborUnit * lk, it.machineUnit, it.materialUnit];
      const q = qtyRef.get(it.id);
      if (q) row.getCell(5).value = { formula: q, result: it.quantity };
      row.getCell(11).value = KIND_XLS[it.kind] ?? "ish";
      const k = itemCoefs(it, e);
      row.getCell(12).value = k.kLabor;
      row.getCell(13).value = k.kMachine;
      row.getCell(14).value = k.kMaterial;
      row.getCell(15).value = [...k.parts, ...k.skipped].join("; ");
      row.getCell(15).alignment = { wrapText: true };
      row.getCell(9).value = {
        formula: `F${r}*L${r}+G${r}*M${r}+H${r}*N${r}`,
        result: it.laborUnit * lk * k.kLabor + it.machineUnit * k.kMachine + it.materialUnit * k.kMaterial,
      };
      row.getCell(10).value = { formula: `E${r}*I${r}`, result: lineTotal(it, e) };
      if (it.confidence < 0.5) row.getCell(3).fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFFFF3CD" } };
      row.getCell(3).alignment = { wrapText: true };
      r++;
    }
    const sumRow = ws.getRow(r);
    sumRow.getCell(3).value = `Jami: ${s.name}`;
    const subtotal = rows.reduce((a, b) => a + lineTotal(b, e), 0);
    sumRow.getCell(10).value = { formula: `SUM(J${first}:J${r - 1})`, result: subtotal };
    sumRow.font = { bold: true };
    r += 2;
  }

  // Yig'ma smeta (calc.ts bilan bir xil formulalar; "Turi" ustuni bo'yicha)
  const t = computeTotals(e.items, e);
  const last = r - 2;
  const rng = (c: string) => `${c}${firstItemRow}:${c}${last}`;
  const byKind = (k: string) => `SUMPRODUCT((${rng("K")}="${k}")*${rng("E")}*${rng("H")}*${rng("N")})`;
  const R0 = r;
  const J = (i: number) => `J${R0 + i}`;
  const lines: [string, string, number][] = [
    ["Ish haqi", `SUMPRODUCT(${rng("E")},${rng("F")},${rng("L")})`, t.labor],
    ["Mashina-mexanizmlar", `SUMPRODUCT(${rng("E")},${rng("G")},${rng("M")})`, t.machine],
    ["Materiallar", byKind("ish"), t.material],
    [`Transport xarajatlari — materiallar (${e.transportMatPct}%)`, `${J(2)}*${e.transportMatPct}/100`, t.transportMat],
    ["Kabel-o'tkazgich mahsulotlari", byKind("kabel"), t.cable],
    [`Transport xarajatlari — kabel (${e.transportCablePct}%)`, `${J(4)}*${e.transportCablePct}/100`, t.transportCable],
    ["Uskunalar", byKind("uskuna"), t.equipment],
    [`Transport xarajatlari — uskuna (${e.transportEquipPct}%)`, `${J(6)}*${e.transportEquipPct}/100`, t.transportEquip],
    ["TO'G'RIDAN-TO'G'RI XARAJATLAR", `SUM(${J(0)}:${J(7)})`, t.direct],
    [`Vaqtinchalik bino va inshootlar (${e.cpTempPct}%, uskunasiz; ShNK 4.09.06)`, `(${J(8)}-${J(6)}-${J(7)})*${e.cpTempPct}/100`, t.tempBuild],
    [`Qishki qo'shimcha xarajatlar (${e.cpWinterPct}%, uskunasiz; ShNK 4.07.01-19)`, `(${J(8)}-${J(6)}-${J(7)})*${e.cpWinterPct}/100`, t.winter],
    [`Pudratchining boshqa xarajatlari (${e.contractorPct}%, uskunasiz + Cp)`, `(${J(8)}-${J(6)}-${J(7)}+${J(9)}+${J(10)})*${e.contractorPct}/100`, t.contractor],
    [`Qo'shimcha ishlab chiqarish xarajatlari (${e.prodPct}%, uskunasiz + Cp; VMQ 583)`, `(${J(8)}-${J(6)}-${J(7)}+${J(9)}+${J(10)})*${e.prodPct}/100`, t.prod],
    [`Qurilishni sug'urtalash (${e.insurancePct}%)`, `SUM(${J(8)}:${J(12)})*${e.insurancePct}/100`, t.insurance],
    [`Buyurtmachi xarajatlari (${e.customerPct}%)`, `SUM(${J(8)}:${J(13)})*${e.customerPct}/100`, t.customer],
    [`Kutilmagan xarajatlar (${e.contingencyPct}%)`, `SUM(${J(8)}:${J(14)})*${e.contingencyPct}/100`, t.contingency],
    ["QQSSIZ JAMI", `SUM(${J(8)}:${J(15)})`, t.beforeVat],
    [`QQS (${e.vatPct}%)`, `${J(16)}*${e.vatPct}/100`, t.vat],
    ["SMETA BO'YICHA JAMI (QQS bilan)", `${J(16)}+${J(17)}`, t.total],
  ];
  const strong = new Set([8, 16, 18]);
  lines.forEach(([label, formula, result], i) => {
    const row = ws.getRow(r);
    ws.mergeCells(`A${r}:I${r}`);
    row.getCell(1).value = label;
    row.getCell(1).alignment = { horizontal: "right" };
    row.getCell(10).value = { formula, result };
    if (strong.has(i)) row.font = { bold: true };
    r++;
  });
  ws.getRow(r - 1).font = { bold: true, size: 12 };

  for (let i = 7; i < r; i++) {
    for (const c of [6, 7, 8, 9, 10]) ws.getRow(i).getCell(c).numFmt = MONEY;
    ws.getRow(i).getCell(5).numFmt = "#,##0.00";
  }

  // Farazlar varag'i
  const as = wb.addWorksheet("AI farazlari");
  as.columns = [{ header: "Daraja", key: "s", width: 12 }, { header: "Faraz / tekshirish kerak", key: "t", width: 120 }];
  as.getRow(1).font = { bold: true };
  for (const a of e.assumptions) as.addRow({ s: a.severity, t: a.text });

  return Buffer.from(await wb.xlsx.writeBuffer());
}
