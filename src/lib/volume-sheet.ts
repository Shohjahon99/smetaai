import "server-only";
import type ExcelJS from "exceljs";
import type { EstimateItem, EstimateVar } from "@prisma/client";
import { SECTIONS } from "./catalog";
import { evalFormula, evalVars, expand, parse, plainNumber, pretty, toExcel } from "./formula";

export const VOLUME_SHEET = "Hajmlar hisobi";

const HEAD_FILL: ExcelJS.Fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF0B3D6B" } };
const WARN_FILL: ExcelJS.Fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFFFF3CD" } };
const SEC_FILL: ExcelJS.Fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFD6E6F4" } };

/**
 * "Hajmlar hisobi vedomosti" varag'i. Asosiy o'lchamlar — kataklar, pozitsiyalar hajmi — shu kataklarga
 * havola qiluvchi haqiqiy Excel formulalari (ekspert o'lchamni o'zgartirsa hammasi qayta hisoblanadi).
 * Qaytaradi: pozitsiya id → hajm katagi manzili (smeta varag'idan havola qilish uchun).
 */
export function addVolumeSheet(
  ws: ExcelJS.Worksheet,
  opts: { title: string; items: EstimateItem[]; vars: EstimateVar[] },
): Map<string, string> {
  const { items, vars } = opts;
  ws.columns = [
    { width: 6 }, { width: 14 }, { width: 48 }, { width: 9 }, { width: 34 }, { width: 40 }, { width: 13 }, { width: 28 },
  ];
  ws.mergeCells("A1:H1");
  ws.getCell("A1").value = "HAJMLAR HISOBI VEDOMOSTI";
  ws.getCell("A1").font = { bold: true, size: 14 };
  ws.getCell("A1").alignment = { horizontal: "center" };
  ws.mergeCells("A2:H2");
  ws.getCell("A2").value = opts.title;

  const values = evalVars(vars);
  const ref = new Map<string, string>();

  // 1. Asosiy o'lchamlar
  let r = 4;
  ws.mergeCells(`A${r}:H${r}`);
  ws.getCell(`A${r}`).value = "1. Asosiy o'lchamlar (chizmalardan)";
  ws.getCell(`A${r}`).font = { bold: true };
  r++;
  const vh = ws.getRow(r);
  vh.values = ["№", "Belgi", "Tavsif", "Birlik", "Ifoda", "Manba (chizma)", "Qiymat", ""];
  vh.font = { bold: true, color: { argb: "FFFFFFFF" } };
  vh.eachCell((c) => (c.fill = HEAD_FILL));
  r++;
  const firstVarRow = r;
  vars.forEach((v, i) => ref.set(v.name, `$G$${firstVarRow + i}`));
  vars.forEach((v, i) => {
    const row = ws.getRow(r);
    const res = values.get(v.name);
    row.values = [i + 1, v.name, v.description, v.unit];
    row.getCell(6).value = v.source;
    const num = plainNumber(v.expr);
    if (num !== null) {
      row.getCell(5).value = "—";
      row.getCell(7).value = num;
    } else if (res?.node && res.value != null) {
      row.getCell(5).value = pretty(res.node);
      row.getCell(7).value = { formula: toExcel(res.node, (n) => ref.get(n) ?? "0"), result: res.value };
    } else {
      row.getCell(5).value = `${v.expr} — XATO: ${res?.error ?? ""}`;
      row.getCell(7).value = 0;
      row.getCell(5).fill = WARN_FILL;
    }
    if (/taxmin/i.test(v.source)) row.getCell(6).fill = WARN_FILL;
    row.getCell(7).numFmt = "#,##0.000";
    row.getCell(2).font = { bold: true };
    r++;
  });
  if (!vars.length) {
    ws.getCell(`C${r}`).value = "O'lchamlar kiritilmagan";
    r++;
  }

  // 2. Ishlar hajmlari
  r++;
  ws.mergeCells(`A${r}:H${r}`);
  ws.getCell(`A${r}`).value = "2. Ishlar hajmlari";
  ws.getCell(`A${r}`).font = { bold: true };
  r++;
  const ih = ws.getRow(r);
  ih.values = ["№", "Kod", "Ishlar nomi", "Birlik", "Hisob formulasi", "Ochiq ko'rinish", "Hajm", "Manba / izoh"];
  ih.font = { bold: true, color: { argb: "FFFFFFFF" } };
  ih.alignment = { wrapText: true, vertical: "middle" };
  ih.eachCell((c) => (c.fill = HEAD_FILL));
  r++;

  const qtyRef = new Map<string, string>();
  let n = 1;
  for (const s of SECTIONS) {
    const list = items.filter((i) => i.section === s.code).sort((a, b) => a.order - b.order);
    if (!list.length) continue;
    ws.mergeCells(`A${r}:H${r}`);
    ws.getCell(`A${r}`).value = s.name;
    ws.getCell(`A${r}`).font = { bold: true };
    ws.getCell(`A${r}`).fill = SEC_FILL;
    r++;
    for (const it of list) {
      const row = ws.getRow(r);
      row.values = [n++, it.normCode ?? "—", it.name, it.unit];
      row.getCell(8).value = [it.source, it.note].filter(Boolean).join(" · ").slice(0, 300);
      let ok = false;
      if (it.formula) {
        try {
          const { node, value } = evalFormula(it.formula, values);
          row.getCell(5).value = pretty(node);
          row.getCell(6).value = expand(node, (x) => values.get(x)!.value!);
          row.getCell(7).value = { formula: toExcel(node, (x) => ref.get(x)!), result: value };
          ok = true;
        } catch (e) {
          row.getCell(5).value = `${it.formula} — XATO: ${e instanceof Error ? e.message : ""}`;
        }
      }
      if (!ok) {
        if (!it.formula) row.getCell(5).value = "— (hajm asosi kiritilmagan)";
        row.getCell(7).value = it.quantity;
        row.getCell(5).fill = WARN_FILL;
      }
      row.getCell(7).numFmt = "#,##0.000";
      row.getCell(7).font = { bold: true };
      for (const c of [3, 5, 6, 8]) row.getCell(c).alignment = { wrapText: true, vertical: "top" };
      qtyRef.set(it.id, `'${VOLUME_SHEET}'!$G$${r}`);
      r++;
    }
  }
  r++;
  ws.mergeCells(`A${r}:H${r}`);
  ws.getCell(`A${r}`).value = "Sariq — hajm asosi yo'q yoki o'lcham taxminiy: ekspertizaga topshirishdan oldin chizma bo'yicha tekshiring.";
  ws.getCell(`A${r}`).font = { italic: true, color: { argb: "FF8A6D00" } };
  ws.pageSetup = { orientation: "landscape", fitToPage: true, fitToWidth: 1, fitToHeight: 0 };
  return qtyRef;
}
