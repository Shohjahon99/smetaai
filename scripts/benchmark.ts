/**
 * Aniqlik benchmarki: AI chizmadan tuzgan smetani ekspertizadan o'tgan haqiqiy smeta bilan solishtiradi.
 *
 *   npm run benchmark                    — barcha holatlar, AI yangidan ishlaydi (pul sarflanadi)
 *   npm run benchmark -- --only vent,fes — faqat tanlanganlar
 *   npm run benchmark -- --reuse         — AI ni qayta chaqirmay, oxirgi natijani qayta tahlil qilish
 *   npm run benchmark -- --pdf           — chizmalar PDF holida beriladi (Claude ularni ko'rib o'qiydi).
 *                                          ⚠ Shtampdagi ismlar yashirilmaydi — PDF API'ga o'zgarishsiz ketadi.
 *
 * Etalon: namunalar/angor/<bo'lim>/ (bv*.xlsx hajmlari + *_vrmu.xlsx narxlari).
 * Chizmalar: namunalar/angor-chizmalar/*.pdf — matni ajratiladi, shaxsiy ismlar yashiriladi, .txt sifatida beriladi.
 * Natija: namunalar/benchmark/<sana>.md va .json (gitga tushmaydi).
 *
 * ⚠ Cheklov: bazadagi ERSN me'yorlari shu obyektdan olingan — AI "to'g'ri kodlar"ni katalogda ko'radi,
 * shuning uchun kod bo'yicha moslik optimistik. Hajm va summa aniqligi esa haqqoniy o'lchov.
 */
import fs from "node:fs";
import path from "node:path";
import { extractText, getDocumentProxy } from "unpdf";
import { PrismaClient } from "@prisma/client";
import { parseSmetaFiles, priceKey, fileRole } from "../src/lib/ersn";
import { computeTotals, DEFAULT_RATES, type CalcItem } from "../src/lib/calc";
import { generateEstimate } from "../src/lib/ai/pipeline";

const ROOT = path.resolve("namunalar");
const SMETA = path.join(ROOT, "angor");
const DRAW = path.join(ROOT, "angor-chizmalar");
const OUT = path.join(ROOT, "benchmark");

interface Case { id: string; title: string; smeta: string; docs: string[]; objectType: string }
const CASES: Case[] = [
  { id: "as", title: "Umumqurilish ishlari", smeta: "1-Общестороительные работы", docs: ["Альбом АС.pdf"], objectType: "INDUSTRIAL" },
  { id: "vent", title: "Ventilyatsiya va konditsionerlash", smeta: "2-Вентиляция и кондиционирование", docs: ["ОВ.pdf"], objectType: "INDUSTRIAL" },
  { id: "fes", title: "Quyosh elektr stansiyasi (3 kVt)", smeta: "7-Солнечные панели", docs: ["ФЕС.pdf"], objectType: "INDUSTRIAL" },
  { id: "nbsh", title: "Nogironligi bo'lgan shaxslar uchun sharoit", smeta: "8-Условия для людей с ограниченными возможностями", docs: ["НБШ.pdf"], objectType: "INDUSTRIAL" },
  { id: "el04", title: "Tashqi elektr ta'minoti 0.4 kV", smeta: "11-Наружное электроснабжение", docs: ["0.4Кв.pdf"], objectType: "SITE" },
  { id: "gp", title: "Obodonlashtirish (bosh reja)", smeta: "13-Благоустройство", docs: ["ГП.pdf"], objectType: "SITE" },
];

const args = process.argv.slice(2);
const only = (() => {
  const i = args.indexOf("--only");
  return i >= 0 ? new Set(args[i + 1].split(",")) : null;
})();
const REUSE = args.includes("--reuse");
const PDF = args.includes("--pdf");

// ---------- shaxsiy ma'lumotlarni yashirish ----------
// Ism-familiyalar: "У. ТУРАКУЛОВ", "K.Mamatqulov", "Иванов И.И.", "Шерқулова Муҳайё Ёқуб қизи"
const L = "А-ЯЁа-яёЎўҚқҒғҲҳA-Za-z'ʻ’";
const UP = "А-ЯЁЎҚҒҲA-Z";
const SUFFIX = "(?:ов|ова|ев|ева|ин|ина|OV|OVA|EV|EVA|ov|ova|ev|eva|ОВ|ОВА|ЕВ|ЕВА)";
const INITIAL_FIRST = new RegExp(`(?<![${UP}])[${UP}]\\.[ \\t]?(?:[${UP}]\\.[ \\t]?)?[${UP}][${L}]{2,}`, "g");
const SURNAME_FIRST = new RegExp(`(?<![${L}])[${UP}][${L}]+${SUFFIX}[ \\t]*\\.?[ \\t]*[${UP}]\\.(?:[ \\t]?[${UP}]\\.)?`, "g");
// shtampdagi alohida qatordagi familiya: "Туракулов", "Мамаражабов.С."
const SURNAME_LINE = new RegExp(`(?:^[ \\t]*|(?<=[.\\x00-\\x1f]))[${UP}][${L}]+${SUFFIX}(?:\\.[${UP}]\\.?)?[ \\t]*$`, "gm");
const PATRONYMIC = new RegExp(`(?:[${UP}][${L}]+[ \t]+){1,3}(?:қизи|ўғли|кизи|угли|qizi|o'g'li|o‘g‘li)`, "g");
export function redact(t: string) {
  return t
    .replace(/Заказчик[;:]?[ \t]*[^\n]{0,80}?(қизи|ўғли|кизи|угли)/g, "Заказчик: [yashirildi]")
    .replace(PATRONYMIC, "[F.I.Sh.]")
    .replace(SURNAME_FIRST, "[F.I.Sh.]")
    .replace(INITIAL_FIRST, "[F.I.Sh.]")
    .replace(SURNAME_LINE, "[F.I.Sh.]")
    .replace(/\+?998[\s\d()-]{9,}/g, "[tel]");
}

async function pdfText(file: string) {
  const pdf = await getDocumentProxy(new Uint8Array(fs.readFileSync(file)));
  const { text } = await extractText(pdf, { mergePages: false });
  return text.map((t, i) => `--- varaq ${i + 1} ---\n${t}`).join("\n").replace(/[ \t]+/g, " ");
}

function walk(dir: string): string[] {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((d) => (d.isDirectory() ? walk(path.join(dir, d.name)) : [path.join(dir, d.name)]));
}

const pct = (a: number, b: number) => (b ? ((a - b) / b) * 100 : a ? Infinity : 0);
const mln = (v: number) => (v / 1e6).toLocaleString("ru-RU", { maximumFractionDigits: 1 });
const sgn = (v: number) => `${v >= 0 ? "+" : ""}${v.toFixed(0)}%`;

async function main() {
  const prisma = new PrismaClient();
  const user = await prisma.user.findUniqueOrThrow({ where: { email: "demo@smeta.ai" } });
  const norms = new Map((await prisma.normItem.findMany()).map((n) => [n.code, n]));
  const resByCode = new Map((await prisma.resourcePrice.findMany()).map((r) => [r.code, r]));
  fs.mkdirSync(path.join(OUT, "docs"), { recursive: true });

  const results: any[] = [];
  for (const c of CASES.filter((x) => !only || only.has(x.id))) {
    console.log(`\n▶ ${c.id}: ${c.title}`);
    // --- etalon ---
    const files = walk(path.join(SMETA, c.smeta)).filter((f) => fileRole(f)).map((f) => ({ name: path.basename(f), data: fs.readFileSync(f) }));
    const ref = await parseSmetaFiles(files, { region: "SUR", date: "2026-04" });
    const ft = ref.fileTotals.reduce((a, t) => ({ labor: a.labor + t.labor, machine: a.machine + t.machine, material: a.material + t.material, cable: a.cable + t.cable, equipment: a.equipment + t.equipment }), { labor: 0, machine: 0, material: 0, cable: 0, equipment: 0 });
    const refItems: CalcItem[] = [
      { section: "X", kind: "WORK", quantity: 1, laborUnit: ft.labor, machineUnit: ft.machine, materialUnit: ft.material },
      { section: "X", kind: "CABLE", quantity: 1, laborUnit: 0, machineUnit: 0, materialUnit: ft.cable },
      { section: "X", kind: "EQUIPMENT", quantity: 1, laborUnit: 0, machineUnit: 0, materialUnit: ft.equipment },
    ];
    const refT = computeTotals(refItems, DEFAULT_RATES);

    // --- AI ---
    const projName = `[Benchmark] Angor: ${c.title}`;
    let project = await prisma.project.findFirst({ where: { ownerId: user.id, name: projName } });
    if (!REUSE || !project) {
      const docPaths: string[] = [];
      for (const d of c.docs) {
        if (PDF) { docPaths.push(path.join(DRAW, d)); continue; }
        const txt = redact(await pdfText(path.join(DRAW, d)));
        const p = path.join(OUT, "docs", `${c.id}-${d.replace(/\.pdf$/i, "")}.txt`);
        fs.writeFileSync(p, txt, "utf8");
        docPaths.push(p);
      }
      const description = `Surxondaryo viloyati, Angor tumani, Kattaqum mahallasi. Qishloq xo'jaligi mahsulotlarini qayta ishlash sexi (yangi qurilish). Faqat "${c.title}" bo'limi bo'yicha lokal smeta tuzing — ilova qilingan chizma${PDF ? "" : " (PDF dan olingan matn)"} asosida. Boshqa bo'limlarni kiritmang.`;
      if (!project) {
        project = await prisma.project.create({
          data: { ownerId: user.id, name: projName, mode: "PRO", objectType: c.objectType, workType: "NEW", region: "SUR", description },
        });
      } else {
        await prisma.project.update({ where: { id: project.id }, data: { description } });
      }
      await prisma.document.deleteMany({ where: { projectId: project.id } });
      for (const p of docPaths) {
        await prisma.document.create({ data: { projectId: project.id, fileName: path.basename(p), mimeType: PDF ? "application/pdf" : "text/plain", size: fs.statSync(p).size, path: p } });
      }
      const t0 = Date.now();
      try {
        await generateEstimate(project.id);
      } catch (e) {
        console.log(`  ✗ AI xatosi: ${e instanceof Error ? e.message : e}`);
        results.push({ id: c.id, title: c.title, error: String(e) });
        continue;
      }
      console.log(`  AI ${((Date.now() - t0) / 1000).toFixed(0)} s`);
    }
    const est = await prisma.estimate.findFirst({ where: { projectId: project!.id }, orderBy: { version: "desc" }, include: { items: true } });
    if (!est) { results.push({ id: c.id, title: c.title, error: "smeta yo'q" }); continue; }
    const aiT = computeTotals(est.items, DEFAULT_RATES);

    // --- ishlar (ERSN kodlari) bo'yicha moslik ---
    const unitCost = (code: string) => {
      const n = norms.get(code);
      return n ? n.laborUnit + n.machineUnit + n.materialUnit : 0;
    };
    const refQty = new Map<string, number>();
    for (const o of ref.occurrences) refQty.set(o.code, (refQty.get(o.code) ?? 0) + o.qty);
    const aiQty = new Map<string, number>();
    for (const i of est.items) if (i.normCode) aiQty.set(i.normCode, (aiQty.get(i.normCode) ?? 0) + i.quantity);
    const refWork = [...refQty].map(([code, q]) => ({ code, q, cost: q * unitCost(code), name: norms.get(code)?.name ?? code }));
    const refWorkCost = refWork.reduce((s, w) => s + w.cost, 0);
    const covered = refWork.filter((w) => aiQty.has(w.code));
    const workRecall = refWorkCost ? covered.reduce((s, w) => s + w.cost, 0) / refWorkCost : NaN;
    const qtyDev = covered.map((w) => ({ code: w.code, name: w.name, ref: w.q, ai: aiQty.get(w.code)!, dev: pct(aiQty.get(w.code)!, w.q), cost: w.cost }));
    const absDevs = qtyDev.map((d) => Math.abs(d.dev)).sort((a, b) => a - b);
    const medianQtyDev = absDevs.length ? absDevs[Math.floor(absDevs.length / 2)] : NaN;
    const within25 = qtyDev.length ? qtyDev.filter((d) => Math.abs(d.dev) <= 25).length / qtyDev.length : NaN;

    // --- loyiha resurslari (uskuna, kabel, materiallar) ---
    const refProj = ref.priceLines.filter((l) => l.project);
    const refProjCost = refProj.reduce((s, l) => s + l.total, 0);
    const aiResKeys = new Set(est.items.filter((i) => i.normCode && resByCode.has(i.normCode)).map((i) => resByCode.get(i.normCode!)!.nameKey));
    const resRecall = refProjCost ? refProj.filter((l) => aiResKeys.has(priceKey(l.name, l.unit))).reduce((s, l) => s + l.total, 0) / refProjCost : NaN;

    // --- AI qaysi bazadan narxlagan ---
    const lt = (i: { quantity: number; laborUnit: number; machineUnit: number; materialUnit: number }) => i.quantity * (i.laborUnit + i.machineUnit + i.materialUnit);
    const base = { ERSN: 0, RESURS: 0, DEMO: 0, TAXMIN: 0 };
    for (const i of est.items) {
      const k = !i.normCode ? "TAXMIN" : i.normCode.startsWith("Е") ? "ERSN" : resByCode.has(i.normCode) ? "RESURS" : "DEMO";
      base[k] += lt(i);
    }
    const aiDirectRaw = aiT.labor + aiT.machine + aiT.material + aiT.cable + aiT.equipment;

    const missing = [
      ...refWork.filter((w) => !aiQty.has(w.code)).map((w) => ({ what: `${w.code} ${w.name}`, cost: w.cost })),
      ...refProj.filter((l) => !aiResKeys.has(priceKey(l.name, l.unit))).map((l) => ({ what: `${l.name} (${l.qty} ${l.unit})`, cost: l.total })),
    ].sort((a, b) => b.cost - a.cost).slice(0, 6);
    const extra = est.items
      .filter((i) => !i.normCode || !(refQty.has(i.normCode) || (resByCode.has(i.normCode) && refProj.some((l) => priceKey(l.name, l.unit) === resByCode.get(i.normCode!)!.nameKey))))
      .map((i) => ({ what: `${i.normCode ?? "—"} ${i.name}`, cost: lt(i) }))
      .sort((a, b) => b.cost - a.cost).slice(0, 6);

    const r = {
      id: c.id, title: c.title, projectId: project!.id, version: est.version, engine: est.engine, items: est.items.length,
      refTotal: refT.total, aiTotal: aiT.total, totalErr: pct(aiT.total, refT.total),
      byKind: {
        labor: [ft.labor, aiT.labor], machine: [ft.machine, aiT.machine], material: [ft.material, aiT.material],
        cable: [ft.cable, aiT.cable], equipment: [ft.equipment, aiT.equipment],
      },
      workRecall, resRecall, matchedCodes: covered.length, refCodes: refWork.length, medianQtyDev, within25,
      baseShare: Object.fromEntries(Object.entries(base).map(([k, v]) => [k, aiDirectRaw ? v / aiDirectRaw : 0])),
      qtyDev: qtyDev.sort((a, b) => b.cost - a.cost).slice(0, 8), missing, extra,
    };
    results.push(r);
    console.log(`  Haqiqiy ${mln(r.refTotal)} mln · AI ${mln(r.aiTotal)} mln · xato ${sgn(r.totalErr)} · ishlar qamrovi ${(workRecall * 100).toFixed(0)}% · hajm medianasi ±${medianQtyDev.toFixed(0)}%`);
  }
  await prisma.$disconnect();

  // ---------- hisobot ----------
  const ok = results.filter((r) => !r.error);
  const sumRef = ok.reduce((s, r) => s + r.refTotal, 0), sumAi = ok.reduce((s, r) => s + r.aiTotal, 0);
  const mape = ok.length ? ok.reduce((s, r) => s + Math.abs(r.totalErr), 0) / ok.length : NaN;
  const stamp = new Date().toISOString().slice(0, 16).replace(/[:T]/g, "-");
  const L: string[] = [];
  L.push(`# Smeta AI — aniqlik benchmarki (${stamp})`, "");
  L.push(`Obyekt: Angor, qishloq xo'jaligi mahsulotlarini qayta ishlash sexi (ekspertizadan o'tgan smeta). Dvigatel: ${ok[0]?.engine ?? "—"}. Chizmalar: ${PDF ? "PDF (ko'rib o'qiladi)" : "PDF dan olingan matn"}.`, "");
  L.push(`**Umumiy:** haqiqiy ${mln(sumRef)} mln, AI ${mln(sumAi)} mln (${sgn(pct(sumAi, sumRef))}); bo'limlar bo'yicha o'rtacha mutlaq xato **${mape.toFixed(0)}%**.`, "");
  L.push("| Bo'lim | Haqiqiy, mln | AI, mln | Xato | Ishlar qamrovi* | Resurslar qamrovi* | Hajm medianasi | ±25% ichida | AI pozitsiya |");
  L.push("|---|---:|---:|---:|---:|---:|---:|---:|---:|");
  for (const r of results) {
    if (r.error) { L.push(`| ${r.title} | — | — | xato: ${r.error.slice(0, 60)} | | | | | |`); continue; }
    const p = (v: number) => (Number.isFinite(v) ? `${(v * 100).toFixed(0)}%` : "—");
    L.push(`| ${r.title} | ${mln(r.refTotal)} | ${mln(r.aiTotal)} | ${sgn(r.totalErr)} | ${p(r.workRecall)} (${r.matchedCodes}/${r.refCodes}) | ${p(r.resRecall)} | ${Number.isFinite(r.medianQtyDev) ? `±${r.medianQtyDev.toFixed(0)}%` : "—"} | ${p(r.within25)} | ${r.items} |`);
  }
  L.push("", "\\* narx bo'yicha vaznlangan: haqiqiy smetadagi summaning qancha qismi AI smetasida ham bor.", "");
  for (const r of ok) {
    L.push(`## ${r.title}`, "");
    L.push("| Resurs turi | Haqiqiy, mln | AI, mln | Farq |", "|---|---:|---:|---:|");
    for (const [k, [a, b]] of Object.entries(r.byKind) as [string, number[]][]) L.push(`| ${k} | ${mln(a)} | ${mln(b)} | ${a || b ? sgn(pct(b, a)) : "—"} |`);
    L.push("", `AI narx manbalari: ${Object.entries(r.baseShare).map(([k, v]) => `${k} ${((v as number) * 100).toFixed(0)}%`).join(", ")}`, "");
    if (r.qtyDev.length) {
      L.push("Hajmlar (eng qimmat mos kelgan ishlar):", "", "| Kod | Ish | Haqiqiy | AI | Farq |", "|---|---|---:|---:|---:|");
      for (const d of r.qtyDev) L.push(`| ${d.code} | ${d.name.slice(0, 60)} | ${+d.ref.toFixed(2)} | ${+d.ai.toFixed(2)} | ${sgn(d.dev)} |`);
      L.push("");
    }
    if (r.missing.length) L.push(`AI tushirib qoldirgan (eng qimmatlari): ${r.missing.map((m: any) => `${m.what.slice(0, 70)} — ${mln(m.cost)} mln`).join("; ")}`, "");
    if (r.extra.length) L.push(`AI qo'shgan, haqiqiy smetada yo'q: ${r.extra.map((m: any) => `${m.what.slice(0, 70)} — ${mln(m.cost)} mln`).join("; ")}`, "");
  }
  L.push("---", "⚠ Bazadagi ERSN me'yorlari shu obyekt smetasidan olingan — kod bo'yicha moslik optimistik. Haqqoniy baho uchun boshqa obyektlar smetalari kerak.");
  fs.writeFileSync(path.join(OUT, `${stamp}.md`), L.join("\n"), "utf8");
  fs.writeFileSync(path.join(OUT, `${stamp}.json`), JSON.stringify(results, null, 2), "utf8");
  console.log(`\nO'rtacha mutlaq xato: ${mape.toFixed(0)}% · hisobot: namunalar/benchmark/${stamp}.md`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
