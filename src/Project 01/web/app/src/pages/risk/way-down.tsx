import { motion } from "motion/react";
import { useMemo, useState } from "react";
import { num } from "@/lib/format";
import { SPRING } from "@/lib/tone";
import { useGlucose } from "@/lib/use-glucose";
import { Tip } from "@/viz/tip";
import { useWidth } from "@/viz/use-width";
import type { Point } from "./person";
import { between, probAt, type Surface } from "./surface-math";

const N = 60;

/** Đường xuống: đi thẳng từ chỗ đang đứng tới đích, mô hình chấm nguy cơ ở từng chặng. */
export function WayDown({ surface, from, to }: { surface: Surface; from: Point; to: Point }) {
  const g = useGlucose();
  const [ref, w] = useWidth(1280);
  const [at, setAt] = useState<number | null>(null);
  const h = w < 640 ? 300 : 400, top = 56, foot = 64, side = w < 640 ? 20 : 48;
  const x = (t: number) => side + t * (w - side * 2), y = (p: number) => top + (1 - p) * (h - top - foot);
  const probs = useMemo(() => Array.from({ length: N + 1 }, (_, k) => probAt(surface, between(from, to, k / N))), [surface, from, to]);
  const d = probs.map((p, k) => `${k ? "L" : "M"}${x(k / N).toFixed(1)} ${y(p).toFixed(1)}`).join("");
  const first = probs[0] ?? 0, last = probs[N] ?? 0;
  const dot = at ?? 0, here = between(from, to, dot / N), p = probs[dot] ?? first;
  const steps = w < 640 ? 2 : 4;
  return (
    <div ref={ref} className="relative" onPointerLeave={() => setAt(null)}
      onPointerMove={(e) => { const box = e.currentTarget.getBoundingClientRect(); setAt(Math.round(Math.min(1, Math.max(0, (e.clientX - box.left - side) / (w - side * 2))) * N)); }}>
      <svg width={w} height={h} role="img" aria-label={`Nguy cơ đi từ ${num(first * 100, 0)} % xuống ${num(last * 100, 0)} % khi HbA1c giảm từ ${num(from.hba1c)} tới ${num(to.hba1c)} %`}>
        <defs><linearGradient id="way" x1="0" x2="1"><stop offset="0" stopColor="var(--coral)" /><stop offset="1" stopColor="var(--mint)" /></linearGradient></defs>
        <motion.path initial={false} animate={{ d: `${d}L${x(1)} ${h - foot}L${x(0)} ${h - foot}Z` }} transition={SPRING} fill="url(#way)" />
        <motion.path initial={false} animate={{ d }} transition={SPRING} fill="none" stroke="var(--ink)" strokeWidth={4} strokeLinejoin="round" strokeLinecap="round" />
        <line x1={x(0)} x2={x(1)} y1={y(surface.threshold)} y2={y(surface.threshold)} stroke="var(--ink)" strokeWidth={2} strokeDasharray="2 8" strokeLinecap="round" />
        <text x={x(1)} y={y(surface.threshold) - 10} textAnchor="end" fontSize={15} fill="var(--ink)">ngưỡng {num(surface.threshold * 100, 0)} %</text>
        {Array.from({ length: steps + 1 }, (_, k) => {
          const q = between(from, to, k / steps), anchor = k === 0 ? "start" : k === steps ? "end" : "middle";
          return <g key={k}><text x={x(k / steps)} y={h - foot + 28} textAnchor={anchor} fontSize={17} fontWeight={600} fill="var(--ink)">HbA1c {num(q.hba1c)} %</text><text x={x(k / steps)} y={h - foot + 50} textAnchor={anchor} fontSize={15} fill="var(--ink-2)">{g.withUnit(q.glucose)}</text></g>;
        })}
        <motion.circle initial={false} animate={{ cx: x(dot / N), cy: y(p) }} transition={at === null ? SPRING : { duration: 0 }} r={11} fill="var(--paper)" stroke="var(--ink)" strokeWidth={5} />
      </svg>
      {at !== null ? <div className="pointer-events-none absolute" style={{ left: Math.min(w - 180, Math.max(0, x(dot / N) - 80)), top: Math.max(0, y(p) - 88) }}><Tip title={`HbA1c ${num(here.hba1c)} %, ${g.withUnit(here.glucose)}`} rows={[{ value: `${num(p * 100, 0)} %`, label: "nguy cơ" }]} /></div> : null}
    </div>
  );
}
