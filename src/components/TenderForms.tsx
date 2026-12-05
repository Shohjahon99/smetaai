"use client";
import { useFormState, useFormStatus } from "react-dom";
import { addTenderAction, importTendersAction, type TenderImportReport } from "@/app/actions/tenders";

type Opt = { code: string; name: string };

function Btn({ children }: { children: React.ReactNode }) {
  const { pending } = useFormStatus();
  return <button className="btn-primary" disabled={pending}>{pending ? "Bajarilmoqda..." : children}</button>;
}

function Report({ r }: { r: TenderImportReport | null }) {
  if (!r) return null;
  if (r.error) return <div className="text-sm text-red-600">{r.error}{r.errors?.map((e) => <div key={e}>{e}</div>)}</div>;
  return (
    <div className="text-sm text-green-700">
      Qo&apos;shildi: {r.created}, yangilandi: {r.updated}
      {!!r.columns?.length && <div className="text-xs text-slate-500">Ustunlar: {r.columns.join(", ")}</div>}
      {r.errors?.map((e) => <div key={e} className="text-xs text-amber-700">{e}</div>)}
    </div>
  );
}

function Selects({ objectTypes, workTypes, regions }: { objectTypes: Opt[]; workTypes: Opt[]; regions: Opt[] }) {
  return (
    <>
      <select name="objectType" className="input">{objectTypes.map((o) => <option key={o.code} value={o.code}>{o.name}</option>)}</select>
      <select name="workType" className="input">{workTypes.map((o) => <option key={o.code} value={o.code}>{o.name}</option>)}</select>
      <select name="region" className="input">{regions.map((o) => <option key={o.code} value={o.code}>{o.name}</option>)}</select>
    </>
  );
}

export function TenderImportForm(props: { objectTypes: Opt[]; workTypes: Opt[]; regions: Opt[] }) {
  const [state, action] = useFormState(importTendersAction, null);
  return (
    <form action={action} className="space-y-3">
      <input type="file" name="file" accept=".xlsx,.csv" required className="block text-sm" />
      <p className="text-xs text-slate-500">Faylda ustun bo&apos;lmasa, quyidagi qiymatlar olinadi:</p>
      <div className="grid gap-2 sm:grid-cols-3"><Selects {...props} /></div>
      <input name="source" placeholder="Manba (masalan etender.uzex.uz)" className="input" />
      <div className="flex items-center gap-3">
        <Btn>Import</Btn>
        <a href="/api/tenders/template" className="text-sm text-brand-600 underline">Shablonni yuklab olish</a>
      </div>
      <Report r={state} />
    </form>
  );
}

export function TenderAddForm(props: { objectTypes: Opt[]; workTypes: Opt[]; regions: Opt[] }) {
  const [state, action] = useFormState(addTenderAction, null);
  return (
    <form action={action} className="space-y-2">
      <input name="title" placeholder="Nomi (obyekt va ish)" className="input" required />
      <div className="grid gap-2 sm:grid-cols-3"><Selects {...props} /></div>
      <div className="grid gap-2 sm:grid-cols-3">
        <input name="lotNumber" placeholder="Lot raqami" className="input" />
        <input name="date" type="date" className="input" required />
        <input name="area" placeholder="Maydon, m²" className="input" />
        <input name="startPrice" placeholder="Boshlang'ich narx" className="input" required />
        <input name="winPrice" placeholder="G'olib narxi" className="input" required />
        <input name="bidders" placeholder="Ishtirokchilar soni" className="input" />
      </div>
      <Btn>Qo&apos;shish</Btn>
      <Report r={state} />
    </form>
  );
}
