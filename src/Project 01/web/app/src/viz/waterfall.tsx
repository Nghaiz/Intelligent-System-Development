import { motion } from "motion/react";
import { fixed } from "@/lib/format";
import { cn } from "@/lib/utils";

export type Step = { id: string; label: string; value?: string; contribution: number };
type Props = { base: number; steps: readonly Step[]; label: string; /** Gộp phần còn lại khi quá nhiều yếu tố. */ keep?: number; startLabel?: string; endLabel?: string };

/** Thác nước SHAP: đi từ mức nền, mỗi yếu tố đẩy lên hoặc kéo xuống tới kết quả. Thứ tự từ mạnh tới yếu. */
export function Waterfall({ base, steps, label, keep = 8, startLabel = "Mức nền", endLabel = "Kết quả" }: Props) {
  const ranked = [...steps].sort((a, b) => Math.abs(b.contribution) - Math.abs(a.contribution));
  const rest = ranked.slice(keep);
  const list = rest.length ? [...ranked.slice(0, keep), { id: "_rest", label: `${rest.length} yếu tố còn lại`, contribution: rest.reduce((s, r) => s + r.contribution, 0) }] : ranked;
  let run = base;
  const rows = list.map((s) => { const from = run; run += s.contribution; return { ...s, from, to: run }; });
  const all = [base, run, ...rows.map((r) => r.to)];
  const lo = Math.min(...all), span = Math.max(...all) - lo || 1;
  const at = (v: number) => ((v - lo) / span) * 100;
  const line = "grid grid-cols-[minmax(0,1fr)_5rem] items-center gap-x-4 gap-y-1 py-1.5 sm:grid-cols-[13rem_minmax(0,1fr)_4.5rem]";
  const end = (name: string, v: number) => (
    <li className={cn(line, "font-semibold")}><span>{name}</span><span className="text-right tabular-nums sm:order-3">{fixed(v, 2)}</span>
      <span className="relative col-span-2 h-7 sm:col-span-1"><span className="absolute top-0 h-full w-1.5 -translate-x-1/2 rounded-full bg-ink" style={{ left: `${at(v)}%` }} /></span></li>
  );
  return (
    <ol aria-label={label}>
      {end(startLabel, base)}
      {rows.map((r, i) => {
        const up = r.contribution >= 0;
        return (
          <li key={r.id} className={line}>
            <span className="min-w-0 leading-snug">{r.label}{"value" in r && r.value ? <span className="text-ink-2"> {r.value}</span> : null}</span>
            <span className="text-right font-semibold tabular-nums sm:order-3">{up ? "+" : "−"}{fixed(Math.abs(r.contribution), 2)}</span>
            <span className="relative col-span-2 h-7 sm:col-span-1" data-tone={up ? "coral" : "sky"}>
              <span className="absolute inset-x-0 top-1/2 h-px bg-line" />
              <motion.span className={cn("absolute inset-y-0 min-w-[3px] bg-strong", up ? "origin-left rounded-r-[4px]" : "origin-right rounded-l-[4px]")} style={{ left: `${at(Math.min(r.from, r.to))}%`, width: `${(Math.abs(r.contribution) / span) * 100}%` }} initial={{ scaleX: 0 }} whileInView={{ scaleX: 1 }} viewport={{ once: true }} transition={{ delay: i * 0.06, duration: 0.3, ease: [0.23, 1, 0.32, 1] }} title={up ? "đẩy lên" : "kéo xuống"} />
            </span>
          </li>
        );
      })}
      {end(endLabel, run)}
    </ol>
  );
}
