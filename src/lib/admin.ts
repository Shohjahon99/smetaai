import "server-only";
import { prisma } from "./db";
import { requireUser } from "./auth";

export async function isAdmin(userId: string) {
  const u = await prisma.user.findUnique({ where: { id: userId }, select: { role: true } });
  return u?.role === "ADMIN";
}

/** Faqat ADMIN uchun amallar (umumiy baza, tenderlar bazasi, to'lovni tasdiqlash, taklif kodlari). */
export async function requireAdmin() {
  const s = await requireUser();
  if (!(await isAdmin(s.id))) throw new Error("Faqat administrator uchun");
  return s;
}
