"use client";
import { useState } from "react";
import { useFormState, useFormStatus } from "react-dom";
import { CheckCircle2, Circle, Gavel, HardHat, Upload, X } from "lucide-react";
import { createProjectAction } from "@/app/actions/project";
import { OBJECT_TYPES, REGIONS, WORK_TYPES } from "@/lib/catalog";
import { BASE_ERROR, expectedError, guessKind, guideFor, KIND_LABEL, type DocKind } from "@/lib/doc-guide";

function Submit() {
  const { pending } = useFormStatus();
  return (
    <button className="btn-accent px-6 py-3 text-base" disabled={pending}>
      {pending ? "Yuklanmoqda..." : "Smetani tuzish"}
    </button>
  );
}

export function NewProjectForm({ defaultMode }: { defaultMode: "BROKER" | "PRO" }) {
  const [state, action] = useFormState(createProjectAction, undefined);
  const [mode, setMode] = useState(defaultMode);
  const [files, setFiles] = useState<{ file: File; kind: DocKind }[]>([]);
  const [workType, setWorkType] = useState(WORK_TYPES[0].code);
  const guide = guideFor(workType);
  const have = new Set(files.map((f) => f.kind));
  const err = expectedError(have, workType);
  const errCls = err <= 15 ? "bg-green-500" : err <= 25 ? "bg-amber-500" : "bg-red-500";

  return (
    <form
      action={(fd) => {
        fd.delete("files");
        files.forEach((f) => fd.append("files", f.file));
        return action(fd);
      }}
      className="space-y-6"
    >
      <div className="grid gap-3 md:grid-cols-2">
        {([
          ["BROKER", Gavel, "Tender uchun tez smeta", "~3–7 daqiqa, yiriklashtirilgan, ±10–15%", "border-accent-500 bg-amber-50"],
          ["PRO", HardHat, "To'liq smeta (Pro)", "~5–10 daqiqa, batafsil, har bir hajm asoslangan", "border-brand-500 bg-brand-50"],
        ] as const).map(([m, Icon, t, d, active]) => (
          <label key={m} className={`flex cursor-pointer gap-3 rounded-xl border-2 p-4 ${mode === m ? active : "border-slate-200 bg-white"}`}>
            <input type="radio" name="mode" value={m} checked={mode === m} onChange={() => setMode(m)} className="sr-only" />
            <Icon className="h-7 w-7 shrink-0 text-slate-700" />
            <span><b>{t}</b><br /><span className="text-sm text-slate-600">{d}</span></span>
          </label>
        ))}
      </div>

      <div className="card space-y-4">
        <div className="grid gap-4 md:grid-cols-[1fr_180px]">
          <div>
            <label className="label">Loyiha nomi</label>
            <input name="name" required className="input" placeholder="Masalan: Termiz sh., 2 qavatli turar-joy" />
          </div>
          <div>
            <label className="label">Umumiy maydon, m²</label>
            <input name="area" type="number" min={1} step="any" className="input" placeholder="ixtiyoriy" />
          </div>
        </div>
        <div className="grid gap-4 md:grid-cols-3">
          <div>
            <label className="label">Obyekt turi</label>
            <select name="objectType" className="input">{OBJECT_TYPES.map((o) => <option key={o.code} value={o.code}>{o.name}</option>)}</select>
          </div>
          <div>
            <label className="label">Ish turi</label>
            <select name="workType" className="input" value={workType} onChange={(e) => setWorkType(e.target.value)}>{WORK_TYPES.map((o) => <option key={o.code} value={o.code}>{o.name}</option>)}</select>
          </div>
          <div>
            <label className="label">Hudud</label>
            <select name="region" className="input">{REGIONS.map((o) => <option key={o.code} value={o.code}>{o.name}</option>)}</select>
          </div>
        </div>
        <div>
          <label className="label">Obyekt tavsifi</label>
          <textarea
            name="description"
            rows={4}
            className="input"
            placeholder="Masalan: 2 qavatli turar-joy, o'lchami 12x10 m, devorlari pishiq g'isht, tom metallocherepitsa, lentali poydevor, gaz isitish."
          />
          <p className="mt-1 text-xs text-slate-500">Hujjat bo'lmasa, tavsif asosida taxminiy smeta tuziladi. O'lcham va qavatlar sonini yozing.</p>
        </div>
      </div>

      <div className="card space-y-4">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <label className="label mb-0">Hujjatlar</label>
            <p className="text-xs text-slate-500">Majburiy emas, lekin har bir hujjat smetani aniqroq qiladi. Quyidagilarni shu holatda yuboring.</p>
          </div>
          <div className="min-w-[220px] text-right">
            <div className="text-sm">
              Kutilayotgan aniqlik: <b>±{err}%</b>
            </div>
            <div className="mt-1 h-2 w-full overflow-hidden rounded-full bg-slate-200">
              <div className={`h-full ${errCls} transition-all`} style={{ width: `${Math.round(((BASE_ERROR - err) / (BASE_ERROR - 7)) * 100)}%` }} />
            </div>
          </div>
        </div>

        <ul className="divide-y divide-slate-100 rounded-xl border border-slate-200">
          {guide.map((d) => {
            const ok = have.has(d.kind);
            return (
              <li key={d.kind} className={`flex gap-3 px-4 py-3 ${ok ? "bg-green-50" : ""}`}>
                {ok ? <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-green-600" /> : <Circle className="mt-0.5 h-5 w-5 shrink-0 text-slate-300" />}
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-baseline gap-x-2">
                    <b className="text-sm">{d.title}</b>
                    {d.main && <span className="rounded bg-brand-100 px-1.5 text-[11px] font-semibold text-brand-700">eng muhimi</span>}
                    <span className="text-xs text-slate-500">{d.official}</span>
                  </div>
                  <p className="text-xs text-slate-600">{d.how}</p>
                </div>
                <div className="shrink-0 text-right">
                  <div className="text-xs font-semibold text-green-700">+{d.gain}% aniqroq</div>
                  <div className="text-[11px] text-slate-400">{d.format}</div>
                </div>
              </li>
            );
          })}
        </ul>
        <p className="text-[11px] text-slate-400">
          Foizlar taxminiy: hujjatsiz (faqat tavsif) smeta ±{BASE_ERROR}% atrofida bo&apos;ladi, har bir hujjat xatoni ko&apos;rsatilgan qadar kamaytiradi.
          Har qanday holatda smetani mutaxassis tekshirishi kerak.
        </p>

        <label className="flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed border-slate-300 p-8 text-center hover:border-brand-500 hover:bg-brand-50">
          <Upload className="h-8 w-8 text-slate-400" />
          <span className="mt-2 font-medium">Fayllarni shu yerga tanlang</span>
          <span className="text-xs text-slate-500">PDF, Excel (.xlsx), CSV, TXT, JPG/PNG — har biri 30 MB gacha</span>
          <input
            type="file"
            multiple
            accept=".pdf,.xlsx,.csv,.txt,.jpg,.jpeg,.png,.webp"
            className="sr-only"
            onChange={(e) => {
              const picked = Array.from(e.target.files ?? []).map((file) => ({ file, kind: guessKind(file.name) }));
              setFiles((prev) => [...prev, ...picked]);
              e.target.value = "";
            }}
          />
        </label>
        {files.length > 0 && (
          <ul className="mt-3 space-y-1">
            {files.map((f, i) => (
              <li key={i} className="flex items-center justify-between gap-3 rounded bg-slate-50 px-3 py-1.5 text-sm">
                <span className="min-w-0 truncate">{f.file.name} <span className="text-slate-400">({(f.file.size / 1024 / 1024).toFixed(1)} MB)</span></span>
                <span className="flex shrink-0 items-center gap-2">
                  <select
                    aria-label="Hujjat turi"
                    className="rounded border border-slate-300 bg-white px-2 py-0.5 text-xs"
                    value={f.kind}
                    onChange={(e) => setFiles(files.map((x, j) => (j === i ? { ...x, kind: e.target.value as DocKind } : x)))}
                  >
                    {(Object.keys(KIND_LABEL) as DocKind[]).map((k) => <option key={k} value={k}>{KIND_LABEL[k]}</option>)}
                  </select>
                  <button type="button" aria-label="Olib tashlash" onClick={() => setFiles(files.filter((_, j) => j !== i))}><X className="h-4 w-4 text-slate-500" /></button>
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>

      {state?.error && <p className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{state.error}</p>}
      <Submit />
    </form>
  );
}
