import Link from "next/link";
import { BadgeCheck, Calculator, Check, FileSpreadsheet, Gavel, Gift, HardHat, ListChecks, ScanLine, Sparkles, Timer, X } from "lucide-react";
import { getSession } from "@/lib/auth";
import { PLANS, type PlanCode } from "@/lib/plans";
import { fmtSum } from "@/lib/format";

const PLAN_META: Record<PlanCode, { icon: typeof Gift; color: string; tagline: string; time: string; highlight?: boolean }> = {
  TRIAL: { icon: Gift, color: "text-slate-600", tagline: "Imkoniyatlarni sinab ko'rish uchun", time: "Smeta 3–10 daqiqada" },
  BROKER: { icon: Gavel, color: "text-accent-600", tagline: "Tenderga narx taklifi uchun tez va arzon", time: "Yiriklashtirilgan smeta ~3–7 daqiqada" },
  PRO: { icon: HardHat, color: "text-brand-600", tagline: "Qurilish va ekspertiza uchun to'liq hujjat", time: "Batafsil smeta ~5–10 daqiqada", highlight: true },
  PROMAX: { icon: BadgeCheck, color: "text-green-700", tagline: "Pro + smetani Smeta AI smetachisi tekshiradi", time: "AI smeta ~5–10 daqiqada, so'ng smetachi tekshiruvi" },
};

function Feat({ ok, children }: { ok: boolean; children: React.ReactNode }) {
  return (
    <li className={`flex items-center gap-2 ${ok ? "" : "text-slate-400"}`}>
      {ok ? <Check className="h-4 w-4 shrink-0 text-green-600" /> : <X className="h-4 w-4 shrink-0" />}
      {children}
    </li>
  );
}

export default async function Home() {
  const user = await getSession();
  return (
    <main>
      <header className="mx-auto flex max-w-6xl items-center justify-between px-6 py-5">
        <Link href="/" className="flex items-center gap-2 text-xl font-bold text-brand-700">
          <Calculator className="h-6 w-6" /> Smeta AI
        </Link>
        <nav className="flex gap-3">
          {user ? (
            <Link href="/dashboard" className="btn-primary">Kabinetga o'tish</Link>
          ) : (
            <>
              <Link href="/login" className="btn-ghost">Kirish</Link>
              <Link href="/register" className="btn-primary">Bepul boshlash</Link>
            </>
          )}
        </nav>
      </header>

      <section className="mx-auto max-w-6xl px-6 pb-16 pt-10 text-center">
        <span className="inline-flex items-center gap-2 rounded-full bg-brand-100 px-3 py-1 text-sm font-medium text-brand-700">
          <Sparkles className="h-4 w-4" /> O'zbekiston me'yorlari asosida
        </span>
        <h1 className="mx-auto mt-5 max-w-3xl text-4xl font-extrabold leading-tight text-brand-900 md:text-5xl">
          Qurilish smetasini sun'iy intellekt bilan <span className="text-accent-500">daqiqalarda</span> tuzing
        </h1>
        <p className="mx-auto mt-5 max-w-2xl text-lg text-slate-600">
          Chizma, hajmlar vedomosti yoki oddiy tavsifni yuklang — AI ishlar ro'yxatini, hajmlarni va narxlarni tayyorlaydi.
          Siz faqat tekshirasiz.
        </p>
        <div className="mt-8 flex justify-center gap-3">
          <Link href="/register" className="btn-accent px-6 py-3 text-base">Bepul sinab ko'rish</Link>
          <a href="#tariflar" className="btn-ghost px-6 py-3 text-base">Tariflar</a>
        </div>
      </section>

      <section className="mx-auto grid max-w-6xl gap-5 px-6 pb-16 md:grid-cols-4">
        {[
          { icon: ScanLine, t: "Chizmani o'qiydi", d: "PDF chizma, skaner, Excel vedomost yoki rasmdan hajmlarni chiqaradi" },
          { icon: ListChecks, t: "Me'yorga bog'laydi", d: "Har bir ishni me'yoriy bazaga bog'lab, ishonch darajasini ko'rsatadi" },
          { icon: Calculator, t: "Aniq hisoblaydi", d: "Resurs usuli: ish haqi, mashina, material — hisobni AI emas, tizim qiladi" },
          { icon: FileSpreadsheet, t: "Excel'ga chiqaradi", d: "Formulalar bilan tahrirlanadigan smeta va AI farazlari ro'yxati" },
        ].map(({ icon: Icon, t, d }) => (
          <div key={t} className="card">
            <Icon className="h-7 w-7 text-brand-500" />
            <h3 className="mt-3 font-semibold">{t}</h3>
            <p className="mt-1 text-sm text-slate-600">{d}</p>
          </div>
        ))}
      </section>

      <section id="tariflar" className="bg-white py-16">
        <div className="mx-auto max-w-6xl px-6">
          <h2 className="text-center text-3xl font-bold text-brand-900">Tariflar</h2>
          <p className="mx-auto mt-2 max-w-2xl text-center text-slate-600">
            Bepul sinab ko&apos;ring, keyin ishingizga mos tarifni tanlang: tender uchun tez smeta, to&apos;liq smeta yoki smetachi tasdiqlagan smeta.
          </p>
          <div className="mt-10 grid gap-5 md:grid-cols-2 xl:grid-cols-4">
            {Object.values(PLANS).map((p) => {
              const m = PLAN_META[p.code];
              return (
                <div key={p.code} className={`card flex flex-col ${m.highlight ? "border-2 border-brand-500" : ""}`}>
                  <div className={`flex items-center gap-2 ${m.color}`}>
                    <m.icon className="h-6 w-6" />
                    <span className="font-bold uppercase">{p.code === "PROMAX" ? "Pro Max" : p.code === "TRIAL" ? "Sinov" : p.code}</span>
                    {m.highlight && <span className="ml-auto rounded-full bg-brand-100 px-2 py-0.5 text-xs font-semibold text-brand-700">Ommabop</span>}
                  </div>
                  <h3 className="mt-2 text-xl font-bold">{p.name}</h3>
                  <p className="mt-1 text-sm text-slate-600">{m.tagline}</p>
                  <p className="mt-4 text-2xl font-extrabold">
                    {p.priceMonth ? fmtSum(p.priceMonth) : "Bepul"}
                    {p.priceMonth > 0 && <span className="text-sm font-medium text-slate-500"> so&apos;m / oy</span>}
                  </p>
                  <ul className="mt-5 flex-1 space-y-2 text-sm">
                    <li className="flex gap-2"><Timer className="h-4 w-4 shrink-0 text-accent-500" /> {m.time}</li>
                    <Feat ok>{p.aiEstimates} ta AI smeta / oy</Feat>
                    <Feat ok>{p.audits} ta smeta auditi / oy</Feat>
                    <Feat ok={p.tenderData}>O&apos;tgan tenderlar bilan solishtirish</Feat>
                    <Feat ok={p.officialForms}>Rasmiy shakllar (Forma 5, resurs, obyekt, yig&apos;ma)</Feat>
                    <Feat ok={!p.watermark}>Eksport &quot;SINOV&quot; belgisiz</Feat>
                    <Feat ok={p.reviews > 0}>{p.reviews > 0 ? `Smetachi tekshirib tasdiqlaydi: ${p.reviews} ta / oy` : "Smetachi tasdig'i"}</Feat>
                  </ul>
                  <Link href={user ? "/tarif" : "/register"} className={`mt-6 ${m.highlight ? "btn-primary" : "btn-ghost border border-slate-300"} justify-center`}>
                    {p.priceMonth ? "Tanlash" : "Bepul boshlash"}
                  </Link>
                </div>
              );
            })}
          </div>
          <p className="mt-6 text-center text-sm text-slate-500">Narxlar dastlabki. To&apos;lov 1, 3, 6 yoki 12 oyga qilinadi.</p>
        </div>
      </section>

      <footer className="py-8 text-center text-sm text-slate-500">© 2026 Smeta AI</footer>
    </main>
  );
}
