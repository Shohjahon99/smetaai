"use client";
import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { AlertTriangle, FolderUp, ShieldCheck, Upload } from "lucide-react";
import { createAuditAction } from "@/app/actions/audit";

const RATE_INPUTS: [string, string, string][] = [
  ["contractorPct", "Pudratchi xarajatlari, %", "17"],
  ["customerPct", "Buyurtmachi xarajatlari, %", "0"],
  ["insurancePct", "Sug'urta, %", "0.32"],
  ["contingencyPct", "Kutilmagan xarajatlar, %", "0"],
  ["transportMatPct", "Materiallar transporti, %", "5"],
  ["vatPct", "QQS, %", "12"],
];

const pathOf = (f: File) => (f as File & { webkitRelativePath?: string }).webkitRelativePath || f.name;
const isSmetaFile = (f: File) => /(^|\/)(bv\d+|r\d+|[^/]*_vrmu)\.xlsx$/i.test(pathOf(f));

/** Tayyor smetani tekshirishga yuborish formasi. */
export function AuditUpload({ regions, defaultDate, aiAvailable }: { regions: { code: string; name: string }[]; defaultDate: string; aiAvailable: boolean }) {
  const [files, setFiles] = useState<File[]>([]);
  const [error, setError] = useState("");
  const [pending, start] = useTransition();
  const formRef = useRef<HTMLFormElement>(null);
  const dirRef = useRef<HTMLInputElement>(null);
  const router = useRouter();
  const relevant = files.filter(isSmetaFile);

  function submit() {
    const fd = new FormData(formRef.current!);
    fd.delete("files");
    for (const f of relevant) fd.append("files", f, pathOf(f));
    setError("");
    start(async () => {
      const r = await createAuditAction(fd);
      if ("error" in r) setError(r.error);
      else router.push(`/audit/${r.id}`);
    });
  }
  const pick = (l: FileList | null) => { setFiles([...(l ?? [])]); setError(""); };

  return (
    <form ref={formRef} onSubmit={(e) => { e.preventDefault(); submit(); }} className="space-y-4">
      <div>
        <span className="label">Smeta fayllari (Forma 5 va resurs smetasi, .xlsx)</span>
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" className="btn-ghost" onClick={() => dirRef.current?.click()}><FolderUp className="h-4 w-4" /> Papkani tanlash</button>
          <label className="btn-ghost cursor-pointer">
            <Upload className="h-4 w-4" /> Fayllarni tanlash
            <input type="file" multiple accept=".xlsx" className="hidden" onChange={(e) => pick(e.target.files)} />
          </label>
          {/* @ts-expect-error — webkitdirectory standart atribut emas */}
          <input ref={dirRef} type="file" multiple webkitdirectory="" className="hidden" onChange={(e) => pick(e.target.files)} />
          <span className="text-sm text-slate-600">
            {files.length ? `${files.length} ta fayl, smeta fayllari: ${relevant.length}` : "bv*.xlsx — lokal resurs vedomosti, *_vrmu.xlsx / r*.xlsx — lokal resurs smetasi"}
          </span>
        </div>
      </div>
      <div className="grid gap-3 md:grid-cols-4">
        <label className="text-sm md:col-span-2">
          <span className="label">Nomi</span>
          <input name="name" className="input" placeholder="Masalan: Termiz 5-maktab, kapital ta'mir" />
        </label>
        <label className="text-sm">
          <span className="label">Hudud</span>
          <select name="region" defaultValue="SUR" className="input">{regions.map((r) => <option key={r.code} value={r.code}>{r.name}</option>)}</select>
        </label>
        <label className="text-sm">
          <span className="label">Smeta narxlari oyi</span>
          <input name="date" type="month" defaultValue={defaultDate} className="input" />
        </label>
      </div>
      <details className="rounded-lg border border-slate-200 p-3 text-sm">
        <summary className="cursor-pointer font-medium">Yig&apos;ma smetadagi foizlar va ish haqi stavkasi (ixtiyoriy — kiritilsa tekshiriladi)</summary>
        <div className="mt-3 grid gap-3 md:grid-cols-4">
          {RATE_INPUTS.map(([k, l, ph]) => (
            <label key={k}><span className="label">{l}</span><input name={k} inputMode="decimal" placeholder={`standart ${ph}`} className="input" /></label>
          ))}
          <label><span className="label">Ish haqi stavkasi, so&apos;m/kishi-soat</span><input name="laborRate" inputMode="decimal" placeholder="masalan 28988" className="input" /></label>
          <label><span className="label">Narx farqi chegarasi, %</span><input name="tolerance" inputMode="decimal" defaultValue="15" className="input" /></label>
        </div>
      </details>
      <label className="flex items-start gap-2 text-sm">
        <input type="checkbox" name="ai" defaultChecked={aiAvailable} disabled={!aiAvailable} className="mt-1" />
        <span>
          AI texnologik tekshiruvi — tushib qolgan ishlar va hajmlar nisbati.{" "}
          <span className="text-slate-500">AI ga faqat ish nomlari, birliklar va hajmlar yuboriladi (obyekt nomi va rekvizitlar yuborilmaydi).{!aiAvailable && " AI ulanmagan."}</span>
        </span>
      </label>
      {error && <p className="flex items-center gap-2 rounded-lg bg-red-50 p-3 text-sm text-red-700"><AlertTriangle className="h-4 w-4" /> {error}</p>}
      <button type="submit" className="btn-primary" disabled={!relevant.length || pending}>
        <ShieldCheck className="h-4 w-4" /> {pending ? "Tekshirilmoqda... (AI bilan 1–2 daqiqa)" : "Tekshirish"}
      </button>
    </form>
  );
}
