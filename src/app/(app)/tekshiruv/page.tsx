import Link from "next/link";
import { notFound } from "next/navigation";
import { ShieldCheck } from "lucide-react";
import { requireUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { computeTotals } from "@/lib/calc";
import { fmtSum } from "@/lib/format";
import { OBJECT_TYPES, REGIONS, labelOf } from "@/lib/catalog";
import { isReviewer, REVIEW_CLS, REVIEW_LABEL } from "@/lib/review";

/** Platforma smetachisi: Pro Max smetalari navbati. */
export default async function ReviewQueuePage() {
  const s = await requireUser();
  const me = await prisma.user.findUnique({ where: { id: s.id }, select: { role: true } });
  if (!isReviewer(me?.role)) notFound();

  const include = {
    items: true,
    project: { select: { id: true, name: true, objectType: true, region: true, owner: { select: { name: true, email: true, phone: true } } } },
  } as const;
  const [queue, recent] = await Promise.all([
    prisma.estimate.findMany({ where: { reviewStatus: "PENDING" }, orderBy: { submittedAt: "asc" }, include }),
    prisma.estimate.findMany({ where: { reviewStatus: { in: ["APPROVED", "RETURNED"] }, submittedAt: { not: null } }, orderBy: { reviewedAt: "desc" }, take: 30, include }),
  ]);

  const Row = ({ e }: { e: (typeof queue)[number] }) => (
    <tr className="border-t border-slate-100">
      <td className="p-2">
        <Link href={`/projects/${e.project.id}?v=${e.version}`} className="font-semibold text-brand-700 hover:underline">{e.project.name}</Link>
        <div className="text-xs text-slate-500">v{e.version} · {labelOf(OBJECT_TYPES, e.project.objectType)} · {labelOf(REGIONS, e.project.region)}</div>
      </td>
      <td className="p-2 text-xs">{e.project.owner.name}<div className="text-slate-500">{e.project.owner.email} {e.project.owner.phone ?? ""}</div></td>
      <td className="p-2 text-right">{fmtSum(computeTotals(e.items, e).total)}</td>
      <td className="p-2 text-xs">{e.submittedAt?.toLocaleString("ru-RU")}</td>
      <td className="p-2">
        <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${REVIEW_CLS[e.reviewStatus]}`}>{REVIEW_LABEL[e.reviewStatus]}</span>
        {e.reviewerName && e.reviewStatus !== "PENDING" && <div className="text-xs text-slate-500">{e.reviewerName}, {e.reviewedAt?.toLocaleDateString("ru-RU")}</div>}
      </td>
    </tr>
  );

  return (
    <div className="space-y-6">
      <h1 className="flex items-center gap-2 text-2xl font-bold"><ShieldCheck className="h-6 w-6 text-brand-600" /> Smetalar tekshiruvi</h1>
      <p className="text-sm text-slate-600">
        Pro Max foydalanuvchilari yuborgan smetalar. Smetani oching, hajmlar, me&apos;yor kodlari, narxlar va koeffitsiyentlarni tekshiring,
        so&apos;ng o&apos;ng paneldagi &quot;Tasdiq va javobgarlik&quot; bo&apos;limida tasdiqlang yoki izoh bilan qaytaring.
      </p>
      <section className="card p-0">
        <h2 className="p-3 font-semibold">Navbatda ({queue.length})</h2>
        <table className="w-full text-sm">
          <tbody>
            {queue.length === 0 && <tr><td className="p-3 text-slate-500">Tekshiruvda smeta yo&apos;q</td></tr>}
            {queue.map((e) => <Row key={e.id} e={e} />)}
          </tbody>
        </table>
      </section>
      <section className="card p-0">
        <h2 className="p-3 font-semibold">Oxirgi qarorlar</h2>
        <table className="w-full text-sm">
          <tbody>
            {recent.length === 0 && <tr><td className="p-3 text-slate-500">Hali yo&apos;q</td></tr>}
            {recent.map((e) => <Row key={e.id} e={e} />)}
          </tbody>
        </table>
      </section>
    </div>
  );
}
