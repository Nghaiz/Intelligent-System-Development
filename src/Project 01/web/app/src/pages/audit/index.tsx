import { useMemo, useRef, useState } from "react";
import { agentLook } from "@/lib/agents";
import { dateTime, num } from "@/lib/format";
import { LinkButton } from "@/shell/link";
import { PageHero } from "@/ui/page-hero";
import { Empty, Load } from "@/ui/states";
import { type Station, type Thread, Threads } from "@/viz/threads";
import { Journal } from "./journal";
import { type Entry, type Kind, useJournal } from "./use-journal";

/** Thứ tự trạm hợp cho cả hai luồng: đi tới là sang phải, bị trả lại là vòng về trái. */
const LINE = ["Supervisor", "Intake", "Risk", "Treatment", "Knowledge", "RuleGuard", "Nutrition", "Lifestyle", "Pharmacy", "FollowUp", "Monitor", "Advisor", "Critic"];
const A = LINE.filter((id) => id !== "Knowledge" && id !== "Advisor" && id !== "Critic");
const stations = A.map((id): Station => ({ id, ...agentLook(id) }));
/** Ca bị trả lại nằm trên cùng để vòm nhấc lên không phải băng qua các sợi khác. */
const RANK: Record<Kind, number> = { back: 0, smooth: 1, chat: 1, cut: 2 };
const DRAWN = 60;

export default function Audit() {
  const { audit, entries } = useJournal();
  const [open, setOpen] = useState<string | null>(null);
  const list = useRef<HTMLDivElement>(null);
  const runs = useMemo(() => entries.filter((e) => e.row.flow === "A").slice(0, DRAWN), [entries]);
  const threads = useMemo(() => [...runs].sort((a, b) => RANK[a.kind] - RANK[b.kind]).map((e): Thread => ({
    id: e.id, cut: e.kind === "cut", route: e.row.agents.filter((a) => a.status !== "skipped" && !(e.kind === "cut" && a.agent === "Monitor")).map((a) => a.agent),
  })), [runs]);
  const by = useMemo(() => new Map(entries.map((e) => [e.id, e])), [entries]);
  const backs = runs.filter((e) => e.kind === "back").length;
  const say = (e: Entry | undefined) => (e ? <><b className="block font-semibold">{e.title}</b><span className="opacity-85">{dateTime(e.row.ts)}. {e.outcome}</span></> : null);

  return (
    <>
      <PageHero title="Nhật ký" layout="stage" shot="audit" figureClassName="h-[44rem] sm:h-[44rem] lg:top-[10.5rem]"
        lead={runs.length ? `${num(runs.length, 0)} ca gần nhất, mỗi sợi một ca. ${num(backs, 0)} ca từng bị trả lại để sửa.` : "Mỗi sợi là một ca đã chạy qua các tác tử."}
        figure={runs.length ? <Threads label={`${runs.length} ca đi qua mười tác tử`} stations={stations} threads={threads} backLabel={backs ? `${num(backs, 0)} ca quay lại Phương án` : undefined} active={open} describe={(id) => say(by.get(id))} onPick={(id) => { setOpen(id); list.current?.scrollIntoView({ behavior: "smooth" }); }} /> : null} />
      <div ref={list}>
        <Load query={audit} label="Đang mở nhật ký" isEmpty={(d) => d.length === 0} empty={<Empty title="Chưa có ca nào" action={<LinkButton to="/analyze">Khám hồ sơ đầu tiên</LinkButton>}>Khám một hồ sơ hoặc hỏi một câu là nhật ký có dòng đầu tiên.</Empty>}>
          {() => <Journal entries={entries} open={open} onOpen={setOpen} />}
        </Load>
      </div>
    </>
  );
}
