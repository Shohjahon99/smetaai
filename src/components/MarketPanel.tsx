import Link from "next/link";
import { BarChart3, Lock } from "lucide-react";
import { fmtSum } from "@/lib/format";
import type { MarketStats } from "@/lib/tender-market";

const SCOPE = { REGION: "shu hudud, shu turdagi obyektlar", COUNTRY: "respublika, shu turdagi obyektlar", WORKTYPE: "respublika, shu ish turi" };

/** O'tgan tenderlar bilan solishtirish (Broker/Pro). */
export function MarketPanel({ stats, locked, total, area }: { stats: MarketStats | null; locked: boolean; total: number; area: number | null }) {
  if (locked) {
    return (
      <div className="card border-dashed text-sm text-slate-600">
        <h2 className="mb-1 flex items-center gap-2 font-bold"><Lock className="h-4 w-4" /> O&apos;tgan tenderlar bozori</h2>
        G&apos;oliblar odatda qancha chegirma bergani va 1 m² narxi — Broker va Pro tariflarida.{" "}
        <Link href="/tarif" className="font-semibold text-brand-600 underline">Tariflar</Link>
      </div>
    );
  }
  if (!stats) {
    return (
      <div className="card text-sm text-slate-600">
        <h2 className="mb-1 flex items-center gap-2 font-bold"><BarChart3 className="h-4 w-4" /> O&apos;tgan tenderlar bozori</h2>
        Bu turdagi obyektlar bo&apos;yicha hali yetarli ma&apos;lumot yo&apos;q (kamida 3 ta tender kerak).{" "}
        <Link href="/tenderlar" className="text-brand-600 underline">Tenderlar bazasi</Link>
      </div>
    );
  }
  const myM2 = area ? total / area : null;
  const pos = myM2 && stats.perM2 ? (myM2 < stats.perM2.p25 ? "past" : myM2 > stats.perM2.p75 ? "yuqori" : "o'rtacha") : null;
  return (
    <div className="card space-y-3 text-sm">
      <h2 className="flex items-center gap-2 font-bold"><BarChart3 className="h-5 w-5 text-brand-600" /> O&apos;tgan tenderlar bozori</h2>
      <p className="text-xs text-slate-500">{stats.n} ta tender · {SCOPE[stats.scope]} · oxirgi 3 yil</p>
      <dl className="space-y-1.5">
        {stats.discount && (
          <div className="flex justify-between gap-2" title="1 − g'olib narxi / boshlang'ich narx">
            <dt>G&apos;olib chegirmasi (mediana)</dt>
            <dd className="font-semibold">{stats.discount.median.toFixed(1)}% <span className="font-normal text-slate-500">({stats.discount.p25.toFixed(1)}–{stats.discount.p75.toFixed(1)}%)</span></dd>
          </div>
        )}
        {stats.perM2 && (
          <div className="flex justify-between gap-2">
            <dt>1 m² g&apos;olib narxi (mediana)</dt>
            <dd className="font-semibold">{fmtSum(stats.perM2.median)}</dd>
          </div>
        )}
        {stats.perM2 && <p className="text-xs text-slate-500">Oraliq (25–75%): {fmtSum(stats.perM2.p25)} – {fmtSum(stats.perM2.p75)}, {stats.perM2.n} ta namuna</p>}
        {myM2 && stats.perM2 && (
          <div className={`flex justify-between gap-2 ${pos === "yuqori" ? "text-amber-700" : pos === "past" ? "text-sky-700" : "text-green-700"}`}>
            <dt>Sizning smeta 1 m²</dt><dd className="font-semibold">{fmtSum(myM2)} — {pos}</dd>
          </div>
        )}
        {stats.bidders != null && <div className="flex justify-between"><dt>O&apos;rtacha ishtirokchilar</dt><dd>{stats.bidders.toFixed(1)}</dd></div>}
      </dl>
      <ul className="space-y-1 border-t border-slate-100 pt-2 text-xs text-slate-600">
        {stats.recent.map((r, i) => (
          <li key={i} className="flex justify-between gap-2">
            <span className="truncate" title={r.title}>
              {r.url ? <a href={r.url} target="_blank" rel="noreferrer" className="underline">{r.title}</a> : r.title}
            </span>
            <span className="whitespace-nowrap">−{((1 - r.winPrice / r.startPrice) * 100).toFixed(1)}%</span>
          </li>
        ))}
      </ul>
      <p className="text-xs text-slate-400">Har tender o&apos;ziga xos — bu faqat yo&apos;nalish, kafolat emas.</p>
    </div>
  );
}
