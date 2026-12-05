"use server";
import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { evalFormula, evalVars, FormulaError, NAME_RE, parse, plainNumber, RESERVED, renameVar, varsOf } from "@/lib/formula";
import { loadVars, recalcEstimate } from "@/lib/volumes";
import { assertEditable } from "@/lib/review";

type Result = { error?: string; warning?: string };

/** Faqat egasi va faqat oxirgi versiya tahrirlanadi (eski versiyalar — tarix). */
async function ownLatestEstimate(estimateId: string) {
  const user = await requireUser();
  const est = await prisma.estimate.findFirst({ where: { id: estimateId, project: { ownerId: user.id } } });
  if (!est) throw new Error("Smeta topilmadi");
  assertEditable(est);
  const latest = await prisma.estimate.findFirst({ where: { projectId: est.projectId }, orderBy: { version: "desc" }, select: { id: true } });
  if (latest?.id !== est.id) throw new Error("Eski versiyani tahrirlab bo'lmaydi");
  return est;
}

const msg = (e: unknown) => (e instanceof FormulaError ? e.message : e instanceof Error ? e.message : "Xato");

function afterRecalc(r: Awaited<ReturnType<typeof recalcEstimate>>): Result {
  return r.errors.length
    ? { warning: `${r.errors.length} ta pozitsiya formulasi hisoblanmadi: ${r.errors.slice(0, 3).map((x) => `"${x.name.slice(0, 40)}" — ${x.error}`).join("; ")}` }
    : {};
}

/** Hajm katagi: son yoki formula ("P_tashqi*H*2 - S_der"). */
export async function setQuantityAction(itemId: string, input: string): Promise<Result> {
  const user = await requireUser();
  const item = await prisma.estimateItem.findFirst({ where: { id: itemId, estimate: { project: { ownerId: user.id } } } });
  if (!item) return { error: "Pozitsiya topilmadi" };
  try {
    await ownLatestEstimate(item.estimateId);
    const src = input.trim().slice(0, 500);
    const n = plainNumber(src);
    if (n !== null) {
      await prisma.estimateItem.update({ where: { id: itemId }, data: { quantity: n, formula: "", manual: true, confidence: 1 } });
    } else {
      const { values } = await loadVars(item.estimateId);
      const { value } = evalFormula(src, values);
      await prisma.estimateItem.update({ where: { id: itemId }, data: { quantity: value, formula: src, manual: true, confidence: 1 } });
    }
  } catch (e) {
    return { error: msg(e) };
  }
  const est = await prisma.estimate.findUniqueOrThrow({ where: { id: item.estimateId }, select: { projectId: true } });
  revalidatePath(`/projects/${est.projectId}`);
  return {};
}

export interface VarInput { id?: string; name: string; expr: string; unit: string; description: string; source: string }

/** O'lcham qo'shish/o'zgartirish. Nom o'zgarsa — barcha formulalarda ham almashtiriladi. Keyin hajmlar qayta hisoblanadi. */
export async function saveVarAction(estimateId: string, v: VarInput): Promise<Result> {
  try {
    const est = await ownLatestEstimate(estimateId);
    const name = v.name.trim();
    const expr = v.expr.trim().slice(0, 500);
    if (!NAME_RE.test(name)) return { error: "Nom harf bilan boshlansin: harf, raqam va _ (masalan P_tashqi)" };
    if (RESERVED.has(name.toLowerCase())) return { error: `"${name}" — funksiya nomi, boshqa nom tanlang` };
    const { vars } = await loadVars(estimateId);
    const old = v.id ? vars.find((x) => x.id === v.id) : null;
    if (v.id && !old) return { error: "O'lcham topilmadi" };
    if (vars.some((x) => x.name === name && x.id !== v.id)) return { error: `"${name}" nomli o'lcham bor` };

    // O'zgarishdan keyingi holatni oldindan tekshirish: ifoda to'g'ri va aylanma bog'liqlik yo'q
    parse(expr);
    const next = vars.map((x) => (x.id === v.id ? { name, expr } : { name: x.name, expr: old && old.name !== name ? renameVar(x.expr, old.name, name) : x.expr }));
    if (!v.id) next.push({ name, expr });
    const res = evalVars(next).get(name)!;
    if (res.value == null) return { error: res.error ?? "Hisoblanmadi" };

    const data = { name, expr, unit: v.unit.trim().slice(0, 20), description: v.description.trim().slice(0, 300), source: v.source.trim().slice(0, 200) };
    await prisma.$transaction(async (tx) => {
      if (old) {
        await tx.estimateVar.update({ where: { id: old.id }, data });
        if (old.name !== name) {
          for (const x of vars.filter((x) => x.id !== old.id && varsOf(parse(x.expr)).has(old.name)))
            await tx.estimateVar.update({ where: { id: x.id }, data: { expr: renameVar(x.expr, old.name, name) } });
          const items = await tx.estimateItem.findMany({ where: { estimateId, formula: { contains: old.name } }, select: { id: true, formula: true } });
          for (const it of items) {
            const f = renameVar(it.formula, old.name, name);
            if (f !== it.formula) await tx.estimateItem.update({ where: { id: it.id }, data: { formula: f } });
          }
        }
      } else {
        await tx.estimateVar.create({ data: { ...data, estimateId, order: vars.length } });
      }
    });
    const r = afterRecalc(await recalcEstimate(estimateId));
    revalidatePath(`/projects/${est.projectId}`);
    return r;
  } catch (e) {
    return { error: msg(e) };
  }
}

/** O'lchamni o'chirish — agar formulalarda ishlatilmasa. */
export async function deleteVarAction(varId: string): Promise<Result> {
  const user = await requireUser();
  const v = await prisma.estimateVar.findFirst({ where: { id: varId, estimate: { project: { ownerId: user.id } } } });
  if (!v) return { error: "O'lcham topilmadi" };
  try {
    const est = await ownLatestEstimate(v.estimateId);
    const { vars } = await loadVars(v.estimateId);
    const usedByVars = vars.filter((x) => x.id !== v.id && (() => { try { return varsOf(parse(x.expr)).has(v.name); } catch { return false; } })());
    const items = await prisma.estimateItem.findMany({ where: { estimateId: v.estimateId, formula: { contains: v.name } }, select: { name: true, formula: true } });
    const usedByItems = items.filter((it) => { try { return varsOf(parse(it.formula)).has(v.name); } catch { return false; } });
    if (usedByVars.length || usedByItems.length) {
      const names = [...usedByVars.map((x) => x.name), ...usedByItems.map((x) => `"${x.name.slice(0, 40)}"`)].slice(0, 4).join(", ");
      return { error: `"${v.name}" ishlatilmoqda: ${names}${usedByVars.length + usedByItems.length > 4 ? " ..." : ""}` };
    }
    await prisma.estimateVar.delete({ where: { id: v.id } });
    revalidatePath(`/projects/${est.projectId}`);
    return {};
  } catch (e) {
    return { error: msg(e) };
  }
}
