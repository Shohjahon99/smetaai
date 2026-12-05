/**
 * DEMO me'yoriy baza — yiriklashtirilgan narxlar (so'm, 2026-Q4, Toshkent shahri darajasi).
 *
 * ⚠️ Bu raqamlar TAXMINIY va faqat platformani sinash uchun. Rasmiy elementli resurs-smeta
 * me'yorlari (ERSN) va Qurilish vazirligining joriy narxlari olingach, shu jadval
 * import skripti orqali almashtiriladi (TZ, 3-bo'lim).
 */

export const PRICE_DATE = "2026-Q4 (DEMO)";

export const SECTIONS: { code: string; name: string }[] = [
  { code: "DEMOLITION", name: "Demontaj va tayyorlov ishlari" },
  { code: "EARTH", name: "Yer ishlari" },
  { code: "FOUNDATION", name: "Poydevor" },
  { code: "FRAME", name: "Temir-beton karkas va yopmalar" },
  { code: "WALLS", name: "Devorlar va to'siqlar" },
  { code: "ROOF", name: "Tom" },
  { code: "OPENINGS", name: "Eshik va derazalar" },
  { code: "FLOORS", name: "Pollar" },
  { code: "FINISH", name: "Ichki pardozlash" },
  { code: "FACADE", name: "Fasad ishlari" },
  { code: "ELECTRIC", name: "Elektr ta'minoti" },
  { code: "PLUMBING", name: "Suv ta'minoti va kanalizatsiya" },
  { code: "HVAC", name: "Isitish va ventilyatsiya" },
  { code: "SITE", name: "Obodonlashtirish" },
  { code: "OTHER", name: "Boshqa ishlar" },
];

export const sectionName = (code: string) =>
  SECTIONS.find((s) => s.code === code)?.name ?? code;

export const REGIONS: { code: string; name: string; coef: number }[] = [
  { code: "TSH", name: "Toshkent shahri", coef: 1.0 },
  { code: "TSV", name: "Toshkent viloyati", coef: 0.97 },
  { code: "AND", name: "Andijon viloyati", coef: 0.93 },
  { code: "BUX", name: "Buxoro viloyati", coef: 0.94 },
  { code: "FAR", name: "Farg'ona viloyati", coef: 0.93 },
  { code: "JIZ", name: "Jizzax viloyati", coef: 0.94 },
  { code: "XOR", name: "Xorazm viloyati", coef: 0.96 },
  { code: "NAM", name: "Namangan viloyati", coef: 0.93 },
  { code: "NAV", name: "Navoiy viloyati", coef: 0.96 },
  { code: "QAS", name: "Qashqadaryo viloyati", coef: 0.95 },
  { code: "QQR", name: "Qoraqalpog'iston Respublikasi", coef: 0.99 },
  { code: "SAM", name: "Samarqand viloyati", coef: 0.94 },
  { code: "SIR", name: "Sirdaryo viloyati", coef: 0.94 },
  { code: "SUR", name: "Surxondaryo viloyati", coef: 0.97 },
];

export const OBJECT_TYPES = [
  { code: "RESIDENTIAL", name: "Turar-joy binosi" },
  { code: "SOCIAL", name: "Ijtimoiy obyekt (maktab, bog'cha, poliklinika)" },
  { code: "COMMERCIAL", name: "Ma'muriy / savdo binosi" },
  { code: "INDUSTRIAL", name: "Sanoat / ombor binosi" },
  { code: "SITE", name: "Obodonlashtirish / tashqi tarmoqlar" },
];

export const WORK_TYPES = [
  { code: "NEW", name: "Yangi qurilish" },
  { code: "RECONSTRUCTION", name: "Rekonstruksiya" },
  { code: "CAPITAL_REPAIR", name: "Kapital ta'mirlash" },
  { code: "CURRENT_REPAIR", name: "Joriy ta'mirlash" },
];

export const labelOf = (list: { code: string; name: string }[], code: string) =>
  list.find((x) => x.code === code)?.name ?? code;

/** Ustamalar (transport, pudratchi, sug'urta, QQS) — calc.ts dagi DEFAULT_RATES da. */

type N = [code: string, section: string, name: string, unit: string, labor: number, machine: number, material: number, keywords: string];

const N_: N[] = [
  // Demontaj
  ["D-01", "DEMOLITION", "Eski pol qoplamasini buzish", "m²", 18000, 2000, 0, "demontaj pol buzish"],
  ["D-02", "DEMOLITION", "Eski suvoqni tozalash", "m²", 22000, 1500, 0, "suvoq tozalash demontaj"],
  ["D-03", "DEMOLITION", "G'isht devorni buzish", "m³", 160000, 45000, 0, "devor buzish demontaj"],
  ["D-04", "DEMOLITION", "Eski eshik/derazani yechish", "dona", 45000, 0, 0, "deraza eshik demontaj"],
  ["D-05", "DEMOLITION", "Qurilish chiqindisini olib chiqish", "t", 25000, 85000, 0, "chiqindi musor tashish"],
  // Yer ishlari
  ["E-01", "EARTH", "Gruntni ekskavatorda qazish (avtosamosvalga yuklab)", "m³", 6000, 38000, 0, "qazish kotlovan ekskavator transheya"],
  ["E-02", "EARTH", "Gruntni qo'lda qazish", "m³", 95000, 0, 0, "qo'lda qazish"],
  ["E-03", "EARTH", "Gruntni qayta ko'mish va zichlash", "m³", 14000, 22000, 3000, "ko'mish zichlash obratnaya zasypka"],
  ["E-04", "EARTH", "Gruntni 10 km gacha tashish", "m³", 0, 42000, 0, "grunt tashish samosval"],
  ["E-05", "EARTH", "Shag'al-qum tayyorlov qatlami", "m³", 45000, 18000, 210000, "shag'al qum tayyorlov podushka"],
  // Poydevor
  ["F-01", "FOUNDATION", "Beton tayyorlov qatlami B7.5", "m³", 110000, 25000, 780000, "beton tayyorlov podgotovka"],
  ["F-02", "FOUNDATION", "Monolit temir-beton lentali poydevor B20", "m³", 320000, 65000, 1850000, "lentali poydevor monolit"],
  ["F-03", "FOUNDATION", "Monolit temir-beton plitali poydevor B25", "m³", 290000, 70000, 1950000, "plita poydevor"],
  ["F-04", "FOUNDATION", "Poydevor bloklarini (FBS) montaj qilish", "m³", 120000, 95000, 1150000, "fbs blok poydevor"],
  ["F-05", "FOUNDATION", "Bitumli vertikal gidroizolyatsiya", "m²", 28000, 2000, 45000, "gidroizolyatsiya bitum"],
  // Karkas
  ["K-01", "FRAME", "Monolit temir-beton ustunlar B25", "m³", 520000, 85000, 2150000, "ustun kolonna monolit"],
  ["K-02", "FRAME", "Monolit temir-beton yopma plitasi B25", "m³", 380000, 80000, 2050000, "yopma plita perekrytiye monolit"],
  ["K-03", "FRAME", "Monolit temir-beton to'sinlar va belbog'lar (antiseysmik)", "m³", 480000, 80000, 2100000, "to'sin belbog' antiseysmik rigel"],
  ["K-04", "FRAME", "Yig'ma temir-beton yopma plitalari montaji", "m²", 35000, 48000, 420000, "plita pk yig'ma yopma"],
  ["K-05", "FRAME", "Monolit zinapoya", "m³", 620000, 70000, 2150000, "zina zinapoya lestnitsa"],
  // Devorlar
  ["W-01", "WALLS", "Pishiq g'ishtdan tashqi devor terish", "m³", 230000, 22000, 1150000, "g'isht devor terish kirpich"],
  ["W-02", "WALLS", "Gazoblokdan devor terish", "m³", 170000, 15000, 820000, "gazoblok gazobeton devor"],
  ["W-03", "WALLS", "G'ishtdan ichki to'siq devor (12 sm)", "m²", 48000, 3000, 165000, "to'siq peregorodka ichki devor"],
  ["W-04", "WALLS", "Gipsokarton to'siq (metall karkasda, 2 qatlam)", "m²", 65000, 0, 185000, "gipsokarton gkl peregorodka"],
  // Tom
  ["R-01", "ROOF", "Yog'och tom sinchi (stropila)", "m²", 55000, 8000, 165000, "stropila yog'och tom sinch"],
  ["R-02", "ROOF", "Metallocherepitsa / profnastil tom qoplamasi", "m²", 38000, 4000, 135000, "metallocherepitsa profnastil tom qoplama"],
  ["R-03", "ROOF", "Tekis tom: issiqlik izolyatsiyasi va rulonli qoplama", "m²", 52000, 6000, 210000, "tekis tom rulon bikrost izolyatsiya"],
  ["R-04", "ROOF", "Suv quvurlari va tarnovlar", "m.p.", 30000, 2000, 75000, "tarnov vodostok"],
  // Eshik-derazalar
  ["O-01", "OPENINGS", "Plastik (PVX) deraza bloklari o'rnatish", "m²", 65000, 0, 950000, "deraza plastik pvx okno"],
  ["O-02", "OPENINGS", "Alyumin vitraj o'rnatish", "m²", 80000, 5000, 1450000, "vitraj alyumin"],
  ["O-03", "OPENINGS", "Ichki yog'och/MDF eshik bloki", "dona", 180000, 0, 1600000, "ichki eshik mdf"],
  ["O-04", "OPENINGS", "Metall kirish eshigi", "dona", 250000, 0, 3800000, "metall eshik kirish"],
  ["O-05", "OPENINGS", "Deraza tokchasi (podokonnik) va otkoslar", "m.p.", 55000, 0, 120000, "podokonnik otkos tokcha"],
  // Pollar
  ["P-01", "FLOORS", "Sement-qum styajka 50 mm", "m²", 32000, 4000, 68000, "styajka sement pol"],
  ["P-02", "FLOORS", "Keramik plitka / keramogranit pol", "m²", 75000, 0, 210000, "kafel keramogranit pol plitka"],
  ["P-03", "FLOORS", "Laminat pol (podloshka bilan)", "m²", 35000, 0, 165000, "laminat pol"],
  ["P-04", "FLOORS", "Linoleum pol", "m²", 25000, 0, 95000, "linoleum"],
  // Ichki pardozlash
  ["I-01", "FINISH", "Devorlarni sement-qum qorishmasida suvoqlash", "m²", 42000, 3000, 38000, "suvoq shtukaturka devor"],
  ["I-02", "FINISH", "Devorlarni shpaklyovka qilish", "m²", 28000, 0, 22000, "shpaklyovka shpatlyovka"],
  ["I-03", "FINISH", "Suv emulsiyali bo'yoq bilan 2 marta bo'yash", "m²", 18000, 0, 22000, "bo'yash kraska emulsiya"],
  ["I-04", "FINISH", "Devorga keramik plitka qoplash", "m²", 85000, 0, 175000, "kafel devor plitka"],
  ["I-05", "FINISH", "Gipsokarton osma ship (karkas bilan)", "m²", 60000, 0, 140000, "osma ship potolok gipsokarton"],
  ["I-06", "FINISH", "Shiftni shpaklyovka va bo'yash", "m²", 38000, 0, 35000, "ship potolok bo'yash"],
  // Fasad
  ["A-01", "FACADE", "Fasadni issiqlik izolyatsiyasi (mineral paxta 100 mm) va dekorativ suvoq", "m²", 95000, 12000, 310000, "fasad izolyatsiya uteplenie"],
  ["A-02", "FACADE", "Fasadni bo'yash", "m²", 25000, 6000, 32000, "fasad bo'yash"],
  ["A-03", "FACADE", "Ventilyatsiyalanadigan fasad (kompozit panel)", "m²", 120000, 15000, 620000, "ventfasad kompozit alyukobond"],
  ["A-04", "FACADE", "Havozalar (lesa) o'rnatish va yechish", "m²", 18000, 8000, 6000, "lesa havoza"],
  // Elektr
  ["L-01", "ELECTRIC", "Ichki elektr tarmog'i (kabel, rozetka, viklyuchatel) — bino maydoniga", "m²", 45000, 0, 85000, "elektr provodka kabel rozetka"],
  ["L-02", "ELECTRIC", "Yoritish chiroqlari o'rnatish", "dona", 35000, 0, 180000, "chiroq svetilnik yoritish"],
  ["L-03", "ELECTRIC", "Elektr taqsimlash shchiti", "dona", 350000, 0, 2600000, "shchit avtomat taqsimlash"],
  // Suv-kanalizatsiya
  ["S-01", "PLUMBING", "Ichki suv ta'minoti va kanalizatsiya tarmog'i — bino maydoniga", "m²", 38000, 0, 72000, "suv kanalizatsiya quvur vodoprovod"],
  ["S-02", "PLUMBING", "Sanitariya-texnik asboblar (unitaz, rakovina, dush)", "komplekt", 250000, 0, 2400000, "santexnika unitaz rakovina"],
  ["S-03", "PLUMBING", "Tashqi suv/kanalizatsiya tarmog'i", "m.p.", 85000, 45000, 220000, "tashqi tarmoq quvur"],
  // Isitish
  ["H-01", "HVAC", "Isitish tizimi (quvurlar, radiatorlar) — bino maydoniga", "m²", 42000, 0, 135000, "isitish radiator otopleniye"],
  ["H-02", "HVAC", "Gaz qozon (kotyol) o'rnatish", "dona", 900000, 0, 9500000, "kotyol qozon"],
  ["H-03", "HVAC", "Konditsioner (split tizim) o'rnatish", "dona", 450000, 0, 5200000, "konditsioner split"],
  ["H-04", "HVAC", "Ventilyatsiya tizimi — bino maydoniga", "m²", 25000, 3000, 70000, "ventilyatsiya"],
  // Obodonlashtirish
  ["T-01", "SITE", "Asfalt-beton qoplama (5 sm, asos bilan)", "m²", 22000, 38000, 145000, "asfalt yo'l"],
  ["T-02", "SITE", "Trotuar plitkasi yotqizish (bordyur bilan)", "m²", 45000, 8000, 135000, "trotuar brusçatka plitka bordyur"],
  ["T-03", "SITE", "Ko'kalamzorlashtirish (gazon, daraxt)", "m²", 15000, 5000, 35000, "ko'kalamzor gazon daraxt"],
  ["T-04", "SITE", "Metall panjara to'siq", "m.p.", 65000, 10000, 380000, "panjara ograda to'siq"],
];

export const NORMS = N_.map(([code, section, name, unit, laborUnit, machineUnit, materialUnit, keywords]) => ({
  code, section, name, unit, laborUnit, machineUnit, materialUnit, keywords, priceDate: PRICE_DATE,
}));
