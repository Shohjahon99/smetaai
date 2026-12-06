/**
 * SRN / ShNQ smeta-resurs normalarini (tmsiti.uz/srn PDF matnlari) me'yoriy bazaga import qilish.
 *
 *   npx tsx scripts/import-srn.ts <txt-papka> [--dry]
 *
 * Papkada PDF matnlari (unpdf, "=== PAGE n ===" bilan) bo'ladi, fayl nomi: "<hujjat>__uz.txt", "<hujjat>__ru.txt",
 * "<hujjat>__ru_old_ShNQ_...txt" (yangi SRN yo'q bo'limlar uchun eski ShNQ), "Qo_shimcha_N__uz.txt".
 *
 * Tartib: asosiy to'plamlar (UZ; UZ yo'q bo'lsa eski ShNQ RU) → qo'shimchalar 1, 2, 3 (keyingisi oldingisini almashtiradi).
 * Nomi: RU versiya bo'lsa ruscha (narx bazasi ruscha), aks holda o'zbekcha; keywords — o'zbekcha + lotin transliteratsiya.
 *
 * Narxlash (source "SRN"):
 *  - mehnat: ResourcePrice dagi ishchi stavkasi (kishi-soat) × sarf;
 *  - mashina/material: tasdiqlangan smetalardan (ERSN me'yorlar tarkibi) resurs kodi bo'yicha, birlik mos bo'lsa;
 *  - narxi topilmagan resurs price=null, me'yor complete=false (pipeline AI taxmini bilan to'ldiradi).
 * Tasdiqlangan smetadan olingan ERSN me'yorlari (source "ERSN") o'zgartirilmaydi.
 */
import fs from "node:fs";
import path from "node:path";
import { PrismaClient } from "@prisma/client";
import { parseSrnText, srnToErsn, resUnitFamily as family, type SrnNorm } from "../src/lib/srn";
import { sectionOf } from "../src/lib/ersn";
import { toLatin } from "../src/lib/translit";

const args = process.argv.slice(2);
const DIR = args.find((a) => !a.startsWith("--"));
const DRY = args.includes("--dry");
if (!DIR || !fs.existsSync(DIR)) {
  console.error("Foydalanish: npx tsx scripts/import-srn.ts <txt-papka> [--dry]");
  process.exit(1);
}

const prisma = new PrismaClient();

async function main() {
  const files = fs.readdirSync(DIR!).filter((f) => f.endsWith(".txt"));
  const book = (f: string) => f.split("__")[0];
  const books = [...new Set(files.map(book))].filter((b) => !/^Qo_shimcha/.test(b)).sort();
  const order: string[] = [];
  for (const b of books) {
    const uz = files.find((f) => f === `${b}__uz.txt`);
    if (uz) order.push(uz);
    else order.push(...files.filter((f) => f.startsWith(`${b}__ru_old`)).sort());
  }
  order.push(...files.filter((f) => /^Qo_shimcha_\d__uz/.test(f)).sort());

  // ruscha nomlar (yangi SRN ning RU versiyasi)
  const ruName = new Map<string, string>(), ruTitle = new Map<string, string>();
  for (const f of files.filter((f) => /__ru\.txt$/.test(f))) {
    for (const n of parseSrnText(fs.readFileSync(path.join(DIR!, f), "utf8")).norms) {
      if (n.name) ruName.set(n.code, n.name);
      if (n.title) ruTitle.set(n.code, n.title);
    }
  }

  const norms = new Map<string, SrnNorm & { book: string }>();
  for (const f of order) {
    const r = parseSrnText(fs.readFileSync(path.join(DIR!, f), "utf8"));
    for (const n of r.norms) {
      if (!n.unit || !n.resources.length) continue;
      const prev = norms.get(n.code);
      norms.set(n.code, { ...n, name: n.name || prev?.name || "", book: f.replace(/\.txt$/, "") });
    }
    console.log(`${f.padEnd(46)} ${String(r.norms.length).padStart(5)} me'yor`);
  }

  // narxlar: ishchi stavkasi + tasdiqlangan smetalardagi resurs narxlari (kod bo'yicha)
  const laborRes = await prisma.resourcePrice.findFirst({ where: { kind: "LABOR" }, orderBy: { priceDate: "desc" } });
  if (!laborRes) throw new Error("Bazada ishchi stavkasi (LABOR) yo'q — avval ERSN import qiling");
  const ersn = await prisma.normItem.findMany({ where: { source: "ERSN" }, select: { code: true, resources: true } });
  const priceByCode = new Map<string, { price: number; unit: string }>();
  for (const n of ersn)
    for (const r of JSON.parse(n.resources || "[]") as { code: string; unit: string; price: number | null; kind: string }[])
      if (r.price && r.price > 0 && r.code && r.kind !== "LABOR") priceByCode.set(String(r.code).replace(/^0+(?=\d)/, ""), { price: r.price, unit: r.unit });
  const ersnCodes = new Set(ersn.map((n) => n.code));

  const priceOf = (code: string, unit: string): number | null => {
    const p = priceByCode.get(code);
    if (!p) return null;
    const a = family(p.unit), b = family(unit);
    if (a.unit !== b.unit) return null;
    return (p.price / a.mult) * b.mult;
  };

  const rows: import("@prisma/client").Prisma.NormItemCreateManyInput[] = [];
  let skipped = 0, complete = 0, resTotal = 0, resPriced = 0;
  for (const n of norms.values()) {
    const code = srnToErsn(n.code);
    if (ersnCodes.has(code)) {
      skipped++;
      continue;
    }
    let labor = 0, machine = 0, material = 0, missing = 0;
    const resources = n.resources.map((r) => {
      let price: number | null = null;
      if (r.kind === "LABOR") price = laborRes.price;
      else if (r.kind === "LABOR_MACH") price = 0; // mashina narxi ichida
      else {
        resTotal++;
        price = priceOf(r.code, r.unit);
        if (price != null) resPriced++;
        else missing++;
      }
      const sum = (price ?? 0) * r.qty;
      if (r.kind === "LABOR") labor += sum;
      else if (r.kind === "MACHINE") machine += sum;
      else if (r.kind === "MATERIAL") material += sum;
      return { code: r.code, name: r.name, unit: r.unit, qty: +r.qty.toPrecision(6), kind: r.kind === "LABOR_MACH" ? "LABOR_MACH" : r.kind, price };
    });
    if (!missing) complete++;
    // nom ajratilmagan yoki faqat parcha ("20 мм") bo'lsa — jadval sarlavhasi bilan to'ldiriladi
    const fix = (nm: string, t: string) => (!nm || /^\d{2}-\d{2}-\d{3}-\d{2}$/.test(nm) ? t : /^[а-яёўқғҳa-z0-9(]/.test(nm) && t ? `${t}: ${nm}` : nm);
    const ru = ruTitle.get(n.code) ?? "";
    const name = fix(ruName.get(n.code) || "", ru) || fix(n.name, n.title) || n.code;
    rows.push({
      code,
      section: sectionOf(code, name.toUpperCase()),
      name: name.slice(0, 500),
      unit: n.unit,
      laborUnit: labor,
      machineUnit: machine,
      materialUnit: material,
      keywords: [n.name, toLatin(n.name), n.title, ru, n.unitNote, n.book].filter(Boolean).join(" | ").slice(0, 1500),
      priceDate: laborRes.priceDate,
      source: "SRN",
      priceRegion: laborRes.region,
      resources: JSON.stringify(resources),
      complete: missing === 0,
    });
  }
  console.log(`\nJami SRN me'yorlari: ${norms.size}, ERSN da bor (o'zgartirilmaydi): ${skipped}, yoziladi: ${rows.length}`);
  console.log(`To'liq narxlangan: ${complete} (${((complete / rows.length) * 100).toFixed(1)}%), mashina/material qatorlari narxlangan: ${((resPriced / resTotal) * 100).toFixed(1)}%`);
  const bySec = rows.reduce<Record<string, number>>((a, r) => ((a[r.section] = (a[r.section] ?? 0) + 1), a), {});
  console.log("Bo'limlar:", bySec);
  if (DRY) return;

  await prisma.$transaction(async (tx) => {
    await tx.normItem.deleteMany({ where: { source: "SRN" } });
    for (let i = 0; i < rows.length; i += 500) await tx.normItem.createMany({ data: rows.slice(i, i + 500) });
  }, { timeout: 120_000 });
  console.log(`Bazaga yozildi: ${rows.length}`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
