import type { UseQueryResult } from "@tanstack/react-query";
import { useState } from "react";
import type { AgentCard } from "@/api/types";
import { agentLook } from "@/lib/agents";
import { ms, num } from "@/lib/format";
import { Band } from "@/ui/band";
import { DataTable } from "@/ui/data-table";
import { Load } from "@/ui/states";
import { agentTone } from "@/ui/step-text";
import { Figure } from "@/viz/figure";
import { LogTrack } from "@/viz/log-track";

const TICKS = [{ value: 0.01, label: "0,01 ms" }, { value: 1, label: "1 ms" }, { value: 100, label: "0,1 giây" }, { value: 10000, label: "10 giây" }];
const lower = (xs: readonly string[]) => xs.join(", ");

/** Ai nhanh ai chậm, trên trục lôgarit; bấm một tác tử để xem nó nhận gì, trả gì. */
export function Speed({ cards }: { cards: UseQueryResult<AgentCard[]> }) {
  const [id, setId] = useState("Advisor");
  return (
    <Band fill="soft">
      <div className="wrap">
        <Load query={cards} label="Đang lấy danh sách tác tử">{(all) => {
          const timed = all.flatMap((c) => (c.avg_ms === null ? [] : [{ id: c.id, label: agentLook(c.id).label, icon: agentLook(c.id).icon, tone: agentTone(c.id), value: c.avg_ms, text: ms(c.avg_ms) }]));
          const slow = timed.reduce((a, b) => (b.value > a.value ? b : a), timed[0] ?? { label: "", value: 0 });
          const now = all.find((c) => c.id === id) ?? all[0];
          return (
            <>
              <Figure title="Ai nhanh, ai chậm" note={`${slow.label} chậm nhất vì phải viết bằng mô hình ngôn ngữ, trung bình ${ms(slow.value)} một lần. Mỗi vạch trên trục gấp trăm lần vạch trước.`}
                table={<DataTable caption="Mười bốn tác tử" rows={all} rowKey={(c) => c.id} columns={[
                  { key: "ten", head: "Tác tử", cell: (c) => c.label_vi }, { key: "viec", head: "Việc", cell: (c) => <span className="block min-w-72">{c.role}</span> },
                  { key: "goi", head: "Lượt chạy", right: true, cell: (c) => num(c.calls_total, 0), sort: (c) => c.calls_total }, { key: "ms", head: "Mỗi lượt", right: true, cell: (c) => (c.avg_ms === null ? "chưa chạy" : ms(c.avg_ms)), sort: (c) => c.avg_ms ?? -1 },
                ]} />}>
                <LogTrack label="Thời gian trung bình của từng tác tử" items={timed} ticks={TICKS} active={now?.id} onPick={setId} />
              </Figure>
              {now ? (
                <div className="mt-12 grid grid-cols-1 gap-x-16 gap-y-6 lg:grid-cols-12" data-tone={agentTone(now.id)} aria-live="polite">
                  <div className="lg:col-span-5"><h3 className="text-2xl">{now.label_vi}</h3><p className="mt-3 text-lg">{now.role}</p></div>
                  <dl className="grid content-start gap-x-10 gap-y-8 sm:grid-cols-2 lg:col-span-7">
                    {[["Nhận vào", lower(now.inputs)], ["Trả ra", lower(now.outputs)], ["Làm bằng", now.tech], ["Có mặt ở", now.flow.map((f) => (f === "A" ? "khám hồ sơ" : "hỏi đáp")).join(" và ")]].map(([k, v]) => <div key={k}><dt className="font-semibold text-deep">{k}</dt><dd className="mt-1">{v}</dd></div>)}
                  </dl>
                </div>
              ) : null}
            </>
          );
        }}</Load>
      </div>
    </Band>
  );
}
