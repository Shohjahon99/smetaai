"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { REGIONS } from "@/lib/catalog";
import { parseSmetaFiles, fileRole, type SmetaFile } from "@/lib/ersn";
import { runAudit, auditDigest, countBySeverity, type AuditOptions } from "@/lib/audit";
import { aiAuditReview } from "@/lib/ai/audit-review";
import { checkLimit } from "@/lib/plans";
import type { Rates } from "@/lib/calc";
import { notifyAudit } from "@/lib/notify";

const RATE_KEYS: (keyof Rates)[] = ["transportMatPct", "contractorPct", "insurancePct", "customerPct", "contingencyPct", "vatPct"];

/** Tayyor smetani tekshirish: fayllarni o'qiydi, qoidalar bo'yicha tekshiradi, ixtiyoriy AI tekshiruvi, natijani saqlaydi. */
export async function createAuditAction(fd: FormData): Promise<{ error: string } | { id: string }> {
  const user = await requireUser();
  const limit = await checkLimit(user.id, "audits");
  if (limit) return { error: limit };

  const region = String(fd.get("region") ?? "");
  const date = String(fd.get("date") ?? "");
  const name = String(fd.get("name") ?? "").trim().slice(0, 200) || "Smeta auditi";
  if (!REGIONS.some((r) => r.code === region)) return { error: "Hududni tanlang" };
  if (!/^\d{4}-\d{2}$/.test(date)) return { error: "Smeta narxlari oyini kiriting" };

  const num = (k: string) => {
    const v = String(fd.get(k) ?? "").trim().replace(",", ".");
    if (!v) return undefined;
    const n = Number(v);
    return Number.isFinite(n) && n >= 0 && n < 1e9 ? n : undefined;
  };
  const rates: Partial<Rates> = {};
  for (const k of RATE_KEYS) {
    const v = num(k);
    if (v !== undefined && v <= 100) rates[k] = v;
  }
  const opts: AuditOptions = { region, date, rates, laborRate: num("laborRate"), priceTolerancePct: num("tolerance") ?? 15 };

  const files: SmetaFile[] = [];
  for (const f of fd.getAll("files")) {
    if (!(f instanceof File) || !f.size) continue;
    const fname = String(f.name).replace(/\\/g, "/");
    if (!fileRole(fname) || f.size > 10 * 1024 * 1024) continue;
    files.push({ name: fname, data: Buffer.from(await f.arrayBuffer()) });
  }
  if (!files.length) return { error: "bv*.xlsx (Forma 5) yoki *_vrmu.xlsx / r*.xlsx (resurs smetasi) fayllari topilmadi" };

  let parsed;
  try {
    parsed = await parseSmetaFiles(files, { region, date });
  } catch (e) {
    return { error: `Faylni o'qib bo'lmadi: ${e instanceof Error ? e.message : e}` };
  }
  const { findings, stats } = await runAudit(prisma, parsed, opts);

  let aiEngine: string | null = null, aiError: string | null = null;
  if (fd.get("ai") === "on") {
    try {
      const ai = await aiAuditReview(auditDigest(parsed));
      aiEngine = ai.engine;
      findings.push(...ai.findings);
      if (!ai.engine) aiError = "AI ulanmagan (DEMO rejim) — faqat qoidalar bo'yicha tekshirildi.";
    } catch (e) {
      aiError = `AI tekshiruvi bajarilmadi: ${e instanceof Error ? e.message : e}`;
    }
  }
  stats.counts = countBySeverity(findings);

  const audit = await prisma.audit.create({
    data: {
      ownerId: user.id, name, region, priceDate: date,
      inputs: JSON.stringify({ rates, laborRate: opts.laborRate ?? null, tolerance: opts.priceTolerancePct, files: files.map((f) => f.name) }),
      stats: JSON.stringify(stats),
      findings: JSON.stringify(findings),
      aiEngine, aiError,
    },
  });
  revalidatePath("/audit");
  notifyAudit(audit.id);
  return { id: audit.id };
}

export async function deleteAuditAction(id: string) {
  const user = await requireUser();
  await prisma.audit.deleteMany({ where: { id, ownerId: user.id } });
  revalidatePath("/audit");
  redirect("/audit");
}
