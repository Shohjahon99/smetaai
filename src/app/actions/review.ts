"use server";
import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { requireAdmin } from "@/lib/admin";
import { checkLimit, effectivePlan } from "@/lib/plans";
import { isReviewer } from "@/lib/review";
import { notifyReviewRequest } from "@/lib/notify";

/** Egasi va oxirgi versiya */
async function ownLatest(estimateId: string) {
  const user = await requireUser();
  const est = await prisma.estimate.findFirst({ where: { id: estimateId, project: { ownerId: user.id } } });
  if (!est) throw new Error("Smeta topilmadi");
  const latest = await prisma.estimate.findFirst({ where: { projectId: est.projectId }, orderBy: { version: "desc" }, select: { id: true } });
  if (latest?.id !== est.id) throw new Error("Faqat oxirgi versiya tasdiqlanadi");
  return { user, est };
}

const done = (projectId: string) => {
  revalidatePath(`/projects/${projectId}`);
  revalidatePath("/tekshiruv");
  revalidatePath("/dashboard");
};

/** Pro: tuzuvchi smetani o'zi tekshirdi va javobgarlikni oladi. */
export async function selfApproveAction(estimateId: string) {
  const { user, est } = await ownLatest(estimateId);
  if (est.reviewStatus === "PENDING" || est.reviewStatus === "APPROVED") throw new Error("Smeta smetachi tekshiruvida yoki tasdiqlangan");
  const { plan } = await effectivePlan(user.id);
  if (!plan.officialForms) throw new Error("Tasdiqlash Pro tarifida mavjud");
  await prisma.estimate.update({
    where: { id: est.id },
    data: { reviewStatus: "SELF", reviewerId: user.id, reviewerName: user.name, reviewedAt: new Date(), reviewNote: "" },
  });
  done(est.projectId);
}

/** Pro Max: platforma smetachisiga yuborish. */
export async function submitForReviewAction(estimateId: string) {
  const { user, est } = await ownLatest(estimateId);
  if (est.reviewStatus === "PENDING" || est.reviewStatus === "APPROVED") throw new Error("Smeta allaqachon tekshiruvda yoki tasdiqlangan");
  const { plan } = await effectivePlan(user.id);
  if (!plan.reviews) throw new Error("Smetachi tekshiruvi Pro Max tarifida mavjud");
  // qaytarilganini qayta yuborish yangi tekshiruv hisoblanmaydi
  if (!est.submittedAt) {
    const limit = await checkLimit(user.id, "reviews");
    if (limit) throw new Error(limit);
  }
  await prisma.estimate.update({
    where: { id: est.id },
    data: { reviewStatus: "PENDING", submittedAt: est.submittedAt ?? new Date(), reviewerId: null, reviewerName: "", reviewedAt: null },
  });
  notifyReviewRequest(est.id);
  done(est.projectId);
}

/** Egasi: tasdiqni bekor qilib tahrirlashga ochish yoki tekshiruvdan qaytarib olish. */
export async function reopenEstimateAction(estimateId: string) {
  const { est } = await ownLatest(estimateId);
  await prisma.estimate.update({
    where: { id: est.id },
    data: { reviewStatus: "", reviewerId: null, reviewerName: "", reviewedAt: null },
  });
  done(est.projectId);
}

/** Platforma smetachisi (MODERATOR/ADMIN): tasdiqlash yoki izoh bilan qaytarish. */
export async function decideReviewAction(estimateId: string, decision: "APPROVED" | "RETURNED", note: string) {
  const user = await requireUser();
  const me = await prisma.user.findUnique({ where: { id: user.id }, select: { role: true, name: true } });
  if (!isReviewer(me?.role)) throw new Error("Faqat platforma smetachisi uchun");
  const est = await prisma.estimate.findUnique({ where: { id: estimateId } });
  if (!est || est.reviewStatus !== "PENDING") throw new Error("Smeta tekshiruvda emas");
  const text = note.trim().slice(0, 3000);
  if (decision === "RETURNED" && text.length < 5) throw new Error("Qaytarish sababini yozing");
  await prisma.estimate.update({
    where: { id: estimateId },
    data: { reviewStatus: decision, reviewNote: text, reviewerId: user.id, reviewerName: me!.name, reviewedAt: new Date() },
  });
  done(est.projectId);
}

/** Admin: foydalanuvchi rolini o'zgartirish (MODERATOR — platforma smetachisi). */
export async function setRoleAction(userId: string, fd: FormData) {
  const admin = await requireAdmin();
  const role = String(fd.get("role"));
  if (!["USER", "MODERATOR"].includes(role)) throw new Error("Rol noto'g'ri");
  if (userId === admin.id) throw new Error("O'z rolingizni o'zgartirib bo'lmaydi");
  const u = await prisma.user.findUnique({ where: { id: userId }, select: { role: true } });
  if (u?.role === "ADMIN") throw new Error("Administrator rolini bu yerda o'zgartirib bo'lmaydi");
  await prisma.user.update({ where: { id: userId }, data: { role } });
  revalidatePath("/admin");
}
