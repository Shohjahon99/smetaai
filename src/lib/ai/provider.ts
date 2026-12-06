import "server-only";
import { claudeAvailable } from "./claude";
import { deepseekAvailable } from "./deepseek";

export type Engine = "CLAUDE" | "DEEPSEEK" | "DEMO";

export const ENGINE_LABEL: Record<string, string> = {
  CLAUDE: "Claude AI",
  DEEPSEEK: "DeepSeek AI",
  DEMO: "DEMO hisob (AI ulanmagan)",
};

/**
 * Qaysi AI ishlatilishini tanlaydi. .env dagi AI_PROVIDER=claude | deepseek bilan majburlash mumkin;
 * bo'sh bo'lsa — kaliti bor birinchisi (Claude, keyin DeepSeek), hech biri bo'lmasa DEMO.
 */
export function activeEngine(): Engine {
  const forced = (process.env.AI_PROVIDER ?? "").trim().toLowerCase();
  if (forced === "claude" && claudeAvailable()) return "CLAUDE";
  if (forced === "deepseek" && deepseekAvailable()) return "DEEPSEEK";
  if (forced === "demo") return "DEMO";
  if (claudeAvailable()) return "CLAUDE";
  if (deepseekAvailable()) return "DEEPSEEK";
  return "DEMO";
}

/**
 * Vazifa bo'yicha AI tanlash (ikkala kalit bo'lsa):
 *  - SMETA_DOCS  — chizma/hujjatdan smeta (PRO rejim yoki PDF/rasm yuklangan): Claude — chizmani ko'rib o'qiydi, aniqroq.
 *  - SMETA_QUICK — hujjatsiz yoki faqat matnli Broker smeta: DeepSeek — arzon va tez.
 *  - AUDIT       — tayyor smeta ro'yxatini matn sifatida tekshirish: DeepSeek.
 * Kerakli AI kaliti bo'lmasa — ikkinchisi; .env AI_PROVIDER berilgan bo'lsa hamma vazifa shu AI'da.
 */
export type AiTask = "SMETA_DOCS" | "SMETA_QUICK" | "AUDIT";
export function engineFor(task: AiTask): Engine {
  if ((process.env.AI_PROVIDER ?? "").trim()) return activeEngine();
  const order: Engine[] = task === "SMETA_DOCS" ? ["CLAUDE", "DEEPSEEK"] : ["DEEPSEEK", "CLAUDE"];
  for (const e of order) if (e === "CLAUDE" ? claudeAvailable() : deepseekAvailable()) return e;
  return "DEMO";
}

/** Sarlavhadagi belgi: ikkala AI ulangan bo'lsa "Claude + DeepSeek". */
export function engineLabel() {
  const forced = (process.env.AI_PROVIDER ?? "").trim();
  if (!forced && claudeAvailable() && deepseekAvailable()) return "Claude + DeepSeek AI";
  return ENGINE_LABEL[activeEngine()];
}
