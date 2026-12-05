import { notFound } from "next/navigation";
import { Shield, Trash2 } from "lucide-react";
import { requireUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { isAdmin } from "@/lib/admin";
import { planName } from "@/lib/plans";
import { fmtSum } from "@/lib/format";
import { cancelPaymentAction, createInviteAction, deleteInviteAction, markPaidAction } from "@/app/actions/account";
import { setRoleAction } from "@/app/actions/review";

export default async function AdminPage() {
  const s = await requireUser();
  if (!(await isAdmin(s.id))) notFound();
  const [invites, payments, feedbacks, users] = await Promise.all([
    prisma.invite.findMany({ orderBy: { createdAt: "desc" }, take: 50 }),
    prisma.payment.findMany({ orderBy: { createdAt: "desc" }, take: 50, include: { user: { select: { name: true, email: true, phone: true } } } }),
    prisma.feedback.findMany({ orderBy: { createdAt: "desc" }, take: 100, include: { user: { select: { name: true } } } }),
    prisma.user.findMany({
      orderBy: { createdAt: "desc" }, take: 100,
      select: { id: true, name: true, email: true, role: true, plan: true, planUntil: true, inviteCode: true, createdAt: true, _count: { select: { projects: true, audits: true } } },
    }),
  ]);

  return (
    <div className="space-y-6">
      <h1 className="flex items-center gap-2 text-2xl font-bold"><Shield className="h-6 w-6 text-brand-600" /> Boshqaruv (pilot)</h1>

      <section className="card space-y-3">
        <h2 className="font-semibold">Taklif kodlari</h2>
        <form action={createInviteAction} className="flex flex-wrap items-end gap-2 text-sm">
          <label>Tarif<select name="plan" className="input"><option value="PRO">Pro</option><option value="PROMAX">Pro Max</option><option value="BROKER">Broker</option></select></label>
          <label>Kun<input name="days" defaultValue={30} className="input w-20" /></label>
          <label>Necha kishi<input name="maxUses" defaultValue={1} className="input w-20" /></label>
          <label className="flex-1">Izoh (kimga)<input name="note" className="input" placeholder="masalan: smetachi, Termiz" /></label>
          <button className="btn-primary">Kod yaratish</button>
        </form>
        <table className="w-full text-sm">
          <tbody>
            {invites.map((i) => (
              <tr key={i.code} className="border-t border-slate-100">
                <td className="p-1.5 font-mono font-semibold">{i.code}</td>
                <td className="p-1.5">{planName(i.plan)} · {i.days} kun</td>
                <td className="p-1.5">{i.uses}/{i.maxUses}</td>
                <td className="p-1.5 text-slate-500">{i.note}</td>
                <td className="p-1.5"><form action={deleteInviteAction.bind(null, i.code)}><button className="text-slate-400 hover:text-red-600"><Trash2 className="h-4 w-4" /></button></form></td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      <section className="card space-y-3">
        <h2 className="font-semibold">To&apos;lovlar</h2>
        <p className="text-xs text-slate-500">&quot;To&apos;landi&quot; — faqat pul hisobingizga tushganini bankda tekshirgandan keyin bosing.</p>
        <table className="w-full text-sm">
          <tbody>
            {payments.length === 0 && <tr><td className="text-slate-500">Hali yo&apos;q</td></tr>}
            {payments.map((p) => (
              <tr key={p.id} className="border-t border-slate-100">
                <td className="p-1.5">{p.createdAt.toLocaleDateString("ru-RU")}</td>
                <td className="p-1.5">{p.user.name}<div className="text-xs text-slate-500">{p.user.email} {p.user.phone}</div></td>
                <td className="p-1.5">{planName(p.plan)} · {p.months} oy</td>
                <td className="p-1.5">{fmtSum(p.amount)}</td>
                <td className="p-1.5 font-mono text-xs">{p.id}</td>
                <td className="p-1.5">{p.provider} · {p.status}</td>
                <td className="p-1.5">
                  {p.status === "PENDING" && (
                    <div className="flex gap-1">
                      <form action={markPaidAction.bind(null, p.id)}><button className="btn-ghost border border-green-300 text-green-700">To&apos;landi</button></form>
                      <form action={cancelPaymentAction.bind(null, p.id)}><button className="btn-ghost">Bekor</button></form>
                    </div>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      <section className="card space-y-3">
        <h2 className="font-semibold">Fikrlar ({feedbacks.length})</h2>
        <ul className="space-y-2 text-sm">
          {feedbacks.map((f) => (
            <li key={f.id} className="rounded border border-slate-200 p-2">
              <div className="text-xs text-slate-500">{f.createdAt.toLocaleString("ru-RU")} · {f.user.name} · {f.page}{f.rating ? ` · ${"★".repeat(f.rating)}` : ""}</div>
              <div className="whitespace-pre-wrap">{f.text}</div>
            </li>
          ))}
        </ul>
      </section>

      <section className="card space-y-3">
        <h2 className="font-semibold">Foydalanuvchilar ({users.length})</h2>
        <table className="w-full text-sm">
          <tbody>
            {users.map((u) => (
              <tr key={u.id} className="border-t border-slate-100">
                <td className="p-1.5">{u.name}<div className="text-xs text-slate-500">{u.email}</div></td>
                <td className="p-1.5">{planName(u.plan)}{u.planUntil ? ` · ${u.planUntil.toLocaleDateString("ru-RU")} gacha` : ""}</td>
                <td className="p-1.5 text-xs">{u.inviteCode ?? ""}</td>
                <td className="p-1.5 text-xs text-slate-500">{u._count.projects} loyiha · {u._count.audits} audit</td>
                <td className="p-1.5 text-xs text-slate-500">{u.createdAt.toLocaleDateString("ru-RU")}</td>
                <td className="p-1.5 text-xs">
                  {u.role === "ADMIN" ? (
                    <span className="font-semibold">Admin</span>
                  ) : (
                    <form action={setRoleAction.bind(null, u.id)} className="flex gap-1">
                      <select name="role" defaultValue={u.role} className="input py-0.5 text-xs">
                        <option value="USER">Foydalanuvchi</option>
                        <option value="MODERATOR">Smetachi (moderator)</option>
                      </select>
                      <button className="btn-ghost px-2 text-xs">Saqlash</button>
                    </form>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
    </div>
  );
}
