import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, Download, ShieldAlert, Trash2 } from "lucide-react";
import { requireUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { REGIONS, labelOf } from "@/lib/catalog";
import { fmtSum } from "@/lib/format";
import { CATEGORY_LABEL, SEVERITY_LABEL, type AuditStats, type Finding, type Severity } from "@/lib/audit";
import { deleteAuditAction } from "@/app/actions/audit";

const SEV_CLS: Record<Severity, string> = {
  ERROR: "border-red-200 bg-red-50",
  WARN: "border-amber-200 bg-amber-50",
  INFO: "border-slate-200 bg-white",
};
const SEV_BADGE: Record<Severity, string> = {
  ERROR: "bg-red-600 text-white",
  WARN: "bg-amber-500 text-white",
  INFO: "bg-slate-200 text-slate-700",
};

export default async function AuditPage({ params }: { params: { id: string } }) {
  const user = await requireUser();
  const a = await prisma.audit.findFirst({ where: { id: params.id, ownerId: user.id } });
  if (!a) notFound();
  const stats = JSON.parse(a.stats) as AuditStats;
  const findings = JSON.parse(a.findings) as Finding[];
  const order: Severity[] = ["ERROR", "WARN", "INFO"];
  const sorted = [...findings].sort((x, y) => order.indexOf(x.severity) - order.indexOf(y.severity) || Math.abs(y.impact ?? 0) - Math.abs(x.impact ?? 0));
  const inputs = JSON.parse(a.inputs) as { files?: string[] };
  const del = deleteAuditAction.bind(null, a.id);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <Link href="/audit" className="inline-flex items-center gap-1 text-sm text-slate-500 hover:text-brand-600"><ArrowLeft className="h-4 w-4" /> Auditlar</Link>
          <h1 className="mt-1 text-2xl font-bold">{a.name}</h1>
          <p className="text-sm text-slate-600">
            {labelOf(REGIONS, a.region)} · narxlar {a.priceDate} · {inputs.files?.length ?? stats.files} ta fayl · {a.createdAt.toLocaleString("ru-RU")}
          </p>
        </div>
        <div className="flex gap-2">
          <a href={`/api/audits/${a.id}/export`} className="btn-primary"><Download className="h-4 w-4" /> Excel hisobot</a>
          <form action={del}><button className="btn-ghost" title="O'chirish"><Trash2 className="h-4 w-4" /></button></form>
        </div>
      </div>

      <div className="grid gap-4 md:grid-cols-4">
        <div className="card"><p className="text-sm text-slate-500">To&apos;g&apos;ridan-to&apos;g&apos;ri xarajatlar (transportsiz)</p><p className="text-xl font-bold">{fmtSum(stats.totals.all)}</p>
          <p className="mt-1 text-xs text-slate-500">ish haqi {fmtSum(stats.totals.labor)} · mashina {fmtSum(stats.totals.machine)} · material {fmtSum(stats.totals.material)} · kabel {fmtSum(stats.totals.cable)} · uskuna {fmtSum(stats.totals.equipment)}</p></div>
        <div className="card"><p className="text-sm text-slate-500">Topilmalar</p>
          <p className="text-xl font-bold"><span className="text-red-600">{stats.counts.ERROR}</span> · <span className="text-amber-600">{stats.counts.WARN}</span> · <span className="text-slate-500">{stats.counts.INFO}</span></p>
          <p className="mt-1 text-xs text-slate-500">xato · diqqat · ma&apos;lumot</p></div>
        <div className="card"><p className="text-sm text-slate-500">Oshirilgan deb topilgan summa</p><p className="text-xl font-bold text-red-700">{fmtSum(stats.overpriced)}</p>
          <p className="mt-1 text-xs text-slate-500">jamilar xatosi + bazadan qimmat narxlar; arzon: {fmtSum(stats.underpriced)}</p></div>
        <div className="card"><p className="text-sm text-slate-500">Bazada tekshirilgan narxlar</p><p className="text-xl font-bold">{stats.inBase} / {stats.resources}</p>
          <p className="mt-1 text-xs text-slate-500">{stats.normsUsed} ta ERSN me&apos;yori ishlatilgan</p></div>
      </div>

      {a.aiError && <p className="rounded-lg bg-amber-50 p-3 text-sm text-amber-800">{a.aiError}</p>}

      <div className="space-y-2">
        {sorted.length === 0 && <div className="card text-sm text-green-700">Qoidalar bo&apos;yicha muammo topilmadi.</div>}
        {sorted.map((f, i) => (
          <div key={i} className={`rounded-lg border p-3 text-sm ${SEV_CLS[f.severity]}`}>
            <div className="flex flex-wrap items-center gap-2">
              <span className={`rounded px-1.5 py-0.5 text-xs font-bold ${SEV_BADGE[f.severity]}`}>{SEVERITY_LABEL[f.severity]}</span>
              <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">{CATEGORY_LABEL[f.category]}{f.category === "AI" && a.aiEngine ? ` (${a.aiEngine})` : ""}</span>
              <span className="font-semibold">{f.title}</span>
              {f.impact != null && Math.abs(f.impact) >= 1 && (
                <span className={`ml-auto whitespace-nowrap font-semibold ${f.impact > 0 ? "text-red-700" : "text-green-700"}`}>{f.impact > 0 ? "+" : ""}{fmtSum(f.impact)} so&apos;m</span>
              )}
            </div>
            <p className="mt-1 text-slate-700">{f.detail}</p>
            {f.file && <p className="mt-1 text-xs text-slate-500">{f.file}</p>}
          </div>
        ))}
      </div>

      <p className="flex items-start gap-2 text-xs text-slate-500">
        <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" />
        Audit avtomatik tekshiruv: topilmalar smetachi tomonidan ko&apos;rib chiqilishi kerak. Narxlar platforma bazasidagi narxlar bilan solishtirildi
        (hudud koeffitsiyenti hisobga olingan). AI topilmalari maslahat xarakterida.
      </p>
    </div>
  );
}
