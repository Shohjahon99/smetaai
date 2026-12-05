"use client";
import { useState, useTransition } from "react";
import { Gavel } from "lucide-react";
import { saveTenderAction } from "@/app/actions/project";
import { fmtSum } from "@/lib/format";
import { BREAKEVEN_CONTRACTOR_PCT } from "@/lib/calc";

/** Tender narx strategiyasi (TZ B-04). Hisob calc.tenderStrategy bilan bir xil formulada. */
export function TenderPanel({
  projectId,
  total,
  minimum,
  area,
  tender,
  breakevenPct,
  profitPct,
}: {
  projectId: string;
  total: number;
  minimum: number;
  area: number | null;
  tender: { lotNumber: string | null; platform: string | null; discountPct: number; bidAmount: number | null; result: string; note: string } | null;
  breakevenPct: number | null;
  profitPct: number | null;
}) {
  const [discount, setDiscount] = useState(tender?.discountPct ?? 5);
  const [pending, start] = useTransition();
  const [saved, setSaved] = useState(false);
  const bid = total * (1 - discount / 100);
  const margin = bid - minimum;
  const maxSafe = total > 0 ? Math.max(0, (1 - minimum / total) * 100) : 0;
  const safe = bid >= minimum;
  const own = breakevenPct != null;
  const target = profitPct ? minimum * (1 + profitPct / 100) : null;
  const maxTargetDiscount = target && total > 0 ? Math.max(0, (1 - target / total) * 100) : null;

  return (
    <div className="card space-y-4 border-accent-500/40">
      <h2 className="flex items-center gap-2 font-bold"><Gavel className="h-5 w-5 text-accent-500" /> Tender narx strategiyasi</h2>
      <div>
        <div className="flex justify-between text-sm">
          <span>Smeta narxidan chegirma</span>
          <b>{discount.toFixed(1)}%</b>
        </div>
        <input type="range" min={0} max={30} step={0.5} value={discount} onChange={(e) => setDiscount(Number(e.target.value))} className="w-full accent-amber-500" />
        <p className="text-xs text-slate-500">
          Zararsiz maksimal chegirma: <b>{maxSafe.toFixed(1)}%</b>
          {maxTargetDiscount != null && <> · {profitPct}% foyda bilan: <b>{maxTargetDiscount.toFixed(1)}%</b></>}
        </p>
      </div>
      <dl className="space-y-1.5 text-sm">
        <div className="flex justify-between"><dt>Smeta narxi</dt><dd className="font-semibold">{fmtSum(total)}</dd></div>
        <div className="flex justify-between text-base"><dt className="font-semibold">Tavsiya etiladigan taklif</dt><dd className="font-bold text-accent-600">{fmtSum(bid)}</dd></div>
        <div className="flex justify-between">
          <dt title="Pudratchi xarajatlari 17% o'rniga kompaniyaning haqiqiy ustama xarajatlari olinadi (foydasiz).">
            Zarar chegarasi (ustama {own ? breakevenPct : BREAKEVEN_CONTRACTOR_PCT}%{own ? "" : ", taxmin"}) ⓘ
          </dt>
          <dd>{fmtSum(minimum)}</dd>
        </div>
        {target != null && (
          <div className="flex justify-between text-slate-600"><dt>Maqsadli narx (+{profitPct}% foyda)</dt><dd>{fmtSum(target)}</dd></div>
        )}
        <div className={`flex justify-between ${safe ? "text-green-700" : "text-red-700"}`}>
          <dt>Kutilgan foyda</dt><dd className="font-semibold">{fmtSum(margin)}</dd>
        </div>
        {area && <div className="flex justify-between text-slate-600"><dt>1 m² narxi (taklif)</dt><dd>{fmtSum(bid / area)}</dd></div>}
      </dl>
      {!safe && <p className="rounded bg-red-50 p-2 text-xs text-red-700">Diqqat: bu narxda ish zarar bilan bajariladi.</p>}
      {!own && (
        <p className="rounded bg-amber-50 p-2 text-xs text-amber-800">
          {BREAKEVEN_CONTRACTOR_PCT}% — umumiy taxmin. Kompaniyangizning haqiqiy ustama xarajatlari va kerakli foydani{" "}
          <a href="/sozlamalar" className="font-semibold underline">sozlamalarda</a> kiriting — zarar chegarasi aniq hisoblanadi.
        </p>
      )}

      <form
        action={(fd) => {
          fd.set("discountPct", String(discount));
          if (!fd.get("bidAmount")) fd.set("bidAmount", String(Math.round(bid)));
          start(async () => { await saveTenderAction(projectId, fd); setSaved(true); });
        }}
        className="space-y-2 border-t border-slate-200 pt-4"
      >
        <p className="text-sm font-semibold">Tender arxivi</p>
        <div className="grid grid-cols-2 gap-2">
          <input name="lotNumber" defaultValue={tender?.lotNumber ?? ""} placeholder="Lot raqami" className="input" />
          <input name="platform" defaultValue={tender?.platform ?? "xarid.uzex.uz"} placeholder="Maydoncha" className="input" />
        </div>
        <input name="bidAmount" defaultValue={tender?.bidAmount ? String(Math.round(tender.bidAmount)) : ""} placeholder={`Berilgan narx (bo'sh — ${fmtSum(bid)})`} className="input" />
        <select name="result" defaultValue={tender?.result ?? "PENDING"} className="input">
          <option value="PENDING">Natija kutilmoqda</option>
          <option value="WON">Yutildi</option>
          <option value="LOST">Yutqazildi</option>
        </select>
        <textarea name="note" defaultValue={tender?.note ?? ""} placeholder="Izoh (raqobatchi narxi va h.k.)" rows={2} className="input" />
        <button className="btn-ghost w-full" disabled={pending}>{pending ? "Saqlanmoqda..." : saved ? "Saqlandi ✓" : "Saqlash"}</button>
      </form>
    </div>
  );
}
