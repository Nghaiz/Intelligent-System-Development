import { AnimatePresence, motion } from "motion/react";
import { X } from "lucide-react";
import type { AgentCard } from "@/api/types";
import { agentLook } from "@/lib/agents";
import { ms, num } from "@/lib/format";
import { cn } from "@/lib/utils";
import { Button } from "@/ui/button";
import { agentTone, type AgentStep, stepTime } from "@/ui/step-text";
import type { Replay } from "./use-replay";

type Props = { card: AgentCard | undefined; replay: Replay; steps: readonly AgentStep[]; idle: string; onClose: () => void };

/** Một chỗ đọc duy nhất cạnh mạng: tác tử vừa bấm, hoặc lời của tác tử đang làm. */
export function Reader({ card, replay, steps, idle, onClose }: Props) {
  const { now, over, at } = replay;
  const id = card?.id ?? now?.agent;
  const bad = !card && (now?.status === "veto" || now?.status === "error");
  const look = id ? agentLook(id) : null;
  const total = steps.reduce((a, s) => a + (s.ms ?? 0), 0);
  return (
    <div className="min-h-48 sm:min-h-44" aria-live="polite" data-tone={id ? agentTone(id) : undefined}>
      <AnimatePresence mode="wait" initial={false}>
        <motion.div key={card ? `c-${card.id}` : `s-${at}`} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.16, ease: [0.23, 1, 0.32, 1] }}>
          {look && !over ? (
            <div className="flex items-start gap-4">
              <span className={cn("grid size-14 shrink-0 place-items-center rounded-full", bad ? "bg-danger text-on-deep" : "bg-strong text-on-strong")}><look.icon aria-hidden className="size-6.5" /></span>
              <div className="min-w-0 flex-1">
                <p className="flex items-baseline gap-3"><span className="font-semibold">{look.label}</span>{!card && now?.ms != null ? <span className="text-sm text-ink-2 tabular-nums">{stepTime(now.ms)}</span> : null}</p>
                <p className={cn("mt-1 font-display text-lg font-bold sm:text-xl tracking-tight", bad && "text-danger")}>{card ? card.role : bad && now?.status === "veto" ? `Trả lại. ${now.text}` : now?.text}</p>
                {card ? <p className="mt-2 text-ink-2">{card.tech}. {card.avg_ms === null ? "Chưa chạy lần nào trong nhật ký." : `Đã chạy ${num(card.calls_total, 0)} lần, mỗi lần ${stepTime(card.avg_ms)}.`}</p> : null}
              </div>
              {card ? <Button variant="ghost" size="icon" aria-label="Đóng phần giới thiệu tác tử" onClick={onClose}><X /></Button> : null}
            </div>
          ) : <p className="font-display text-xl font-bold tracking-tight">{over ? `Xong. Lúc chạy thật, cả lượt này mất ${ms(total)}.` : idle}</p>}
        </motion.div>
      </AnimatePresence>
    </div>
  );
}

/** Mỗi vạch một bước, bấm để nhảy tới. */
export function Scrub({ steps, replay, onSeek }: { steps: readonly AgentStep[]; replay: Replay; onSeek: (i: number) => void }) {
  return (
    <div className="flex h-11 items-center gap-1" role="group" aria-label="Các bước của ca đang phát">
      {steps.map((s, i) => s.status === "skipped" ? null : (
        <button key={s.id} type="button" aria-label={`Bước ${i + 1}: ${agentLook(s.agent).label}`} aria-current={replay.at === i ? "step" : undefined} onClick={() => onSeek(i)} className="group grid h-11 min-w-0 flex-1 items-center">
          <span className={cn("block rounded-full transition-[height,background-color] duration-200 group-hover:h-4", replay.at === i ? "h-4" : "h-2", i > replay.at ? "bg-deep/20" : s.status === "veto" ? "bg-danger" : "bg-deep")} />
        </button>
      ))}
    </div>
  );
}
