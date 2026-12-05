import "server-only";
import ExcelJS from "exceljs";
import { OBJECT_TYPES, REGIONS, WORK_TYPES } from "./catalog";

/**
 * O'tgan tender natijalarini Excel/CSV dan o'qish. Sarlavhalar moslashuvchan (o'zbek/rus/ingliz).
 * Ma'lumot manbai — etender.uzex.uz bayonnomalari, o'z arxivingiz yoki UZEX dan olingan eksport.
 * Shaxsiy ma'lumotlar (kontakt shaxs, telefon) olinmaydi — faqat lot, obyekt, narxlar, sana.
 */
export interface TenderRow {
  lotNumber: string | null;
  title: string;
  objectType: string;
  workType: string;
  region: string;
  area: number | null;
  startPrice: number;
  winPrice: number;
  bidders: number | null;
  date: string;
  url: string | null;
}

export const TEMPLATE_HEADERS = [
  "Lot raqami", "Nomi", "Obyekt turi", "Ish turi", "Hudud", "Maydon m2",
  "Boshlang'ich narx", "G'olib narxi", "Ishtirokchilar", "Sana", "Havola",
];

type Field = keyof TenderRow;
const HEADER_RULES: [Field, RegExp][] = [
  ["lotNumber", /^(lot|лот|№\s*лот)/i],
  ["objectType", /(obyekt|объект|object).*(tur|тип|type)|^(tur|тип)$/i],
  ["workType", /(ish|работ|work).*(tur|вид|тип|type)/i],
  ["region", /(hudud|viloyat|регион|област|region)/i],
  ["area", /(maydon|площад|area|m2|м2|m²)/i],
  ["startPrice", /(boshlang|старт|начальн|start)/i],
  ["winPrice", /(g'olib|g‘olib|golib|победит|итогов|договор|win|shartnoma)/i],
  ["bidders", /(ishtirok|участник|bidder)/i],
  ["date", /(sana|дата|date)/i],
  ["url", /(havola|ссылк|url|link)/i],
  ["title", /(nomi|наименован|предмет|title|obyekt|объект)/i],
];

function num(v: unknown): number | null {
  if (v == null || v === "") return null;
  if (typeof v === "number") return v;
  const s = String(v).replace(/\s| /g, "").replace(/so'm|сум|uzs/gi, "").replace(",", ".");
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
}

function pick(list: { code: string; name: string }[], v: string, fallback: string) {
  const s = v.trim().toLowerCase();
  if (!s) return fallback;
  return list.find((x) => x.code.toLowerCase() === s || x.name.toLowerCase().includes(s) || s.includes(x.name.toLowerCase().split(" ")[0]))?.code ?? fallback;
}

function date(v: unknown): string | null {
  if (v instanceof Date) return v.toISOString().slice(0, 10);
  const s = String(v ?? "").trim();
  let m = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (m) return `${m[1]}-${m[2]}-${m[3]}`;
  m = s.match(/^(\d{1,2})[./](\d{1,2})[./](\d{4})/);
  if (m) return `${m[3]}-${m[2].padStart(2, "0")}-${m[1].padStart(2, "0")}`;
  return null;
}

const cellText = (v: unknown): string => {
  if (v == null) return "";
  if (typeof v === "object" && v !== null) {
    const o = v as { text?: string; result?: unknown; richText?: { text: string }[]; hyperlink?: string };
    if (o.richText) return o.richText.map((r) => r.text).join("");
    if (o.text) return String(o.text);
    if (o.result != null) return String(o.result);
    if (v instanceof Date) return v.toISOString();
  }
  return String(v);
};

async function readGrid(name: string, buf: Buffer): Promise<unknown[][]> {
  if (/\.csv$/i.test(name)) {
    const text = buf.toString("utf8").replace(/^﻿/, "");
    const sep = (text.split("\n")[0].match(/;/g)?.length ?? 0) > (text.split("\n")[0].match(/,/g)?.length ?? 0) ? ";" : ",";
    return text.split(/\r?\n/).filter((l) => l.trim()).map((l) => splitCsv(l, sep));
  }
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(buf as unknown as ArrayBuffer);
  const ws = wb.worksheets[0];
  const rows: unknown[][] = [];
  ws.eachRow({ includeEmpty: false }, (r) => {
    const v = r.values as unknown[];
    rows.push(v.slice(1).map((c) => (c instanceof Date ? c : cellText(c))));
  });
  return rows;
}

function splitCsv(line: string, sep: string) {
  const out: string[] = [];
  let cur = "", q = false;
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (c === '"') { if (q && line[i + 1] === '"') { cur += '"'; i++; } else q = !q; }
    else if (c === sep && !q) { out.push(cur); cur = ""; }
    else cur += c;
  }
  out.push(cur);
  return out;
}

export async function parseTenderFile(
  name: string,
  buf: Buffer,
  defaults: { objectType: string; workType: string; region: string },
): Promise<{ rows: TenderRow[]; errors: string[]; columns: string[] }> {
  const grid = await readGrid(name, buf);
  // sarlavha qatori — birinchi 10 qatordan eng ko'p ustun tanilgani
  let headerIdx = -1, map: Partial<Record<Field, number>> = {};
  for (let i = 0; i < Math.min(10, grid.length); i++) {
    const m: Partial<Record<Field, number>> = {};
    grid[i].forEach((h, col) => {
      const t = cellText(h).trim();
      if (!t) return;
      const rule = HEADER_RULES.find(([f, re]) => m[f] == null && re.test(t));
      if (rule) m[rule[0]] = col;
    });
    if (Object.keys(m).length > Object.keys(map).length) { map = m; headerIdx = i; }
  }
  const errors: string[] = [];
  if (map.startPrice == null || map.winPrice == null) {
    return { rows: [], errors: ["Ustunlar topilmadi: \"Boshlang'ich narx\" va \"G'olib narxi\" bo'lishi shart. Shablonni yuklab oling."], columns: [] };
  }
  const get = (r: unknown[], f: Field) => (map[f] == null ? "" : r[map[f]!]);
  const rows: TenderRow[] = [];
  grid.slice(headerIdx + 1).forEach((r, i) => {
    const line = headerIdx + i + 2;
    const start = num(get(r, "startPrice")), win = num(get(r, "winPrice"));
    if (start == null && win == null) return; // bo'sh qator
    const d = date(get(r, "date"));
    if (!start || !win || start <= 0 || win <= 0) return void errors.push(`${line}-qator: narx noto'g'ri`);
    if (win > start * 1.5) return void errors.push(`${line}-qator: g'olib narxi boshlang'ichdan 1.5 barobar katta — tekshiring`);
    if (!d) return void errors.push(`${line}-qator: sana noto'g'ri (YYYY-MM-DD yoki DD.MM.YYYY)`);
    const lot = cellText(get(r, "lotNumber")).trim() || null;
    const url = cellText(get(r, "url")).trim();
    const area = num(get(r, "area"));
    const bidders = num(get(r, "bidders"));
    rows.push({
      lotNumber: lot,
      title: cellText(get(r, "title")).trim().slice(0, 300) || (lot ? `Lot ${lot}` : "Nomsiz tender"),
      objectType: pick(OBJECT_TYPES, cellText(get(r, "objectType")), defaults.objectType),
      workType: pick(WORK_TYPES, cellText(get(r, "workType")), defaults.workType),
      region: pick(REGIONS, cellText(get(r, "region")), defaults.region),
      area: area && area > 0 ? area : null,
      startPrice: start,
      winPrice: win,
      bidders: bidders && bidders > 0 ? Math.round(bidders) : null,
      date: d,
      url: /^https?:\/\//.test(url) ? url.slice(0, 500) : lot && /^\d+$/.test(lot) ? `https://etender.uzex.uz/lot/${lot}` : null,
    });
  });
  const columns = Object.entries(map).map(([f, c]) => `${f}←${cellText(grid[headerIdx][c!])}`);
  return { rows, errors, columns };
}

export async function templateXlsx() {
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet("Tenderlar");
  ws.addRow(TEMPLATE_HEADERS).font = { bold: true };
  ws.addRow(["123456", "Maktab binosini kapital ta'mirlash (namuna)", "SOCIAL", "CAPITAL_REPAIR", "SUR", 1450, 3_200_000_000, 2_880_000_000, 4, "2026-05-14", ""]);
  ws.columns.forEach((c, i) => (c.width = [12, 45, 14, 16, 10, 11, 18, 18, 13, 12, 30][i]));
  const help = wb.addWorksheet("Kodlar");
  help.addRow(["Obyekt turi"]).font = { bold: true };
  OBJECT_TYPES.forEach((o) => help.addRow([o.code, o.name]));
  help.addRow([]);
  help.addRow(["Ish turi"]).font = { bold: true };
  WORK_TYPES.forEach((o) => help.addRow([o.code, o.name]));
  help.addRow([]);
  help.addRow(["Hudud"]).font = { bold: true };
  REGIONS.forEach((o) => help.addRow([o.code, o.name]));
  help.getColumn(1).width = 18;
  help.getColumn(2).width = 45;
  return Buffer.from(await wb.xlsx.writeBuffer());
}
