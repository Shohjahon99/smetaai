import Link from "next/link";
import { Calculator, FileSpreadsheet, Gavel, HardHat, ListChecks, ScanLine, Sparkles, Timer } from "lucide-react";
import { getSession } from "@/lib/auth";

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
          <h2 className="text-center text-3xl font-bold text-brand-900">Ikki xil ehtiyoj — ikki xil tarif</h2>
          <div className="mt-10 grid gap-6 md:grid-cols-2">
            <div className="card border-2 border-accent-500">
              <div className="flex items-center gap-2 text-accent-600"><Gavel className="h-6 w-6" /><span className="font-bold">BROKER</span></div>
              <h3 className="mt-2 text-2xl font-bold">Tender Smeta</h3>
              <p className="mt-1 text-slate-600">Tenderga narx taklifi uchun tez va arzon</p>
              <p className="mt-4 text-3xl font-extrabold">~400 000 <span className="text-base font-medium text-slate-500">so'm / oy</span></p>
              <ul className="mt-5 space-y-2 text-sm">
                <li className="flex gap-2"><Timer className="h-4 w-4 text-accent-500" /> 5–15 daqiqada yiriklashtirilgan smeta</li>
                <li>✓ Tender narx strategiyasi: tavsiya narx va zarar chegarasi</li>
                <li>✓ O'xshash obyektlar bilan 1 m² narxini solishtirish</li>
                <li>✓ Tender arxivi va natijalar</li>
                <li>✓ Excel eksport</li>
              </ul>
            </div>
            <div className="card border-2 border-brand-500">
              <div className="flex items-center gap-2 text-brand-600"><HardHat className="h-6 w-6" /><span className="font-bold">PRO</span></div>
              <h3 className="mt-2 text-2xl font-bold">Pro Smeta</h3>
              <p className="mt-1 text-slate-600">Qurilish va ekspertiza uchun to'liq hujjat</p>
              <p className="mt-4 text-3xl font-extrabold">~1 200 000 <span className="text-base font-medium text-slate-500">so'm / oy</span></p>
              <ul className="mt-5 space-y-2 text-sm">
                <li>✓ Batafsil me'yoriy smeta (resurs usuli)</li>
                <li>✓ Har bir hajmning asosi va manbasi</li>
                <li>✓ Qo'lda tahrir, versiyalar</li>
                <li>✓ Broker tarifining barcha imkoniyatlari</li>
                <li className="text-slate-400">◦ Tez orada: lokal/obyekt/yig'ma smeta shakllari, jamoa ishi</li>
              </ul>
            </div>
          </div>
          <p className="mt-6 text-center text-sm text-slate-500">Narxlar dastlabki. Sinov davrida barcha imkoniyatlar bepul.</p>
        </div>
      </section>

      <footer className="py-8 text-center text-sm text-slate-500">© 2026 Smeta AI</footer>
    </main>
  );
}
