"use server";
import { revalidatePath } from "next/cache";
import { randomBytes } from "node:crypto";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { requireAdmin } from "@/lib/admin";
import { PLANS, type PlanCode } from "@/lib/plans";
import { activatePayment } from "@/lib/billing";
import { notifyFeedback, notifyPayment } from "@/lib/notify";

const pctOrNull = z.preprocess(
  (v) => (v === "" || v == null ? null : Number(String(v).replace(",", "."))),
  z.number().min(0).max(50).nullable(),
);

const SettingsSchema = z.object({
  companyName: z.string().trim().max(200).optional(),
  companyInn: z.string().trim().regex(/^(\d{9})?$/, "STIR 9 ta raqam bo'lishi kerak").optional(),
  ownOverheadPct: pctOrNull,
  ownProfitPct: pctOrNull,
});

/** Kompaniya sozlamalari: tender zarar chegarasi uchun o'z ustama va foyda foizi. */
export async function saveSettingsAction(_: unknown, fd: FormData): Promise<{ ok?: boolean; error?: string }> {
  const user = await requireUser();
  const p = SettingsSchema.safeParse(Object.fromEntries(fd));
  if (!p.success) return { error: p.error.issues[0]?.message ?? "Ma'lumot noto'g'ri" };
  await prisma.user.update({
    where: { id: user.id },
    data: {
      companyName: p.data.companyName || null,
      companyInn: p.data.companyInn || null,
      ownOverheadPct: p.data.ownOverheadPct,
      ownProfitPct: p.data.ownProfitPct,
    },
  });
  revalidatePath("/sozlamalar");
  return { ok: true };
}

/** Foydalanuvchi fikri (pilot). */
export async function sendFeedbackAction(_: unknown, fd: FormData): Promise<{ ok?: boolean; error?: string }> {
  const user = await requireUser();
  const text = String(fd.get("text") ?? "").trim().slice(0, 3000);
  if (text.length < 3) return { error: "Fikringizni yozing" };
  const r = Number(fd.get("rating"));
  const fb = await prisma.feedback.create({
    data: { userId: user.id, text, page: String(fd.get("page") ?? "").slice(0, 200), rating: r >= 1 && r <= 5 ? r : null },
  });
  notifyFeedback(user.id, fb);
  return { ok: true };
}

/**
 * To'lov so'rovi. Click/Payme ulanmaguncha — "MANUAL": foydalanuvchi bank o'tkazmasi yoki naqd to'laydi,
 * administrator tasdiqlaydi. Pul platforma orqali o'tmaydi.
 */
export async function requestPaymentAction(fd: FormData) {
  const user = await requireUser();
  const plan = String(fd.get("plan")) as PlanCode;
  const months = Math.min(12, Math.max(1, Number(fd.get("months")) || 1));
  if (plan !== "BROKER" && plan !== "PRO" && plan !== "PROMAX") throw new Error("Tarif noto'g'ri");
  const open = await prisma.payment.findFirst({ where: { userId: user.id, status: "PENDING" } });
  if (open) await prisma.payment.update({ where: { id: open.id }, data: { status: "CANCELLED" } });
  const pay = await prisma.payment.create({
    data: { userId: user.id, plan, months, amount: PLANS[plan].priceMonth * months, provider: "MANUAL" },
  });
  notifyPayment(pay.id, "REQUESTED");
  revalidatePath("/tarif");
}

export async function markPaidAction(paymentId: string) {
  await requireAdmin();
  await activatePayment(paymentId);
  revalidatePath("/admin");
}

export async function cancelPaymentAction(paymentId: string) {
  await requireAdmin();
  await prisma.payment.updateMany({ where: { id: paymentId, status: "PENDING" }, data: { status: "CANCELLED" } });
  revalidatePath("/admin");
}

/** Taklif kodi (pilot): masalan PRO 30 kun, 1 marta. */
export async function createInviteAction(fd: FormData) {
  await requireAdmin();
  const p = String(fd.get("plan"));
  const plan = p === "BROKER" || p === "PROMAX" ? p : "PRO";
  const days = Math.min(365, Math.max(1, Number(fd.get("days")) || 30));
  const maxUses = Math.min(100, Math.max(1, Number(fd.get("maxUses")) || 1));
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const code = "PILOT-" + Array.from(randomBytes(5), (b) => alphabet[b % alphabet.length]).join("");
  await prisma.invite.create({ data: { code, plan, days, maxUses, note: String(fd.get("note") ?? "").slice(0, 200) } });
  revalidatePath("/admin");
}

export async function deleteInviteAction(code: string) {
  await requireAdmin();
  await prisma.invite.delete({ where: { code } });
  revalidatePath("/admin");
}
