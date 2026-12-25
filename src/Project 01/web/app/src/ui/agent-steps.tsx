import { motion } from "motion/react";
import { agentLook } from "@/lib/agents";
import { cn } from "@/lib/utils";
import { type AgentStep, agentTone, stepTime } from "./step-text";

const IN = 48; // đoạn lùi vào khi đang sửa lại
type Props = { steps: readonly AgentStep[]; /** Bước đang chạy; bỏ trống thì mọi bước đều rõ. */ at?: number; onPick?: (index: number) => void; label: string; className?: string };

/** Các bước của một ca từ trên xuống. Bước bị trả lại rẽ sang nhánh sửa, sửa đạt rồi mới về lại dòng chính. */
export function AgentSteps({ steps, at, onPick, label, className }: Props) {
  const shown = steps.map((s, index) => ({ ...s, index })).filter((s) => s.status !== "skipped");
  let detour = false;
  const rows = shown.map((s) => {
    const aside = detour;
    const veto = s.status === "veto";
    if (veto) detour = true;
    else if (s.agent === "RuleGuard" || s.agent === "Critic") detour = false;
    return { ...s, veto, x: aside ? IN : 0 };
  });
  return (
    <ol aria-label={label} className={className}>
      {rows.map((s, i) => {
        const next = rows[i + 1];
        const look = agentLook(s.agent);
        const on = at === s.index, later = at !== undefined && s.index > at;
        const bad = s.veto || s.status === "error";
        const Tag = onPick ? "button" : "div";
        return (
          <li key={s.id} data-tone={agentTone(s.agent)} className="relative">
            {next ? (
              <svg aria-hidden viewBox="0 0 96 100" preserveAspectRatio="none" className="absolute top-6 left-0 h-full w-24 overflow-visible">
                <path d={`M${24 + s.x} 0C${24 + s.x} 55 ${24 + next.x} 45 ${24 + next.x} 100`} fill="none" stroke={s.veto ? "var(--danger)" : "var(--strong)"} strokeWidth={4} strokeDasharray={s.veto ? "1 9" : undefined} strokeLinecap="round" vectorEffect="non-scaling-stroke" className={cn("transition-opacity duration-300", later && "opacity-25")} />
              </svg>
            ) : null}
            <Tag type={onPick ? "button" : undefined} aria-current={on ? "step" : undefined} onClick={onPick ? () => onPick(s.index) : undefined}
              className={cn("group relative flex w-full items-start gap-4 pb-6 text-left")} style={{ paddingLeft: s.x }}>
              <motion.span initial={false} animate={{ scale: on ? 1.18 : 1 }} transition={{ type: "spring", stiffness: 260, damping: 18 }} className={cn("grid size-12 shrink-0 place-items-center rounded-full transition-opacity duration-300", later && "opacity-55", bad ? "bg-danger text-on-deep" : "bg-strong text-on-strong")}>
                <look.icon aria-hidden className="size-5.5" />
              </motion.span>
              <span className="min-w-0 flex-1 pt-0.5">
                <span className="flex flex-wrap items-baseline gap-x-3"><span className={cn("font-semibold", onPick && "group-hover:text-deep")}>{look.label}</span>{s.veto ? <span className="font-semibold text-danger">trả lại</span> : null}{s.ms !== null ? <span className="text-sm text-ink-2 tabular-nums">{stepTime(s.ms)}</span> : null}</span>
                <span className={cn("block", on ? "text-ink" : "text-ink-2")}>{s.text}</span>
              </span>
            </Tag>
          </li>
        );
      })}
    </ol>
  );
}
