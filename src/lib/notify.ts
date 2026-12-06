import "server-only";
import fs from "node:fs/promises";
import path from "node:path";
import zlib from "node:zlib";
import { prisma } from "./db";
import { computeTotals } from "./calc";
import { estimateToXlsx } from "./excel";
import { estimateToOfficialXlsx } from "./official-forms";
import { REGIONS, OBJECT_TYPES, WORK_TYPES, labelOf } from "./catalog";

/**
 * Administrator uchun Telegram xabarnomalari: yangi foydalanuvchi, tuzilgan smeta (zip), fikrlar, to'lovlar ...
 * .env: TELEGRAM_BOT_TOKEN, TELEGRAM_CHAT_ID (bir nechta bo'lsa vergul bilan). Biri bo'lmasa — hech narsa yuborilmaydi.
 * Xabarnoma hech qachon asosiy jarayonni to'xtatmaydi: xatolar faqat logga yoziladi.
 */

const token = () => process.env.TELEGRAM_BOT_TOKEN?.trim() ?? "";
const chats = () => (process.env.TELEGRAM_CHAT_ID ?? "").split(",").map((s) => s.trim()).filter(Boolean);
export const notifyEnabled = () => Boolean(token() && chats().length);

const esc = (s: unknown) => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const fmt = (v: number) => Math.round(v).toLocaleString("ru-RU").replace(/,/g, " ");
const when = (d = new Date()) => d.toLocaleString("ru-RU", { timeZone: "Asia/Tashkent" });

async function api(method: string, body: FormData | object) {
  const isForm = body instanceof FormData;
  const res = await fetch(`https://api.telegram.org/bot${token()}/${method}`, {
    method: "POST",
    headers: isForm ? undefined : { "Content-Type": "application/json" },
    body: isForm ? body : JSON.stringify(body),
    signal: AbortSignal.timeout(120_000),
  });
  if (!res.ok) throw new Error(`Telegram ${method} ${res.status}: ${(await res.text()).slice(0, 200)}`);
}

async function sendText(html: string) {
  for (const chat_id of chats()) await api("sendMessage", { chat_id, text: html.slice(0, 4096), parse_mode: "HTML", disable_web_page_preview: true });
}

async function sendFile(fileName: string, data: Buffer, captionHtml: string) {
  for (const chat_id of chats()) {
    const fd = new FormData();
    fd.set("chat_id", chat_id);
    fd.set("caption", captionHtml.slice(0, 1024));
    fd.set("parse_mode", "HTML");
    fd.set("document", new Blob([new Uint8Array(data)]), fileName);
    await api("sendDocument", fd);
  }
}

/** skriptlar uchun: faylni kutib yuborish (xato bo'lsa tashlanadi) */
export async function sendReport(fileName: string, data: Buffer, captionHtml: string) {
  if (!notifyEnabled()) throw new Error("TELEGRAM_BOT_TOKEN yoki TELEGRAM_CHAT_ID .env da yo'q");
  await sendFile(fileName, data, captionHtml);
}

/** fon rejimida: so'rov javobini kutdirmaydi, xato bo'lsa faqat log */
function fire(label: string, job: () => Promise<void>) {
  if (!notifyEnabled()) return;
  job().catch((e) => console.error(`[notify] ${label}:`, e));
}

// ---------- zip (deflate), qo'shimcha kutubxonasiz ----------
const CRC = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();
function crc32(b: Buffer) {
  let c = 0xffffffff;
  for (const x of b) c = CRC[(c ^ x) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
export function makeZip(files: { name: string; data: Buffer }[]) {
  const parts: Buffer[] = [], central: Buffer[] = [];
  let offset = 0;
  const now = new Date();
  const dosTime = (now.getHours() << 11) | (now.getMinutes() << 5) | (now.getSeconds() >> 1);
  const dosDate = ((now.getFullYear() - 1980) << 9) | ((now.getMonth() + 1) << 5) | now.getDate();
  for (const f of files) {
    const name = Buffer.from(f.name, "utf8");
    const comp = zlib.deflateRawSync(f.data);
    const crc = crc32(f.data);
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(0x0800, 6); // UTF-8 nomlar
    local.writeUInt16LE(8, 8);
    local.writeUInt16LE(dosTime, 10);
    local.writeUInt16LE(dosDate, 12);
    local.writeUInt32LE(crc, 14);
    local.writeUInt32LE(comp.length, 18);
    local.writeUInt32LE(f.data.length, 22);
    local.writeUInt16LE(name.length, 26);
    const cen = Buffer.alloc(46);
    cen.writeUInt32LE(0x02014b50, 0);
    cen.writeUInt16LE(20, 4);
    cen.writeUInt16LE(20, 6);
    cen.writeUInt16LE(0x0800, 8);
    cen.writeUInt16LE(8, 10);
    cen.writeUInt16LE(dosTime, 12);
    cen.writeUInt16LE(dosDate, 14);
    cen.writeUInt32LE(crc, 16);
    cen.writeUInt32LE(comp.length, 20);
    cen.writeUInt32LE(f.data.length, 24);
    cen.writeUInt16LE(name.length, 28);
    cen.writeUInt32LE(offset, 42);
    parts.push(local, name, comp);
    central.push(cen, name);
    offset += 30 + name.length + comp.length;
  }
  const cenBuf = Buffer.concat(central);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(files.length, 8);
  end.writeUInt16LE(files.length, 10);
  end.writeUInt32LE(cenBuf.length, 12);
  end.writeUInt32LE(offset, 16);
  return Buffer.concat([...parts, cenBuf, end]);
}

const safeName = (s: string) => s.replace(/[^\p{L}\p{N} _.-]/gu, "").trim().slice(0, 60) || "smeta";

// ---------- hodisalar ----------

export function notifyNewUser(u: { name: string; email: string; phone?: string | null; plan: string; inviteCode?: string | null }) {
  fire("newUser", async () => {
    const total = await prisma.user.count();
    await sendText(
      `🆕 <b>Yangi foydalanuvchi</b> (#${total})\n` +
        `👤 ${esc(u.name)}\n📧 ${esc(u.email)}\n📞 ${esc(u.phone || "—")}\n` +
        `💳 Tarif: ${esc(u.plan)}${u.inviteCode ? ` (taklif kodi ${esc(u.inviteCode)})` : ""}\n🕒 ${when()}`,
    );
  });
}

export function notifyEstimate(estimateId: string) {
  fire("estimate", async () => {
    const est = await prisma.estimate.findUniqueOrThrow({
      where: { id: estimateId },
      include: {
        items: true,
        assumptions: true,
        vars: { orderBy: [{ order: "asc" }, { name: "asc" }] },
        project: { include: { owner: true, documents: true } },
      },
    });
    const p = est.project;
    const region = labelOf(REGIONS, p.region);
    const t = computeTotals(est.items, est);
    const files: { name: string; data: Buffer }[] = [];
    files.push({ name: `${safeName(p.name)} v${est.version}.xlsx`, data: Buffer.from(await estimateToXlsx(est, region, false)) });
    try {
      files.push({ name: `${safeName(p.name)} v${est.version} rasmiy shakllar.xlsx`, data: Buffer.from(await estimateToOfficialXlsx(est, region)) });
    } catch (e) {
      console.error("[notify] rasmiy shakllar:", e);
    }
    // yuklangan hujjatlar (chizmalar) — jami 35 MB gacha (Telegram bot fayl chegarasi 50 MB)
    let size = files.reduce((s, f) => s + f.data.length, 0);
    for (const d of p.documents) {
      try {
        const data = await fs.readFile(d.path);
        if (size + data.length > 35 * 1024 * 1024) continue;
        size += data.length;
        files.push({ name: `hujjatlar/${path.basename(d.fileName)}`, data });
      } catch {
        /* fayl topilmadi */
      }
    }
    const risks = est.assumptions.filter((a) => a.severity === "RISK").length;
    const caption =
      `📊 <b>Smeta tuzildi</b>: ${esc(p.name)} (v${est.version})\n` +
      `👤 ${esc(p.owner.name)} · ${esc(p.owner.email)}${p.owner.phone ? ` · ${esc(p.owner.phone)}` : ""}\n` +
      `🏗 ${esc(labelOf(OBJECT_TYPES, p.objectType))}, ${esc(labelOf(WORK_TYPES, p.workType))} · ${esc(region)}${p.area ? ` · ${p.area} m²` : ""}\n` +
      `⚙️ ${esc(p.mode)} · AI: ${esc(est.engine)} · ${est.items.length} pozitsiya · hujjat: ${p.documents.length}\n` +
      `💰 Jami (QQS bilan): <b>${fmt(t.total)} so'm</b>\n` +
      `⚠️ Xavfli farazlar: ${risks}\n🕒 ${when()}`;
    await sendFile(`${safeName(p.name)} v${est.version}.zip`, makeZip(files), caption);
  });
}

export function notifyEstimateFailed(projectId: string, error: string) {
  fire("estimateFailed", async () => {
    const p = await prisma.project.findUnique({ where: { id: projectId }, include: { owner: true } });
    await sendText(`❌ <b>Smeta tuzilmadi</b>: ${esc(p?.name)}\n👤 ${esc(p?.owner.name)} · ${esc(p?.owner.email)}\nXato: <code>${esc(error.slice(0, 500))}</code>\n🕒 ${when()}`);
  });
}

export function notifyFeedback(userId: string, f: { text: string; rating: number | null; page: string }) {
  fire("feedback", async () => {
    const u = await prisma.user.findUnique({ where: { id: userId } });
    await sendText(
      `💬 <b>Fikr</b>${f.rating ? ` ${"⭐".repeat(f.rating)}` : ""}\n👤 ${esc(u?.name)} · ${esc(u?.email)}${f.page ? `\n📄 ${esc(f.page)}` : ""}\n\n${esc(f.text)}\n🕒 ${when()}`,
    );
  });
}

export function notifyPayment(paymentId: string, event: "REQUESTED" | "PAID") {
  fire("payment", async () => {
    const pay = await prisma.payment.findUniqueOrThrow({ where: { id: paymentId }, include: { user: true } });
    await sendText(
      `${event === "PAID" ? "✅ <b>To'lov qabul qilindi</b>" : "🧾 <b>To'lov so'rovi</b>"}\n` +
        `👤 ${esc(pay.user.name)} · ${esc(pay.user.email)}${pay.user.phone ? ` · ${esc(pay.user.phone)}` : ""}\n` +
        `💳 ${esc(pay.plan)} × ${pay.months} oy = <b>${fmt(pay.amount)} so'm</b> (${esc(pay.provider)})\n🕒 ${when()}`,
    );
  });
}

export function notifyReviewRequest(estimateId: string) {
  fire("review", async () => {
    const est = await prisma.estimate.findUniqueOrThrow({ where: { id: estimateId }, include: { project: { include: { owner: true } } } });
    await sendText(`🔎 <b>Tekshiruvga yuborildi</b> (Pro Max): ${esc(est.project.name)} v${est.version}\n👤 ${esc(est.project.owner.name)} · ${esc(est.project.owner.email)}\n🕒 ${when()}`);
  });
}

export function notifyAudit(auditId: string) {
  fire("audit", async () => {
    const a = await prisma.audit.findUniqueOrThrow({ where: { id: auditId }, include: { owner: true } });
    const findings = JSON.parse(a.findings || "[]") as unknown[];
    await sendText(`🧮 <b>Smeta auditi</b>: ${esc(a.name)}\n👤 ${esc(a.owner.name)} · ${esc(a.owner.email)}\n📍 ${esc(labelOf(REGIONS, a.region))}, ${esc(a.priceDate)} · topilmalar: ${findings.length}\n🕒 ${when()}`);
  });
}
