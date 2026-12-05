import "server-only";
import { prisma } from "./db";

/**
 * Tariflar (TZ 9-bo'lim, narxlar qoralama — bozor tadqiqotidan keyin aniqlanadi).
 * Limitlar oyiga: AI smetalar (qayta tuzish ham hisoblanadi) va auditlar.
 */
export type PlanCode = "TRIAL" | "BROKER" | "PRO" | "PROMAX";

export interface PlanDef {
  code: PlanCode;
  name: string;
  priceMonth: number; // so'm
  aiEstimates: number;
  audits: number;
  officialForms: boolean; // rasmiy shakllar (Forma 5, LRS, obyekt, yig'ma)
  reviews: number; // oyiga platforma smetachisi tekshiruvi (Pro Max)
  tenderData: boolean; // o'tgan tenderlar bilan solishtirish
  watermark: boolean;
  description: string;
}

export const PLANS: Record<PlanCode, PlanDef> = {
  TRIAL: {
    code: "TRIAL", name: "Bepul sinov", priceMonth: 0, aiEstimates: 2, audits: 1,
    officialForms: false, reviews: 0, tenderData: false, watermark: true,
    description: "2 ta AI smeta va 1 ta audit, eksportda \"SINOV\" belgisi",
  },
  BROKER: {
    code: "BROKER", name: "Broker", priceMonth: 400_000, aiEstimates: 15, audits: 3,
    officialForms: false, reviews: 0, tenderData: true, watermark: false,
    description: "Tender uchun tez smeta: 15 ta AI smeta/oy, tender minimal narxi, o'tgan tenderlar bilan solishtirish",
  },
  PRO: {
    code: "PRO", name: "Pro (smetachi)", priceMonth: 1_200_000, aiEstimates: 30, audits: 20,
    officialForms: true, reviews: 0, tenderData: true, watermark: false,
    description: "To'liq smeta: rasmiy shakllar, 20 ta audit/oy. Smetani o'zingiz tekshirib tasdiqlaysiz — javobgarlik sizda",
  },
  // ⚠ narx va limit — qoralama (smetachi mehnati xarajatiga qarab aniqlanadi)
  PROMAX: {
    code: "PROMAX", name: "Pro Max (tasdiqlangan smeta)", priceMonth: 3_500_000, aiEstimates: 30, audits: 20,
    officialForms: true, reviews: 5, tenderData: true, watermark: false,
    description: "Pro + tayyor smetani Smeta AI smetachisi tekshirib tasdiqlaydi: 5 ta tekshiruv/oy",
  },
};

export const planName = (code: string) => PLANS[code as PlanCode]?.name ?? code;

/** Foydalanuvchining amaldagi tarifi: muddati o'tgan pullik tarif → TRIAL. ADMIN — cheklovsiz PRO. */
export async function effectivePlan(userId: string) {
  const u = await prisma.user.findUniqueOrThrow({ where: { id: userId }, select: { plan: true, planUntil: true, role: true } });
  const expired = u.planUntil != null && u.planUntil.getTime() < Date.now();
  const code: PlanCode = u.role === "ADMIN" ? "PROMAX" : expired ? "TRIAL" : ((PLANS[u.plan as PlanCode] ? u.plan : "TRIAL") as PlanCode);
  return { plan: PLANS[code], until: u.planUntil, expired: expired && u.plan !== "TRIAL", unlimited: u.role === "ADMIN", storedPlan: u.plan };
}

const monthStart = () => {
  const d = new Date();
  return new Date(d.getFullYear(), d.getMonth(), 1);
};

export async function usageThisMonth(userId: string) {
  const since = monthStart();
  const [aiEstimates, audits] = await Promise.all([
    prisma.estimate.count({ where: { project: { ownerId: userId }, engine: { not: "DEMO" }, createdAt: { gte: since } } }),
    prisma.audit.count({ where: { ownerId: userId, createdAt: { gte: since } } }),
  ]);
  const reviews = await prisma.estimate.count({ where: { project: { ownerId: userId }, submittedAt: { gte: since } } });
  return { aiEstimates, audits, reviews };
}

/** Limit tekshiruvi: ruxsat bo'lmasa — foydalanuvchiga ko'rsatiladigan xabar. */
export async function checkLimit(userId: string, what: "aiEstimates" | "audits" | "reviews"): Promise<string | null> {
  const { plan, unlimited, expired } = await effectivePlan(userId);
  if (unlimited) return null;
  const used = (await usageThisMonth(userId))[what];
  if (used < plan[what]) return null;
  const label = what === "aiEstimates" ? "AI smeta" : what === "audits" ? "audit" : "smetachi tekshiruvi";
  return `${expired ? "Tarif muddati tugagan. " : ""}"${plan.name}" tarifida oyiga ${plan[what]} ta ${label} — limit tugadi. Tarifni /tarif sahifasida yangilang.`;
}

export async function hasFeature(userId: string, f: "officialForms" | "tenderData") {
  const { plan } = await effectivePlan(userId);
  return plan[f];
}
