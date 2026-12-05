"use client";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2, Sparkles } from "lucide-react";

const STEPS = [
  "Hujjatlar o'qilmoqda...",
  "Chizmalar tahlil qilinmoqda...",
  "Hajmlar hisoblanmoqda...",
  "Ishlar me'yorlarga bog'lanmoqda...",
  "Narxlar qo'yilmoqda...",
  "Natija tekshirilmoqda...",
];

export function GenerateButton({
  projectId,
  autostart,
  hasEstimate,
  processing,
}: {
  projectId: string;
  autostart: boolean;
  hasEstimate: boolean;
  processing: boolean;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [step, setStep] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const started = useRef(false);

  async function run() {
    setBusy(true);
    setError(null);
    setStep(0);
    const timer = setInterval(() => setStep((s) => Math.min(s + 1, STEPS.length - 1)), 6000);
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
        <div>
          <p className="font-semibold text-brand-900">AI smeta tuzmoqda</p>
          <p className="text-sm text-brand-700">{busy ? STEPS[step] : "Jarayon davom etmoqda — sahifani biroz keyin yangilang."}</p>
        </div>
      </div>
    );
  }

  return (
    <div className="flex items-center gap-3">
      <button onClick={run} className={hasEstimate ? "btn-ghost" : "btn-accent"}>
        <Sparkles className="h-4 w-4" /> {hasEstimate ? "Qayta tuzish (yangi versiya)" : "Smetani tuzish"}
      </button>
      {error && <span className="text-sm text-red-600">{error}</span>}
    </div>
  );
}
