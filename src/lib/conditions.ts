/**
 * Ish sharoiti koeffitsiyentlari — SRN 4.02.00-25 (Qurilish va uy-joy kommunal xo'jaligi vazirligi,
 * 29.12.2025 y. 194-son buyruq, 2026-y. martdan kuchda).
 *
 *  - 3-ilova: qurilish ishlarida sharoit koeffitsiyentlari (mehnat va mashina normalariga)
 *  - 5-ilova: ta'mirlash-qurilish ishlarida sharoit koeffitsiyentlari
 *  - 6-ilova: maxsus sharoitlar (balandlik, himoya vositalari ...) — pozitsiya bo'yicha, ko'paytiriladi
 *  - 4.4-band: o'rnatish normasidan demontaj (materiallarsiz, mehnat va mashinaga koeffitsiyent)
 *  - II bo'lim 1.10-band: ta'mirlashda qurilish SRN normasini qo'llash (mehnat 1,15; mashina 1,25)
 *
 * Qoidalar (3-ilova va 5-ilova izohlari):
 *  - bir vaqtda faqat BITTA asosiy koeffitsiyent; "combinable" belgilanganlari (3-ilova 5, 6-bandlar;
 *    5-ilova 4, 5-bandlar) boshqalari bilan birga qo'llanadi, bunda ko'paytiriladi;
 *  - 46-to'plam ("Bino va inshootlarni rekonstruksiya qilish ishlari") normalariga qo'llanmaydi;
 *  - "noInterior" belgilangan bandlar turar-joy-fuqarolik obyektlarida ichki pardozlash, santexnika,
 *    elektrotexnika ishlariga qo'llanmaydi;
 *  - koeffitsiyentni qo'llash loyihada (QTL/PIC) asoslangan bo'lishi kerak.
 * Koeffitsiyentlar faqat mehnat va mashina xarajatlariga ta'sir qiladi, materiallarga emas.
 */

export type CondSet = "NEW" | "REPAIR";

export interface Condition {
  code: string;
  set: CondSet;
  /** hujjatdagi band raqami */
  ref: string;
  name: string;
  k: number;
  combinable?: boolean;
  noInterior?: boolean;
}

const Y = (ref: string, k: number, name: string, extra: Partial<Condition> = {}): Condition =>
  ({ code: `Y${ref}`, set: "NEW", ref, name, k, ...extra });
const T = (ref: string, k: number, name: string, extra: Partial<Condition> = {}): Condition =>
  ({ code: `T${ref}`, set: "REPAIR", ref, name, k, ...extra });

const TOR = "ishlab turgan uskunalar, to'siq jihozlar yoki sex ichida transport harakati bilan";

export const CONDITIONS: Condition[] = [
  // ---- 3-ilova: qurilish ishlari ----
  Y("1", 1.2, "Sanoat binolari konstruksiyalarini bino qutisi o'rnatilgandan keyin ichkarida qurish (QTL bilan asoslangan)"),
  Y("2", 1.2, "Xalaqit beruvchi jihozlardan bo'shatilgan mavjud bino va inshootlarda ishlash"),
  Y("3", 1.35, `Mavjud binolarda tor sharoitda: ${TOR}`),
  Y("3.1", 1.5, "Shuningdek, ish joyida harorat 40 °C dan yuqori"),
  Y("3.2", 1.5, "Shuningdek, korxona xodimlariga qisqartirilgan ish kuni, quruvchilar odatiy ish kunida"),
  Y("3.2.1", 1.35, "Tor sharoitsiz, zararli omillar bilan; korxonada qisqartirilgan ish kuni, quruvchilar odatiy"),
  Y("3.3", 1.7, "Tor sharoitda, quruvchilar 36 soatlik ish haftasida"),
  Y("3.3.1", 1.55, "Tor sharoitsiz, zararli omillar, quruvchilar 36 soatlik ish haftasida"),
  Y("3.4", 2.05, "Tor sharoitda, quruvchilar 30 soatlik ish haftasida"),
  Y("3.4.1", 1.9, "Tor sharoitsiz, zararli omillar, quruvchilar 30 soatlik ish haftasida"),
  Y("3.5", 2.3, "Tor sharoitda, quruvchilar 24 soatlik ish haftasida"),
  Y("3.5.1", 2.15, "Tor sharoitsiz, zararli omillar, quruvchilar 24 soatlik ish haftasida"),
  Y("4", 1.15, "Ochiq va yarim ochiq maydonlarda tor sharoit: ishlab turgan uskuna yoki texnologik transport"),
  Y("4.1", 1.5, "Ochiq/yarim ochiq tor maydonda, ish joyida harorat 40 °C dan yuqori"),
  Y("4.2", 1.25, "Ochiq/yarim ochiq tor maydonda zararli sharoit (bug', chang, gaz, tutun)"),
  Y("5", 1.2, "Yuqori kuchlanishli obyektlar yaqinida, havo elektr uzatish liniyasi muhofaza zonasida", { combinable: true }),
  Y("6", 1.1, "Yer sathidan 3 m dan pastdagi yopiq inshootlarda (shaxta, tonnel va h.k.)", { combinable: true }),
  Y("7", 1.15, "Ishlab turgan korxona hududida tor sharoitda yangi obyekt qurish", { noInterior: true }),
  Y("8", 1.15, "Shaharning qurilgan qismida tor sharoitda: muhandislik tarmoqlari va turar-joy-fuqarolik obyektlari", { noInterior: true }),
  Y("9", 1.2, "Tog' yonbag'rlarida (1500 m gacha), keskin relyef, tor sharoit"),
  Y("9.1", 1.25, "Tog'li hudud, dengiz sathidan 1500–2500 m"),
  Y("9.2", 1.35, "Tog'li hudud, dengiz sathidan 2500–3000 m"),
  Y("9.3", 1.5, "Tog'li hudud, dengiz sathidan 3000–3500 m"),
  Y("10", 1.68, "Shaxta, kon, metropoliten, tonnel va boshqa yerosti sharoitida"),
  Y("10.1", 2.05, "Yerosti sharoiti, zararli sharoit va 36 soatlik ish haftasi"),
  Y("10.2", 2.4, "Yerosti sharoiti, zararli sharoit va 30 soatlik ish haftasi"),
  Y("10.3", 2.8, "Yerosti sharoiti, zararli sharoit va 24 soatlik ish haftasi"),
  Y("11", 3, "Ishlayotgan metro tonnelida tungi \"bo'sh\" vaqtda (smena faqat bo'sh vaqt ishlariga)"),
  Y("11.1", 2, "Ishlayotgan metro tonnelida tungi \"bo'sh\" vaqtda (smenaning bir qismi boshqa ishlarga)"),
  // ---- 5-ilova: ta'mirlash-qurilish ishlari ----
  T("1", 1.2, "Foydalanilayotgan binoning mebel va jihozlardan bo'shatilgan xonalarida ta'mirlash"),
  T("2", 1.35, `Foydalanilayotgan binolarda ${TOR}; yoki balandligi 1,8 m gacha xonalarda`),
  T("2.1", 1.5, "Shuningdek, xonada harorat 40 °C dan yuqori"),
  T("2.2", 1.5, "Shuningdek, zararli sharoit, quruvchilar odatiy ish kunida"),
  T("2.3", 1.55, "Shuningdek, zararli sharoit, quruvchilar 36 soatlik ish haftasida"),
  T("2.4", 2.3, "Shuningdek, zararli sharoit, quruvchilar 24 soatlik ish haftasida"),
  T("3", 1.15, "Ochiq va yarim ochiq ishlab chiqarish maydonlarida tor sharoit"),
  T("3.1", 1.25, "Shuningdek, zararli sharoit (bug', chang, gaz, tutun), korxonada qisqartirilgan ish kuni"),
  T("4", 1.2, "Yuqori kuchlanishli havo elektr uzatish liniyasi muhofaza zonasida", { combinable: true }),
  T("5", 1.1, "Yer sathidan 3 m dan pastdagi yopiq inshootlarda", { combinable: true }),
  T("6", 1.15, "Shaharning qurilgan qismida tor sharoit: tarmoqlar va turar-joy-fuqarolik obyektlarini ta'mirlash", { noInterior: true }),
  T("7", 1.2, "Keskin notekis relyefli tog' yonbag'ridagi obyektlarda"),
];

/** 6-ilova: maxsus sharoitlar — pozitsiya bo'yicha, bir nechtasi ko'paytiriladi (bir guruhdan bittasi). */
export interface Special { code: string; ref: string; name: string; k: number; group: string }
export const SPECIALS: Special[] = [
  { code: "S1", ref: "1", group: "height", k: 1.2, name: "Havoza/zinadan 5 m dan yuqorida" },
  { code: "S2", ref: "2", group: "height", k: 1.5, name: "Shuningdek, osma beshikdan (lyulka)" },
  { code: "S3", ref: "3", group: "ppe", k: 1.5, name: "Montaj xavfsizlik kamari bilan" },
  { code: "S4", ref: "4", group: "ppe", k: 1.5, name: "Protivogazda" },
  { code: "S5", ref: "5", group: "ppe", k: 1.2, name: "Respiratorda" },
  { code: "S6", ref: "6", group: "hazard", k: 2.0, name: "Gaz xavfi bor sig'imlar ichida (kuzatuvchi bilan)" },
  { code: "S7", ref: "7", group: "hazard", k: 1.3, name: "Portlash xavfi bor ishlayotgan sexlarda" },
  { code: "S8", ref: "8", group: "hazard", k: 1.2, name: "Ammiak quvurlarida" },
  { code: "S9", ref: "9", group: "bolts", k: 1.3, name: "Zanglagan bolt-gaykalar 50% dan ortiq" },
  { code: "S10", ref: "10", group: "bolts", k: 1.4, name: "Zanglagan bolt-gaykalar 75% va undan ortiq" },
  { code: "S11", ref: "11", group: "bolts", k: 1.5, name: "Zanglagan bolt-gaykalar 90% dan ortiq" },
];

/** 4.4-band: demontaj normasi yo'q bo'lsa — o'rnatish normasi bo'yicha, materiallarsiz. */
export interface Demolition { code: string; name: string; kLabor: number; kMachine: number; note?: string }
export const DEMOLITIONS: Demolition[] = [
  { code: "D_RC", name: "Yig'ma temir-beton va beton konstruksiyalar", kLabor: 0.8, kMachine: 0.8 },
  { code: "D_WOOD", name: "Yig'ma yog'och konstruksiyalar", kLabor: 0.8, kMachine: 0.8 },
  { code: "D_SAN", name: "Ichki santexnika qurilmalari (suv, kanalizatsiya, isitish, ventilyatsiya)", kLabor: 0.4, kMachine: 0.4 },
  { code: "D_NET", name: "Tashqi suv, kanalizatsiya, issiqlik tarmoqlari", kLabor: 0.6, kMachine: 0.6 },
  {
    code: "D_METAL", name: "Metall konstruksiyalar (SRN 4.02.09 dan tashqari)", kLabor: 0.6, kMachine: 0.7,
    note: "Hujjatda mashinalar resurs kodi bo'yicha 0,7 yoki 0 (payvandlash/kesish resurslari alohida qo'shiladi) — bu yerda o'rtacha 0,7",
  },
];

/** II bo'lim 1.10-band: ta'mirlash normalarida yo'q ish — qurilish SRN normasi koeffitsiyent bilan. */
export const REPAIR_NEW_NORM = { code: "R110", name: "Ta'mirlashda qurilish SRN normasi (II bo'lim 1.10-b.)", kLabor: 1.15, kMachine: 1.25 };

/** Turar-joy-fuqarolik obyektlarida "noInterior" koeffitsiyentlari qo'llanmaydigan bo'limlar */
export const INTERIOR_SECTIONS = new Set(["FINISH", "ELECTRIC", "PLUMBING", "HVAC"]);

export const condSetFor = (workType: string): CondSet =>
  workType === "CAPITAL_REPAIR" || workType === "CURRENT_REPAIR" ? "REPAIR" : "NEW";

const byCode = new Map(CONDITIONS.map((c) => [c.code, c]));
export const conditionOf = (code: string | null | undefined) => (code ? byCode.get(code) : undefined);
export const specialOf = (code: string) => SPECIALS.find((s) => s.code === code);
export const demolitionOf = (code: string | null | undefined) => (code ? DEMOLITIONS.find((d) => d.code === code) : undefined);

/** "Е0101-013-02" (ERSN) yoki "01-01-013-02" (SRN) → to'plam raqami (1). Ц (montaj) kodlari → null. */
export function collectionOf(code: string | null | undefined): number | null {
  if (!code) return null;
  const m = code.trim().match(/^[ЕE](\d{2})\d{2}-/) ?? code.trim().match(/^(\d{2})-\d{2}-\d{3}/);
  return m ? Number(m[1]) : null;
}

export const splitCodes = (s: string | null | undefined) => (s ?? "").split(",").map((x) => x.trim()).filter(Boolean);

export interface CondCtx {
  condMain?: string | null;
  condExtra?: string | null;
  /** ish haqi stavkasi ko'paytuvchisi (price-rules.ts, VMQ 583) — koeffitsiyent emas, narx o'zgarishi */
  laborK?: number | null;
}
export interface CondItem {
  section: string;
  normCode?: string | null;
  condOff?: boolean | null;
  demolition?: string | null;
  special?: string | null;
}

export interface ItemCoefs {
  kLabor: number;
  kMachine: number;
  kMaterial: number;
  /** inson o'qiydigan izoh: qaysi koeffitsiyentlar va nega */
  parts: string[];
  /** qo'llanmagan sabab (masalan 46-to'plam) */
  skipped: string[];
}

const r3 = (x: number) => Math.round(x * 1e6) / 1e6;
const kf = (k: number) => String(k).replace(".", ",");

/** Pozitsiya uchun yakuniy koeffitsiyentlar. Sharoit koeffitsiyentlari smeta bo'yicha, qolganlari pozitsiya bo'yicha. */
export function itemCoefs(i: CondItem, ctx: CondCtx | null | undefined): ItemCoefs {
  let kL = 1, kM = 1, kMat = 1;
  const parts: string[] = [];
  const skipped: string[] = [];

  const conds = [conditionOf(ctx?.condMain), ...splitCodes(ctx?.condExtra).map(conditionOf)].filter((c): c is Condition => !!c);
  if (conds.length) {
    if (i.condOff) skipped.push("sharoit koeffitsiyenti bu pozitsiyada o'chirilgan");
    else if (collectionOf(i.normCode) === 46) skipped.push("46-to'plam normalariga sharoit koeffitsiyentlari qo'llanmaydi");
    else
      for (const c of conds) {
        if (c.noInterior && INTERIOR_SECTIONS.has(i.section)) {
          skipped.push(`${c.set === "NEW" ? "3" : "5"}-ilova ${c.ref}-b. ichki pardozlash/santexnika/elektr ishlariga qo'llanmaydi`);
          continue;
        }
        kL *= c.k;
        kM *= c.k;
        parts.push(`${c.set === "NEW" ? "3" : "5"}-ilova ${c.ref}-b. ×${kf(c.k)}`);
      }
  }

  const seen = new Set<string>();
  for (const s of splitCodes(i.special).map(specialOf)) {
    if (!s || seen.has(s.group)) continue;
    seen.add(s.group);
    kL *= s.k;
    kM *= s.k;
    parts.push(`6-ilova ${s.ref}-b. ×${kf(s.k)}`);
  }
  if (splitCodes(i.special).includes(REPAIR_NEW_NORM.code)) {
    kL *= REPAIR_NEW_NORM.kLabor;
    kM *= REPAIR_NEW_NORM.kMachine;
    parts.push(`1.10-b. mehnat ×${kf(REPAIR_NEW_NORM.kLabor)}, mashina ×${kf(REPAIR_NEW_NORM.kMachine)}`);
  }

  const d = demolitionOf(i.demolition);
  if (d) {
    kL *= d.kLabor;
    kM *= d.kMachine;
    kMat = 0;
    parts.push(`demontaj 4.4-b.: mehnat ×${kf(d.kLabor)}, mashina ×${kf(d.kMachine)}, materiallarsiz`);
  }
  return { kLabor: r3(kL), kMachine: r3(kM), kMaterial: kMat, parts, skipped };
}

/** Smeta darajasidagi tanlovni tekshiradi: bitta asosiy + faqat "combinable" qo'shimchalar, to'plam mos. */
export function validateConditions(set: CondSet, main: string, extra: string[]): string | null {
  const m = main ? conditionOf(main) : undefined;
  if (main && !m) return "Noma'lum koeffitsiyent";
  if (m && m.set !== set) return "Koeffitsiyent ish turiga mos emas (qurilish — 3-ilova, ta'mirlash — 5-ilova)";
  if (m?.combinable) return "Bu band qo'shimcha sifatida tanlanadi";
  for (const x of extra) {
    const c = conditionOf(x);
    if (!c || !c.combinable || c.set !== set) return "Qo'shimcha sifatida faqat elektr liniyasi zonasi va yerosti bandlari tanlanadi";
  }
  return null;
}
