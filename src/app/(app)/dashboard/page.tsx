import Link from "next/link";
import { FolderOpen, Gavel, HardHat, Trophy } from "lucide-react";
import { requireUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { computeTotals } from "@/lib/calc";
import { REVIEW_CLS, REVIEW_LABEL } from "@/lib/review";
import { fmtMln } from "@/lib/format";
import { OBJECT_TYPES, REGIONS, labelOf } from "@/lib/catalog";

const STATUS: Record<string, [string, string]> = {
  DRAFT: ["Qoralama", "bg-slate-100 text-slate-700"],
  PROCESSING: ["AI ishlamoqda", "bg-blue-100 text-blue-700"],
  READY: ["Tayyor", "bg-green-100 text-green-700"],
  FAILED: ["Xato", "bg-red-100 text-red-700"],
};

export default async function Dashboard() {
  const user = await requireUser();
  const projects = await prisma.project.findMany({
    where: { ownerId: user.id },
    orderBy: { updatedAt: "desc" },
    include: {
      tender: true,
      estimates: { orderBy: { version: "desc" }, take: 1, include: { items: true } },
    },
  });

  const tenders = projects.filter((p) => p.tender);
  const won = tenders.filter((p) => p.tender?.result === "WON").length;
  const lost = tenders.filter((p) => p.tender?.result === "LOST").length;

  return (
    <div className="space-y-6">
      <div className="grid gap-4 md:grid-cols-3">
        <div className="card flex items-center gap-4">
          <FolderOpen className="h-8 w-8 text-brand-500" />
          <div><p className="text-sm text-slate-500">Loyihalar</p><p className="text-2xl font-bold">{projects.length}</p></div>
        </div>
        <div className="card flex items-center gap-4">
          <Gavel className="h-8 w-8 text-accent-500" />
          <div><p className="text-sm text-slate-500">Tenderlar</p><p className="text-2xl font-bold">{tenders.length}</p></div>
        </div>
        <div className="card flex items-center gap-4">
          <Trophy className="h-8 w-8 text-green-600" />
          <div>
            <p className="text-sm text-slate-500">Yutilgan / yutqazilgan</p>
            <p className="text-2xl font-bold">{won} / {lost}{won + lost > 0 && <span className="ml-2 text-sm font-medium text-slate-500">({Math.round((won / (won + lost)) * 100)}%)</span>}</p>
          </div>
        </div>
      </div>

      <div className="card p-0">
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
          <h1 className="text-lg font-bold">Smetalar</h1>
        </div>
        {projects.length === 0 ? (
          <div className="p-10 text-center">
            <p className="text-slate-600">Hali smeta yo'q.</p>
            <Link href="/projects/new" className="btn-primary mt-4">Birinchi smetani yaratish</Link>
          </div>
        ) : (
          <table className="w-full text-sm">
            <thead className="bg-slate-50 text-left text-slate-500">
              <tr>
                <th className="px-5 py-3">Loyiha</th>
                <th className="px-3 py-3">Rejim</th>
                <th className="px-3 py-3">Obyekt</th>
                <th className="px-3 py-3">Hudud</th>
                <th className="px-3 py-3 text-right">Smeta narxi</th>
                <th className="px-3 py-3">Holat</th>
                <th className="px-5 py-3">Yangilangan</th>
              </tr>
            </thead>
            <tbody>
              {projects.map((p) => {
                const est = p.estimates[0];
                const total = est ? computeTotals(est.items, est).total : null;
                const [st, cls] = STATUS[p.status] ?? STATUS.DRAFT;
                return (
                  <tr key={p.id} className="border-t border-slate-100 hover:bg-slate-50">
                    <td className="px-5 py-3"><Link href={`/projects/${p.id}`} className="font-semibold text-brand-700 hover:underline">{p.name}</Link></td>
                    <td className="px-3 py-3">
                      {p.mode === "PRO"
                        ? <span className="inline-flex items-center gap-1 text-brand-600"><HardHat className="h-4 w-4" />Pro</span>
                        : <span className="inline-flex items-center gap-1 text-accent-600"><Gavel className="h-4 w-4" />Tender</span>}
                    </td>
                    <td className="px-3 py-3 text-slate-600">{labelOf(OBJECT_TYPES, p.objectType)}</td>
                    <td className="px-3 py-3 text-slate-600">{labelOf(REGIONS, p.region)}</td>
                    <td className="px-3 py-3 text-right font-semibold">{total !== null ? `${fmtMln(total)} so'm` : "—"}</td>
                    <td className="px-3 py-3"><span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${cls}`}>{st}</span>
                      {est?.reviewStatus && <span className={`ml-1 rounded-full px-2 py-0.5 text-xs font-semibold ${REVIEW_CLS[est.reviewStatus]}`}>{REVIEW_LABEL[est.reviewStatus]}</span>}</td>
                    <td className="px-5 py-3 text-slate-500">{p.updatedAt.toLocaleDateString("ru-RU")}</td>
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
