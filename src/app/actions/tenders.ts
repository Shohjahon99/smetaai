"use server";
import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/db";
import { requireAdmin } from "@/lib/admin";
import { parseTenderFile, type TenderRow } from "@/lib/tender-import";

export interface TenderImportReport {
  error?: string;
  created?: number;
  updated?: number;
  errors?: string[];
  columns?: string[];
}

async function upsert(rows: TenderRow[], source: string) {
  let created = 0, updated = 0;
  for (const r of rows) {
    const data = { ...r, source };
    if (r.lotNumber) {
      const ex = await prisma.tenderResult.findUnique({ where: { lotNumber_source: { lotNumber: r.lotNumber, source } } });
      if (ex) { await prisma.tenderResult.update({ where: { id: ex.id }, data }); updated++; continue; }
    }
    await prisma.tenderResult.create({ data });
    created++;
  }
  return { created, updated };
}

/** Excel/CSV dan o'tgan tender natijalarini import qilish (faqat admin — umumiy baza). */
export async function importTendersAction(_: unknown, fd: FormData): Promise<TenderImportReport> {
  await requireAdmin();
  const file = fd.get("file");
  if (!(file instanceof File) || !file.size) return { error: "Fayl tanlanmagan" };
  if (file.size > 10 * 1024 * 1024) return { error: "Fayl 10 MB dan katta" };
  if (!/\.(xlsx|csv)$/i.test(file.name)) return { error: "Faqat .xlsx yoki .csv" };
  const source = String(fd.get("source") ?? "").trim().slice(0, 100) || "etender.uzex.uz";
  try {
    const { rows, errors, columns } = await parseTenderFile(file.name, Buffer.from(await file.arrayBuffer()), {
      objectType: String(fd.get("objectType") ?? "SOCIAL"),
      workType: String(fd.get("workType") ?? "CAPITAL_REPAIR"),
      region: String(fd.get("region") ?? "TSH"),
    });
    if (!rows.length) return { error: errors[0] ?? "Qatorlar topilmadi", errors: errors.slice(1, 20), columns };
    const res = await upsert(rows, source);
    revalidatePath("/tenderlar");
    return { ...res, errors: errors.slice(0, 20), columns };
  } catch (e) {
    return { error: e instanceof Error ? e.message : "Faylni o'qib bo'lmadi" };
  }
}

/** Bitta tenderni qo'lda qo'shish. */
export async function addTenderAction(_: unknown, fd: FormData): Promise<TenderImportReport> {
  await requireAdmin();
  const n = (k: string) => Number(String(fd.get(k) ?? "").replace(/\s/g, "").replace(",", "."));
  const start = n("startPrice"), win = n("winPrice");
  const date = String(fd.get("date") ?? "");
  const title = String(fd.get("title") ?? "").trim();
  if (!title) return { error: "Nomini kiriting" };
  if (!(start > 0 && win > 0)) return { error: "Narxlarni kiriting" };
  if (win > start * 1.5) return { error: "G'olib narxi boshlang'ichdan juda katta — tekshiring" };
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return { error: "Sanani kiriting" };
  const lot = String(fd.get("lotNumber") ?? "").trim() || null;
  const area = n("area"), bidders = n("bidders");
  const res = await upsert(
    [{
      lotNumber: lot, title: title.slice(0, 300),
      objectType: String(fd.get("objectType")), workType: String(fd.get("workType")), region: String(fd.get("region")),
      area: area > 0 ? area : null, startPrice: start, winPrice: win, bidders: bidders > 0 ? Math.round(bidders) : null, date,
      url: lot && /^\d+$/.test(lot) ? `https://etender.uzex.uz/lot/${lot}` : null,
    }],
    "qo'lda",
  );
  revalidatePath("/tenderlar");
  return res;
}

export async function deleteTenderAction(id: string) {
  await requireAdmin();
  await prisma.tenderResult.delete({ where: { id } });
  revalidatePath("/tenderlar");
}
