import { motion } from "motion/react";
import { num } from "@/lib/format";
import { SPRING, type Tone } from "@/lib/tone";
import { cn } from "@/lib/utils";

export type Bar = { id: string; label: string; value: number; note?: string; tone?: Tone };
type Props = { rows: readonly Bar[]; max?: number; format?: (v: number) => string; label: string; active?: string | null; onPick?: (id: string) => void; className?: string };

/** Thanh ngang. Đổi thứ tự hoặc giá trị thì các hàng trượt sang chỗ mới. */
export function Bars({ rows, max, format = (v) => num(v, 2), label, active, onPick, className }: Props) {
  const top = max ?? Math.max(...rows.map((r) => r.value), 1e-9);
  return (
    <ul aria-label={label} className={cn("space-y-1", className)}>
      {rows.map((r, i) => {
        const Tag = onPick ? "button" : "div";
        return (
          <motion.li key={r.id} layout transition={SPRING} data-tone={r.tone}>
            <Tag type={onPick ? "button" : undefined} aria-pressed={onPick ? active === r.id : undefined} onClick={onPick ? () => onPick(r.id) : undefined}
              className={cn("block w-full rounded-lg py-1.5 text-left group")}>
              <span className="flex items-baseline justify-between gap-4"><span className="min-w-0 truncate font-semibold">{r.label}{r.note ? <span className="ml-2 font-normal text-ink-2">{r.note}</span> : null}</span><span className="shrink-0 font-semibold tabular-nums">{format(r.value)}</span></span>
              <span className="mt-1 block h-4 bg-deep/10"><motion.span className={cn("block h-full origin-left rounded-r-[4px] bg-strong transition-opacity", active && active !== r.id && "opacity-45 group-hover:opacity-75")} initial={{ scaleX: 0 }} whileInView={{ scaleX: Math.max(0, r.value / top) }} viewport={{ once: true }} transition={{ ...SPRING, delay: i * 0.03 }} /></span>
            </Tag>
          </motion.li>
        );
      })}
    </ul>
  );
}
