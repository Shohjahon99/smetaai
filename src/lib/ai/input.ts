import "server-only";
import fs from "node:fs/promises";
import ExcelJS from "exceljs";
import type Anthropic from "@anthropic-ai/sdk";
import { ensureIteratorHelpers } from "../iterator-polyfill";

type Block = Anthropic.Beta.BetaContentBlockParam;

export interface DocRef {
  fileName: string;
  mimeType: string;
  path: string;
}

const IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp", "image/gif"] as const;
type ImageType = (typeof IMAGE_TYPES)[number];

/** Excel faylni oddiy matn jadvaliga aylantiradi (ishlar hajmi vedomosti, defekt akt). */
async function excelToText(path: string): Promise<string> {
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.readFile(path);
  const out: string[] = [];
  wb.eachSheet((ws) => {
    out.push(`### Varaq: ${ws.name}`);
    ws.eachRow((row) => {
      const vals = (row.values as unknown[])
        .slice(1)
        .map((v) => {
          if (v == null) return "";
          if (typeof v === "object" && v !== null && "result" in v) return String((v as { result: unknown }).result ?? "");
          if (typeof v === "object" && v !== null && "text" in v) return String((v as { text: unknown }).text ?? "");
          return String(v);
        });
      if (vals.some((x) => x.trim())) out.push(vals.join(" | "));
    });
  });
  return out.join("\n");
}

/** OpenAI formatidagi content qismlari (DeepSeek). */
export type ChatPart =
  | { type: "text"; text: string }
  | { type: "image_url"; image_url: { url: string; detail?: "low" | "high" | "auto" } };

async function pdfText(path: string): Promise<{ text: string; pages: number }> {
  ensureIteratorHelpers(); // Node 20 (server): PDF.js global Iterator ni talab qiladi
  const { extractText, getDocumentProxy } = await import("unpdf");
  const pdf = await getDocumentProxy(new Uint8Array(await fs.readFile(path)));
  const { totalPages, text } = await extractText(pdf, { mergePages: false });
  return { text: text.map((t, i) => `--- ${i + 1}-varaq ---\n${t}`).join("\n"), pages: totalPages };
}

/**
 * DeepSeek uchun: PDF chatga to'g'ridan-to'g'ri yuborilmaydi, shuning uchun matn qatlami ajratiladi.
 * Skaner/chizma PDF'larda matn bo'lmasligi mumkin — bu holat `warnings` da qaytadi.
 */
export async function documentsToChatParts(docs: DocRef[]): Promise<{ parts: ChatPart[]; warnings: string[] }> {
  const parts: ChatPart[] = [];
  const warnings: string[] = [];
  for (const d of docs) {
    const lower = d.fileName.toLowerCase();
    if (d.mimeType === "application/pdf" || lower.endsWith(".pdf")) {
      const { text, pages } = await pdfText(d.path);
      const chars = text.replace(/--- \d+-varaq ---/g, "").trim().length;
      if (chars < pages * 40) {
        warnings.push(
          `"${d.fileName}" PDF'ida matn deyarli yo'q (skaner yoki chizma). DeepSeek uni ko'rmadi — chizmani JPG/PNG rasm qilib yuklang yoki Claude'ni ishlating.`,
        );
      }
      parts.push({ type: "text", text: `Hujjat: ${d.fileName} (${pages} varaq, matn qatlami)\n${text.slice(0, 300_000)}` });
    } else if ((IMAGE_TYPES as readonly string[]).includes(d.mimeType)) {
      const data = (await fs.readFile(d.path)).toString("base64");
      parts.push({ type: "text", text: `Rasm: ${d.fileName}` });
      parts.push({ type: "image_url", image_url: { url: `data:${d.mimeType};base64,${data}`, detail: "high" } });
    } else if (lower.endsWith(".xlsx")) {
      parts.push({ type: "text", text: `Excel hujjat: ${d.fileName}\n${(await excelToText(d.path)).slice(0, 200_000)}` });
    } else if (lower.endsWith(".txt") || lower.endsWith(".csv")) {
      parts.push({ type: "text", text: `Matn hujjat: ${d.fileName}\n${(await fs.readFile(d.path, "utf8")).slice(0, 200_000)}` });
    }
  }
  return { parts, warnings };
}

/** Yuklangan hujjatlarni Claude uchun content bloklariga aylantiradi. */
export async function documentsToBlocks(docs: DocRef[]): Promise<{ blocks: Block[]; textForDemo: string }> {
  const blocks: Block[] = [];
  let textForDemo = "";
  for (const d of docs) {
    const lower = d.fileName.toLowerCase();
    if (d.mimeType === "application/pdf" || lower.endsWith(".pdf")) {
      const data = (await fs.readFile(d.path)).toString("base64");
      blocks.push({ type: "text", text: `Hujjat: ${d.fileName}` });
      blocks.push({ type: "document", source: { type: "base64", media_type: "application/pdf", data }, title: d.fileName });
    } else if ((IMAGE_TYPES as readonly string[]).includes(d.mimeType)) {
      const data = (await fs.readFile(d.path)).toString("base64");
      blocks.push({ type: "text", text: `Rasm: ${d.fileName}` });
      blocks.push({ type: "image", source: { type: "base64", media_type: d.mimeType as ImageType, data } });
    } else if (lower.endsWith(".xlsx")) {
      const text = await excelToText(d.path);
      textForDemo += "\n" + text;
      blocks.push({ type: "text", text: `Excel hujjat: ${d.fileName}\n${text.slice(0, 200_000)}` });
    } else if (lower.endsWith(".txt") || lower.endsWith(".csv")) {
      const text = await fs.readFile(d.path, "utf8");
      textForDemo += "\n" + text;
      blocks.push({ type: "text", text: `Matn hujjat: ${d.fileName}\n${text.slice(0, 200_000)}` });
    }
  }
  return { blocks, textForDemo };
}
