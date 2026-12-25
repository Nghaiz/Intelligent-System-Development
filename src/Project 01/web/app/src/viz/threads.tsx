import type { LucideIcon } from "lucide-react";
import { motion, useInView, useReducedMotion } from "motion/react";
import { useMemo, useRef, useState, type ReactNode } from "react";
import { cn } from "@/lib/utils";
import { useWidth } from "./use-width";

export type Station = { id: string; label: string; icon: LucideIcon };
export type Thread = { id: string; /** Trạm đã qua theo thứ tự; quay về trạm trước thì sợi vòng ngược lại. */ route: readonly string[]; /** Dừng giữa chừng. */ cut?: boolean };
type Props = { stations: readonly Station[]; threads: readonly Thread[]; label: string; /** Chữ trên vòng trả lại, chỉ hiện khi đủ chỗ. */ backLabel?: string; active?: string | null; onPick?: (id: string) => void; describe: (id: string) => ReactNode; className?: string };

type P = readonly [number, number];
const n1 = (v: number) => v.toFixed(1);

/**
 * Mỗi lượt chạy là một sợi. Các sợi từ mép màn hình chụm lại thành một dải thẳng qua mười trạm rồi tỏa ra.
 * Sợi bị trả lại nhấc lên thành vòm, đáp xuống trạm trước rồi đi tiếp. Máy hẹp thì dải chạy dọc, vòm nằm bên trái.
 */
export function Threads({ stations, threads, label, backLabel, active, onPick, describe, className }: Props) {
  const [ref, w] = useWidth(1440);
  const box = useRef<HTMLDivElement>(null);
  const [h, setH] = useState(480);
  const upright = w < 900;
  const [hot, setHot] = useState<{ id: string; x: number; y: number } | null>(null);
  const calm = useReducedMotion(), seen = useInView(box, { margin: "80px" });
  const long = upright ? h : w, wide = upright ? w : h;
  const pad = upright ? 72 : Math.max(118, (w - 1280) / 2 + 40);
  const step = (long - pad * 2) / Math.max(1, stations.length - 1);
  const mid = wide * (upright ? 0.46 : 0.63);
  const gap = Math.min(upright ? 1.3 : 2.6, (wide * 0.24) / Math.max(1, threads.length));

  const drawn = useMemo(() => {
    const at = new Map(stations.map((s, i) => [s.id, i]));
    const x = (n: number) => pad + n * step;
    const put = (p: P) => (upright ? `${n1(p[1])} ${n1(p[0])}` : `${n1(p[0])} ${n1(p[1])}`);
    let backs = 0;
    return threads.map((t, i) => {
      const lane = (i - (threads.length - 1) / 2) * gap, y = mid + lane;
      // Hai đầu tỏa rộng, lệch nhau một chút để dải không cân cứng
      const edge = (side: 1 | -1) => mid + lane * (upright ? 1.7 : 2.7) + side * wide * (upright ? 0.03 : 0.11);
      const stops = t.route.flatMap((id) => at.get(id) ?? []);
      const start = stops[0] ?? 0;
      let line = `M${put([upright ? 14 : -24, edge(1)])}C${put([x(start) * 0.55, edge(1)])} ${put([x(start) * 0.45, y])} ${put([x(start), y])}`, back = "", last = start, top: P | null = null;
      for (const n of stops.slice(1)) {
        if (n > last) line += `L${put([x(n), y])}`;
        else if (n < last) {
          const k = backs, rise = (threads.length * gap) / 2 + (upright ? 24 : 40) + k * (upright ? 1.9 : 3.8), foot = (upright ? 14 : 27) - k * (upright ? 0.8 : 1.7), from = x(last) - foot, to = x(n) + foot, sky = mid - rise * 1.28;
          const arc = `C${put([from + 4, sky])} ${put([to - 4, sky])} ${put([to, y])}`;
          back += `M${put([from, y])}${arc}`;
          line += `L${put([from, y])}${arc}`;
          top = [(from + to) / 2, mid - rise];
          backs += 1;
        }
        last = n;
      }
      if (last === stations.length - 1) line += `C${put([long - pad * 0.45, y])} ${put([long - pad * 0.55, edge(-1)])} ${put([long + 24, edge(-1)])}`;
      return { ...t, d: line, back, top, end: upright ? ([y, x(last)] as P) : ([x(last), y] as P) };
    });
  }, [threads, stations, long, wide, upright, pad, step, mid, gap]);

  const focus = hot?.id ?? active;
  const order = focus ? [...drawn.filter((t) => t.id !== focus), ...drawn.filter((t) => t.id === focus)] : drawn;
  const runners = drawn.filter((t, i) => !t.cut && i % Math.max(1, Math.ceil(drawn.length / 16)) === 0);
  const crest = drawn.reduce<P | null>((m, t) => (t.top && (!m || t.top[1] < m[1]) ? t.top : m), null);
  const thin = Math.max(0.8, gap * 0.56);
  return (
    <div ref={(el) => { box.current = el; if (!el) return; const stop = ref(el); const o = new ResizeObserver(([e]) => { if (e) setH(Math.max(260, Math.round(e.contentRect.height))); }); o.observe(el); return () => { stop?.(); o.disconnect(); }; }} role="group" aria-label={label} className={cn("relative size-full", className)} onPointerLeave={() => setHot(null)}>
      <svg width={w} height={h} className="absolute inset-0 overflow-visible" aria-hidden>
        {order.map((t, i) => {
          const on = focus === t.id, dim = focus && !on;
          return (
            <g key={t.id} onPointerMove={(e) => { const r = box.current?.getBoundingClientRect(); if (r) setHot({ id: t.id, x: e.clientX - r.left, y: e.clientY - r.top }); }} onClick={() => onPick?.(t.id)} className={onPick ? "cursor-pointer" : undefined}>
              <motion.path d={t.d} fill="none" stroke={on ? "var(--deep)" : "var(--strong)"} strokeWidth={on ? 4 : thin} opacity={dim ? 0.45 : 1} initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: 1.4, delay: 0.1 + i * 0.006, ease: [0.77, 0, 0.175, 1] }} />
              {t.back ? <motion.path d={t.back} fill="none" stroke="var(--coral)" strokeWidth={on ? 5 : thin * 0.8} opacity={dim ? 0.35 : 1} initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: 0.8, delay: 0.8 + i * 0.008 }} /> : null}
              <path d={t.d} fill="none" stroke="transparent" strokeWidth={Math.max(gap + 0.5, 2)} />
            </g>
          );
        })}
        {!calm && seen ? runners.map((t, i) => (
          <motion.circle key={`${t.id}-${upright}-${w}`} initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 1.5 }} r={upright ? 3 : 4.5} fill="var(--deep)" className="pointer-events-none"><animateMotion dur={`${8 + (i % 5)}s`} begin={`${-i * 1.7}s`} repeatCount="indefinite" path={t.d} /></motion.circle>
        )) : null}
        {drawn.map((t) => (t.cut ? <circle key={t.id} cx={t.end[0]} cy={t.end[1]} r={upright ? 3 : 4.5} fill="var(--deep)" /> : null))}
      </svg>
      {backLabel && crest && !upright ? <p data-tone="coral" className="pointer-events-none absolute -translate-x-1/2 -translate-y-full pb-3 font-semibold whitespace-nowrap text-deep" style={{ left: crest[0], top: crest[1] }}>{backLabel}</p> : null}
      {stations.map((s, i) => {
        const along = pad + i * step, side = (threads.length * gap) / 2;
        return (
          <div key={s.id} className="pointer-events-none absolute size-0" style={upright ? { top: along, left: mid } : { left: along, top: mid }}>
            <span className={cn("absolute grid -translate-1/2 place-items-center rounded-full bg-paper text-deep", upright ? "size-11" : "size-15")}><s.icon aria-hidden className={upright ? "size-5" : "size-6.5"} /></span>
            <span className={cn("absolute font-semibold whitespace-nowrap", upright ? "-translate-y-1/2" : "-translate-x-1/2")} style={upright ? { left: Math.max(side, 22) + 12 } : { top: Math.max(side, 30) + 10 }}>{s.label}</span>
          </div>
        );
      })}
      {hot ? <div className="pointer-events-none absolute z-20 w-max max-w-72 rounded-lg bg-ink px-3.5 py-2.5 text-sm text-paper" style={{ top: hot.y + 18, ...(hot.x > w / 2 ? { right: w - hot.x + 12 } : { left: hot.x + 12 }) }}>{describe(hot.id)}</div> : null}
    </div>
  );
}
