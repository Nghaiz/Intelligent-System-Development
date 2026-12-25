import { motion } from "motion/react";
import { useState } from "react";
import { fixed, num } from "@/lib/format";
import type { Tone } from "@/lib/tone";
import { useWidth } from "./use-width";

export type SwarmRow = { id: string; label: string; tone: Tone; runs: readonly number[] };
type Props = { rows: readonly SwarmRow[]; domain: readonly [number, number]; ticks: readonly number[]; axis: string; label: string; height: number };
const FLOAT = { type: "spring", stiffness: 90, damping: 15 } as const;

/** Bản lớn của RunDots cho hình mở đầu: mỗi chấm một lần chạy, đổi bộ số thì cả đám trượt sang chỗ mới, hàng tự xếp lại. */
export function SwarmRows({ rows, domain, ticks, axis, label, height }: Props) {
  const [ref, w] = useWidth(800);
  const [hot, setHot] = useState<string | null>(null);
  const small = w < 560, r = small ? 9 : 13, L = small ? 8 : 24, R = small ? 58 : 100, B = 62;
  const x = (v: number) => L + ((Math.max(domain[0], v) - domain[0]) / (domain[1] - domain[0])) * (w - L - R);
  const mean = (row: SwarmRow) => row.runs.reduce((a, b) => a + b, 0) / Math.max(1, row.runs.length);
  const order = [...rows].sort((a, b) => mean(b) - mean(a));
  const band = (height - B) / Math.max(1, rows.length);
  return (
    <div ref={ref} role="group" aria-label={label} className="relative" style={{ height }}>
      <svg width={w} height={height} aria-hidden className="absolute inset-0 overflow-visible">
        {ticks.map((t) => <g key={t}><line x1={x(t)} x2={x(t)} y1={0} y2={height - B + 8} stroke="var(--deep)" strokeOpacity={0.18} strokeWidth={1.5} /><text x={x(t)} y={height - B + 30} textAnchor="middle" fontSize={15} fill="var(--ink-2)">{num(t, 2)}</text></g>)}
        <text x={(L + w - R) / 2} y={height - 6} textAnchor="middle" fontSize={15} fill="var(--ink-2)">{axis}</text>
        {rows.map((row) => {
          const y = order.indexOf(row) * band + band * 0.62, m = mean(row), on = hot === row.id;
          return (
            <motion.g key={row.id} data-tone={row.tone} initial={false} animate={{ y, opacity: hot && !on ? 0.3 : 1 }} transition={FLOAT} onPointerEnter={() => setHot(row.id)} onPointerLeave={() => setHot(null)}>
              <rect x={0} y={-band * 0.6} width={w} height={band} fill="transparent" />
              <motion.line initial={{ x2: L }} animate={{ x2: x(m) }} x1={L} y1={0} y2={0} transition={FLOAT} stroke="var(--strong)" strokeWidth={small ? 5 : 7} strokeOpacity={0.5} strokeLinecap="round" />
              {row.runs.map((v, i) => <motion.circle key={i} r={r} cy={((i % 3) - 1) * r * 0.62} initial={{ cx: L }} animate={{ cx: x(v) }} transition={{ ...FLOAT, delay: i * 0.05 }} fill="var(--strong)" stroke="var(--paint, var(--paper))" strokeWidth={2.5}><title>{fixed(v, 4)}</title></motion.circle>)}
            </motion.g>
          );
        })}
      </svg>
      <ul>
        {rows.map((row) => {
          const i = order.indexOf(row), m = mean(row);
          return (
            <motion.li key={row.id} initial={false} animate={{ y: i * band }} transition={FLOAT} className="pointer-events-none absolute top-0 left-0 w-full" aria-label={`Hạng ${i + 1}: ${row.label}, trung bình ${fixed(m, 3)}`}>
              <span className="absolute font-semibold" style={{ left: L, top: 0 }}>{row.label}</span>
              <span className="absolute font-display text-lg font-bold tabular-nums" style={{ right: small ? 0 : 24, top: band * 0.62 - 15 }}>{fixed(m, 3)}</span>
            </motion.li>
          );
        })}
      </ul>
    </div>
  );
}
