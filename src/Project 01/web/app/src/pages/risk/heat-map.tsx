import { useMemo } from "react";
import { useWidth } from "@/viz/use-width";
import type { Point } from "./person";
import type { Surface } from "./surface-math";

const H = 420;

/** Bản đồ phẳng của mặt nguy cơ, hiện khi máy không dựng được hình 3D. */
export function HeatMap({ surface: s, now, goal }: { surface: Surface; now: Point; goal: Point }) {
  const [ref, w] = useWidth(1200);
  const wide = s.hba1c.length, tall = s.glucose.length;
  const cells = useMemo(() => s.prob.map((p, k) => ({ p, i: Math.floor(k / tall), j: k % tall })), [s, tall]);
  const x = (v: number) => ((v - (s.hba1c[0] ?? 4)) / ((s.hba1c.at(-1) ?? 10) - (s.hba1c[0] ?? 4))) * w;
  const y = (v: number) => H - ((v - (s.glucose[0] ?? 70)) / ((s.glucose.at(-1) ?? 300) - (s.glucose[0] ?? 70))) * H;
  return (
    <div ref={ref} className="absolute inset-x-0 bottom-0">
      <svg width={w} height={H} aria-hidden>
        {cells.map((c) => <rect key={`${c.i}-${c.j}`} x={(c.i / wide) * w} y={H - ((c.j + 1) / tall) * H} width={w / wide + 1} height={H / tall + 1} fill={`color-mix(in oklab, var(--coral) ${Math.round(c.p * 100)}%, var(--sky))`} />)}
        <line x1={x(now.hba1c)} y1={y(now.glucose)} x2={x(goal.hba1c)} y2={y(goal.glucose)} stroke="var(--ink)" strokeWidth={3} strokeDasharray="2 9" strokeLinecap="round" /><circle cx={x(goal.hba1c)} cy={y(goal.glucose)} r={9} fill="var(--mint)" stroke="var(--ink)" strokeWidth={3} />
        <circle cx={x(now.hba1c)} cy={y(now.glucose)} r={13} fill="var(--paper)" stroke="var(--ink)" strokeWidth={5} />
      </svg>
    </div>
  );
}
