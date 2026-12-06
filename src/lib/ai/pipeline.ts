import "server-only";
import { prisma } from "../db";
import { SECTIONS } from "../catalog";
import { DEFAULT_RATES } from "../calc";
import { loadPriceBook } from "../pricing";
import { documentsToBlocks, documentsToChatParts } from "./input";
import { runClaude } from "./claude";
import { runDeepseek, deepseekAvailable } from "./deepseek";
import { runDemo } from "./demo";
import { engineFor } from "./provider";
import type { Draft, DraftAssumption, ProjectInput } from "./types";
import { evalFormula, evalVars, NAME_RE, RESERVED } from "../formula";
import { condSetFor, conditionOf, splitCodes } from "../conditions";
import { defaultCpSettings, resolveCp, type CpSettings } from "../overheads";
import { nameKey } from "../ersn";
import { normUnit } from "../units";
import { matchSrn, fillSrnPrices } from "../norm-match";
import { matchMk } from "../mkinfo";
import { reviewDraft } from "./review";
import type { ChatPart } from "./input";

/** yiriklashtirilgan (DEMO) pozitsiyalarni ham SRN resurs me'yoriga almashtirish (SRN_REPLACE_DEMO=0 — o'chirish) */
const SRN_REPLACE_DEMO = process.env.SRN_REPLACE_DEMO !== "0";
/** SRN_MATCH=0 — SRN ga bog'lashni butunlay o'chirish (benchmark A/B uchun) */
const SRN_MATCH = process.env.SRN_MATCH !== "0";
/** MK_MATCH=0 — mkinfo.uz katalog narxlarini o'chirish (benchmark A/B uchun) */
const MK_MATCH = process.env.MK_MATCH !== "0";

const fmtSum = (v: number) => Math.round(v).toLocaleString("ru-RU");
const lineCost = (i: { quantity: number; laborUnit: number; machineUnit: number; materialUnit: number }) =>
  i.quantity * (i.laborUnit + i.machineUnit + i.materialUnit);

type PriceBook = Awaited<ReturnType<typeof loadPriceBook>>;
interface PricedItem {
  order: number; section: string; name: string; unit: string; quantity: number; formula: string; source: string;
  normCode: string | null; kind: string; laborUnit: number; machineUnit: number; materialUnit: number; confidence: number; note: string;
}

/** Bir xil material oilasi (diametri/o'lchami farq qiladi): "ГОРЯЧЕКАТАННАЯ АРМАТУРНАЯ СТАЛЬ ... 12 ММ" → "ГОРЯЧЕКАТАННАЯАРМАТ" */
const family = (name: string) => nameKey(name).replace(/\d/g, "").slice(0, 20);
const BULK_UNITS = new Set(["m³", "m²", "m", "t", "kg", "km"]);

/**
 * Hisobga olinmagan materiallar (ersn.ts Companion): AI ERSN ishini qo'yib, uning materialini (armatura, profil quvur ...)
 * alohida qator qilmagan bo'lsa — analog smetadagi nisbat bo'yicha qo'shiladi. Faqat og'irlik/uzunlik/maydon birlikdagi
 * materiallar (dona/komplektli buyumlar obyektga xos — ular faqat eslatiladi). Shu oiladan biror qator bo'lsa — qo'shilmaydi.
 */
function addCompanions(items: PricedItem[], book: PriceBook) {
  const notes: DraftAssumption[] = [];
  const present = new Set(items.map((i) => family(i.name)));
  const armaturaPresent = items.some((i) => /armatur|арматур/i.test(i.name));
  const need = new Map<string, { name: string; unit: string; resCode: string; qty: number; n: number; section: string; parts: string[]; formulas: string[] }>();
  const hints = new Set<string>();
  for (const it of items) {
    if (!it.normCode || !/^[ЕЦ]/.test(it.normCode)) continue;
    for (const c of book.companions(it.normCode)) {
      const fam = family(c.name);
      if (present.has(fam) || (armaturaPresent && /АРМАТУР/.test(c.name.toUpperCase()))) continue;
      const u = normUnit(c.unit).unit;
      if (!c.resCode || !BULK_UNITS.has(u)) {
        hints.add(c.name.slice(0, 80));
        continue;
      }
      const e = need.get(c.key) ?? { name: c.name, unit: u, resCode: c.resCode, qty: 0, n: c.n, section: it.section, parts: [], formulas: [] };
      e.qty += it.quantity * c.ratio;
      e.parts.push(`${it.normCode}: ${+c.ratio.toPrecision(3)} ${u}/${it.unit}`);
      e.formulas.push(it.formula ? `(${it.formula})*${+c.ratio.toPrecision(4)}` : "");
      need.set(c.key, e);
    }
  }
  const added: PricedItem[] = [];
  for (const e of need.values()) {
    const p = book.price(e.resCode);
    if (!p || p.unit !== e.unit || !(e.qty > 0)) continue;
    const qty = +e.qty.toPrecision(4);
    added.push({
      order: 0,
      section: e.section,
      name: p.name.slice(0, 300),
      unit: p.unit,
      quantity: qty,
      // ish hajmlari formulali bo'lsa — material hajmi ham ulardan kelib chiqadi (vedomost bilan bog'liq qoladi)
      formula: e.formulas.every(Boolean) ? e.formulas.join(" + ").slice(0, 500) : "",
      source: `analog smeta (${e.n} ta namuna)`,
      normCode: p.code,
      kind: p.kind,
      laborUnit: p.laborUnit,
      machineUnit: p.machineUnit,
      materialUnit: p.materialUnit,
      confidence: 0.35,
      note: `Hisobga olinmagan material — analog nisbat: ${e.parts.slice(0, 3).join("; ")}. Chizma spetsifikatsiyasi bo'yicha aniqlang.`.slice(0, 500),
    });
  }
  if (added.length)
    notes.push({
      severity: "CHECK",
      text: `${added.length} ta hisobga olinmagan material avtomatik qo'shildi (AI alohida qator qilmagan; jami ${fmtSum(added.reduce((s, i) => s + lineCost(i), 0))} so'm): ${added.slice(0, 5).map((i) => i.name.slice(0, 50)).join("; ")}${added.length > 5 ? " ..." : ""}. Miqdor analog smetadagi nisbatdan — chizmadagi armatura/metall spetsifikatsiyasi bilan solishtiring.`,
    });
  if (hints.size)
    notes.push({
      severity: "CHECK",
      text: `Analog smetalarda shu ishlar bilan birga quyidagi materiallar ham bor edi, bu smetada yo'q: ${[...hints].slice(0, 6).join("; ")}${hints.size > 6 ? " ..." : ""}. Loyihada kerak bo'lsa qo'shing.`,
    });
  return { added, notes };
}

/**
 * AI bergan asosiy o'lchamlar va formulalarni tekshirish: noto'g'ri nomlar tashlanadi, formulasi hisoblanmagan
 * pozitsiyada AI hajmi qoladi (formula bo'sh). Formula hisoblansa — hajm formuladan olinadi (vedomost bilan mos bo'lishi uchun).
 */
function prepareVolumes(draft: Draft) {
  const seen = new Set<string>();
  const vars = (draft.variables ?? [])
    .map((v) => ({ ...v, name: v.name.trim() }))
    .filter((v) => NAME_RE.test(v.name) && !RESERVED.has(v.name.toLowerCase()) && !seen.has(v.name) && seen.add(v.name))
    .slice(0, 80)
    .map((v, i) => ({
      order: i,
      name: v.name,
      expr: String(v.value).trim().slice(0, 500) || "0",
      unit: (v.unit ?? "").slice(0, 20),
      description: (v.description ?? "").slice(0, 300),
      source: (v.source ?? "").slice(0, 200),
    }));
  const values = evalVars(vars);
  const badVars = vars.filter((v) => values.get(v.name)?.value == null);
  const notes: DraftAssumption[] = badVars.length
    ? [{ severity: "CHECK", text: `Hajmlar hisobida ${badVars.length} ta o'lcham hisoblanmadi (${badVars.slice(0, 4).map((v) => `${v.name}: ${values.get(v.name)?.error}`).join("; ")}) — "Asosiy o'lchamlar" jadvalida tuzating.` }]
    : [];
  let mismatched = 0, failed = 0, withFormula = 0;
  const resolve = (formula: string | undefined, quantity: number) => {
    const f = (formula ?? "").trim();
    if (!f) return { formula: "", quantity };
    try {
      const { value } = evalFormula(f, values);
      withFormula++;
      if (quantity > 0 && Math.abs(value - quantity) / quantity > 0.02) mismatched++;
      return { formula: f.slice(0, 500), quantity: value };
    } catch {
      failed++;
      return { formula: "", quantity };
    }
  };
  const finish = () => {
    if (mismatched) notes.push({ severity: "CHECK", text: `${mismatched} ta pozitsiyada AI yozgan hajm o'z formulasidan farq qildi — hajm formuladan olindi. Formulalarni tekshiring.` });
    if (failed) notes.push({ severity: "CHECK", text: `${failed} ta pozitsiya formulasi hisoblanmadi — hajm AI qiymatida qoldi, formula yo'q.` });
    return { withFormula, notes };
  };
  return { vars, resolve, finish };
}

/**
 * Smeta konveyeri (TZ F-04): hujjat → AI qoralama → me'yorga bog'lash tekshiruvi → narxlash → saqlash.
 * Hisoblash (jamilar) bu yerda emas — calc.ts da, ko'rsatish/eksport paytida.
 */
export async function generateEstimate(projectId: string) {
  const project = await prisma.project.findUniqueOrThrow({
    where: { id: projectId },
    include: { documents: true },
  });
  const region = await prisma.region.findUnique({ where: { code: project.region } });

  await prisma.project.update({ where: { id: projectId }, data: { status: "PROCESSING", errorMessage: null } });

  try {
    const input: ProjectInput = {
      name: project.name,
      mode: project.mode === "PRO" ? "PRO" : "BROKER",
      objectType: project.objectType,
      workType: project.workType,
      regionName: region?.name ?? project.region,
      description: project.description,
      area: project.area,
    };
    // chizma (PDF/rasm) bor yoki to'liq PRO smeta — Claude; hujjatsiz/matnli tezkor Broker smeta — DeepSeek
    const visual = project.documents.some((d) => d.mimeType === "application/pdf" || d.mimeType.startsWith("image/") || /\.pdf$/i.test(d.fileName));
    let engine = engineFor(input.mode === "PRO" || visual ? "SMETA_DOCS" : "SMETA_QUICK");
    const inputWarnings: DraftAssumption[] = [];
    let draft: Draft;
    let chatParts: ChatPart[] | null = null;
    const viaDeepseek = async () => {
      const { parts, warnings } = await documentsToChatParts(project.documents);
      chatParts = parts;
      warnings.forEach((text) => inputWarnings.push({ text, severity: "RISK" }));
      return runDeepseek(input, parts);
    };
    if (engine === "CLAUDE") {
      try {
        const { blocks } = await documentsToBlocks(project.documents);
        draft = await runClaude(input, blocks);
      } catch (e) {
        // Claude ishlamasa (kredit tugagan, limit, tarmoq ...) — DeepSeek bilan davom etamiz
        if (!deepseekAvailable()) throw e;
        console.error("[smeta] Claude xatosi, DeepSeek'ga o'tildi:", e);
        engine = "DEEPSEEK";
        inputWarnings.push({
          severity: "CHECK",
          text: `Claude AI vaqtincha ishlamadi (${String((e as Error)?.message ?? e).slice(0, 160)}) — smeta DeepSeek AI bilan tuzildi. Chizmalar matn sifatida o'qildi: rasm/skan sahifalardagi ma'lumotlarni tekshiring.`,
        });
        draft = await viaDeepseek();
      }
    } else if (engine === "DEEPSEEK") {
      draft = await viaDeepseek();
    } else {
      const { textForDemo } = await documentsToBlocks(project.documents);
      draft = runDemo(input, textForDemo);
    }

    // Ikkinchi AI: hajmlarni hujjat bilan solishtirish va tushib qolgan spetsifikatsiya pozitsiyalarini qo'shish
    const reviewNotes = engine === "DEMO" ? [] : await reviewDraft(input, chatParts ?? (await documentsToChatParts(project.documents)).parts, draft);

    let book = await loadPriceBook(project.region);
    const sectionCodes = new Set(SECTIONS.map((s) => s.code));
    const extraAssumptions: DraftAssumption[] = [...inputWarnings, ...reviewNotes];

    // SRN smeta-resurs normalariga bog'lash: AI katalogda topa olmagan (yoki yiriklashtirilgan DEMO) ishlar
    try {
      const want = draft.items
        .map((it, idx) => ({ it, idx }))
        .filter(({ it }) => {
          if (it.fromDocs === false || it.otherSection || !(it.quantity > 0) || it.kind === "EQUIPMENT" || it.kind === "CABLE") return false;
          if (it.normCode?.trim().startsWith("R")) return false;
          const p = book.price(it.normCode);
          return !p || (SRN_REPLACE_DEMO && p.base.startsWith("DEMO"));
        });
      if (want.length && SRN_MATCH) {
        const m = await matchSrn(want.map(({ it, idx }) => ({ idx, name: it.name, unit: it.unit, note: it.note, section: it.section })));
        if (m.size) {
          const info = await fillSrnPrices([...m.values()].map((x) => x.code));
          let aiPriced = 0, gaps = 0;
          for (const [idx, x] of m) {
            const it = draft.items[idx];
            const inf = info.get(x.code);
            const was = it.normCode;
            it.normCode = x.code;
            const tags = [`SRN ${x.code}`, was ? `AI kodi ${was} o'rniga` : "", inf?.aiCount ? `${inf.aiCount} ta resurs narxi AI taxmini (${Math.round(inf.aiShare * 100)}%)` : "", inf?.missing ? `${inf.missing} ta resurs narxsiz` : ""];
            it.note = `${it.note} [${tags.filter(Boolean).join("; ")}]`;
            it.confidence = Math.min(it.confidence, inf && (inf.aiShare > 0.3 || inf.missing) ? 0.5 : 0.7);
            if (inf?.aiCount) aiPriced++;
            if (inf?.missing) gaps++;
          }
          book = await loadPriceBook(project.region);
          extraAssumptions.push({
            severity: aiPriced || gaps ? "CHECK" : "INFO",
            text: `${m.size} ta ish SRN smeta-resurs normalariga (tmsiti.uz) avtomatik bog'landi.${aiPriced ? ` Ulardan ${aiPriced} tasida mashina/material narxlarining bir qismi AI taxmini — joriy narxlar bilan tekshiring.` : ""}${gaps ? ` ${gaps} tasida ayrim resurslar narxsiz qoldi.` : ""}`,
          });
        }
      }
    } catch (e) {
      extraAssumptions.push({ severity: "CHECK", text: `SRN me'yorlariga bog'lash bajarilmadi: ${(e as Error).message.slice(0, 200)}` });
    }

    // Me'yor topilmagan material/uskuna qatorlari: AI taxmini o'rniga milliy klassifikator narxi (mkinfo.uz)
    try {
      const want = draft.items
        .map((it, idx) => ({ it, idx }))
        .filter(({ it }) => it.fromDocs !== false && !it.otherSection && it.quantity > 0 && !book.price(it.normCode));
      if (want.length && MK_MATCH) {
        const got = await matchMk(
          want.map(({ it, idx }) => ({ key: String(idx), name: `${it.name} ${it.note.slice(0, 80)}`, unit: it.unit })),
          40,
          "Ish (o'rnatish, montaj, yotqizish, terish, bo'yash va h.k.) bo'lsa — null: faqat materialning/buyumning O'ZI sotib olinadigan qatorlarni bog'lang.",
        );
        for (const [k, x] of got) {
          const it = draft.items[+k];
          it.note = `${it.note} [katalog narxi: ${x.code}, mkinfo.uz${it.estimatedUnitPrice ? `; AI taklifi ${Math.round(it.estimatedUnitPrice).toLocaleString("ru-RU")} so'm edi` : ""}]`;
          it.normCode = x.code;
        }
        if (got.size)
          extraAssumptions.push({ severity: "INFO", text: `${got.size} ta material/uskuna qatoriga narx Qurilish resurslari milliy klassifikatori katalogidan (mkinfo.uz, QQSsiz o'rtacha narx) olindi.` });
      }
    } catch (e) {
      extraAssumptions.push({ severity: "CHECK", text: `Katalog narxlarini qidirish bajarilmadi: ${(e as Error).message.slice(0, 200)}` });
    }
    const bases = new Set<string>();

    const volumes = prepareVolumes(draft);
    // Chizmada ko'rsatilmagan, AI "odatda kerak" deb taklif qilgan ishlar — jamiga kirmaydi, tavsiya sifatida
    // Chizmada bor, lekin boshqa bo'lim smetasiga tegishli — ikki marta hisoblanmasin
    const elsewhere = draft.items.filter((i) => i.otherSection && i.fromDocs !== false && i.quantity > 0);
    if (elsewhere.length) {
      const by = new Map<string, typeof elsewhere>();
      for (const i of elsewhere) by.set(i.otherSection!, [...(by.get(i.otherSection!) ?? []), i]);
      extraAssumptions.push({
        severity: "CHECK",
        text: `Chizmada ko'rsatilgan, lekin boshqa bo'lim smetasiga tegishli deb smeta jamiga KIRITILMAGAN ishlar: ${[...by]
          .map(([sec, list]) => `${sec}: ${list.slice(0, 8).map((i) => `${i.name.slice(0, 50)} — ${+i.quantity.toFixed(2)} ${i.unit}`).join("; ")}${list.length > 8 ? " ..." : ""}`)
          .join(" | ")}. Agar bu bo'lim shu smetada hisoblanishi kerak bo'lsa, qatorlarni qo'lda qo'shing.`.slice(0, 2000),
      });
    }
    const suggested = draft.items.filter((i) => i.fromDocs === false && i.quantity > 0);
    if (suggested.length) {
      const est = (i: (typeof suggested)[number]) => {
        const p = book.price(i.normCode);
        return i.quantity * (p ? p.laborUnit + p.machineUnit + p.materialUnit : i.estimatedUnitPrice ?? 0);
      };
      extraAssumptions.push({
        severity: "CHECK",
        text: `Tavsiya etiladigan ishlar (chizmada ko'rsatilmagan, smeta jamiga KIRITILMAGAN; jami taxm. ${fmtSum(suggested.reduce((s, i) => s + est(i), 0))} so'm): ${suggested
          .slice(0, 12)
          .map((i) => `${i.name.slice(0, 70)} — ${+i.quantity.toFixed(2)} ${i.unit}${i.normCode ? ` (${i.normCode})` : ""}`)
          .join("; ")}${suggested.length > 12 ? " ..." : ""}. Kerak bo'lsa asosini yozib qo'lda qo'shing.`.slice(0, 2000),
      });
    }
    const priced: PricedItem[] = draft.items
      .filter((i) => i.fromDocs !== false && !i.otherSection)
      .map((i) => ({ ...i, ...volumes.resolve(i.formula, i.quantity) }))
      .filter((i) => Number.isFinite(i.quantity) && i.quantity > 0)
      .map((i, idx) => {
        const priced = book.price(i.normCode);
        const confidence = Math.max(0, Math.min(1, i.confidence));
        const aiSection = sectionCodes.has(i.section) ? i.section : "OTHER";
        const base = {
          order: idx,
          section: aiSection,
          name: i.name.slice(0, 300),
          unit: i.unit.slice(0, 20),
          quantity: i.quantity,
          formula: i.formula,
          source: i.source.slice(0, 300),
        };
        if (priced) {
          bases.add(priced.base);
          return {
            ...base,
            section: priced.section ?? aiSection,
            name: priced.name.slice(0, 300),
            unit: priced.unit,
            normCode: priced.code,
            kind: priced.code.startsWith("MK-") && (i.kind === "EQUIPMENT" || i.kind === "CABLE") ? i.kind : priced.kind,
            laborUnit: priced.laborUnit,
            machineUnit: priced.machineUnit,
            materialUnit: priced.materialUnit,
            confidence,
            note: i.note.slice(0, 500),
          };
        }
        // Me'yor topilmadi: AI taxminiy narxi (bo'lsa) yoki 0 — har holda tekshiruvga belgilanadi
        const price = i.estimatedUnitPrice && i.estimatedUnitPrice > 0 ? i.estimatedUnitPrice : 0;
        if (price) bases.add("AI taxminiy narxlari");
        extraAssumptions.push({
          text: price
            ? `"${base.name}" uchun me'yoriy bazada pozitsiya topilmadi${i.normCode ? ` (kod ${i.normCode})` : ""} — AI taxminiy narxi ishlatildi (${Math.round(price).toLocaleString("ru-RU")} so'm/${base.unit}).`
            : `"${base.name}" uchun narx topilmadi — qo'lda narx kiriting.`,
          severity: price ? "CHECK" : "RISK",
        });
        return {
          ...base,
          normCode: null,
          kind: i.kind ?? "WORK",
          laborUnit: 0,
          machineUnit: 0,
          materialUnit: price,
          confidence: Math.min(confidence, 0.4),
          note: `${i.note} [AI taxminiy narx]`.slice(0, 500),
        };
      });

    const comp = addCompanions(priced, book);
    for (const a of comp.added) if (a.normCode) bases.add(book.price(a.normCode)!.base);
    extraAssumptions.push(...comp.notes);
    const items = [...priced, ...comp.added].map((i, idx) => ({ ...i, order: idx }));

    // AI taxminiy narxli qatorlar: LLM mahalliy narxlarni yaxshi bilmaydi va qimmat uskunada ko'p adashadi
    // (benchmark: ko'targich 200 mln, haqiqiy smetada yo'q). Smetaning 10% idan katta bo'lsa — narx jamiga KIRMAYDI,
    // qator "narx kiriting" bilan qoladi; AI taklif qilgan narx izohda va farazda ko'rsatiladi.
    const allCost = items.reduce((s, i) => s + lineCost(i), 0);
    const bigAi = new Set(items.filter((i) => !i.normCode && allCost > 0 && lineCost(i) / allCost > 0.1));
    const aiCost = items.filter((i) => !i.normCode && !bigAi.has(i)).reduce((s, i) => s + lineCost(i), 0);
    const restCost = allCost - [...bigAi].reduce((s, i) => s + lineCost(i), 0);
    if (bigAi.size)
      extraAssumptions.push({
        severity: "RISK",
        text: `AI taxminiy narxi juda katta bo'lgan ${bigAi.size} ta qator smeta jamiga KIRITILMADI (narx 0): ${[...bigAi]
          .map((i) => `${i.name.slice(0, 60)} — AI taklifi ${fmtSum(lineCost(i))} so'm`)
          .join("; ")}. Kerak bo'lsa tijorat taklifi yoki joriy narx asosida narx kiriting.`,
      });
    else if (restCost > 0 && aiCost / restCost > 0.25)
      extraAssumptions.push({
        severity: "RISK",
        text: `AI taxminiy narxli qatorlar smetaning ${Math.round((aiCost / restCost) * 100)}% ini tashkil qiladi — bu narxlarni tijorat taklifi yoki joriy resurs narxlari bilan almashtiring.`,
      });
    for (const i of bigAi) {
      // "... AI taxminiy narxi ishlatildi" farazi endi noto'g'ri — RISK farazi o'rnini bosadi
      const stale = extraAssumptions.findIndex((a) => a.text.startsWith(`"${i.name}" uchun me'yoriy bazada`));
      if (stale >= 0) extraAssumptions.splice(stale, 1);
      i.note = `${i.note} | AI narxi ${fmtSum(i.materialUnit)} so'm/${i.unit} — juda katta, jamiga kiritilmadi: narx kiriting`.slice(0, 500);
      i.materialUnit = 0;
      i.confidence = Math.min(i.confidence, 0.2);
    }

    const vol = volumes.finish();
    extraAssumptions.push(...vol.notes);
    if (items.length && vol.withFormula < items.length / 2)
      extraAssumptions.push({ severity: "CHECK", text: `Hajmlar hisobi to'liq emas: ${items.length - vol.withFormula} ta pozitsiyada formula yo'q — ekspertiza uchun hajm asosini kiriting.` });

    // AI taklif qilgan ish sharoiti — avtomatik qo'llanmaydi (pulga ta'sir qiladi, asos kerak), tekshirish uchun faraz
    const sug = conditionOf(draft.condition?.code?.trim());
    if (sug && sug.set === condSetFor(project.workType))
      extraAssumptions.push({
        severity: "CHECK",
        text: `Ish sharoiti koeffitsiyenti tavsiya etiladi: SRN 4.02.00-25 ${sug.set === "NEW" ? "3" : "5"}-ilova ${sug.ref}-b. ×${sug.k} (${sug.name}). Dalil: ${(draft.condition?.reason ?? "").slice(0, 300) || "—"}. To'g'ri bo'lsa — "Ish sharoiti koeffitsiyenti" panelida qo'llang va QTL asosini yozing.`,
      });
    const last = await prisma.estimate.findFirst({ where: { projectId }, orderBy: { version: "desc" } });
    // Cp: oldingi versiyada sozlangan bo'lsa — o'tadi. Aks holda avtomatik QO'LLANMAYDI (ekspertizadan o'tgan Angor smetasida
    // alohida qator yo'q — pudratchi % ichida bo'lishi mumkin, ikki marta hisoblash xavfi), faqat tavsiya faraz sifatida.
    const carried = !!last && !!(last.tempType || last.winterType || last.winterRegion || last.winterDays != null);
    const cpSet: CpSettings = carried
      ? { tempType: last!.tempType, tempManual: last!.tempManual, winterType: last!.winterType, winterManual: last!.winterManual, winterNet: last!.winterNet, winterRegion: last!.winterRegion, winterDays: last!.winterDays }
      : { ...defaultCpSettings(project), tempType: "", winterType: "" };
    const cp = resolveCp(project, cpSet);
    if (!carried) {
      const rec = resolveCp(project, defaultCpSettings(project));
      if (rec.tempPct || rec.winterPct)
        extraAssumptions.push({
          severity: "CHECK",
          text: `Cp (ShNK 4.01.16-09) qo'shilmagan. Me'yor bo'yicha tavsiya: vaqtinchalik bino ${rec.tempPct}%, qishki xarajat ${rec.winterPct}% (uskunasiz qurilish-montaj xarajatidan). Buyurtmachi/ekspertiza talab qilsa va pudratchi xarajatlari foizi ichida bo'lmasa — "Vaqtinchalik bino va qishki xarajat" panelida qo'llang.`,
        });
    }
    const estimate = await prisma.estimate.create({
      data: {
        projectId,
        version: (last?.version ?? 0) + 1,
        engine,
        summary: draft.summary,
        ...DEFAULT_RATES,
        // ish sharoiti obyektga bog'liq — oldingi versiyadan o'tadi (ish turi o'zgarmagan bo'lsa)
        ...(last && conditionOf(last.condMain || splitCodes(last.condExtra)[0])?.set === condSetFor(project.workType)
          ? { condMain: last.condMain, condExtra: last.condExtra, condReason: last.condReason }
          : {}),
        ...cpSet,
        cpTempPct: cp.tempPct,
        cpWinterPct: cp.winterPct,
        regionCoef: book.targetCoef,
        priceBase: [...bases].join(" · ").slice(0, 300),
        items: { create: items },
        vars: { create: volumes.vars },
        assumptions: {
          create: [...draft.assumptions, ...extraAssumptions].map((a) => ({ text: a.text, severity: a.severity })),
        },
      },
    });
    await prisma.project.update({ where: { id: projectId }, data: { status: "READY" } });
    return estimate;
  } catch (err) {
    const message = err instanceof Error ? err.message : "Noma'lum xato";
    console.error("[smeta] generateEstimate failed", err);
    await prisma.project.update({ where: { id: projectId }, data: { status: "FAILED", errorMessage: message } });
    throw err;
  }
}
