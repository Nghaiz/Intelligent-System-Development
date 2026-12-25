import { Undo2 } from "lucide-react";
import { motion } from "motion/react";
import { num } from "@/lib/format";
import { SPRING } from "@/lib/tone";
import { Button } from "@/ui/button";
import { Num } from "@/ui/num";

const TOP = 0.7;
const at = (p: number) => `${(Math.min(p, TOP) / TOP) * 100}%`;

/** Vạch nguy cơ: mỗi câu trả lời để lại một dấu mờ, vạch đậm trượt từ dấu trước sang chỗ mới. */
export function Meter({ prob, trail, start, asked, onBack }: { prob: number; trail: readonly number[]; start: number; asked: number; onBack: () => void }) {
  return (
    <div>
      <p className="flex flex-wrap items-center justify-between gap-x-6 text-lg">
        <span>{prob < 0.01 ? "Chưa tới" : "Khoảng"} <Num value={Math.max(1, Math.round(prob * 100))} className="font-display text-xl font-bold" /> trong 100 người trả lời như bạn mắc bệnh</span>
        <span className="flex h-10 items-center gap-3 text-ink-2">{asked ? `Đã hỏi ${asked} câu` : "Nhiều nhất 12 câu"}{asked ? <Button variant="outline" size="sm" onClick={onBack}><Undo2 />Câu trước</Button> : null}</span>
      </p>
      <div className="relative mt-3 h-10" role="img" aria-label={`Nguy cơ hiện tại ${num(prob * 100, 1)} %, mức chung ${num(start * 100, 0)} %`}>
        <span className="absolute inset-x-0 top-1/2 h-3 -translate-y-1/2 rounded-full bg-deep/15" />
        <motion.span data-tone={prob > start ? "coral" : "mint"} className="absolute top-1/2 h-3 -translate-y-1/2 bg-strong transition-colors duration-300" initial={false} animate={{ left: at(Math.min(prob, start)), right: `${100 - (Math.min(Math.max(prob, start), TOP) / TOP) * 100}%` }} transition={SPRING} />
        {trail.map((p, i) => <span key={`${i}-${p}`} className="absolute top-1/2 size-2 -translate-1/2 rounded-full bg-deep/45" style={{ left: at(p) }} />)}
        <span className="absolute top-0 h-full w-0.5 -translate-x-1/2 bg-ink/50" style={{ left: at(start) }} />
        <motion.span className="absolute top-1/2 size-8 -translate-1/2 rounded-full border-[6px] border-ink bg-paper" initial={false} animate={{ left: at(prob) }} transition={SPRING} />
      </div>
      <p className="relative h-6 text-sm text-ink-2"><span className="absolute -translate-x-1/2 whitespace-nowrap" style={{ left: at(start) }}>mức chung</span></p>
    </div>
  );
}
