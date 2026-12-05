import "server-only";
import { z } from "zod";
import { aiJson } from "./json";
import type { Finding } from "../audit";

const Schema = z.object({
  findings: z
    .array(
      z.object({
        severity: z.enum(["WARN", "INFO"]).catch("INFO"),
        section: z.string().default(""),
        title: z.string(),
        detail: z.string().default(""),
      }),
    )
    .default([]),
});

const SYSTEM = `Siz O'zbekistondagi tajribali smeta eksperti (davlat ekspertizasi)siz. Sizga lokal resurs vedomostlaridan (Forma 5)
olingan ishlar ro'yxati beriladi: ERSN kodi, ish nomi, birlik, hajm; "[resurs]" — loyiha bo'yicha alohida beriladigan
uskuna va materiallar. Vazifa — ekspertiza nuqtai nazaridan TEXNOLOGIK tekshirish:
1) tushib qolgan ishlar: masalan qazishdan keyin qayta ko'mish yo'q, beton bor-u armatura/qolip yo'q, kabel bor-u
   uchlarini ulash/sinash yo'q, tom bor-u gidroizolyatsiya yo'q, uskuna bor-u montaj yoki ishga tushirish yo'q;
2) hajmlar o'rtasidagi mantiqsiz nisbat: masalan suvoq maydoni devor maydonidan ancha katta, qazish hajmi poydevordan kichik;
3) ish nomi va birligi mos emas.
Qoidalar: faqat ro'yxatdan aniq ko'rinadigan muammolarni yozing; taxminiy narx bermang; har bir topilma uchun qaysi
bo'lim va qaysi qatorlar haqida ekanini aniq yozing. Ko'pi bilan 15 ta topilma, eng muhimlari birinchi. Muammo bo'lmasa
bo'sh ro'yxat qaytaring. "detail" — 300 belgigacha. Javob o'zbek tilida (lotin), JSON:
{"findings":[{"severity":"WARN"|"INFO","section":"bo'lim nomi","title":"qisqa sarlavha","detail":"izoh: qaysi qatorlar, nima uchun"}]}`;

/** AI orqali texnologik tekshiruv. AI ulanmagan bo'lsa bo'sh ro'yxat. */
export async function aiAuditReview(digest: string): Promise<{ findings: Finding[]; engine: string | null }> {
  const res = await aiJson(SYSTEM, `Smeta ishlari ro'yxati:\n\n${digest}`, Schema);
  if (!res) return { findings: [], engine: null };
  return {
    engine: res.engine,
    findings: res.data.findings.slice(0, 15).map((f) => ({
      severity: f.severity,
      category: "AI" as const,
      file: f.section,
      title: f.title.slice(0, 200),
      detail: f.detail.slice(0, 1000),
    })),
  };
}
