import "server-only";
import { prisma } from "./db";
import { notifyPayment } from "./notify";

// Eslatma: bu funksiya "use server" faylida EMAS — aks holda brauzerdan chaqiriladigan server action bo'lib qolardi.
/** To'lov tushgani tasdiqlanganda tarifni yoqish (qolgan muddat ustiga qo'shiladi). Click/Payme callback ham shuni ishlatadi. */
export async function activatePayment(paymentId: string, externalId?: string) {
  const before = await prisma.payment.findUnique({ where: { id: paymentId }, select: { status: true } });
  const res = await prisma.$transaction(async (tx) => {
    const pay = await tx.payment.findUniqueOrThrow({ where: { id: paymentId }, include: { user: true } });
    if (pay.status === "PAID") return pay;
    const now = Date.now();
    const from = pay.user.plan === pay.plan && pay.user.planUntil && pay.user.planUntil.getTime() > now ? pay.user.planUntil.getTime() : now;
    const until = new Date(from + pay.months * 30 * 86_400_000);
    await tx.user.update({ where: { id: pay.userId }, data: { plan: pay.plan, planUntil: until } });
    return tx.payment.update({ where: { id: pay.id }, data: { status: "PAID", paidAt: new Date(), externalId: externalId ?? pay.externalId } });
  });
  if (before?.status !== "PAID") notifyPayment(paymentId, "PAID");
  return res;
}
