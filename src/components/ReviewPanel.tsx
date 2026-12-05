"use client";
import { useState, useTransition } from "react";
import { ShieldCheck } from "lucide-react";
import { decideReviewAction, reopenEstimateAction, selfApproveAction, submitForReviewAction } from "@/app/actions/review";
import { REVIEW_CLS, REVIEW_LABEL } from "@/lib/review";

/** Smeta javobgarligi: Pro — o'zi tasdiqlaydi, Pro Max — platforma smetachisi tasdiqlaydi. */
export function ReviewPanel({
  estimateId,
  status,
  note,
  reviewerName,
  reviewedAt,
  viewer,
  canSelf,
  canSubmit,
  reviewsLeft,
  isLatest,
  canDecide,
}: {
  estimateId: string;
  status: string;
  note: string;
  reviewerName: string;
  reviewedAt: string | null;
  viewer: "owner" | "reviewer";
  canSelf: boolean;
  canSubmit: boolean;
  reviewsLeft: number | null;
  isLatest: boolean;
  /** platforma smetachisi (MODERATOR/ADMIN) */
  canDecide: boolean;
}) {
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [agree, setAgree] = useState(false);
  const [text, setText] = useState("");
  const run = (fn: () => Promise<void>) =>
    start(async () => {
      try {
        await fn();
        setError(null);
      } catch (e) {
        setError(e instanceof Error ? e.message : "Xato");
      }
    });

  return (
    <div className="card space-y-2 text-sm">
      <h2 className="flex items-center gap-2 font-bold"><ShieldCheck className="h-4 w-4 text-brand-600" /> Tasdiq va javobgarlik</h2>
      <span className={`inline-block rounded-full px-2.5 py-0.5 text-xs font-semibold ${REVIEW_CLS[status] ?? REVIEW_CLS[""]}`}>{REVIEW_LABEL[status] ?? status}</span>
      {(status === "SELF" || status === "APPROVED") && (
        <p className="text-xs text-slate-600">
          {status === "APPROVED" ? "Smeta AI smetachisi" : "Tuzuvchi"}: <b>{reviewerName}</b>{reviewedAt ? `, ${reviewedAt}` : ""}.
          {status === "SELF" ? " Javobgarlik tuzuvchida." : " Eksportda tasdiq belgisi chiqadi."}
        </p>
      )}
      {note && (status === "RETURNED" || status === "APPROVED") && (
        <div className={`whitespace-pre-wrap rounded-lg p-2 text-xs ${status === "RETURNED" ? "bg-red-50 text-red-800" : "bg-green-50 text-green-800"}`}>
          <b>Smetachi izohi{reviewerName ? ` (${reviewerName})` : ""}:</b> {note}
        </div>
      )}

      {viewer === "owner" && isLatest && (
        <>
          {(status === "" || status === "RETURNED") && (
            <div className="space-y-2">
              {canSubmit && (
                <>
                  <button disabled={pending} onClick={() => run(() => submitForReviewAction(estimateId))} className="btn-primary w-full justify-center">
                    {status === "RETURNED" ? "Tuzatildi — qayta yuborish" : "Smetachiga tasdiqlashga yuborish"}
                  </button>
                  {reviewsLeft != null && <p className="text-xs text-slate-500">Bu oy qolgan tekshiruvlar: {reviewsLeft}</p>}
                </>
              )}
              {canSelf && !canSubmit && (
                <>
                  <label className="flex items-start gap-1.5 text-xs text-slate-700">
                    <input type="checkbox" className="mt-0.5" checked={agree} onChange={(e) => setAgree(e.target.checked)} />
                    <span>Smetani (hajmlar, me&apos;yorlar, narxlar, koeffitsiyentlar) o&apos;zim tekshirdim va uning to&apos;g&apos;riligi uchun javobgarlikni o&apos;z zimmamga olaman.</span>
                  </label>
                  <button disabled={pending || !agree} onClick={() => run(() => selfApproveAction(estimateId))} className="btn-primary w-full justify-center">Tasdiqlayman</button>
                  <p className="text-xs text-slate-500">Smetani Smeta AI smetachisi tekshirib tasdiqlashi kerak bo&apos;lsa — Pro Max tarifi.</p>
                </>
              )}
              {!canSelf && !canSubmit && (
                <p className="text-xs text-slate-500">Taxminiy (tender) smeta. Tasdiqlash: Pro — o&apos;zingiz, Pro Max — Smeta AI smetachisi.</p>
              )}
            </div>
          )}
          {status === "PENDING" && (
            <>
              <p className="text-xs text-slate-600">Smetachi ko&apos;rib chiqmoqda. Bu vaqtda smetani tahrirlab bo&apos;lmaydi.</p>
              <button disabled={pending} onClick={() => run(() => reopenEstimateAction(estimateId))} className="btn-ghost w-full justify-center border border-slate-300">Tekshiruvdan qaytarib olish</button>
            </>
          )}
          {(status === "SELF" || status === "APPROVED") && (
            <button
              disabled={pending}
              onClick={() => { if (confirm("Tasdiq bekor bo'ladi. Davom etasizmi?")) run(() => reopenEstimateAction(estimateId)); }}
              className="btn-ghost w-full justify-center border border-slate-300"
            >
              Tahrirlash uchun qayta ochish
            </button>
          )}
        </>
      )}

      {canDecide && status === "PENDING" && (
        <div className="space-y-2">
          <textarea value={text} onChange={(e) => setText(e.target.value)} rows={4} className="input text-xs" placeholder="Izoh: nima tuzatilishi kerak (qaytarishda majburiy) yoki tasdiq izohi" />
          <div className="flex gap-2">
            <button disabled={pending} onClick={() => run(async () => { await decideReviewAction(estimateId, "APPROVED", text); setText(""); })} className="btn-primary flex-1 justify-center">Tasdiqlash</button>
            <button disabled={pending} onClick={() => run(async () => { await decideReviewAction(estimateId, "RETURNED", text); setText(""); })} className="btn-ghost flex-1 justify-center border border-red-300 text-red-700">Qaytarish</button>
          </div>
        </div>
      )}
      {error && <p className="text-xs text-red-600">{error}</p>}
    </div>
  );
}
