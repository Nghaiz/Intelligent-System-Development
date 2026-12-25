import { fixed, num } from "@/lib/format";
import { SERIES } from "@/lib/tone";
import { LinkButton } from "@/shell/link";
import { Band, Heading } from "@/ui/band";
import { DataTable } from "@/ui/data-table";
import { Load } from "@/ui/states";
import { CurvePlot } from "@/viz/curve-plot";
import { Figure } from "@/viz/figure";
import { mean, useRl } from "./metrics";

const RULE = [["fixed_importance", "Thứ tự cố định, câu quan trọng trước"], ["greedy_info", "Câu cho nhiều thông tin nhất"], ["random", "Hỏi ngẫu nhiên"]] as const;

/** Học tăng cường chọn câu hỏi: hỏi ít hơn mà đoán không kém đi nhiều. */
export function Questions() {
  const query = useRl();
  return (
    <Band tone="sky" id="hoi">
      <div className="wrap">
        <Load query={query} label="Đang lấy kết quả học hỏi">{(d) => {
          const dqn = Object.entries(d.dqn_adaptive).map(([price, xs]) => ({ price, q: mean(xs.map((x) => x.questions)), auc: mean(xs.map((x) => x.auc)), times: xs.length })).sort((a, b) => a.q - b.q);
          const all = d.policies.fixed_importance?.curve.at(-1), few = dqn[0];
          return (
            <div className="grid grid-cols-1 gap-x-20 gap-y-10 lg:grid-cols-12">
              <div className="lg:col-span-4">
                <Heading title="Hỏi ít câu hơn">Tác tử học tăng cường tự chọn câu hỏi tiếp theo và biết lúc nào nên dừng.</Heading>
                {all && few ? <p className="mt-8 font-display text-xl font-bold tracking-tight">Hỏi khoảng {num(few.q, 0)} câu được AUC {fixed(few.auc, 3)}. Hỏi đủ {num(all.k, 0)} câu được {fixed(all.auc, 3)}.</p> : null}
                <p className="mt-3 text-ink-2">Ở cùng số câu, hỏi theo thứ tự cố định vẫn ngang ngửa. Lợi thế của tác tử là đổi câu hỏi theo từng người.</p>
                <LinkButton to="/screen" className="mt-8">Thử sàng lọc nhanh</LinkButton>
              </div>
              <Figure className="lg:col-span-8" title="Đoán đúng tới đâu sau mỗi câu hỏi" note={`Chấm trên ${num(d.n_test, 0)} người.`} keys={[{ label: "Học tăng cường", color: SERIES[3] }, ...RULE.map(([, label], i) => ({ label, color: SERIES[i] ?? "" }))]}
                table={<DataTable caption="Học tăng cường với các mức phạt mỗi câu hỏi" rows={dqn} rowKey={(r) => r.price} columns={[{ key: "p", head: "Phạt mỗi câu", cell: (r) => r.price.replace(".", ",") }, { key: "q", head: "Số câu", right: true, cell: (r) => num(r.q, 1), sort: (r) => r.q }, { key: "a", head: "AUC", right: true, cell: (r) => fixed(r.auc, 3), sort: (r) => r.auc }, { key: "t", head: "Lần học", right: true, cell: (r) => r.times }]} />}>
                <CurvePlot height={440} label="AUC theo số câu đã hỏi" xLabel="Số câu đã hỏi" yLabel="AUC" xDomain={[0, 25]} yDomain={[0.6, 0.85]}
                  curves={[...RULE.map(([id, label], i) => ({ id, label, color: SERIES[i] ?? "", points: (d.policies[id]?.curve ?? []).filter((c) => c.auc >= 0.6).map((c) => [c.k, c.auc] as const) })), { id: "dqn", label: "Học tăng cường", color: SERIES[3], dots: true, points: dqn.map((x) => [x.q, x.auc] as const) }]} />
              </Figure>
            </div>
          );
        }}</Load>
      </div>
    </Band>
  );
}
