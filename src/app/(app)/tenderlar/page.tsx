import Link from "next/link";
import { BarChart3, Trash2 } from "lucide-react";
import { requireUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { isAdmin } from "@/lib/admin";
import { effectivePlan } from "@/lib/plans";
import { OBJECT_TYPES, REGIONS, WORK_TYPES, labelOf } from "@/lib/catalog";
import { fmtSum } from "@/lib/format";
import { deleteTenderAction } from "@/app/actions/tenders";
import { TenderAddForm, TenderImportForm } from "@/components/TenderForms";

export default async function TendersPage({ searchParams }: { searchParams: { ot?: string; wt?: string; r?: string } }) {
  const user = await requireUser();
  const [{ plan }, admin] = await Promise.all([effectivePlan(user.id), isAdmin(user.id)]);
  const where = {
    ...(searchParams.ot ? { objectType: searchParams.ot } : {}),
    ...(searchParams.wt ? { workType: searchParams.wt } : {}),
    ...(searchParams.r ? { region: searchParams.r } : {}),
  };
  const [rows, total] = plan.tenderData
    ? await Promise.all([prisma.tenderResult.findMany({ where, orderBy: { date: "desc" }, take: 200 }), prisma.tenderResult.count({ where })])
    : [[], 0];
  const opts = { objectTypes: OBJECT_TYPES, workTypes: WORK_TYPES, regions: REGIONS };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="flex items-center gap-2 text-2xl font-bold"><BarChart3 className="h-6 w-6 text-brand-600" /> O&apos;tgan tenderlar</h1>
        <p className="mt-1 max-w-3xl text-sm text-slate-600">
          G&apos;olib narxlari va chegirmalar — tender smetasida &quot;bozor qancha beradi&quot; savoliga javob. Ma&apos;lumot{" "}
          <a href="https://etender.uzex.uz/deals-list" target="_blank" rel="noreferrer" className="underline">etender.uzex.uz</a>{" "}
          bayonnomalaridan va foydalanuvchilar arxividan to&apos;planadi.
        </p>
      </div>

      {!plan.tenderData ? (
        <div className="card text-sm">Bu bo&apos;lim Broker va Pro tariflarida. <Link href="/tarif" className="font-semibold text-brand-600 underline">Tariflar</Link></div>
      ) : (
        <>
          {admin && (
            <div className="grid gap-6 lg:grid-cols-2">
              <div className="card"><h2 className="mb-3 font-semibold">Excel / CSV import</h2><TenderImportForm {...opts} /></div>
              <div className="card"><h2 className="mb-3 font-semibold">Qo&apos;lda qo&apos;shish</h2><TenderAddForm {...opts} /></div>
            </div>
          )}
          <form className="flex flex-wrap gap-2">
            <select name="ot" defaultValue={searchParams.ot ?? ""} className="input w-auto"><option value="">Barcha obyektlar</option>{OBJECT_TYPES.map((o) => <option key={o.code} value={o.code}>{o.name}</option>)}</select>
            <select name="wt" defaultValue={searchParams.wt ?? ""} className="input w-auto"><option value="">Barcha ishlar</option>{WORK_TYPES.map((o) => <option key={o.code} value={o.code}>{o.name}</option>)}</select>
            <select name="r" defaultValue={searchParams.r ?? ""} className="input w-auto"><option value="">Barcha hududlar</option>{REGIONS.map((o) => <option key={o.code} value={o.code}>{o.name}</option>)}</select>
            <button className="btn-ghost border border-slate-300">Saralash</button>
          </form>
          <div className="card overflow-x-auto p-0">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 text-left text-xs text-slate-500">
                <tr><th className="p-2">Sana</th><th className="p-2">Nomi</th><th className="p-2">Hudud</th><th className="p-2 text-right">m²</th><th className="p-2 text-right">Boshlang&apos;ich</th><th className="p-2 text-right">G&apos;olib</th><th className="p-2 text-right">Chegirma</th><th className="p-2 text-right">1 m²</th>{admin && <th />}</tr>
              </thead>
              <tbody>
                {rows.length === 0 && <tr><td colSpan={9} className="p-4 text-center text-slate-500">Hali ma&apos;lumot yo&apos;q</td></tr>}
                {rows.map((r) => (
                  <tr key={r.id} className="border-t border-slate-100">
                    <td className="whitespace-nowrap p-2">{r.date}</td>
                    <td className="p-2">
                      {r.url ? <a href={r.url} target="_blank" rel="noreferrer" className="underline">{r.title}</a> : r.title}
                      <div className="text-xs text-slate-500">{labelOf(OBJECT_TYPES, r.objectType)} · {labelOf(WORK_TYPES, r.workType)}{r.lotNumber ? ` · lot ${r.lotNumber}` : ""}</div>
                    </td>
                    <td className="p-2">{labelOf(REGIONS, r.region)}</td>
                    <td className="p-2 text-right">{r.area ?? "—"}</td>
                    <td className="whitespace-nowrap p-2 text-right">{fmtSum(r.startPrice)}</td>
                    <td className="whitespace-nowrap p-2 text-right font-semibold">{fmtSum(r.winPrice)}</td>
                    <td className="p-2 text-right">{((1 - r.winPrice / r.startPrice) * 100).toFixed(1)}%</td>
                    <td className="whitespace-nowrap p-2 text-right">{r.area ? fmtSum(r.winPrice / r.area) : "—"}</td>
                    {admin && (
                      <td className="p-2"><form action={deleteTenderAction.bind(null, r.id)}><button className="text-slate-400 hover:text-red-600" title="O'chirish"><Trash2 className="h-4 w-4" /></button></form></td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
            {total > rows.length && <p className="p-2 text-xs text-slate-500">Ko&apos;rsatildi {rows.length} / {total}</p>}
          </div>
        </>
      )}
    </div>
  );
}
