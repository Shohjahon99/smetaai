import { NextResponse } from "next/server";
import { createHash } from "node:crypto";
import { prisma } from "@/lib/db";
import { clickConfig } from "@/lib/payments/config";
import { activatePayment } from "@/lib/billing";

export const runtime = "nodejs";

/**
 * Click SHOP API: bitta URL, action=0 (Prepare) va action=1 (Complete).
 * merchant_trans_id = Payment.id. Imzo: md5(click_trans_id + service_id + SECRET + merchant_trans_id
 * [+ merchant_prepare_id] + amount + action + sign_time).
 */
const md5 = (s: string) => createHash("md5").update(s).digest("hex");

export async function POST(req: Request) {
  const cfg = clickConfig();
  if (!cfg) return NextResponse.json({ error: -8, error_note: "Click ulanmagan" }, { status: 503 });
  const f = Object.fromEntries((await req.formData()).entries()) as Record<string, string>;
  const reply = (error: number, error_note: string, extra: object = {}) =>
    NextResponse.json({ click_trans_id: f.click_trans_id, merchant_trans_id: f.merchant_trans_id, error, error_note, ...extra });

  const action = f.action;
  if (action !== "0" && action !== "1") return reply(-3, "Action not found");
  const expected = md5(
    `${f.click_trans_id}${f.service_id}${cfg.secret}${f.merchant_trans_id}${action === "1" ? f.merchant_prepare_id : ""}${f.amount}${action}${f.sign_time}`,
  );
  if (f.service_id !== cfg.serviceId || expected !== f.sign_string) return reply(-1, "SIGN CHECK FAILED!");

  const pay = await prisma.payment.findUnique({ where: { id: f.merchant_trans_id } });
  if (!pay) return reply(-5, "User does not exist");
  if (Math.abs(Number(f.amount) - pay.amount) > 0.01) return reply(-2, "Incorrect parameter amount");
  if (pay.status === "PAID") return reply(-4, "Already paid");
  if (pay.status === "CANCELLED") return reply(-9, "Transaction cancelled");

  if (action === "0") {
    await prisma.payment.update({ where: { id: pay.id }, data: { provider: "CLICK", externalId: f.click_trans_id } });
    return reply(0, "Success", { merchant_prepare_id: pay.id });
  }
  // Complete
  if (f.merchant_prepare_id !== pay.id) return reply(-6, "Transaction does not exist");
  if (Number(f.error) < 0) {
    // Click to'lov amalga oshmaganini bildirdi
    await prisma.payment.update({ where: { id: pay.id }, data: { status: "CANCELLED" } });
    return reply(-9, "Transaction cancelled");
  }
  await activatePayment(pay.id, f.click_trans_id);
  return reply(0, "Success", { merchant_confirm_id: pay.id });
}
