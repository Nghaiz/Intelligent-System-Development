import { motion } from "motion/react";
import { useMemo, useState } from "react";
import { dateTime, num } from "@/lib/format";
import { SPRING } from "@/lib/tone";
import { useGlucose } from "@/lib/use-glucose";
import { Tip } from "@/viz/tip";
import { useWidth } from "@/viz/use-width";
import { HIGH, hourOf, levelOf, LOW, type Reading } from "./book";
import { quantile } from "./stats";

const TOP = 300, BOTTOM = 40;

/** Mọi lần đo gấp lại thành một ngày: chấm là từng lần, dải đậm là khoảng giữa, đường là mức thường gặp ở giờ đó. */
export function DayChart({ list }: { list: readonly Reading[] }) {
  const g = useGlucose();
  const [ref, w] = useWidth(1200);
  const [over, setOver] = useState<Reading | null>(null);
  const small = w < 640, h = small ? 320 : 460, left = small ? 44 : 64, right = 16, foot = 44;
  const x = (hour: number) => left + (hour / 24) * (w - left - right);
  const y = (mg: number) => 12 + ((TOP - Math.min(TOP, Math.max(BOTTOM, mg))) / (TOP - BOTTOM)) * (h - foot - 12);
  const band = useMemo(() => {
    const out: { hour: number; lo: number; mid: number; hi: number }[] = [];
    for (let hour = 0; hour <= 24; hour += 0.5) {
      const near = list.filter((r) => Math.abs(hourOf(r.at) - hour) <= 1.25).map((r) => r.mg).sort((a, b) => a - b);
      if (near.length >= 3) out.push({ hour, lo: quantile(near, 0.25), mid: quantile(near, 0.5), hi: quantile(near, 0.75) });
    }
    return out;
  }, [list]);
  const pts = (k: "lo" | "mid" | "hi") => band.map((b) => `${x(b.hour).toFixed(1)} ${y(b[k]).toFixed(1)}`);
  return (
    <div ref={ref} className="relative" onPointerLeave={() => setOver(null)}
      onPointerMove={(e) => {
        const box = e.currentTarget.getBoundingClientRect(), px = e.clientX - box.left, py = e.clientY - box.top;
        let best: Reading | null = null, far = 30;
        for (const r of list) { const d = Math.hypot(x(hourOf(r.at)) - px, y(r.mg) - py); if (d < far) { far = d; best = r; } }
        setOver(best);
      }}>
      <svg width={w} height={h} role="img" aria-label="Đường huyết theo giờ trong ngày">
        <rect x={left} width={w - left - right} y={y(HIGH)} height={y(LOW) - y(HIGH)} fill="var(--mint-soft)" />
        {[LOW, HIGH, 250].map((v) => <g key={v}><line x1={left} x2={w - right} y1={y(v)} y2={y(v)} stroke={v === LOW ? "var(--danger)" : "var(--line)"} strokeWidth={v === LOW ? 2 : 1} strokeDasharray={v === LOW ? "6 5" : undefined} /><text x={left - 10} y={y(v) + 5} textAnchor="end" fontSize={15} fill="var(--ink-2)">{num(g.fromMg(v), g.digits)}</text></g>)}
        {(small ? [0, 6, 12, 18, 24] : [0, 3, 6, 9, 12, 15, 18, 21, 24]).map((t) => <text key={t} x={x(t)} y={h - 12} textAnchor={t === 24 ? "end" : t === 0 ? "start" : "middle"} fontSize={15} fill="var(--ink-2)">{t} giờ</text>)}
        {band.length > 1 ? <><path d={`M${pts("hi").join("L")}L${pts("lo").reverse().join("L")}Z`} fill="var(--strong)" opacity={0.34} strokeLinejoin="round" /><path d={`M${pts("mid").join("L")}`} fill="none" stroke="var(--deep)" strokeWidth={4} strokeLinejoin="round" strokeLinecap="round" /></> : null}
        {list.map((r) => <motion.circle key={r.id} data-level={levelOf(r.mg)} initial={{ opacity: 0, cx: x(hourOf(r.at)), cy: y(r.mg) }} animate={{ opacity: 1, cx: x(hourOf(r.at)), cy: y(r.mg) }} transition={SPRING} r={over?.id === r.id ? 9 : 6} fill="var(--level)" stroke="var(--paper)" strokeWidth={2} />)}
      </svg>
      {over ? <div className="pointer-events-none absolute" style={{ left: Math.min(w - 170, Math.max(0, x(hourOf(over.at)) - 70)), top: Math.max(0, y(over.mg) - 78) }}><Tip title={dateTime(over.at)} rows={[{ value: g.withUnit(over.mg) }]} /></div> : null}
    </div>
  );
}
