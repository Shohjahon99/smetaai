import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";
import { NORMS, REGIONS } from "../src/lib/catalog";

const prisma = new PrismaClient();

async function main() {
  for (const r of REGIONS) {
    await prisma.region.upsert({ where: { code: r.code }, update: r, create: r });
  }
  for (const n of NORMS) {
    await prisma.normItem.upsert({ where: { code: n.code }, update: n, create: n });
  }
  // Serverda (production) ma'lum parolli demo admin YARATILMAYDI — admin .env dagi SEED_ADMIN_* dan olinadi.
  if (process.env.NODE_ENV === "production") {
    const email = process.env.SEED_ADMIN_EMAIL?.trim().toLowerCase();
    const pw = process.env.SEED_ADMIN_PASSWORD;
    if (email && pw && pw.length >= 12) {
      await prisma.user.upsert({
        where: { email },
        update: { role: "ADMIN" },
        create: { name: "Administrator", email, passwordHash: await bcrypt.hash(pw, 10), plan: "PRO", role: "ADMIN" },
      });
      console.log(`Seed: ${REGIONS.length} hudud, ${NORMS.length} me'yor, admin ${email}`);
    } else {
      console.log(`Seed: ${REGIONS.length} hudud, ${NORMS.length} me'yor (admin yaratilmadi: SEED_ADMIN_EMAIL va kamida 12 belgili SEED_ADMIN_PASSWORD kerak)`);
    }
    return;
  }
  const passwordHash = await bcrypt.hash("demo12345", 10);
  await prisma.user.upsert({
    where: { email: "demo@smeta.ai" },
    update: {},
    create: { name: "Demo foydalanuvchi", email: "demo@smeta.ai", passwordHash, plan: "PRO", role: "ADMIN" },
  });
  console.log(`Seed: ${REGIONS.length} hudud, ${NORMS.length} me'yor, demo@smeta.ai / demo12345`);
}

main().finally(() => prisma.$disconnect());
