import ExcelJS from "exceljs";
import { getSession } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { REGIONS, labelOf } from "@/lib/catalog";
import { CATEGORY_LABEL, SEVERITY_LABEL, type AuditStats, type Finding } from "@/lib/audit";

export const runtime = "nodejs";

export async function GET(_req: Request, { params }: { params: { id: string } }) {
  const user = await getSession();
  if (!user) return new Response("Avtorizatsiya kerak", { status: 401 });
  const a = await prisma.audit.findFirst({ where: { id: params.id, ownerId: user.id } });
  if (!a) return new Response("Topilmadi", { status: 404 });
  const stats = JSON.parse(a.stats) as AuditStats;
  const findings = JSON.parse(a.findings) as Finding[];

  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet("Audit");
  ws.columns = [{ width: 5 }, { width: 12 }, { width: 26 }, { width: 50 }, { width: 80 }, { width: 18 }, { width: 40 }];
  ws.addRow([`Smeta auditi: ${a.name}`]).font = { bold: true, size: 14 };
  ws.addRow([`${labelOf(REGIONS, a.region)}, narxlar ${a.priceDate}. Tuzildi: ${a.createdAt.toLocaleString("ru-RU")} (Smeta AI)`]);
  ws.addRow([`To'g'ridan-to'g'ri xarajatlar: ${Math.round(stats.totals.all).toLocaleString("ru-RU")} so'm. Oshirilgan deb topilgan: ${Math.round(stats.overpriced).toLocaleString("ru-RU")} so'm. Xato ${stats.counts.ERROR}, diqqat ${stats.counts.WARN}, ma'lumot ${stats.counts.INFO}.`]);
  ws.addRow([]);
  const head = ws.addRow(["№", "Daraja", "Tekshiruv", "Topilma", "Izoh", "Ta'sir, so'm", "Fayl / bo'lim"]);
  head.font = { bold: true };
  head.eachCell((c) => { c.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFE2E8F0" } }; c.border = { bottom: { style: "thin" } }; });
  const order = ["ERROR", "WARN", "INFO"];
  findings
    .sort((x, y) => order.indexOf(x.severity) - order.indexOf(y.severity) || Math.abs(y.impact ?? 0) - Math.abs(x.impact ?? 0))
    .forEach((f, i) => {
      const r = ws.addRow([i + 1, SEVERITY_LABEL[f.severity], CATEGORY_LABEL[f.category], f.title, f.detail, f.impact != null ? Math.round(f.impact) : null, f.file ?? ""]);
      r.alignment = { vertical: "top", wrapText: true };
      r.getCell(6).numFmt = "#,##0";
      if (f.severity === "ERROR") r.getCell(2).font = { bold: true, color: { argb: "FFDC2626" } };
      else if (f.severity === "WARN") r.getCell(2).font = { bold: true, color: { argb: "FFD97706" } };
    });
  ws.addRow([]);
  ws.addRow(["Audit avtomatik tekshiruv; topilmalar smetachi tomonidan ko'rib chiqilishi kerak."]).font = { italic: true, color: { argb: "FF64748B" } };

  const buf = await wb.xlsx.writeBuffer();
  const safe = a.name.replace(/[^\p{L}\p{N} _-]/gu, "").trim().slice(0, 60) || "audit";
  return new Response(new Uint8Array(buf as ArrayBuffer), {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="audit.xlsx"; filename*=UTF-8''${encodeURIComponent(`Audit ${safe}.xlsx`)}`,
    },
  });
}
