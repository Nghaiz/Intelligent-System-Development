import { motion } from "motion/react";
import { useState } from "react";
import { fixed, num } from "@/lib/format";
import { Tip } from "./tip";
import { useWidth } from "./use-width";

export type Curve = { id: string; label: string; color: string; points: readonly (readonly [number, number])[]; dots?: boolean };
type Props = { curves: readonly Curve[]; xLabel: string; yLabel: string; label: string; /** Đường tham chiếu chéo: ngẫu nhiên ở ROC, lý tưởng ở hiệu chỉnh. */ diagonal?: string; xDomain?: readonly [number, number]; yDomain?: readonly [number, number]; height?: number; active?: string | null };

/** Đường cong trên hai trục số: ROC, PR, hiệu chỉnh, đường học. Rê ngang để đọc mọi đường tại cùng một hoành độ. */
export function CurvePlot({ curves, xLabel, yLabel, label, diagonal, xDomain = [0, 1], yDomain = [0, 1], height = 400, active }: Props) {
  const [ref, w] = useWidth();
  const [at, setAt] = useState<number | null>(null);
  const L = 58, R = 14, T = 12, B = 58;
  const x = (v: number) => L + ((v - xDomain[0]) / (xDomain[1] - xDomain[0])) * (w - L - R);
  const y = (v: number) => height - B - ((v - yDomain[0]) / (yDomain[1] - yDomain[0])) * (height - T - B);
  const ticks = (d: readonly [number, number], n: number) => Array.from({ length: n + 1 }, (_, i) => d[0] + ((d[1] - d[0]) * i) / n);
  const near = (c: Curve, v: number) => c.points.reduce((best, p) => (Math.abs(p[0] - v) < Math.abs(best[0] - v) ? p : best), c.points[0] ?? [0, 0]);
  const hits = at === null ? [] : curves.map((c) => ({ c, p: near(c, at) }));
  return (
    <div ref={ref} className="relative" onPointerMove={(e) => { const v = xDomain[0] + ((e.clientX - e.currentTarget.getBoundingClientRect().left - L) / (w - L - R)) * (xDomain[1] - xDomain[0]); setAt(v >= xDomain[0] && v <= xDomain[1] ? v : null); }} onPointerLeave={() => setAt(null)}>
      <svg width={w} height={height} role="img" aria-label={label} className="block overflow-visible">
        {ticks(yDomain, 5).map((t) => <g key={t}><line x1={L} x2={w - R} y1={y(t)} y2={y(t)} stroke="var(--line)" /><text x={L - 10} y={y(t) + 5} textAnchor="end" fontSize={15} fill="var(--ink-2)">{num(t, 2)}</text></g>)}
        {ticks(xDomain, w < 420 ? 4 : 5).map((t) => <text key={t} x={x(t)} y={height - B + 24} textAnchor="middle" fontSize={15} fill="var(--ink-2)">{num(t, 2)}</text>)}
        <line x1={L} x2={w - R} y1={height - B} y2={height - B} stroke="var(--ink-2)" />
        <text x={(L + w - R) / 2} y={height - 8} textAnchor="middle" fontSize={15} fill="var(--ink-2)">{xLabel}</text>
        <text transform={`translate(14 ${(T + height - B) / 2}) rotate(-90)`} textAnchor="middle" fontSize={15} fill="var(--ink-2)">{yLabel}</text>
        {diagonal ? <line x1={x(xDomain[0])} y1={y(yDomain[0])} x2={x(xDomain[1])} y2={y(yDomain[1])} stroke="var(--ink-2)" strokeWidth={1.5} strokeDasharray="6 6"><title>{diagonal}</title></line> : null}
        {at !== null ? <line x1={x(at)} x2={x(at)} y1={T} y2={height - B} stroke="var(--ink-2)" /> : null}
        {curves.map((c) => (
          <g key={c.id} opacity={active && active !== c.id ? 0.25 : 1} className="transition-opacity">
            <motion.path d={c.points.map((p, i) => `${i ? "L" : "M"}${x(p[0]).toFixed(1)} ${y(p[1]).toFixed(1)}`).join("")} fill="none" stroke={c.color} strokeWidth={active === c.id ? 4 : 2.5} strokeLinejoin="round" initial={{ pathLength: 0 }} whileInView={{ pathLength: 1 }} viewport={{ once: true }} transition={{ duration: 0.8, ease: [0.23, 1, 0.32, 1] }} />
            {c.dots ? c.points.map((p) => <circle key={p[0]} cx={x(p[0])} cy={y(p[1])} r={5.5} fill={c.color} stroke="var(--paint, var(--paper))" strokeWidth={2} />) : null}
          </g>
        ))}
        {hits.map(({ c, p }) => <circle key={c.id} cx={x(p[0])} cy={y(p[1])} r={6} fill={c.color} stroke="var(--paint, var(--paper))" strokeWidth={2} />)}
      </svg>
      {at !== null ? <div className="pointer-events-none absolute top-3 z-10" style={x(at) > w / 2 ? { right: w - x(at) + 14 } : { left: x(at) + 14 }}><Tip title={`${xLabel} ${fixed(at, 2)}`} rows={hits.map(({ c, p }) => ({ label: c.label, value: fixed(p[1], 3), color: c.color }))} /></div> : null}
    </div>
  );
}
