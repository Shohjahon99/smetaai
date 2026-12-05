/**
 * Hisoblash yadrosini ekspertizadan o'tgan haqiqiy yig'ma smeta raqamlari bilan solishtirish.
 * Manba: "Kayta ishlash sexi, Angor" yig'ma smetasi (ming so'm). Ishga tushirish: npm run check:calc
 */
import { computeTotals, DEFAULT_RATES } from "../src/lib/calc";

// Yig'ma smetadagi resurslar (transportsiz): materiallar 738442.54 / 1.05, kabel 11344.02 / 1.015, uskuna 466695.04 / 1.02
const items = [
  { section: "X", kind: "WORK", quantity: 1, laborUnit: 256402.07, machineUnit: 70361.45, materialUnit: 738442.54 / 1.05 },
  { section: "X", kind: "CABLE", quantity: 1, laborUnit: 0, machineUnit: 0, materialUnit: 11344.02 / 1.015 },
  { section: "X", kind: "EQUIPMENT", quantity: 1, laborUnit: 0, machineUnit: 0, materialUnit: 466695.04 / 1.02 },
];
const t = computeTotals(items, DEFAULT_RATES);
const expect: [string, number, number][] = [
  ["To'g'ridan-to'g'ri xarajatlar", t.direct, 1543245.11],
  ["Pudratchi 17%", t.contractor, 183013.51],
  ["Sug'urta 0.32%", t.insurance, 5524.03],
  ["QQSsiz jami", t.beforeVat, 1731782.64],
  ["QQS 12%", t.vat, 207813.92],
  ["JAMI", t.total, 1939596.56],
];
let ok = true;
for (const [name, got, want] of expect) {
  const pass = Math.abs(got - want) < 0.05;
  ok &&= pass;
  console.log(`${pass ? "✓" : "✗"} ${name.padEnd(30)} ${got.toFixed(2).padStart(12)}  (yig'ma smeta: ${want.toFixed(2)})`);
}
if (!ok) process.exit(1);
console.log("Hisob yig'ma smeta bilan mos keldi.");
