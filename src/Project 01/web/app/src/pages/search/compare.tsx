import { useState } from "react";
import { useSearch } from "@/api/hooks";
import { ms } from "@/lib/format";
import { Band, Heading } from "@/ui/band";
import { Button } from "@/ui/button";
import { Segmented } from "@/ui/segmented";
import { RankFlow, type RankColumn } from "@/viz/rank-flow";
import { useWidth } from "@/viz/use-width";
import { sourceName, sourceTone } from "./library";

const MODES = [{ id: "bm25", label: "Khớp từ" }, { id: "dense", label: "Khớp nghĩa" }, { id: "graph", label: "Theo đồ thị" }, { id: "hybrid", label: "Gộp cả ba" }, { id: "hybrid_rerank", label: "Gộp rồi chấm lại" }] as const;
type Mode = (typeof MODES)[number]["id"];

/** Năm cách tìm trên cùng một câu; chỉ chạy khi người xem bấm. */
export function Compare({ q }: { q: string }) {
  const [on, setOn] = useState(false);
  const [pair, setPair] = useState<Mode>("bm25");
  const [ref, w] = useWidth(1200);
  const ask = on ? q : "";
  const all = [useSearch(ask, "bm25", 6), useSearch(ask, "dense", 6), useSearch(ask, "graph", 6), useSearch(ask, "hybrid", 6), useSearch(ask, "hybrid_rerank", 6)];
  const columns = MODES.map((m, i): RankColumn => {
    const d = all[i]?.data?.q === q ? all[i]?.data : undefined;
    return { id: m.id, label: m.label, note: all[i]?.isError ? "Không chạy được" : d ? ms(d.seconds * 1000) : undefined, items: d ? d.results.map((r) => ({ id: r.chunk_id, label: r.title, note: `${sourceName(r.source)}${r.page ? `, trang ${r.page}` : ""}`, tone: sourceTone(r.source) })) : all[i]?.isError ? [] : null };
  });
  const narrow = w < 900;
  const shown = narrow ? columns.filter((c) => c.id === pair || c.id === "hybrid_rerank") : columns;
  return (
    <Band fill="soft">
      <div className="wrap" ref={ref}>
        <div className="flex flex-wrap items-end justify-between gap-6">
          <Heading title="Năm cách tìm, năm thứ tự">Dải màu nối cùng một đoạn, nên thấy được đoạn nào nhảy lên đầu.</Heading>
          {on ? null : <Button size="lg" onClick={() => setOn(true)}>So năm cách tìm</Button>}
        </div>
        {on ? (
          <div className="mt-12">
            {narrow ? <Segmented className="mb-8" size="sm" label="Cách tìm đặt cạnh cách chấm lại" value={pair} onChange={setPair} options={MODES.filter((m) => m.id !== "hybrid_rerank").map((m) => ({ value: m.id, label: m.label }))} /> : null}
            <RankFlow label={`Thứ tự kết quả của các cách tìm cho câu: ${q}`} columns={shown} />
          </div>
        ) : null}
      </div>
    </Band>
  );
}
