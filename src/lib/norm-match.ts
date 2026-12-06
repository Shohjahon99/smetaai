import "server-only";
import { z } from "zod";
import { prisma } from "./db";
import { toLatin } from "./translit";
import { aiJson } from "./ai/json";
import { resUnitFamily } from "./srn";

/**
 * SRN me'yorlariga bog'lash (11,5 ming me'yor AI katalogiga sig'maydi):
 *  1) AI katalogdan topa olmagan ish nomlari ruscha smeta atamalariga o'giriladi (bitta arzon chaqiruv);
 *  2) o'zbekcha + ruscha so'z o'zaklari bo'yicha SRN nomlaridan leksik qidiruv, birlik mos bo'lishi shart;
 *  3) AI har bir ish uchun nomzodlardan eng mosini tanlaydi yoki "mos yo'q" deydi.
 * Narxi yo'q resurslar (mashina/material) AI taxmini bilan to'ldiriladi va ResourcePrice da keshlanadi (source "AI").
 */

const STOP = new Set(["bilan", "uchun", "qilish", "ishlari", "ishla", "va", "или", "для", "при", "под", "над", "без", "jadval", "жадвал", "таблица"]);

/** so'z o'zaklari: lotinga o'girib, 5 harfgacha qisqartiramiz (o'zbek va rus qo'shimchalarini taxminan kesish) */
export function stems(s: string) {
  const out = new Set<string>();
  for (const w of toLatin(s).replace(/['ʻ’`]/g, "").split(/[^a-z0-9]+/)) {
    if (w.length < 3 || /^\d+$/.test(w) || STOP.has(w)) continue;
    out.add(w.slice(0, 5));
  }
  return out;
}

/** AI birligini SRN birligiga keltirish */
export function unitFamily(u: string) {
  const s = u.toLowerCase().replace(/\s+/g, "");
  if (/^(m³|m3|м3|м³|kub)/.test(s)) return "m³";
  if (/^(m²|m2|м2|м²|kv)/.test(s)) return "m²";
  if (/^(km|км)$/.test(s)) return "km";
  if (/^(ha|га)$/.test(s)) return "ha";
  if (/^(t|т|tn|тн|tonna|тонна)$/.test(s)) return "t";
  if (/^(kg|кг)$/.test(s)) return "kg";
  if (/^(m|м|p\.?m|пм|п\.м\.?)$/.test(s)) return "m";
  if (/^(dona|шт|komplekt|компл|to'plam|nuqta|joy|ta)/.test(s)) return "dona";
  return s;
}

interface Doc { code: string; name: string; unit: string; stems: Set<string> }
let INDEX: { docs: Doc[]; idf: Map<string, number>; count: number } | null = null;

async function index() {
  const count = await prisma.normItem.count({ where: { source: "SRN" } });
  if (INDEX && INDEX.count === count) return INDEX;
  const rows = await prisma.normItem.findMany({ where: { source: "SRN" }, select: { code: true, name: true, unit: true, keywords: true } });
  const docs: Doc[] = [];
  const df = new Map<string, number>();
  for (const r of rows) {
    if (/^\d{2}-\d{2}-\d{3}-\d{2}$/.test(r.name) || r.name.length < 12) continue; // nomi ajratilmagan
    const kw = r.keywords.split(" | ").filter((p) => !/^(SRN|ShNQ|Qo_shimcha)/.test(p)).join(" ");
    const st = stems(`${r.name} ${kw}`);
    docs.push({ code: r.code, name: r.name, unit: r.unit, stems: st });
    for (const s of st) df.set(s, (df.get(s) ?? 0) + 1);
  }
  const idf = new Map([...df].map(([s, n]) => [s, Math.log(1 + docs.length / n)]));
  INDEX = { docs, idf, count };
  return INDEX;
}

export async function searchSrn(query: string, unit: string | null, limit = 10) {
  const { docs, idf } = await index();
  const q = stems(query);
  const fam = unit ? unitFamily(unit) : null;
  const scored: { d: Doc; s: number }[] = [];
  for (const d of docs) {
    if (fam && d.unit !== fam) continue;
    let s = 0;
    for (const t of q) if (d.stems.has(t)) s += idf.get(t) ?? 0;
    if (s > 0) scored.push({ d, s: s / Math.sqrt(4 + d.stems.size) });
  }
  // bitta jadvaldan (diametr/qalinlik variantlari) ko'pi bilan 3 ta — nomzodlar xilma-xil bo'lsin
  const perTable = new Map<string, number>();
  const out: Doc[] = [];
  for (const x of scored.sort((a, b) => b.s - a.s)) {
    const t = x.d.code.slice(0, -3);
    const n = perTable.get(t) ?? 0;
    if (n >= 3) continue;
    perTable.set(t, n + 1);
    out.push(x.d);
    if (out.length >= limit) break;
  }
  return out;
}

export interface MatchInput { idx: number; name: string; unit: string; note: string; section: string }

const RuSchema = z.object({ items: z.array(z.object({ i: z.number(), ru: z.string() })).default([]) });
const PickSchema = z.object({ matches: z.array(z.object({ i: z.number(), code: z.string().nullable(), why: z.string().default("") })).default([]) });

/** Ish nomlarini SRN me'yorlariga bog'laydi. Qaytaradi: idx → SRN kodi. AI ulanmagan bo'lsa bo'sh. */
export async function matchSrn(input: MatchInput[]): Promise<Map<number, { code: string; name: string }>> {
  const out = new Map<number, { code: string; name: string }>();
  if (!input.length || !(await index()).docs.length) return out;
  // AI ichida ishlar 0..n-1 tartib raqami bilan (AI asl indekslarni ko'pincha tartib raqamiga almashtiradi)
  const items = input.map((it, k) => ({ ...it, k }));

  const ru = await aiJson(
    "Siz qurilish smetachisisiz. Har bir ish nomini rus tilidagi smeta me'yorlari (ГЭСН/ШНК) atamalariga o'giring: qisqa, texnik, " +
      `material va usulni saqlang (masalan "Pishiq g'ishtdan tashqi devor terish" → "Кладка наружных стен из кирпича"). ` +
      '"i" — ish raqami (# dan keyingi son). JSON: {"items":[{"i":0,"ru":"..."}]}',
    items.map((it) => `#${it.k} ${it.name} (${it.unit})${it.note ? ` — ${it.note.slice(0, 100)}` : ""}`).join("\n"),
    RuSchema,
    32000,
  );
  if (!ru) return out;
  const ruBy = new Map(ru.data.items.map((x) => [x.i, x.ru]));

  const cands = new Map<number, Doc[]>();
  for (const it of items) {
    const list = await searchSrn(`${it.name} ${ruBy.get(it.k) ?? ""}`, it.unit, 15);
    if (list.length) cands.set(it.k, list);
  }
  if (!cands.size) return out;

  const prompt = items
    .filter((it) => cands.has(it.k))
    .map(
      (it) =>
        `#${it.k} ${it.name} [${it.unit}] (${ruBy.get(it.k) ?? ""})\n` +
        cands.get(it.k)!.map((d) => `   ${d.code} | ${d.name.slice(0, 160)} | ${d.unit}`).join("\n"),
    )
    .join("\n\n");
  const pick = await aiJson(
    "Siz O'zbekiston smeta ekspertisiz. Har bir ish (#raqam) uchun FAQAT shu ish ostida berilgan nomzod SRN me'yorlaridan " +
      "texnologiyasi, materiali va o'lchov birligi bo'yicha AYNAN mos keladiganini tanlang. Taxminan o'xshash, boshqa material " +
      "yoki boshqa usul bo'lsa — code: null. Oddiy fuqarolik va sanoat binolari qurilishi sharoitini tanlang: ish nomida aytilmagan " +
      "bo'lsa gidrotexnika, kon-karyer, rotorli/katta hajmli (ковш 2 m³ dan katta) mashinalar, ta'mirlash yoki demontaj " +
      `me'yorlarini tanlamang. Shubha bo'lsa null. "i" — ish raqami (# dan keyingi son). ` +
      'JSON: {"matches":[{"i":0,"code":"Е0601-001-22"|null,"why":"qisqa"}]}',
    prompt,
    PickSchema,
    32000,
  );
  if (!pick) return out;
  if (process.env.SRN_DEBUG) console.log("[srn] ru", ru.data.items, "pick", pick.data.matches);
  for (const m of pick.data.matches) {
    const d = m.code ? cands.get(m.i)?.find((x) => x.code === m.code!.trim().replace(/^E/, "Е")) : null;
    if (d && items[m.i]) out.set(items[m.i].idx, { code: d.code, name: d.name });
  }
  return out;
}

const PriceSchema = z.object({ prices: z.array(z.object({ key: z.string(), price: z.number().nullable() })).default([]) });
type Res = { code: string; name: string; unit: string; qty: number; kind: string; price: number | null; ai?: boolean };

const aiCode = (r: Res) => `AI-${r.kind === "MACHINE" ? "M" : "T"}${r.code || toLatin(r.name).replace(/[^a-z0-9]+/g, "").slice(0, 24)}-${unitKey(r.unit)}`;
const unitKey = (u: string) => {
  const f = resUnitFamily(u);
  return `${f.mult > 1 ? f.mult : ""}${f.unit}`;
};

/**
 * SRN me'yorlaridagi narxi yo'q mashina/material resurslarini AI taxmini bilan to'ldiradi (ResourcePrice da keshlanadi),
 * me'yorning machineUnit/materialUnit qiymatlarini qayta hisoblaydi. complete=false qoladi (taxminiy narx bor).
 * Qaytaradi: kod → AI narxi ulushi (0..1) va resurslar soni.
 */
export async function fillSrnPrices(codes: string[]) {
  const info = new Map<string, { aiShare: number; aiCount: number; missing: number }>();
  const norms = await prisma.normItem.findMany({ where: { code: { in: [...new Set(codes)] }, source: "SRN" } });
  if (!norms.length) return info;
  const labor = await prisma.resourcePrice.findFirst({ where: { kind: "LABOR" }, orderBy: { priceDate: "desc" } });
  const region = labor?.region ?? "SUR";

  const parsed = norms.map((n) => ({ n, res: JSON.parse(n.resources || "[]") as Res[] }));
  const need = new Map<string, Res>();
  for (const { res } of parsed) for (const r of res) if (r.price == null && (r.kind === "MACHINE" || r.kind === "MATERIAL")) need.set(aiCode(r), r);

  const cached = new Map(
    (await prisma.resourcePrice.findMany({ where: { code: { in: [...need.keys()] } } })).map((r) => [r.code, r.price]),
  );
  const ask = [...need].filter(([k]) => !cached.has(k));
  const now = new Date();
  const priceDate = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
  for (let i = 0; i < ask.length; i += 60) {
    const part = ask.slice(i, i + 60);
    const res = await aiJson(
      `Siz O'zbekiston qurilish bozori narxlarini biluvchi smetachisisiz. Har bir resurs uchun ${now.getFullYear()}-yil joriy ` +
        "o'rtacha narxini so'mda, QQSsiz, transport xarajatisiz, ko'rsatilgan BIRLIK uchun bering. Mashinalar uchun birlik — " +
        "mashina-soat (маш.-с), narxga mashinist ish haqi, yoqilg'i va amortizatsiya kiradi. Narxni oshirib yubormang. " +
        'Bilmasangiz price: null. JSON: {"prices":[{"key":"...","price":12345}]}',
      part.map(([k, r]) => `${k} | ${r.kind === "MACHINE" ? "mashina" : "material"} | ${r.name} | ${r.unit}`).join("\n"),
      PriceSchema,
      32000,
    );
    if (!res) break;
    for (const p of res.data.prices) {
      const r = need.get(p.key);
      if (!r || !p.price || !(p.price > 0) || !Number.isFinite(p.price)) continue;
      cached.set(p.key, p.price);
      await prisma.resourcePrice.upsert({
        where: { code: p.key },
        update: { price: p.price, priceDate, region },
        create: { code: p.key, name: r.name.slice(0, 300), nameKey: p.key.toLowerCase(), unit: r.unit, kind: r.kind, price: p.price, region, priceDate, source: "AI taxmini" },
      });
    }
  }

  for (const { n, res } of parsed) {
    let machine = 0, material = 0, aiSum = 0, aiCount = 0, total = 0, missing = 0;
    for (const r of res) {
      if (r.price == null && (r.kind === "MACHINE" || r.kind === "MATERIAL")) {
        const p = cached.get(aiCode(r));
        if (p != null) Object.assign(r, { price: p, ai: true });
        else missing++;
      }
      const sum = (r.price ?? 0) * r.qty;
      if (r.kind === "MACHINE") machine += sum;
      if (r.kind === "MATERIAL") material += sum;
      if (r.kind === "LABOR") total += sum;
      if (r.ai) { aiSum += sum; aiCount++; }
    }
    total += machine + material;
    info.set(n.code, { aiShare: total > 0 ? aiSum / total : 0, aiCount, missing });
    if (machine !== n.machineUnit || material !== n.materialUnit)
      await prisma.normItem.update({ where: { code: n.code }, data: { machineUnit: machine, materialUnit: material, resources: JSON.stringify(res) } });
  }
  return info;
}
