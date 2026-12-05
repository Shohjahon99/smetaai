import "server-only";
import { prisma } from "../db";
import { SECTIONS } from "../catalog";
import { DEFAULT_RATES } from "../calc";
import { loadPriceBook } from "../pricing";
import { documentsToBlocks, documentsToChatParts } from "./input";
import { runClaude } from "./claude";
import { runDeepseek } from "./deepseek";
import { runDemo } from "./demo";
import { activeEngine } from "./provider";
import type { Draft, DraftAssumption, ProjectInput } from "./types";
import { evalFormula, evalVars, NAME_RE, RESERVED } from "../formula";
import { condSetFor, conditionOf, splitCodes } from "../conditions";
import { defaultCpSettings, resolveCp, type CpSettings } from "../overheads";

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
    const engine = activeEngine();
    const inputWarnings: DraftAssumption[] = [];
    let draft: Draft;
    if (engine === "CLAUDE") {
      const { blocks } = await documentsToBlocks(project.documents);
      draft = await runClaude(input, blocks);
    } else if (engine === "DEEPSEEK") {
      const { parts, warnings } = await documentsToChatParts(project.documents);
      warnings.forEach((text) => inputWarnings.push({ text, severity: "RISK" }));
      draft = await runDeepseek(input, parts);
    } else {
      const { textForDemo } = await documentsToBlocks(project.documents);
      draft = runDemo(input, textForDemo);
    }

    const book = await loadPriceBook(project.region);
    const sectionCodes = new Set(SECTIONS.map((s) => s.code));
    const extraAssumptions: DraftAssumption[] = [...inputWarnings];
    const bases = new Set<string>();

    const volumes = prepareVolumes(draft);
    const items = draft.items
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
            kind: priced.kind,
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
