/**
 * Node 20 da global `Iterator` (iterator helpers) yo'q, unpdf ichidagi PDF.js esa unga tayanadi
 * ("PDF.js could not be resolved: ReferenceError: Iterator is not defined").
 * Serverdagi Node umumiy (boshqa loyihalar ham ishlatadi), shuning uchun uni yangilash o'rniga shu polyfill.
 * Node 22+ da hech narsa qilmaydi.
 */
type It = Iterator<unknown> & Iterable<unknown>;

export function ensureIteratorHelpers() {
  const g = globalThis as { Iterator?: unknown };
  const proto = Object.getPrototypeOf(Object.getPrototypeOf([][Symbol.iterator]())) as Record<string, unknown>;
  if (typeof g.Iterator !== "function") {
    const Iter = function Iterator() {} as unknown as { prototype: unknown; from?: unknown };
    Iter.prototype = proto;
    Iter.from = (o: Iterable<unknown> | Iterator<unknown>) =>
      Symbol.iterator in Object(o) ? (o as Iterable<unknown>)[Symbol.iterator]() : (o as Iterator<unknown>);
    Object.defineProperty(proto, "constructor", { value: Iter, writable: true, configurable: true });
    Object.defineProperty(globalThis, "Iterator", { value: Iter, writable: true, configurable: true });
  }
  const def = (name: string, fn: (this: It, ...a: never[]) => unknown) => {
    if (typeof proto[name] !== "function") Object.defineProperty(proto, name, { value: fn, writable: true, configurable: true });
  };
  def("toArray", function () { return [...this]; });
  def("join", function (sep?: string) { return [...this].join(sep); });
  def("forEach", function (f: (v: unknown, i: number) => void) { let i = 0; for (const v of this) f(v, i++); });
  def("some", function (f: (v: unknown, i: number) => boolean) { let i = 0; for (const v of this) if (f(v, i++)) return true; return false; });
  def("every", function (f: (v: unknown, i: number) => boolean) { let i = 0; for (const v of this) if (!f(v, i++)) return false; return true; });
  def("find", function (f: (v: unknown, i: number) => boolean) { let i = 0; for (const v of this) if (f(v, i++)) return v; return undefined; });
  def("reduce", function (f: (a: unknown, v: unknown, i: number) => unknown, ...init: unknown[]) {
    let i = 0, acc: unknown, has = init.length > 0;
    if (has) acc = init[0];
    for (const v of this) { if (!has) { acc = v; has = true; i++; continue; } acc = f(acc, v, i++); }
    if (!has) throw new TypeError("Reduce of empty iterator with no initial value");
    return acc;
  });
  def("map", function* (f: (v: unknown, i: number) => unknown) { let i = 0; for (const v of this) yield f(v, i++); });
  def("filter", function* (f: (v: unknown, i: number) => boolean) { let i = 0; for (const v of this) if (f(v, i++)) yield v; });
  def("flatMap", function* (f: (v: unknown, i: number) => Iterable<unknown>) { let i = 0; for (const v of this) yield* f(v, i++); });
  def("take", function* (n: number) { if (n <= 0) return; let i = 0; for (const v of this) { yield v; if (++i >= n) return; } });
  def("drop", function* (n: number) { let i = 0; for (const v of this) if (i++ >= n) yield v; });
}
