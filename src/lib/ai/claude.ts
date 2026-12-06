import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import { z } from "zod/v4";
import { SECTIONS } from "../catalog";
import { getSystemPrompt, buildTask } from "./prompt";
import type { Draft, ProjectInput } from "./types";

const MODEL = "claude-opus-5-5";

const SECTION_CODES = SECTIONS.map((s) => s.code) as [string, ...string[]];

const DraftSchema = z.object({
  summary: z.string().describe("Obyekt va smeta haqida 2-4 gaplik qisqa xulosa, o'zbek tilida"),
  variables: z
    .array(
      z.object({
        name: z.string().describe("Lotin harf bilan boshlanadigan nom: P_tashqi, H_qavat, n_qavat"),
        value: z.string().describe("Son (masalan \"48.6\") yoki boshqa o'lchamlardan ifoda (\"P_tashqi*H_qavat\")"),
        unit: z.string(),
        description: z.string(),
        source: z.string().describe("Chizma varag'i yoki hujjat; taxmin bo'lsa \"taxmin\""),
      }),
    )
    .describe("Hajmlar hisobining asosiy o'lchamlari"),
  items: z.array(
    z.object({
      section: z.enum(SECTION_CODES),
      name: z.string(),
      unit: z.string(),
      quantity: z.number(),
      normCode: z.string().nullable().describe("Katalogdagi kod (Е.../R.../demo) yoki null"),
      kind: z.enum(["WORK", "CABLE", "EQUIPMENT"]).describe("Uskuna → EQUIPMENT, kabel → CABLE, qolgani → WORK"),
      estimatedUnitPrice: z
        .number()
        .nullable()
        .describe("Faqat normCode null bo'lsa: 1 birlik uchun taxminiy to'liq narx, so'm"),
      confidence: z.number().describe("0..1"),
      source: z.string().describe("Hajm qayerdan olindi: hujjat nomi/varaq/tavsif"),
      note: z.string().describe("Qisqa izoh (formula alohida maydonda)"),
      formula: z.string().describe("Hajm formulasi o'lcham nomlari bilan, masalan \"P_tashqi*H_qavat*n_qavat - S_teshik\"; uskuna soni kabi oddiy son bo'lsa son"),
      fromDocs: z
        .boolean()
        .describe("true — ish chizma/hujjat/tavsifda ko'rsatilgan; false — ko'rsatilmagan, lekin odatda kerak deb taklif qilinyapti (smeta jamiga kirmaydi)"),
      otherSection: z
        .string()
        .describe("Chizmada bor, lekin loyihaning BOSHQA bo'limi smetasida hisoblanadi (masalan \"Obodonlashtirish\", \"Elektr ta'minoti\", \"Uskunalar\") — bo'lim nomi; shu bo'limga tegishli bo'lsa \"\""),
    }),
  ),
  assumptions: z.array(
    z.object({
      text: z.string(),
      severity: z.enum(["INFO", "CHECK", "RISK"]),
    }),
  ),
  condition: z
    .object({
      code: z.string().describe("Ish sharoiti koeffitsiyenti kodi ro'yxatdan (masalan \"Y8\"); odatiy sharoit yoki ma'lumot yo'q bo'lsa \"\""),
      reason: z.string().describe("Nega shu sharoit: tavsif/chizmadagi dalil"),
    })
    .describe("SRN 4.02.00-25 ish sharoiti — faqat tavsif yoki hujjatlarda aniq dalil bo'lsa"),
});

/**
 * Anthropic klienti. Kalit workspace'ga biriktirilmagan bo'lsa (tashkilot darajasidagi kalit), .env ANTHROPIC_WORKSPACE_ID
 * dagi workspace ishlatiladi — aks holda API 400 "not scoped to a workspace" qaytaradi.
 */
export function anthropicClient() {
  const ws = (process.env.ANTHROPIC_WORKSPACE_ID ?? "").trim();
  return new Anthropic(ws ? { defaultHeaders: { "anthropic-workspace-id": ws } } : {});
}

export function claudeAvailable() {
  return Boolean(process.env.ANTHROPIC_API_KEY || process.env.ANTHROPIC_AUTH_TOKEN);
}

export async function runClaude(input: ProjectInput, docBlocks: Anthropic.Beta.BetaContentBlockParam[]): Promise<Draft> {
  const client = anthropicClient();
  const systemPrompt = await getSystemPrompt();

  // Oqim (streaming): katta albomda javob 10+ daqiqa yoziladi — oddiy so'rov vaqt chegarasiga tushib qoladi,
  // oqimda esa ulanish ma'lumot kelib turgani uchun uzilmaydi. finalMessage() tayyor parsed_output qaytaradi.
  const response = await client.beta.messages
    .stream(
    {
      model: MODEL,
      // PRO: katta bo'limlar (umumqurilish 60+ pozitsiya, hajmlar hisobi) + fikrlash 16k ga sig'maydi — javob kesilib JSON buziladi
      max_tokens: input.mode === "BROKER" ? 16000 : 64000,
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      thinking: { type: "adaptive" },
      output_config: {
        effort: input.mode === "BROKER" ? "low" : "high",
        format: betaZodOutputFormat(DraftSchema),
      },
      system: [{ type: "text", text: systemPrompt, cache_control: { type: "ephemeral" } }],
      messages: [{ role: "user", content: [...docBlocks, { type: "text", text: buildTask(input, docBlocks.length > 0) }] }],
    },
    { timeout: 30 * 60 * 1000 },
    )
    .finalMessage()
    .catch((e: unknown) => {
    // kesilgan javob — SDK JSON'ni o'qiy olmaydi (stop_reason tekshiruvigacha yetmaydi)
    if (e instanceof Error && /Failed to parse structured output/.test(e.message))
      throw new Error("AI javobi to'liq kelmadi (juda uzun). Loyihani kichikroq qismlarga bo'lib ko'ring.");
    throw e;
  });

  if (response.stop_reason === "refusal") {
    throw new Error("AI so'rovni bajarishdan bosh tortdi. Hujjatlarni tekshirib qayta urinib ko'ring.");
  }
  if (response.stop_reason === "max_tokens") {
    throw new Error("Javob juda uzun bo'lib ketdi. Loyihani kichikroq qismlarga bo'lib ko'ring.");
  }
  const parsed = response.parsed_output;
  if (!parsed) throw new Error("AI javobini o'qib bo'lmadi.");
  return parsed as Draft;
}
