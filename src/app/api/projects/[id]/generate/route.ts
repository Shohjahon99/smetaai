import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { generateEstimate } from "@/lib/ai/pipeline";
import { activeEngine } from "@/lib/ai/provider";
import { checkLimit } from "@/lib/plans";
import { notifyEstimate, notifyEstimateFailed } from "@/lib/notify";

export const runtime = "nodejs";
export const maxDuration = 600;

export async function POST(_: Request, { params }: { params: { id: string } }) {
  const user = await getSession();
  if (!user) return NextResponse.json({ error: "Avtorizatsiya kerak" }, { status: 401 });
  const project = await prisma.project.findFirst({ where: { id: params.id, ownerId: user.id } });
  if (!project) return NextResponse.json({ error: "Loyiha topilmadi" }, { status: 404 });
  if (project.status === "PROCESSING") return NextResponse.json({ error: "Smeta allaqachon tuzilmoqda" }, { status: 409 });
  const pending = await prisma.estimate.findFirst({ where: { projectId: project.id, reviewStatus: "PENDING" }, select: { id: true } });
  if (pending) return NextResponse.json({ error: "Smeta moderator tekshiruvida — avval tekshiruvdan qaytarib oling" }, { status: 409 });
  // DEMO (AI'siz) rejim limitga kirmaydi
  if (activeEngine() !== "DEMO") {
    const limit = await checkLimit(user.id, "aiEstimates");
    if (limit) return NextResponse.json({ error: limit }, { status: 402 });
  }
  try {
    const est = await generateEstimate(project.id);
    notifyEstimate(est.id);
    return NextResponse.json({ estimateId: est.id });
  } catch (e) {
    notifyEstimateFailed(project.id, e instanceof Error ? e.message : String(e));
    return NextResponse.json({ error: e instanceof Error ? e.message : "Xato" }, { status: 500 });
  }
}
