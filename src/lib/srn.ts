/**
 * SRN / ShNQ (smeta-resurs normalari) PDF matnidan me'yorlar va 1 birlikka resurs sarfini ajratish. Toza modul.
 *
 * Kirish — PDF matni (scripts/import-srn.ts unpdf bilan oladi, sahifalar "=== PAGE n ===" bilan ajratilgan).
 * Ikki format qo'llanadi:
 *  - yangi SRN (2024-25): UZ — "Ўлчов: 100 m³", jadval sarlavhasi "Ресурс / коди ..."; RU — "Измеритель:", "Код / ресурса ...";
 *  - eski ShNQ (2004-07, faqat RU): kodlar "15-01-020-1" (oxirgi qism 1-2 xonali).
 * Jadvalda ustunlar — me'yor kodlari, qatorlar — resurslar: "<kod> <nom> <birlik> <qiymat1> ... <qiymatN>",
 * nom bir necha qatorga bo'linishi mumkin. Resurs turi: 1 — ishchilar mehnati, 2 — mashinistlar mehnati,
 * "3. МАШИНЫ..." dan keyin — mashinalar, "4. МАТЕРИАЛЫ..." dan keyin — materiallar.
 * Qiymatlar o'lchov birligiga (masalan 100 m³) yozilgan — 1 birlikka bo'linadi.
 */

import { normUnit } from "./units";

/** resurs birligini oilaga keltirish: "маш.-с" → mh, "m³"/"М3" → m³, "100 м" → {mult:100, unit:"m"} */
export function resUnitFamily(u: string): { mult: number; unit: string } {
  const s = u.toLowerCase().replace(/\s+/g, "");
  if (/маш/.test(s)) return { mult: 1, unit: "mh" };
  if (/киши|чел/.test(s)) return { mult: 1, unit: "lh" };
  const n = normUnit(u.replace(/m³/g, "М3").replace(/m²/g, "М2").replace(/^m$/i, "М").replace(/^t$/i, "Т").replace(/^kg$/i, "КГ").replace(/дона/i, "ШТ"));
  return { mult: n.mult, unit: n.unit };
}

export type SrnKind = "LABOR" | "LABOR_MACH" | "MACHINE" | "MATERIAL";
export interface SrnResource { code: string; name: string; unit: string; qty: number; kind: SrnKind }
export interface SrnNorm {
  /** "06-01-001-22" (oxirgi qism 2 xonali) */
  code: string;
  name: string;
  /** asosiy birlik: m³, m², m, km, t, dona, ha, ... */
  unit: string;
  /** "Ўлчов" qatorining qolgani (masalan "темир-бетон ишда") */
  unitNote: string;
  /** jadval sarlavhasi ("Прокладка внутренних трубопроводов отопления из полипропиленовых труб") — qidiruv uchun */
  title: string;
  resources: SrnResource[];
}
export interface SrnParseResult { norms: SrnNorm[]; unknownRows: string[] }

const VAL = /^(-|–|\d+(?:[.,]\d+)?)$/;
const num = (s: string) => (s === "-" || s === "–" ? null : Number(s.replace(",", ".")));
const NORM_CODE = /^(\d{2}-\d{2}-\d{3}-\d{1,2})(?:\s+(.*))?$/;

/** "15-01-020-1" → "15-01-020-01" */
export const normCodeOf = (c: string) => c.replace(/^(\d{2}-\d{2}-\d{3})-(\d)$/, "$1-0$2");
/** "06-01-001-22" → ERSN ko'rinishi "Е0601-001-22" (platforma kodlari bilan bir xil) */
export const srnToErsn = (c: string) => {
  const m = /^(\d{2})-(\d{2})-(\d{3})-(\d{2})$/.exec(c);
  return m ? `Е${m[1]}${m[2]}-${m[3]}-${m[4]}` : c;
};

const UNIT_RE: [RegExp, string][] = [
  [/^(m³|м³|м3|мз|m3|куб)/i, "m³"],
  [/^(m²|м²|м2|m2|кв)/i, "m²"],
  [/^(km|км)(?![а-яa-z])/i, "km"],
  [/^(ha|га)(?![а-яa-z])/i, "ha"],
  [/^(t|т)(?![а-яa-z])|^тонн/i, "t"],
  [/^(kg|кг)(?![а-яa-z])/i, "kg"],
  [/^(m|м)(?![а-яa-z²³23])/i, "m"],
  [/^(дона|шт|изделие|комплект|компл|nuqta|точк|прибор|асбоб|узел|тугун)/i, "dona"],
];
/** "100 m³ темир-бетон ишда" → {mult:100, unit:"m³", note:"темир-бетон ишда"} */
export function parseMeasure(raw: string) {
  let s = raw.replace(/\s+/g, " ").trim();
  // "ишда 100 m³ бетон" — son o'rtada: sonni boshiga olib chiqamiz, oldingi so'zlar izohga o'tadi
  const mid = /^(\D+?)\s(\d+(?:[.,]\d+)?\s*\S.*)$/.exec(s);
  if (mid) s = `${mid[2]} ${mid[1]}`;
  const m = /^(\d+(?:[.,]\d+)?)\s*(.*)$/.exec(s);
  const mult = m ? Number(m[1].replace(",", ".")) : 1;
  const rest = (m ? m[2] : s).trim();
  for (const [re, u] of UNIT_RE) {
    const mm = re.exec(rest);
    if (mm) return { mult: mult || 1, unit: u, note: rest.slice(mm[0].length).replace(/^[\s.]*(\(тонна\))?\s*/, "").trim() };
  }
  const [first, ...more] = rest.split(" ");
  return { mult: mult || 1, unit: first || "dona", note: more.join(" ") };
}

/** bo'shliqlar va satr oxiridagi bo'g'in ko'chirish: "строи- тельстве" → "строительстве" */
const clean = (t: string) => t.replace(/\s+/g, " ").replace(/([а-яёўқғҳ])- (?=[а-яёўқғҳ])/g, "$1").trim();

export function parseSrnText(raw: string): SrnParseResult {
  let txt = raw.replace(/\r/g, "");
  txt = txt.replace(/=== PAGE \d+ ===\n\d*\n?/g, "\n");
  // sarlavhadagi bo'lingan kodlar: "06-01-\n001-06" → "06-01-001-06"
  txt = txt.replace(/(\d{2}-\d{2}-)\s*\n\s*(\d{3}-\d{1,2})(?!\d)/g, "$1$2");
  txt = txt.replace(/(\d{2}-\d{2}-\d{3}-)\s*\n\s*(\d{1,2})(?!\d)/g, "$1$2"); // "01-01-001-\n10"
  const lines = txt.split("\n").map((l) => l.trim()).filter(Boolean);

  const norms = new Map<string, SrnNorm & { mult: number }>();
  const unknownRows: string[] = [];
  let measure = { mult: 1, unit: "", note: "" };
  let prefix = "";
  let title = "", inTitle = false;
  let pend: string[] = []; // prefiks bir necha qatorga bo'lingan bo'lishi mumkin: "Прокладка ... диаметром" + "до:"
  let lastName: (SrnNorm & { mult: number }) | null = null;
  let kind: SrnKind = "LABOR";
  let mode: "TEXT" | "HEADER" | "ROWS" = "TEXT";
  let cols: string[] = [], buf: string[] = [], prevCols = "", prevKind: SrnKind = "LABOR";
  // bitta me'yor kodi ikki jadvalda uchrasa (takror yoki tuzatish) — oxirgisi olinadi
  let tableId = 0;
  const tableOf = new Map<string, number>();

  const getNorm = (code: string) => {
    let n = norms.get(code);
    if (!n) {
      n = { code, name: "", unit: measure.unit, unitNote: measure.note, title, mult: measure.mult, resources: [] };
      norms.set(code, n);
    }
    return n;
  };

  function flushRow(line: string) {
    const text = [...buf, line].join(" ").replace(/\s+/g, " ").trim();
    const toks = text.split(" ");
    const n = cols.length;
    const vals = toks.slice(-n);
    if (vals.length < n || !vals.every((v) => VAL.test(v))) return false;
    buf = [];
    const head = toks.slice(0, -n);
    let rUnit = head.pop() ?? "";
    if (rUnit === "-" || rUnit === "–") rUnit = head.pop() ?? ""; // ortiqcha bo'sh ustun
    // "маш.- с", "киши- с" — birlik ikki bo'lakka bo'lingan
    if (/^(с|ч)\.?$/.test(rUnit) && /-$/.test(head[head.length - 1] ?? "")) {
      rUnit = `${head.pop()}${rUnit}`;
      if (rUnit.startsWith("-") && head.length > 1) rUnit = `${head.pop()}${rUnit}`; // "маш. - с"
    }
    // "... бўйича 1000 дона" — birlik ko'paytuvchisi nomga emas, birlikka tegishli (sarf 1000 donaga yozilgan);
    // "маркаси 100" — bu qorishma markasi, birlik emas
    if (/^(10|100|1000)$/.test(head[head.length - 1] ?? "") && head.length > 2 && /^[^\d]/.test(rUnit) && !/^(марк|М$)/i.test(head[head.length - 2] ?? ""))
      rUnit = `${head.pop()} ${rUnit}`;
    let rCode = "";
    // "00698" → "698"; eski ShNQ: "С2314" (mashina shifri) → "С2314"
    if (/^[СC]?\d{1,5}$/.test(head[0] ?? "")) rCode = head.shift()!.replace(/^C/, "С").replace(/^(С?)0+(?=\d)/, "$1");
    const rName = head.join(" ");
    if (!rName || !rUnit || /^[\d\s.,]+$/.test(rName) || /жадвал|таблиц/i.test(rName) || /^\d+$/.test(rUnit)) {
      unknownRows.push(text);
      return true;
    }
    // mehnat bloki: ishchilar (1) va mashinistlar (2, eski ShNQ da 3) — mashinistlar mehnati mashina narxi ichida
    const k: SrnKind = kind !== "LABOR" ? kind : /машинист/i.test(rName) ? "LABOR_MACH" : "LABOR";
    vals.forEach((v, i) => {
      const q = num(v);
      if (q == null || q === 0 || !Number.isFinite(q)) return;
      const nrm = getNorm(cols[i]);
      if (tableOf.get(nrm.code) !== tableId) {
        tableOf.set(nrm.code, tableId);
        // to'liq jadval (mehnatdan boshlanadi) avvalgisini almashtiradi; faqat materiallar jadvali qo'shiladi
        if (k === "LABOR") nrm.resources = [];
      }
      nrm.resources.push({ code: rCode, name: rName, unit: rUnit, qty: q / (nrm.mult || 1), kind: k });
    });
    return true;
  }

  for (const line of lines) {
    const meas = /^(Ўлчов|Измеритель|Ўлчагич)[^:]*:\s*(.*)$/.exec(line);
    if (meas) {
      measure = parseMeasure(meas[2]);
      mode = "TEXT";
      prefix = "";
      pend = [];
      inTitle = false;
      lastName = null;
      continue;
    }
    // jadval sarlavhasi; keyingi betda takrorlansa (ustunlar bir xil) resurs turi saqlanadi
    if (/^(Ресурс|Код|Шифр)$/.test(line) || /^(Код|Шифр)\s+ресурса/.test(line) || /^Ресурс\s+коди/.test(line)) {
      prevCols = cols.join(",");
      prevKind = kind;
      mode = "HEADER";
      cols = [];
      const codes = line.match(/\d{2}-\d{2}-\d{3}-\d{1,2}/g);
      if (codes) cols.push(...codes.map(normCodeOf));
      continue;
    }
    if (mode === "HEADER") {
      const codes = line.match(/\d{2}-\d{2}-\d{3}-\d{1,2}(?!\d)/g);
      const rest = line.replace(/\d{2}-\d{2}-\d{3}-\d{1,2}/g, "").trim();
      if (codes && (rest === "" || /^(ресурса|коди|Харажат|Наименование|Ед|измер|бирлиги|Ўлчов)/i.test(rest))) {
        cols.push(...codes.map(normCodeOf));
        continue;
      }
      if (/^(коди|ресурса|Харажат|бирлиги|измер|Наименование|Ед\.|Ўлчов$)/i.test(line)) continue;
      if (!cols.length) continue;
      mode = "ROWS";
      if (cols.join(",") !== prevCols) {
        kind = "LABOR";
        buf = [];
        tableId++;
      } else kind = prevKind;
    }
    if (mode === "ROWS") {
      if (/^3\.?\s*МАШИН/i.test(line)) { kind = "MACHINE"; buf = []; continue; }
      if (/^4\.?\s*МАТЕРИАЛ/i.test(line)) { kind = "MATERIAL"; buf = []; continue; }
      if (NORM_CODE.test(line) || /^(Ишлар таркиби|Ишлар тартиби|Состав работ|Таблица|Жадвал)/i.test(line) || /^\d{2}-\d{2}-\d{3}\.?\s/.test(line)) {
        mode = "TEXT";
        buf = [];
      } else {
        if (!flushRow(line)) buf.push(line);
        if (buf.length > 8) buf.shift();
        continue;
      }
    }
    // TEXT: jadval sarlavhasi — "Таблица 16-04-006" / "16-04-006 жадвал", keyingi qatorlar "Состав работ" gacha
    const tt = /^(?:(?:Таблица|Жадвал)\s+\d{2}-\d{2}-\d{3}|\d{2}-\d{2}-\d{3}\s+жадвал)\.?\s*(.*)$/i.exec(line);
    if (tt) {
      title = tt[1].trim();
      inTitle = true;
      prefix = "";
      pend = [];
      lastName = null;
      continue;
    }
    if (inTitle) {
      if (/^(Состав работ|Ишлар таркиби|Ишлар тартиби)/i.test(line) || NORM_CODE.test(line) || title.length > 300) inTitle = false;
      else {
        title = `${title} ${line}`.trim();
        continue;
      }
    }
    // TEXT: me'yor nomlari
    const m = NORM_CODE.exec(line);
    if (m) {
      const nrm = getNorm(normCodeOf(m[1]));
      nrm.unit = measure.unit;
      nrm.unitNote = measure.note;
      nrm.mult = measure.mult;
      nrm.title = title;
      nrm.name = ((prefix ? prefix + " " : "") + (m[2] ?? "")).trim();
      lastName = nrm;
      pend = [];
      continue;
    }
    if (/:$/.test(line) && line.length < 200) {
      // "до:" kabi qisqa qator — oldingi qator(lar) bilan birga prefiks
      const head = line.length < 40 ? pend.slice(-2).join(" ") : "";
      prefix = `${head} ${line.replace(/:$/, "")}`.trim();
      pend = [];
      lastName = null;
      continue;
    }
    if (lastName && /^[а-яёўқғҳa-z0-9(]/.test(line) && line.length < 120) lastName.name += " " + line;
    else {
      lastName = null;
      pend.push(line);
      if (pend.length > 3) pend.shift();
    }
  }

  const list = [...norms.values()]
    .filter((n) => n.resources.length > 0)
    .map(({ mult: _m, ...n }) => ({ ...n, name: clean(n.name), title: clean(n.title) }));
  return { norms: list, unknownRows };
}
