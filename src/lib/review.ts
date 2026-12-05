/**
 * Smeta uchun javobgarlik va tekshiruv (3 yo'l):
 *  - Broker: tender uchun taxminiy smeta, tasdiq yo'q.
 *  - Pro: smetachi (foydalanuvchi) o'zi tekshirib tasdiqlaydi → SELF, javobgarlik tuzuvchida.
 *  - Pro Max: smeta platforma smetachisiga yuboriladi → PENDING ("moderator tekshiruvida") → APPROVED yoki RETURNED (izoh bilan).
 * SELF / PENDING / APPROVED holatida smeta qulflanadi (tahrirlash uchun "qayta ochish" — tasdiq bekor bo'ladi).
 * Toza modul (client ham ishlatadi).
 */

export type ReviewStatus = "" | "SELF" | "PENDING" | "APPROVED" | "RETURNED";

export const REVIEW_LABEL: Record<string, string> = {
  "": "Qoralama",
  SELF: "Tuzuvchi tasdiqlagan",
  PENDING: "Moderator tekshiruvida",
  APPROVED: "Smetachi tasdiqlagan",
  RETURNED: "Tuzatish uchun qaytarilgan",
};

export const REVIEW_CLS: Record<string, string> = {
  "": "bg-slate-100 text-slate-600",
  SELF: "bg-blue-100 text-blue-800",
  PENDING: "bg-amber-100 text-amber-800",
  APPROVED: "bg-green-100 text-green-800",
  RETURNED: "bg-red-100 text-red-800",
};

/** Bu holatda smetani tahrirlab bo'lmaydi */
export const isLocked = (status?: string | null) => status === "SELF" || status === "PENDING" || status === "APPROVED";

export const isReviewer = (role?: string | null) => role === "ADMIN" || role === "MODERATOR";

export function assertEditable(est: { reviewStatus?: string | null }) {
  if (est.reviewStatus === "PENDING") throw new Error("Smeta moderator tekshiruvida — tahrirlab bo'lmaydi. Kerak bo'lsa tekshiruvdan qaytarib oling.");
  if (isLocked(est.reviewStatus)) throw new Error("Smeta tasdiqlangan — tahrirlash uchun avval \"Qayta ochish\" ni bosing (tasdiq bekor bo'ladi).");
}

/** Eksport sarlavhasi uchun javobgarlik qatori */
export function reviewLine(e: { reviewStatus?: string | null; reviewerName?: string | null; reviewedAt?: Date | null; reviewNote?: string | null }) {
  const d = e.reviewedAt ? e.reviewedAt.toLocaleDateString("ru-RU") : "";
  switch (e.reviewStatus) {
    case "APPROVED":
      return `TASDIQLANDI: Smeta AI smetachisi ${e.reviewerName || ""}, ${d}${e.reviewNote ? ` — ${e.reviewNote}` : ""}`;
    case "SELF":
      return `Tuzuvchi tomonidan tekshirildi va tasdiqlandi: ${e.reviewerName || ""}, ${d} (javobgarlik tuzuvchida)`;
    case "PENDING":
      return "TASDIQLANMAGAN — moderator tekshiruvida";
    default:
      return "Tasdiqlanmagan qoralama — mutaxassis tekshiruvi talab qilinadi";
  }
}
