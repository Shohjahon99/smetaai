export const fmtSum = (n: number) =>
  new Intl.NumberFormat("ru-RU", { maximumFractionDigits: 0 }).format(Math.round(n)).replace(/\u00a0/g, " ");

export const fmtQty = (n: number) =>
  new Intl.NumberFormat("ru-RU", { maximumFractionDigits: 2 }).format(n).replace(/\u00a0/g, " ");

export const fmtMln = (n: number) => `${(n / 1_000_000).toLocaleString("ru-RU", { maximumFractionDigits: 1 })} mln`;
