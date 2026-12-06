import { updatePriceRuleAction } from "@/app/actions/project";
import { MHTEM, MHTEM_DATE, PRICE_RULES, priceRuleOf } from "@/lib/price-rules";

const fmt = (v: number) => Math.round(v).toLocaleString("ru-RU").replace(/,/g, " ");

/** Narx qoidasi: standart (17%) yoki VMQ 583 — 2027-yildan davlat obyektlari (27% + 2,5/5% + yagona ish haqi stavkasi). */
export function PriceRulePanel({
  estimateId,
  priceRule,
  prodPct,
  laborRate,
  laborK,
  laborDelta,
  readOnly,
}: {
  estimateId: string;
  priceRule: string;
  prodPct: number;
  laborRate: number;
  laborK: number;
  /** ish haqi stavkasi tufayli jami qancha o'zgargani (QQS bilan) */
  laborDelta: number;
  readOnly: boolean;
}) {
  const rule = priceRuleOf(priceRule);
  const remote = rule.code !== "" && prodPct >= rule.prodRemotePct && rule.prodRemotePct > 0;
  return (
    <div className="card">
      <h2 className="mb-1 font-bold">Narx qoidasi</h2>
      <p className="text-sm">
        <b>{rule.name}</b>
      </p>
      {rule.code ? (
        <ul className="mt-2 space-y-0.5 text-xs text-slate-600">
          <li>Pudratchi: boshqa xarajatlar {rule.overheadPct}% + rentabellik {rule.profitPct}% = {rule.contractorPct}%</li>
          <li>Qo&apos;shimcha ishlab chiqarish xarajatlari: {prodPct}%</li>
          <li>
            Ish haqi: {fmt(laborRate)} so&apos;m/kishi-soat (MHTEM {fmt(MHTEM)} × 5%), bazaga nisbatan ×{laborK.toFixed(2).replace(".", ",")}
            {laborDelta !== 0 && <> · smetaga ta&apos;siri: <b>{laborDelta > 0 ? "+" : ""}{fmt(laborDelta)} so&apos;m</b></>}
          </li>
        </ul>
      ) : (
        <p className="mt-1 text-xs text-slate-600">Pudratchi xarajatlari 17%, ish haqi narx bazasidagi stavkada.</p>
      )}
      {!readOnly && (
        <form action={updatePriceRuleAction.bind(null, estimateId)} className="mt-3 space-y-2 text-sm">
          <select name="priceRule" defaultValue={rule.code} className="input">
            {PRICE_RULES.map((r) => (
              <option key={r.code} value={r.code}>{r.name}</option>
            ))}
          </select>
          <label className="flex items-center gap-2 text-xs text-slate-600">
            <input type="checkbox" name="remote" defaultChecked={remote} />
            Tog&apos;li, cho&apos;l yoki borish qiyin hudud (qo&apos;shimcha xarajat 5%)
          </label>
          <button className="btn-ghost w-full">Qo&apos;llash</button>
        </form>
      )}
      <p className="mt-2 text-[11px] leading-snug text-slate-400">
        VMQ 21.10.2026 yildagi 583-son qarori 2027-yil 1-yanvardan kuchga kiradi. U budjet hisobidan va davlat ulushi 50% dan
        ortiq korxonalar buyurtma qilgan obyektlarga qo&apos;llanadi. Foizlar qaror sharhlaridan olingan, rasmiy matn bilan
        tekshiring. MHTEM {MHTEM_DATE}-yil holatida. Xususiy buyurtmalarda standart qoida qoladi.
      </p>
    </div>
  );
}
