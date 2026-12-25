import { motion } from "motion/react";
import { useState } from "react";
import { num, pct } from "@/lib/format";
import { SPRING } from "@/lib/tone";
import { Tip } from "./tip";
import { useWidth } from "./use-width";

export type Bin = { x0: number; x1: number; n: number };
/** Ba tới năm mốc tròn cho trục đứng. */
function steps(top: number) {
  const unit = 10 ** Math.floor(Math.log10(top)), step = [0.2, 0.25, 0.5, 1, 2, 2.5].map((k) => k * unit).find((s) => top / s <= 5.5) ?? unit;
  return Array.from({ length: Math.floor(top / step) }, (_, i) => (i + 1) * step).filter(Number.isInteger);
}

/** Phân bố một cột số. Khoảng không có giá trị nào để trống, trục là trục số thật. */
export function Histogram({ bins, label, unit = "", height = 360, mean }: { bins: readonly Bin[]; label: string; unit?: string; height?: number; mean?: number | null }) {
  const [ref, w] = useWidth();
  const [hot, setHot] = useState<Bin | null>(null);
  const L = 74, R = 12, T = 30, B = 44;
  const lo = bins[0]?.x0 ?? 0, hi = bins.at(-1)?.x1 ?? 1, top = Math.max(...bins.map((b) => b.n), 1), total = bins.reduce((a, b) => a + b.n, 0);
  const x = (v: number) => L + ((v - lo) / Math.max(1e-9, hi - lo)) * (w - L - R), y = (n: number) => height - B - (n / top) * (height - T - B);
  const grid = steps(top);
  const digits = hi - lo > 20 ? 0 : 1, ticks = w < 480 ? 4 : 6;
  return (
    <div ref={ref} className="relative" onPointerLeave={() => setHot(null)}>
      <svg width={w} height={height} role="img" aria-label={label} className="block overflow-visible">
        {grid.map((n) => <g key={n}><line x1={L} x2={w - R} y1={y(n)} y2={y(n)} stroke="var(--line)" /><text x={L - 10} y={y(n) + 5} textAnchor="end" fontSize={15} fill="var(--ink-2)">{num(n, 0)}</text></g>)}
        {bins.map((b, i) => (
          <g key={b.x0} onPointerEnter={() => setHot(b)}>
            <rect x={x(b.x0)} y={T} width={Math.max(1, x(b.x1) - x(b.x0))} height={height - T - B} fill="transparent" />
            <motion.rect x={x(b.x0) + 1} width={Math.max(2, x(b.x1) - x(b.x0) - 2)} rx={3} initial={{ height: 0, y: height - B }} animate={{ height: height - B - y(b.n), y: y(b.n) }} transition={{ ...SPRING, delay: i * 0.012 }} fill={hot === b ? "var(--deep)" : "var(--strong)"} />
          </g>
        ))}
        <line x1={L} x2={w - R} y1={height - B} y2={height - B} stroke="var(--ink-2)" />
        {Array.from({ length: ticks }, (_, i) => lo + ((hi - lo) * i) / (ticks - 1)).map((t) => <text key={t} x={x(t)} y={height - B + 26} textAnchor="middle" fontSize={15} fill="var(--ink-2)">{num(t, digits)}</text>)}
        {mean != null ? <g><line x1={x(mean)} x2={x(mean)} y1={T - 6} y2={height - B} stroke="var(--ink)" strokeWidth={2} strokeDasharray="5 5" /><text x={x(mean)} y={T - 13} textAnchor={x(mean) > w * 0.7 ? "end" : "start"} fontSize={15} fontWeight={600} fill="var(--ink)">trung bình {num(mean, 1)}{unit ? ` ${unit}` : ""}</text></g> : null}
      </svg>
      {hot ? <div className="pointer-events-none absolute top-6 z-10" style={x(hot.x0) > w / 2 ? { right: w - x(hot.x0) + 10 } : { left: x(hot.x1) + 10 }}><Tip title={`${num(hot.x0, 1)} đến ${num(hot.x1, 1)} ${unit}`} rows={[{ value: num(hot.n, 0), label: `người, ${pct(hot.n / total, 1)}` }]} /></div> : null}
    </div>
  );
}
