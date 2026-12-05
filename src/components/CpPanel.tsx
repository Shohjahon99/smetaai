"use client";
import { useMemo, useState, useTransition } from "react";
import { updateCpAction } from "@/app/actions/project";
import {
  TEMP_TYPES, WINTER_TYPES, WINTER_REGIONS, cpSetFor, defaultCpSettings, fmtP, resolveCp,
  winterDaysIn, winterPeriodDays, winterRegionOf, winterTypeOf, type CpSettings, type ProjectInfo,
} from "@/lib/overheads";
import { fmtSum } from "@/lib/format";

/** Cp: vaqtinchalik bino va inshootlar (ShNK 4.09.06) + qishki qo'shimcha xarajatlar (ShNK 4.07.01-19). */
export function CpPanel({
  estimateId,
  project,
  settings,
  tempSum,
  winterSum,
  readOnly,
}: {
  estimateId: string;
  project: ProjectInfo;
  settings: CpSettings;
  tempSum: number;
  winterSum: number;
  readOnly?: boolean;
}) {
  const [s, setS] = useState<CpSettings>(settings);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [pending, start] = useTransition();
  const [calcStart, setCalcStart] = useState("");
  const [calcMonths, setCalcMonths] = useState("");

  const current = resolveCp(project, settings);
  const preview = useMemo(() => resolveCp(project, s), [project, s]);
  const rec = defaultCpSettings(project);
  const set = cpSetFor(project.workType);
  const dirty = JSON.stringify(s) !== JSON.stringify(settings);
  const reg = winterRegionOf(s.winterRegion || project.region);
  const wt = winterTypeOf(s.winterType);
  const upd = (p: Partial<CpSettings>) => { setS({ ...s, ...p }); setSaved(false); };

  // tavsiya etilgan jadval avval chiqadi
  const tempOpts = [...TEMP_TYPES].sort((a, b) => Number(b.set === set) - Number(a.set === set));
  const winterOpts = [...WINTER_TYPES].sort((a, b) => Number(b.set === set) - Number(a.set === set));

  const submit = () => {
    const fd = new FormData();
    fd.set("tempType", s.tempType);
    fd.set("tempManual", String(s.tempManual));
    fd.set("winterType", s.winterType);
    fd.set("winterManual", String(s.winterManual));
    if (s.winterNet) fd.set("winterNet", "on");
    fd.set("winterRegion", s.winterRegion);
    fd.set("winterDays", s.winterDays == null ? "" : String(s.winterDays));
    start(async () => {
      try {
        await updateCpAction(estimateId, fd);
        setError(null);
        setSaved(true);
      } catch (e) {
        setError(e instanceof Error ? e.message : "Xato");
      }
    });
  };

  const daysFromCalc = reg ? winterDaysIn(reg, calcStart, Number(calcMonths.replace(",", "."))) : 0;

  return (
    <div className="card">
      <h2 className="font-bold">Vaqtinchalik bino va qishki xarajat</h2>
      <p className="mt-0.5 text-xs text-slate-500">
        Cp (ShNK 4.01.16-09) — uskunasiz qurilish-montaj xarajatidan %. Pudratchi ustamasi bazasiga ham kiradi.
      </p>
      <div className="mt-2 space-y-1.5 text-sm">
        <div>
          <div className="flex justify-between"><span>Vaqtinchalik bino ({fmtP(current.tempPct)}%)</span><b>{fmtSum(tempSum)}</b></div>
          <div className="text-xs text-slate-500">{current.tempText || "hisoblanmaydi"}</div>
        </div>
        <div>
          <div className="flex justify-between"><span>Qishki xarajat ({fmtP(current.winterPct)}%)</span><b>{fmtSum(winterSum)}</b></div>
          <div className="text-xs text-slate-500">{current.winterText || "hisoblanmaydi"}</div>
        </div>
        {current.notes.map((n) => <p key={n} className="text-xs text-amber-700">⚠ {n}</p>)}
      </div>

      {!readOnly && (
        <details className="mt-3 text-sm" open={!!error}>
          <summary className="cursor-pointer text-brand-600">Sozlash</summary>
          <div className="mt-2 space-y-2 text-xs text-slate-600">
            <label className="block">Vaqtinchalik bino (ShNK 4.09.06)
              <select value={s.tempType} onChange={(e) => upd({ tempType: e.target.value })} className="input mt-0.5 text-xs">
                <option value="">— hisoblanmaydi —</option>
                <option value="MANUAL">Qo&apos;lda % kiritish</option>
                {tempOpts.map((t) => (
                  <option key={t.code} value={t.code}>
                    {t.set === "REPAIR" ? "[ta'mir] " : ""}{t.name} — {fmtP(t.pct)}%{t.code === rec.tempType ? " ★" : ""}
                  </option>
                ))}
              </select>
            </label>
            {s.tempType === "MANUAL" && (
              <label className="block">Foiz
                <input value={s.tempManual} onChange={(e) => upd({ tempManual: Number(e.target.value.replace(",", ".")) || 0 })} className="input mt-0.5 text-xs" />
              </label>
            )}

            <label className="block">Qishki xarajat (ShNK 4.07.01-19)
              <select value={s.winterType} onChange={(e) => upd({ winterType: e.target.value })} className="input mt-0.5 text-xs">
                <option value="">— hisoblanmaydi —</option>
                <option value="MANUAL">Qo&apos;lda % kiritish</option>
                {winterOpts.map((w) => (
                  <option key={w.code} value={w.code}>
                    {w.set === "REPAIR" ? "[ta'mir] " : ""}{w.name} — {fmtP(w.z1)}/{fmtP(w.z2)}%{w.code === rec.winterType ? " ★" : ""}
                  </option>
                ))}
              </select>
            </label>
            {s.winterType === "MANUAL" && (
              <label className="block">Foiz
                <input value={s.winterManual} onChange={(e) => upd({ winterManual: Number(e.target.value.replace(",", ".")) || 0 })} className="input mt-0.5 text-xs" />
              </label>
            )}
            {wt?.netMult && (
              <label className="flex items-start gap-1.5">
                <input type="checkbox" className="mt-0.5" checked={s.winterNet} onChange={(e) => upd({ winterNet: e.target.checked })} />
                <span>Loyihada tashqi tarmoqlar va obodonlashtirish ham bor (×{fmtP(wt.netMult)})</span>
              </label>
            )}
            {s.winterType && s.winterType !== "MANUAL" && (
              <>
                <label className="block">Harorat zonasi hududi (1-ilova)
                  <select value={s.winterRegion} onChange={(e) => upd({ winterRegion: e.target.value })} className="input mt-0.5 text-xs">
                    <option value="">Loyiha hududi{winterRegionOf(project.region) ? ` (${winterRegionOf(project.region)!.name})` : ""}</option>
                    {WINTER_REGIONS.map((r) => (
                      <option key={r.code} value={r.code}>
                        {r.name} — {r.zone ? `${r.zone === 1 ? "I" : "II"} zona, ${r.start}–${r.end}, ×${fmtP(r.coef)}` : "qishki xarajat yo'q"}
                      </option>
                    ))}
                  </select>
                </label>
                {reg && reg.zone !== 0 && (
                  <div className="rounded-lg bg-slate-50 p-2">
                    <label className="block">Qurilishga to&apos;g&apos;ri keladigan qish kunlari (bo&apos;sh — yillik me&apos;yor, qurilish ≥ 1 yil)
                      <input
                        value={s.winterDays ?? ""}
                        onChange={(e) => upd({ winterDays: e.target.value.trim() === "" ? null : Math.max(0, Math.round(Number(e.target.value) || 0)) })}
                        className="input mt-0.5 text-xs"
                        placeholder={`hudud qish davri: ${winterPeriodDays(reg)} kun`}
                      />
                    </label>
                    <div className="mt-1.5 flex flex-wrap items-end gap-1.5">
                      <label>Boshlanishi<input type="date" value={calcStart} onChange={(e) => setCalcStart(e.target.value)} className="input mt-0.5 text-xs" /></label>
                      <label className="w-20">Oy<input value={calcMonths} onChange={(e) => setCalcMonths(e.target.value)} className="input mt-0.5 text-xs" placeholder="8" /></label>
                      <button type="button" className="btn-ghost text-xs" disabled={!calcStart || !calcMonths} onClick={() => upd({ winterDays: daysFromCalc })}>
                        Hisoblash{calcStart && calcMonths ? ` (${daysFromCalc} kun)` : ""}
                      </button>
                    </div>
                    <p className="mt-1 text-[11px] text-slate-500">Qurilish 1 yildan qisqa bo&apos;lsa: K = qish kunlari / {winterPeriodDays(reg)} (ShNK 4.07.01-19).</p>
                  </div>
                )}
              </>
            )}

            {dirty && (
              <p className="rounded bg-amber-50 p-1.5 text-amber-900">
                Yangi: vaqtinchalik {fmtP(preview.tempPct)}%, qishki {fmtP(preview.winterPct)}%
              </p>
            )}
            {error && <p className="text-red-600">{error}</p>}
            <div className="flex flex-wrap items-center gap-2">
              <button onClick={submit} disabled={pending || !dirty} className="btn-ghost">{pending ? "Saqlanmoqda..." : "Qo'llash"}</button>
              <button type="button" className="text-brand-600 hover:underline" onClick={() => upd(rec)}>★ Tavsiya etilgan</button>
              {saved && !pending && !dirty && <span className="text-green-700">Qayta hisoblandi ✓</span>}
            </div>
            <p className="text-slate-500">
              ★ — obyekt va ish turi bo&apos;yicha tavsiya. Qishki me&apos;yor yillik o&apos;rtacha: ish qaysi faslda bo&apos;lishidan qat&apos;i nazar qo&apos;llanadi.
              Ishlab chiqarish obyektini ta&apos;mirlash/rekonstruksiyada asosiy jadval × 0,8.
              ⚠ Pudratchi xarajatlari foizi (17%) ichida allaqachon hisobga olingan bo&apos;lsa, qo&apos;llamang — ikki marta hisoblanadi.
            </p>
          </div>
        </details>
      )}
    </div>
  );
}
