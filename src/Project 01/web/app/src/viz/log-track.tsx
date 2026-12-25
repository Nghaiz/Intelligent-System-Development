import type { LucideIcon } from "lucide-react";
import { motion } from "motion/react";
import { SPRING, type Tone } from "@/lib/tone";
import { cn } from "@/lib/utils";
import { useWidth } from "./use-width";

export type TrackItem = { id: string; label: string; value: number; text: string; icon: LucideIcon; tone: Tone };
type Props = { items: readonly TrackItem[]; ticks: readonly { value: number; label: string }[]; label: string; active?: string | null; onPick?: (id: string) => void };

/** Vật xếp trên một trục lôgarit, chỗ đông thì chồng lên thành nhiều tầng. Hợp khi giá trị chênh nhau hàng nghìn lần. */
export function LogTrack({ items, ticks, label, active, onPick }: Props) {
  const [ref, w] = useWidth(1100);
  const small = w < 640, size = small ? 48 : 64, cell = small ? 84 : 112, tier = size + (small ? 48 : 52);
  const lo = Math.log10(ticks[0]?.value ?? 1), hi = Math.log10(Math.max(ticks.at(-1)?.value ?? 10, ...items.map((i) => i.value)));
  const x = (v: number) => cell / 2 + ((Math.log10(Math.max(v, ticks[0]?.value ?? 1)) - lo) / (hi - lo)) * (w - cell);
  const ends: number[] = [];
  const spots = [...items].sort((a, b) => a.value - b.value).map((item) => {
    const at = x(item.value);
    let row = ends.findIndex((end) => at - end >= cell);
    if (row < 0) row = ends.length;
    ends[row] = at;
    return { item, at, row };
  });
  const base = Math.max(1, ends.length) * tier;
  return (
    <div ref={ref} role="group" aria-label={label} className="relative" style={{ height: base + 48 }}>
      <svg width={w} height={base + 48} aria-hidden className="absolute inset-0">
        {ticks.map((t) => <g key={t.value}><line x1={x(t.value)} x2={x(t.value)} y1={0} y2={base + 8} stroke="var(--line)" strokeWidth={1.5} /><text x={x(t.value)} y={base + 34} textAnchor="middle" fontSize={15} fill="var(--ink-2)">{t.label}</text></g>)}
        <line x1={0} x2={w} y1={base + 8} y2={base + 8} stroke="var(--ink-2)" />
        {spots.map((s) => <line key={s.item.id} data-tone={s.item.tone} x1={s.at} x2={s.at} y1={base - s.row * tier - tier + size / 2} y2={base + 8} stroke="var(--strong)" strokeWidth={active === s.item.id ? 4 : 2} />)}
      </svg>
      {spots.map((s, i) => (
        <motion.button key={s.item.id} type="button" data-tone={s.item.tone} aria-pressed={active === s.item.id} onClick={() => onPick?.(s.item.id)} aria-label={`${s.item.label}, ${s.item.text}`}
          initial={{ y: -36, opacity: 0 }} whileInView={{ y: 0, opacity: 1 }} viewport={{ once: true, amount: 0.3 }} transition={{ ...SPRING, delay: i * 0.035 }}
          className="group absolute text-center" style={{ left: s.at - cell / 2, width: cell, top: base - (s.row + 1) * tier }}>
          <span className={cn("mx-auto grid place-items-center rounded-full bg-strong text-on-strong transition-transform duration-200 ease-out group-hover:scale-110", active === s.item.id && "scale-110 ring-4 ring-deep")} style={{ width: size, height: size }}><s.item.icon aria-hidden className={small ? "size-5" : "size-6.5"} /></span>
          <span className="mt-1 inline-block bg-(--paint,var(--paper)) px-1 text-sm leading-tight font-semibold">{s.item.label}</span>
        </motion.button>
      ))}
    </div>
  );
}
