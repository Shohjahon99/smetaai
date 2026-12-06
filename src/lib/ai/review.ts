import "server-only";
import { z } from "zod";
import type { ChatPart } from "./input";
import type { Draft, DraftAssumption, DraftItem, ProjectInput } from "./types";

/**
 * Qoralamani ikkinchi AI bilan tekshirish (smetachi + ekspert ko'zi bilan):
 *  1) hajm — hujjatdagi son yoki fizik mantiqqa zid qatorlar (masalan 3 kVt FES ramkasiga 1 t po'lat) tuzatiladi;
 *  2) qamrov — hujjat spetsifikatsiyalari/vedomostlarida bor, qoralamada yo'q pozitsiyalar qo'shiladi.
 * Benchmark: AI ishlarning 20-60% ini tushirib qoldirardi (asosan spetsifikatsiyadagi materiallar), ayrim hajmlar 5-10 baravar xato.
 * REVIEW=0 — o'chirish (benchmark A/B uchun).
 */
const ENABLED = process.env.REVIEW !== "0";
const MODEL = process.env.DEEPSEEK_MODEL || "deepseek-flash";

const Schema = z.object({
  fixes: z
    .array(z.object({ i: z.coerce.number(), quantity: z.coerce.number(), reason: z.string().default("") }))
    .default([]),
  missing: z
    .array(
      z.object({
        section: z.string().default("OTHER"),
        name: z.string(),
        unit: z.string(),
        quantity: z.coerce.number(),
        kind: z.enum(["WORK", "CABLE", "EQUIPMENT"]).catch("WORK"),
        estimatedUnitPrice: z.coerce.number().nullable().optional().transform((v) => v ?? null),
        source: z.string().default(""),
        note: z.string().default(""),
      }),
    )
    .default([]),
});

/** Ko'p tushib qoladigan pozitsiyalar — tekshiruvchi har bo'limda shularni alohida qidiradi */
export const OFTEN_MISSED = `Ko'pincha tushib qoladigan pozitsiyalar (hujjatda BO'LSA — albatta qatorda bo'lsin):
  * umumqurilish: devor terish (har xil material/qalinlik alohida), to'siq va pardevorlar, yopma plitalari (seriyasi bilan),
    vitraj va deraza-eshik bloklari (spetsifikatsiya bo'yicha har turi), styajka va pol qatlamlari, metall konstruksiyalar
    profillari (profil quvur, burchak, shveller — tonna yoki metrda), sig'imli inshootlar, gidroizolyatsiya, isitish qatlamlari;
  * elektr / tashqi tarmoq: tayanchlar (stoyka), ajratgich (razyedinitel), izolyatorlar, qisqichlar, kronshteynlar, traverslar,
    yerga ulash, kabel uchlari va muftalari, himoya quvurlari, transheya qazish/ko'mish;
  * ventilyatsiya / konditsioner: har bir uskuna (split-tizim, fankoyl, ventilyator) alohida R-qator + montaji, havo
    kanallari, panjaralar, drenaj, freon quvurlari;
  * FES / quyosh: panellar, invertor, akkumulyator, montaj konstruksiyasi (prog'on/profil), kabellar, himoya apparatlari, yerga ulash;
  * obodonlashtirish: yo'lak asosi va qoplamasi (qatlamlari alohida), bordyur, taktil plitalar, kontrast lenta, ko'kalamzorlashtirish.`;

const SYSTEM = `Siz O'zbekistondagi tajribali smetachi va davlat ekspertizasi mutaxassisisiz. Sizga loyiha hujjatlari va boshqa
AI tuzgan smeta qoralamasi (ishlar va hajmlar) beriladi. Ikki vazifa:

1) HAJM TEKSHIRUVI ("fixes"). Har bir qatorni hujjat (spetsifikatsiya, vedomost, eksplikatsiya, o'lchamlar) va fizik mantiq
   bilan solishtiring. Hajm aniq XATO bo'lsa — to'g'ri hajmni qatorning birligida bering, "reason" da asosini yozing
   (varaq/jadval yoki hisob). Xato misollari: spetsifikatsiyada 6 dona — qatorda 60; 3 kVt quyosh stansiyasi ramkasiga 1 t
   po'lat (odatda 0,1-0,2 t); birlik adashgan (kg o'rniga t, m o'rniga km, 100 m² o'rniga m²); bir ish ikki marta sanalgan.
   Kichik farqlarni (±30% gacha) va asosingiz yo'q qatorlarni TEGMANG. Qatlam ishlarida birlikka e'tibor bering: hujjatda
   "388 m², qalinligi 10 sm" bo'lsa — m³ dagi qator uchun 38,8 m³, m² dagi qator uchun 388 m². Qatorni olib tashlash kerak bo'lsa quantity = 0.

2) TUSHIB QOLGAN POZITSIYALAR ("missing"). Hujjatlarda (ayniqsa spetsifikatsiya va vedomost jadvallarida) aniq ko'rsatilgan,
   lekin qoralamada umuman yo'q ish, material yoki uskunalarni qo'shing: nom (material, marka, o'lcham bilan), birlik,
   hajm (hujjatdan), kind (uskuna → EQUIPMENT, kabel → CABLE, qolgani → WORK), source (varaq/jadval), estimatedUnitPrice —
   O'zbekiston bozoridagi taxminiy 1 birlik narxi (so'm, QQSsiz; bilmasangiz null). Uskuna/material qo'shsangiz va uning
   o'rnatish ishi ham qoralamada yo'q bo'lsa — montajini ham alohida qator qiling.
   Qoralamada boshqacha nom bilan bor bo'lsa qo'shmang. Hujjatda YO'Q, "odatda kerak" narsalarni qo'shmang.
   Vazifa bitta bo'lim uchun bo'lsa — faqat shu bo'limga tegishli pozitsiyalar. Bosh rejadagi "binolar va inshootlar
   ro'yxati" (eksplikatsiya) dagi alohida obyektlar (quduq, hovuz, hojatxona, nasos stansiyasi, bino) — o'z smetasiga ega,
   ularni qo'shmang.

${OFTEN_MISSED}

"i" — qoralamadagi qator raqami (# dan keyingi son). Ko'pi bilan 25 ta fixes va 30 ta missing. Matnlar o'zbek tilida (lotin).
Faqat JSON: {"fixes":[{"i":3,"quantity":0.15,"reason":"..."}],"missing":[{"section":"OTHER","name":"...","unit":"dona","quantity":2,"kind":"EQUIPMENT","estimatedUnitPrice":3500000,"source":"E-03 spetsifikatsiya","note":""}]}`;

function digest(draft: Draft) {
  return draft.items
    .map((it, i) => (it.fromDocs === false || it.otherSection ? null : `#${i} [${it.section}] ${it.name} | ${+it.quantity.toFixed(3)} ${it.unit}${it.formula ? ` | ${it.formula}` : ""}${it.note ? ` | ${it.note.slice(0, 80)}` : ""}`))
    .filter(Boolean)
    .join("\n");
}

async function call(parts: ChatPart[], user: string) {
  const res = await fetch("https://api.deepseek.com/chat/completions", {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${process.env.DEEPSEEK_API_KEY}` },
    body: JSON.stringify({
      model: MODEL,
      max_tokens: 60000, // fikrlash tokenlari ham shu chekka kiradi — katta albomda 32k yetmadi
      response_format: { type: "json_object" },
      messages: [
        { role: "system", content: SYSTEM },
        { role: "user", content: [...parts, { type: "text", text: user }] },
      ],
    }),
    signal: AbortSignal.timeout(8 * 60 * 1000),
  });
  if (!res.ok) throw new Error(`DeepSeek xatosi ${res.status}`);
  const data = (await res.json()) as { choices?: { message?: { content?: string }; finish_reason?: string }[] };
  const c = data.choices?.[0];
  if (c?.finish_reason === "length") throw new Error("tekshiruv javobi kesildi");
  const s = (c?.message?.content ?? "").replace(/^```(?:json)?\s*|\s*```$/g, "");
  const parsed = Schema.safeParse(JSON.parse(s.slice(s.indexOf("{"), s.lastIndexOf("}") + 1)));
  if (!parsed.success) throw new Error("tekshiruv javobi kutilgan tuzilishda emas");
  return parsed.data;
}

/**
 * Qoralamani joyida o'zgartiradi (hajm tuzatishlari, yangi qatorlar) va farazlarni qaytaradi.
 * Xato bo'lsa smeta to'xtamaydi — faqat CHECK faraz.
 */
export async function reviewDraft(input: ProjectInput, parts: ChatPart[], draft: Draft): Promise<DraftAssumption[]> {
  if (!ENABLED || !process.env.DEEPSEEK_API_KEY || !draft.items.length) return [];
  const notes: DraftAssumption[] = [];
  try {
    const user = `Loyiha: ${input.name}. Obyekt: ${input.objectType}, ish turi: ${input.workType}${input.area ? `, maydon ${input.area} m²` : ""}.
Tavsif: ${input.description || "—"}

Smeta qoralamasi (#raqam [bo'lim] nomi | hajm birlik | formula | izoh):
${digest(draft)}`;
    const r = await call(parts, user);

    const fixed: string[] = [];
    const flagged: string[] = [];
    for (const f of r.fixes.slice(0, 25)) {
      const it = draft.items[f.i];
      if (!it || it.fromDocs === false || it.otherSection || !Number.isFinite(f.quantity) || f.quantity < 0) continue;
      const was = it.quantity;
      // hajm o'lchamlardan formula bilan hisoblangan — asosi bor; avtomatik o'zgartirilmaydi, faqat ogohlantiriladi
      // (benchmark: "388 m² × 10 sm" ni 388 m³ deb "tuzatib" yubordi)
      if (/[A-Za-z_]/.test(it.formula ?? "")) {
        flagged.push(`${it.name.slice(0, 50)}: ${+was.toFixed(3)} → ${+f.quantity.toFixed(3)} ${it.unit}? (${f.reason.slice(0, 80)})`);
        continue;
      }
      // kichik farq — tegilmaydi (AI ham shunday ko'rsatma oldi, lekin baribir tekshiramiz)
      if (was > 0 && f.quantity > 0 && Math.abs(f.quantity - was) / was < 0.3) continue;
      it.quantity = f.quantity;
      it.formula = f.quantity > 0 ? String(+f.quantity.toFixed(4)) : ""; // formula eski hajmni qaytarib qo'ymasin
      it.note = `${it.note} [tekshiruv: hajm ${+was.toFixed(3)} → ${+f.quantity.toFixed(3)} ${it.unit}; ${f.reason.slice(0, 150)}]`;
      it.confidence = Math.min(it.confidence, 0.6);
      fixed.push(`${it.name.slice(0, 50)}: ${+was.toFixed(3)} → ${+f.quantity.toFixed(3)} ${it.unit} (${f.reason.slice(0, 80)})`);
    }
    if (fixed.length)
      notes.push({ severity: "CHECK", text: `Tekshiruvchi AI ${fixed.length} ta hajmni tuzatdi: ${fixed.slice(0, 8).join("; ")}${fixed.length > 8 ? " ..." : ""}. Asosini tekshiring.`.slice(0, 2000) });

    if (flagged.length)
      notes.push({ severity: "CHECK", text: `Tekshiruvchi AI ${flagged.length} ta hajmga shubha bildirdi (formula asosi bor — o'zgartirilmadi): ${flagged.slice(0, 8).join("; ")}${flagged.length > 8 ? " ..." : ""}. Formulani tekshiring.`.slice(0, 2000) });

    const have = new Set(draft.items.map((i) => i.name.toLowerCase().replace(/[^a-zа-яё0-9]/gi, "")));
    const added: DraftItem[] = [];
    for (const m of r.missing.slice(0, 30)) {
      if (!(m.quantity > 0) || have.has(m.name.toLowerCase().replace(/[^a-zа-яё0-9]/gi, ""))) continue;
      added.push({
        section: m.section,
        name: m.name.slice(0, 300),
        unit: m.unit.slice(0, 20),
        quantity: m.quantity,
        normCode: null, // SRN / katalog bog'lash bosqichi o'zi topadi
        kind: m.kind,
        estimatedUnitPrice: m.estimatedUnitPrice && m.estimatedUnitPrice > 0 ? m.estimatedUnitPrice : null,
        confidence: 0.5,
        source: m.source.slice(0, 300),
        note: `${m.note} [tekshiruvchi AI qo'shdi]`.trim(),
        formula: String(+m.quantity.toFixed(4)),
        fromDocs: true,
        otherSection: "",
      });
    }
    draft.items.push(...added);
    if (added.length)
      notes.push({ severity: "CHECK", text: `Tekshiruvchi AI hujjatda bor, lekin qoralamada tushib qolgan ${added.length} ta pozitsiyani qo'shdi: ${added.slice(0, 10).map((a) => `${a.name.slice(0, 50)} — ${+a.quantity.toFixed(3)} ${a.unit}`).join("; ")}${added.length > 10 ? " ..." : ""}.`.slice(0, 2000) });
  } catch (e) {
    notes.push({ severity: "CHECK", text: `Smetani qayta tekshirish bajarilmadi: ${(e as Error).message.slice(0, 200)}` });
  }
  return notes;
}
