import "server-only";
import { prisma } from "./db";

/**
 * O'tgan tenderlar bozori: shu turdagi obyekt/ishlar bo'yicha g'olib narxlari.
 * Manba — TenderResult jadvali (admin qo'lda yoki Excel/CSV orqali kiritadi; etender.uzex.uz bayonnomalari).
 * Hudud bo'yicha kamida 3 ta namuna bo'lsa shu hudud, aks holda butun respublika olinadi.
 */
export interface MarketStats {
  scope: "REGION" | "COUNTRY" | "WORKTYPE";
  n: number;
  discount: { median: number; p25: number; p75: number } | null; // % (1 - g'olib/boshlang'ich)
  perM2: { median: number; p25: number; p75: number; n: number } | null; // g'olib narxi / m²
  bidders: number | null; // o'rtacha ishtirokchilar
  recent: { title: string; region: string; date: string; startPrice: number; winPrice: number; area: number | null; url: string | null; lotNumber: string | null }[];
}

const MIN_SAMPLES = 3;
const YEARS_BACK = 3;

function quantile(sorted: number[], q: number) {
  if (!sorted.length) return 0;
  const pos = (sorted.length - 1) * q;
  const lo = Math.floor(pos), hi = Math.ceil(pos);
  return sorted[lo] + (sorted[hi] - sorted[lo]) * (pos - lo);
}
const band = (xs: number[]) => {
  const s = [...xs].sort((a, b) => a - b);
  return { median: quantile(s, 0.5), p25: quantile(s, 0.25), p75: quantile(s, 0.75) };
};

export async function marketStats(objectType: string, workType: string, region: string): Promise<MarketStats | null> {
  const since = new Date(Date.now() - YEARS_BACK * 365 * 86_400_000).toISOString().slice(0, 10); // date — "YYYY-MM-DD" satr
  const base = { workType, date: { gte: since }, winPrice: { gt: 0 }, startPrice: { gt: 0 } };
  const tries: [MarketStats["scope"], object][] = [
    ["REGION", { ...base, objectType, region }],
    ["COUNTRY", { ...base, objectType }],
    ["WORKTYPE", base],
  ];
  for (const [scope, where] of tries) {
    const rows = await prisma.tenderResult.findMany({ where, orderBy: { date: "desc" }, take: 500 });
    if (rows.length < MIN_SAMPLES) continue;
    const discounts = rows.map((r) => (1 - r.winPrice / r.startPrice) * 100).filter((d) => d > -50 && d < 90);
    const m2 = rows.filter((r) => r.area && r.area > 0).map((r) => r.winPrice / r.area!);
    const bidders = rows.filter((r) => r.bidders != null).map((r) => r.bidders!);
    return {
      scope,
      n: rows.length,
      discount: discounts.length ? band(discounts) : null,
      perM2: m2.length >= MIN_SAMPLES ? { ...band(m2), n: m2.length } : null,
      bidders: bidders.length ? bidders.reduce((a, b) => a + b, 0) / bidders.length : null,
      recent: rows.slice(0, 5).map((r) => ({
        title: r.title, region: r.region, date: r.date, startPrice: r.startPrice, winPrice: r.winPrice,
        area: r.area, url: r.url, lotNumber: r.lotNumber,
      })),
    };
  }
  return null;
}

/** etender.uzex.uz lot sahifasiga havola (faqat raqamli lot uchun). */
export const lotUrl = (lot: string | null) => (lot && /^\d+$/.test(lot) ? `https://etender.uzex.uz/lot/${lot}` : null);
