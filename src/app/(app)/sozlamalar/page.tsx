import { Settings } from "lucide-react";
import { requireUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { SettingsForm } from "@/components/AccountForms";

export default async function SettingsPage() {
  const s = await requireUser();
  const u = await prisma.user.findUniqueOrThrow({ where: { id: s.id } });
  return (
    <div className="max-w-3xl space-y-6">
      <h1 className="flex items-center gap-2 text-2xl font-bold"><Settings className="h-6 w-6 text-brand-600" /> Kompaniya sozlamalari</h1>
      <div className="card">
        <SettingsForm
          v={{
            companyName: u.companyName ?? "",
            companyInn: u.companyInn ?? "",
            ownOverheadPct: u.ownOverheadPct?.toString() ?? "",
            ownProfitPct: u.ownProfitPct?.toString() ?? "",
          }}
        />
      </div>
    </div>
  );
}
