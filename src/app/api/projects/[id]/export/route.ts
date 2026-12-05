import { getSession } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { estimateToXlsx } from "@/lib/excel";
import { estimateToOfficialXlsx } from "@/lib/official-forms";
import { effectivePlan } from "@/lib/plans";
import { REGIONS, labelOf } from "@/lib/catalog";
import { isReviewer } from "@/lib/review";

export const runtime = "nodejs";

export async function GET(req: Request, { params }: { params: { id: string } }) {
  const user = await getSession();
  if (!user) return new Response("Avtorizatsiya kerak", { status: 401 });
  const url = new URL(req.url);
  const version = url.searchParams.get("v");
  const official = url.searchParams.get("form") === "official";
  const { plan } = await effectivePlan(user.id);
  const me = await prisma.user.findUnique({ where: { id: user.id }, select: { role: true } });
  // platforma smetachisi tekshiruvga yuborilgan smetalarni yuklab oladi
  const access = isReviewer(me?.role) ? { OR: [{ project: { ownerId: user.id } }, { submittedAt: { not: null } }] } : { project: { ownerId: user.id } };
  if (official && !plan.officialForms)
    return new Response("Rasmiy shakllar (Forma 5, resurs smetasi, obyekt va yig'ma smeta) Pro tarifida mavjud.", { status: 403, headers: { "Content-Type": "text/plain; charset=utf-8" } });
  const est = await prisma.estimate.findFirst({
    where: { projectId: params.id, ...access, ...(version ? { version: Number(version) } : {}) },
    orderBy: { version: "desc" },
    include: { items: true, assumptions: true, project: true, vars: { orderBy: [{ order: "asc" }, { name: "asc" }] } },
  });
  if (!est) return new Response("Smeta topilmadi", { status: 404 });
  const buf = official
    ? await estimateToOfficialXlsx(est, labelOf(REGIONS, est.project.region))
    : await estimateToXlsx(est, labelOf(REGIONS, est.project.region), plan.watermark);
  const safe = est.project.name.replace(/[^\p{L}\p{N} _-]/gu, "").trim().slice(0, 60) || "smeta";
  return new Response(new Uint8Array(buf), {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="smeta.xlsx"; filename*=UTF-8''${encodeURIComponent(`${safe} v${est.version}${official ? " rasmiy shakllar" : ""}.xlsx`)}`,
    },
  });
}
