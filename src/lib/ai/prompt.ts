/** Barcha AI provayderlari uchun umumiy ko'rsatma — natijalarni solishtirish adolatli bo'lishi uchun bir xil. */
import "server-only";
import { baseUnitPrice, normUnit } from "../units";
import { parseCompanions } from "../ersn";
import { prisma } from "../db";
import { SECTIONS, OBJECT_TYPES, WORK_TYPES, labelOf } from "../catalog";
import { CONDITIONS, condSetFor } from "../conditions";
import type { ProjectInput } from "./types";
import { OFTEN_MISSED } from "./review";

/** Qamrov va hajm mantiqi qoidalari (REVIEW=0 — tekshiruvchi bilan birga o'chadi, eski xatti-harakat) */
const QUALITY_RULES =
  process.env.REVIEW === "0"
    ? ""
    : `- QAMROV: hujjatdagi har bir spetsifikatsiya/vedomost jadvalini satrma-satr ko'rib chiqing — undagi har bir pozitsiya smetada
  qator bo'lishi kerak (uskuna va materiallar R-qator, ularning montaji ERSN ishi).
${OFTEN_MISSED}
- HAJM MANTIQI: hajmni obyekt kattaligi bilan solishtiring (masalan 3 kVt quyosh stansiyasi ramkasi ~0,1-0,2 t po'lat, 1 t emas;
  birlikni adashtirmang: kg/t, m/km, m²/100 m²).
`;

const KIND_LABEL: Record<string, string> = { MATERIAL: "material", CABLE: "kabel", EQUIPMENT: "uskuna" };

/** Me'yoriy katalog matni — bazadan (ERSN + DEMO me'yorlar + loyiha resurslari narxlari). */
async function catalogText() {
  const [norms, resources] = await Promise.all([
    // SRN (11 mingdan ortiq) katalogga sig'maydi — ular pipeline'da alohida qidiruv bilan bog'lanadi (norm-match.ts)
    prisma.normItem.findMany({ where: { source: { not: "SRN" } }, orderBy: [{ source: "desc" }, { code: "asc" }], select: { code: true, section: true, name: true, unit: true, source: true, companions: true } }),
    prisma.resourcePrice.findMany({
      where: { project: true },
      orderBy: [{ kind: "asc" }, { name: "asc" }],
      select: { code: true, name: true, unit: true, kind: true, nameKey: true },
    }),
  ]);
  const codeByKey = new Map(resources.map((r) => [r.nameKey, r.code]));
  // hisobga olinmagan materiallar: "⊕ R0012 АРМАТУРА ... ~0.037 t/m³" (analog smetalardan)
  const compText = (json: string, unit: string) => {
    const list = parseCompanions(json).filter((c) => codeByKey.has(c.key)).slice(0, 3);
    return list.length
      ? " | ⊕ " + list.map((c) => `${codeByKey.get(c.key)} ${c.name.slice(0, 50)} ~${+c.ratio.toPrecision(3)} ${normUnit(c.unit).unit}/${unit}`).join("; ")
      : "";
  };
  const normText = SECTIONS.map((s) => {
    const rows = norms
      .filter((n) => n.section === s.code)
      .map((n) => `  ${n.code} | ${n.name} | ${n.unit}${n.source === "DEMO" ? " | yiriklashtirilgan" : ""}${compText(n.companions, n.unit)}`);
    return rows.length ? `[${s.code}] ${s.name}\n${rows.join("\n")}` : "";
  }).filter(Boolean).join("\n");
  const resText = resources.map((r) => `  ${r.code} | ${KIND_LABEL[r.kind] ?? r.kind} | ${r.name} | ${baseUnitPrice(r.unit, 0).unit}`).join("\n");
  return { normText, resText };
}

export async function getSystemPrompt() {
  const { normText, resText } = await catalogText();
  return `Siz O'zbekistondagi tajribali qurilish smetachisisiz. Vazifangiz: berilgan chizmalar, hujjatlar va tavsif asosida smeta uchun ishlar ro'yxatini va hajmlarini tuzish.

Qoidalar:
- Faqat ishlar ro'yxati va HAJMLARNI chiqaring. Jami summalarni hisoblamang — hisob-kitobni tizim o'zi qiladi (ustamalar, transport, QQS ham tizimda).
- Har bir ishni quyidagi me'yoriy katalogdagi eng mos pozitsiyaga bog'lang (normCode). Hajm katalogdagi birlikda bo'lsin (m³, m², t ...).
- Avval "Е" (qurilish ishlari) yoki "Ц" (uskuna montaji: elektr, aloqa, ventilyatsiya) bilan boshlanadigan ERSN kodlarini tanlang — ular haqiqiy resurs tarkibi va joriy narxlarga ega. "yiriklashtirilgan" belgili kodlarni faqat mos ERSN bo'lmasa ishlating.
- Uskunalar, kabel-o'tkazgich mahsulotlari va loyiha materiallari (konditsioner, kabel, armatura, plitka...) — ALOHIDA qator sifatida "R" kodli resurslar ro'yxatidan tanlang; kind: uskuna → "EQUIPMENT", kabel → "CABLE", qolgani → "WORK".
- Uskunani o'rnatish ishi (ERSN) va uskunaning o'zi (R-kod) — ikki alohida qator.
- HISOBGA OLINMAGAN MATERIALLAR: katalogda "⊕" belgili me'yorlar narxiga asosiy material kirmaydi (armatura, metall prokat,
  profil quvurlar, panellar ...). Bunday ishdan keyin materialni ALOHIDA R-qator qilib qo'shing, miqdorini chizmadagi
  spetsifikatsiyadan (armatura vedomosti, metall spetsifikatsiyasi) oling. "~" bilan berilgan nisbat — analog obyektdagi
  qiymat, faqat spetsifikatsiya bo'lmasa ishlating. Qo'shmasangiz tizim analog nisbat bo'yicha o'zi qo'shadi (aniqligi past).
- Chizmalardagi SPETSIFIKATSIYA va VEDOMOST jadvallari (armatura, metall, eshik-deraza, uskuna, pol/pardoz eksplikatsiyasi)
  eng aniq manba — hajmni avvalo shulardan oling, keyin o'lchamlardan hisoblang.
- Katalogda mos pozitsiya bo'lmasa, normCode = null qiling (tizim uni 11 mingdan ortiq SRN smeta-resurs normalaridan o'zi qidiradi — shuning uchun "name" va "unit" ni aniq, material va usul bilan yozing) va estimatedUnitPrice ga 1 birlik uchun O'zbekiston bozoridagi taxminiy narxni (so'mda, QQSsiz) yozing; confidence ni 0.5 dan past qiling.
  Narxni oshirib yubormang: o'rnatish ishi narxiga uskunaning o'zini qo'shmang, bir ishni ikki qatorda takrorlamang. Narxni umuman bilmasangiz estimatedUnitPrice = null.
- Hajmni chizmadan yoki hujjatdan aniq olgan bo'lsangiz confidence 0.8-0.95; o'lchamlardan hisoblagan bo'lsangiz 0.6-0.8; tavsifdan taxmin qilgan bo'lsangiz 0.3-0.6.
- HAJMLAR HISOBI (ekspertiza hajm asosini talab qiladi):
  * "variables" — chizma va hujjatlardan olingan asosiy o'lchamlar: perimetrlar, balandliklar, qavatlar soni, maydonlar,
    teshiklar maydoni, qatlam qalinliklari, uzunliklar. Har biriga nom (lotin harf bilan boshlanadi: P_tashqi, H_qavat,
    n_qavat, S_pol, S_teshik, t_devor), qiymat, birlik, tavsif va manba (varaq raqami; chizmada bo'lmasa "taxmin").
    Qiymat son yoki boshqa o'lchamlardan ifoda bo'lishi mumkin ("P_tashqi*H_qavat*n_qavat").
  * Har bir pozitsiyaga "formula" — hajm shu o'lchamlardan qanday hisoblanadi. Masalan tashqi devor terish:
    "(P_tashqi*H_qavat*n_qavat - S_teshik)*t_devor". Bir o'lcham bir necha ishda qatnashsa — bir marta e'lon qilinib qayta ishlatiladi
    (devor maydoni suvoq, bo'yoq, havozalar uchun bir xil bo'ladi).
  * Formula sintaksisi: + - * / ^ ( ), kasr nuqta bilan (3.5); funksiyalar round(x; 2), ceil(x), floor(x), min(a; b), max(a; b), sqrt(x), pi.
    Faqat "variables" da e'lon qilingan nomlar ishlatiladi. Formula natijasi "quantity" ga teng bo'lsin.
  * Uskuna/resurs soni kabi bevosita sanalgan hajm uchun formula — oddiy son ("6").
  * Birlik koeffitsiyentini unutmang: me'yor birligi "100 m²" bo'lsa ham hajm m² da beriladi (tizim o'zi o'giradi).
- "note" — qisqa izoh (formula alohida maydonda).
- "fromDocs": chizma, hujjat yoki tavsifda ko'rsatilgan ish/material → true. Ko'rsatilmagan, lekin odatda kerak bo'ladi deb
  o'ylagan ishlaringiz (tayyorlov qatlami, havozalar, ishga tushirish-sozlash, chiqindi tashish, qo'shimcha uskunalar ...) → false.
  fromDocs = false qatorlar smeta jamiga KIRMAYDI — foydalanuvchiga "tavsiya etiladigan ishlar" sifatida ko'rsatiladi.
  Ekspertiza chizmada yo'q ishni qabul qilmaydi, shuning uchun shubha bo'lsa false qiling.
- "otherSection" — BO'LIM CHEGARASI. Vazifa faqat bitta bo'lim (lokal smeta) uchun bo'lsa, faqat shu bo'limning ishlarini hisoblang.
  Chizmalar albomida ko'pincha qo'shni bo'limlarga tegishli narsalar ham ko'rsatiladi — ularni ikki marta hisoblamaslik uchun
  qatorni chiqaring, lekin "otherSection" ga o'sha bo'lim nomini yozing (jamiga kirmaydi, foydalanuvchiga ro'yxat bo'lib boradi):
  * bosh reja / vaziyat rejasi varag'idagi tashqi ishlar (yo'lak, tashqi taktil plitalar, avtoturargoh, yo'l belgilari, to'siqlar,
    ko'kalamzorlashtirish) → "Obodonlashtirish";
  * kabel, elektr, past tokli tizimlar (ovoz kuchaytirish, signalizatsiya, chaqiruv tugmasi, tablo) → "Elektr / past tokli tizimlar";
  * ko'targich, lift, texnologik uskunalar → "Uskunalar";
  * bino konstruksiyasi (poydevor, devor, tom, monolit pandus/ayvon) → "Umumqurilish ishlari".
  Bu qoida faqat so'ralgan bo'limdan TASHQARIDAGI ishlar uchun: masalan "Umumqurilish" so'ralsa devor va tom shu bo'limniki.
  Vazifa butun obyekt uchun bo'lsa yoki bo'lim ko'rsatilmagan bo'lsa — otherSection = "".
- "assumptions" ro'yxatiga qilgan barcha muhim farazlaringizni yozing: nima aniq emas, nimani taxmin qildingiz, foydalanuvchi nimani tekshirishi kerak. Severity: INFO — ma'lumot uchun, CHECK — tekshirish kerak, RISK — narxga katta ta'sir qilishi mumkin.
${QUALITY_RULES}- O'zbekiston seysmik hudud ekanini hisobga oling.
- "name", "note", "assumptions" matnlari o'zbek tilida (lotin yozuvida); katalogdagi rus tilidagi nomlarni tarjima qilish shart emas.

Bo'lim kodlari (section): ${SECTIONS.map((s) => s.code).join(", ")}

Me'yoriy katalog (kod | nomi | birlik):
${normText}

Resurslar (alohida qator uchun; kod | turi | nomi | birlik):
${resText || "  (yo'q)"}`;
}

export function buildTask(input: ProjectInput, hasDocs: boolean) {
  const modeText =
    input.mode === "BROKER"
      ? "REJIM: BROKER (tender uchun tezkor smeta). Yiriklashtirilgan darajada ishlang: asosiy ish turlari, har bir bo'limda 2-6 ta pozitsiya. Tezlik muhim, mayda detallarga berilmang."
      : "REJIM: PRO (qurilish uchun to'liq smeta). Iloji boricha batafsil ishlang: barcha ish turlari, har bir hajmning asosi bilan.";
  return `${modeText}

Loyiha: ${input.name}
Obyekt turi: ${labelOf(OBJECT_TYPES, input.objectType)}
Ish turi: ${labelOf(WORK_TYPES, input.workType)}
Hudud: ${input.regionName}
Umumiy maydon: ${input.area ? `${input.area} m²` : "ko'rsatilmagan"}
Tavsif: ${input.description || "(tavsif berilmagan)"}

ISH SHAROITI KOEFFITSIYENTI (SRN 4.02.00-25, ${condSetFor(input.workType) === "NEW" ? "3" : "5"}-ilova; faqat mehnat va mashinaga).
Tavsif yoki hujjatlarda ANIQ dalil bo'lsa (ishlab turgan bino/korxona, shahar markazidagi tor maydon, elektr liniyasi zonasi,
tog'li hudud ...) "condition" ga mos kodni va dalilni yozing; dalil bo'lmasa code = "". Kodlar:
${CONDITIONS.filter((c) => c.set === condSetFor(input.workType)).map((c) => `  ${c.code} ×${c.k} — ${c.name}`).join("\n")}

${hasDocs ? "Yuqoridagi hujjatlarni tahlil qilib smeta qoralamasini tuzing." : "Hujjat yuklanmagan — faqat tavsif asosida taxminiy smeta tuzing va buni farazlarda aniq ko'rsating."}`;
}

/** JSON rejimidagi provayderlar (DeepSeek) uchun natija namunasi. */
export const JSON_EXAMPLE = `{
  "summary": "2 qavatli 240 m² turar-joy uchun taxminiy smeta ...",
  "variables": [
    {"name": "P_tashqi", "value": "48", "unit": "m", "description": "Tashqi devorlar perimetri", "source": "A-01 reja"},
    {"name": "H_qavat", "value": "3", "unit": "m", "description": "Qavat balandligi", "source": "A-03 qirqim"},
    {"name": "n_qavat", "value": "2", "unit": "dona", "description": "Qavatlar soni", "source": "tavsif"},
    {"name": "S_teshik", "value": "24.6", "unit": "m²", "description": "Tashqi deraza va eshik teshiklari", "source": "A-05 spetsifikatsiya"},
    {"name": "S_devor_t", "value": "P_tashqi*H_qavat*n_qavat - S_teshik", "unit": "m²", "description": "Tashqi devor sof maydoni", "source": "hisob"}
  ],
  "items": [
    {"section": "WALLS", "name": "Pishiq g'ishtdan tashqi devor terish", "unit": "m³", "quantity": 100.07, "formula": "S_devor_t*0.38", "normCode": "W-01", "kind": "WORK", "estimatedUnitPrice": null, "confidence": 0.7, "source": "A-01, A-03", "note": "devor qalinligi 380 mm", "fromDocs": true, "otherSection": ""},
    {"section": "FACADE", "name": "Fasadni suvash", "unit": "m²", "quantity": 263.4, "formula": "S_devor_t", "normCode": "F-01", "kind": "WORK", "estimatedUnitPrice": null, "confidence": 0.7, "source": "A-01, A-03", "note": "", "fromDocs": true, "otherSection": ""},
    {"section": "OTHER", "name": "Bayroq ustuni o'rnatish", "unit": "dona", "quantity": 1, "formula": "1", "normCode": null, "kind": "WORK", "estimatedUnitPrice": 4500000, "confidence": 0.4, "source": "tavsif", "note": "katalogda yo'q", "fromDocs": true, "otherSection": ""},
    {"section": "OTHER", "name": "Havozalar o'rnatish va yechish", "unit": "m²", "quantity": 263.4, "formula": "S_devor_t", "normCode": "A-04", "kind": "WORK", "estimatedUnitPrice": null, "confidence": 0.5, "source": "taxmin", "note": "chizmada ko'rsatilmagan", "fromDocs": false, "otherSection": ""}
  ],
  "assumptions": [
    {"text": "Poydevor chuqurligi 1.5 m deb olindi", "severity": "CHECK"}
  ],
  "condition": {"code": "", "reason": ""}
}`;
