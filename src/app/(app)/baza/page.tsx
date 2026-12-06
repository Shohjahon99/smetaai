import { notFound } from "next/navigation";
import Link from "next/link";
import { Database } from "lucide-react";
import { requireUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { REGIONS, labelOf, sectionName } from "@/lib/catalog";
import { fmtSum } from "@/lib/format";
import { BazaUpload } from "@/components/BazaUpload";

const KIND: Record<string, string> = { LABOR: "Ish haqi", MACHINE: "Mashina", MATERIAL: "Material", CABLE: "Kabel", EQUIPMENT: "Uskuna" };

export default async function BazaPage({ searchParams }: { searchParams: { q?: string; t?: string } }) {
  const session = await requireUser();
  const me = await prisma.user.findUnique({ where: { id: session.id }, select: { role: true } });
  if (me?.role !== "ADMIN") notFound();

  const q = (searchParams.q ?? "").trim();
  const tab = searchParams.t === "res" ? "res" : "norm";
  const [normStats, resStats, sources] = await Promise.all([
    prisma.normItem.groupBy({ by: ["source", "priceRegion", "priceDate"], _count: true }),
    prisma.resourcePrice.groupBy({ by: ["kind", "region", "priceDate"], _count: true }),
    prisma.resourcePrice.groupBy({ by: ["source", "region", "priceDate"], _count: true, orderBy: { priceDate: "desc" } }),
  ]);
  const like = q ? { contains: q } : undefined;
  const norms = tab === "norm"
    ? await prisma.normItem.findMany({
        where: like ? { OR: [{ code: like }, { name: like }] } : undefined,
        orderBy: [{ source: "desc" }, { code: "asc" }],
        take: 100,
      })
    : [];
  const resources = tab === "res"
    ? await prisma.resourcePrice.findMany({
        where: like ? { OR: [{ code: like }, { name: like }] } : undefined,
        orderBy: [{ kind: "asc" }, { name: "asc" }],
        take: 100,
      })
    : [];
  const ersn = normStats.filter((s) => s.source === "ERSN").reduce((a, s) => a + s._count, 0);
  const srn = normStats.filter((s) => s.source === "SRN").reduce((a, s) => a + s._count, 0);
  const demo = normStats.filter((s) => s.source !== "ERSN" && s.source !== "SRN").reduce((a, s) => a + s._count, 0);
  const resTotal = resStats.reduce((a, s) => a + s._count, 0);
  const now = new Date();
  const defaultDate = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="flex items-center gap-2 text-2xl font-bold"><Database className="h-6 w-6 text-brand-600" /> Me&apos;yoriy baza</h1>
        <p className="mt-1 text-sm text-slate-600">
          AI smeta tuzganda shu bazadagi ERSN me&apos;yorlari va resurs narxlariga bog&apos;laydi. Baza qancha katta bo&apos;lsa, smeta shuncha aniq.
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Stat label="ERSN me'yorlari" value={ersn} hint={normStats.filter((s) => s.source === "ERSN").map((s) => `${labelOf(REGIONS, s.priceRegion)} ${s.priceDate}: ${s._count}`).join(" · ")} />
        <Stat label="SRN resurs normalari" value={srn} hint="tmsiti.uz, 27 to'plam — AI kerakli me'yorni qidiruv orqali tanlaydi" />
        <Stat label="Resurs narxlari" value={resTotal} hint={Object.entries(resStats.reduce<Record<string, number>>((a, s) => ((a[s.kind] = (a[s.kind] ?? 0) + s._count), a), {})).map(([k, v]) => `${KIND[k] ?? k}: ${v}`).join(" · ")} />
        <Stat label="Yiriklashtirilgan (DEMO) me'yorlar" value={demo} hint="ERSN da mos pozitsiya bo'lmasa ishlatiladi" />
      </div>

      <div className="card space-y-3">
        <h2 className="font-bold">Bazani haqiqiy smetalardan to&apos;ldirish</h2>
        <p className="text-sm text-slate-600">
          Ekspertizadan o&apos;tgan smeta papkasini tanlang: <b>bv*.xlsx</b> (lokal resurs vedomosti, Forma 5) dan ERSN kodlari va 1 birlikka resurs
          tarkibi, <b>*_vrmu.xlsx / r*.xlsx</b> (lokal resurs smetasi) dan joriy narxlar olinadi. Bir xil nom va birlikdagi narx shu hudud va oy uchun
          yangilanadi. Fayllar serverda saqlanmaydi.
        </p>
        <BazaUpload regions={REGIONS} defaultDate={defaultDate} />
        {sources.length > 0 && (
          <div className="text-xs text-slate-500">
            <b>Manbalar:</b> {sources.map((s) => `${s.source || "—"} (${labelOf(REGIONS, s.region)}, ${s.priceDate}: ${s._count} narx)`).join(" · ")}
          </div>
        )}
      </div>

      <div className="card space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex gap-1 text-sm">
            <Link href={`/baza?t=norm${q ? `&q=${encodeURIComponent(q)}` : ""}`} className={`rounded px-3 py-1 ${tab === "norm" ? "bg-brand-600 text-white" : "bg-slate-100"}`}>Me&apos;yorlar</Link>
            <Link href={`/baza?t=res${q ? `&q=${encodeURIComponent(q)}` : ""}`} className={`rounded px-3 py-1 ${tab === "res" ? "bg-brand-600 text-white" : "bg-slate-100"}`}>Resurs narxlari</Link>
          </div>
          <form className="flex gap-2">
            <input type="hidden" name="t" value={tab} />
            <input name="q" defaultValue={q} placeholder="Kod yoki nom bo'yicha qidirish" className="input w-72" />
            <button className="btn-ghost">Qidirish</button>
          </form>
        </div>
        <div className="overflow-x-auto">
          {tab === "norm" ? (
            <table className="w-full text-sm">
              <thead className="text-left text-xs uppercase text-slate-500">
                <tr><th className="py-2">Kod</th><th>Nomi</th><th>Bo&apos;lim</th><th>Birlik</th><th className="text-right">Ish haqi</th><th className="text-right">Mashina</th><th className="text-right">Material</th><th>Narx</th></tr>
              </thead>
              <tbody>
                {norms.map((n) => (
                  <tr key={n.code} className="border-t border-slate-100 align-top">
                    <td className="py-1.5 pr-2 font-mono text-xs">{n.code}{!n.complete && <span title="Tarkibdagi ba'zi resurslarga narx topilmagan" className="text-amber-600"> ⚠</span>}</td>
                    <td className="pr-2">{n.name}</td>
                    <td className="pr-2 text-xs text-slate-500">{sectionName(n.section)}</td>
                    <td className="pr-2">{n.unit}</td>
                    <td className="whitespace-nowrap text-right">{fmtSum(n.laborUnit)}</td>
                    <td className="whitespace-nowrap text-right">{fmtSum(n.machineUnit)}</td>
                    <td className="whitespace-nowrap text-right">{fmtSum(n.materialUnit)}</td>
                    <td className="whitespace-nowrap pl-2 text-xs text-slate-500">{n.source} · {n.priceRegion} {n.priceDate}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <table className="w-full text-sm">
              <thead className="text-left text-xs uppercase text-slate-500">
                <tr><th className="py-2">Kod</th><th>Nomi</th><th>Turi</th><th>Birlik</th><th className="text-right">Narx, so&apos;m</th><th>Hudud, oy</th><th>Manba</th></tr>
              </thead>
              <tbody>
                {resources.map((r) => (
                  <tr key={r.id} className="border-t border-slate-100 align-top">
                    <td className="py-1.5 pr-2 font-mono text-xs">{r.code}</td>
                    <td className="pr-2">{r.name}</td>
                    <td className="pr-2 text-xs">{KIND[r.kind] ?? r.kind}{r.project ? " · loyiha" : ""}</td>
                    <td className="pr-2">{r.unit}</td>
                    <td className="whitespace-nowrap text-right">{fmtSum(r.price)}</td>
                    <td className="whitespace-nowrap pl-2 text-xs text-slate-500">{r.region} {r.priceDate}</td>
                    <td className="pl-2 text-xs text-slate-500">{r.source}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
          <p className="mt-2 text-xs text-slate-500">Ko&apos;pi bilan 100 ta qator ko&apos;rsatiladi — aniqroq qidiring.</p>
        </div>
      </div>
    </div>
  );
}

function Stat({ label, value, hint }: { label: string; value: number; hint?: string }) {
  return (
    <div className="card">
      <p className="text-sm text-slate-500">{label}</p>
      <p className="text-3xl font-bold text-brand-900">{value.toLocaleString("ru-RU")}</p>
      {hint && <p className="mt-1 text-xs text-slate-500">{hint}</p>}
    </div>
  );
}
