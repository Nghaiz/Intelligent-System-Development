/** Ý nghĩa của một vùng, không gắn với màu nào: giao diện tự chọn màu cho từng mức. */
export type Level = "low" | "good" | "watch" | "high";
/** Một vùng của dải chỉ số: kéo tới `to` (vùng cuối lấy hết phần còn lại). */
export type Zone = { to: number; label: string; level: Level };

const MGDL_PER_MMOL = 18.0182; // glucose 180,182 g/mol
export const toMmol = (mg: number) => mg / MGDL_PER_MMOL;
export const toMg = (mmol: number) => mmol * MGDL_PER_MMOL;

/** Đường huyết trung bình (mg/dL) từ HbA1c (%): ADAG, Diabetes Care 2008;31:1473 */
export const eag = (a1c: number) => 28.7 * a1c - 46.7;
export const a1cFromMean = (mg: number) => (mg + 46.7) / 28.7;
export const bmiOf = (cm: number, kg: number) => kg / (cm / 100) ** 2;

export type Scale = { min: number; max: number; step: number; zones: Zone[]; unit: string; source: string };
const QD = "QĐ 5481/QĐ-BYT";

/** Dải tham chiếu dùng chung. Đường huyết để mg/dL; hiển thị qua useGlucose(). */
export const SCALES = {
  hba1c: { min: 4, max: 14, step: 0.1, unit: "%", source: `${QD}, trang 9`, zones: [
    { to: 5.7, label: "Bình thường", level: "good" }, { to: 6.5, label: "Tiền đái tháo đường", level: "watch" }, { to: 14, label: "Đái tháo đường", level: "high" }] },
  fasting: { min: 50, max: 300, step: 1, unit: "mg/dL", source: `${QD}, trang 9`, zones: [
    { to: 70, label: "Hạ", level: "low" }, { to: 100, label: "Bình thường", level: "good" }, { to: 126, label: "Tiền đái tháo đường", level: "watch" }, { to: 300, label: "Đái tháo đường", level: "high" }] },
  bmi: { min: 15, max: 40, step: 0.1, unit: "kg/m²", source: "WHO, ngưỡng cho người châu Á", zones: [
    { to: 18.5, label: "Gầy", level: "low" }, { to: 23, label: "Vừa", level: "good" }, { to: 25, label: "Thừa cân", level: "watch" }, { to: 40, label: "Béo phì", level: "high" }] },
  egfr: { min: 0, max: 120, step: 1, unit: "mL/phút", source: "KDIGO 2022", zones: [
    { to: 30, label: "Suy giảm nặng", level: "high" }, { to: 60, label: "Suy giảm", level: "watch" }, { to: 90, label: "Giảm nhẹ", level: "watch" }, { to: 120, label: "Bình thường", level: "good" }] },
  sbp: { min: 80, max: 200, step: 1, unit: "mmHg", source: "Mốc huyết áp 130 và 140 mmHg", zones: [
    { to: 130, label: "Trong mức", level: "good" }, { to: 140, label: "Hơi cao", level: "watch" }, { to: 200, label: "Tăng huyết áp", level: "high" }] },
} satisfies Record<string, Scale>;

const LAST: Zone = { to: Infinity, label: "", level: "good" };
export const zoneOf = (zones: readonly Zone[], v: number) => zones.find((z) => v < z.to) ?? zones[zones.length - 1] ?? LAST;
