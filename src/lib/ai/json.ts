import "server-only";
import type { z } from "zod";
import { engineFor, type Engine } from "./provider";
import { anthropicClient } from "./claude";

/**
 * Umumiy "matn → JSON" AI chaqiruvi (auditor va boshqa yordamchi vazifalar uchun).
 * Matnli yordamchi vazifa — ikkala kalit bo'lsa DeepSeek (provider.ts engineFor); DEMO rejimida null qaytaradi.
 */
export async function aiJson<T>(
  system: string,
  user: string,
  schema: z.ZodType<T, z.ZodTypeDef, unknown>,
  maxTokens = 32000,
  /** fast: DeepSeek fikrlash rejimisiz (oddiy tarjima/tanlov — 3-5 baravar tez va arzon; fikrlash tokenlari limitga kirmaydi) */
  opts: { fast?: boolean } = {},
): Promise<{ data: T; engine: Engine } | null> {
  const engine = engineFor("AUDIT");
  if (engine === "DEMO") return null;
  let raw: string;
  if (engine === "CLAUDE") {
    try {
      raw = await claudeText(system, user, maxTokens);
    } catch (e) {
      // Claude ishlamasa (kredit, limit, tarmoq) — DeepSeek kaliti bo'lsa u bilan
      if (!process.env.DEEPSEEK_API_KEY) throw e;
      console.error("[aiJson] Claude xatosi, DeepSeek'ga o'tildi:", e);
      raw = await deepseekText(system, user, maxTokens, opts.fast);
      return parse(raw, schema, "DEEPSEEK");
    }
  } else raw = await deepseekText(system, user, maxTokens, opts.fast);
  return parse(raw, schema, engine);
}

function parse<T>(raw: string, schema: z.ZodType<T, z.ZodTypeDef, unknown>, engine: Engine) {
  const parsed = schema.safeParse(JSON.parse(extractJson(raw)));
  if (!parsed.success) throw new Error(`AI javobi kutilgan tuzilishda emas: ${parsed.error.issues[0]?.path.join(".")} ${parsed.error.issues[0]?.message}`);
  return { data: parsed.data, engine };
}

function extractJson(t: string) {
  const s = t.replace(/^```(?:json)?\s*|\s*```$/g, "").trim();
  const a = s.indexOf("{"), b = s.lastIndexOf("}");
  if (a < 0 || b < a) throw new Error("AI javobi JSON emas.");
  return s.slice(a, b + 1);
}

async function claudeText(system: string, user: string, maxTokens: number) {
  const client = anthropicClient();
  const msg = await client.messages
    .stream({
      model: "claude-opus-5-5",
      max_tokens: maxTokens,
      thinking: { type: "adaptive" },
      system: `${system}\n\nJavobni faqat bitta JSON obyekt ko'rinishida qaytaring.`,
      messages: [{ role: "user", content: user }],
    })
    .finalMessage();
  if (msg.stop_reason === "max_tokens") throw new Error("Claude javobi juda uzun bo'lib kesildi.");
  return msg.content.map((b) => (b.type === "text" ? b.text : "")).join("");
}

async function deepseekText(system: string, user: string, maxTokens: number, fast = false) {
  const res = await fetch("https://api.deepseek.com/chat/completions", {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${process.env.DEEPSEEK_API_KEY}` },
    body: JSON.stringify({
      model: process.env.DEEPSEEK_MODEL || "deepseek-flash",
      max_tokens: maxTokens,
      ...(fast ? { thinking: { type: "disabled" } } : {}),
      response_format: { type: "json_object" },
      messages: [
        { role: "system", content: `${system}\n\nJavobni faqat bitta JSON obyekt ko'rinishida qaytaring.` },
        { role: "user", content: user },
      ],
    }),
    signal: AbortSignal.timeout(5 * 60 * 1000),
  });
  if (!res.ok) throw new Error(`DeepSeek xatosi ${res.status}`);
  const data = (await res.json()) as { choices?: { message?: { content?: string }; finish_reason?: string }[] };
  const c = data.choices?.[0];
  if (c?.finish_reason === "length") throw new Error("DeepSeek javobi juda uzun bo'lib kesildi.");
  return c?.message?.content ?? "";
}
