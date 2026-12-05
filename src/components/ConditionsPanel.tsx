"use client";
import { useState, useTransition } from "react";
import { updateConditionsAction } from "@/app/actions/project";
import { CONDITIONS, conditionOf, splitCodes, type CondSet } from "@/lib/conditions";
import { fmtSum } from "@/lib/format";

const fmtK = (k: number) => String(k).replace(".", ",");

/** Smeta bo'yicha ish sharoiti koeffitsiyenti (SRN 4.02.00-25, 3-ilova — qurilish, 5-ilova — ta'mirlash). */
export function ConditionsPanel({
  estimateId,
  set,
  condMain,
  condExtra,
  condReason,
  effect,
  readOnly,
}: {
  estimateId: string;
  set: CondSet;
  condMain: string;
  condExtra: string;
  condReason: string;
  /** sharoit koeffitsiyenti tufayli jami qancha oshgani (QQS bilan) */
  effect: number;
  readOnly?: boolean;
}) {
  const list = CONDITIONS.filter((c) => c.set === set);
  const mains = list.filter((c) => !c.combinable);
  const extras = list.filter((c) => c.combinable);
  const [main, setMain] = useState(condMain);
  const [extra, setExtra] = useState<string[]>(splitCodes(condExtra));
  const [reason, setReason] = useState(condReason);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [pending, start] = useTransition();
  const appendix = set === "NEW" ? "3-ilova" : "5-ilova";
  const active = [conditionOf(condMain), ...splitCodes(condExtra).map(conditionOf)].filter(Boolean);
  const total = active.reduce((a, c) => a * c!.k, 1);
  const dirty = main !== condMain || extra.join(",") !== condExtra || reason !== condReason;

  const submit = () => {
    const fd = new FormData();
    fd.set("condMain", main);
    extra.forEach((x) => fd.append("condExtra", x));
    fd.set("condReason", reason);
    start(async () => {
      try {
        await updateConditionsAction(estimateId, fd);
        setError(null);
        setSaved(true);
      } catch (e) {
        setError(e instanceof Error ? e.message : "Xato");
      }
    });
  };

  return (
    <div className="card">
      <h2 className="font-bold">Ish sharoiti koeffitsiyenti</h2>
      <p className="mt-0.5 text-xs text-slate-500">
        SRN 4.02.00-25, {appendix} ({set === "NEW" ? "qurilish ishlari" : "ta'mirlash-qurilish ishlari"}). Faqat ish haqi va mashina xarajatlariga qo&apos;llanadi.
      </p>
      {active.length > 0 ? (
        <div className="mt-2 rounded-lg bg-amber-50 p-2 text-sm text-amber-900">
          {active.map((c) => <div key={c!.code}>{c!.ref}-b. ×{fmtK(c!.k)} — {c!.name}</div>)}
          {active.length > 1 && <div className="font-semibold">Umumiy: ×{fmtK(Math.round(total * 1000) / 1000)}</div>}
          <div className="mt-1 text-xs">Smetaga ta&apos;siri: <b>+{fmtSum(effect)}</b> (QQS bilan)</div>
          {!condReason && <div className="mt-1 text-xs text-red-700">⚠ Asos ko&apos;rsatilmagan — ekspertiza koeffitsiyentni loyihada (QTL) asoslashni talab qiladi.</div>}
        </div>
      ) : (
        <p className="mt-2 text-sm text-slate-600">Qo&apos;llanmagan — odatiy sharoit (bo&apos;sh maydonda yangi qurilish).</p>
      )}
      {!readOnly && (
        <details className="mt-3 text-sm" open={!!error}>
          <summary className="cursor-pointer text-brand-600">Koeffitsiyentni tanlash</summary>
          <div className="mt-2 space-y-2">
            <label className="block text-xs text-slate-600">Asosiy sharoit (bittasi)
              <select value={main} onChange={(e) => { setMain(e.target.value); setSaved(false); }} className="input mt-0.5 text-xs">
                <option value="">— odatiy sharoit (K=1) —</option>
                {mains.map((c) => <option key={c.code} value={c.code}>{c.ref}. ×{fmtK(c.k)} — {c.name}</option>)}
              </select>
            </label>
            <div className="text-xs text-slate-600">
              Qo&apos;shimcha (boshqasi bilan birga, ko&apos;paytiriladi):
              {extras.map((c) => (
                <label key={c.code} className="mt-1 flex items-start gap-1.5">
                  <input
                    type="checkbox"
                    className="mt-0.5"
                    checked={extra.includes(c.code)}
                    onChange={(e) => { setExtra(e.target.checked ? [...extra, c.code] : extra.filter((x) => x !== c.code)); setSaved(false); }}
                  />
                  <span>{c.ref}. ×{fmtK(c.k)} — {c.name}</span>
                </label>
              ))}
            </div>
            <label className="block text-xs text-slate-600">Asos (QTL bo&apos;limi, sharoit tavsifi)
              <textarea value={reason} onChange={(e) => { setReason(e.target.value); setSaved(false); }} rows={2} className="input mt-0.5 text-xs" placeholder="Masalan: QTL 3-bo'lim, ishlab turgan maktab binosi, darslar davom etadi" />
            </label>
            {error && <p className="text-xs text-red-600">{error}</p>}
            <div className="flex items-center gap-2">
              <button onClick={submit} disabled={pending || !dirty} className="btn-ghost">{pending ? "Saqlanmoqda..." : "Qo'llash"}</button>
              {saved && !pending && !dirty && <span className="text-xs text-green-700">Qayta hisoblandi ✓</span>}
            </div>
            <p className="text-xs text-slate-500">
              Avtomatik: 46-to&apos;plam (rekonstruksiya) normalariga qo&apos;llanmaydi; shahar tor sharoiti bandlari ichki pardozlash, santexnika va elektr ishlariga qo&apos;llanmaydi.
              Demontaj va maxsus sharoitlar (balandlik, himoya vositalari) — har bir pozitsiyaning ⓘ tugmasida.
            </p>
          </div>
        </details>
      )}
    </div>
  );
}
