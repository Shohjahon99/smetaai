"use client";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Clock, Loader2, Sparkles } from "lucide-react";

const STEPS = [
  "Hujjatlar o'qilmoqda...",
  "Chizmalar tahlil qilinmoqda...",
  "Hajmlar hisoblanmoqda...",
  "Ishlar me'yorlarga bog'lanmoqda...",
  "Narxlar qo'yilmoqda...",
  "Natija tekshirilmoqda...",
];

/** Taxminiy davomiylik (daqiqa): Pro — batafsil hajmlar + me'yor qidiruvi, ko'p hujjatda uzoqroq. */
function expectedMinutes(mode: string, docCount: number): [number, number] {
  const base: [number, number] = mode === "PRO" ? [5, 10] : [3, 7];
  return docCount > 5 ? [base[0] + 3, base[1] + 5] : base;
}

const mmss = (sec: number) => `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, "0")}`;

export function GenerateButton({
  projectId,
  autostart,
  hasEstimate,
  processing,
  mode,
  docCount,
}: {
  projectId: string;
  autostart: boolean;
  hasEstimate: boolean;
  processing: boolean;
  mode: string;
  docCount: number;
}) {
  const [minM, maxM] = expectedMinutes(mode, docCount);
  const [elapsed, setElapsed] = useState(0);
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [step, setStep] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const started = useRef(false);

  async function run() {
    setBusy(true);
    setError(null);
    setStep(0);
    setElapsed(0);
    const t0 = Date.now();
    // bosqichlar kutilgan vaqt bo'ylab taqsimlanadi (oxirgisi natija kelguncha turadi)
    const stepMs = ((minM + maxM) / 2) * 60_000 / STEPS.length;
    const timer = setInterval(() => {
      const ms = Date.now() - t0;
      setElapsed(Math.floor(ms / 1000));
      setStep(Math.min(Math.floor(ms / stepMs), STEPS.length - 1));
    }, 1000);
    try {
      const res = await fetch(`/api/projects/${projectId}/generate`, { method: "POST" });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) setError(data.error ?? "Xato yuz berdi");
    } catch {
      setError("Server bilan aloqa uzildi");
    } finally {
      clearInterval(timer);
      setBusy(false);
      router.replace(`/projects/${projectId}`);
      router.refresh();
    }
  }

  useEffect(() => {
    if (autostart && !hasEstimate && !processing && !started.current) {
      started.current = true;
      run();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (busy || processing) {
    return (
      <div className="card flex items-center gap-4 border-brand-200 bg-brand-50">
        <Loader2 className="h-8 w-8 animate-spin text-brand-600" />
        <div className="space-y-1">
          <p className="font-semibold text-brand-900">
            AI smeta tuzmoqda{busy ? <span className="ml-2 font-mono text-sm font-normal text-brand-700">{mmss(elapsed)}</span> : null}
          </p>
          <p className="text-sm text-brand-700">{busy ? STEPS[step] : "Jarayon davom etmoqda — sahifani biroz keyin yangilang."}</p>
          <p className="flex items-center gap-1.5 text-sm text-slate-600">
            <Clock className="h-4 w-4" />
            Odatda {minM}–{maxM} daqiqa davom etadi{mode === "PRO" ? " (batafsil smeta: har bir hajm hisoblanadi va me'yorga bog'lanadi)" : ""}.
            {busy && elapsed > maxM * 60 ? " Hujjatlar katta — biroz ko'proq vaqt ketmoqda, kuting." : ""}
          </p>
          {busy && <p className="text-xs text-slate-500">Sahifani yopmang va yangilamang — tayyor bo&apos;lgach natija shu yerda avtomatik ochiladi.</p>}
        </div>
      </div>
    );
  }

  return (
    <div className="flex items-center gap-3">
      <button onClick={run} className={hasEstimate ? "btn-ghost" : "btn-accent"}>
        <Sparkles className="h-4 w-4" /> {hasEstimate ? "Qayta tuzish (yangi versiya)" : "Smetani tuzish"}
      </button>
      {!error && (
        <span className="flex items-center gap-1.5 text-sm text-slate-500">
          <Clock className="h-4 w-4" /> Taxminan {minM}–{maxM} daqiqa
        </span>
      )}
      {error && <span className="text-sm text-red-600">{error}</span>}
    </div>
  );
}
