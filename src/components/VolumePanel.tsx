"use client";
import { useMemo, useState, useTransition } from "react";
import { Plus, Ruler, Trash2 } from "lucide-react";
import { deleteVarAction, saveVarAction, type VarInput } from "@/app/actions/volumes";
import { evalVars, fmtNum, parse, pretty } from "@/lib/formula";

export interface VarRow { id: string; name: string; expr: string; unit: string; description: string; source: string }

const EMPTY: VarInput = { name: "", expr: "", unit: "", description: "", source: "" };

/** Hajmlar hisobining asosiy o'lchamlari: o'zgartirilsa formulali barcha hajmlar qayta hisoblanadi. */
export function VolumePanel({ estimateId, vars, usage, readOnly }: { estimateId: string; vars: VarRow[]; usage: Record<string, number>; readOnly?: boolean }) {
  const values = useMemo(() => evalVars(vars), [vars]);
  const [editing, setEditing] = useState<string | null>(null); // var id yoki "new"
  const [form, setForm] = useState<VarInput>(EMPTY);
  const [msg, setMsg] = useState<{ error?: string; warning?: string } | null>(null);
  const [pending, start] = useTransition();

  const open = (v?: VarRow) => {
    setMsg(null);
    setEditing(v ? v.id : "new");
    setForm(v ? { id: v.id, name: v.name, expr: v.expr, unit: v.unit, description: v.description, source: v.source } : EMPTY);
  };
  const save = () =>
    start(async () => {
      const r = await saveVarAction(estimateId, form);
      setMsg(r);
      if (!r.error) setEditing(null);
    });

  // tahrirlash paytida jonli natija
  const preview = useMemo(() => {
    if (!editing || !form.expr.trim()) return null;
    try {
      parse(form.expr);
      const next = vars.filter((v) => v.id !== form.id).map((v) => ({ name: v.name, expr: v.expr }));
      next.push({ name: form.name.trim() || "__new", expr: form.expr });
      const r = evalVars(next).get(form.name.trim() || "__new");
      return r?.value != null ? { ok: `= ${fmtNum(r.value)}` } : { err: r?.error ?? "" };
    } catch (e) {
      return { err: e instanceof Error ? e.message : "" };
    }
  }, [editing, form, vars]);

  const inputCls = "w-full rounded border border-slate-300 px-1.5 py-1 text-sm";
  const editRow = (
    <tr className="bg-brand-50/60">
      <td className="p-1"><input autoFocus value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="P_tashqi" className={`${inputCls} font-mono`} /></td>
      <td className="p-1">
        <input value={form.expr} onChange={(e) => setForm({ ...form, expr: e.target.value })} placeholder="48 yoki P_tashqi*H_qavat" className={`${inputCls} font-mono`}
          onKeyDown={(e) => { if (e.key === "Enter") save(); if (e.key === "Escape") setEditing(null); }} />
        {preview && <div className={`mt-0.5 text-xs ${preview.ok ? "text-green-700" : "text-red-600"}`}>{preview.ok ?? preview.err}</div>}
      </td>
      <td className="p-1" />
      <td className="p-1"><input value={form.unit} onChange={(e) => setForm({ ...form, unit: e.target.value })} placeholder="m" className={inputCls} /></td>
      <td className="p-1"><input value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} placeholder="Tashqi devorlar perimetri" className={inputCls} /></td>
      <td className="p-1"><input value={form.source} onChange={(e) => setForm({ ...form, source: e.target.value })} placeholder="AR-01 reja" className={inputCls} /></td>
      <td className="whitespace-nowrap p-1">
        <button onClick={save} disabled={pending} className="btn-primary px-2 py-1 text-xs">{pending ? "..." : "Saqlash"}</button>
        <button onClick={() => setEditing(null)} className="ml-1 text-xs text-slate-500">Bekor</button>
      </td>
    </tr>
  );

  return (
    <details className="card p-0" open={vars.length > 0 && vars.length <= 30}>
      <summary className="flex cursor-pointer items-center gap-2 px-4 py-3 font-semibold">
        <Ruler className="h-4 w-4 text-brand-600" /> Hajmlar hisobi: asosiy o&apos;lchamlar
        <span className="text-xs font-normal text-slate-500">({vars.length}) — o&apos;zgartirsangiz, ularga bog&apos;liq barcha hajmlar qayta hisoblanadi</span>
      </summary>
      <div className="overflow-x-auto border-t border-slate-200">
        <table className="w-full min-w-[900px] text-sm">
          <thead className="bg-slate-50 text-left text-xs text-slate-500">
            <tr>
              <th className="w-40 px-2 py-1.5">Nomi</th><th className="w-56 px-2 py-1.5">Qiymat / ifoda</th><th className="w-24 px-2 py-1.5 text-right">Natija</th>
              <th className="w-16 px-2 py-1.5">Birlik</th><th className="px-2 py-1.5">Tavsif</th><th className="w-40 px-2 py-1.5">Manba (chizma)</th><th className="w-28" />
            </tr>
          </thead>
          <tbody>
            {vars.map((v) => {
              if (editing === v.id) return <FragmentRow key={v.id}>{editRow}</FragmentRow>;
              const r = values.get(v.name);
              let shown = v.expr;
              try { shown = pretty(parse(v.expr)); } catch { /* xato pastda ko'rinadi */ }
              return (
                <tr key={v.id} className="border-t border-slate-100">
                  <td className="px-2 py-1.5 font-mono font-semibold">{v.name}</td>
                  <td className="px-2 py-1.5 font-mono text-slate-600">{shown}</td>
                  <td className={`px-2 py-1.5 text-right font-medium ${r?.value == null ? "text-red-600" : ""}`} title={r?.error ?? ""}>{r?.value != null ? fmtNum(r.value) : "xato"}</td>
                  <td className="px-2 py-1.5 text-slate-600">{v.unit}</td>
                  <td className="px-2 py-1.5">{v.description}</td>
                  <td className={`px-2 py-1.5 ${/taxmin/i.test(v.source) ? "text-amber-700" : "text-slate-600"}`}>{v.source || "—"}</td>
                  <td className="whitespace-nowrap px-2 py-1.5 text-right text-xs">
                    <span className="mr-2 text-slate-400" title="Nechta pozitsiya formulasida ishlatilgan">{usage[v.name] ?? 0} ta</span>
                    {!readOnly && (
                      <>
                        <button onClick={() => open(v)} className="text-brand-600 hover:underline">tahrir</button>
                        <button
                          className="ml-2 align-middle text-slate-400 hover:text-red-600"
                          title="O'chirish"
                          onClick={() => confirm(`"${v.name}" o'lchamini o'chirasizmi?`) && start(async () => setMsg(await deleteVarAction(v.id)))}
                        >
                          <Trash2 className="inline h-3.5 w-3.5" />
                        </button>
                      </>
                    )}
                  </td>
                </tr>
              );
            })}
            {editing === "new" && editRow}
            {!vars.length && editing !== "new" && (
              <tr><td colSpan={7} className="px-3 py-3 text-sm text-slate-500">
                O&apos;lchamlar yo&apos;q. Chizmadan perimetr, balandlik, maydonlarni kiriting — keyin hajm katagiga formula yozing (masalan <code>P_tashqi*H_qavat</code>).
              </td></tr>
            )}
          </tbody>
        </table>
      </div>
      {msg?.error && <p className="px-4 pb-2 text-sm text-red-600">{msg.error}</p>}
      {msg?.warning && <p className="px-4 pb-2 text-sm text-amber-700">{msg.warning}</p>}
      {!readOnly && editing !== "new" && (
        <div className="flex items-center gap-3 border-t border-slate-200 px-4 py-2 text-xs text-slate-500">
          <button onClick={() => open()} className="btn-ghost px-2 py-1 text-sm"><Plus className="h-4 w-4" /> O&apos;lcham qo&apos;shish</button>
          <span>Ifoda: + − × / ^ ( ), round(x; 2), ceil, floor, min, max, sqrt, pi. Kasr: 3,5 yoki 3.5</span>
        </div>
      )}
    </details>
  );
}

function FragmentRow({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}
