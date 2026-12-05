import Link from "next/link";
import { Calculator } from "lucide-react";
import { RegisterForm } from "@/components/AuthForms";

export default function Page() {
  return (
    <main className="flex min-h-screen items-center justify-center px-4">
      <div className="card w-full max-w-md">
        <Link href="/" className="mb-6 flex items-center gap-2 text-xl font-bold text-brand-700">
          <Calculator className="h-6 w-6" /> Smeta AI
        </Link>
        <h1 className="mb-5 text-2xl font-bold">Ro'yxatdan o'tish</h1>
        <RegisterForm />
      </div>
    </main>
  );
}
