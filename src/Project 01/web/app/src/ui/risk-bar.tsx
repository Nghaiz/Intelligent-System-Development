import { motion } from "motion/react";
import { num } from "@/lib/format";
import { SPRING } from "@/lib/tone";
import { cn } from "@/lib/utils";
import { Num } from "./num";

type Props = {
  label: string; prob: number; threshold: number;
  /** Từng mô hình, vẽ thành chấm nhỏ trên thanh; rê vào hiện tên. */
  votes?: readonly { name: string; prob: number }[];
  className?: string;
};

/** Vạch nguy cơ từ 0 đến 100 %, có mốc ngưỡng. Qua ngưỡng thì đổi sang màu cao. */
export function RiskBar({ label, prob, threshold, votes, className }: Props) {
  const over = prob >= threshold;
  return (
    <div className={cn("w-full", className)} data-level={over ? "high" : "good"}>
      <div className="flex items-end justify-between gap-4">
        <p className="font-semibold">{label}</p>
        <Num value={prob * 100} digits={prob < 0.1 || prob > 0.985 ? 1 : 0} unit="%" className="font-display text-2xl font-bold" />
      </div>
      <div className="relative mt-3 h-9" role="img" aria-label={`${label} ${num(prob * 100, 1)} %, ngưỡng ${num(threshold * 100, 1)} %`}>
        <div className="absolute inset-x-0 top-2 h-5 overflow-hidden rounded-full bg-ink/12">
          <motion.div className="h-full w-full origin-left bg-level transition-colors duration-300" initial={false} animate={{ scaleX: prob }} transition={SPRING} />
        </div>
        {votes?.map((v) => (
          <motion.span key={v.name} title={`${v.name}: ${num(v.prob * 100, 1)} %`} className="absolute top-2 size-5 -translate-x-1/2 rounded-full border-2 border-ink bg-paper" initial={false} animate={{ left: `${Math.min(98.5, Math.max(1.5, v.prob * 100))}%` }} transition={SPRING} />
        ))}
        <span className="absolute top-0 h-full w-1 -translate-x-1/2 rounded-full bg-ink" style={{ left: `${threshold * 100}%` }} />
      </div>
      <div className="relative h-6 text-sm text-ink-2"><span className="absolute -translate-x-1/2 whitespace-nowrap" style={{ left: `${Math.min(88, Math.max(12, threshold * 100))}%` }}>ngưỡng {num(threshold * 100, 0)} %</span></div>
    </div>
  );
}
