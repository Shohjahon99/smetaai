import Link from "next/link";
import { ShieldCheck } from "lucide-react";
import { requireUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { REGIONS, labelOf } from "@/lib/catalog";
import { fmtSum } from "@/lib/format";
import { activeEngine } from "@/lib/ai/provider";
import { effectivePlan, usageThisMonth } from "@/lib/plans";
import { AuditUpload } from "@/components/AuditUpload";
import type { AuditStats } from "@/lib/audit";

export default async function AuditListPage() {
  const user = await requireUser();
  const [audits, { plan, unlimited }, usage] = await Promise.all([
    prisma.audit.findMany({ where: { ownerId: user.id }, orderBy: { createdAt: "desc" }, take: 50 }),
    effectivePlan(user.id),
    usageThisMonth(user.id),
  ]);
  const now = new Date();
  const defaultDate = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="flex items-center gap-2 text-2xl font-bold"><ShieldCheck className="h-6 w-6 text-brand-600" /> Smeta auditi</h1>
        <p className="mt-1 max-w-3xl text-sm text-slate-600">
          Tayyor smetani yuklang — tizim ekspertiza qaytaradigan xatolarni oldindan topadi: noto&apos;g&apos;ri jamilar, bazadan qimmat
          yoki eskirgan narxlar, montaj hajmi bilan uskuna soni mos kelmasligi, markasiz beton, asossiz foizlar va tushib qolgan ishlar.
        </p>
      </div>

      <div className="card space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="font-semibold">Yangi audit</h2>
          <span className="text-xs text-slate-500">{unlimited ? "Cheklovsiz (admin)" : `Bu oy: ${usage.audits} / ${plan.audits} ta audit (${plan.name})`}</span>
        </div>
        <AuditUpload regions={REGIONS} defaultDate={defaultDate} aiAvailable={activeEngine() !== "DEMO"} />
      </div>

      <div className="card p-0">
        <h2 className="border-b border-slate-200 px-5 py-4 font-semibold">Oldingi auditlar</h2>
        {audits.length === 0 ? (
          <p className="p-6 text-sm text-slate-500">Hali audit yo&apos;q.</p>
        ) : (
          <table className="w-full text-sm">
            <thead className="bg-slate-50 text-left text-slate-500">
              <tr>
                <th className="px-5 py-2">Nomi</th><th className="px-3 py-2">Hudud, oy</th><th className="px-3 py-2 text-right">Smeta (to&apos;g&apos;ridan-to&apos;g&apos;ri)</th>
                <th className="px-3 py-2">Topilmalar</th><th className="px-3 py-2 text-right">Ortiqcha summa</th><th className="px-5 py-2">Sana</th>
              </tr>
            </thead>
            <tbody>
              {audits.map((a) => {
                const s = JSON.parse(a.stats) as AuditStats;
                return (
                  <tr key={a.id} className="border-t border-slate-100 hover:bg-slate-50">
                    <td className="px-5 py-2"><Link href={`/audit/${a.id}`} className="font-semibold text-brand-700 hover:underline">{a.name}</Link></td>
                    <td className="px-3 py-2 text-slate-600">{labelOf(REGIONS, a.region)}, {a.priceDate}</td>
                    <td className="px-3 py-2 text-right">{fmtSum(s.totals?.all ?? 0)}</td>
                    <td className="px-3 py-2">
                      <span className="mr-1 rounded bg-red-100 px-1.5 text-xs font-semibold text-red-700">{s.counts?.ERROR ?? 0}</span>
                      <span className="mr-1 rounded bg-amber-100 px-1.5 text-xs font-semibold text-amber-800">{s.counts?.WARN ?? 0}</span>
                      <span className="rounded bg-slate-100 px-1.5 text-xs font-semibold text-slate-600">{s.counts?.INFO ?? 0}</span>
                    </td>
                    <td className="px-3 py-2 text-right">{s.overpriced ? fmtSum(s.overpriced) : "—"}</td>
                    <td className="px-5 py-2 text-slate-500">{a.createdAt.toLocaleDateString("ru-RU")}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
