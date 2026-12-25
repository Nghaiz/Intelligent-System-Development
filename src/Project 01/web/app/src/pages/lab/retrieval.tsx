import { useState } from "react";
import { num, pct } from "@/lib/format";
import { SERIES } from "@/lib/tone";
import { Band, Heading } from "@/ui/band";
import { DataTable } from "@/ui/data-table";
import { Load } from "@/ui/states";
import { CurvePlot } from "@/viz/curve-plot";
import { Figure } from "@/viz/figure";
import { useRag } from "./metrics";

const WAYS = [["hybrid_rerank", "Gộp rồi chấm lại"], ["dense", "Khớp nghĩa"], ["hybrid", "Gộp cả ba"], ["bm25", "Khớp từ"], ["graph", "Theo đồ thị"]] as const;

/** Tìm đúng đoạn tài liệu trong mấy kết quả đầu. */
export function Retrieval() {
  const query = useRag();
  const [on, setOn] = useState<string | null>(null);
  return (
    <Band id="tai-lieu">
      <div className="wrap">
        <Load query={query} label="Đang lấy điểm tìm kiếm">{(d) => {
          const rows = WAYS.flatMap(([id, label], i) => { const m = d.modes[id]?.all; return m ? [{ id, label, color: SERIES[i] ?? "var(--ink-2)", m }] : []; });
          const best = rows[0], graph = rows.find((r) => r.id === "graph");
          return (
            <div className="grid grid-cols-1 gap-x-20 gap-y-10 lg:grid-cols-12">
              <div className="lg:col-span-5">
                <Heading title="Tìm đúng đoạn cần đọc">{num(d.n_questions, 0)} câu hỏi, {num(d.by_lang.vi, 0)} câu tiếng Việt.</Heading>
                {best && graph ? <p className="mt-8 max-w-[24ch] font-display text-xl font-bold tracking-tight">Gộp rồi chấm lại đưa đúng đoạn lên đầu ở {pct(best.m["hit@1"], 0)} câu hỏi. Riêng đồ thị chỉ được {pct(graph.m["hit@1"], 0)}.</p> : null}
                <ul className="mt-8 space-y-1">{rows.map((r) => <li key={r.id}><button type="button" onPointerEnter={() => setOn(r.id)} onPointerLeave={() => setOn(null)} onFocus={() => setOn(r.id)} onBlur={() => setOn(null)} className="flex min-h-11 w-full max-w-sm items-center gap-3 text-left"><span aria-hidden className="size-4 rounded-full" style={{ background: r.color }} /><span className="flex-1">{r.label}</span><span className="font-display text-lg font-bold tabular-nums">{pct(r.m["hit@1"], 0)}</span></button></li>)}</ul>
              </div>
              <Figure className="lg:col-span-7" title="Càng xem nhiều kết quả càng dễ gặp" note="Tỉ lệ câu hỏi có đoạn đúng nằm trong số kết quả đầu."
                table={<DataTable caption="Điểm tìm kiếm" rows={rows} rowKey={(r) => r.id} columns={[{ key: "a", head: "Cách tìm", cell: (r) => r.label }, ...(["hit@1", "hit@5", "hit@10", "mrr", "ndcg"] as const).map((k) => ({ key: k, head: { "hit@1": "Đúng ở 1", "hit@5": "Trong 5", "hit@10": "Trong 10", mrr: "MRR", ndcg: "nDCG" }[k], right: true, cell: (r: (typeof rows)[number]) => r.m[k], sort: (r: (typeof rows)[number]) => r.m[k] }))]} />}>
                <CurvePlot label="Tỉ lệ tìm đúng theo số kết quả được xem" active={on} xLabel="Số kết quả được xem" yLabel="Tìm đúng" xDomain={[0, 10]} yDomain={[0.25, 1]} height={440}
                  curves={rows.map((r) => ({ id: r.id, label: r.label, color: r.color, dots: true, points: ([1, 3, 5, 8, 10] as const).map((k) => [k, r.m[`hit@${k}`]] as const) }))} />
              </Figure>
            </div>
          );
        }}</Load>
      </div>
    </Band>
  );
}
