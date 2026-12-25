import { useState } from "react";
import { fixed, num } from "@/lib/format";
import { Band, Heading } from "@/ui/band";
import { Load } from "@/ui/states";
import { Chip } from "@/ui/chips";
import { DataTable } from "@/ui/data-table";
import { Figure } from "@/viz/figure";
import { TrialPlot } from "@/viz/trial-plot";
import { mean, modelOf, useSeeds, useTune } from "./metrics";

/** Dò siêu tham số có đáng công không: nhìn từng lần thử, rồi đối chiếu với tập kiểm tra. */
export function Tuning() {
  const [id, setId] = useState("xgboost");
  const tune = useTune(), seeds = useSeeds();
  return (
    <Band fill="soft" id="do">
      <div className="wrap">
        <Heading title="Dò tham số có đáng công không" />
        <Load query={tune} label="Đang lấy các lần thử">{(d) => {
          const m = d.models[id], look = modelOf(id), s = seeds.data?.models[id];
          const shift = s ? mean(s.tuned.runs.map((r) => r.test_pr_auc)) - mean(s.current.runs.map((r) => r.test_pr_auc)) : null;
          if (!m) return null;
          return (
            <div className="mt-8 grid grid-cols-1 gap-x-16 gap-y-10 lg:grid-cols-12">
              <div className="lg:col-span-4">
                <div className="flex flex-wrap gap-2" role="group" aria-label="Mô hình">{Object.keys(d.models).map((k) => <Chip key={k} tone={modelOf(k).tone} on={k === id} onChange={() => setId(k)}>{modelOf(k).label}</Chip>)}</div>
                <p className="mt-8 font-display text-xl font-bold tracking-tight" aria-live="polite">{num(m.n_trials, 0)} lần thử nâng {look.label} thêm {fixed(m.gain_val, 4)} trên tập kiểm định.</p>
                {shift !== null ? <p className="mt-3 text-lg">Sang tập kiểm tra, mức đổi là {shift >= 0 ? "tăng" : "giảm"} {fixed(Math.abs(shift), 4)}{shift > 0 ? "." : ", nên hệ thống giữ tham số ban đầu."}</p> : null}
              </div>
              <Figure className="lg:col-span-8" title="Từng lần thử" note={`Vạch đứt là tham số ban đầu. ${m.n_pruned ? `${num(m.n_pruned, 0)} vòng tròn rỗng là lần bị dừng sớm vì thua rõ.` : "Không lần nào bị dừng sớm."}`}
                table={<DataTable caption="Kết quả dò của tám mô hình" rows={Object.entries(d.models)} rowKey={([k]) => k} columns={[
                  { key: "ten", head: "Mô hình", cell: ([k]) => modelOf(k).label }, { key: "n", head: "Lần thử", right: true, cell: ([, x]) => x.n_trials, sort: ([, x]) => x.n_trials }, { key: "cut", head: "Dừng sớm", right: true, cell: ([, x]) => x.n_pruned },
                  { key: "a", head: "Ban đầu", right: true, cell: ([, x]) => fixed(x.current_val_pr_auc, 4) }, { key: "b", head: "Tốt nhất", right: true, cell: ([, x]) => fixed(x.best_val_pr_auc, 4), sort: ([, x]) => x.best_val_pr_auc },
                ]} />}>
                <TrialPlot label={`Các lần thử của ${look.label}`} yLabel="PR-AUC kiểm định" tone={look.tone} start={m.current_val_pr_auc} trials={m.trials.map((t) => ({ n: t.n, value: t.val_pr_auc, best: t.best_so_far }))} />
              </Figure>
            </div>
          );
        }}</Load>
      </div>
    </Band>
  );
}
