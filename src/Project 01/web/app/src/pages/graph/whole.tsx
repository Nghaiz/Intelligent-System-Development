import { z } from "zod";
import { useMetric, useStatus } from "@/api/hooks";
import { num } from "@/lib/format";
import { kindName } from "@/three/kinds";
import { Band, Heading } from "@/ui/band";
import { DataTable } from "@/ui/data-table";
import { Load } from "@/ui/states";
import { Bars } from "@/viz/bars";
import { Figure } from "@/viz/figure";
import { relationName } from "./relation";

const count = z.record(z.string(), z.number());
const schema = z.object({ by_label: count, by_type: count });
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const order = (r: Record<string, number>) => Object.entries(r).sort((a, b) => b[1] - a[1]);

/** Quy mô cả đồ thị, phần không vẽ hết lên màn hình được. */
export function Whole({ fill }: { fill: "soft" | "paper" }) {
  const total = useStatus().data?.neo4j.nodes;
  const stats = useMetric("kg_stats", schema);
  return (
    <Band fill={fill}>
      <div className="wrap">
        <Load query={stats} label="Đang đếm đồ thị">{(d) => {
          const labels = order(d.by_label), types = order(d.by_type);
          return (
            <>
              <Heading title={total ? `Phía sau có ${num(total, 0)} nút` : "Phía sau còn nhiều hơn"}>Lớp lâm sàng ở trên lấy từ hướng dẫn điều trị. Phần lớn còn lại là bài báo và dữ liệu sinh học.</Heading>
              <div className="mt-12 grid grid-cols-1 gap-x-20 gap-y-14 lg:grid-cols-2">
                <Figure title="Nút theo loại" table={<DataTable caption="Số nút theo loại" rows={labels} rowKey={([k]) => k} columns={[{ key: "k", head: "Loại", cell: ([k]) => kindName(k) }, { key: "n", head: "Số nút", right: true, cell: ([, n]) => num(n, 0), sort: ([, n]) => n }]} />}>
                  <Bars label="Số nút theo loại" format={(v) => num(v, 0)} rows={labels.slice(0, 8).map(([k, value]) => ({ id: k, label: kindName(k), value }))} />
                </Figure>
                <Figure title="Quan hệ theo loại" table={<DataTable caption="Số quan hệ theo loại" rows={types} rowKey={([k]) => k} columns={[{ key: "k", head: "Quan hệ", cell: ([k]) => cap(relationName(k)) }, { key: "n", head: "Số cạnh", right: true, cell: ([, n]) => num(n, 0), sort: ([, n]) => n }]} />}>
                  <Bars label="Số quan hệ theo loại" format={(v) => num(v, 0)} rows={types.slice(0, 8).map(([k, value]) => ({ id: k, label: cap(relationName(k)), value, tone: "sky" as const }))} />
                </Figure>
              </div>
            </>
          );
        }}</Load>
      </div>
    </Band>
  );
}
