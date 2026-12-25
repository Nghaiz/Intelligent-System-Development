import { motion } from "motion/react";
import { fixed, num } from "@/lib/format";
import { SPRING, type Tone } from "@/lib/tone";
import { cn } from "@/lib/utils";

export type Interval = { id: string; label: string; value: number; lo: number; hi: number; tone: Tone; tag?: string };
type Props = { rows: readonly Interval[]; domain: readonly [number, number]; axis: string; label: string; active?: string | null; onPick?: (id: string) => void; ticks?: number };

/** Mỗi hàng một chấm và khoảng tin cậy; hai khoảng chồng nhau nhiều nghĩa là chưa chắc bên nào hơn. */
export function IntervalRows({ rows, domain, axis, label, active, onPick, ticks = 5 }: Props) {
  const [lo, hi] = domain;
  const at = (v: number) => ((v - lo) / (hi - lo)) * 100;
  return (
    <div role="group" aria-label={label}>
      <ul>
        {rows.map((r) => {
          const on = active === r.id;
          const Tag = onPick ? "button" : "div";
          return (
            <motion.li key={r.id} layout transition={SPRING} data-tone={r.tone}>
              <Tag type={onPick ? "button" : undefined} aria-pressed={onPick ? on : undefined} onClick={onPick ? () => onPick(r.id) : undefined} className={cn("group grid w-full grid-cols-[1fr_auto] items-center gap-x-4 rounded-lg py-2 text-left sm:grid-cols-[10.5rem_1fr_3.75rem]")}>
                <span className={cn("truncate", on ? "font-semibold text-ink" : "text-ink group-hover:text-deep")}>{r.label}{r.tag ? <span className="block text-sm text-ink-2">{r.tag}</span> : null}</span>
                <span className="text-right font-display text-lg font-bold tabular-nums sm:order-3">{fixed(r.value, 3)}</span>
                <span className="relative col-span-2 mx-2 h-8 sm:col-span-1">
                  <span aria-hidden className="absolute inset-x-0 top-1/2 h-px bg-line" />
                  <motion.span aria-hidden initial={false} animate={{ left: `${at(r.lo)}%`, width: `${at(r.hi) - at(r.lo)}%` }} transition={SPRING} className={cn("absolute top-1/2 h-3 -translate-y-1/2 rounded-full bg-strong", on ? "opacity-80" : "opacity-45")} />
                  <motion.span aria-hidden initial={false} animate={{ left: `${at(r.value)}%`, scale: on ? 1.3 : 1 }} transition={SPRING} className="absolute top-1/2 -mt-2.5 -ml-2.5 size-5 rounded-full border-[3px] border-(--paint,var(--paper)) bg-deep" />
                </span>
              </Tag>
            </motion.li>
          );
        })}
      </ul>
      <div className="grid sm:grid-cols-[10.5rem_1fr_3.75rem] sm:gap-x-4"><div className="relative mx-2 mt-1 h-14 text-sm text-ink-2 tabular-nums sm:col-start-2">
        {Array.from({ length: ticks }, (_, i) => lo + ((hi - lo) * i) / (ticks - 1)).map((t) => <span key={t} className="absolute -translate-x-1/2" style={{ left: `${at(t)}%` }}>{num(t, 3)}</span>)}
        <span className="absolute inset-x-0 bottom-0 text-center">{axis}</span>
      </div></div>
    </div>
  );
}
