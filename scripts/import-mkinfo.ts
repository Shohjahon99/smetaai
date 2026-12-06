/**
 * mkinfo.uz narx katalogini (Qurilish resurslari milliy klassifikatori, QQSsiz) bazaga import qilish va
 * SRN me'yorlaridagi narxi yo'q (yoki AI taxmini bilan to'ldirilgan) materiallarga bog'lash.
 *
 *   npm run import:mkinfo -- <katalog.json> [--period 2026-10] [--dry] [--no-match] [--cache-only]
 *
 * katalog.json — brauzerda yig'ilgan qatorlar: { "1": {n, mxik, name, unit, code, avg, wavg, cat?}, ... }
 *   cat: "MATERIAL" (standart) | "EQUIPMENT".
 * Narx: hajmga vaznlangan o'rtacha (wavg), bo'lmasa o'rtacha (avg). Respublika o'rtachasi → hudud TSH (koef 1).
 * SRN ↔ katalog moslashuvi normativ/mkinfo-srn-map.json da keshlanadi (qayta ishga tushirilganda AI qayta so'ralmaydi).
 */
import fs from "node:fs";
import { PrismaClient } from "@prisma/client";
import { MK_SOURCE, matchMk, mkIndex, priceFor } from "../src/lib/mkinfo";

const args = process.argv.slice(2);
const FILE = args.find((a) => !a.startsWith("--") && a.endsWith(".json"));
const DRY = args.includes("--dry");
const NO_MATCH = args.includes("--no-match");
const PERIOD = args[args.indexOf("--period") + 1]?.match(/^\d{4}-\d{2}$/) ? args[args.indexOf("--period") + 1] : "2026-10";
const MAP_FILE = "normativ/mkinfo-srn-map.json";
const ANALOG_FILE = "normativ/mkinfo-srn-analog.json";
const RELAXED = args.includes("--relaxed");
const LIMIT = Number(args[args.indexOf("--limit") + 1]) || 0;
/** birlik narxi aql bovar qilmaydigan darajada katta — noto'g'ri moslashuv belgisi */
const tooExpensive = (unit: string, price: number) => {
  const u = unit.trim().toLowerCase();
  if (/^(kg|кг|л|l)$/.test(u)) return price > 200_000;
  if (/^(м|m|шт|шт\.|дона|м2|m²|м²)$/.test(u)) return price > 1_500_000;
  if (/^(м3|m³|м³)$/.test(u)) return price > 8_000_000;
  if (/^(т|t)$/.test(u)) return price > 100_000_000;
  return false;
};
if (!FILE || !fs.existsSync(FILE)) {
  console.error("Foydalanish: npm run import:mkinfo -- <katalog.json> [--period YYYY-MM] [--dry] [--no-match]");
  process.exit(1);
}

const prisma = new PrismaClient();
const money = (s: string) => {
  const v = Number(String(s ?? "").replace(/[^\d.,]/g, "").replace(/\s/g, "").replace(",", "."));
  return Number.isFinite(v) && v > 0 ? v : null;
};

type Row = { n: number; mxik: string; name: string; unit: string; code: string; avg: string; wavg: string; cat?: string };
type Res = { code: string; name: string; unit: string; qty: number; kind: string; price: number | null; ai?: boolean; mk?: string; mkAnalog?: boolean };

async function main() {
  const raw = JSON.parse(fs.readFileSync(FILE!, "utf8")) as Record<string, Row> | Row[];
  const rows = (Array.isArray(raw) ? raw : Object.values(raw)).filter((r) => r.code && r.name);
  const data = new Map<string, { code: string; name: string; nameKey: string; unit: string; kind: string; price: number }>();
  let noPrice = 0;
  for (const r of rows) {
    const price = money(r.wavg) ?? money(r.avg);
    if (!price) { noPrice++; continue; }
    const code = `MK-${r.code.trim()}`;
    data.set(code, { code, name: r.name.trim().slice(0, 500), nameKey: `mk:${r.code.trim()}`, unit: r.unit.trim(), kind: r.cat === "EQUIPMENT" ? "EQUIPMENT" : "MATERIAL", price });
  }
  console.log(`Katalog qatorlari: ${rows.length}, narxli: ${data.size}, narxsiz: ${noPrice}, davr: ${PERIOD}`);
  if (DRY) { console.log([...data.values()].slice(0, 3)); return; }

  // eski davr yozuvlari o'rniga yangisi
  await prisma.resourcePrice.deleteMany({ where: { source: MK_SOURCE } });
  const list = [...data.values()].map((d) => ({ ...d, project: false, region: "TSH", priceDate: PERIOD, source: MK_SOURCE }));
  for (let i = 0; i < list.length; i += 500) await prisma.resourcePrice.createMany({ data: list.slice(i, i + 500) });
  console.log(`ResourcePrice ga yozildi: ${list.length}`);
  if (NO_MATCH) return;

  // SRN materiallari: narxi yo'q yoki AI taxmini
  const norms = await prisma.normItem.findMany({ where: { source: "SRN" }, select: { code: true, resources: true, laborUnit: true, machineUnit: true, materialUnit: true } });
  const key = (r: Res) => `${r.code}|${r.name}|${r.unit}`;
  const need = new Map<string, Res>();
  for (const n of norms) for (const r of JSON.parse(n.resources) as Res[]) if (r.kind === "MATERIAL" && (r.price == null || r.ai)) need.set(key(r), r);

  const map: Record<string, string | null> = fs.existsSync(MAP_FILE) ? JSON.parse(fs.readFileSync(MAP_FILE, "utf8")) : {};
  // PDF parser qoldiqlari va umumiy nomlar ("loyiha bo'yicha") katalogda topilmaydi — AI ga yuborilmaydi
  const junk = (r: Res) =>
    !/[a-zа-яёўқғҳ]/i.test(r.unit) || // birlik o'rnida son ("3,35")
    /^\s*[-–(]|^\s*[а-яёўқғҳa-z]/.test(r.name) || // jumla o'rtasidan kesilgan parcha
    /\b\d{5,6}\b/.test(r.name) || // ichida boshqa resurs kodi (ikki qator qo'shilib ketgan)
    /\bМ\d{5}\b/.test(r.name) ||
    /лойиҳа бўйича|по проекту|loyiha bo.yicha|турли|прочие|бошқа материал/i.test(r.name) ||
    r.name.replace(/[^a-zа-яёўқғҳ]/gi, "").length < 5;
  const todo = [...need].filter(([k]) => !(k in map));
  const skipped = todo.filter(([, r]) => junk(r));
  for (const [k] of skipped) map[k] = null;
  // --cache-only: AI chaqirilmaydi, faqat keshdagi moslashuvlar qo'llanadi (serverga ko'chirishda)
  const ask = args.includes("--cache-only") ? [] : todo.filter(([, r]) => !junk(r)).map(([k, r]) => ({ key: k, name: r.name, unit: r.unit }));

  // --relaxed: 1-bosqichda topilmaganlar uchun eng yaqin analog (alohida keshda, resursda mkAnalog belgisi)
  const analog: Record<string, string | null> = fs.existsSync(ANALOG_FILE) ? JSON.parse(fs.readFileSync(ANALOG_FILE, "utf8")) : {};
  if (RELAXED) {
    const { docs } = await mkIndex();
    const byCode0 = new Map(docs.map((d) => [d.code, d]));
    let rel = [...need].filter(([k, r]) => map[k] === null && !(k in analog) && !junk(r)).map(([k, r]) => ({ key: k, name: r.name, unit: r.unit }));
    if (LIMIT) rel = rel.slice(0, LIMIT);
    console.log(`Analog bilan qayta moslash: ${rel.length}`);
    let rejected = 0;
    for (let i = 0; i < rel.length; i += 800) {
      const part = rel.slice(i, i + 800);
      const got = await matchMk(part, 20, "", true);
      for (const q of part) {
        const g = got.get(q.key);
        const ok = g && !tooExpensive(q.unit, priceFor(byCode0.get(g.code)!, q.unit));
        if (g && !ok) rejected++;
        analog[q.key] = ok ? g!.code : null;
      }
      fs.writeFileSync(ANALOG_FILE, JSON.stringify(analog));
      console.log(`  ${Math.min(i + 800, rel.length)}/${rel.length}: analog topildi ${[...got.keys()].length} (narx chegarasidan o'tmadi: ${rejected})`);
    }
    if (LIMIT) for (const q of rel) if (analog[q.key]) console.log(`  ${q.name.slice(0, 60)} [${q.unit}] → ${byCode0.get(analog[q.key]!)!.name.slice(0, 70)} = ${Math.round(priceFor(byCode0.get(analog[q.key]!)!, q.unit))}`);
  }
  if (LIMIT) return; // sinov: bazaga yozilmaydi
  console.log(`SRN materiallari (narxsiz/AI): ${need.size}, keshda: ${need.size - todo.length}, buzilgan/umumiy nom (o'tkazildi): ${skipped.length}, AI bilan moslash: ${ask.length}`);
  if (process.argv.includes("--plan")) { console.log(skipped.slice(0, 15).map(([, r]) => `  ✗ ${r.name.slice(0, 70)} [${r.unit}]`).join("\n")); console.log(ask.slice(0, 10).map((a) => `  ✓ ${a.name.slice(0, 70)} [${a.unit}]`).join("\n")); return; }
  for (let i = 0; i < ask.length; i += 800) {
    const part = ask.slice(i, i + 800);
    const got = await matchMk(part);
    for (const q of part) map[q.key] = got.get(q.key)?.code ?? null;
    fs.writeFileSync(MAP_FILE, JSON.stringify(map, null, 0));
    console.log(`  ${Math.min(i + 800, ask.length)}/${ask.length}: mos topildi ${[...got.keys()].length}`);
  }

  const { docs } = await mkIndex();
  const byCode = new Map(docs.map((d) => [d.code, d]));
  let changed = 0, filled = 0, nowComplete = 0;
  for (const n of norms) {
    const res = JSON.parse(n.resources) as Res[];
    let touched = false;
    for (const r of res) {
      if (r.kind !== "MATERIAL" || !(r.price == null || r.ai)) continue;
      const isAnalog = !map[key(r)] && !!analog[key(r)];
      const code = map[key(r)] ?? analog[key(r)];
      const d = code ? byCode.get(code) : undefined;
      if (!d) continue;
      r.price = +priceFor(d, r.unit).toFixed(2);
      r.mk = d.code;
      if (isAnalog) r.mkAnalog = true;
      delete r.ai;
      touched = true;
      filled++;
    }
    if (!touched) continue;
    const sum = (k: string) => res.filter((r) => r.kind === k).reduce((s, r) => s + (r.price ?? 0) * r.qty, 0);
    const complete = !res.some((r) => (r.kind === "MATERIAL" || r.kind === "MACHINE") && r.price == null);
    if (complete) nowComplete++;
    await prisma.normItem.update({ where: { code: n.code }, data: { materialUnit: sum("MATERIAL"), machineUnit: sum("MACHINE"), resources: JSON.stringify(res), complete } });
    changed++;
  }
  const matched = Object.values(map).filter(Boolean).length;
  console.log(`Analog: ${Object.values(analog).filter(Boolean).length}/${Object.keys(analog).length}`);
  console.log(`Moslashgan noyob materiallar: ${matched}/${Object.keys(map).length}; to'ldirilgan resurs qatorlari: ${filled}; yangilangan me'yorlar: ${changed}; to'liq narxlangan bo'ldi: ${nowComplete}`);
  // AI taxmini keshidagi materiallar endi katalog narxi bilan almashtirildi — eski kesh kerak emas
  const del = await prisma.resourcePrice.deleteMany({ where: { source: "AI taxmini", kind: "MATERIAL" } });
  console.log(`AI taxmini material keshi tozalandi: ${del.count}`);
}

main()
  .catch((e) => { console.error(e); process.exit(1); })
  .finally(() => prisma.$disconnect());
