import { useState } from "react";
import { num, pct } from "@/lib/format";
import { Band, Heading } from "@/ui/band";
import { DataTable } from "@/ui/data-table";
import { Segmented } from "@/ui/segmented";
import { Load } from "@/ui/states";
import { Bars } from "@/viz/bars";
import { Confusion } from "@/viz/confusion";
import { Figure } from "@/viz/figure";
import { IntervalRows } from "@/viz/interval-rows";
import { modelOf, useCompare, useShap, useSummary } from "./metrics";

const TASKS = [{ value: "full", label: "Có xét nghiệm" }, { value: "screening", label: "Chưa xét nghiệm" }, { value: "readmission", label: "Tái nhập viện" }] as const;
type Task = (typeof TASKS)[number]["value"];
const YES: Record<Task, string> = { full: "có bệnh", screening: "có bệnh", readmission: "nhập viện lại trong 30 ngày" };
/** Tệp SHAP của bài tái nhập viện chỉ có tên cột tiếng Anh. */
const FEATURE: Record<string, string> = {
  number_inpatient: "Số lần nằm viện năm trước", discharge_disposition_id: "Nơi chuyển đến khi ra viện", diag_1_group: "Nhóm chẩn đoán chính", age_mid: "Tuổi", number_diagnoses: "Số chẩn đoán", n_meds_active: "Số thuốc đang dùng",
  time_in_hospital: "Số ngày nằm viện", num_medications: "Số thuốc trong đợt", num_lab_procedures: "Số xét nghiệm", number_emergency: "Số lần cấp cứu năm trước", number_outpatient: "Số lần khám ngoại trú", medical_specialty: "Chuyên khoa",
  num_procedures: "Số thủ thuật", insulin: "Insulin", admission_source_id: "Nơi chuyển vào", admission_type_id: "Kiểu nhập viện", diabetesmed: "Có thuốc đái tháo đường", a1cresult: "Kết quả HbA1c", race: "Chủng tộc", gender: "Giới tính", change: "Có đổi thuốc",
};

/** Cùng tám mô hình trên ba bài toán khó dần: chọn bài, chọn mô hình, xem nó nhầm ở đâu và dựa vào gì. */
export function Tasks() {
  const [task, setTask] = useState<Task>("full");
  const [pick, setPick] = useState<string | null>(null);
  const compare = useCompare(), summary = useSummary(), shap = useShap(task);
  return (
    <Band under="clear" id="bai-toan">
      <div className="wrap">
        <div className="flex flex-wrap items-end justify-between gap-6">
          <Heading title="Ba bài toán, khó dần" />
          <Segmented label="Bài toán" value={task} onChange={(t) => { setTask(t); setPick(null); }} options={TASKS} />
        </div>
        <Load query={compare} label="Đang lấy điểm số">{(d) => {
          const all = Object.entries(d.tasks[task] ?? {}).sort((a, b) => b[1].pr_auc - a[1].pr_auc);
          const served = summary.data?.[task]?.served ?? all[0]?.[0] ?? "";
          const id = pick ?? served, now = d.tasks[task]?.[id];
          if (!now) return null;
          const c = now.confusion, lo = Math.min(...all.map(([, m]) => m.pr_auc_ci95[0])), hi = Math.max(...all.map(([, m]) => m.pr_auc_ci95[1])), step = [0.01, 0.02, 0.04, 0.05].find((x) => x * 4 >= Math.ceil(hi / x) * x - lo) ?? 0.05, right = Math.ceil(hi / step) * step;
          return (
            <div className="mt-14 grid grid-cols-1 gap-x-20 gap-y-16 lg:grid-cols-12">
              <Figure className="lg:col-span-7" title="Khoảng tin cậy của từng mô hình" note={`Đoán bừa thì được ${num(now.positive_rate, 3)}, bằng tỉ lệ người ${YES[task]}. Bấm một mô hình để xem nó nhầm ở đâu.`}
                table={<DataTable caption="Điểm số trên tập kiểm tra" rows={all} rowKey={([k]) => k} columns={[
                  { key: "ten", head: "Mô hình", cell: ([k]) => modelOf(k).label }, { key: "pr", head: "PR-AUC", right: true, cell: ([, m]) => m.pr_auc, sort: ([, m]) => m.pr_auc }, { key: "roc", head: "ROC-AUC", right: true, cell: ([, m]) => m.roc_auc, sort: ([, m]) => m.roc_auc },
                  { key: "f1", head: "F1", right: true, cell: ([, m]) => m.f1, sort: ([, m]) => m.f1 }, { key: "p", head: "Đúng khi báo", right: true, cell: ([, m]) => m.precision, sort: ([, m]) => m.precision }, { key: "r", head: "Tìm ra", right: true, cell: ([, m]) => m.recall, sort: ([, m]) => m.recall },
                  { key: "ece", head: "Lệch hiệu chỉnh", right: true, cell: ([, m]) => m.ece, sort: ([, m]) => m.ece }, { key: "ms", head: "Mỗi người, ms", right: true, cell: ([, m]) => num(m.ms_single_median, 2), sort: ([, m]) => m.ms_single_median },
                ]} />}>
                <IntervalRows label="PR-AUC và khoảng tin cậy 95 %" axis="PR-AUC, khoảng tin cậy 95 %" domain={[Math.max(0, right - step * 4), right]} active={id} onPick={setPick}
                  rows={all.map(([k, m]) => ({ id: k, ...modelOf(k), value: m.pr_auc, lo: m.pr_auc_ci95[0], hi: m.pr_auc_ci95[1], tag: k === served ? "đang dùng" : undefined }))} />
              </Figure>
              <Figure className="lg:col-span-5" title={`${modelOf(id).label} nhầm ở đâu`} note={`Tìm ra ${pct(now.recall, 0)} số người ${YES[task]}, bỏ sót ${num(c.fn, 0)} người.`}>
                <div data-tone={modelOf(id).tone}><Confusion label="Ma trận nhầm lẫn" labels={["Không", "Có"]} matrix={[[c.tn, c.fp], [c.fn, c.tp]]} /></div>
              </Figure>
              <Figure className="lg:col-span-12" title="Mô hình đang dùng dựa vào gì" note="Thanh dài nghĩa là yếu tố đó làm kết quả đổi nhiều.">
                <Load query={shap} label="Đang lấy mức ảnh hưởng">{(s) => <Bars className="gap-x-16 sm:columns-2 sm:space-y-0 [&>li]:break-inside-avoid" label="Mức ảnh hưởng trung bình của từng yếu tố" rows={s.mean_abs.slice(0, 8).map((f) => ({ id: f.feature, label: FEATURE[f.label_vi] ?? f.label_vi, value: f.mean_abs_shap }))} />}</Load>
              </Figure>
            </div>
          );
        }}</Load>
      </div>
    </Band>
  );
}
