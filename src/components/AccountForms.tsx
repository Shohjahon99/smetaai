"use client";
import { useState } from "react";
import { useFormState, useFormStatus } from "react-dom";
import { usePathname } from "next/navigation";
import { MessageSquare, X } from "lucide-react";
import { saveSettingsAction, sendFeedbackAction } from "@/app/actions/account";

function Btn({ children }: { children: React.ReactNode }) {
  const { pending } = useFormStatus();
  return <button className="btn-primary" disabled={pending}>{pending ? "Saqlanmoqda..." : children}</button>;
}

export function SettingsForm({ v }: { v: { companyName: string; companyInn: string; ownOverheadPct: string; ownProfitPct: string } }) {
  const [state, action] = useFormState(saveSettingsAction, null);
  return (
    <form action={action} className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <div><label className="label">Kompaniya nomi</label><input name="companyName" defaultValue={v.companyName} className="input" /></div>
        <div><label className="label">STIR</label><input name="companyInn" defaultValue={v.companyInn} inputMode="numeric" maxLength={9} className="input" /></div>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label className="label">Haqiqiy ustama xarajatlar, %</label>
          <input name="ownOverheadPct" defaultValue={v.ownOverheadPct} placeholder="masalan 9.5" className="input" />
          <p className="mt-1 text-xs text-slate-500">
            Ofis, boshqaruv, ish haqi fondi soliqlari va h.k. — to&apos;g&apos;ridan-to&apos;g&apos;ri xarajatlarga nisbatan. Smetada pudratchiga 17% beriladi;
            shundan haqiqiy xarajatingizdan ortig&apos;i — foydangiz. Bo&apos;sh qolsa 8% taxmin olinadi.
          </p>
        </div>
        <div>
          <label className="label">Kerakli minimal foyda, %</label>
          <input name="ownProfitPct" defaultValue={v.ownProfitPct} placeholder="masalan 5" className="input" />
          <p className="mt-1 text-xs text-slate-500">Tender panelida &quot;maqsadli narx&quot; va shu foyda bilan maksimal chegirma ko&apos;rsatiladi.</p>
        </div>
      </div>
      <div className="flex items-center gap-3">
        <Btn>Saqlash</Btn>
        {state?.ok && <span className="text-sm text-green-700">Saqlandi ✓</span>}
        {state?.error && <span className="text-sm text-red-600">{state.error}</span>}
      </div>
    </form>
  );
}

/** Pilot davri: har sahifada fikr qoldirish tugmasi. */
export function FeedbackWidget() {
  const [open, setOpen] = useState(false);
  const path = usePathname();
  const [state, action] = useFormState(sendFeedbackAction, null);
  return (
    <div className="fixed bottom-4 right-4 z-40">
      {open ? (
        <div className="card w-80 space-y-2 shadow-lg">
          <div className="flex items-center justify-between">
            <b className="text-sm">Fikringiz (pilot)</b>
            <button onClick={() => setOpen(false)} className="text-slate-400"><X className="h-4 w-4" /></button>
          </div>
          {state?.ok ? (
            <p className="text-sm text-green-700">Rahmat! Fikringiz yetib keldi.</p>
          ) : (
            <form action={action} className="space-y-2">
              <input type="hidden" name="page" value={path} />
              <select name="rating" className="input" defaultValue="">
                <option value="">Baho (ixtiyoriy)</option>
                {[5, 4, 3, 2, 1].map((n) => <option key={n} value={n}>{"★".repeat(n)}</option>)}
              </select>
              <textarea name="text" rows={4} className="input" placeholder="Nima noto'g'ri yoki nima yetishmayapti? Qaysi pozitsiya xato hisoblandi?" required />
              {state?.error && <p className="text-xs text-red-600">{state.error}</p>}
              <Btn>Yuborish</Btn>
            </form>
          )}
        </div>
      ) : (
        <button onClick={() => setOpen(true)} className="btn-primary rounded-full shadow-lg"><MessageSquare className="h-4 w-4" /> Fikr bildirish</button>
      )}
    </div>
  );
}
