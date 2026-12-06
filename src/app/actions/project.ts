"use server";
import fs from "node:fs/promises";
import path from "node:path";
import crypto from "node:crypto";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { OBJECT_TYPES, REGIONS, WORK_TYPES } from "@/lib/catalog";
import { REPAIR_NEW_NORM, SPECIALS, condSetFor, demolitionOf, specialOf, validateConditions } from "@/lib/conditions";
import { RATE_FIELDS } from "@/lib/calc";
import { WINTER_REGIONS, resolveCp, tempTypeOf, winterTypeOf } from "@/lib/overheads";
import { loadPriceBook } from "@/lib/pricing";
import { fillSrnPrices } from "@/lib/norm-match";
import { srnToErsn } from "@/lib/srn";
import { assertEditable } from "@/lib/review";
import { PRICE_RULES, priceRuleOf } from "@/lib/price-rules";

const UPLOAD_DIR = path.join(process.cwd(), "uploads");
const MAX_FILE = 30 * 1024 * 1024;
const ALLOWED = [".pdf", ".xlsx", ".csv", ".txt", ".jpg", ".jpeg", ".png", ".webp"];

export type ProjectFormState = { error?: string } | undefined;

const codes = (l: { code: string }[]) => l.map((x) => x.code) as [string, ...string[]];

const ProjectSchema = z.object({
  name: z.string().trim().min(2, "Loyiha nomini kiriting").max(200),
  mode: z.enum(["BROKER", "PRO"]),
  objectType: z.enum(codes(OBJECT_TYPES)),
  workType: z.enum(codes(WORK_TYPES)),
  region: z.enum(codes(REGIONS)),
  description: z.string().trim().max(5000).default(""),
  area: z.preprocess((v) => (v === "" || v == null ? undefined : Number(v)), z.number().positive().max(1_000_000).optional()),
});

async function ownProject(projectId: string) {
  const user = await requireUser();
  const p = await prisma.project.findFirst({ where: { id: projectId, ownerId: user.id } });
  if (!p) throw new Error("Loyiha topilmadi");
  return p;
}

async function saveFiles(projectId: string, files: File[]) {
  const dir = path.join(UPLOAD_DIR, projectId);
  await fs.mkdir(dir, { recursive: true });
  for (const f of files) {
    if (!f || f.size === 0) continue;
    const ext = path.extname(f.name).toLowerCase();
    if (!ALLOWED.includes(ext)) throw new Error(`${f.name}: bu fayl turi qo'llab-quvvatlanmaydi`);
    if (f.size > MAX_FILE) throw new Error(`${f.name}: fayl 30 MB dan katta`);
    const stored = path.join(dir, `${crypto.randomUUID()}${ext}`);
    await fs.writeFile(stored, Buffer.from(await f.arrayBuffer()));
    await prisma.document.create({
      data: { projectId, fileName: f.name.slice(0, 200), mimeType: f.type || "application/octet-stream", size: f.size, path: stored },
    });
  }
}

export async function createProjectAction(_: ProjectFormState, fd: FormData): Promise<ProjectFormState> {
  const user = await requireUser();
  const parsed = ProjectSchema.safeParse({
    name: fd.get("name"),
    mode: fd.get("mode"),
    objectType: fd.get("objectType"),
    workType: fd.get("workType"),
    region: fd.get("region"),
    description: fd.get("description") ?? "",
    area: fd.get("area"),
  });
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const files = fd.getAll("files").filter((f): f is File => f instanceof File && f.size > 0);
  if (!files.length && parsed.data.description.length < 10) {
    return { error: "Fayl yuklang yoki obyektni kamida bir gap bilan tasvirlab bering" };
  }
  const project = await prisma.project.create({ data: { ...parsed.data, ownerId: user.id } });
  try {
    await saveFiles(project.id, files);
  } catch (e) {
    await prisma.project.delete({ where: { id: project.id } });
    return { error: e instanceof Error ? e.message : "Fayl saqlanmadi" };
  }
  redirect(`/projects/${project.id}?autostart=1`);
}

export async function addFilesAction(projectId: string, fd: FormData) {
  await ownProject(projectId);
  await saveFiles(projectId, fd.getAll("files").filter((f): f is File => f instanceof File));
  revalidatePath(`/projects/${projectId}`);
}

export async function deleteProjectAction(projectId: string) {
  await ownProject(projectId);
  await prisma.project.delete({ where: { id: projectId } });
  await fs.rm(path.join(UPLOAD_DIR, projectId), { recursive: true, force: true });
  redirect("/dashboard");
}

async function ownItem(itemId: string) {
  const user = await requireUser();
  const item = await prisma.estimateItem.findFirst({
    where: { id: itemId, estimate: { project: { ownerId: user.id } } },
    include: { estimate: true },
  });
  if (!item) throw new Error("Pozitsiya topilmadi");
  assertEditable(item.estimate);
  return item;
}

const num = (v: unknown) => {
  const n = Number(String(v).replace(/\s/g, "").replace(",", "."));
  return Number.isFinite(n) && n >= 0 ? n : null;
};

export async function updateItemAction(itemId: string, field: "quantity" | "laborUnit" | "machineUnit" | "materialUnit", value: string) {
  const item = await ownItem(itemId);
  const n = num(value);
  if (n === null) throw new Error("Son noto'g'ri");
  await prisma.estimateItem.update({ where: { id: itemId }, data: { [field]: n, manual: true, confidence: 1 } });
  revalidatePath(`/projects/${item.estimate.projectId}`);
}

export async function deleteItemAction(itemId: string) {
  const item = await ownItem(itemId);
  await prisma.estimateItem.delete({ where: { id: itemId } });
  revalidatePath(`/projects/${item.estimate.projectId}`);
}

export async function addNormItemAction(estimateId: string, normCode: string, quantity: string) {
  const user = await requireUser();
  const est = await prisma.estimate.findFirst({ where: { id: estimateId, project: { ownerId: user.id } }, include: { project: true } });
  const q = num(quantity);
  if (!est || !q) throw new Error("Ma'lumot noto'g'ri");
  assertEditable(est);
  normCode = srnToErsn(normCode.trim()); // "06-01-001-22" → "Е0601-001-22"
  await fillSrnPrices([normCode]); // SRN: narxi yo'q resurslar AI taxmini bilan (keshdan)
  const priced = (await loadPriceBook(est.project.region)).price(normCode);
  if (!priced) throw new Error("Kod topilmadi");
  const max = await prisma.estimateItem.aggregate({ where: { estimateId }, _max: { order: true } });
  await prisma.estimateItem.create({
    data: {
      estimateId,
      order: (max._max.order ?? 0) + 1,
      section: priced.section ?? "OTHER",
      kind: priced.kind,
      name: priced.name,
      unit: priced.unit,
      quantity: q,
      normCode: priced.code,
      laborUnit: priced.laborUnit,
      machineUnit: priced.machineUnit,
      materialUnit: priced.materialUnit,
      confidence: 1,
      source: "Qo'lda qo'shildi",
      manual: true,
    },
  });
  revalidatePath(`/projects/${est.projectId}`);
}

export async function updateRatesAction(estimateId: string, fd: FormData) {
  const user = await requireUser();
  const est = await prisma.estimate.findFirst({ where: { id: estimateId, project: { ownerId: user.id } } });
  if (!est) throw new Error("Smeta topilmadi");
  assertEditable(est);
  const data: Record<string, number> = {};
  for (const { key } of RATE_FIELDS) {
    const n = num(fd.get(key));
    if (n !== null && n <= 100) data[key] = n;
  }
  await prisma.estimate.update({ where: { id: estimateId }, data });
  revalidatePath(`/projects/${est.projectId}`);
}

export async function updateItemKindAction(itemId: string, kind: string) {
  const item = await ownItem(itemId);
  if (!["WORK", "CABLE", "EQUIPMENT"].includes(kind)) throw new Error("Tur noto'g'ri");
  await prisma.estimateItem.update({ where: { id: itemId }, data: { kind, manual: true } });
  revalidatePath(`/projects/${item.estimate.projectId}`);
}

/** Smeta bo'yicha ish sharoiti koeffitsiyenti (SRN 4.02.00-25, 3/5-ilova). */
export async function updateConditionsAction(estimateId: string, fd: FormData) {
  const user = await requireUser();
  const est = await prisma.estimate.findFirst({ where: { id: estimateId, project: { ownerId: user.id } }, include: { project: true } });
  if (!est) throw new Error("Smeta topilmadi");
  assertEditable(est);
  const main = String(fd.get("condMain") ?? "");
  const extra = fd.getAll("condExtra").map(String).filter(Boolean);
  const reason = String(fd.get("condReason") ?? "").trim().slice(0, 500);
  const err = validateConditions(condSetFor(est.project.workType), main, extra);
  if (err) throw new Error(err);
  await prisma.estimate.update({ where: { id: estimateId }, data: { condMain: main, condExtra: extra.join(","), condReason: reason } });
  revalidatePath(`/projects/${est.projectId}`);
}

/** Cp: vaqtinchalik bino (ShNK 4.09.06) va qishki xarajat (ShNK 4.07.01-19) sozlamalari. */
export async function updateCpAction(estimateId: string, fd: FormData) {
  const user = await requireUser();
  const est = await prisma.estimate.findFirst({ where: { id: estimateId, project: { ownerId: user.id } }, include: { project: true } });
  if (!est) throw new Error("Smeta topilmadi");
  assertEditable(est);
  const num = (k: string) => {
    const v = Number(String(fd.get(k) ?? "").replace(",", "."));
    return Number.isFinite(v) ? v : NaN;
  };
  const tempType = String(fd.get("tempType") ?? "");
  const winterType = String(fd.get("winterType") ?? "");
  if (tempType && tempType !== "MANUAL" && !tempTypeOf(tempType)) throw new Error("Vaqtinchalik bino turi noto'g'ri");
  if (winterType && winterType !== "MANUAL" && !winterTypeOf(winterType)) throw new Error("Qishki xarajat turi noto'g'ri");
  const tempManual = tempType === "MANUAL" ? num("tempManual") : 0;
  const winterManual = winterType === "MANUAL" ? num("winterManual") : 0;
  if (!(tempManual >= 0 && tempManual <= 15)) throw new Error("Vaqtinchalik bino foizi 0–15 oralig'ida bo'lsin");
  if (!(winterManual >= 0 && winterManual <= 15)) throw new Error("Qishki xarajat foizi 0–15 oralig'ida bo'lsin");
  const winterRegion = String(fd.get("winterRegion") ?? "");
  if (winterRegion && !WINTER_REGIONS.some((r) => r.code === winterRegion)) throw new Error("Hudud noto'g'ri");
  const daysRaw = String(fd.get("winterDays") ?? "").trim();
  const winterDays = daysRaw === "" ? null : Math.round(num("winterDays"));
  if (winterDays !== null && !(winterDays >= 0 && winterDays <= 366)) throw new Error("Qish kunlari 0–366 oralig'ida bo'lsin");
  const settings = { tempType, tempManual, winterType, winterManual, winterNet: fd.get("winterNet") === "on", winterRegion, winterDays };
  const cp = resolveCp(est.project, settings);
  await prisma.estimate.update({ where: { id: estimateId }, data: { ...settings, cpTempPct: cp.tempPct, cpWinterPct: cp.winterPct } });
  revalidatePath(`/projects/${est.projectId}`);
}

/**
 * Narx qoidasi (price-rules.ts): standart ShNK 4.01.16-09 yoki VMQ 583 (2027-yildan davlat obyektlari).
 * VMQ 583 da ish haqi respublika bo'yicha yagona stavkada: laborK = stavka / bazadagi stavka (loyiha hududiga keltirilgan).
 */
export async function updatePriceRuleAction(estimateId: string, fd: FormData) {
  const user = await requireUser();
  const est = await prisma.estimate.findFirst({ where: { id: estimateId, project: { ownerId: user.id } }, include: { project: true } });
  if (!est) throw new Error("Smeta topilmadi");
  assertEditable(est);
  const code = String(fd.get("priceRule") ?? "");
  if (!PRICE_RULES.some((r) => r.code === code)) throw new Error("Narx qoidasi noto'g'ri");
  const rule = priceRuleOf(code);
  const remote = fd.get("remote") === "on";

  let laborRate = 0, laborK = 1;
  if (rule.laborRate) {
    // bazadagi ishchi stavkasi (R0001 "ЗАТРАТЫ ТРУДА РАБОЧИХ-СТРОИТЕЛЕЙ") va u yozilgan hudud
    const base = await prisma.resourcePrice.findFirst({ where: { kind: "LABOR" }, orderBy: { priceDate: "desc" } });
    if (!base || base.price <= 0) throw new Error("Narx bazasida ishchi stavkasi topilmadi — ish haqini qayta hisoblab bo'lmaydi");
    const regions = await prisma.region.findMany({ where: { code: { in: [base.region, est.project.region] } } });
    const coef = (c: string) => regions.find((r) => r.code === c)?.coef ?? 1;
    const baseInProject = base.price * (coef(est.project.region) / coef(base.region));
    laborRate = rule.laborRate;
    laborK = Math.round((laborRate / baseInProject) * 1e6) / 1e6;
  }
  await prisma.estimate.update({
    where: { id: estimateId },
    data: {
      priceRule: rule.code,
      contractorPct: rule.contractorPct,
      prodPct: remote ? rule.prodRemotePct : rule.prodPct,
      laborRate,
      laborK,
    },
  });
  revalidatePath(`/projects/${est.projectId}`);
}

/** Pozitsiya koeffitsiyentlari: demontaj (4.4), maxsus sharoitlar (6-ilova, 1.10), sharoitni o'chirish. */
export async function updateItemCoefsAction(itemId: string, data: { demolition: string; special: string[]; condOff: boolean }) {
  const item = await ownItem(itemId);
  const demolition = data.demolition && demolitionOf(data.demolition) ? data.demolition : "";
  const allowed = new Set([...SPECIALS.map((s) => s.code), REPAIR_NEW_NORM.code]);
  const groups = new Set<string>();
  const special = data.special.filter((c) => {
    if (!allowed.has(c)) return false;
    const g = specialOf(c)?.group ?? c;
    if (groups.has(g)) return false;
    groups.add(g);
    return true;
  });
  await prisma.estimateItem.update({
    where: { id: itemId },
    data: { demolition, special: special.join(","), condOff: !!data.condOff, manual: true },
  });
  revalidatePath(`/projects/${item.estimate.projectId}`);
}

export async function saveTenderAction(projectId: string, fd: FormData) {
  await ownProject(projectId);
  const discountPct = Math.min(50, num(fd.get("discountPct")) ?? 5);
  const bidAmount = num(fd.get("bidAmount"));
  const result = String(fd.get("result") ?? "PENDING");
  const data = {
    lotNumber: String(fd.get("lotNumber") ?? "").slice(0, 100) || null,
    platform: String(fd.get("platform") ?? "").slice(0, 100) || null,
    discountPct,
    bidAmount,
    result: ["PENDING", "WON", "LOST"].includes(result) ? result : "PENDING",
    note: String(fd.get("note") ?? "").slice(0, 1000),
  };
  await prisma.tender.upsert({ where: { projectId }, update: data, create: { projectId, ...data } });
  revalidatePath(`/projects/${projectId}`);
  revalidatePath(`/dashboard`);
}
