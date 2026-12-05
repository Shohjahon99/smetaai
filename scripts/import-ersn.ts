/**
 * Haqiqiy smeta hujjatlaridan ERSN me'yorlari va resurs narxlarini bazaga import qilish.
 *
 *   npm run import:ersn -- <papka> [--region SUR] [--date 2026-04] [--source "Angor"] [--dry]
 *
 * Papka ichidan (ichki papkalar bilan) bv*.xlsx va *_vrmu.xlsx / r*.xlsx fayllarini oladi.
 * O'qish mantig'i: src/lib/ersn.ts (platformadagi "Me'yoriy baza" sahifasi ham shuni ishlatadi).
 */
import fs from "node:fs";
import path from "node:path";
import { PrismaClient } from "@prisma/client";
import { parseSmetaFiles, saveParseResult, fileRole } from "../src/lib/ersn";

const args = process.argv.slice(2);
const opt = (name: string, def: string) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 && args[i + 1] ? args[i + 1] : def;
};
const ROOT = args.find((a, i) => !a.startsWith("--") && !args[i - 1]?.startsWith("--"));
const REGION = opt("region", "SUR");
const DATE = opt("date", "2026-04");
const SOURCE = opt("source", ROOT ? path.basename(path.resolve(ROOT)) : "");
const DRY = args.includes("--dry");
if (!ROOT || !fs.existsSync(ROOT)) {
  console.error("Foydalanish: npm run import:ersn -- <papka> [--region SUR] [--date 2026-04] [--source nom] [--dry]");
  process.exit(1);
}

function walk(dir: string): string[] {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((d) => {
    const p = path.join(dir, d.name);
    return d.isDirectory() ? walk(p) : [p];
  });
}

async function main() {
  const files = walk(ROOT!)
    .filter((f) => fileRole(f) && !path.basename(f).startsWith("~$"))
    .map((f) => ({ name: path.relative(ROOT!, f).replace(/\\/g, "/"), data: fs.readFileSync(f) }));
  const r = await parseSmetaFiles(files, { region: REGION, date: DATE });

  const byKind = r.prices.reduce<Record<string, number>>((a, p) => {
    const k = p.kind + (p.project ? "*" : "");
    a[k] = (a[k] ?? 0) + 1;
    return a;
  }, {});
  console.log(`Fayllar: ${files.length}, resurs narxlari: ${r.prices.length}`, byKind, "(* — loyiha resurslari)");
  console.log(`ERSN me'yorlari: ${r.norms.length}, to'liq narxlangan: ${r.norms.filter((n) => n.complete).length}`);
  const w = r.warnings;
  const list = (l: string[], max = 10) => l.slice(0, max).map((x) => `\n  ${x}`).join("") + (l.length > max ? "\n  ..." : "");
  if (w.skipped.length) console.log(`O'tkazib yuborildi (${w.skipped.length}):${list(w.skipped, 6)}`);
  if (w.mismatches.length) console.log(`⚠ ИТОГО bilan farq (${w.mismatches.length}):${list(w.mismatches)}`);
  if (w.unparsed.length) console.log(`⚠ O'qilmagan qatorlar (${w.unparsed.length}):${list(w.unparsed)}`);
  if (w.conflicts.length) console.log(`⚠ Narx farqlari (${w.conflicts.length}):${list(w.conflicts, 8)}`);

  const sum = r.fileTotals.reduce(
    (a, t) => ({ labor: a.labor + t.labor, machine: a.machine + t.machine, material: a.material + t.material, cable: a.cable + t.cable, equipment: a.equipment + t.equipment }),
    { labor: 0, machine: 0, material: 0, cable: 0, equipment: 0 },
  );
  const k = (v: number) => (v / 1000).toFixed(2);
  console.log(`Fayllar bo'yicha jami (ming so'm, transportsiz): ish haqi ${k(sum.labor)}, mashina ${k(sum.machine)}, material ${k(sum.material)}, kabel ${k(sum.cable)}, uskuna ${k(sum.equipment)}`);

  // Tekshiruv: loyihadagi hajm × 1 birlik narxi (koeffitsiyentli/ayiriladigan qatorlarsiz)
  const byCode = new Map(r.norms.map((n) => [n.code, n]));
  const reLabor = r.occurrences.reduce((s, o) => s + o.qty * (byCode.get(o.code)?.laborUnit ?? 0), 0);
  console.log(`Tekshiruv: me'yorlardan qayta yig'ilgan ish haqi ${k(reLabor)} ming so'm (fayllarda ${k(sum.labor)})`);

  if (DRY) {
    for (const n of r.norms.slice(0, 12))
      console.log(`  ${n.code} [${n.section}] ${n.name.slice(0, 70)} | ${n.unit} | ${Math.round(n.laborUnit)} / ${Math.round(n.machineUnit)} / ${Math.round(n.materialUnit)}${n.complete ? "" : " ⚠"}`);
    return;
  }
  const prisma = new PrismaClient();
  try {
    const s = await saveParseResult(prisma, r, { region: REGION, date: DATE, source: SOURCE });
    console.log(`✓ Bazaga yozildi: narxlar ${s.pricesCreated} yangi / ${s.pricesUpdated} yangilandi, ERSN ${s.norms} (${s.normsNew} yangi) — ${REGION}, ${DATE}.`);
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
