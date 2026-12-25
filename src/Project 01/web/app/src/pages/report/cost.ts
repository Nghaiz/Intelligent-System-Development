import type { Analysis, Product } from "@/api/types";

export type Basket = { drugs: Record<string, string>; strip: string | null; meter: string | null };
const DAYS = 30;

const strength = (p: Product) => {
  const m = /^(.*?)\s*([\d.,]+)\s*mg$/i.exec(p.ingredient?.trim() ?? "");
  return m?.[1] && m[2] ? { name: m[1].toLowerCase(), mg: Number(m[2].replace(",", ".")) } : null;
};

/** Sản phẩm này uống mấy viên một ngày để đủ liều đã tính ở máy chủ; null khi không chia được hoặc khác hoạt chất. */
export function monthly(r: Analysis, p: Product) {
  const item = r.pharmacy?.cost?.items.find((i) => i.drug_id === p.drug_id);
  const base = r.pharmacy?.products.find((x) => x.name === item?.product);
  const a = base && strength(base), b = strength(p);
  if (!item?.units_per_day || !a || !b || a.name !== b.name || !p.declared_price_vnd) return null;
  const units = (a.mg * item.units_per_day) / b.mg;
  return Number.isInteger(units) ? { units, vnd: Math.round(units * DAYS * p.declared_price_vnd) } : null;
}
/** Tiền que mỗi tháng theo số lần đo được xếp trong lịch. */
export const stripMonthly = (r: Analysis, p: Product) => (p.price_vnd && p.strips_per_box ? Math.round((p.price_vnd / p.strips_per_box) * (r.lifestyle?.monitoring?.strips_per_month ?? 0)) : null);

export function firstBasket(r: Analysis): Basket {
  const drugs: Record<string, string> = {}, ph = r.pharmacy;
  for (const i of ph?.cost?.items ?? []) { const hit = ph?.products.find((p) => p.name === i.product && p.drug_id === i.drug_id); if (hit) drugs[i.drug_id] = hit.id; }
  return { drugs, strip: ph?.devices.find((d) => d.kind === "strip" && d.name === ph.cost?.strips?.product)?.id ?? null, meter: null };
}
export const shortName = (p: Product) => p.name.replace(/^(Thuốc|Viên nén|Que thử đường huyết|Máy đo đường huyết( tự động)?)\s+/, "").replace(/(\d)mg/g, "$1 mg");
