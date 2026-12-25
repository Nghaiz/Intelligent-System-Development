import { motion } from "motion/react";
import { useState } from "react";
import { fixed, num } from "@/lib/format";
import { SPRING } from "@/lib/tone";
import { cn } from "@/lib/utils";

export type RunRow = { id: string; label: string; runs: readonly number[]; note?: string };
type Props = { rows: readonly RunRow[]; domain: readonly [number, number]; axis: string; label: string; ticks?: number; digits?: number; active?: string | null; onPick?: (id: string) => void };

/** Mỗi hàng một mô hình, mỗi chấm một lần chạy, vạch đậm là trung bình. Dùng khi khác biệt nhỏ hơn dao động. */
export function RunDots({ rows, domain, axis, label, ticks = 5, digits = 3, active, onPick }: Props) {
  const [hover, setHover] = useState<string | null>(null);
  const [lo, hi] = domain;
  const at = (v: number) => `${((v - lo) / (hi - lo)) * 100}%`;
  const marks = Array.from({ length: ticks }, (_, i) => lo + ((hi - lo) * i) / (ticks - 1));
  const mean = (r: RunRow) => r.runs.reduce((a, b) => a + b, 0) / Math.max(1, r.runs.length);
  const focus = hover ?? active;
  return (
    <div aria-label={label} role="group" className="relative">
      <ul>
        {rows.map((r) => {
          const m = mean(r);
          return (
            <motion.li key={r.id} layout transition={SPRING} className="border-b">
              <button type="button" aria-label={`${r.label}, trung bình ${fixed(m, digits)} qua ${r.runs.length} lần chạy`} onClick={() => onPick?.(r.id)} onPointerEnter={() => setHover(r.id)} onPointerLeave={() => setHover(null)} onFocus={() => setHover(r.id)} onBlur={() => setHover(null)}
                className={cn("grid w-full grid-cols-[1fr_auto] items-center gap-x-4 py-3 text-left transition-opacity sm:grid-cols-[11rem_1fr_4.5rem]", focus && focus !== r.id && "opacity-40", !onPick && "cursor-default!")}>
                <span className="min-w-0"><span className="block truncate font-semibold">{r.label}</span>{r.note ? <span className="block truncate text-sm text-ink-2">{r.note}</span> : null}</span>
                <span className="text-right font-display text-lg font-bold tabular-nums sm:order-3">{fixed(m, digits)}</span>
                <span className="relative col-span-2 mx-2 h-8 sm:col-span-1">
                  <span className="absolute top-1/2 h-0.5 -translate-y-1/2 bg-deep/30" style={{ left: at(Math.min(...r.runs)), right: `calc(100% - ${at(Math.max(...r.runs))})` }} />
                  {r.runs.map((v, i) => <motion.span key={i} title={fixed(v, digits)} initial={false} animate={{ left: at(v) }} transition={SPRING} style={{ top: `${50 + ((i % 3) - 1) * 30}%` }} className="absolute size-3 -translate-1/2 rounded-full bg-strong" />)}
                  <motion.span initial={false} animate={{ left: at(m) }} transition={SPRING} className="absolute top-0 h-full w-1 -translate-x-1/2 rounded-full bg-deep" />
                </span>
              </button>
            </motion.li>
          );
        })}
      </ul>
      <div className="grid sm:grid-cols-[11rem_1fr_4.5rem] sm:gap-x-4"><div className="relative mx-2 mt-2 h-14 text-sm text-ink-2 tabular-nums sm:col-start-2">
        {marks.map((m) => <span key={m} className="absolute -translate-x-1/2" style={{ left: at(m) }}>{num(m, 3)}</span>)}
        <span className="absolute inset-x-0 bottom-0 text-center">{axis}</span>
      </div></div>
    </div>
  );
}
