import type { Analysis, Plan, Profile } from "@/api/types";
import { fixed, num } from "@/lib/format";
import type { Mark } from "@/viz/person";

export const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

export function caseLine(p: Profile) {
  return [p.sex === "male" ? "Nam" : p.sex === "female" ? "Nữ" : null, p.age ? `${num(p.age, 0)} tuổi` : null, p.hba1c ? `HbA1c ${fixed(p.hba1c)} %` : null, p.egfr ? `eGFR ${num(p.egfr, 0)}` : null, !p.hba1c && p.bmi ? `BMI ${num(p.bmi)}` : null].filter(Boolean).join(", ");
}

export function headline(r: Analysis) {
  switch (r.diagnosis?.code) {
    case "diabetes": return "Đạt ngưỡng đái tháo đường";
    case "prediabetes": return "Đang ở mức tiền đái tháo đường";
    case "normal": return "Đường huyết trong mức bình thường";
    default: return "Chưa đủ xét nghiệm để kết luận";
  }
}

export type DoseCut = { drugId: string; name: string; from: number; to: number };
/** Thuốc đang uống quá trần và đã được hạ xuống. */
export function doseCut(r: Analysis): DoseCut | null {
  const now = r.profile.metformin_mg_day, item = r.plan?.items.find((i) => i.drug_id === "metformin");
  return now && item?.cap_mg_day && now > item.cap_mg_day ? { drugId: item.drug_id, name: item.name, from: now, to: item.cap_mg_day } : null;
}

export function drugStep(r: Analysis) {
  const plan = r.plan, cut = doseCut(r);
  if (!plan) return "Chưa có phương án";
  if (cut) return `Bàn với bác sĩ giảm ${cut.name.toLowerCase()} còn ${num(cut.to, 0)} mg mỗi ngày`;
  if (plan.status === "draft") return `${num(plan.items.length)} nhóm thuốc để bàn với bác sĩ`;
  if (plan.status === "locked") return plan.missing_tests.length ? `Làm ${plan.missing_tests.slice(0, 2).map((t) => t.test.replace(/^Đ/, "đ")).join(" và ")} trước` : "Chưa nêu thuốc trong trường hợp này";
  return plan.status === "lifestyle" ? "Chưa cần thuốc, bắt đầu từ bữa ăn và vận động" : "Chưa cần điều trị";
}
export const foodStep = (r: Analysis) => (r.nutrition?.kcal ? `Ăn khoảng ${num(r.nutrition.kcal, 0)} kcal mỗi ngày${r.profile.hypertension ? ", bớt mặn" : ""}` : "Cần chiều cao để tính lượng ăn");

const SYMPTOM_AT: [RegExp, Mark["at"]][] = [[/khát/, "mouth"], [/tiểu/, "bladder"], [/mờ/, "eyes"], [/tê/, "feet"], [/sụt cân/, "waist"], [/đói/, "liver"], [/mệt/, "heart"], [/vết thương/, "leg"]];
const TALL: Record<Mark["at"], number> = { eyes: 10, mouth: 9, neck: 8, heart: 7, liver: 6, kidney: 5, waist: 4, bladder: 3, hand: 2, leg: 1, feet: 0 };

/** Những điều đáng chú ý nhất của một hồ sơ, đặt đúng chỗ trên người. Trái phải xen kẽ từ trên xuống. */
export function marksOf(p: Profile, symptoms: readonly string[], limit = 4): Mark[] {
  const all: Omit<Mark, "side">[] = [];
  if (p.hba1c) all.push({ id: "a1c", at: "hand", label: `HbA1c ${fixed(p.hba1c)} %`, note: "Đo ba tháng gần đây", level: p.hba1c >= 6.5 ? "high" : p.hba1c >= 5.7 ? "watch" : "good" });
  if (p.egfr) all.push({ id: "egfr", at: "kidney", label: `eGFR ${num(p.egfr, 0)}`, note: p.egfr < 60 ? "Thận lọc kém" : "Thận còn tốt", level: p.egfr < 30 ? "high" : p.egfr < 60 ? "watch" : "good" });
  if (p.sbp) all.push({ id: "bp", at: "heart", label: `${num(p.sbp, 0)}/${p.dbp ? num(p.dbp, 0) : "?"}`, note: "Huyết áp", level: p.sbp >= 140 ? "high" : p.sbp >= 130 ? "watch" : "good" });
  else if (p.hypertension) all.push({ id: "bp", at: "heart", label: "Huyết áp cao", level: "watch" });
  for (const s of symptoms) {
    const hit = SYMPTOM_AT.find(([re]) => re.test(s));
    if (hit && !all.some((m) => m.at === hit[1])) all.push({ id: s, at: hit[1], label: cap(s).replace(/ hoặc tiểu đêm| ngoài ý muốn/, ""), level: "watch" });
  }
  if (p.waist_cm && !all.some((m) => m.at === "waist")) { const top = p.sex === "male" ? 90 : 80; all.push({ id: "waist", at: "waist", label: `Eo ${num(p.waist_cm, 0)} cm`, note: `Mức nên dưới ${top}`, level: p.waist_cm >= top ? "watch" : "good" }); }
  if (p.bmi && all.length < 3 && !all.some((m) => m.at === "waist")) all.push({ id: "bmi", at: "waist", label: `BMI ${fixed(p.bmi)}`, level: p.bmi >= 25 ? "high" : p.bmi >= 23 ? "watch" : p.bmi < 18.5 ? "low" : "good" });
  return all.slice(0, limit).sort((a, b) => TALL[b.at] - TALL[a.at]).map((m, i) => ({ ...m, side: i % 2 ? "left" : "right" }));
}

export type Step = { subject: string; relation: string; object: string };
/** "(Metformin)-[:CAUTION_IN]->(eGFR 30 đến < 45)" thành ba phần. */
export function readPath(path: string | null | undefined): Step | null {
  const m = /^\((.+?)\)-\[:(\w+)\]->\((.+)\)$/.exec(path ?? "");
  return m?.[1] && m[2] && m[3] ? { subject: m[1], relation: m[2], object: m[3] } : null;
}
export const RELATION: Record<string, string> = { CAUTION_IN: "thận trọng khi", CONTRAINDICATED_IN: "không dùng khi", RECOMMENDED_FOR: "nên dùng khi", INTERACTS_WITH: "tương tác với" };

export const lockedWhy = (p: Plan) => (p.missing_tests.length && /xét nghiệm/i.test(p.tier ?? "") ? "Thiếu xét nghiệm thì mọi gợi ý thuốc đều là đoán, nên phần này để trống." : `${p.tier ?? "Trường hợp này"}. Hệ thống không nêu thuốc.`);

/** Ngày hẹn tính từ hôm nay theo cửa sổ "2 tuần", "1 tháng", "3 tháng"... */
export function visitDate(window: string, from = new Date()) {
  const n = Number(/\d+/.exec(window)?.[0] ?? 0), d = new Date(from);
  if (/tuần/.test(window)) d.setDate(d.getDate() + n * 7);
  else if (/tháng/.test(window)) d.setMonth(d.getMonth() + n);
  else if (/năm/.test(window)) d.setFullYear(d.getFullYear() + (n || 1));
  if (d.getDay() === 0) d.setDate(d.getDate() + 1);
  return d;
}
