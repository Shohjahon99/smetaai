/** O'lchov birliklari: smeta fayllaridagi "1000М", "100 М2 КРОВЛИ" kabi birliklarni asosiy birlikka keltirish. */
// Eslatma: JS regex dagi so'z chegarasi kirill harflari bilan ishlamaydi, shuning uchun (?![А-ЯЁA-Z0-9]) ishlatiladi.
const END = "(?![А-ЯЁA-Z0-9])";
const UNIT_MAP: [RegExp, string][] = [
  [new RegExp(`^М3${END}`), "m³"], [new RegExp(`^М2${END}`), "m²"], [new RegExp(`^КМ${END}`), "km"], [new RegExp(`^М${END}`), "m"],
  [new RegExp(`^(Т|ТН)${END}`), "t"], [/^ШТ/, "dona"], [/^КОМПЛ[А-Я]*/, "komplekt"], [/^ОПОР[А-Я]*/, "dona"], [new RegExp(`^КГ${END}`), "kg"],
];
/** "1000М3" → {mult: 1000, unit: "m³"}; "100 М2 КРОВЛИ" → {mult: 100, unit: "m²", extra: "КРОВЛИ"} */
export function normUnit(raw: string) {
  const s = raw.toUpperCase().replace(/\s+/g, " ").trim();
  const m = /^(\d+)\s*(.*)$/.exec(s);
  const mult = m ? Number(m[1]) : 1;
  const rest = (m ? m[2] : s).replace(/^\.\s*/, "");
  for (const [re, u] of UNIT_MAP) {
    if (re.test(rest)) {
      const extra = rest.replace(re, "").replace(/^[.\s]+/, "").trim();
      return { mult, unit: u, extra };
    }
  }
  return { mult, unit: "dona", extra: rest.toLowerCase() }; // "ВЕНТИЛЯТОР", "1 КОНДИЦИОНЕР"
}

/** Resurs narxini asosiy birlikka keltirish: "1000М" uchun 74 mln → 1 m uchun 74 058. */
export function baseUnitPrice(rawUnit: string, price: number) {
  const u = normUnit(rawUnit);
  return u.mult > 1 ? { unit: u.unit, price: price / u.mult } : { unit: rawUnit, price };
}
