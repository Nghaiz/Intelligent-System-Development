import { useState } from "react";
import { fixed, num } from "@/lib/format";
import { PageHero } from "@/ui/page-hero";
import { SectionNav } from "@/ui/section-nav";
import { Segmented } from "@/ui/segmented";
import { Load, Skeleton } from "@/ui/states";
import { SwarmRows } from "@/viz/swarm-rows";
import { useWidth } from "@/viz/use-width";
import { Agents } from "./agents";
import { FAMILY, mean, modelOf, useSeeds } from "./metrics";
import { Outside } from "./outside";
import { Questions } from "./questions";
import { Retina } from "./retina";
import { Retrieval } from "./retrieval";
import { Tasks } from "./tasks";
import { Tuning } from "./tuning";

const NAV = [
  { id: "bai-toan", label: "Ba bài toán" }, { id: "do", label: "Dò tham số" }, { id: "ngoai", label: "Người lạ" }, { id: "tac-tu", label: "Tác tử", tone: "rose" },
  { id: "tai-lieu", label: "Tài liệu" }, { id: "vong-mac", label: "Võng mạc", tone: "violet" }, { id: "hoi", label: "Hỏi ít hơn", tone: "sky" },
] as const;

export default function Lab() {
  const [set, setSet] = useState<"current" | "tuned">("current");
  const seeds = useSeeds();
  const [ref, w] = useWidth(800);
  const rows = Object.entries(seeds.data?.models ?? {}).map(([id, m]) => ({ id, ...modelOf(id), runs: m[set].runs.map((r) => r.test_pr_auc) }));
  const rank = [...rows].sort((a, b) => mean(b.runs) - mean(a.runs));
  const [one, two] = rank;
  return (
    <>
      <PageHero title="Mô hình nào đoán đúng hơn" shot="lab" figureClassName="h-[37rem] sm:h-[40rem] lg:h-[43rem]"
        lead={one && two ? `${one.label} đứng đầu, hơn ${two.label} có ${fixed(mean(one.runs) - mean(two.runs), 3)} điểm.` : "Tám mô hình, mỗi mô hình học lại năm lần."}
        figure={<div ref={ref} className="lg:pt-6"><Load query={seeds} skeleton={<Skeleton className="h-[34rem]" />}>{(d) => <SwarmRows rows={rows} domain={[0.8, 0.88]} ticks={[0.8, 0.82, 0.84, 0.86, 0.88]} axis="PR-AUC, càng sang phải càng tốt" height={w < 560 ? 560 : 650} label={`${rows.length} mô hình, mỗi mô hình ${d.seeds.length} lần chạy`} />}</Load></div>}>
        <Segmented label="Bộ siêu tham số" value={set} onChange={setSet} options={[{ value: "current", label: "Tham số ban đầu" }, { value: "tuned", label: "Sau khi dò" }]} />
        <ul className="mt-8 flex flex-wrap gap-x-6 gap-y-2">{FAMILY.map((f) => <li key={f.label} data-tone={f.tone} className="flex items-center gap-2"><span aria-hidden className="size-4 rounded-full bg-strong" />{f.label}</li>)}</ul>
        <p className="mt-6 max-w-[30rem] text-ink-2">Mỗi chấm là một lần huấn luyện lại{seeds.data ? `, ${num(seeds.data.seeds.length, 0)} lần cho mỗi mô hình` : ""}. PR-AUC đo khả năng tìm đúng người bệnh khi người bệnh là số ít.</p>
      </PageHero>
      <Tasks />
      <SectionNav items={NAV} />
      <Tuning />
      <Outside />
      <Agents />
      <Retrieval />
      <Retina />
      <Questions />
    </>
  );
}
