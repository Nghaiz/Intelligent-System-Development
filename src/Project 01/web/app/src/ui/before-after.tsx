import { Check, MoveHorizontal, Plus, X } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { Slider as S } from "radix-ui";
import { useState, type ReactNode } from "react";
import { SPRING } from "@/lib/tone";
import { cn } from "@/lib/utils";

/** Kéo màn so hai hình cùng khung (ảnh gốc và vùng chú ý). Hai hình phải cùng tỉ lệ. */
export function CompareSlider({ before, after, beforeLabel, afterLabel, className }: { before: ReactNode; after: ReactNode; beforeLabel: string; afterLabel: string; className?: string }) {
  const [x, setX] = useState(50);
  const tag = "absolute bottom-4 rounded-lg bg-ink px-3 py-1.5 text-sm font-semibold text-paper";
  return (
    <div className={cn("relative overflow-hidden select-none", className)}>
      {after}
      <div className="absolute inset-0" style={{ clipPath: `inset(0 ${100 - x}% 0 0)` }}>{before}<span className={cn(tag, "left-4")}>{beforeLabel}</span></div>
      <span className={cn(tag, "right-4 -z-0")} style={{ opacity: x > 82 ? 0 : 1 }}>{afterLabel}</span>
      <S.Root min={0} max={100} value={[x]} onValueChange={([v]) => { if (v !== undefined) setX(v); }} className="absolute inset-0 flex cursor-ew-resize touch-pan-y items-center">
        <S.Track className="h-full w-full" />
        <S.Thumb aria-label={`So ${beforeLabel} với ${afterLabel}`} className="relative grid size-12 place-items-center rounded-full bg-paper text-ink transition-transform duration-150 before:absolute before:bottom-full before:h-[100vh] before:w-[3px] before:bg-paper after:absolute after:top-full after:h-[100vh] after:w-[3px] after:bg-paper active:scale-110"><MoveHorizontal className="size-6" aria-hidden /></S.Thumb>
      </S.Root>
    </div>
  );
}

export type Change = { id: string; text: ReactNode; note?: ReactNode; state: "kept" | "removed" | "added" };
const LOOK = {
  kept: { icon: Check, tone: "mint", say: "Giữ" }, removed: { icon: X, tone: "coral", say: "Bỏ" }, added: { icon: Plus, tone: "sky", say: "Thêm" },
} as const;

/** Một danh sách trước và sau khi soát: bấm đổi giữa hai bản, dòng bị bỏ gạch ngang, dòng thêm hiện vào. */
export function ChangeList({ changes, beforeLabel = "Bản đầu", afterLabel = "Sau khi soát" }: { changes: readonly Change[]; beforeLabel?: string; afterLabel?: string }) {
  const [after, setAfter] = useState(true);
  const shown = after ? changes : changes.filter((c) => c.state !== "added");
  return (
    <div>
      <div className="flex gap-6 border-b" role="group" aria-label="Bản đang xem">
        {[false, true].map((v) => (
          <button key={String(v)} type="button" aria-pressed={after === v} onClick={() => setAfter(v)} className={cn("relative h-12 text-lg font-semibold transition-colors", after === v ? "text-deep" : "text-ink-2 hover:text-ink")}>
            {v ? afterLabel : beforeLabel}{after === v ? <motion.span layoutId={`change-${changes[0]?.id ?? ""}`} transition={SPRING} className="absolute inset-x-0 -bottom-px h-1 rounded-full bg-deep" /> : null}
          </button>
        ))}
      </div>
      <ul>
        <AnimatePresence initial={false}>
          {shown.map((c) => {
            const { icon: Icon, tone, say } = LOOK[c.state];
            const gone = after && c.state === "removed";
            return (
              <motion.li key={c.id} layout transition={SPRING} initial={{ opacity: 0, x: -16 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -16 }} className="flex gap-4 border-b py-4">
                {after ? <span data-tone={tone} title={say} className="grid size-8 shrink-0 place-items-center rounded-full bg-strong text-on-strong"><Icon className="size-4.5" aria-label={say} /></span> : null}
                <span className="min-w-0"><span className={cn("text-lg font-semibold", gone && "text-ink-2 line-through decoration-2")}>{c.text}</span>{after && c.note ? <span className="block text-ink-2">{c.note}</span> : null}</span>
              </motion.li>
            );
          })}
        </AnimatePresence>
      </ul>
    </div>
  );
}
