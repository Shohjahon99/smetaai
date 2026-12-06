"use client";
import { useMemo, useRef, useState, useTransition } from "react";
import { Info, Plus, Trash2 } from "lucide-react";
import { addNormItemAction, deleteItemAction, updateItemAction, updateItemCoefsAction, updateItemKindAction } from "@/app/actions/project";
import { effUnits } from "@/lib/calc";
import { DEMOLITIONS, REPAIR_NEW_NORM, SPECIALS, splitCodes, type CondCtx } from "@/lib/conditions";
import { setQuantityAction } from "@/app/actions/volumes";
import { fmtQty, fmtSum } from "@/lib/format";
import { evalFormula, evalVars, expand, fmtNum, parse, plainNumber, pretty, type VarResult } from "@/lib/formula";

export interface Row {
  id: string;
  section: string;
  kind: string;
  name: string;
  unit: string;
  quantity: number;
  normCode: string | null;
  laborUnit: number;
  machineUnit: number;
  materialUnit: number;
  confidence: number;
  source: string;
  note: string;
  manual: boolean;
  formula: string;
  condOff: boolean;
  demolition: string;
  special: string;
}

const fmtK = (k: number) => k.toLocaleString("uz-UZ", { maximumFractionDigits: 3 }).replace(".", ",");

const SPECIAL_GROUPS = [
  { group: "height", label: "Balandlik" },
  { group: "ppe", label: "Himoya vositasi" },
  { group: "hazard", label: "Xavfli muhit" },
  { group: "bolts", label: "Zanglagan bolt-gaykalar" },
];

/** Pozitsiya koeffitsiyentlari: demontaj (4.4-b.), maxsus sharoitlar (6-ilova), 1.10-b., smeta sharoitini o'chirish. */
function CoefEditor({ row, repair, hasCond }: { row: Row; repair: boolean; hasCond: boolean }) {
  const cur = splitCodes(row.special);
  const [demolition, setDemolition] = useState(row.demolition);
  const [special, setSpecial] = useState<Record<string, string>>(() => {
    const m: Record<string, string> = {};
    for (const c of cur) { const s = SPECIALS.find((x) => x.code === c); if (s) m[s.group] = c; }
    return m;
  });
  const [r110, setR110] = useState(cur.includes(REPAIR_NEW_NORM.code));
  const [condOff, setCondOff] = useState(row.condOff);
  const [pending, start] = useTransition();
  const [saved, setSaved] = useState(false);
  const save = () =>
    start(async () => {
      await updateItemCoefsAction(row.id, {
        demolition,
        special: [...Object.values(special).filter(Boolean), ...(r110 ? [REPAIR_NEW_NORM.code] : [])],
        condOff,
      });
      setSaved(true);
    });
  return (
    <div className="mt-2 rounded border border-slate-200 bg-white p-2">
      <p className="mb-1.5 font-semibold text-slate-700">Koeffitsiyentlar (SRN 4.02.00-25) — faqat ish haqi va mashinaga</p>
      <div className="grid gap-2 sm:grid-cols-2">
        <label>Demontaj (4.4-b., o&apos;rnatish normasidan, materiallarsiz)
          <select value={demolition} onChange={(e) => { setDemolition(e.target.value); setSaved(false); }} className="input mt-0.5 py-1 text-xs">
            <option value="">— yo&apos;q —</option>
            {DEMOLITIONS.map((d) => <option key={d.code} value={d.code}>{d.name} (×{fmtK(d.kLabor)}{d.kMachine !== d.kLabor ? ` / mash. ×${fmtK(d.kMachine)}` : ""})</option>)}
          </select>
        </label>
        {SPECIAL_GROUPS.map((g) => (
          <label key={g.group}>{g.label} (6-ilova)
            <select value={special[g.group] ?? ""} onChange={(e) => { setSpecial({ ...special, [g.group]: e.target.value }); setSaved(false); }} className="input mt-0.5 py-1 text-xs">
              <option value="">— yo&apos;q —</option>
              {SPECIALS.filter((x) => x.group === g.group).map((x) => <option key={x.code} value={x.code}>{x.name} ×{fmtK(x.k)}</option>)}
            </select>
          </label>
        ))}
      </div>
      <div className="mt-2 flex flex-wrap items-center gap-4">
        {repair && (
          <label className="flex items-center gap-1.5">
            <input type="checkbox" checked={r110} onChange={(e) => { setR110(e.target.checked); setSaved(false); }} />
            {REPAIR_NEW_NORM.name}: mehnat ×{fmtK(REPAIR_NEW_NORM.kLabor)}, mashina ×{fmtK(REPAIR_NEW_NORM.kMachine)}
          </label>
        )}
        {hasCond && (
          <label className="flex items-center gap-1.5">
            <input type="checkbox" checked={condOff} onChange={(e) => { setCondOff(e.target.checked); setSaved(false); }} />
            Smeta sharoit koeffitsiyenti bu pozitsiyaga qo&apos;llanmasin
          </label>
        )}
        <button onClick={save} disabled={pending} className="btn-ghost px-2 py-1 text-xs">{pending ? "Saqlanmoqda..." : "Saqlash"}</button>
        {saved && !pending && <span className="text-green-700">Saqlandi ✓</span>}
      </div>
    </div>
  );
}

/** Hajm katagi: son yoki formula (asosiy o'lchamlar nomlari bilan). Yozish paytida natija ko'rinadi. */
function QtyCell({ row, values }: { row: Row; values: Map<string, VarResult> }) {
  const [editing, setEditing] = useState(false);
  const [text, setText] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const inFlight = useRef<string | null>(null); // Enter + blur ikki marta yubormasligi uchun
  const live = useMemo(() => {
    if (!editing || !text.trim() || plainNumber(text) !== null) return null;
    try { return { ok: fmtNum(evalFormula(text, values).value) }; } catch (e) { return { err: e instanceof Error ? e.message : "" }; }
  }, [editing, text, values]);
  const commit = () => {
    const src = text.trim();
    const current = row.formula || String(Math.round(row.quantity * 1000) / 1000);
    if (!src || src === current) { setEditing(false); setError(null); return; }
    if (inFlight.current === src) return;
    inFlight.current = src;
    start(async () => {
      const r = await setQuantityAction(row.id, src);
      inFlight.current = null;
      if (r.error) setError(r.error);
      else { setEditing(false); setError(null); }
    });
  };
  if (editing) {
    return (
      <div className="relative">
        <input
          autoFocus
          value={text}
          onChange={(e) => { setText(e.target.value); setError(null); }}
          onBlur={commit}
          onKeyDown={(e) => {
            if (e.key === "Enter") commit();
            if (e.key === "Escape") { setEditing(false); setError(null); }
          }}
          className={`w-full rounded border px-1 py-0.5 text-right font-mono text-xs ${error ? "border-red-500" : "border-brand-500"} ${pending ? "opacity-50" : ""}`}
          placeholder="son yoki formula"
        />
        {(live || error) && (
          <div className={`absolute right-0 z-10 mt-0.5 w-64 rounded border bg-white p-1.5 text-left text-xs shadow ${error || live?.err ? "border-red-200 text-red-600" : "border-green-200 text-green-700"}`}>
            {error ?? live?.err ?? `= ${live?.ok}`}
          </div>
        )}
      </div>
    );
  }
  return (
    <button
      onClick={() => { setText(row.formula || String(Math.round(row.quantity * 1000) / 1000)); setEditing(true); }}
      className={`flex w-full items-center justify-end gap-1 rounded px-1 py-0.5 text-right hover:bg-brand-50 ${pending ? "opacity-40" : ""}`}
      title={row.formula ? `Formula: ${row.formula}` : "Son yoki formula kiriting (masalan P_tashqi*H_qavat)"}
    >
      {row.formula && <span className="font-serif text-[11px] italic text-brand-600">ƒ</span>}
      {fmtQty(row.quantity)}
    </button>
  );
}

/** Pozitsiya hajm asosi: formula, ochiq ko'rinish (sonlar bilan) va natija. */
function FormulaInfo({ row, values }: { row: Row; values: Map<string, VarResult> }) {
  if (!row.formula) return <p className="text-amber-700"><b>Hajm asosi:</b> formula yo&apos;q — ekspertiza uchun hajm katagiga formula kiriting.</p>;
  try {
    const node = parse(row.formula);
    const opened = expand(node, (n) => { const v = values.get(n)?.value; if (v == null) throw new Error(n); return v; });
    return (
      <p className="font-mono">
        <b className="font-sans">Hajm:</b> {pretty(node)} = {opened} = <b>{fmtNum(row.quantity)} {row.unit}</b>
      </p>
    );
  } catch (e) {
    return <p className="text-red-600"><b>Formula xatosi:</b> {row.formula} — {e instanceof Error ? e.message : ""} (hajm oxirgi qiymatda qoldi)</p>;
  }
}

type Field = "quantity" | "laborUnit" | "machineUnit" | "materialUnit";

function Cell({ row, field, money }: { row: Row; field: Field; money?: boolean }) {
  const [editing, setEditing] = useState(false);
  const [pending, start] = useTransition();
  const value = row[field];
  if (editing) {
    return (
      <input
        autoFocus
        defaultValue={String(Math.round(value * 100) / 100)}
        className="w-full rounded border border-brand-500 px-1 py-0.5 text-right text-sm"
        onBlur={(e) => {
          const v = e.target.value;
          setEditing(false);
          if (Number(v.replace(",", ".")) !== value) start(() => updateItemAction(row.id, field, v));
        }}
        onKeyDown={(e) => {
          if (e.key === "Enter") (e.target as HTMLInputElement).blur();
          if (e.key === "Escape") setEditing(false);
        }}
      />
    );
  }
  return (
    <button
      onClick={() => setEditing(true)}
      className={`w-full rounded px-1 py-0.5 text-right hover:bg-brand-50 ${pending ? "opacity-40" : ""}`}
      title="Tahrirlash uchun bosing"
    >
      {money ? fmtSum(value) : fmtQty(value)}
    </button>
  );
}

const KIND_BADGE: Record<string, { label: string; cls: string }> = {
  WORK: { label: "ish", cls: "bg-slate-100 text-slate-500" },
  CABLE: { label: "kabel", cls: "bg-violet-100 text-violet-700" },
  EQUIPMENT: { label: "uskuna", cls: "bg-sky-100 text-sky-700" },
};

/** Pozitsiya turi: transport foizi va pudratchi xarajatlari asosiga ta'sir qiladi. */
function KindTag({ row, readOnly }: { row: Row; readOnly?: boolean }) {
  const [pending, start] = useTransition();
  const b = KIND_BADGE[row.kind] ?? KIND_BADGE.WORK;
  if (readOnly) return row.kind === "WORK" ? null : <span className={`rounded px-1.5 text-[10px] font-semibold ${b.cls}`}>{b.label}</span>;
  return (
    <select
      value={row.kind}
      disabled={pending}
      onChange={(e) => start(() => updateItemKindAction(row.id, e.target.value))}
      className={`rounded border-0 px-1 py-0 text-[10px] font-semibold ${b.cls}`}
      title="Turi: uskuna (+2% transport, pudratchi foizisiz), kabel (+1.5%), ish/material (+5%)"
    >
      <option value="WORK">ish</option>
      <option value="CABLE">kabel</option>
      <option value="EQUIPMENT">uskuna</option>
    </select>
  );
}

function ConfidenceDot({ c, manual }: { c: number; manual: boolean }) {
  if (manual) return <span className="inline-block h-2.5 w-2.5 rounded-full bg-slate-400" title="Qo'lda tahrirlangan" />;
  const cls = c >= 0.75 ? "bg-green-500" : c >= 0.5 ? "bg-amber-400" : "bg-red-500";
  return <span className={`inline-block h-2.5 w-2.5 rounded-full ${cls}`} title={`AI ishonchi: ${Math.round(c * 100)}%`} />;
}

export function EstimateTable({
  estimateId,
  sections,
  rows,
  norms,
  readOnly,
  vars,
  cond,
  repair,
}: {
  estimateId: string;
  sections: { code: string; name: string }[];
  rows: Row[];
  norms: { code: string; name: string; unit: string }[];
  readOnly?: boolean;
  vars: { name: string; expr: string }[];
  cond: CondCtx;
  repair: boolean;
}) {
  const hasCond = !!(cond.condMain || cond.condExtra);
  const values = useMemo(() => evalVars(vars), [vars]);
  const [, start] = useTransition();
  const [openNote, setOpenNote] = useState<string | null>(null);
  const [addCode, setAddCode] = useState("");
  const [addQty, setAddQty] = useState("");
  let n = 0;

  return (
    <div className="card overflow-x-auto p-0">
      <table className="w-full min-w-[980px] text-sm">
        <thead className="bg-brand-700 text-left text-xs uppercase text-white">
          <tr>
            <th className="px-3 py-2">№</th>
            <th className="px-2 py-2">Kod</th>
            <th className="px-2 py-2">Ishlar nomi</th>
            <th className="px-2 py-2">Birl.</th>
            <th className="px-2 py-2 text-right">Hajm</th>
            <th className="px-2 py-2 text-right">Ish haqi</th>
            <th className="px-2 py-2 text-right">Mashina</th>
            <th className="px-2 py-2 text-right">Material / uskuna</th>
            <th className="px-2 py-2 text-right">Jami, so'm</th>
            <th className="px-2 py-2" />
          </tr>
        </thead>
        <tbody>
          {sections.map((s) => {
            const list = rows.filter((r) => r.section === s.code);
            if (!list.length) return null;
            const eff = new Map(list.map((r) => [r.id, effUnits(r, cond)]));
            const sub = list.reduce((a, r) => { const u = eff.get(r.id)!; return a + r.quantity * (u.labor + u.machine + u.material); }, 0);
            return [
              <tr key={s.code} className="bg-brand-50">
                <td colSpan={8} className="px-3 py-2 font-semibold text-brand-900">{s.name}</td>
                <td className="px-2 py-2 text-right font-semibold text-brand-900">{fmtSum(sub)}</td>
                <td />
              </tr>,
              ...list.map((r) => {
                n++;
                const u = eff.get(r.id)!;
                const total = r.quantity * (u.labor + u.machine + u.material);
                const k = u.k;
                const kShown = k.kLabor !== 1 || k.kMachine !== 1 || k.kMaterial !== 1;
                return [
                  <tr key={r.id} className={`border-t border-slate-100 ${r.confidence < 0.5 && !r.manual ? "bg-red-50/40" : ""}`}>
                    <td className="px-3 py-1.5 text-slate-500">{n}</td>
                    <td className="px-2 py-1.5 font-mono text-xs text-slate-500">{r.normCode ?? "—"}</td>
                    <td className="px-2 py-1.5">
                      <div className="flex items-start gap-2">
                        <span className="mt-1.5"><ConfidenceDot c={r.confidence} manual={r.manual} /></span>
                        <span>{r.name} <KindTag row={r} readOnly={readOnly} /></span>
                        {(r.note || r.source || r.formula || !readOnly) && (
                          <button onClick={() => setOpenNote(openNote === r.id ? null : r.id)} title="Hajm asosi">
                            <Info className="mt-0.5 h-3.5 w-3.5 text-slate-400 hover:text-brand-600" />
                          </button>
                        )}
                      </div>
                    </td>
                    <td className="px-2 py-1.5 text-slate-600">{r.unit}</td>
                    <td className="px-2 py-1.5 w-28">{readOnly ? fmtQty(r.quantity) : <QtyCell row={r} values={values} />}</td>
                    <td className="px-2 py-1.5 w-28">{readOnly ? fmtSum(r.laborUnit) : <Cell row={r} field="laborUnit" money />}</td>
                    <td className="px-2 py-1.5 w-28">{readOnly ? fmtSum(r.machineUnit) : <Cell row={r} field="machineUnit" money />}</td>
                    <td className="px-2 py-1.5 w-28">{readOnly ? fmtSum(r.materialUnit) : <Cell row={r} field="materialUnit" money />}</td>
                    <td className="px-2 py-1.5 text-right font-medium">
                      {fmtSum(total)}
                      {kShown && (
                        <button
                          onClick={() => setOpenNote(openNote === r.id ? null : r.id)}
                          className="ml-1 rounded bg-amber-100 px-1 text-[10px] font-semibold text-amber-800"
                          title={k.parts.join("; ")}
                        >
                          K{k.kLabor === k.kMachine ? `×${fmtK(k.kLabor)}` : `×${fmtK(k.kLabor)}/${fmtK(k.kMachine)}`}{k.kMaterial === 0 ? " −mat" : ""}
                        </button>
                      )}
                    </td>
                    <td className="px-2 py-1.5">
                      {!readOnly && (
                        <button onClick={() => confirm("Pozitsiyani o'chirasizmi?") && start(() => deleteItemAction(r.id))} title="O'chirish">
                          <Trash2 className="h-4 w-4 text-slate-400 hover:text-red-600" />
                        </button>
                      )}
                    </td>
                  </tr>,
                  openNote === r.id && (
                    <tr key={r.id + "-note"} className="bg-slate-50">
                      <td />
                      <td colSpan={9} className="px-2 py-2 text-xs text-slate-600">
                        <FormulaInfo row={r} values={values} />
                        {r.note && <p><b>Izoh:</b> {r.note}</p>}
                        {r.source && <p><b>Manba:</b> {r.source}</p>}
                        <p><b>AI ishonchi:</b> {Math.round(r.confidence * 100)}%</p>
                        {(k.parts.length > 0 || k.skipped.length > 0) && (
                          <p>
                            <b>Koeffitsiyent:</b> ish haqi ×{fmtK(k.kLabor)}, mashina ×{fmtK(k.kMachine)}{k.kMaterial === 0 ? ", materiallarsiz" : ""}
                            {k.parts.length > 0 && <> — {k.parts.join("; ")}</>}
                            {k.skipped.length > 0 && <span className="text-slate-500"> ({k.skipped.join("; ")})</span>}
                          </p>
                        )}
                        {!readOnly && <CoefEditor key={`${r.id}-${r.special}-${r.demolition}-${r.condOff}`} row={r} repair={repair} hasCond={hasCond} />}
                      </td>
                    </tr>
                  ),
                ];
              }),
            ];
          })}
        </tbody>
      </table>
      {!readOnly && (
        <div className="flex flex-wrap items-center gap-2 border-t border-slate-200 p-3">
          <select value={addCode} onChange={(e) => setAddCode(e.target.value)} className="input max-w-md">
            <option value="">+ Me'yor (ERSN) yoki resurs qo'shish...</option>
            {norms.map((nm) => <option key={nm.code} value={nm.code}>{nm.code} — {nm.name} ({nm.unit})</option>)}
          </select>
          <input
            value={norms.some((n) => n.code === addCode) ? "" : addCode}
            onChange={(e) => setAddCode(e.target.value.trim())}
            placeholder="yoki SRN kodi: Е0601-001-22"
            className="input w-52"
          />
          <input value={addQty} onChange={(e) => setAddQty(e.target.value)} placeholder="Hajm" className="input w-28" />
          <button
            className="btn-ghost"
            disabled={!addCode || !addQty}
            onClick={() => start(async () => { await addNormItemAction(estimateId, addCode, addQty); setAddCode(""); setAddQty(""); })}
          >
            <Plus className="h-4 w-4" /> Qo'shish
          </button>
        </div>
      )}
    </div>
  );
}
