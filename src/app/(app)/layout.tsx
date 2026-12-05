import Link from "next/link";
import { Calculator, LogOut, Plus, Settings } from "lucide-react";
import { requireUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { logoutAction } from "@/app/actions/auth";
import { activeEngine, ENGINE_LABEL } from "@/lib/ai/provider";
import { effectivePlan } from "@/lib/plans";
import { FeedbackWidget } from "@/components/AccountForms";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const session = await requireUser();
  const user = await prisma.user.findUnique({ where: { id: session.id } });
  const engine = activeEngine();
  const { plan } = await effectivePlan(session.id);
  const pendingReviews = user?.role === "ADMIN" || user?.role === "MODERATOR" ? await prisma.estimate.count({ where: { reviewStatus: "PENDING" } }) : 0;
  return (
    <div className="min-h-screen">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-6 py-3">
          <div className="flex flex-wrap items-center gap-x-6 gap-y-2">
            <Link href="/dashboard" className="flex items-center gap-2 text-lg font-bold text-brand-700">
              <Calculator className="h-5 w-5" /> Smeta AI
            </Link>
            <Link href="/dashboard" className="text-sm font-medium text-slate-600 hover:text-brand-600">Loyihalar</Link>
            <Link href="/audit" className="text-sm font-medium text-slate-600 hover:text-brand-600">Audit</Link>
            <Link href="/tenderlar" className="text-sm font-medium text-slate-600 hover:text-brand-600">Tenderlar</Link>
            {(user?.role === "ADMIN" || user?.role === "MODERATOR") && (
              <Link href="/tekshiruv" className="text-sm font-medium text-slate-600 hover:text-brand-600">
                Tekshiruv{pendingReviews > 0 && <span className="ml-1 rounded-full bg-amber-500 px-1.5 text-xs font-bold text-white">{pendingReviews}</span>}
              </Link>
            )}
            {user?.role === "ADMIN" && (
              <>
                <Link href="/baza" className="text-sm font-medium text-slate-600 hover:text-brand-600">Me&apos;yoriy baza</Link>
                <Link href="/admin" className="text-sm font-medium text-slate-600 hover:text-brand-600">Boshqaruv</Link>
              </>
            )}
          </div>
          <div className="flex items-center gap-3">
            <span
              className={`rounded-full px-3 py-1 text-xs font-semibold ${engine === "DEMO" ? "bg-amber-100 text-amber-800" : "bg-green-100 text-green-800"}`}
              title="Smeta tuzadigan AI (.env dagi AI_PROVIDER)"
            >
              {ENGINE_LABEL[engine]}
            </span>
            <Link href="/tarif" title="Tarif va limitlar" className={`rounded-full px-3 py-1 text-xs font-bold ${plan.code === "PRO" || plan.code === "PROMAX" ? "bg-brand-100 text-brand-700" : "bg-amber-100 text-amber-700"}`}>
              {plan.code === "PROMAX" ? "PRO MAX" : plan.code === "PRO" ? "PRO" : plan.code === "BROKER" ? "BROKER" : "SINOV"}
            </Link>
            <Link href="/sozlamalar" className="flex items-center gap-1 text-sm text-slate-600 hover:text-brand-600" title="Kompaniya sozlamalari">
              <Settings className="h-4 w-4" />{session.name}
            </Link>
            <Link href="/projects/new" className="btn-primary"><Plus className="h-4 w-4" /> Yangi smeta</Link>
            <form action={logoutAction}>
              <button className="btn-ghost px-2" title="Chiqish"><LogOut className="h-4 w-4" /></button>
            </form>
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-7xl px-6 py-8">{children}</main>
      <FeedbackWidget />
    </div>
  );
}
