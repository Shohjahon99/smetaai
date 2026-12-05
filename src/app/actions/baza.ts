"use server";
import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { REGIONS } from "@/lib/catalog";
import { parseSmetaFiles, saveParseResult, fileRole } from "@/lib/ersn";

export interface BazaReport {
  error?: string;
  files: number;
  ignored: string[];
  prices: number;
  byKind: Record<string, number>;
  norms: number;
  normsComplete: number;
  totals: { labor: number; machine: number; material: number; cable: number; equipment: number };
  warnings: { mismatches: string[]; conflicts: string[]; skipped: number; unparsed: string[] };
  sample: { code: string; name: string; unit: string; price: number }[];
  saved?: { pricesCreated: number; pricesUpdated: number; norms: number; normsNew: number };
}

/** Faqat ADMIN bazani o'zgartira oladi (umumiy baza barcha foydalanuvchilar uchun). */
async function requireAdmin() {
  const s = await requireUser();
  const u = await prisma.user.findUnique({ where: { id: s.id }, select: { role: true } });
  if (u?.role !== "ADMIN") throw new Error("Faqat administrator uchun");
  return s;
}

export async function importBazaAction(fd: FormData): Promise<BazaReport> {
  await requireAdmin();
  const region = String(fd.get("region") ?? "");
  const date = String(fd.get("date") ?? "");
  const source = String(fd.get("source") ?? "").trim().slice(0, 200);
  const save = fd.get("mode") === "save";
  const empty: BazaReport = {
    files: 0, ignored: [], prices: 0, byKind: {}, norms: 0, normsComplete: 0,
    totals: { labor: 0, machine: 0, material: 0, cable: 0, equipment: 0 },
    warnings: { mismatches: [], conflicts: [], skipped: 0, unparsed: [] }, sample: [],
  };
  if (!REGIONS.some((r) => r.code === region)) return { ...empty, error: "Hududni tanlang" };
  if (!/^\d{4}-\d{2}$/.test(date)) return { ...empty, error: "Narxlar oyini kiriting (YYYY-MM)" };
  if (save && source.length < 3) return { ...empty, error: "Manba nomini yozing (masalan: obyekt nomi, ekspertiza raqami)" };

  const all = fd.getAll("files").filter((f): f is File => f instanceof File && f.size > 0);
  const files = [];
  const ignored: string[] = [];
  for (const f of all) {
    const name = String(f.name).replace(/\\/g, "/");
    if (!fileRole(name)) { ignored.push(name); continue; }
    if (f.size > 10 * 1024 * 1024) { ignored.push(`${name} (10 MB dan katta)`); continue; }
    files.push({ name, data: Buffer.from(await f.arrayBuffer()) });
  }
  if (!files.length) return { ...empty, ignored, error: "bv*.xlsx yoki *_vrmu.xlsx / r*.xlsx fayllari topilmadi" };

  let r;
  try {
    r = await parseSmetaFiles(files, { region, date });
  } catch (e) {
    return { ...empty, ignored, error: `Faylni o'qib bo'lmadi: ${e instanceof Error ? e.message : e}` };
  }
  const totals = r.fileTotals.reduce(
    (a, t) => ({ labor: a.labor + t.labor, machine: a.machine + t.machine, material: a.material + t.material, cable: a.cable + t.cable, equipment: a.equipment + t.equipment }),
    { labor: 0, machine: 0, material: 0, cable: 0, equipment: 0 },
  );
  const report: BazaReport = {
    files: files.length,
    ignored: [...ignored, ...r.ignoredFiles],
    prices: r.prices.length,
    byKind: r.prices.reduce<Record<string, number>>((a, p) => ((a[p.kind] = (a[p.kind] ?? 0) + 1), a), {}),
    norms: r.norms.length,
    normsComplete: r.norms.filter((n) => n.complete).length,
    totals,
    warnings: {
      mismatches: r.warnings.mismatches.slice(0, 20),
      conflicts: r.warnings.conflicts.slice(0, 20),
      skipped: r.warnings.skipped.length,
      unparsed: r.warnings.unparsed.slice(0, 20),
    },
    sample: r.norms.slice(0, 8).map((n) => ({ code: n.code, name: n.name, unit: n.unit, price: n.laborUnit + n.machineUnit + n.materialUnit })),
  };
  if (save) {
    report.saved = await saveParseResult(prisma, r, { region, date, source });
    revalidatePath("/baza");
  }
  return report;
}
