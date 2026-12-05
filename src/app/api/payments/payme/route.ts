import { NextResponse } from "next/server";
import { timingSafeEqual } from "node:crypto";
import { prisma } from "@/lib/db";
import { paymeConfig } from "@/lib/payments/config";
import { activatePayment } from "@/lib/billing";

export const runtime = "nodejs";

/**
 * Payme Merchant API (JSON-RPC). Hisob: account.order_id = Payment.id. Summa tiyinda (so'm × 100).
 * Holatlar: 1 — yaratilgan, 2 — bajarilgan, -1 — yaratilgandan keyin bekor, -2 — bajarilgandan keyin bekor.
 */
const TIMEOUT_MS = 12 * 60 * 60 * 1000;

interface Meta { payme?: { id: string; time: number; create_time: number; perform_time: number; cancel_time: number; state: number; reason: number | null } }

const msg = (ru: string, uz: string) => ({ ru, uz, en: ru });

export async function POST(req: Request) {
  const cfg = paymeConfig();
  const body = (await req.json().catch(() => null)) as { id?: number; method?: string; params?: Record<string, unknown> } | null;
  const rpcId = body?.id ?? null;
  const ok = (result: object) => NextResponse.json({ jsonrpc: "2.0", id: rpcId, result });
  const err = (code: number, message = msg("Ошибка", "Xato"), data?: string) =>
    NextResponse.json({ jsonrpc: "2.0", id: rpcId, error: { code, message, data } });

  if (!cfg) return err(-32504, msg("Payme не подключен", "Payme ulanmagan"));
  // Basic auth: "Paycom:<KEY>"
  const auth = req.headers.get("authorization") ?? "";
  const given = Buffer.from(auth.replace(/^Basic\s+/i, ""), "base64");
  const want = Buffer.from(`Paycom:${cfg.key}`);
  if (given.length !== want.length || !timingSafeEqual(given, want)) return err(-32504, msg("Недостаточно привилегий", "Ruxsat yo'q"));
  if (!body?.method) return err(-32600, msg("Неверный запрос", "Noto'g'ri so'rov"));

  const p = body.params ?? {};
  const account = (p.account ?? {}) as { order_id?: string };
  const findTx = async (txId: string) => {
    const pays = await prisma.payment.findMany({ where: { externalId: txId, provider: "PAYME" } });
    return pays[0] ?? null;
  };
  const metaOf = (m: string): Meta => { try { return JSON.parse(m) as Meta; } catch { return {}; } };

  const checkOrder = async () => {
    const pay = account.order_id ? await prisma.payment.findUnique({ where: { id: account.order_id } }) : null;
    if (!pay || pay.status !== "PENDING") return { e: err(-31050, msg("Заказ не найден", "Buyurtma topilmadi"), "order_id") };
    if (Number(p.amount) !== pay.amount * 100) return { e: err(-31001, msg("Неверная сумма", "Summa noto'g'ri")) };
    return { pay };
  };

  switch (body.method) {
    case "CheckPerformTransaction": {
      const r = await checkOrder();
      return r.e ?? ok({ allow: true });
    }
    case "CreateTransaction": {
      const txId = String(p.id);
      const existing = await findTx(txId);
      if (existing) {
        const t = metaOf(existing.meta).payme!;
        if (t.state !== 1) return err(-31008, msg("Невозможно выполнить операцию", "Amalni bajarib bo'lmaydi"));
        if (Date.now() - t.time > TIMEOUT_MS) {
          await prisma.payment.update({ where: { id: existing.id }, data: { status: "CANCELLED", meta: JSON.stringify({ payme: { ...t, state: -1, reason: 4, cancel_time: Date.now() } }) } });
          return err(-31008, msg("Таймаут", "Vaqt tugadi"));
        }
        return ok({ create_time: t.create_time, transaction: existing.id, state: 1 });
      }
      const r = await checkOrder();
      if (r.e) return r.e;
      // shu buyurtmaga boshqa faol tranzaksiya bo'lsa — rad etiladi
      const other = metaOf(r.pay.meta).payme;
      if (other && other.state === 1 && other.id !== txId) return err(-31050, msg("Заказ ожидает оплаты", "Buyurtma boshqa to'lovda"), "order_id");
      const t = { id: txId, time: Number(p.time), create_time: Date.now(), perform_time: 0, cancel_time: 0, state: 1, reason: null };
      await prisma.payment.update({ where: { id: r.pay.id }, data: { provider: "PAYME", externalId: txId, meta: JSON.stringify({ payme: t }) } });
      return ok({ create_time: t.create_time, transaction: r.pay.id, state: 1 });
    }
    case "PerformTransaction": {
      const pay = await findTx(String(p.id));
      if (!pay) return err(-31003, msg("Транзакция не найдена", "Tranzaksiya topilmadi"));
      const t = metaOf(pay.meta).payme!;
      if (t.state === 2) return ok({ transaction: pay.id, perform_time: t.perform_time, state: 2 });
      if (t.state !== 1) return err(-31008, msg("Невозможно выполнить операцию", "Amalni bajarib bo'lmaydi"));
      if (Date.now() - t.time > TIMEOUT_MS) {
        await prisma.payment.update({ where: { id: pay.id }, data: { status: "CANCELLED", meta: JSON.stringify({ payme: { ...t, state: -1, reason: 4, cancel_time: Date.now() } }) } });
        return err(-31008, msg("Таймаут", "Vaqt tugadi"));
      }
      const nt = { ...t, state: 2, perform_time: Date.now() };
      await prisma.payment.update({ where: { id: pay.id }, data: { meta: JSON.stringify({ payme: nt }) } });
      await activatePayment(pay.id, t.id);
      return ok({ transaction: pay.id, perform_time: nt.perform_time, state: 2 });
    }
    case "CancelTransaction": {
      const pay = await findTx(String(p.id));
      if (!pay) return err(-31003, msg("Транзакция не найдена", "Tranzaksiya topilmadi"));
      const t = metaOf(pay.meta).payme!;
      if (t.state < 0) return ok({ transaction: pay.id, cancel_time: t.cancel_time, state: t.state });
      // Bajarilgan to'lov bekor qilinsa (qaytarish) — tarif administrator tomonidan qo'lda ko'rib chiqiladi
      const nt = { ...t, state: t.state === 2 ? -2 : -1, reason: Number(p.reason ?? 0), cancel_time: Date.now() };
      await prisma.payment.update({ where: { id: pay.id }, data: { status: "CANCELLED", meta: JSON.stringify({ payme: nt }) } });
      return ok({ transaction: pay.id, cancel_time: nt.cancel_time, state: nt.state });
    }
    case "CheckTransaction": {
      const pay = await findTx(String(p.id));
      if (!pay) return err(-31003, msg("Транзакция не найдена", "Tranzaksiya topilmadi"));
      const t = metaOf(pay.meta).payme!;
      return ok({ create_time: t.create_time, perform_time: t.perform_time, cancel_time: t.cancel_time, transaction: pay.id, state: t.state, reason: t.reason });
    }
    case "GetStatement": {
      const from = Number(p.from), to = Number(p.to);
      const pays = await prisma.payment.findMany({ where: { provider: "PAYME", externalId: { not: null } } });
      const transactions = pays
        .map((x) => ({ x, t: metaOf(x.meta).payme }))
        .filter(({ t }) => t && t.time >= from && t.time <= to)
        .map(({ x, t }) => ({
          id: t!.id, time: t!.time, amount: x.amount * 100, account: { order_id: x.id },
          create_time: t!.create_time, perform_time: t!.perform_time, cancel_time: t!.cancel_time,
          transaction: x.id, state: t!.state, reason: t!.reason,
        }));
      return ok({ transactions });
    }
    default:
      return err(-32601, msg("Метод не найден", "Metod topilmadi"), body.method);
  }
}
