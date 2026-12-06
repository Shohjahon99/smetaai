import Link from "next/link";
import { notFound } from "next/navigation";
import { AlertTriangle, CheckCircle2, Download, FileText, Info, Lock, Stamp, Trash2 } from "lucide-react";
import { requireUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { RATE_FIELDS, computeTotals, tenderStrategy } from "@/lib/calc";
import { catalogOptions } from "@/lib/pricing";
import { fmtSum } from "@/lib/format";
import { OBJECT_TYPES, REGIONS, SECTIONS, WORK_TYPES, labelOf } from "@/lib/catalog";
import { deleteProjectAction, updateRatesAction } from "@/app/actions/project";
import { GenerateButton } from "@/components/GenerateButton";
import { EstimateTable } from "@/components/EstimateTable";
import { PriceRulePanel } from "@/components/PriceRulePanel";
import { TenderPanel } from "@/components/TenderPanel";
import { ENGINE_LABEL } from "@/lib/ai/provider";
import { effectivePlan, usageThisMonth } from "@/lib/plans";
import { ReviewPanel } from "@/components/ReviewPanel";
import { isLocked, isReviewer, REVIEW_CLS, REVIEW_LABEL } from "@/lib/review";
import { marketStats } from "@/lib/tender-market";
import { MarketPanel } from "@/components/MarketPanel";
import { VolumePanel } from "@/components/VolumePanel";
import { ConditionsPanel } from "@/components/ConditionsPanel";
import { CpPanel } from "@/components/CpPanel";
import { condSetFor } from "@/lib/conditions";
import { parse, varsOf } from "@/lib/formula";

const SEVERITY = {
  RISK: { icon: AlertTriangle, cls: "border-red-200 bg-red-50 text-red-800", label: "Xavf" },
  CHECK: { icon: Info, cls: "border-amber-200 bg-amber-50 text-amber-800", label: "Tekshiring" },
  INFO: { icon: CheckCircle2, cls: "border-slate-200 bg-slate-50 text-slate-700", label: "Ma'lumot" },
} as const;

export default async function ProjectPage({
  params,
  searchParams,
}: {
  params: { id: string };
  searchParams: { autostart?: string; v?: string };
}) {
  const user = await requireUser();
  const me = await prisma.user.findUniqueOrThrow({ where: { id: user.id }, select: { role: true } });
  const reviewer = isReviewer(me.role);
  // platforma smetachisi tekshiruvga yuborilgan loyihalarni ko'radi (faqat o'qish)
  const project = await prisma.project.findFirst({
    where: {
      id: params.id,
      OR: [{ ownerId: user.id }, ...(reviewer ? [{ estimates: { some: { submittedAt: { not: null } } } }] : [])],
    },
    include: {
      documents: { orderBy: { createdAt: "asc" } },
      tender: true,
      estimates: { orderBy: { version: "desc" }, select: { id: true, version: true, createdAt: true, engine: true } },
    },
  });
  if (!project) notFound();

  const selected = searchParams.v ? project.estimates.find((e) => e.version === Number(searchParams.v)) : project.estimates[0];
  const estimate = selected
    ? await prisma.estimate.findUnique({
        where: { id: selected.id },
        include: { items: { orderBy: { order: "asc" } }, assumptions: true, vars: { orderBy: [{ order: "asc" }, { name: "asc" }] } },
      })
    : null;
  const isLatest = !!estimate && estimate.id === project.estimates[0]?.id;
  const isOwner = project.ownerId === user.id;
  // tahrirlash: faqat egasi, oxirgi versiya, tasdiqlanmagan / tekshiruvda emas
  const editable = isOwner && isLatest && !isLocked(estimate?.reviewStatus);
  const norms = await catalogOptions();
  const totals = estimate ? computeTotals(estimate.items, estimate) : null;
  // smeta sharoit koeffitsiyentining ta'siri (pozitsiya koeffitsiyentlari ikkalasida ham bor)
  const condEffect = estimate && totals ? totals.total - computeTotals(estimate.items, { ...estimate, condMain: "", condExtra: "" }).total : 0;
  const laborDelta = estimate && totals && estimate.laborK !== 1 ? totals.total - computeTotals(estimate.items, { ...estimate, laborK: 1 }).total : 0;
  const condSet = condSetFor(project.workType);
  const [{ plan, unlimited }, owner, used] = await Promise.all([
    effectivePlan(user.id),
    prisma.user.findUniqueOrThrow({ where: { id: user.id }, select: { ownOverheadPct: true, ownProfitPct: true } }),
    usageThisMonth(user.id),
  ]);
  const breakevenPct = owner.ownOverheadPct ?? undefined;
  const strategy = estimate && totals ? tenderStrategy(estimate.items, estimate, project.tender?.discountPct ?? 5, breakevenPct) : null;
  const market = project.mode === "BROKER" && plan.tenderData ? await marketStats(project.objectType, project.workType, project.region) : null;
  // har o'lcham nechta pozitsiya formulasida ishlatilgani
  const usage: Record<string, number> = {};
  for (const it of estimate?.items ?? []) {
    if (!it.formula) continue;
    try { for (const n of varsOf(parse(it.formula))) usage[n] = (usage[n] ?? 0) + 1; } catch { /* buzilgan formula */ }
  }
  const lowConfidence = estimate?.items.filter((i) => i.confidence < 0.5 && !i.manual).length ?? 0;

  return (
    <div className="space-y-6">
      {/* Sarlavha */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <Link href="/dashboard" className="text-sm text-slate-500 hover:text-brand-600">← Loyihalar</Link>
          <h1 className="mt-1 text-2xl font-bold">{project.name}</h1>
          <p className="mt-1 text-sm text-slate-600">
            <span className={`mr-2 rounded px-2 py-0.5 text-xs font-bold ${project.mode === "PRO" ? "bg-brand-100 text-brand-700" : "bg-amber-100 text-amber-700"}`}>
              {project.mode === "PRO" ? "PRO SMETA" : "TENDER SMETA"}
            </span>
            {labelOf(OBJECT_TYPES, project.objectType)} · {labelOf(WORK_TYPES, project.workType)} · {labelOf(REGIONS, project.region)}
            {project.area ? ` · ${project.area} m²` : ""}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {estimate && (
            <a href={`/api/projects/${project.id}/export?v=${estimate.version}`} className="btn-primary">
              <Download className="h-4 w-4" /> Excel yuklab olish
            </a>
          )}
          {estimate && (plan.officialForms ? (
            <a href={`/api/projects/${project.id}/export?v=${estimate.version}&form=official`} className="btn-ghost border border-slate-300"
              title="Сводный расчет, объектная смета, Форма 5 (ЛРВ), ресурсная смета">
              <Stamp className="h-4 w-4" /> Rasmiy shakllar
            </a>
          ) : (
            <Link href="/tarif" className="btn-ghost border border-dashed border-slate-300 text-slate-500" title="Forma 5, resurs smetasi, obyekt va yig'ma smeta — Pro tarifida">
              <Lock className="h-4 w-4" /> Rasmiy shakllar (Pro)
            </Link>
          ))}
          {isOwner && (
            <form action={deleteProjectAction.bind(null, project.id)}>
              <button className="btn-ghost px-2" title="Loyihani o'chirish"><Trash2 className="h-4 w-4" /></button>
            </form>
          )}
        </div>
      </div>

      {isOwner ? (
        <GenerateButton
          projectId={project.id}
          autostart={searchParams.autostart === "1"}
          hasEstimate={project.estimates.length > 0}
          processing={project.status === "PROCESSING"}
          mode={project.mode}
          docCount={project.documents.length}
        />
      ) : (
        <p className="rounded-lg bg-amber-50 p-3 text-sm text-amber-900">Siz bu smetani platforma smetachisi sifatida ko&apos;ryapsiz (faqat o&apos;qish). Qaror — o&apos;ng paneldagi &quot;Tasdiq va javobgarlik&quot; bo&apos;limida.</p>
      )}
      {project.status === "FAILED" && project.errorMessage && (
        <p className="rounded-lg bg-red-50 p-3 text-sm text-red-700">Oxirgi urinish xatosi: {project.errorMessage}</p>
      )}

      {estimate && totals && (
        <div className="grid gap-6 lg:grid-cols-[1fr_340px]">
          <div className="min-w-0 space-y-6">
            {/* Xulosa */}
            <div className="card">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-sm text-slate-500">
                  Versiya:
                  {project.estimates.map((e) => (
                    <Link
                      key={e.id}
                      href={`/projects/${project.id}?v=${e.version}`}
                      className={`rounded px-2 py-0.5 ${e.id === estimate.id ? "bg-brand-600 text-white" : "bg-slate-100 hover:bg-slate-200"}`}
                    >
                      v{e.version}
                    </Link>
                  ))}
                </div>
                <span className="text-xs text-slate-500">
                  {ENGINE_LABEL[estimate.engine] ?? estimate.engine} · Narxlar: {estimate.priceBase || "—"}
                </span>
              </div>
              <p className="mt-3 text-slate-700">{estimate.summary}</p>
              {lowConfidence > 0 && (
                <p className="mt-2 text-sm text-amber-700">⚠ {lowConfidence} ta pozitsiyada AI ishonchi past — qizil belgilanganlarni tekshiring.</p>
              )}
              {!isLatest && <p className="mt-2 text-sm text-slate-500">Bu eski versiya — faqat ko'rish uchun.</p>}
              {isOwner && isLatest && isLocked(estimate.reviewStatus) && (
                <p className="mt-2 text-sm text-slate-600">
                  <span className={`mr-1 rounded px-1.5 py-0.5 text-xs font-semibold ${REVIEW_CLS[estimate.reviewStatus]}`}>{REVIEW_LABEL[estimate.reviewStatus]}</span>
                  — smeta qulflangan. Tahrirlash uchun o&apos;ng paneldan qayta oching.
                </p>
              )}
            </div>

            <VolumePanel
              estimateId={estimate.id}
              readOnly={!editable}
              usage={usage}
              vars={estimate.vars.map((v) => ({ id: v.id, name: v.name, expr: v.expr, unit: v.unit, description: v.description, source: v.source }))}
            />

            <EstimateTable
              estimateId={estimate.id}
              sections={SECTIONS}
              norms={norms}
              readOnly={!editable}
              vars={estimate.vars.map((v) => ({ name: v.name, expr: v.expr }))}
              rows={estimate.items.map((i) => ({
                id: i.id, section: i.section, kind: i.kind, name: i.name, unit: i.unit, quantity: i.quantity, normCode: i.normCode,
                laborUnit: i.laborUnit, machineUnit: i.machineUnit, materialUnit: i.materialUnit,
                confidence: i.confidence, source: i.source, note: i.note, manual: i.manual, formula: i.formula,
                condOff: i.condOff, demolition: i.demolition, special: i.special,
              }))}
              cond={{ condMain: estimate.condMain, condExtra: estimate.condExtra, laborK: estimate.laborK }}
              repair={condSet === "REPAIR"}
            />

            {/* AI farazlari (TZ F-04, 8-qadam) */}
            <div className="card">
              <h2 className="mb-3 font-bold">AI farazlari va tekshirish kerak bo'lgan joylar</h2>
              <ul className="space-y-2">
                {estimate.assumptions
                  .sort((a, b) => ["RISK", "CHECK", "INFO"].indexOf(a.severity) - ["RISK", "CHECK", "INFO"].indexOf(b.severity))
                  .map((a) => {
                    const s = SEVERITY[a.severity as keyof typeof SEVERITY] ?? SEVERITY.INFO;
                    return (
                      <li key={a.id} className={`flex gap-2 rounded-lg border p-2.5 text-sm ${s.cls}`}>
                        <s.icon className="mt-0.5 h-4 w-4 shrink-0" />
                        <span><b>{s.label}:</b> {a.text}</span>
                      </li>
                    );
                  })}
              </ul>
            </div>
          </div>

          {/* O'ng panel */}
          <aside className="space-y-6">
            <ReviewPanel
              estimateId={estimate.id}
              status={estimate.reviewStatus}
              note={estimate.reviewNote}
              reviewerName={estimate.reviewerName}
              reviewedAt={estimate.reviewedAt ? estimate.reviewedAt.toLocaleString("ru-RU") : null}
              viewer={isOwner ? "owner" : "reviewer"}
              canSelf={plan.officialForms}
              canSubmit={plan.reviews > 0}
              reviewsLeft={unlimited ? null : Math.max(0, plan.reviews - used.reviews)}
              isLatest={isLatest}
              canDecide={reviewer}
            />

            <div className="card">
              <h2 className="mb-3 font-bold">Jami hisob</h2>
              <dl className="space-y-1.5 text-sm">
                <Line label="Ish haqi" v={totals.labor} />
                <Line label="Mashina-mexanizmlar" v={totals.machine} />
                <Line label={`Materiallar (+${estimate.transportMatPct}% transport)`} v={totals.material + totals.transportMat} />
                {totals.cable > 0 && <Line label={`Kabel mahsulotlari (+${estimate.transportCablePct}%)`} v={totals.cable + totals.transportCable} />}
                {totals.equipment > 0 && <Line label={`Uskunalar (+${estimate.transportEquipPct}%)`} v={totals.equipment + totals.transportEquip} />}
                <Line label="To'g'ridan-to'g'ri xarajatlar" v={totals.direct} strong />
                {totals.tempBuild > 0 && <Line label={`Vaqtinchalik bino (${estimate.cpTempPct}%)`} v={totals.tempBuild} hint="ShNK 4.09.06, uskunasiz qismdan" />}
                {totals.winter > 0 && <Line label={`Qishki xarajat (${estimate.cpWinterPct}%)`} v={totals.winter} hint="ShNK 4.07.01-19, uskunasiz qismdan" />}
                <Line label={`Pudratchi xarajatlari (${estimate.contractorPct}%)`} v={totals.contractor} hint={(totals.cp > 0 ? "Uskunasiz qism + Cp dan" : "Uskunasiz qismdan") + (estimate.priceRule ? " · VMQ 583" : "")} />
                {totals.prod > 0 && <Line label={`Qo'shimcha ishlab chiqarish xarajatlari (${estimate.prodPct}%)`} v={totals.prod} hint="VMQ 583, uskunasiz qism + Cp dan" />}
                <Line label={`Sug'urta (${estimate.insurancePct}%)`} v={totals.insurance} />
                {totals.customer > 0 && <Line label={`Buyurtmachi xarajatlari (${estimate.customerPct}%)`} v={totals.customer} />}
                {totals.contingency > 0 && <Line label={`Kutilmagan xarajatlar (${estimate.contingencyPct}%)`} v={totals.contingency} />}
                <Line label="QQSsiz jami" v={totals.beforeVat} strong />
                <Line label={`QQS (${estimate.vatPct}%)`} v={totals.vat} />
                <div className="flex justify-between border-t-2 border-brand-700 pt-2 text-lg font-bold text-brand-900"><dt>JAMI</dt><dd>{fmtSum(totals.total)}</dd></div>
                {project.area && <div className="flex justify-between text-slate-600"><dt>1 m² narxi</dt><dd>{fmtSum(totals.total / project.area)}</dd></div>}
              </dl>
              {editable && (
                <details className="mt-4 text-sm">
                  <summary className="cursor-pointer text-brand-600">Ustama foizlarini o'zgartirish</summary>
                  <form action={updateRatesAction.bind(null, estimate.id)} className="mt-3 grid grid-cols-2 gap-2">
                    {RATE_FIELDS.map(({ key, label }) => (
                      <label key={key} className="text-xs text-slate-600">{label}
                        <input name={key} defaultValue={estimate[key]} className="input mt-0.5" />
                      </label>
                    ))}
                    <button className="btn-ghost col-span-2">Qayta hisoblash</button>
                  </form>
                  <p className="mt-2 text-xs text-slate-500">
                    Standart foizlar ekspertizadan o'tgan yig'ma smeta amaliyotidan: transport 5 / 1.5 / 2%, pudratchi 17%, sug'urta 0.32%, QQS 12%.
                    Buyurtmachi xarajatlari faqat asos (hujjat) bo'lsa kiritiladi.
                  </p>
                </details>
              )}
            </div>

            <PriceRulePanel
              estimateId={estimate.id}
              priceRule={estimate.priceRule}
              prodPct={estimate.prodPct}
              laborRate={estimate.laborRate}
              laborK={estimate.laborK}
              laborDelta={laborDelta}
              readOnly={!editable}
            />

            <ConditionsPanel
              estimateId={estimate.id}
              set={condSet}
              condMain={estimate.condMain}
              condExtra={estimate.condExtra}
              condReason={estimate.condReason}
              effect={condEffect}
              readOnly={!editable}
            />

            <CpPanel
              key={`${estimate.id}-${estimate.tempType}-${estimate.winterType}-${estimate.tempManual}-${estimate.winterManual}-${estimate.winterNet}-${estimate.winterRegion}-${estimate.winterDays}`}
              estimateId={estimate.id}
              project={{ objectType: project.objectType, workType: project.workType, region: project.region }}
              settings={{
                tempType: estimate.tempType, tempManual: estimate.tempManual, winterType: estimate.winterType, winterManual: estimate.winterManual,
                winterNet: estimate.winterNet, winterRegion: estimate.winterRegion, winterDays: estimate.winterDays,
              }}
              tempSum={totals.tempBuild}
              winterSum={totals.winter}
              readOnly={!editable}
            />

            {isOwner && project.mode === "BROKER" && strategy && (
              <TenderPanel
                projectId={project.id}
                total={totals.total}
                minimum={strategy.minimum}
                area={project.area}
                tender={project.tender}
                breakevenPct={owner.ownOverheadPct}
                profitPct={owner.ownProfitPct}
              />
            )}
            {project.mode === "BROKER" && totals && (
              <MarketPanel stats={market} locked={!plan.tenderData} total={totals.total} area={project.area} />
            )}

            <div className="card">
              <h2 className="mb-2 font-bold">Hujjatlar</h2>
              {project.documents.length === 0 ? (
                <p className="text-sm text-slate-500">Hujjat yuklanmagan — smeta tavsif asosida tuzilgan.</p>
              ) : (
                <ul className="space-y-1 text-sm">
                  {project.documents.map((d) => (
                    <li key={d.id} className="flex items-center gap-2"><FileText className="h-4 w-4 text-slate-400" />{d.fileName}</li>
                  ))}
                </ul>
              )}
              {project.description && <p className="mt-3 border-t border-slate-100 pt-3 text-sm text-slate-600">{project.description}</p>}
            </div>
          </aside>
        </div>
      )}
    </div>
  );
}

function Line({ label, v, strong, hint }: { label: string; v: number; strong?: boolean; hint?: string }) {
  return (
    <div className={`flex justify-between gap-3 ${strong ? "border-t border-slate-200 pt-1.5 font-semibold" : ""}`} title={hint}>
      <dt className={strong ? "" : "text-slate-600"}>{label}</dt>
      <dd className="whitespace-nowrap">{fmtSum(v)}</dd>
    </div>
  );
}
