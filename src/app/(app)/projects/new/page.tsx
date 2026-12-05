import { requireUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { NewProjectForm } from "@/components/NewProjectForm";

export default async function NewProject() {
  const session = await requireUser();
  const user = await prisma.user.findUnique({ where: { id: session.id } });
  return (
    <div className="mx-auto max-w-3xl">
      <h1 className="mb-6 text-2xl font-bold">Yangi smeta</h1>
      <NewProjectForm defaultMode={user?.plan === "PRO" ? "PRO" : "BROKER"} />
    </div>
  );
}
