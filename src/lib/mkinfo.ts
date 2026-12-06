import "server-only";
import { z } from "zod";
import { prisma } from "./db";
import { toLatin } from "./translit";
import { aiJson } from "./ai/json";
import { resUnitFamily } from "./srn";

/**
 * Qurilish resurslari milliy klassifikatori narx katalogi (mkinfo.uz/catalog, QQSsiz o'rtacha narxlar).
 * ResourcePrice da source = MK_SOURCE, code = "MK-<resurs kodi>" bo'lib saqlanadi (scripts/import-mkinfo.ts).
 * Bu yerda: nom bo'yicha nomzod qidirish va AI bilan eng mosini tanlash.
 */
export const MK_SOURCE = "mkinfo.uz";

const STOP = new Set(["bilan", "uchun", "yoki", "dan", "gacha", "turdagi", "boshqa", "маркали", "va", "для", "или", "при", "из", "по"]);

/** lotin, kichik harf, apostroflarsiz; so'z o'zaklari (5 harf) */
export function mkStems(s: string) {
  const out = new Set<string>();
  const t = toLatin(s.toLowerCase()).replace(/[‘’ʻʼ`'"]/g, "");
  for (const w of t.split(/[^a-z0-9]+/)) {
    if (!w || STOP.has(w)) continue;
    if (/^\d+$/.test(w)) { if (w.length >= 2) out.add("#" + w); continue; } // o'lcham/marka raqamlari ham muhim
    if (w.length < 3) continue;
    out.add(w.slice(0, 5));
  }
  return out;
}

export interface MkDoc { code: string; name: string; unit: string; price: number; fam: { mult: number; unit: string }; stems: Set<string> }
let INDEX: { docs: MkDoc[]; idf: Map<string, number>; count: number } | null = null;

export async function mkIndex() {
  const count = await prisma.resourcePrice.count({ where: { source: MK_SOURCE } });
  if (INDEX && INDEX.count === count) return INDEX;
  const rows = await prisma.resourcePrice.findMany({ where: { source: MK_SOURCE }, select: { code: true, name: true, unit: true, price: true } });
  const df = new Map<string, number>();
  const docs = rows.map((r) => {
    const st = mkStems(r.name);
    for (const s of st) df.set(s, (df.get(s) ?? 0) + 1);
    return { ...r, fam: resUnitFamily(r.unit), stems: st };
  });
  const idf = new Map([...df].map(([s, n]) => [s, Math.log(1 + docs.length / n)]));
  INDEX = { docs, idf, count };
  return INDEX;
}

/** Nom bo'yicha nomzodlar; birlik oilasi mos kelishi shart (narx birlikka qayta hisoblanadi). */
export async function searchMk(query: string, unit: string, limit = 8) {
  const { docs, idf } = await mkIndex();
  const q = mkStems(query);
  const fam = resUnitFamily(unit);
  const scored: { d: MkDoc; s: number }[] = [];
  for (const d of docs) {
    if (d.fam.unit !== fam.unit) continue;
    let s = 0;
    for (const t of q) if (d.stems.has(t)) s += idf.get(t) ?? 0;
    if (s > 0) scored.push({ d, s: s / Math.sqrt(4 + d.stems.size) });
  }
  return scored.sort((a, b) => b.s - a.s).slice(0, limit).map((x) => x.d);
}

/** katalog narxini so'ralgan birlikka keltirish (masalan katalog "1000 шт", resurs "шт") */
export function priceFor(d: MkDoc, unit: string) {
  const f = resUnitFamily(unit);
  return (d.price / d.fam.mult) * f.mult;
}

export interface MkQuery { key: string; name: string; unit: string }
const UzSchema = z.object({ items: z.array(z.object({ i: z.number(), uz: z.string() })).default([]) });
const PickSchema = z.object({ matches: z.array(z.object({ i: z.number(), code: z.string().nullable() })).default([]) });

const UZ_SYS =
  "Har bir qurilish resursi/material nomini O'zbekiston qurilish resurslari klassifikatori uslubida qisqa o'zbekcha (lotin) " +
  "atamaga o'giring: material turi, marka/sinf, o'lcham saqlansin, keraksiz raqamlar (sahifa, eski kodlar) olib tashlansin. " +
  'Masalan "Щебень М800 фр. 20-40" → "Chaqiq tosh M800, fraksiya 20-40 mm". Faqat JSON: {"items":[{"i":0,"uz":"..."}]}';

const pickSys = (extraRule: string) =>
  "Siz O'zbekiston qurilish smetachisisiz. Har bir resurs (#raqam) uchun FAQAT uning ostidagi nomzodlardan narxi eng to'g'ri " +
  "keladigan materialni tanlang. Material turi bir xil bo'lishi SHART (beton — beton, armatura — armatura, quvur — quvur, " +
  "yog'och — yog'och). Marka/sinf va o'lcham imkon qadar aynan yoki eng yaqini bo'lsin (masalan B20 o'rniga B22,5 mumkin, " +
  "B40 emas; diametr 20 o'rniga 22 mumkin, 100 emas). Boshqa material yoki narxi keskin farq qiladigan tur (zanglamaydigan " +
  "po'lat o'rniga oddiy, maxsus gidrotexnika o'rniga oddiy emas) bo'lsa — null. Resurs nomi umumiy bo'lsa " +
  '("loyiha bo\'yicha", "turli", "boshqa materiallar") — null. Shubha bo\'lsa null. ' + extraRule + ' "i" — # dan keyingi son. ' +
  'Faqat JSON, izohsiz: {"matches":[{"i":0,"code":"MK-01.01.01-005-001"|null}]}';

/** ikkinchi bosqich: aniq mosi yo'q bo'lsa eng yaqin analog ham qabul qilinadi (narxi yaqin bo'lsa) */
const pickSysRelaxed = () =>
  "Siz O'zbekiston qurilish smetachisisiz. Har bir resurs (#raqam) uchun FAQAT uning ostidagi nomzodlardan narxi eng " +
  "yaqin keladigan materialni tanlang. Aynan mosi bo'lmasa — shu turdagi eng yaqin ANALOG ham bo'ladi (masalan " +
  "\"qurilish mixlari\" → istalgan oddiy po'lat mix; \"bitumli mastika\" → boshqa markali bitumli mastika; \"kvadrat " +
  "temir 12x12\" → yaqin o'lchamli prokat), agar ularning birlik narxi taxminan bir xil bo'lsa (±50%). Material turi " +
  "baribir bir xil bo'lsin: boshqa turdagi material, buyum o'rniga xomashyo (yoki aksincha), o'lchami/diametri bir necha " +
  "barobar farq qiladigan buyum, qimmat maxsus buyum (zanglamaydigan, olovbardosh, import uskuna) o'rniga oddiysi — null. " +
  'Resurs nomi umumiy ("loyiha bo\'yicha", "turli") — null. "i" — # dan keyingi son. ' +
  'Faqat JSON, izohsiz: {"matches":[{"i":0,"code":"MK-01.01.01-005-001"|null}]}';

const CONC = 5;
/** vazifalarni bir vaqtda ko'pi bilan n tadan bajarish */
async function pool<T>(jobs: T[], n: number, fn: (job: T) => Promise<void>) {
  let next = 0;
  await Promise.all(Array.from({ length: Math.min(n, jobs.length) }, async () => { while (next < jobs.length) await fn(jobs[next++]); }));
}

/**
 * AI chaqiruvi xato bersa: limit (429) / vaqtinchalik xato — kutib shu qismni qayta so'raydi;
 * javob kesildi yoki JSON buzildi — qismni ikkiga bo'lib qayta urinadi; 5 tadan kichigi tashlab ketiladi.
 */
async function inChunks<T>(part: T[], fn: (part: T[]) => Promise<void>, retry = 0): Promise<void> {
  try {
    await fn(part);
  } catch (e) {
    const msg = (e as Error).message;
    if (/\b(429|500|502|503|504)\b|fetch failed|timeout/i.test(msg) && retry < 6) {
      await new Promise((r) => setTimeout(r, 4000 * 2 ** retry + Math.random() * 2000));
      return inChunks(part, fn, retry + 1);
    }
    if (part.length <= 5) { console.warn(`[mkinfo] ${part.length} ta qator o'tkazib yuborildi: ${(e as Error).message.slice(0, 120)}`); return; }
    const h = Math.ceil(part.length / 2);
    await inChunks(part.slice(0, h), fn);
    await inChunks(part.slice(h), fn);
  }
}

/**
 * Resurslarni katalogga bog'lash: nomlar o'zbekcha atamaga o'giriladi → leksik nomzodlar → AI eng mosini tanlaydi.
 * Qaytaradi: key → { code, name, price (so'ralgan birlikda) }.
 */
export async function matchMk(queries: MkQuery[], batch = 20, extraRule = "", relaxed = false) {
  const out = new Map<string, { code: string; name: string; price: number }>();
  // 1) katalog tiliga o'girish — ruscha/buzilgan nomlar ham topilsin
  const uz = new Map<number, string>();
  const uzJobs: number[][] = [];
  for (let i = 0; i < queries.length; i += 40) uzJobs.push(queries.slice(i, i + 40).map((_, k) => i + k));
  await pool(uzJobs, CONC, (idx) =>
    inChunks(idx, async (part) => {
      // ~30 token/qator; chek qattiq — model takrorlanib ketsa tez uziladi va qism bo'linadi
      const r = await aiJson(UZ_SYS, part.map((g, k) => `#${k} ${queries[g].name} [${queries[g].unit}]`).join("\n"), UzSchema, 60 * part.length + 400, { fast: true });
      for (const x of r?.data.items ?? []) if (part[x.i] != null) uz.set(part[x.i], x.uz);
    }),
  );
  // 2) nomzodlar
  const items: { q: MkQuery; uz: string; cands: MkDoc[] }[] = [];
  for (const [k, q] of queries.entries()) {
    const t = uz.get(k) ?? "";
    const seen = new Set<string>();
    const cands = [...(await searchMk(`${t} ${t}`, q.unit, 6)), ...(await searchMk(`${q.name} ${t}`, q.unit, 6))]
      .filter((d) => !seen.has(d.code) && !!seen.add(d.code))
      .slice(0, 10);
    if (cands.length) items.push({ q, uz: t, cands });
  }
  // 3) AI tanlovi
  const sys = relaxed ? pickSysRelaxed() : pickSys(extraRule);
  const jobs: (typeof items)[] = [];
  for (let i = 0; i < items.length; i += batch) jobs.push(items.slice(i, i + batch));
  await pool(jobs, CONC, (job) =>
    inChunks(job, async (part) => {
      const prompt = part
        .map(({ q, uz: t, cands }, k) => `#${k} ${q.name}${t ? ` (${t})` : ""} [${q.unit}]\n` + cands.map((d) => `   ${d.code} | ${d.name.slice(0, 200)} | ${d.unit}`).join("\n"))
        .join("\n\n");
      const res = await aiJson(sys, prompt, PickSchema, 16000);
      for (const m of res?.data.matches ?? []) {
        const it = part[m.i];
        const d = m.code ? it?.cands.find((c) => c.code === m.code!.trim()) : null;
        if (it && d) out.set(it.q.key, { code: d.code, name: d.name, price: priceFor(d, it.q.unit) });
      }
    }),
  );
  return out;
}
