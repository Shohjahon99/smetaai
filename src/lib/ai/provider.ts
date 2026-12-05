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
