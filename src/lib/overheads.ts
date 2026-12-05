/**
 * Cp — vaqtinchalik bino/inshootlar va qishki qo'shimcha xarajatlar (ShNK 4.01.16-09 formulasidagi Cp).
 * Toza modul (client ham ishlatadi). Ikkalasi ham to'g'ridan-to'g'ri qurilish-montaj xarajatlaridan (uskunasiz) foizda.
 *
 *  - ShNK 4.09.06 (1-ilova) — vaqtinchalik bino va inshootlar, qurilish turi bo'yicha %;
 *    ta'mirlash uchun qo'shimcha to'plam (31.05.2007 №54) — turar-joy va fuqarolik obyektlari kapital ta'miri;
 *    ishlab chiqarish binolarini kap. ta'mirlash va ishlab turgan korxonalarni rekonstruksiya — asosiy % × 0,8.
 *    Joriy ta'mirlashda hisoblanmaydi.
 *  - ShNK 4.07.01-19 — qishki qo'shimcha xarajatlar: 3-jadval (qurilish turlari), 7-jadval (ta'mirlash),
 *    harorat zonasi (I/II) va 1-ilova hudud koeffitsiyenti. Me'yor yillik o'rtacha — ish mavsumidan qat'i nazar.
 *    Qurilish 1 yildan qisqa bo'lsa: K = qurilishga to'g'ri kelgan qish kunlari / hududning qish davri kunlari.
 */

export type CpSet = "NEW" | "REPAIR";

export interface TempType { code: string; set: CpSet; name: string; pct: number; ref: string }
export interface WinterType {
  code: string;
  set: CpSet;
  name: string;
  z1: number;
  z2: number;
  ref: string;
  /** loyihada tashqi tarmoq va obodonlashtirish ham bo'lsa (3-jadval VIII.1 izohi) */
  netMult?: number;
}
export interface WinterRegion { code: string; name: string; zone: 1 | 2 | 0; start: string; end: string; coef: number }

export const TEMP_TYPES: TempType[] = [
  // ShNK 4.09.06, 1-ilova
  { code: "T_RES", set: "NEW", name: "Turar-joy uylari", pct: 1.1, ref: "ShNK 4.09.06 1-ilova" },
  { code: "T_MICRO", set: "NEW", name: "Mikrorayon (tarmoqlari bilan)", pct: 1.2, ref: "ShNK 4.09.06 1-ilova" },
  { code: "T_PUBLIC", set: "NEW", name: "Maktab, bog'cha, litsey, do'kon, ma'muriy bino, teatr, tibbiyot/ta'lim muassasalari", pct: 1.8, ref: "ShNK 4.09.06 1-ilova" },
  { code: "T_COMMUNAL", set: "NEW", name: "Kommunal xizmat ko'rsatish obyektlari", pct: 1.6, ref: "ShNK 4.09.06 1-ilova" },
  { code: "T_SANATORIUM", set: "NEW", name: "Sanatoriy, dam olish uylari", pct: 2.3, ref: "ShNK 4.09.06 1-ilova" },
  { code: "T_CITY_NET", set: "NEW", name: "Shahar tashqi tarmoqlari (suv, kanalizatsiya, issiqlik, gaz)", pct: 1.5, ref: "ShNK 4.09.06 1-ilova" },
  { code: "T_LANDSCAPE", set: "NEW", name: "Shahar obodonlashtirish (ko'chalar, ko'kalamzorlashtirish)", pct: 1.5, ref: "ShNK 4.09.06 1-ilova" },
  { code: "T_WATER_COMPLEX", set: "NEW", name: "Shahar suv ta'minoti va kanalizatsiya majmualari", pct: 2.4, ref: "ShNK 4.09.06 1-ilova" },
  { code: "T_RURAL", set: "NEW", name: "Qishloq xo'jaligi qurilishi (qishloq uy-joy va fuqarolik qurilishi bilan)", pct: 3.1, ref: "ShNK 4.09.06 1-ilova" },
  { code: "T_IND_LIGHT", set: "NEW", name: "Yengil sanoat", pct: 2.2, ref: "ShNK 4.09.06 1-ilova" },
  { code: "T_IND_FOOD", set: "NEW", name: "Oziq-ovqat sanoati", pct: 3.0, ref: "ShNK 4.09.06 1-ilova" },
  { code: "T_IND_BUILDMAT", set: "NEW", name: "Qurilish materiallari sanoati", pct: 2.4, ref: "ShNK 4.09.06 1-ilova" },
  { code: "T_IND_MACHINE", set: "NEW", name: "Mashinasozlik", pct: 2.8, ref: "ShNK 4.09.06 1-ilova" },
  { code: "T_IND_CHEM", set: "NEW", name: "Kimyo sanoati", pct: 3.3, ref: "ShNK 4.09.06 1-ilova" },
  { code: "T_SUPPLY", set: "NEW", name: "Ta'minot korxonalari (omborlar)", pct: 2.6, ref: "ShNK 4.09.06 1-ilova" },
  { code: "T_IND_OTHER", set: "NEW", name: "Boshqa sanoat tarmoqlari", pct: 2.7, ref: "ShNK 4.09.06 1-ilova" },
  { code: "T_BOILER", set: "NEW", name: "Mustaqil qozonxonalar", pct: 3.2, ref: "ShNK 4.09.06 1-ilova" },
  { code: "T_EL_LOW", set: "NEW", name: "0,4–35 kV havo liniyalari va podstansiyalar, tashqi yoritish", pct: 2.5, ref: "ShNK 4.09.06 1-ilova" },
  { code: "T_TREATMENT", set: "NEW", name: "Tozalash inshootlari", pct: 3.8, ref: "ShNK 4.09.06 1-ilova" },
  { code: "T_WATER_MGMT", set: "NEW", name: "Suv xo'jaligi qurilishi", pct: 4.6, ref: "ShNK 4.09.06 1-ilova" },
  // ShNK 4.09.06 ta'mirlash uchun qo'shimcha to'plam
  { code: "R_HOUSING", set: "REPAIR", name: "Turar-joy binosini kompleks kapital ta'mirlash", pct: 0.9, ref: "ShNK 4.09.06 ta'mirlash to'plami" },
  { code: "R_PUBLIC", set: "REPAIR", name: "Jamoat binosini kompleks kapital ta'mirlash", pct: 1.2, ref: "ShNK 4.09.06 ta'mirlash to'plami" },
  { code: "R_COMMUNAL", set: "REPAIR", name: "Kommunal obyektni kompleks kapital ta'mirlash", pct: 1.2, ref: "ShNK 4.09.06 ta'mirlash to'plami" },
  { code: "R_FACADE", set: "REPAIR", name: "Tanlab ta'mirlash: fasadlar", pct: 0.3, ref: "ShNK 4.09.06 ta'mirlash to'plami" },
  { code: "R_ROOF", set: "REPAIR", name: "Tanlab ta'mirlash: tomlar", pct: 0.4, ref: "ShNK 4.09.06 ta'mirlash to'plami" },
  { code: "R_FINISH", set: "REPAIR", name: "Tanlab ta'mirlash: ichki pardozlash", pct: 0.25, ref: "ShNK 4.09.06 ta'mirlash to'plami" },
  { code: "R_SANIT", set: "REPAIR", name: "Tanlab ta'mirlash: ichki santexnika", pct: 0.3, ref: "ShNK 4.09.06 ta'mirlash to'plami" },
  { code: "R_NET", set: "REPAIR", name: "Tashqi tarmoqlar (suv, kanalizatsiya, issiqlik, gaz)", pct: 1.1, ref: "ShNK 4.09.06 ta'mirlash to'plami" },
  { code: "R_ELNET", set: "REPAIR", name: "Tashqi elektr tarmoqlari", pct: 1.0, ref: "ShNK 4.09.06 ta'mirlash to'plami" },
  { code: "R_ROAD", set: "REPAIR", name: "Shahar yo'llari", pct: 1.4, ref: "ShNK 4.09.06 ta'mirlash to'plami" },
  { code: "R_LANDSCAPE", set: "REPAIR", name: "Obodonlashtirish", pct: 0.9, ref: "ShNK 4.09.06 ta'mirlash to'plami" },
  { code: "R_BRIDGE", set: "REPAIR", name: "Ko'priklar, qirg'oq inshootlari", pct: 1.9, ref: "ShNK 4.09.06 ta'mirlash to'plami" },
];

export const WINTER_TYPES: WinterType[] = [
  // ShNK 4.07.01-19, 3-jadval (VIII.1 — uy-joy va jamoat binolari qurilish turidan qat'i nazar)
  { code: "W_PANEL", set: "NEW", name: "Yirik panelli turar-joy", z1: 0.3, z2: 0.5, ref: "ShNK 4.07.01-19 3-jadval VIII.1a", netMult: 2 },
  { code: "W_BRICK", set: "NEW", name: "G'isht va blokli turar-joy", z1: 0.4, z2: 0.7, ref: "ShNK 4.07.01-19 3-jadval VIII.1b", netMult: 1.7 },
  { code: "W_WOOD", set: "NEW", name: "Yog'och turar-joy", z1: 0.4, z2: 0.8, ref: "ShNK 4.07.01-19 3-jadval VIII.1v", netMult: 2 },
  { code: "W_PUBLIC", set: "NEW", name: "Jamoat binolari (litsey, maktab, bog'cha, kasalxona) va kommunal", z1: 0.5, z2: 1, ref: "ShNK 4.07.01-19 3-jadval VIII.1g" },
  { code: "W_IND_LIGHT", set: "NEW", name: "Yengil sanoat", z1: 0.7, z2: 1.3, ref: "ShNK 4.07.01-19 3-jadval" },
  { code: "W_IND_FOOD", set: "NEW", name: "Oziq-ovqat sanoati", z1: 0.8, z2: 1.3, ref: "ShNK 4.07.01-19 3-jadval" },
  { code: "W_AGRO_PROC", set: "NEW", name: "Sut, qand, konserva; go'sht va qishloq xo'jaligi mahsulotlarini birlamchi qayta ishlash", z1: 0.6, z2: 1, ref: "ShNK 4.07.01-19 3-jadval" },
  { code: "W_AGRO", set: "NEW", name: "Qishloq xo'jaligi qurilishi", z1: 0.5, z2: 1.2, ref: "ShNK 4.07.01-19 3-jadval" },
  { code: "W_WAREHOUSE", set: "NEW", name: "Omborlar", z1: 0.6, z2: 1.3, ref: "ShNK 4.07.01-19 3-jadval" },
  { code: "W_HEATNET", set: "NEW", name: "Issiqlik tarmoqlari", z1: 0.5, z2: 1.1, ref: "ShNK 4.07.01-19 3-jadval" },
  { code: "W_PIPE", set: "NEW", name: "Tashqi suv va gaz quvurlari (yumshoq grunt)", z1: 0.5, z2: 1.3, ref: "ShNK 4.07.01-19 3-jadval" },
  { code: "W_SEWER", set: "NEW", name: "Tashqi kanalizatsiya (yumshoq grunt)", z1: 0.8, z2: 1.4, ref: "ShNK 4.07.01-19 3-jadval" },
  { code: "W_EL_LOW", set: "NEW", name: "0,4–10 kV elektr liniyalari", z1: 0.4, z2: 1, ref: "ShNK 4.07.01-19 3-jadval" },
  { code: "W_EL_HIGH", set: "NEW", name: "35 kV va undan yuqori elektr liniyalari", z1: 0.3, z2: 0.6, ref: "ShNK 4.07.01-19 3-jadval" },
  { code: "W_IRRIGATION", set: "NEW", name: "Irrigatsiya inshootlari", z1: 1.2, z2: 2.3, ref: "ShNK 4.07.01-19 3-jadval" },
  // ShNK 4.07.01-19, 7-jadval — ta'mirlash-qurilish ishlari (uy-joy va jamoat binolari rekonstruksiyasi ham — 10-band)
  { code: "RW_BRICK", set: "REPAIR", name: "Binoni to'liq kap. ta'mirlash: g'isht devorli turar-joy", z1: 0.43, z2: 0.75, ref: "ShNK 4.07.01-19 7-jadval 1.1" },
  { code: "RW_PANEL", set: "REPAIR", name: "Binoni to'liq kap. ta'mirlash: blok-hajmli va yirik panelli turar-joy", z1: 0.4, z2: 0.66, ref: "ShNK 4.07.01-19 7-jadval 1.2" },
  { code: "RW_WOOD", set: "REPAIR", name: "Binoni to'liq kap. ta'mirlash: yog'och va aralash turar-joy", z1: 0.5, z2: 1.01, ref: "ShNK 4.07.01-19 7-jadval 1.3" },
  { code: "RW_PUBLIC", set: "REPAIR", name: "Binoni to'liq kap. ta'mirlash: jamoat binolari (maktab, bog'cha, kasalxona...)", z1: 0.47, z2: 0.94, ref: "ShNK 4.07.01-19 7-jadval 1.4" },
  { code: "RW_IND", set: "REPAIR", name: "Binoni to'liq kap. ta'mirlash: ishlab chiqarish, uy-joy-kommunal xizmat binolari", z1: 0.65, z2: 1.21, ref: "ShNK 4.07.01-19 7-jadval 1.5" },
  { code: "RW_ROOF_PIECE", set: "REPAIR", name: "Element: donali materialli tomlar", z1: 0.27, z2: 0.55, ref: "ShNK 4.07.01-19 7-jadval 2.1" },
  { code: "RW_ROOF_ROLL", set: "REPAIR", name: "Element: o'ramli materialli tomlar", z1: 0.89, z2: 1.72, ref: "ShNK 4.07.01-19 7-jadval 2.2" },
  { code: "RW_FACADE", set: "REPAIR", name: "Element: fasadlar", z1: 0.41, z2: 0.78, ref: "ShNK 4.07.01-19 7-jadval 2.3" },
  { code: "RW_SANIT", set: "REPAIR", name: "Element: ichki sanitar-texnik qurilmalar", z1: 0.18, z2: 0.3, ref: "ShNK 4.07.01-19 7-jadval 2.4" },
  { code: "RW_FINISH", set: "REPAIR", name: "Element: ichki xonalarni pardozlash", z1: 0.18, z2: 0.35, ref: "ShNK 4.07.01-19 7-jadval 2.5" },
  { code: "RW_GAS", set: "REPAIR", name: "Tashqi: gaz ta'minoti va gaz quvurlari", z1: 0.35, z2: 0.91, ref: "ShNK 4.07.01-19 7-jadval 3.1" },
  { code: "RW_SEWER", set: "REPAIR", name: "Tashqi: kanalizatsiya", z1: 0.56, z2: 0.98, ref: "ShNK 4.07.01-19 7-jadval 3.2" },
  { code: "RW_HEAT", set: "REPAIR", name: "Tashqi: issiqlik tarmoqlari", z1: 0.35, z2: 0.77, ref: "ShNK 4.07.01-19 7-jadval 3.3" },
  { code: "RW_ASPHALT", set: "REPAIR", name: "Obodonlashtirish: asfalt qoplamali yo'llar", z1: 0.5, z2: 0.75, ref: "ShNK 4.07.01-19 7-jadval 4.1" },
  { code: "RW_GRAVEL", set: "REPAIR", name: "Obodonlashtirish: shag'al/sheben qoplamali yo'llar", z1: 0.2, z2: 0.35, ref: "ShNK 4.07.01-19 7-jadval 4.2" },
  { code: "RW_GREEN", set: "REPAIR", name: "Obodonlashtirish: ko'kalamzorlashtirish", z1: 0.35, z2: 0.9, ref: "ShNK 4.07.01-19 7-jadval 4.7" },
];

/** ShNK 4.07.01-19, 1-ilova. zone 0 — qishki xarajat yo'q. Sana "kun.oy". */
export const WINTER_REGIONS: WinterRegion[] = [
  { code: "QQR", name: "Qoraqalpog'iston Respublikasi", zone: 2, start: "1.12", end: "10.3", coef: 0.8 },
  { code: "AND", name: "Andijon viloyati", zone: 1, start: "20.12", end: "20.2", coef: 0.8 },
  { code: "BUX", name: "Buxoro viloyati", zone: 1, start: "5.1", end: "31.1", coef: 0.3 },
  { code: "JIZ", name: "Jizzax viloyati", zone: 1, start: "25.12", end: "5.2", coef: 0.5 },
  { code: "QAS", name: "Qashqadaryo viloyati", zone: 1, start: "5.1", end: "31.1", coef: 0.3 },
  { code: "NAV_N", name: "Navoiy viloyati — 41° parallel shimoli", zone: 2, start: "10.12", end: "5.3", coef: 0.7 },
  { code: "NAV", name: "Navoiy viloyati — qolgan qismi", zone: 1, start: "5.1", end: "31.1", coef: 0.3 },
  { code: "NAM", name: "Namangan viloyati", zone: 1, start: "20.12", end: "20.2", coef: 0.8 },
  { code: "SAM", name: "Samarqand viloyati", zone: 1, start: "25.12", end: "1.2", coef: 0.4 },
  { code: "SIR", name: "Sirdaryo viloyati", zone: 1, start: "25.12", end: "5.2", coef: 0.5 },
  { code: "TSV", name: "Toshkent viloyati", zone: 1, start: "25.12", end: "20.2", coef: 0.7 },
  { code: "TSH", name: "Toshkent shahri", zone: 1, start: "25.12", end: "20.2", coef: 0.7 },
  { code: "FAR", name: "Farg'ona viloyati", zone: 1, start: "25.12", end: "15.2", coef: 0.6 },
  { code: "XOR", name: "Xorazm viloyati", zone: 2, start: "5.12", end: "28.2", coef: 0.7 },
  { code: "SUR", name: "Surxondaryo viloyati", zone: 0, start: "", end: "", coef: 0 },
];

export const tempTypeOf = (code?: string | null) => TEMP_TYPES.find((t) => t.code === code);
export const winterTypeOf = (code?: string | null) => WINTER_TYPES.find((t) => t.code === code);
export const winterRegionOf = (code?: string | null) => WINTER_REGIONS.find((r) => r.code === code);

const r3 = (v: number) => Math.round(v * 1000) / 1000;
export const fmtP = (v: number) => String(r3(v)).replace(".", ",");

export const cpSetFor = (workType: string): CpSet => (workType === "NEW" ? "NEW" : "REPAIR");

export interface ProjectInfo { objectType: string; workType: string; region: string }

/** Ishlab chiqarish binolarini ta'mirlash / ishlab turgan korxona rekonstruksiyasi: asosiy jadval × 0,8 */
const industrialRepair = (p: ProjectInfo) => p.objectType === "INDUSTRIAL" && p.workType !== "NEW";

/** Obyekt va ish turidan avtomatik tavsiya ("" — hisoblanmaydi) */
export function defaultTempType(p: ProjectInfo): string {
  if (p.workType === "CURRENT_REPAIR") return "";
  if (p.workType === "CAPITAL_REPAIR") {
    return ({ RESIDENTIAL: "R_HOUSING", SOCIAL: "R_PUBLIC", COMMERCIAL: "R_PUBLIC", SITE: "R_NET", INDUSTRIAL: "T_IND_OTHER" } as Record<string, string>)[p.objectType] ?? "";
  }
  return ({ RESIDENTIAL: "T_RES", SOCIAL: "T_PUBLIC", COMMERCIAL: "T_PUBLIC", SITE: "T_CITY_NET", INDUSTRIAL: "T_IND_OTHER" } as Record<string, string>)[p.objectType] ?? "";
}

export function defaultWinterType(p: ProjectInfo): string {
  if (p.objectType === "INDUSTRIAL") return "W_WAREHOUSE"; // repair → ×0,8 (11-band)
  if (p.workType === "NEW") {
    return ({ RESIDENTIAL: "W_BRICK", SOCIAL: "W_PUBLIC", COMMERCIAL: "W_PUBLIC", SITE: "W_PIPE" } as Record<string, string>)[p.objectType] ?? "";
  }
  // rekonstruksiya va ta'mirlash — 7-jadval (10-band)
  return ({ RESIDENTIAL: "RW_BRICK", SOCIAL: "RW_PUBLIC", COMMERCIAL: "RW_PUBLIC", SITE: "RW_ASPHALT" } as Record<string, string>)[p.objectType] ?? "";
}

/** Hududning qish davri uzunligi (kun) */
export function winterPeriodDays(reg: WinterRegion): number {
  if (!reg.start) return 0;
  const [sd, sm] = reg.start.split(".").map(Number);
  const [ed, em] = reg.end.split(".").map(Number);
  const y = 2025; // kabisa bo'lmagan yil
  const s = Date.UTC(y, sm - 1, sd);
  const e = Date.UTC(sm > em ? y + 1 : y, em - 1, ed);
  return Math.round((e - s) / 86400000) + 1;
}

/** Qurilish davriga (boshlanish sanasi, oylar) to'g'ri keladigan hudud qish kunlari */
export function winterDaysIn(reg: WinterRegion, startISO: string, months: number): number {
  if (!reg.start || !startISO || !(months > 0)) return 0;
  const start = new Date(startISO + "T00:00:00Z");
  if (Number.isNaN(start.getTime())) return 0;
  const end = new Date(start.getTime() + Math.round(months * 30.4375) * 86400000);
  const [sd, sm] = reg.start.split(".").map(Number);
  const [ed, em] = reg.end.split(".").map(Number);
  let days = 0;
  for (let y = start.getUTCFullYear() - 1; y <= end.getUTCFullYear(); y++) {
    const ws = Date.UTC(y, sm - 1, sd);
    const we = Date.UTC(sm > em ? y + 1 : y, em - 1, ed) + 86400000; // oxirgi kun ham kiradi
    const a = Math.max(ws, start.getTime());
    const b = Math.min(we, end.getTime());
    if (b > a) days += Math.round((b - a) / 86400000);
  }
  return days;
}

/** Smetada saqlanadigan sozlamalar */
export interface CpSettings {
  tempType: string; // "" — hisoblanmaydi, "MANUAL", yoki TEMP_TYPES kodi
  tempManual: number; // MANUAL bo'lsa — qo'lda kiritilgan %
  winterType: string; // "" | "MANUAL" | WINTER_TYPES kodi
  winterManual: number;
  winterNet: boolean;
  winterRegion: string; // "" — loyiha hududi
  winterDays: number | null; // null — yillik me'yor to'liq
}

export interface CpResolved {
  tempPct: number;
  winterPct: number;
  tempText: string; // smeta va Excel uchun asos matni
  winterText: string;
  notes: string[];
}

/** Sozlamalardan samarali foizlarni hisoblash (asos matni bilan) */
export function resolveCp(p: ProjectInfo, s: CpSettings): CpResolved {
  const notes: string[] = [];
  // vaqtinchalik bino
  let tempPct = 0;
  let tempText = "";
  if (s.tempType === "MANUAL") {
    tempPct = Math.max(0, s.tempManual);
    tempText = `qo'lda ${fmtP(tempPct)}%`;
  } else {
    const t = tempTypeOf(s.tempType);
    if (t) {
      const k = t.set === "NEW" && industrialRepair(p) ? 0.8 : 1;
      tempPct = r3(t.pct * k);
      tempText = `${t.ref}: ${t.name} — ${fmtP(t.pct)}%${k !== 1 ? " × 0,8" : ""}`;
      if (p.workType === "CURRENT_REPAIR") notes.push("Joriy ta'mirlashda vaqtinchalik bino xarajatlari odatda hisoblanmaydi (ShNK 4.09.06 ta'mirlash to'plami).");
    }
  }
  // qishki
  let winterPct = 0;
  let winterText = "";
  const reg = winterRegionOf(s.winterRegion || p.region);
  if (s.winterType === "MANUAL") {
    winterPct = Math.max(0, s.winterManual);
    winterText = `qo'lda ${fmtP(winterPct)}%`;
  } else {
    const w = winterTypeOf(s.winterType);
    if (w && reg) {
      if (reg.zone === 0) {
        winterText = `${reg.name}: qishki qo'shimcha xarajatlar yo'q (ShNK 4.07.01-19 1-ilova)`;
      } else {
        const base = reg.zone === 1 ? w.z1 : w.z2;
        const net = s.winterNet && w.netMult ? w.netMult : 1;
        const ind = w.set === "NEW" && industrialRepair(p) ? 0.8 : 1;
        const period = winterPeriodDays(reg);
        const kDays = s.winterDays != null && period > 0 ? Math.min(1, Math.max(0, s.winterDays / period)) : 1;
        winterPct = r3(base * net * ind * reg.coef * kDays);
        winterText =
          `${w.ref}: ${w.name}, ${reg.zone === 1 ? "I" : "II"} zona ${fmtP(base)}%` +
          (net !== 1 ? ` × ${fmtP(net)} (tashqi tarmoq/obodonlashtirish bilan)` : "") +
          (ind !== 1 ? " × 0,8 (ishlab chiqarish obyekti, 11-band)" : "") +
          ` × ${fmtP(reg.coef)} (${reg.name}, 1-ilova)` +
          (kDays !== 1 ? ` × ${fmtP(r3(kDays))} (${s.winterDays} / ${period} qish kuni)` : "") +
          ` = ${fmtP(winterPct)}%`;
      }
    } else if (w && !reg) {
      notes.push("Hudud qish ma'lumoti topilmadi — qishki xarajat hisoblanmadi.");
    }
  }
  return { tempPct, winterPct, tempText, winterText, notes };
}

/** Yangi smeta uchun avtomatik sozlamalar */
export function defaultCpSettings(p: ProjectInfo): CpSettings {
  return {
    tempType: defaultTempType(p),
    tempManual: 0,
    winterType: defaultWinterType(p),
    winterManual: 0,
    winterNet: false,
    winterRegion: "",
    winterDays: null,
  };
}
