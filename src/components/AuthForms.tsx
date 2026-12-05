"use client";
import { useFormState, useFormStatus } from "react-dom";
import Link from "next/link";
import { loginAction, registerAction } from "@/app/actions/auth";

function Submit({ children }: { children: React.ReactNode }) {
  const { pending } = useFormStatus();
  return (
    <button className="btn-primary w-full" disabled={pending}>
      {pending ? "Kuting..." : children}
    </button>
  );
}

export function LoginForm() {
  const [state, action] = useFormState(loginAction, undefined);
  return (
    <form action={action} className="space-y-4">
      <div>
        <label className="label">Email</label>
        <input name="email" type="email" required className="input" />
      </div>
      <div>
        <label className="label">Parol</label>
        <input name="password" type="password" required className="input" />
      </div>
      {state?.error && <p className="text-sm text-red-600">{state.error}</p>}
      <Submit>Kirish</Submit>
      <p className="text-center text-sm text-slate-600">
        Hisobingiz yo'qmi? <Link href="/register" className="font-semibold text-brand-600">Ro'yxatdan o'tish</Link>
      </p>
    </form>
  );
}

export function RegisterForm() {
  const [state, action] = useFormState(registerAction, undefined);
  return (
    <form action={action} className="space-y-4">
      <div>
        <label className="label">Ism yoki kompaniya nomi</label>
        <input name="name" required className="input" />
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label className="label">Email</label>
          <input name="email" type="email" required className="input" />
        </div>
        <div>
          <label className="label">Telefon</label>
          <input name="phone" placeholder="+998" className="input" />
        </div>
      </div>
      <div>
        <label className="label">Parol</label>
        <input name="password" type="password" minLength={8} required className="input" />
      </div>
      <div>
        <label className="label">Siz kimsiz?</label>
        <div className="grid grid-cols-2 gap-3">
          <label className="flex cursor-pointer items-start gap-2 rounded-lg border border-slate-300 p-3 has-[:checked]:border-accent-500 has-[:checked]:bg-amber-50">
            <input type="radio" name="plan" value="BROKER" defaultChecked className="mt-1" />
            <span><b>Tender broker</b><br /><span className="text-xs text-slate-500">Tez smeta tender uchun</span></span>
          </label>
          <label className="flex cursor-pointer items-start gap-2 rounded-lg border border-slate-300 p-3 has-[:checked]:border-brand-500 has-[:checked]:bg-brand-50">
            <input type="radio" name="plan" value="PRO" className="mt-1" />
            <span><b>Smetachi</b><br /><span className="text-xs text-slate-500">To'liq smeta hujjati</span></span>
          </label>
        </div>
      </div>
      <div>
        <label className="label">Taklif kodi (pilot ishtirokchilari uchun, ixtiyoriy)</label>
        <input name="invite" placeholder="masalan PILOT-7KQ2" className="input uppercase" autoComplete="off" />
        <p className="mt-1 text-xs text-slate-500">Kodsiz — bepul sinov (2 ta AI smeta, 1 ta audit). Kod bilan — Pro tarif bepul muddatga.</p>
      </div>
      {state?.error && <p className="text-sm text-red-600">{state.error}</p>}
      <Submit>Ro'yxatdan o'tish</Submit>
      <p className="text-center text-sm text-slate-600">
        Hisobingiz bormi? <Link href="/login" className="font-semibold text-brand-600">Kirish</Link>
      </p>
    </form>
  );
}
