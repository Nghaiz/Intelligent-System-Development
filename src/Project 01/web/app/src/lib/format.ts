const cache = new Map<string, Intl.NumberFormat>();
const nf = (options: Intl.NumberFormatOptions) => {
  const key = JSON.stringify(options);
  let f = cache.get(key);
  if (!f) cache.set(key, (f = new Intl.NumberFormat("vi-VN", options)));
  return f;
};

/** 1234.5 → "1.234,5". `digits` là số chữ số thập phân tối đa. */
export const num = (v: number, digits = 1) => nf({ maximumFractionDigits: digits }).format(v);
/** Giữ đủ chữ số thập phân: 7 → "7,0" */
export const fixed = (v: number, digits = 1) => nf({ minimumFractionDigits: digits, maximumFractionDigits: digits }).format(v);
/** 0.876 → "87,6 %" */
export const pct = (ratio: number, digits = 1) => `${num(ratio * 100, digits)} %`;
/** 20063 → "20.063 ₫" */
export const vnd = (v: number) => `${num(v, 0)} ₫`;
/** 427710 → "428 nghìn", 1250000 → "1,3 triệu" */
export const compact = (v: number) =>
  v >= 1e6 ? `${num(v / 1e6, 1)} triệu` : v >= 1e4 ? `${num(v / 1e3, 0)} nghìn` : num(v, 0);
export const ms = (v: number) => (v >= 1000 ? `${num(v / 1000, 1)} giây` : `${num(v, v < 10 ? 1 : 0)} ms`);

const day = new Intl.DateTimeFormat("vi-VN", { day: "2-digit", month: "2-digit", year: "numeric" });
const moment = new Intl.DateTimeFormat("vi-VN", { hour: "2-digit", minute: "2-digit", day: "2-digit", month: "2-digit" });
export const date = (iso: string) => day.format(new Date(iso));
export const dateTime = (iso: string) => moment.format(new Date(iso));

/** Bỏ dấu và viết thường để tìm "pho" ra "phở". */
export const fold = (s: string) => s.normalize("NFD").replace(/\p{M}/gu, "").replace(/đ/gi, "d").toLowerCase().trim();
