import { Slider as S } from "radix-ui";
import { lazy, useMemo, useState } from "react";
import { dateTime, num } from "@/lib/format";
import { useGlucose } from "@/lib/use-glucose";
import { cn } from "@/lib/utils";
import { SceneSlot } from "@/ui/scene-slot";
import { Tip } from "@/viz/tip";
import { useWidth } from "@/viz/use-width";
import { layBeads, MAX, MIN, mgAt, xOf } from "./bead-layout";
import { HIGH, LOW, levelOf, type Reading } from "./book";

const Beads = lazy(() => import("./beads"));
const ZONES = [{ from: MIN, to: LOW, level: "low", label: "Thấp" }, { from: LOW, to: HIGH, level: "good", label: "Trong khoảng" }, { from: HIGH, to: MAX, level: "high", label: "Cao" }] as const;

/** Thước dài cả màn hình: bi là các lần đo đã ghi, bấm một chỗ trên thước là chọn số sắp ghi. */
export function Tape({ list, value, onChange }: { list: readonly Reading[]; value: number; onChange: (mg: number) => void }) {
  const g = useGlucose();
  const [ref, w] = useWidth(1440);
  const [over, setOver] = useState<string | null>(null);
  const h = w < 700 ? 250 : 380;
  const beads = useMemo(() => layBeads(list, w, h), [list, w, h]);
  const hit = beads.find((b) => b.id === over);
  const find = (x: number, y: number) => beads.find((b) => Math.hypot(b.x - x, h - b.y - y) <= b.r + 3)?.id ?? null;
  return (
    <div ref={ref} className="relative">
      <div className="relative cursor-pointer" style={{ height: h }} onPointerLeave={() => setOver(null)}
        onPointerMove={(e) => { const box = e.currentTarget.getBoundingClientRect(); setOver(find(e.clientX - box.left, e.clientY - box.top)); }}
        onClick={(e) => { const box = e.currentTarget.getBoundingClientRect(); onChange(mgAt(e.clientX - box.left, w)); }}>
        <SceneSlot label={`${list.length} lần đo xếp trên thước đường huyết`}><Beads beads={beads} w={w} h={h} label={`${list.length} lần đo xếp trên thước đường huyết`} /></SceneSlot>
        <span aria-hidden className="pointer-events-none absolute bottom-0 w-0.5 -translate-x-1/2 bg-ink/70" style={{ left: xOf(value, w), height: h * 0.94 }} />
        {hit ? <div className="pointer-events-none absolute z-10 -translate-x-1/2" style={{ left: Math.min(w - 110, Math.max(110, hit.x)), bottom: hit.y + hit.r + 8 }}><Tip title={dateTime(hit.at)} rows={[{ value: g.withUnit(hit.mg) }]} /></div> : null}
      </div>
      <div className="relative h-16">
        {ZONES.map((z) => (
          <span key={z.level} data-level={z.level} style={{ left: z.from === MIN ? 0 : xOf(z.from, w), right: z.to === MAX ? 0 : w - xOf(z.to, w) }} className={cn("absolute inset-y-0 flex items-center justify-end border-paper bg-level px-4 font-semibold text-on-strong", z.from !== MIN && "border-l-2")}>
            <span className={cn("whitespace-nowrap max-sm:text-sm", z.level !== "high" && "max-sm:sr-only")}>{z.label}</span>
          </span>
        ))}
        <S.Root min={MIN} max={MAX} step={1} value={[Math.min(MAX, Math.max(MIN, value))]} onValueChange={([v]) => { if (v !== undefined) onChange(v); }} className="absolute! inset-y-0 flex cursor-pointer touch-none items-center select-none" style={{ left: xOf(MIN, w) - 20, right: w - xOf(MAX, w) - 20 }}>
          <S.Track className="h-full w-full" />
          <S.Thumb aria-label="Số đo đường huyết" aria-valuetext={g.withUnit(value)} className="block size-10 rounded-full border-[6px] border-ink bg-paper transition-transform duration-150 ease-out hover:scale-110 active:scale-120" data-level={levelOf(value)} />
        </S.Root>
      </div>
      <div aria-hidden className="relative h-10 text-lg text-ink-2 tabular-nums">
        {[LOW, 100, 140, HIGH, 250].map((v) => <span key={v} className={cn("absolute top-2 -translate-x-1/2", (v === 100 || v === 140) && "max-sm:hidden")} style={{ left: xOf(v, w) }}>{num(g.fromMg(v), g.digits)}</span>)}
      </div>
    </div>
  );
}
