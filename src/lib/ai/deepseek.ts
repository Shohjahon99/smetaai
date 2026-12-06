import "server-only";
import { z } from "zod";
import { getSystemPrompt, JSON_EXAMPLE, buildTask } from "./prompt";
import type { ChatPart } from "./input";
import type { Draft, ProjectInput } from "./types";

/**
 * DeepSeek provayderi (OpenAI formatidagi API, https://api-docs.deepseek.com).
 * Model: deepseek-flash — arzon, rasmlarni o'qiydi. JSON rejimi: response_format json_object.
 */
const BASE_URL = "https://api.deepseek.com";
const MODEL = process.env.DEEPSEEK_MODEL || "deepseek-flash";

const DraftSchema = z.object({
  summary: z.string().default(""),
  variables: z
    .array(
      z.object({
        name: z.string(),
        value: z.union([z.number(), z.string()]).transform((v) => String(v)),
        unit: z.string().default(""),
        description: z.string().default(""),
        source: z.string().default(""),
      }),
    )
    .default([]),
  items: z.array(
    z.object({
      section: z.string(),
      name: z.string(),
      unit: z.string(),
      quantity: z.coerce.number(),
      normCode: z.string().nullable().optional().transform((v) => v?.trim() || null),
      kind: z.enum(["WORK", "CABLE", "EQUIPMENT"]).catch("WORK"),
      estimatedUnitPrice: z.coerce.number().nullable().optional().transform((v) => v ?? null),
      confidence: z.coerce.number().default(0.5),
      source: z.string().default(""),
      note: z.string().default(""),
      formula: z.string().nullable().optional().transform((v) => v?.trim() || ""),
      fromDocs: z.boolean().nullable().optional().catch(null).transform((v) => v ?? true),
      otherSection: z.string().nullable().optional().catch(null).transform((v) => v?.trim() ?? ""),
    }),
  ),
  assumptions: z
    .array(z.object({ text: z.string(), severity: z.enum(["INFO", "CHECK", "RISK"]).catch("CHECK") }))
    .default([]),
  condition: z
    .object({ code: z.string().default(""), reason: z.string().default("") })
    .nullable()
    .optional()
    .catch(null)
    .transform((v) => v ?? undefined),
});

export function deepseekAvailable() {
  return Boolean(process.env.DEEPSEEK_API_KEY);
}

async function callOnce(input: ProjectInput, parts: ChatPart[], systemPrompt: string, extra = ""): Promise<{ content: string; truncated: boolean }> {
  const res = await fetch(`${BASE_URL}/chat/completions`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${process.env.DEEPSEEK_API_KEY}` },
    body: JSON.stringify({
      model: MODEL,
      max_tokens: 32000,
      response_format: { type: "json_object" },
      messages: [
        {
          role: "system",
          content: `${systemPrompt}\n\nJavobni FAQAT json obyekt ko'rinishida qaytaring, quyidagi namunadagidek tuzilishda:\n${JSON_EXAMPLE}`,
        },
        { role: "user", content: [...parts, { type: "text", text: buildTask(input, parts.length > 0) + extra }] },
      ],
    }),
    signal: AbortSignal.timeout(10 * 60 * 1000),
  });
  if (!res.ok) {
    const body = await res.text().catch(() => "");
    if (res.status === 401) throw new Error("DeepSeek API kaliti noto'g'ri (401). .env dagi DEEPSEEK_API_KEY ni tekshiring.");
    if (res.status === 402) throw new Error("DeepSeek hisobida mablag' yetarli emas (402). Balansni to'ldiring.");
    if (res.status === 429) throw new Error("DeepSeek so'rovlar chegarasiga yetdi (429). Birozdan keyin qayta urinib ko'ring.");
    throw new Error(`DeepSeek xatosi ${res.status}: ${body.slice(0, 300)}`);
  }
  const data = (await res.json()) as {
    choices?: { message?: { content?: string }; finish_reason?: string }[];
  };
  const choice = data.choices?.[0];
  return { content: choice?.message?.content?.trim() ?? "", truncated: choice?.finish_reason === "length" };
}

const COMPACT = `

MUHIM: oldingi javob juda uzun bo'lib kesildi. Endi IXCHAM javob bering: ko'pi bilan 150 pozitsiya; bir xil ish va
birlikdagi qatorlarni bitta qatorga birlashtiring (hajmlarni qo'shib); "source" va "note" — 60 belgigacha; summary — 2 jumla;
variables — ko'pi bilan 25 ta;
assumptions — ko'pi bilan 8 ta.`;

export async function runDeepseek(input: ProjectInput, parts: ChatPart[]): Promise<Draft> {
  // JSON rejimida DeepSeek ba'zan bo'sh javob qaytaradi — hujjat bo'yicha bir marta qayta urinamiz.
  let lastError = "DeepSeek bo'sh javob qaytardi.";
  const systemPrompt = await getSystemPrompt();
  let extra = "";
  for (let attempt = 0; attempt < 2; attempt++) {
    const { content, truncated } = await callOnce(input, parts, systemPrompt, extra);
    if (truncated) {
      // Katta obyektda javob chegaradan oshdi — ixchamroq qilib qayta so'raymiz.
      lastError = "DeepSeek javobi juda uzun bo'lib kesildi (ixcham rejimda ham).";
      extra = COMPACT;
      continue;
    }
    if (!content) continue;
    try {
      const parsed = DraftSchema.safeParse(JSON.parse(content));
      if (parsed.success) return parsed.data as Draft;
      lastError = `DeepSeek javobi kutilgan tuzilishda emas: ${parsed.error.issues[0]?.path.join(".")} ${parsed.error.issues[0]?.message}`;
    } catch {
      lastError = "DeepSeek javobi JSON emas.";
    }
  }
  throw new Error(lastError);
}
