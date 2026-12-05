import "server-only";
import { prisma } from "./db";
import { evalFormula, evalVars, FormulaError, type VarResult } from "./formula";

/** Smetaning asosiy o'lchamlarini hisoblash (bog'liqliklar bilan). */
export async function loadVars(estimateId: string) {
  const vars = await prisma.estimateVar.findMany({ where: { estimateId }, orderBy: [{ order: "asc" }, { name: "asc" }] });
  return { vars, values: evalVars(vars) };
}

/**
 * O'lcham o'zgarganda formulali barcha pozitsiyalar hajmini qayta hisoblash.
 * Formulasi buzilgan pozitsiyada oxirgi hajm saqlanadi va xato qaytariladi.
 */
export async function recalcEstimate(estimateId: string) {
  const [{ values }, items] = await Promise.all([
    loadVars(estimateId),
    prisma.estimateItem.findMany({ where: { estimateId, formula: { not: "" } }, select: { id: true, formula: true, quantity: true, name: true } }),
  ]);
  const errors: { itemId: string; name: string; error: string }[] = [];
  const updates = [];
  for (const it of items) {
    try {
      const { value } = evalFormula(it.formula, values);
      if (Math.abs(value - it.quantity) > 1e-9) updates.push(prisma.estimateItem.update({ where: { id: it.id }, data: { quantity: value } }));
    } catch (e) {
      errors.push({ itemId: it.id, name: it.name, error: e instanceof FormulaError ? e.message : String(e) });
    }
  }
  if (updates.length) await prisma.$transaction(updates);
  return { changed: updates.length, errors };
}

export type { VarResult };
