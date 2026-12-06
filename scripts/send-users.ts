/**
 * Ro'yxatdan o'tgan foydalanuvchilar, fikrlar va to'lovlar jadvalini (xlsx) Telegram botga yuborish.
 *
 *   npx tsx --env-file=.env --conditions=react-server scripts/send-users.ts
 */
import ExcelJS from "exceljs";
import { PrismaClient } from "@prisma/client";
import { sendReport } from "../src/lib/notify";

const prisma = new PrismaClient();
const d = (x: Date | null | undefined) => (x ? x.toLocaleString("ru-RU", { timeZone: "Asia/Tashkent" }) : "");

async function main() {
  const users = await prisma.user.findMany({
    orderBy: { createdAt: "asc" },
    include: { _count: { select: { projects: true, audits: true, feedbacks: true, payments: true } } },
  });
  const estimates = await prisma.estimate.groupBy({ by: ["projectId"], _count: true });
  const projOwner = new Map((await prisma.project.findMany({ select: { id: true, ownerId: true } })).map((p) => [p.id, p.ownerId]));
  const estByUser = new Map<string, number>();
  for (const e of estimates) {
    const o = projOwner.get(e.projectId);
    if (o) estByUser.set(o, (estByUser.get(o) ?? 0) + e._count);
  }
  const feedbacks = await prisma.feedback.findMany({ orderBy: { createdAt: "desc" }, include: { user: true } });
  const payments = await prisma.payment.findMany({ orderBy: { createdAt: "desc" }, include: { user: true } });

  const wb = new ExcelJS.Workbook();
  const sheet = (name: string, cols: [string, number][], rows: unknown[][]) => {
    const ws = wb.addWorksheet(name);
    ws.columns = cols.map(([header, width]) => ({ header, width }));
    ws.getRow(1).font = { bold: true };
    rows.forEach((r) => ws.addRow(r));
    ws.views = [{ state: "frozen", ySplit: 1 }];
  };
  sheet(
    "Foydalanuvchilar",
    [["#", 5], ["Ism", 24], ["Email", 28], ["Telefon", 16], ["Kompaniya", 22], ["INN", 12], ["Tarif", 9], ["Tarif muddati", 18], ["Rol", 10], ["Faol", 6], ["Taklif kodi", 12], ["Loyihalar", 9], ["Smetalar", 9], ["Auditlar", 9], ["Fikrlar", 8], ["To'lovlar", 9], ["Ro'yxatdan o'tgan", 18]],
    users.map((u, i) => [i + 1, u.name, u.email, u.phone ?? "", u.companyName ?? "", u.companyInn ?? "", u.plan, d(u.planUntil), u.role, u.active ? "ha" : "yo'q", u.inviteCode ?? "", u._count.projects, estByUser.get(u.id) ?? 0, u._count.audits, u._count.feedbacks, u._count.payments, d(u.createdAt)]),
  );
  sheet("Fikrlar", [["Sana", 18], ["Ism", 22], ["Email", 26], ["Baho", 6], ["Sahifa", 20], ["Matn", 80]], feedbacks.map((f) => [d(f.createdAt), f.user.name, f.user.email, f.rating ?? "", f.page, f.text]));
  sheet(
    "To'lovlar",
    [["Sana", 18], ["Ism", 22], ["Email", 26], ["Tarif", 9], ["Oy", 5], ["Summa", 14], ["Usul", 9], ["Holat", 11], ["To'langan", 18]],
    payments.map((p) => [d(p.createdAt), p.user.name, p.user.email, p.plan, p.months, p.amount, p.provider, p.status, d(p.paidAt)]),
  );
  const buf = Buffer.from(await wb.xlsx.writeBuffer());
  const date = new Date().toISOString().slice(0, 10);
  await sendReport(`smeta-ai foydalanuvchilar ${date}.xlsx`, buf, `👥 <b>Foydalanuvchilar</b>: ${users.length} · fikrlar: ${feedbacks.length} · to'lovlar: ${payments.length}`);
  console.log(`Yuborildi: ${users.length} foydalanuvchi, ${feedbacks.length} fikr, ${payments.length} to'lov`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
