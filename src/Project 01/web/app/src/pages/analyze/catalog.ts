import type { Profile } from "@/api/types";

/** Biên máy chủ nhận, dùng để báo ngay khi gõ. */
export const LIMITS: Record<string, { label: string; min: number; max: number; step: 0 | 1 | 2 }> = {
  age: { label: "Tuổi", min: 1, max: 120, step: 0 }, height_cm: { label: "Chiều cao", min: 50, max: 250, step: 0 }, weight_kg: { label: "Cân nặng", min: 10, max: 350, step: 0 }, waist_cm: { label: "Vòng eo", min: 30, max: 250, step: 0 },
  hba1c: { label: "HbA1c", min: 2.5, max: 25, step: 1 }, glucose: { label: "Đường huyết", min: 20, max: 1200, step: 1 }, egfr: { label: "eGFR", min: 2, max: 200, step: 1 }, creatinine: { label: "Creatinin", min: 0.1, max: 30, step: 1 },
  sbp: { label: "Huyết áp trên", min: 50, max: 300, step: 1 }, dbp: { label: "Huyết áp dưới", min: 30, max: 200, step: 1 }, metformin_mg_day: { label: "Liều metformin", min: 0, max: 5000, step: 2 },
};

/** Cụm từ ghi vào ô kể triệu chứng và mẫu để nhận lại nó. */
export const SYMPTOMS = [
  { say: "khát nước nhiều", label: "Khát nước", re: /khát/i }, { say: "tiểu đêm", label: "Tiểu nhiều, tiểu đêm", re: /tiểu đêm|tiểu nhiều|đi tiểu/i }, { say: "sụt cân", label: "Sụt cân", re: /s[ụú]t\s*(cân|ký|kg|khoảng|\d)/i },
  { say: "mau đói", label: "Mau đói", re: /mau đói|ăn nhiều/i }, { say: "nhìn mờ", label: "Nhìn mờ", re: /mờ/i }, { say: "mệt mỏi", label: "Mệt mỏi", re: /mệt/i }, { say: "tê bì tay chân", label: "Tê bì tay chân", re: /tê/i }, { say: "vết thương lâu lành", label: "Vết thương lâu lành", re: /lâu lành|chậm lành/i },
] as const;
export const hasSymptom = (text: string, re: RegExp) => re.test(text);
export function toggleSymptom(text: string, s: (typeof SYMPTOMS)[number]) {
  const parts = text.split(/\s*,\s*/).filter(Boolean);
  return (hasSymptom(text, s.re) ? parts.filter((p) => !s.re.test(p)) : [...parts, s.say]).join(", ");
}

export const FLAGS = [["family_history", "Người nhà bị đái tháo đường"], ["hypertension", "Tăng huyết áp"], ["heart_disease", "Bệnh tim"], ["high_chol", "Mỡ máu cao"], ["high_glucose_history", "Từng có đường huyết cao"], ["pregnant", "Đang mang thai"]] as const;
export const CONDITIONS = [["ckd", "Bệnh thận mạn"], ["ascvd", "Tim mạch do xơ vữa"], ["hf", "Suy tim"], ["liver", "Bệnh gan"]] as const;
export const MEDS = [["metformin", "Metformin"], ["sulfonylurea", "Gliclazid, glimepirid"], ["sglt2", "Dapagliflozin, empagliflozin"], ["dpp4", "Sitagliptin, linagliptin"], ["glp1", "Tiêm GLP-1"], ["tzd", "Pioglitazon"], ["acarbose", "Acarbose"], ["insulin", "Insulin"], ["acei_arb", "Thuốc huyết áp ACEI/ARB"], ["nsaid", "Giảm đau NSAID"]] as const;

/** Bỏ ô trống trước khi gửi, để máy chủ biết là chưa đo chứ không phải bằng 0. */
export function clean(p: Profile): Profile {
  const out: Profile = {};
  for (const [k, v] of Object.entries(p)) if (v !== null && v !== undefined && v !== "" && !(Array.isArray(v) && !v.length)) out[k] = v;
  if (out.glucose === undefined) delete out.glucose_kind;
  if (!out.meds?.includes("metformin")) delete out.metformin_mg_day;
  delete out.bmi;
  return out;
}
/** Bước chứa ô sai đầu tiên, và câu báo. */
export function firstProblem(p: Profile) {
  for (const [key, l] of Object.entries(LIMITS)) {
    const v = p[key];
    if (typeof v === "number" && (v < l.min || v > l.max)) return { step: l.step, text: `${l.label} phải trong khoảng ${String(l.min).replace(".", ",")} đến ${l.max}.` };
  }
  return null;
}
