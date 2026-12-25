import { motion } from "motion/react";
import { useState } from "react";
import { fixed, num } from "@/lib/format";
import type { Tone } from "@/lib/tone";
import { Tip } from "./tip";
import { useWidth } from "./use-width";

export type Trial = { n: number; value: number | null; best: number | null };

/** Dò siêu tham số: mỗi chấm một lần thử, bậc thang là kết quả tốt nhất tới lúc đó. Lần bị dừng sớm nằm ở đáy, rỗng ruột. */
export function TrialPlot({ trials, start, tone, label, yLabel, height = 380 }: { trials: readonly Trial[]; start: number; tone: Tone; label: string; yLabel: string; height?: number }) {
  const [ref, w] = useWidth();
  const [hot, setHot] = useState<Trial | null>(null);
  const L = 78, R = 16, T = 18, B = 84;
  const seen = trials.flatMap((t) => (t.value === null ? [] : [t.value]));
  const top = Math.max(start, ...seen), sorted = [...seen].sort((a, b) => a - b);
  // Vài lần thử rất tệ kéo dãn cả trục, nên cắt ở phần tư dưới và dồn chúng về mép
  const low = Math.min(start, sorted[Math.floor(sorted.length * 0.25)] ?? start), span = Math.max(top - low, 1e-4), lo = low - span * 0.35, hi = top + span * 0.18;
  const x = (n: number) => L + ((n + 0.5) / Math.max(1, trials.length)) * (w - L - R);
  const y = (v: number) => height - B - ((Math.max(lo, v) - lo) / (hi - lo)) * (height - T - B);
  const steps = trials.filter((t) => t.best !== null);
  const d = steps.map((t, i) => (i ? `H${x(t.n).toFixed(1)}V${y(t.best ?? 0).toFixed(1)}` : `M${x(t.n).toFixed(1)} ${y(t.best ?? 0).toFixed(1)}`)).join("");
  return (
    <div ref={ref} className="relative" data-tone={tone} onPointerLeave={() => setHot(null)}
      onPointerMove={(e) => { const n = Math.round(((e.clientX - e.currentTarget.getBoundingClientRect().left - L) / (w - L - R)) * trials.length - 0.5); setHot(trials[Math.max(0, Math.min(trials.length - 1, n))] ?? null); }}>
      <svg width={w} height={height} role="img" aria-label={label} className="block overflow-visible">
        {Array.from({ length: 4 }, (_, i) => lo + ((hi - lo) * (i + 0.5)) / 4).map((t) => <g key={t}><line x1={L} x2={w - R} y1={y(t)} y2={y(t)} stroke="var(--line)" /><text x={L - 10} y={y(t) + 5} textAnchor="end" fontSize={15} fill="var(--ink-2)">{fixed(t, hi - lo < 0.01 ? 4 : 3)}</text></g>)}
        <line x1={L} x2={w - R} y1={y(start)} y2={y(start)} stroke="var(--ink-2)" strokeWidth={1.5} strokeDasharray="6 6" />
        <motion.path key={label} d={d} fill="none" stroke="var(--deep)" strokeWidth={3} strokeLinejoin="round" initial={{ pathLength: 0 }} whileInView={{ pathLength: 1 }} viewport={{ once: true }} transition={{ duration: 0.9, ease: [0.23, 1, 0.32, 1] }} />
        {trials.map((t) => t.value === null
          ? <circle key={t.n} cx={x(t.n)} cy={height - B + 18} r={5.5} fill="none" stroke="var(--strong)" strokeWidth={2} />
          : <motion.circle key={t.n} cx={x(t.n)} initial={false} animate={{ cy: y(t.value), r: hot?.n === t.n ? 9 : 6.5 }} transition={{ type: "spring", stiffness: 200, damping: 22 }} fill="var(--strong)" stroke="var(--paint, var(--paper))" strokeWidth={2} />)}
        <text x={L} y={height - 14} fontSize={15} fill="var(--ink-2)">lần thử 1</text><text x={w - R} y={height - 14} textAnchor="end" fontSize={15} fill="var(--ink-2)">lần thử {num(trials.length, 0)}</text>
        <text transform={`translate(12 ${(T + height - B) / 2}) rotate(-90)`} textAnchor="middle" fontSize={15} fill="var(--ink-2)">{yLabel}</text>
      </svg>
      {hot ? <div className="pointer-events-none absolute top-0 z-10" style={x(hot.n) > w / 2 ? { right: w - x(hot.n) + 14 } : { left: x(hot.n) + 14 }}><Tip title={`Lần thử ${hot.n + 1}`} rows={[hot.value === null ? { value: "Dừng sớm" } : { value: fixed(hot.value, 4), label: yLabel }]} /></div> : null}
    </div>
  );
}
