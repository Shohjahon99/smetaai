import "server-only";
import ExcelJS from "exceljs";
import { prisma } from "./db";
import { SECTIONS } from "./catalog";
import { computeTotals, lineTotal } from "./calc";
import type { Estimate, EstimateItem, EstimateVar, Project } from "@prisma/client";
import { addVolumeSheet } from "./volume-sheet";
import { tempTypeOf, winterRegionOf, winterTypeOf } from "./overheads";
import { DEMOLITIONS, SPECIALS, REPAIR_NEW_NORM } from "./conditions";
import { conditionOf, itemCoefs, splitCodes, type ItemCoefs } from "./conditions";
import { priceRuleOf } from "./price-rules";

const kRu = (k: number) => String(Math.round(k * 1000) / 1000).replace(".", ",");
/** Ish nomiga koeffitsiyent izohi (Forma 5 da normaga qo'llangan koeffitsiyent ko'rinishi shart) */
function coefNote(k: ItemCoefs): string {
  if (k.kLabor === 1 && k.kMachine === 1 && k.kMaterial === 1) return "";
  const p = [`Кзт=${kRu(k.kLabor)}`, `Кэм=${kRu(k.kMachine)}`];
  if (k.kMaterial === 0) p.push("демонтаж без материалов, п.4.4");
  return ` (${p.join("; ")} — СРН 4.02.00-25)`;
}

/**
 * Rasmiy smeta shakllari (ekspertizaga topshirish uchun), haqiqiy ekspertizadan o'tgan smeta tuzilishida:
 *   1. Сводный сметный расчет — ustamalar zanjiri (calc.ts bilan bir xil)
 *   2. Объектная смета        — lokal smetalar (bo'limlar) bo'yicha: qurilish / montaj / uskuna
 *   3. Форма 5 — Локальная ресурсная ведомость: ERSN kodi, ish, hajm va 1 birlikka resurs tarkibi
 *   4. Локальная ресурсная смета: resurslar guruhlar bo'yicha (mehnat, mashina, material, loyiha resurslari, kabel, uskuna)
 *   5. Ведомость объемов работ — hajm asosi (o'lchamlar + formulalar, jonli Excel formulalari)
 *   0. Пояснительная записка — birinchi varaq: asos, me'yoriy baza, ustamalar, koeffitsiyentlar, jami, tekshiruv holati
 * ERSN me'yori bo'lmagan pozitsiyalar (yiriklashtirilgan / AI taxmini) "Укрупненная позиция" deb alohida belgilanadi.
 */

type Full = Estimate & { items: EstimateItem[]; project: Project; vars?: EstimateVar[] };
type Group = "LABOR" | "MACHINE" | "MATERIAL" | "PROJECT" | "CABLE" | "EQUIPMENT";

const SECTION_RU: Record<string, string> = {
  DEMOLITION: "Демонтажные и подготовительные работы", EARTH: "Земляные работы", FOUNDATION: "Фундаменты",
  FRAME: "Железобетонный каркас и перекрытия", WALLS: "Стены и перегородки", ROOF: "Кровля", OPENINGS: "Окна и двери",
  FLOORS: "Полы", FINISH: "Внутренняя отделка", FACADE: "Фасадные работы", ELECTRIC: "Электроснабжение и электроосвещение",
  PLUMBING: "Водопровод и канализация", HVAC: "Отопление, вентиляция и кондиционирование", SITE: "Благоустройство", OTHER: "Прочие работы",
};
const GROUPS: { key: Group; title: string; total: string }[] = [
  { key: "LABOR", title: "ЗАТРАТЫ ТРУДА", total: "ИТОГО ПО ТРУДОВЫМ РЕСУРСАМ" },
  { key: "MACHINE", title: "СТРОИТЕЛЬНЫЕ МАШИНЫ И МЕХАНИЗМЫ", total: "ИТОГО ПО СТРОИТЕЛЬНЫМ МАШИНАМ" },
  { key: "MATERIAL", title: "СТРОИТЕЛЬНЫЕ МАТЕРИАЛЫ, ИЗДЕЛИЯ И ДЕТАЛИ", total: "ИТОГО ПО МАТЕРИАЛЬНЫМ РЕСУРСАМ" },
  { key: "PROJECT", title: "РЕСУРСЫ ПО ПРОЕКТУ", total: "ИТОГО РЕСУРСЫ ПО ПРОЕКТУ" },
  { key: "CABLE", title: "КАБЕЛЬНО-ПРОВОДНИКОВАЯ ПРОДУКЦИЯ", total: "ИТОГО КАБЕЛЬНО-ПРОВОДНИКОВОЙ ПРОДУКЦИИ" },
  { key: "EQUIPMENT", title: "ОБОРУДОВАНИЕ", total: "ИТОГО ПО ОБОРУДОВАНИЮ" },
];
const UNIT_RU: Record<string, string> = { "m³": "М3", "m²": "М2", m: "М", km: "КМ", t: "Т", kg: "КГ", dona: "ШТ", komplekt: "КОМПЛ" };
const ru = (u: string) => UNIT_RU[u] ?? u.toUpperCase();
const MONEY = "#,##0.00";
const r7 = (v: number) => Math.round(v * 1e7) / 1e7;
const QTY = "#,##0.#####";

interface NormRes { code: string; name: string; unit: string; qty: number; kind: string; price: number | null }
/** Lokal smetadagi bitta ish (Forma 5 qatori) va uning resurslari */
interface WorkRow {
  code: string;
  name: string;
  unit: string;
  qty: number;
  enlarged: boolean; // ERSN tarkibi yo'q
  res: { code: string; name: string; unit: string; perUnit: number; total: number; price: number; group: Group }[];
}

/** Bitta smeta qatorini resurslarga ajratadi. Narxlar qatordagi 1 birlik narxiga moslab masshtablanadi (hudud koef., qo'lda tuzatish). */
function explode(it: EstimateItem, norm: { resources: string; source: string } | undefined, k: ItemCoefs, lk = 1): WorkRow {
  const row: WorkRow = { code: it.normCode ?? "", name: it.name + coefNote(k), unit: ru(it.unit), qty: it.quantity, enlarged: true, res: [] };
  // koeffitsiyent resurs MIQDORIGA qo'llanadi (narx o'zgarmaydi) — ekspertiza ko'radigan shakl
  const add = (group: Group, code: string, name: string, unit: string, perUnit0: number, price: number) => {
    const f = group === "LABOR" ? k.kLabor : group === "MACHINE" ? k.kMachine : k.kMaterial;
    if (f === 0) return;
    const perUnit = perUnit0 * f;
    // ish haqi stavkasi (VMQ 583) — resurs NARXIGA qo'llanadi
    if (group === "LABOR") price *= lk;
    row.res.push({ code, name, unit, perUnit: r7(perUnit), total: r7(perUnit * it.quantity), price, group });
  };
  const kindGroup: Group = it.kind === "EQUIPMENT" ? "EQUIPMENT" : it.kind === "CABLE" ? "CABLE" : "PROJECT";

  if (norm && (norm.source === "ERSN" || norm.source === "SRN")) {
    const res = (JSON.parse(norm.resources) as NormRes[]).filter((r) => r.qty > 0 && r.kind !== "LABOR_MACH"); // mashinistlar — mashina narxi ichida
    const sum = (k: (r: NormRes) => boolean) => res.filter(k).reduce((s, r) => s + r.qty * (r.price ?? 0), 0);
    const isL = (r: NormRes) => r.kind === "LABOR", isM = (r: NormRes) => r.kind === "MACHINE", isMat = (r: NormRes) => !isL(r) && !isM(r);
    const parts: [Group, (r: NormRes) => boolean, number][] = [["LABOR", isL, it.laborUnit], ["MACHINE", isM, it.machineUnit], ["MATERIAL", isMat, it.materialUnit]];
    row.enlarged = false;
    for (const [group, pred, unitCost] of parts) {
      const base = sum(pred);
      const f = base > 0 ? unitCost / base : 0;
      for (const r of res.filter(pred)) add(group, r.code, r.name, r.unit, r.qty, (r.price ?? 0) * f);
      if (base <= 0 && unitCost > 0) add(group, "", `Корректировка: ${it.name}`, row.unit, 1, unitCost);
    }
    return row;
  }
  // Resurs (R-kod) — loyiha resursi / kabel / uskuna, me'yorsiz qator
  if (it.normCode?.startsWith("R")) {
    row.code = "";
    row.enlarged = false;
    if (it.materialUnit > 0) add(kindGroup, "", it.name, row.unit, 1, it.materialUnit);
    if (it.laborUnit > 0) add("LABOR", "", `Монтаж: ${it.name}`, row.unit, 1, it.laborUnit);
    if (it.machineUnit > 0) add("MACHINE", "", `Механизмы: ${it.name}`, row.unit, 1, it.machineUnit);
    return row;
  }
  // Yiriklashtirilgan pozitsiya (DEMO me'yor yoki AI taxmini) — tarkibsiz, narx komponentlari bo'yicha
  const label = `Укрупненная позиция: ${it.name}`;
  if (it.laborUnit > 0) add("LABOR", "", label, row.unit, 1, it.laborUnit);
  if (it.machineUnit > 0) add("MACHINE", "", label, row.unit, 1, it.machineUnit);
  if (it.materialUnit > 0) add(it.kind === "WORK" ? "MATERIAL" : kindGroup, "", label, row.unit, 1, it.materialUnit);
  return row;
}

function header(ws: ExcelJS.Worksheet, cols: number, lines: { text: string; bold?: boolean; size?: number; center?: boolean }[]) {
  const end = String.fromCharCode(64 + cols);
  for (const l of lines) {
    const r = ws.addRow([l.text]);
    ws.mergeCells(`A${r.number}:${end}${r.number}`);
    r.getCell(1).font = { bold: l.bold, size: l.size ?? 11 };
    r.getCell(1).alignment = { horizontal: l.center ? "center" : "left", wrapText: true };
  }
}
function tableHead(ws: ExcelJS.Worksheet, labels: string[]) {
  const r = ws.addRow(labels);
  r.font = { bold: true };
  r.alignment = { horizontal: "center", vertical: "middle", wrapText: true };
  r.eachCell((c) => {
    c.border = { top: { style: "thin" }, bottom: { style: "thin" }, left: { style: "thin" }, right: { style: "thin" } };
    c.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFF1F5F9" } };
  });
  const n = ws.addRow(labels.map((_, i) => i + 1));
  n.alignment = { horizontal: "center" };
  n.font = { size: 9, color: { argb: "FF64748B" } };
}
function signatures(ws: ExcelJS.Worksheet, checker = "") {
  ws.addRow([]);
  ws.addRow(["", "Составил: ___________________________", "", `Проверил: ${checker || "___________________________"}`]);
}

/** Tasdiq holati (review.ts) — rasmiy shakllar uchun ruscha */
function reviewRu(e: Full) {
  const d = e.reviewedAt ? e.reviewedAt.toLocaleDateString("ru-RU") : "";
  if (e.reviewStatus === "APPROVED") return { line: `ПРОВЕРЕНО И УТВЕРЖДЕНО сметчиком Smeta AI: ${e.reviewerName}, ${d}`, checker: `${e.reviewerName} (сметчик Smeta AI), ${d}` };
  if (e.reviewStatus === "SELF") return { line: `Проверено составителем: ${e.reviewerName}, ${d} (ответственность — составитель)`, checker: `${e.reviewerName}, ${d}` };
  if (e.reviewStatus === "PENDING") return { line: "НЕ УТВЕРЖДЕНО — на проверке у сметчика", checker: "" };
  return { line: "ЧЕРНОВИК — не проверено сметчиком", checker: "" };
}

export async function estimateToOfficialXlsx(e: Full, regionName: string): Promise<Buffer> {
  const codes = [...new Set(e.items.map((i) => i.normCode).filter((c): c is string => !!c))];
  const norms = new Map((await prisma.normItem.findMany({ where: { code: { in: codes } }, select: { code: true, resources: true, source: true } })).map((n) => [n.code, n]));
  const t = computeTotals(e.items, e);
  const stroika = e.project.name;
  const prices = `Составлена в текущих ценах: ${e.priceBase || "—"}. Регион: ${regionName}.`;

  // Lokal smetalar = bo'limlar
  const locals = SECTIONS.map((s, idx) => ({ s, idx, items: e.items.filter((i) => i.section === s.code).sort((a, b) => a.order - b.order) }))
    .filter((l) => l.items.length)
    .map((l, k) => ({ ...l, number: `02-01-${String(k + 1).padStart(2, "0")}`, title: SECTION_RU[l.s.code] ?? l.s.name, works: l.items.map((it) => explode(it, it.normCode ? norms.get(it.normCode) : undefined, itemCoefs(it, e), e.laborK || 1)) }));
  const conds = [conditionOf(e.condMain), ...splitCodes(e.condExtra).map(conditionOf)].filter((c) => !!c);
  const condLine = conds.length
    ? `Коэффициенты условий производства работ (СРН 4.02.00-25, прил. ${conds[0]!.set === "NEW" ? "3" : "5"}): ${conds.map((c) => `п.${c!.ref} — ${kRu(c!.k)}`).join("; ")} к затратам труда и эксплуатации машин.${e.condReason ? ` Обоснование: ${e.condReason}` : ""}`
    : "";

  const rv = reviewRu(e);
  const wb = new ExcelJS.Workbook();
  wb.creator = "Smeta AI";
  const page = { pageSetup: { orientation: "portrait" as const, fitToPage: true, fitToWidth: 1, fitToHeight: 0, paperSize: 9 } };

  // ---------- 0. Пояснительная записка ----------
  const docs = await prisma.document.findMany({ where: { projectId: e.projectId }, orderBy: { createdAt: "asc" }, select: { fileName: true } });
  explanatoryNote(wb.addWorksheet("Пояснительная записка", page), e, { t, regionName, docs: docs.map((d) => d.fileName), locals, condLine, rv: rv.line, checker: rv.checker });

  // ---------- 1. Сводный сметный расчет ----------
  const sv = wb.addWorksheet("Сводный расчет", page);
  sv.columns = [{ width: 6 }, { width: 62 }, { width: 10 }, { width: 22 }];
  header(sv, 4, [
    { text: stroika, bold: true, center: true },
    { text: "СВОДНЫЙ СМЕТНЫЙ РАСЧЕТ СТОИМОСТИ СТРОИТЕЛЬСТВА", bold: true, size: 13, center: true },
    { text: `${prices} Сумма — сум.` },
    { text: rv.line, bold: true },
  ]);
  tableHead(sv, ["№ п/п", "Наименование глав, объектов, работ и затрат", "%", "Общая сметная стоимость, сум"]);
  const svRows: [string, string, number, boolean?][] = [
    ["", "Затраты труда (заработная плата рабочих)", t.labor],
    ["", "Эксплуатация строительных машин и механизмов", t.machine],
    ["", "Строительные материалы, изделия и конструкции", t.material],
    ["", `Транспортные расходы на материалы`, t.transportMat],
    ["", "Кабельно-проводниковая продукция", t.cable],
    ["", "Транспортные расходы на кабельную продукцию", t.transportCable],
    ["", "Оборудование", t.equipment],
    ["", "Транспортные расходы на оборудование", t.transportEquip],
    ["1", "ИТОГО ПРЯМЫЕ ЗАТРАТЫ", t.direct, true],
    ["2", "Временные здания и сооружения (ШНК 4.09.06, от СМР без оборудования)", t.tempBuild],
    ["3", "Дополнительные затраты при производстве работ в зимнее время (ШНК 4.07.01-19)", t.winter],
    ["4", "Прочие затраты подрядчика (без оборудования, с учетом п.2–3)", t.contractor],
    ["4а", "Прочие производственные расходы подрядчика (ПКМ №583, без оборудования, с учетом п.2–3)", t.prod],
    ["5", "Страхование строительных рисков", t.insurance],
    ["6", "Прочие затраты и расходы заказчика", t.customer],
    ["7", "Резерв средств на непредвиденные работы и затраты", t.contingency],
    ["", "ИТОГО БЕЗ НДС", t.beforeVat, true],
    ["8", "Налог на добавленную стоимость (НДС)", t.vat],
    ["", "ВСЕГО ПО СВОДНОМУ СМЕТНОМУ РАСЧЕТУ", t.total, true],
  ];
  const pctOf: Record<number, number> = { 3: e.transportMatPct, 5: e.transportCablePct, 7: e.transportEquipPct, 9: e.cpTempPct, 10: e.cpWinterPct, 11: e.contractorPct, 12: e.prodPct, 13: e.insurancePct, 14: e.customerPct, 15: e.contingencyPct, 17: e.vatPct };
  svRows.forEach(([n, label, v, bold], i) => {
    const r = sv.addRow([n, label, pctOf[i] ?? null, v]);
    r.getCell(4).numFmt = MONEY;
    if (bold) r.font = { bold: true };
  });
  signatures(sv, rv.checker);

  // ---------- 2. Объектная смета ----------
  const ob = wb.addWorksheet("Объектная смета", { ...page, pageSetup: { ...page.pageSetup, orientation: "landscape" } });
  ob.columns = [{ width: 6 }, { width: 14 }, { width: 48 }, { width: 18 }, { width: 18 }, { width: 18 }, { width: 20 }];
  header(ob, 7, [
    { text: stroika, bold: true, center: true },
    { text: "ОБЪЕКТНАЯ СМЕТА № 02-01", bold: true, size: 13, center: true },
    { text: `${prices} Прямые затраты с транспортными расходами, сум.` },
  ]);
  tableHead(ob, ["№ п/п", "Номер смет", "Наименование работ и затрат", "Строительные работы", "Монтажные работы", "Оборудование", "Общая сметная стоимость"]);
  const obFirst = ob.rowCount + 1;
  locals.forEach((l, k) => {
    const tt = computeTotals(l.items, e);
    const montage = l.items.filter((i) => i.normCode?.startsWith("Ц") || i.kind === "CABLE");
    const tm = computeTotals(montage, e);
    const equip = tt.equipment + tt.transportEquip;
    const montageSum = tm.direct - tm.equipment - tm.transportEquip;
    const build = tt.direct - equip - montageSum;
    const r = ob.addRow([k + 1, l.number, l.title, build, montageSum, equip, null]);
    r.getCell(7).value = { formula: `D${r.number}+E${r.number}+F${r.number}`, result: tt.direct };
  });
  const obTot = ob.addRow(["", "", "ИТОГО ПО ОБЪЕКТНОЙ СМЕТЕ"]);
  for (const c of ["D", "E", "F", "G"]) {
    let sum = 0;
    for (let i = obFirst; i < obTot.number; i++) {
      const v = ob.getRow(i).getCell(c).value as number | { result?: number } | null;
      sum += typeof v === "number" ? v : v?.result ?? 0;
    }
    obTot.getCell(c).value = { formula: `SUM(${c}${obFirst}:${c}${obTot.number - 1})`, result: sum };
  }
  obTot.font = { bold: true };
  for (let i = obFirst; i <= obTot.number; i++) for (const c of [4, 5, 6, 7]) ob.getRow(i).getCell(c).numFmt = MONEY;
  signatures(ob);

  // ---------- 3. Форма 5: локальные ресурсные ведомости ----------
  const lrv = wb.addWorksheet("Форма 5 (ЛРВ)", page);
  lrv.columns = [{ width: 7 }, { width: 15 }, { width: 62 }, { width: 10 }, { width: 13 }, { width: 15 }];
  for (const l of locals) {
    lrv.addRow(["", "", "", "", "", "Форма N 5"]).getCell(6).font = { italic: true };
    header(lrv, 6, [
      { text: stroika, bold: true, center: true },
      { text: `ЛОКАЛЬНАЯ РЕСУРСНАЯ ВЕДОМОСТЬ № ${l.number}`, bold: true, size: 12, center: true },
      { text: `на ${l.title}`, center: true },
      { text: "Основание: рабочие чертежи, ведомость объемов работ (лист «Ведомость объемов»)." },
      ...(condLine ? [{ text: condLine }] : []),
    ]);
    tableHead(lrv, ["N п.п.", "Шифр номера нормативов и коды ресурсов", "Наименование работ и затрат", "Единица измерения", "Количество на ед. измерения", "Количество по проектным данным"]);
    l.works.forEach((w, i) => {
      const r = lrv.addRow([i + 1, w.enlarged ? "укрупн." : w.code, w.name + (w.enlarged ? " (укрупненная позиция, без ресурсного состава)" : ""), w.unit, w.code ? 1 : w.qty, w.qty]);
      r.font = { bold: !!w.code };
      r.getCell(3).alignment = { wrapText: true };
      if (w.code && !w.enlarged)
        w.res.forEach((x, j) => {
          const rr = lrv.addRow([`${i + 1}.${j + 1}`, x.code, x.name, x.unit, x.perUnit, x.total]);
          rr.getCell(3).alignment = { wrapText: true };
          rr.getCell(5).numFmt = QTY;
          rr.getCell(6).numFmt = QTY;
        });
    });
    signatures(lrv);
    lrv.addRow([]);
    lrv.addRow([]).addPageBreak();
  }

  // ---------- 4. Локальные ресурсные сметы ----------
  const lrs = wb.addWorksheet("Ресурсная смета", page);
  lrs.columns = [{ width: 7 }, { width: 66 }, { width: 11 }, { width: 14 }, { width: 16 }, { width: 18 }];
  for (const l of locals) {
    header(lrs, 6, [
      { text: stroika, bold: true, center: true },
      { text: `ЛОКАЛЬНАЯ РЕСУРСНАЯ СМЕТА № ${l.number}`, bold: true, size: 12, center: true },
      { text: `на ${l.title}. ${prices}`, center: true },
    ]);
    tableHead(lrs, ["N п/п", "Наименование ресурсов", "Единица измерения", "Количество", "Стоимость единицы, сум", "Стоимость на весь объем, сум"]);
    const totalRows: number[] = [];
    for (const g of GROUPS) {
      // bir xil resurslarni (nom + birlik + narx) jamlaymiz
      const agg = new Map<string, { name: string; unit: string; qty: number; price: number }>();
      for (const w of l.works)
        for (const x of w.res.filter((y) => y.group === g.key)) {
          const k = `${x.name}|${x.unit}|${x.price.toFixed(2)}`;
          const a = agg.get(k) ?? { name: x.name, unit: x.unit, qty: 0, price: x.price };
          a.qty += x.total;
          agg.set(k, a);
        }
      if (!agg.size) continue;
      const h = lrs.addRow([g.title]);
      lrs.mergeCells(`A${h.number}:F${h.number}`);
      h.font = { bold: true };
      h.alignment = { horizontal: "center" };
      const first = lrs.rowCount + 1;
      [...agg.values()].sort((a, b) => a.name.localeCompare(b.name, "ru")).forEach((a, i) => {
        const r = lrs.addRow([i + 1, a.name, a.unit, a.qty, a.price, null]);
        r.getCell(6).value = { formula: `D${r.number}*E${r.number}`, result: a.qty * a.price };
        r.getCell(2).alignment = { wrapText: true };
        r.getCell(4).numFmt = QTY;
        r.getCell(5).numFmt = MONEY;
        r.getCell(6).numFmt = MONEY;
      });
      const groupSum = [...agg.values()].reduce((s2, a) => s2 + a.qty * a.price, 0);
      const tr = lrs.addRow(["", g.total, "СУМ", null, null, { formula: `SUM(F${first}:F${lrs.rowCount})`, result: groupSum }]);
      tr.font = { bold: true };
      tr.getCell(6).numFmt = MONEY;
      totalRows.push(tr.number);
      lrs.addRow([]);
    }
    const tt = computeTotals(l.items, e);
    const all = lrs.addRow(["", "ВСЕГО ПО ЛОКАЛЬНОЙ РЕСУРСНОЙ СМЕТЕ (без транспортных расходов)", "СУМ", null, null,
      { formula: totalRows.map((n) => `F${n}`).join("+") || "0", result: tt.labor + tt.machine + tt.material + tt.cable + tt.equipment }]);
    all.font = { bold: true };
    all.getCell(6).numFmt = MONEY;
    signatures(lrs);
    lrs.addRow([]);
    lrs.addRow([]).addPageBreak();
  }

  // Tekshiruv: lokal smetalar jami = yig'ma to'g'ridan-to'g'ri xarajatlar (transportsiz)
  const check = locals.reduce((s, l) => s + l.items.reduce((a, it) => a + lineTotal(it, e), 0), 0);
  if (Math.abs(check - (t.labor + t.machine + t.material + t.cable + t.equipment)) > 1) throw new Error("Rasmiy shakllar jamisi smeta bilan mos emas");

  // ---------- 5. Ведомость объемов работ — ekspertiza hajm asosini talab qiladi ----------
  const vol = wb.addWorksheet("Ведомость объемов");
  const localOf = new Map(locals.map((l) => [l.s.code, l]));
  addVolumeSheet(vol, {
    title: `${stroika}. Основание: рабочие чертежи (ссылки на листы — в графе «Источник»).`,
    items: e.items,
    vars: e.vars ?? [],
    lang: "ru",
    sectionTitle: (code, name) => {
      const l = localOf.get(code);
      return l ? `Локальная смета № ${l.number} — ${l.title}` : name;
    },
  });
  vol.addRow([]);
  vol.addRow(["", "Составил: ___________________________", "", "", `Проверил: ${rv.checker || "___________________________"}`]);

  return Buffer.from(await wb.xlsx.writeBuffer());
}

const OBJECT_RU: Record<string, string> = {
  RESIDENTIAL: "жилое здание", SOCIAL: "объект социального назначения (школа, детский сад, поликлиника)",
  COMMERCIAL: "административное / торговое здание", INDUSTRIAL: "производственное / складское здание", SITE: "благоустройство / наружные сети",
};
const WORK_RU: Record<string, string> = {
  NEW: "новое строительство", RECONSTRUCTION: "реконструкция", CAPITAL_REPAIR: "капитальный ремонт", CURRENT_REPAIR: "текущий ремонт",
};
const pRu = (v: number) => String(Math.round(v * 1000) / 1000).replace(".", ",");
const sumRu = (v: number) => Math.round(v).toLocaleString("ru-RU").replace(/\u00a0/g, " ");

/** Пояснительная записка — smeta ma'lumotlaridan avtomatik (yangi ma'lumot to'qilmaydi, faqat bor narsalar). */
function explanatoryNote(
  ws: ExcelJS.Worksheet,
  e: Full,
  o: { t: ReturnType<typeof computeTotals>; regionName: string; docs: string[]; locals: { number: string; title: string; items: EstimateItem[] }[]; condLine: string; rv: string; checker: string },
) {
  const { t } = o;
  ws.columns = [{ width: 4 }, { width: 110 }];
  const title = (text: string) => {
    const r = ws.addRow(["", text]);
    r.font = { bold: true, size: 13 };
    r.alignment = { horizontal: "center" };
  };
  const h = (text: string) => {
    ws.addRow([]);
    ws.addRow(["", text]).font = { bold: true };
  };
  const p = (text: string) => {
    const r = ws.addRow(["", text]);
    r.getCell(2).alignment = { wrapText: true, vertical: "top" };
    r.height = Math.max(15, Math.ceil(text.length / 105) * 15);
  };

  title("ПОЯСНИТЕЛЬНАЯ ЗАПИСКА");
  title("к сметной документации");
  p(`Объект: ${e.project.name}`);

  h("1. Общие данные");
  p(`Вид строительства: ${WORK_RU[e.project.workType] ?? e.project.workType}. Назначение объекта: ${OBJECT_RU[e.project.objectType] ?? e.project.objectType}.`);
  p(`Место строительства: ${o.regionName}.${e.project.area ? ` Общая площадь: ${pRu(e.project.area)} м².` : ""}`);

  h("2. Основание для составления");
  p(o.docs.length ? `Проектная (рабочая) документация: ${o.docs.join("; ")}.` : "Проектная документация не приложена — объемы приняты по описанию объекта и подлежат уточнению по чертежам.");
  p(`Объемы работ — по ведомости объемов работ (лист «Ведомость объемов»): исходных размеров ${(e.vars ?? []).length}, позиций с формулой подсчета ${e.items.filter((i) => i.formula).length} из ${e.items.length}.`);

  h("3. Нормативная база и метод");
  p("Сметная документация составлена ресурсным методом в соответствии с ШНК 4.01.16-09 «Положение о порядке определения стоимости строительства объектов». Ресурсные нормы — СРН 4.02.00-25.");
  p(`Цены на ресурсы: ${e.priceBase || "—"}. Региональный коэффициент: ${pRu(e.regionCoef)}.`);
  const enlarged = e.items.filter((i) => !i.normCode || !/^[ЕЦ]/.test(i.normCode)).length;
  if (enlarged)
    p(`Позиции по укрупненным показателям или ориентировочной рыночной цене (в Форме 5 — «укрупн.»): ${enlarged} — требуют обоснования коммерческими предложениями.`);

  h("4. Состав сметной документации");
  p("Сводный сметный расчет; объектная смета № 02-01; локальные ресурсные ведомости (Форма 5) и локальные ресурсные сметы:");
  for (const l of o.locals) p(`   № ${l.number} — ${l.title}`);
  p("Ведомость объемов работ.");

  h("5. Начисления и лимитированные затраты");
  p(`Транспортные расходы: материалы — ${pRu(e.transportMatPct)}%, кабельная продукция — ${pRu(e.transportCablePct)}%, оборудование — ${pRu(e.transportEquipPct)}%.`);
  const tt = tempTypeOf(e.tempType);
  if (e.cpTempPct > 0)
    p(`Временные здания и сооружения — ${pRu(e.cpTempPct)}% от СМР без оборудования (${e.tempType === "MANUAL" ? "принято по решению составителя" : `ШНК 4.09.06${tt?.set === "REPAIR" ? ", сборник для ремонта" : ", прил. 1"}`}).`);
  else p("Временные здания и сооружения — не начислялись (учтены в составе прочих затрат подрядчика или не требуются).");
  const wt = winterTypeOf(e.winterType);
  const wr = winterRegionOf(e.winterRegion || e.project.region);
  if (e.cpWinterPct > 0)
    p(`Дополнительные затраты в зимнее время — ${pRu(e.cpWinterPct)}% от СМР без оборудования (${e.winterType === "MANUAL" ? "принято по решению составителя" : `ШНК 4.07.01-19, табл. ${wt?.set === "REPAIR" ? "7" : "3"}, ${wr?.zone === 2 ? "II" : "I"} температурная зона, коэффициент региона ${pRu(wr?.coef ?? 1)} (прил. 1)${e.winterDays != null ? `, ${e.winterDays} зимних дней в период строительства` : ""}`}).`);
  else p(wr?.zone === 0 ? `Дополнительные затраты в зимнее время — не начисляются (${o.regionName}: ШНК 4.07.01-19, прил. 1).` : "Дополнительные затраты в зимнее время — не начислялись.");
  const rule = priceRuleOf(e.priceRule);
  if (rule.code) {
    p(`Прочие расходы подрядной организации — ${pRu(rule.overheadPct)}% и рентабельность — ${pRu(rule.profitPct)}%, итого ${pRu(e.contractorPct)}% от прямых затрат (СМР без оборудования с учетом временных зданий и зимних затрат) — постановление Кабинета Министров №583 от 21.10.2026 г.`);
    if (e.prodPct) p(`Прочие производственные расходы подрядчика — ${pRu(e.prodPct)}% (ПКМ №583).`);
    if (e.laborRate) p(`Стоимость 1 чел.-ч рабочих-строителей — ${sumRu(e.laborRate)} сум (5% от минимального размера оплаты труда с учетом социального налога, ПКМ №583).`);
  } else p(`Прочие затраты подрядчика — ${pRu(e.contractorPct)}% от СМР без оборудования с учетом временных зданий и зимних затрат (ШНК 4.01.16-09).`);
  p(`Страхование строительных рисков — ${pRu(e.insurancePct)}%.${e.customerPct ? ` Затраты заказчика — ${pRu(e.customerPct)}%.` : ""}${e.contingencyPct ? ` Резерв на непредвиденные работы — ${pRu(e.contingencyPct)}%.` : ""} НДС — ${pRu(e.vatPct)}%.`);

  h("6. Коэффициенты к нормам");
  p(o.condLine || "Коэффициенты условий производства работ (СРН 4.02.00-25, прил. 3/5) не применялись.");
  const dem = e.items.filter((i) => i.demolition).length;
  const spec = e.items.filter((i) => i.special).length;
  if (dem) p(`Коэффициенты на демонтаж (СРН 4.02.00-25, п. 4.4) применены к ${dem} позициям: ${[...new Set(e.items.map((i) => i.demolition).filter(Boolean))].map((c) => DEMOLITIONS.find((d) => d.code === c)?.name ?? c).join("; ")}.`);
  if (spec) {
    const codes = [...new Set(e.items.flatMap((i) => (i.special || "").split(",").filter(Boolean)))];
    p(`Коэффициенты особых условий применены к ${spec} позициям: ${codes.map((c) => (c === REPAIR_NEW_NORM.code ? "п. 1.10 (ремонт по нормам нового строительства)" : SPECIALS.find((x) => x.code === c)?.name ?? c)).join("; ")}.`);
  }
  if (o.condLine || dem || spec) p("Значения коэффициентов указаны в наименованиях работ Формы 5 (Кзт — к затратам труда, Кэм — к эксплуатации машин).");

  h("7. Сметная стоимость");
  p(`Прямые затраты — ${sumRu(t.direct)} сум, в том числе оборудование — ${sumRu(t.equipment + t.transportEquip)} сум.`);
  p(`Итого без НДС — ${sumRu(t.beforeVat)} сум. НДС — ${sumRu(t.vat)} сум.`);
  const tot = ws.addRow(["", `ВСЕГО по сводному сметному расчету — ${sumRu(t.total)} сум${e.project.area ? ` (${sumRu(t.total / e.project.area)} сум за 1 м²)` : ""}.`]);
  tot.font = { bold: true };

  h("8. Проверка");
  ws.addRow(["", o.rv]).font = { bold: true };
  p("Сметная документация подготовлена с использованием Smeta AI; расчеты выполняются детерминированно по нормам, объемы и выбор норм подлежат проверке сметчиком.");
  ws.addRow([]);
  ws.addRow(["", "Составил: ___________________________"]);
  ws.addRow(["", `Проверил: ${o.checker || "___________________________"}`]);
}

