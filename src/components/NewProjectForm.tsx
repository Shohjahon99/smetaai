"use client";
import { useState } from "react";
import { useFormState, useFormStatus } from "react-dom";
import { Gavel, HardHat, Upload, X } from "lucide-react";
import { createProjectAction } from "@/app/actions/project";
import { OBJECT_TYPES, REGIONS, WORK_TYPES } from "@/lib/catalog";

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
  const [files, setFiles] = useState<File[]>([]);

  return (
    <form
      action={(fd) => {
        fd.delete("files");
        files.forEach((f) => fd.append("files", f));
        return action(fd);
      }}
      className="space-y-6"
    >
      <div className="grid gap-3 md:grid-cols-2">
        {([
          ["BROKER", Gavel, "Tender uchun tez smeta", "5–15 daqiqa, yiriklashtirilgan, ±10–15%", "border-accent-500 bg-amber-50"],
          ["PRO", HardHat, "To'liq smeta (Pro)", "Batafsil, har bir hajm asoslangan", "border-brand-500 bg-brand-50"],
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
            <select name="workType" className="input">{WORK_TYPES.map((o) => <option key={o.code} value={o.code}>{o.name}</option>)}</select>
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

      <div className="card">
        <label className="label">Hujjatlar (ixtiyoriy)</label>
        <label className="flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed border-slate-300 p-8 text-center hover:border-brand-500 hover:bg-brand-50">
          <Upload className="h-8 w-8 text-slate-400" />
          <span className="mt-2 font-medium">Chizma, vedomost yoki tender hujjatini yuklang</span>
          <span className="text-xs text-slate-500">PDF, Excel (.xlsx), CSV, TXT, JPG/PNG — har biri 30 MB gacha</span>
          <input
            type="file"
            multiple
            accept=".pdf,.xlsx,.csv,.txt,.jpg,.jpeg,.png,.webp"
            className="sr-only"
            onChange={(e) => setFiles((prev) => [...prev, ...Array.from(e.target.files ?? [])])}
          />
        </label>
        {files.length > 0 && (
          <ul className="mt-3 space-y-1">
            {files.map((f, i) => (
              <li key={i} className="flex items-center justify-between rounded bg-slate-50 px-3 py-1.5 text-sm">
                <span>{f.name} <span className="text-slate-400">({(f.size / 1024 / 1024).toFixed(1)} MB)</span></span>
                <button type="button" onClick={() => setFiles(files.filter((_, j) => j !== i))}><X className="h-4 w-4 text-slate-500" /></button>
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
