import { fixed, num } from "@/lib/format";
import { SERIES } from "@/lib/tone";
import { Band, Heading } from "@/ui/band";
import { DataTable } from "@/ui/data-table";
import { Load } from "@/ui/states";
import { Bars } from "@/viz/bars";
import { CurvePlot } from "@/viz/curve-plot";
import { Figure } from "@/viz/figure";
import { useCompare, useNhanes } from "./metrics";

const zip = (a: readonly number[], b: readonly number[]) => a.map((x, i) => [x, b[i] ?? 0] as const);

/** Kiểm trên khảo sát NHANES, người mà mô hình chưa từng gặp. */
export function Outside() {
  const bench = useNhanes(), home = useCompare().data?.tasks.full?.xgboost?.roc_auc;
  return (
    <Band id="ngoai">
      <div className="wrap">
        <Load query={bench} label="Đang lấy số liệu khảo sát">{(b) => {
          const r = b.risk.self_report, c = b.curves;
          const rows = [...Object.entries(r.model_roc_auc).map(([id, value]) => ({ id, label: id, value })), { id: "avg", label: "Trung bình năm mô hình", value: r.ensemble_roc_auc }, { id: "hba1c", label: "Chỉ nhìn HbA1c", value: r.hba1c_only_roc_auc }].sort((x, y) => y.value - x.value);
          const calib = c.calib_p.flatMap((p, i) => { const y = c.calib_y[i]; return p === null || y == null ? [] : [{ p, y, n: c.calib_n[i] ?? 0 }]; }).filter((k) => k.n >= 5);
          const below = calib.filter((k) => k.y > k.p).length;
          return (
            <>
              <Heading title="Gặp người lạ thì sao">{num(b.n, 0)} người trong khảo sát sức khỏe Hoa Kỳ {b.cycle.replace("-", " đến ")}, không ai có trong dữ liệu học.</Heading>
              <p className="mt-8 max-w-[34ch] font-display text-xl font-bold tracking-tight">XGBoost tụt từ {home ? fixed(home, 3) : "mức cũ"} xuống {fixed(r.roc_auc, 3)}. Lấy trung bình năm mô hình thì giữ được {fixed(r.ensemble_roc_auc, 3)}.</p>
              <div className="mt-14 grid grid-cols-1 gap-x-20 gap-y-16 lg:grid-cols-2">
                <Figure title="Đường ROC" note="Càng ôm góc trên trái càng tốt. Bước hiệu chỉnh gộp nhiều người vào cùng một mức nên đường bị gãy." keys={[{ label: "Trước hiệu chỉnh", color: SERIES[0] }, { label: "Sau hiệu chỉnh", color: SERIES[1] }]}
                  table={<DataTable caption="ROC-AUC trên khảo sát" rows={rows} rowKey={(x) => x.id} columns={[{ key: "a", head: "Cách đoán", cell: (x) => x.label }, { key: "b", head: "ROC-AUC", right: true, cell: (x) => fixed(x.value, 3), sort: (x) => x.value }]} />}>
                  <CurvePlot label="Đường ROC của XGBoost trên khảo sát NHANES" xLabel="Báo nhầm" yLabel="Tìm ra" diagonal="Đoán bừa" curves={[{ id: "raw", label: "Trước hiệu chỉnh", color: SERIES[0], points: zip(c.raw_fpr, c.raw_tpr) }, { id: "cal", label: "Sau hiệu chỉnh", color: SERIES[1], points: zip(c.fpr, c.tpr) }]} />
                </Figure>
                <Figure title="Nói 30 % có đúng là 30 % không" note={`${below} trên ${calib.length} điểm nằm trên đường chéo: ở nhóm người này mô hình thường đoán thấp hơn thực tế. Nhóm dưới 5 người không vẽ.`}
                  table={<DataTable caption="Hiệu chỉnh theo nhóm xác suất" rows={calib} rowKey={(x) => String(x.p)} columns={[{ key: "p", head: "Mô hình nói", cell: (x) => fixed(x.p, 3) }, { key: "y", head: "Thực tế", right: true, cell: (x) => fixed(x.y, 3) }, { key: "n", head: "Số người", right: true, cell: (x) => num(x.n, 0) }]} />}>
                  <CurvePlot label="Biểu đồ hiệu chỉnh trên khảo sát NHANES" xLabel="Mô hình nói" yLabel="Thực tế mắc" diagonal="Khớp hoàn toàn" curves={[{ id: "c", label: "XGBoost", color: SERIES[4], points: calib.map((k) => [k.p, k.y] as const), dots: true }]} />
                </Figure>
                <Figure className="lg:col-span-2" title="ROC-AUC của từng cách đoán" note={`Riêng con số HbA1c đã được ${fixed(r.hba1c_only_roc_auc, 3)}.`}>
                  <Bars className="gap-x-16 sm:columns-2 sm:space-y-0 [&>li]:break-inside-avoid" label="ROC-AUC trên khảo sát" max={1} format={(v) => fixed(v, 3)} rows={rows.map((x) => ({ ...x, tone: x.id === "hba1c" ? "honey" as const : x.id === "avg" ? "sky" as const : ["XGBoost", "LightGBM"].includes(x.id) ? "leaf" as const : "violet" as const }))} />
                </Figure>
              </div>
            </>
          );
        }}</Load>
      </div>
    </Band>
  );
}
