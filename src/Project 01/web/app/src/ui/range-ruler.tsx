import { motion } from "motion/react";
import { Slider as S } from "radix-ui";
import type { ReactNode } from "react";
import { zoneOf, type Scale } from "@/lib/health";
import { num } from "@/lib/format";
import { SPRING } from "@/lib/tone";
import { cn } from "@/lib/utils";
import { useWidth } from "@/viz/use-width";
import { Num } from "./num";

/** Đẩy các số mốc nằm sát nhau ra vừa đủ để không chạm, vẫn nằm trong thước. */
function apart(want: readonly number[], size: readonly number[], w: number) {
  const out = [...want];
  for (let turn = 0; turn < 8; turn += 1) for (let i = 0; i < out.length; i += 1) {
    const half = (size[i] ?? 0) / 2, next = out[i + 1];
    out[i] = Math.min(w - half, Math.max(half, out[i] ?? 0));
    if (next === undefined) continue;
    const over = half + (size[i + 1] ?? 0) / 2 - (next - (out[i] ?? 0));
    if (over > 0) { out[i] = (out[i] ?? 0) - over / 2; out[i + 1] = next + over / 2; }
  }
  return out;
}

type Props = {
  label: string; scale: Scale; value: number | null | undefined;
  /** Có thì kéo được, cũng dùng được phím mũi tên. */
  onChange?: (v: number) => void;
  /** Giá trị lần trước và mức cần đạt, vẽ thành vạch trên thước. */
  previous?: number | null; goal?: number | null;
  /** Đổi từ đơn vị lưu sang đơn vị hiện (đường huyết: useGlucose().fromMg). */
  show?: (v: number) => number; digits?: number; unit?: string;
  aside?: ReactNode; className?: string;
};

/** Thước chỉ số: vùng đang rơi vào dày lên, nút trượt theo giá trị. */
export function RangeRuler({ label, scale, value, onChange, previous, goal, show = (v) => v, digits, unit = scale.unit, aside, className }: Props) {
  const { min, max, zones } = scale;
  const at = (v: number) => (Math.min(max, Math.max(min, v)) - min) / (max - min) * 100;
  const known = value !== null && value !== undefined;
  const zone = known ? zoneOf(zones, value) : undefined;
  const places = digits ?? (scale.step < 1 ? 1 : 0);
  const [ref, w] = useWidth(520);
  const marks = zones.slice(0, -1).map((z) => ({ at: z.to, text: num(show(z.to), places) }));
  const left = apart(marks.map((m) => (at(m.at) / 100) * w), marks.map((m) => m.text.length * 8.6 + 10), w);
  const head = "block size-7 rounded-full border-[5px] border-ink bg-paper transition-transform duration-150 ease-out";
  return (
    <div className={cn("w-full", className)} data-level={zone?.level}>
      <p className="font-semibold">{label}</p>
      <div className="flex flex-wrap items-end justify-between gap-x-4 gap-y-1">
        <div>
          {known ? <Num value={show(value)} digits={places} unit={unit} className="font-display text-2xl font-bold" unitClassName="text-lg font-semibold" /> : <p className="text-lg text-ink-2">Chưa có số đo</p>}
        </div>
        <div className="flex items-center gap-3 pb-1">
          {aside}
          {zone ? <span className="rounded-lg bg-level px-3 py-1.5 font-semibold text-on-strong transition-colors duration-200">{zone.label}</span> : null}
        </div>
      </div>
      <div className="relative mt-3 h-11">
        <div aria-hidden className="absolute inset-x-0 top-1/2 flex h-8 -translate-y-1/2 items-center gap-0.5">
          {zones.map((z, i) => {
            const from = i ? zones[i - 1]?.to ?? min : min;
            return <span key={z.label} data-level={z.level} style={{ width: `${at(z.to) - at(from)}%` }} className={cn("h-4 origin-center bg-level transition-transform duration-300 ease-out", z === zone && "scale-y-[1.9]", i === 0 && "rounded-l-full", i === zones.length - 1 && "rounded-r-full")} />;
          })}
        </div>
        {goal !== null && goal !== undefined ? <span style={{ left: `${at(goal)}%` }} className="absolute top-0 h-full w-1 -translate-x-1/2 rounded-full bg-ink" title={`Mục tiêu ${num(show(goal))}`} /> : null}
        {previous !== null && previous !== undefined ? <span style={{ left: `${at(previous)}%` }} className="absolute top-1/2 size-4 -translate-1/2 rounded-full border-[3px] border-ink bg-level" title={`Lần trước ${num(show(previous))}`} /> : null}
        {onChange ? (
          <S.Root min={min} max={max} step={scale.step} value={[known ? value : min]} onValueChange={([v]) => { if (v !== undefined) onChange(v); }} className="absolute inset-0 flex cursor-pointer touch-none items-center select-none">
            <S.Track className="h-full w-full" />
            <S.Thumb aria-label={label} aria-valuetext={known ? `${num(show(value), places)} ${unit}, ${zone?.label ?? ""}` : "Chưa có số đo"} className={cn(head, "hover:scale-115 active:scale-125", !known && "opacity-50")} />
          </S.Root>
        ) : known ? (
          <motion.span className="pointer-events-none absolute inset-0" initial={false} animate={{ x: `${at(value)}%` }} transition={SPRING}><span className={cn(head, "absolute top-1/2 -translate-1/2")} /></motion.span>
        ) : null}
      </div>
      <div ref={ref} aria-hidden className="relative mt-1 h-6 text-sm text-ink-2 tabular-nums">
        {marks.map((m, i) => <span key={m.at} style={{ left: `${((left[i] ?? 0) / w) * 100}%` }} className="absolute -translate-x-1/2">{m.text}</span>)}
      </div>
    </div>
  );
}
