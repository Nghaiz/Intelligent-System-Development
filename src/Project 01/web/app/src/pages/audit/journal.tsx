import { ChevronDown, UserRoundCheck } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useMemo, useState } from "react";
import { useCase } from "@/api/hooks";
import { agentLook } from "@/lib/agents";
import { num } from "@/lib/format";
import { SPRING, type Tone } from "@/lib/tone";
import { cn } from "@/lib/utils";
import { LinkButton } from "@/shell/link";
import { AgentSteps } from "@/ui/agent-steps";
import { Band, Heading } from "@/ui/band";
import { Button } from "@/ui/button";
import { Chip } from "@/ui/chips";
import { stepsOfSession, useSession } from "@/ui/session";
import { Failed, Loading } from "@/ui/states";
import { agentTone, stepsOf, stepTime } from "@/ui/step-text";
import type { Entry, Kind } from "./use-journal";

const TONE: Record<Kind, Tone> = { back: "coral", chat: "rose", cut: "honey", smooth: "leaf" };
const FILTERS: { id: Kind | "review"; label: string }[] = [{ id: "back", label: "Bị trả lại" }, { id: "review", label: "Cần bác sĩ xem" }, { id: "chat", label: "Hỏi đáp" }, { id: "cut", label: "Dừng giữa chừng" }, { id: "smooth", label: "Đi thẳng" }];
const PAGE = 12;
const clock = new Intl.DateTimeFormat("vi-VN", { hour: "2-digit", minute: "2-digit" });
const day = new Intl.DateTimeFormat("vi-VN", { weekday: "long", day: "numeric", month: "numeric" });

/** Dòng thời gian mới nhất ở trên. Bấm một ca để đọc từng thông điệp. */
export function Journal({ entries, open, onOpen }: { entries: readonly Entry[]; open: string | null; onOpen: (id: string | null) => void }) {
  const [only, setOnly] = useState<Kind | "review" | null>(null);
  const [limit, setLimit] = useState(PAGE);
  const hits = useMemo(() => entries.filter((e) => !only || (only === "review" ? e.review : e.kind === only)), [entries, only]);
  const reach = open ? hits.findIndex((e) => e.id === open) + 1 : 0;
  const shown = hits.slice(0, Math.max(limit, reach));
  let last = "";
  return (
    <Band under="clear">
      <div className="wrap">
        <div className="flex flex-wrap items-end justify-between gap-x-12 gap-y-6">
          <Heading title="Từng ca một" />
          <div className="flex flex-wrap gap-2">{FILTERS.map((f) => <Chip key={f.id} on={only === f.id} onChange={(on) => { setOnly(on ? f.id : null); setLimit(PAGE); }}>{f.label}</Chip>)}</div>
        </div>
        {hits.length === 0 ? <p className="mt-12 text-lg text-ink-2">Chưa có ca nào thuộc nhóm này.</p> : null}
        <ol className="mt-10">
          <AnimatePresence initial={false} mode="popLayout">
            {shown.map((e) => {
              const when = new Date(e.row.ts), d = day.format(when), fresh = d !== last;
              last = d;
              return (
                <motion.li key={e.id} layout="position" transition={SPRING} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
                  {fresh ? <h3 className="pt-6 pb-4 text-xl first-letter:uppercase">{d}</h3> : null}
                  <Item entry={e} time={clock.format(when)} open={open === e.id} onToggle={() => onOpen(open === e.id ? null : e.id)} />
                </motion.li>
              );
            })}
          </AnimatePresence>
        </ol>
        {hits.length > shown.length ? <Button variant="secondary" size="lg" className="mt-10" onClick={() => setLimit(shown.length + 24)}>Xem thêm, còn {num(hits.length - shown.length, 0)} ca</Button> : null}
      </div>
    </Band>
  );
}

function Item({ entry: e, time, open, onToggle }: { entry: Entry; time: string; open: boolean; onToggle: () => void }) {
  return (
    <div data-tone={TONE[e.kind]} className="relative grid grid-cols-[3.75rem_1.75rem_1fr] gap-x-3 sm:grid-cols-[4.5rem_2.5rem_1fr] sm:gap-x-5">
      <time dateTime={e.row.ts} className="pt-5 text-right font-display text-lg font-bold tabular-nums">{time}</time>
      <span aria-hidden className="relative"><span className="absolute inset-y-0 left-1/2 w-2.5 -translate-x-1/2 bg-soft" /><span className={cn("absolute top-6 left-1/2 size-5 -translate-x-1/2 rounded-full bg-strong transition-transform duration-200", open && "scale-140")} /></span>
      <div className="min-w-0 pb-2">
        <button type="button" aria-expanded={open} onClick={onToggle} className="group grid w-full gap-x-8 gap-y-3 py-4 text-left lg:grid-cols-[1fr_auto] lg:items-center">
          <span className="min-w-0"><span className="block text-lg font-semibold group-hover:text-deep">{e.title}</span><span className="block text-ink-2">{e.outcome}</span></span>
          <span className="flex items-center gap-4"><Trail entry={e} /><span className="w-20 text-right font-semibold tabular-nums max-sm:hidden">{e.row.latency_ms === null ? "" : stepTime(e.row.latency_ms)}</span><ChevronDown aria-hidden className={cn("size-6 shrink-0 text-deep transition-transform duration-200 ease-out max-sm:ml-auto", open && "rotate-180")} /></span>
        </button>
        <AnimatePresence initial={false}>
          {open ? <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={{ duration: 0.26, ease: [0.23, 1, 0.32, 1] }} className="overflow-hidden"><Detail entry={e} /></motion.div> : null}
        </AnimatePresence>
      </div>
    </div>
  );
}

/** Đường đã đi, mỗi chấm một tác tử; chỗ bị trả lại màu đỏ. */
const Trail = ({ entry }: { entry: Entry }) => (
  <span aria-hidden className="flex items-center gap-1">
    {entry.row.agents.filter((a) => a.status !== "skipped").map((a, i) => <span key={i} data-tone={agentTone(a.agent)} title={agentLook(a.agent).label} className={cn("rounded-full", a.status === "veto" || a.status === "error" ? "size-4 bg-danger" : "size-3 bg-strong")} />)}
  </span>
);

function Detail({ entry }: { entry: Entry }) {
  const one = useCase(entry.caseId), chat = useSession(entry.sessionId);
  const query = entry.caseId ? one : chat;
  const steps = one.data ? stepsOf(one.data) : chat.data ? stepsOfSession(chat.data) : [];
  if (query.isError) return <Failed error={query.error} onRetry={() => void query.refetch()} />;
  if (!steps.length) return <Loading label="Đang đọc các thông điệp" />;
  const answer = chat.data?.messages.findLast((m) => m.role === "assistant")?.content;
  return (
    <div className="grid grid-cols-1 gap-x-16 gap-y-8 pt-4 pb-10 lg:grid-cols-12">
      <AgentSteps className="lg:col-span-7" steps={steps} label={`Các thông điệp của ca ${entry.title}`} />
      <div className="lg:col-span-5">
        {entry.review ? <p className="flex gap-3 text-lg font-semibold"><UserRoundCheck aria-hidden className="mt-0.5 size-6 shrink-0 text-deep" />Ca này cần bác sĩ xem lại.</p> : null}
        {entry.row.reasons.map((r) => <p key={r} className="mt-2">{r}</p>)}
        {answer ? <><h4 className="text-xl">Câu trả lời đã gửi</h4><p className="mt-3 whitespace-pre-line">{answer}</p></> : null}
        {entry.caseId && entry.kind !== "cut" ? <LinkButton to={`/analyze?case=${entry.caseId}`} variant="outline" className="mt-6">Mở báo cáo của ca</LinkButton> : null}
      </div>
    </div>
  );
}
