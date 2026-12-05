/**
 * Me'yoriy bazani (NormItem + ResourcePrice + TenderResult) serverga ko'chirish.
 * Faqat narx/me'yor ma'lumotlari — foydalanuvchilar, loyihalar, hujjatlar va namunalar/ papkasi kirmaydi.
 *
 *   npx tsx scripts/base-transfer.ts export deploy/base.json
 *   npx tsx scripts/base-transfer.ts import base.json        (serverda)
 */
import fs from "node:fs";
import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

(async () => {
  const [mode, file] = process.argv.slice(2);
  if (mode === "export") {
    const data = {
      norms: await prisma.normItem.findMany({ where: { source: { not: "DEMO" } } }),
      prices: await prisma.resourcePrice.findMany(),
      tenders: await prisma.tenderResult.findMany(),
    };
    fs.writeFileSync(file, JSON.stringify(data));
    console.log(`Eksport: ${data.norms.length} me'yor, ${data.prices.length} narx, ${data.tenders.length} tender → ${file}`);
  } else if (mode === "import") {
    const data = JSON.parse(fs.readFileSync(file, "utf8"));
    let n = 0;
    for (const x of data.norms) { await prisma.normItem.upsert({ where: { code: x.code }, update: x, create: x }); n++; }
    for (const x of data.prices) { await prisma.resourcePrice.upsert({ where: { code: x.code }, update: x, create: x }); n++; }
    for (const x of data.tenders) { await prisma.tenderResult.upsert({ where: { id: x.id }, update: x, create: x }); n++; }
    console.log(`Import: ${n} yozuv`);
  } else {
    console.log("Foydalanish: export <fayl> | import <fayl>");
  }
  await prisma.$disconnect();
})();
