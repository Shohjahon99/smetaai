/**
 * "Qanday hujjat yuklash kerak" yo'riqnomasi (yangi loyiha formasi). Toza modul — client ham ishlatadi.
 *
 * ⚠ gain / BASE_ERROR — EKSPERT BAHOSI, o'lchangan qiymat emas. Benchmark (scripts/benchmark.ts) har bir hujjat turi
 * bilan va usiz o'tkazilgach shu yerda aniqlashtiriladi. Foydalanuvchiga "taxminan" deb ko'rsatiladi.
 */

export type DocKind = "DRAWINGS" | "SPEC" | "VOLUMES" | "EXPLICATION" | "NOTE" | "ENGINEERING" | "DEFECT" | "OTHER";

export interface DocGuideItem {
  kind: Exclude<DocKind, "OTHER">;
  title: string;
  /** Hujjatning rasmiy nomi (loyihachi shu nom bilan taniydi) */
  official: string;
  how: string;
  format: string;
  /** smeta xatosi taxminan necha foiz punktga kamayadi */
  gain: number;
  main?: boolean;
  /** faqat ta'mirlash/rekonstruksiya uchun */
  repairOnly?: boolean;
}

/** Hech qanday hujjatsiz (faqat tavsif) smetaning taxminiy xatosi, ± % */
export const BASE_ERROR = 40;
/** Eng yaxshi holatda ham shundan aniq deb ko'rsatilmaydi (smeta baribir mutaxassis tekshiruvini talab qiladi) */
export const MIN_ERROR = 7;

export const DOC_GUIDE: DocGuideItem[] = [
  {
    kind: "DRAWINGS",
    title: "Chizmalar albomi",
    official: "АР, АС, КЖ, ГП — reja, qirqim, fasad varaqlari",
    how: "AutoCAD'da: Plot → «DWG To PDF». Barcha varaqlarni bitta PDF qilib saqlang. Telefonda olingan rasm yoki skaner yomonroq o'qiladi. DWG fayl qabul qilinmaydi.",
    format: "PDF",
    gain: 15,
    main: true,
  },
  {
    kind: "SPEC",
    title: "Spetsifikatsiyalar",
    official: "Спецификация арматуры, металла, заполнения проёмов, оборудования",
    how: "Albom ichida bo'lsa alohida yuklash shart emas. Armatura, metall va eshik-deraza jadvallari hajmning eng aniq manbasi.",
    format: "PDF yoki Excel",
    gain: 8,
  },
  {
    kind: "VOLUMES",
    title: "Ishlar hajmi vedomosti",
    official: "Ведомость объемов работ (ВОР)",
    how: "Loyihachi yoki tender hujjatidagi ishlar ro'yxati va hajmlari. Bor bo'lsa AI hajmni o'lchamaydi, shu ro'yxatdan oladi.",
    format: "Excel (.xlsx)",
    gain: 10,
  },
  {
    kind: "DEFECT",
    title: "Defekt akti",
    official: "Дефектный акт / ведомость дефектов",
    how: "Ta'mirlashda nima buziladi, nima almashtiriladi — shu hujjatdan olinadi. Chizmasiz ta'mirlash smetasining asosi.",
    format: "Excel yoki PDF",
    gain: 15,
    repairOnly: true,
  },
  {
    kind: "EXPLICATION",
    title: "Pol va pardoz eksplikatsiyasi",
    official: "Экспликация полов, ведомость отделки помещений",
    how: "Har bir xonaning pol, devor va shift pardozi. Odatda АР albomi ichida bo'ladi.",
    format: "PDF",
    gain: 3,
  },
  {
    kind: "ENGINEERING",
    title: "Muhandislik tarmoqlari",
    official: "ОВ, ВК, ЭО/ЭМ, СС — isitish, suv, elektr, aloqa",
    how: "Smetaga shu ishlar ham kirsa — har bir bo'lim albomini alohida PDF qilib yuklang.",
    format: "PDF",
    gain: 4,
  },
  {
    kind: "NOTE",
    title: "Tushuntirish xati",
    official: "Пояснительная записка",
    how: "Materiallar, seysmiklik, grunt sharoiti va qurilish tashkiloti haqidagi ma'lumot uchun.",
    format: "PDF",
    gain: 3,
  },
];

export const isRepair = (workType: string) => workType !== "NEW";
export const guideFor = (workType: string) => DOC_GUIDE.filter((d) => !d.repairOnly || isRepair(workType));

export const KIND_LABEL: Record<DocKind, string> = {
  DRAWINGS: "Chizmalar",
  SPEC: "Spetsifikatsiya",
  VOLUMES: "Hajmlar vedomosti",
  DEFECT: "Defekt akti",
  EXPLICATION: "Eksplikatsiya",
  ENGINEERING: "Muhandislik tarmoqlari",
  NOTE: "Tushuntirish xati",
  OTHER: "Boshqa",
};

/** Fayl nomidan hujjat turini taxmin qilish (foydalanuvchi ro'yxatda o'zgartira oladi). */
export function guessKind(fileName: string): DocKind {
  const n = fileName.toLowerCase();
  const ext = n.split(".").pop() ?? "";
  if (/дефект|defekt/.test(n)) return "DEFECT";
  if (/ведомост|vedomost|(^|[^а-яa-z])(вор|vor)([^а-яa-z]|$)|hajm/.test(n)) return "VOLUMES";
  if (/спецификац|spetsifik|specif/.test(n)) return "SPEC";
  if (/экспликац|eksplikat|отделк|pardoz/.test(n)) return "EXPLICATION";
  if (/пояснит|записк|tushuntir|(^|[^а-яa-z])(пз|pz)([^а-яa-z]|$)/.test(n)) return "NOTE";
  if (/(^|[^а-яa-z])(ов|вк|нвк|эо|эм|эс|сс|ос|ov|vk|eo|em|ss)([^а-яa-z]|$)|ventil|elektr|отоплен|водопров|канализ/.test(n)) return "ENGINEERING";
  if (ext === "xlsx" || ext === "csv") return "VOLUMES";
  if (["pdf", "jpg", "jpeg", "png", "webp"].includes(ext)) return "DRAWINGS";
  return "OTHER";
}

/** Yuklangan hujjat turlari bo'yicha smetaning taxminiy xatosi (± %). */
export function expectedError(kinds: Iterable<DocKind>, workType: string) {
  const have = new Set(kinds);
  const gain = guideFor(workType).reduce((s, d) => s + (have.has(d.kind) ? d.gain : 0), 0);
  return Math.max(MIN_ERROR, BASE_ERROR - gain);
}
