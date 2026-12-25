/** Năm bộ dữ liệu: tên, nguồn, việc dùng, cột mở sẵn. */
export const SETS: Record<string, { name: string; source: string; use: string; col: string }> = {
  patients_lab: { name: "Hồ sơ có xét nghiệm", source: "Diabetes Prediction Dataset, Kaggle", use: "Dạy mô hình chính, có HbA1c và đường huyết.", col: "hba1c" },
  brfss: { name: "Khảo sát sức khỏe cộng đồng", source: "CDC BRFSS 2015", use: "Dạy bài sàng lọc khi chưa có xét nghiệm.", col: "bmi" },
  hospital: { name: "Bệnh án nội trú", source: "130 bệnh viện Hoa Kỳ, 1999 đến 2008, UCI", use: "Đoán ai phải nhập viện lại trong 30 ngày.", col: "time_in_hospital" },
  frankfurt: { name: "Bệnh viện Frankfurt", source: "Kaggle", use: "Thử mô hình trên người ở nơi khác.", col: "glucose" },
  pima: { name: "Phụ nữ Pima", source: "NIDDK", use: "Thử mô hình trên một nhóm người khác hẳn.", col: "glucose" },
};
const COL: Record<string, string> = {
  age: "Tuổi", sex: "Giới tính", gender: "Giới tính", bmi: "BMI", hba1c: "HbA1c", glucose: "Đường huyết", hypertension: "Tăng huyết áp", heart_disease: "Bệnh tim", smoking: "Hút thuốc", diabetes: "Có bệnh", high_bp: "Huyết áp cao", high_chol: "Mỡ máu cao",
  chol_check: "Có đo mỡ máu", smoker: "Từng hút thuốc", stroke: "Đột quỵ", heart_disease_or_attack: "Bệnh mạch vành", phys_activity: "Có vận động", fruits: "Ăn trái cây", veggies: "Ăn rau", hvy_alcohol_consump: "Uống nhiều rượu", any_healthcare: "Có bảo hiểm", no_docbc_cost: "Ngại khám vì tiền",
  gen_hlth: "Tự chấm sức khỏe", ment_hlth: "Ngày tinh thần kém", phys_hlth: "Ngày thể chất kém", diff_walk: "Khó đi lại", education: "Học vấn", income: "Thu nhập", pregnancies: "Số lần mang thai", blood_pressure: "Huyết áp", skin_thickness: "Nếp gấp da", insulin: "Insulin", dpf: "Chỉ số gia đình",
  race: "Chủng tộc", time_in_hospital: "Số ngày nằm viện", medical_specialty: "Chuyên khoa", num_lab_procedures: "Số xét nghiệm", num_procedures: "Số thủ thuật", num_medications: "Số thuốc", number_outpatient: "Lần khám ngoại trú", number_emergency: "Lần cấp cứu", number_inpatient: "Lần nhập viện",
  diag_1: "Chẩn đoán 1", diag_2: "Chẩn đoán 2", diag_3: "Chẩn đoán 3", number_diagnoses: "Số chẩn đoán", max_glu_serum: "Đường huyết cao nhất", a1cresult: "Kết quả HbA1c", change: "Có đổi thuốc", diabetesmed: "Có thuốc đái tháo đường", readmitted: "Nhập viện lại", readmit_30: "Trong 30 ngày",
};
export const colName = (c: string) => COL[c] ?? c;
/** Cột kỹ thuật không giúp người xem hiểu dữ liệu. */
export const HIDDEN = new Set(["rowid_src", "split", "encounter_id", "patient_nbr"]);
const VALUE: Record<string, string> = { female: "nữ", male: "nam", Female: "nữ", Male: "nam", never: "chưa từng", former: "đã bỏ", current: "đang hút", ever: "từng hút", "not current": "hiện không hút", unknown: "không rõ", Yes: "có", No: "không", NO: "không", Ch: "có", Steady: "giữ liều", Up: "tăng liều", Down: "giảm liều", None: "không đo", Norm: "bình thường" };
const YES = new Set(["diabetes", "hypertension", "heart_disease", "high_bp", "high_chol", "chol_check", "smoker", "stroke", "heart_disease_or_attack", "phys_activity", "fruits", "veggies", "hvy_alcohol_consump", "any_healthcare", "no_docbc_cost", "diff_walk", "readmit_30"]);
export function sayValue(col: string, v: string) {
  if (YES.has(col)) return v === "1" ? "Có" : "Không";
  const range = v.match(/^\[(\d+)-(\d+)\)$/);
  if (range) return `${range[1]} đến ${Number(range[2]) - 1} tuổi`;
  const s = VALUE[v] ?? v;
  return s.charAt(0).toUpperCase() + s.slice(1);
}
