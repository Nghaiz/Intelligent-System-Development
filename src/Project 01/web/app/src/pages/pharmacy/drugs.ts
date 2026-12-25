import type { Drug, Product } from "@/api/types";
import { fold } from "@/lib/format";

export type Pick = { drug: string; substance: string };
export type Verdict = "ok" | "caution" | "reduce" | "avoid";
export const SAY: Record<Verdict, { label: string; level: string }> = {
  ok: { label: "Không cần chỉnh", level: "good" }, caution: { label: "Thận trọng", level: "watch" }, reduce: { label: "Giảm liều", level: "watch" }, avoid: { label: "Không dùng", level: "high" },
};
const RANK: Record<Verdict, number> = { ok: 0, caution: 1, reduce: 2, avoid: 3 };

/** Luật thận nào áp dụng ở mức eGFR này; nhiều luật cùng khớp thì lấy mức nặng nhất. */
export function renalAt(d: Drug, egfr: number) {
  const hits = d.renal.filter((r) => (typeof r.egfr_lt !== "number" || egfr < r.egfr_lt) && (typeof r.egfr_from !== "number" || egfr >= r.egfr_from) && (typeof r.egfr_to !== "number" || egfr < r.egfr_to));
  const rule = [...hits].sort((a, b) => RANK[b.action] - RANK[a.action])[0];
  return { verdict: rule?.action ?? ("ok" as Verdict), rule };
}
export const rankOf = (v: Verdict) => RANK[v];

/** "Gliclazide 30mg" và "Gliclazid" là một chất: so phần đầu tên, bỏ dấu và chữ e cuối. */
const stem = (s: string) => fold(s).replace(/[^a-z ]/g, " ").trim().split(/\s+/).filter((w) => w.length > 2 && w !== "insulin").map((w) => w.replace(/e$/, "")).join(" ");
export const sameSubstance = (p: Product, substance: string) => {
  const want = stem(substance);
  return want === "" || stem(p.ingredient ?? p.name).includes(want);
};
export const strengthOf = (p: Product) => (/([\d.,]+\s*(?:mg|ui|iu|u|đơn vị)\b)/i.exec(p.ingredient ?? "")?.[1] ?? "").replace(/(\d)\s*(\D)/, "$1 $2");

/** Tên gửi cho cảnh phân tử: chữ thường, insulin nào cũng dùng chung một hình. */
export const sceneName = (substance: string) => (/insulin/i.test(substance) ? "insulin" : substance.toLowerCase());
export const GOOD: Record<string, string> = { ckd: "thận", ascvd: "tim mạch", hf: "suy tim", weight: "giảm cân" };
/** Bỏ chữ "Thuốc", "Viên nén" mà nhà thuốc đặt trước tên biệt dược. */
export const brand = (name: string) => name.replace(/^(Thuốc tiêm|Bút tiêm|Viên nén|Thuốc)\s+/i, "");
