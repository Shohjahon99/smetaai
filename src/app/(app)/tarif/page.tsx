import { CreditCard, Check, X } from "lucide-react";
import { requireUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { PLANS, effectivePlan, usageThisMonth } from "@/lib/plans";
import { fmtSum } from "@/lib/format";
import { requestPaymentAction } from "@/app/actions/account";
import { paymentProviders } from "@/lib/payments/config";

const STATUS: Record<string, string> = { PENDING: "Kutilmoqda", PAID: "To'langan", CANCELLED: "Bekor qilingan" };

export default async function TariffPage() {
  const user = await requireUser();
  const [{ plan, until, expired, unlimited }, usage, payments] = await Promise.all([
    effectivePlan(user.id),
    usageThisMonth(user.id),
    prisma.payment.findMany({ where: { userId: user.id }, orderBy: { createdAt: "desc" }, take: 10 }),
  ]);
  const pending = payments.find((p) => p.status === "PENDING");
  const providers = paymentProviders();

  return (
    <div className="space-y-6">
      <h1 className="flex items-center gap-2 text-2xl font-bold"><CreditCard className="h-6 w-6 text-brand-600" /> Tarif</h1>

      <div className="card flex flex-wrap items-center gap-6 text-sm">
        <div><div className="text-slate-500">Joriy tarif</div><div className="text-lg font-bold">{unlimited ? "Admin (cheklovsiz)" : plan.name}</div></div>
        {until && <div><div className="text-slate-500">Amal qiladi</div><div className={expired ? "font-semibold text-red-600" : "font-semibold"}>{until.toLocaleDateString("ru-RU")}{expired ? " (tugagan)" : ""}</div></div>}
        <div><div className="text-slate-500">Bu oy AI smeta</div><div className="font-semibold">{usage.aiEstimates} / {unlimited ? "∞" : plan.aiEstimates}</div></div>
        <div><div className="text-slate-500">Bu oy audit</div><div className="font-semibold">{usage.audits} / {unlimited ? "∞" : plan.audits}</div></div>
      </div>

      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        {Object.values(PLANS).map((p) => (
          <div key={p.code} className={`card space-y-3 ${p.code === plan.code ? "ring-2 ring-brand-500" : ""}`}>
            <h2 className="text-lg font-bold">{p.name}</h2>
            <div className="text-2xl font-bold">{p.priceMonth ? fmtSum(p.priceMonth) : "Bepul"}<span className="text-sm font-normal text-slate-500">{p.priceMonth ? " / oy" : ""}</span></div>
            <p className="text-sm text-slate-600">{p.description}</p>
            <ul className="space-y-1 text-sm">
              <Feat ok>{p.aiEstimates} ta AI smeta / oy</Feat>
              <Feat ok>{p.audits} ta audit / oy</Feat>
              <Feat ok={p.tenderData}>O&apos;tgan tenderlar bozori</Feat>
              <Feat ok={p.officialForms}>Rasmiy shakllar (Forma 5, LRS, obyekt, yig&apos;ma)</Feat>
              <Feat ok={!p.watermark}>Eksport belgisiz</Feat>
              <Feat ok={p.officialForms}>Smetani o&apos;zingiz tasdiqlaysiz (javobgarlik sizda)</Feat>
              <Feat ok={p.reviews > 0}>{p.reviews > 0 ? `Smeta AI smetachisi tasdiqlaydi: ${p.reviews} ta/oy` : "Smeta AI smetachisi tasdig'i"}</Feat>
            </ul>
            {p.priceMonth > 0 && !unlimited && (
              <form action={requestPaymentAction} className="flex gap-2">
                <input type="hidden" name="plan" value={p.code} />
                <select name="months" className="input w-24" defaultValue="1">
                  {[1, 3, 6, 12].map((m) => <option key={m} value={m}>{m} oy</option>)}
                </select>
                <button className="btn-primary flex-1">To&apos;lov so&apos;rovi</button>
              </form>
            )}
          </div>
        ))}
      </div>

      {pending && (
        <div className="card space-y-2 border-amber-300 bg-amber-50 text-sm">
          <b>To&apos;lov so&apos;rovi: {PLANS[pending.plan as keyof typeof PLANS]?.name}, {pending.months} oy — {fmtSum(pending.amount)}</b>
          {providers.length ? (
            <p>Onlayn to&apos;lov: {providers.join(", ")} (ilovada &quot;Smeta AI&quot; xizmatini tanlang, hisob raqami: <b>{pending.id}</b>).</p>
          ) : (
            <p>
              Onlayn to&apos;lov (Click/Payme) tez orada ulanadi. Hozircha bank o&apos;tkazmasi orqali — administrator bilan bog&apos;laning,
              to&apos;lov tushgach tarif shu kuni yoqiladi. So&apos;rov raqami: <b>{pending.id}</b>
            </p>
          )}
        </div>
      )}

      {payments.length > 0 && (
        <div className="card p-0">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 text-left text-xs text-slate-500"><tr><th className="p-2">Sana</th><th className="p-2">Tarif</th><th className="p-2">Summa</th><th className="p-2">Holat</th></tr></thead>
            <tbody>
              {payments.map((p) => (
                <tr key={p.id} className="border-t border-slate-100">
                  <td className="p-2">{p.createdAt.toLocaleDateString("ru-RU")}</td>
                  <td className="p-2">{PLANS[p.plan as keyof typeof PLANS]?.name} · {p.months} oy</td>
                  <td className="p-2">{fmtSum(p.amount)}</td>
                  <td className="p-2">{STATUS[p.status] ?? p.status}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

function Feat({ ok, children }: { ok: boolean; children: React.ReactNode }) {
  return (
    <li className={`flex items-center gap-2 ${ok ? "" : "text-slate-400"}`}>
      {ok ? <Check className="h-4 w-4 text-green-600" /> : <X className="h-4 w-4" />}{children}
    </li>
  );
}
