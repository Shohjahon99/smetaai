"use client";
import { useRef, useState, useTransition } from "react";
import { AlertTriangle, CheckCircle2, FolderUp, Upload } from "lucide-react";
import { importBazaAction, type BazaReport } from "@/app/actions/baza";
import { fmtSum } from "@/lib/format";

const KIND_LABEL: Record<string, string> = { LABOR: "ish haqi", MACHINE: "mashina", MATERIAL: "material", CABLE: "kabel", EQUIPMENT: "uskuna" };

/** Haqiqiy smeta fayllaridan bazani to'ldirish: avval tekshirish, keyin yozish. */
export function BazaUpload({ regions, defaultDate }: { regions: { code: string; name: string }[]; defaultDate: string }) {
  const [files, setFiles] = useState<File[]>([]);
  const [report, setReport] = useState<BazaReport | null>(null);
  const [checkedKey, setCheckedKey] = useState("");
  const [region, setRegion] = useState("SUR");
  const [date, setDate] = useState(defaultDate);
  const [pending, start] = useTransition();
  const formRef = useRef<HTMLFormElement>(null);
  const dirRef = useRef<HTMLInputElement>(null);

  const relevant = files.filter((f) => /(^|\/)(bv\d+|r\d+|[^/]*_vrmu)\.xlsx$/i.test(pathOf(f)));
  const key = () => `${relevant.map(pathOf).join("|")}#${region}#${date}`;

  function run(mode: "check" | "save") {
    const fd = new FormData(formRef.current!);
    fd.delete("files");
    for (const f of relevant) fd.append("files", f, pathOf(f));
    fd.set("mode", mode);
    const k = key();
    start(async () => {
      const r = await importBazaAction(fd);
      setReport(r);
      if (mode === "check" && !r.error) setCheckedKey(k);
      if (mode === "save" && r.saved) { setFiles([]); setCheckedKey(""); }
    });
  }

  return (
    <div className="space-y-4">
      <form ref={formRef} onSubmit={(e) => e.preventDefault()} className="grid gap-3 md:grid-cols-4">
        <div className="md:col-span-4">
          <span className="label">Smeta fayllari</span>
          <div className="flex flex-wrap items-center gap-2">
            <button type="button" className="btn-ghost" onClick={() => dirRef.current?.click()}>
              <FolderUp className="h-4 w-4" /> Papkani tanlash
            </button>
            <label className="btn-ghost cursor-pointer">
              <Upload className="h-4 w-4" /> Fayllarni tanlash
              <input type="file" multiple accept=".xlsx" className="hidden" onChange={(e) => { setFiles([...(e.target.files ?? [])]); setReport(null); }} />
            </label>
            {/* @ts-expect-error — webkitdirectory standart atribut emas */}
            <input ref={dirRef} type="file" multiple webkitdirectory="" className="hidden" onChange={(e) => { setFiles([...(e.target.files ?? [])]); setReport(null); }} />
            <span className="text-sm text-slate-600">
              {files.length ? `${files.length} ta fayl, shundan smeta fayllari: ${relevant.length}` : "bv*.xlsx (resurs vedomosti) va *_vrmu.xlsx / r*.xlsx (resurs smetasi)"}
            </span>
          </div>
        </div>
        <label className="text-sm">
          <span className="label">Narxlar hududi</span>
          <select name="region" value={region} onChange={(e) => setRegion(e.target.value)} className="input">
            {regions.map((r) => <option key={r.code} value={r.code}>{r.name}</option>)}
          </select>
        </label>
        <label className="text-sm">
          <span className="label">Narxlar oyi</span>
          <input name="date" type="month" value={date} onChange={(e) => setDate(e.target.value)} className="input" />
        </label>
        <label className="text-sm md:col-span-2">
          <span className="label">Manba (obyekt, ekspertiza raqami)</span>
          <input name="source" placeholder="Masalan: Termiz 5-maktab, ekspertiza 123456" className="input" />
        </label>
        <div className="flex gap-2 md:col-span-4">
          <button type="button" className="btn-ghost" disabled={!relevant.length || pending} onClick={() => run("check")}>
            {pending ? "O'qilmoqda..." : "1. Tekshirish"}
          </button>
          <button type="button" className="btn-primary" disabled={!relevant.length || pending || checkedKey !== key()} onClick={() => run("save")}
            title={checkedKey !== key() ? "Avval tekshiring" : ""}>
            2. Bazaga yozish
          </button>
        </div>
      </form>

      {report && (
        <div className={`rounded-lg border p-4 text-sm ${report.error ? "border-red-200 bg-red-50" : "border-slate-200 bg-slate-50"}`}>
          {report.error ? (
            <p className="flex items-center gap-2 text-red-700"><AlertTriangle className="h-4 w-4" /> {report.error}</p>
          ) : (
            <div className="space-y-2">
              {report.saved && (
                <p className="flex items-center gap-2 font-semibold text-green-700">
                  <CheckCircle2 className="h-4 w-4" /> Bazaga yozildi: narxlar {report.saved.pricesCreated} yangi / {report.saved.pricesUpdated} yangilandi;
                  ERSN me&apos;yorlari {report.saved.norms} ({report.saved.normsNew} yangi).
                </p>
              )}
              <p>
                <b>{report.files}</b> ta fayl o&apos;qildi · resurs narxlari: <b>{report.prices}</b> (
                {Object.entries(report.byKind).map(([k, v]) => `${KIND_LABEL[k] ?? k} ${v}`).join(", ")}) · ERSN me&apos;yorlari: <b>{report.norms}</b>{" "}
                (to&apos;liq narxlangan {report.normsComplete})
              </p>
              <p className="text-slate-600">
                Fayllardagi jami (transportsiz): ish haqi {fmtSum(report.totals.labor)}, mashina {fmtSum(report.totals.machine)}, material {fmtSum(report.totals.material)},
                kabel {fmtSum(report.totals.cable)}, uskuna {fmtSum(report.totals.equipment)}
              </p>
              {report.warnings.skipped > 0 && <p className="text-slate-600">Koeffitsiyentli / ayiriladigan qatorlar o&apos;tkazib yuborildi: {report.warnings.skipped}</p>}
              <Warn title="Fayldagi ИТОГО qatorlar yig'indisiga teng emas (smetadagi xato bo'lishi mumkin)" list={report.warnings.mismatches} />
              <Warn title="Bir xil resurs turli narxda" list={report.warnings.conflicts} />
              <Warn title="O'qilmagan qatorlar" list={report.warnings.unparsed} />
              {report.ignored.length > 0 && <p className="text-xs text-slate-500">E&apos;tiborsiz qoldirilgan fayllar: {report.ignored.slice(0, 10).join(", ")}{report.ignored.length > 10 ? " ..." : ""}</p>}
              {!report.saved && report.sample.length > 0 && (
                <table className="mt-2 w-full text-xs">
                  <tbody>
                    {report.sample.map((s) => (
                      <tr key={s.code} className="border-t border-slate-200">
                        <td className="py-1 pr-2 font-mono">{s.code}</td><td className="pr-2">{s.name.slice(0, 90)}</td><td className="pr-2">{s.unit}</td>
                        <td className="whitespace-nowrap text-right">{fmtSum(s.price)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function Warn({ title, list }: { title: string; list: string[] }) {
  if (!list.length) return null;
  return (
    <details className="rounded border border-amber-200 bg-amber-50 p-2 text-amber-900">
      <summary className="cursor-pointer">⚠ {title}: {list.length}</summary>
      <ul className="mt-1 list-disc pl-5 text-xs">{list.map((x, i) => <li key={i}>{x}</li>)}</ul>
    </details>
  );
}

const pathOf = (f: File) => (f as File & { webkitRelativePath?: string }).webkitRelativePath || f.name;
