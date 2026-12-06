"use server";
import { redirect } from "next/navigation";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { createSession, destroySession, hashPassword, verifyPassword } from "@/lib/auth";
import { notifyNewUser } from "@/lib/notify";

export type FormState = { error?: string } | undefined;

export async function loginAction(_: FormState, fd: FormData): Promise<FormState> {
  const email = String(fd.get("email") ?? "").trim().toLowerCase();
  const password = String(fd.get("password") ?? "");
  const user = await prisma.user.findUnique({ where: { email } });
  if (!user || !user.active || !(await verifyPassword(password, user.passwordHash))) {
    return { error: "Email yoki parol noto'g'ri" };
  }
  await createSession({ id: user.id, name: user.name, email: user.email });
  redirect("/dashboard");
}

const RegisterSchema = z.object({
  name: z.string().trim().min(2, "Ismingizni kiriting"),
  email: z.string().trim().toLowerCase().email("Email noto'g'ri"),
  phone: z.string().trim().optional(),
  password: z.string().min(8, "Parol kamida 8 belgi bo'lsin"),
  plan: z.enum(["BROKER", "PRO"]).optional(), // faqat foydalanuvchi turi; tarifni taklif kodi yoki to'lov belgilaydi
  invite: z.string().trim().toUpperCase().max(40).optional(),
});

export async function registerAction(_: FormState, fd: FormData): Promise<FormState> {
  const parsed = RegisterSchema.safeParse(Object.fromEntries(fd));
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const { name, email, phone, password, invite } = parsed.data;
  if (await prisma.user.findUnique({ where: { email } })) return { error: "Bu email bilan ro'yxatdan o'tilgan" };
  // Pullik tarif faqat to'lov yoki taklif kodi bilan. Kodsiz — bepul sinov (TRIAL limitlari).
  let plan = "TRIAL";
  let planUntil: Date | null = null;
  if (invite) {
    const inv = await prisma.invite.findUnique({ where: { code: invite } });
    if (!inv || inv.uses >= inv.maxUses) return { error: "Taklif kodi noto'g'ri yoki ishlatib bo'lingan" };
    // bir vaqtda ikki kishi oxirgi o'rinni olmasligi uchun shartli yangilash
    const claimed = await prisma.invite.updateMany({ where: { code: inv.code, uses: { lt: inv.maxUses } }, data: { uses: { increment: 1 } } });
    if (!claimed.count) return { error: "Taklif kodi ishlatib bo'lingan" };
    plan = inv.plan;
    planUntil = new Date(Date.now() + inv.days * 86_400_000);
  }
  const user = await prisma.user.create({
    data: { name, email, phone: phone || null, passwordHash: await hashPassword(password), plan, planUntil, inviteCode: invite || null },
  });
  notifyNewUser(user);
  await createSession({ id: user.id, name: user.name, email: user.email });
  redirect("/dashboard");
}

export async function logoutAction() {
  destroySession();
  redirect("/");
}
