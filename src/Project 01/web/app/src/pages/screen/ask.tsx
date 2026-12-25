import { RotateCcw, Undo2 } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useEffect } from "react";
import type { ScreenQuestion } from "@/api/types";
import { num } from "@/lib/format";
import { cn } from "@/lib/utils";
import { LinkButton } from "@/shell/link";
import { Button } from "@/ui/button";
import { SourceDot } from "@/ui/sources";
import type { Talk } from "./use-talk";

const TEST_AGE = { title: "QĐ 5481/QĐ-BYT, trang 9" };

const KEYS = ["1", "2", "3", "4", "5", "6", "7", "8", "9", "0", "q", "w", "e", "r"];
/** Câu có hai lựa chọn thì C là có, K là không, cho người không nhìn bàn phím số. */
const YES_NO: Record<string, number> = { c: 1, k: 0 };

/** Một câu hỏi cỡ lớn và các nút trả lời. Phím số chọn đáp án, Backspace quay lại câu trước. */
export function Ask({ talk, q }: { talk: Talk; q: ScreenQuestion }) {
  const { reply, back, said, waiting } = talk;
  const options = q.options ?? [];
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target;
      if (e.ctrlKey || e.metaKey || e.altKey || (el instanceof HTMLElement && (el.isContentEditable || /INPUT|TEXTAREA|SELECT/.test(el.tagName)))) return;
      if (e.key === "Backspace" && said.length) { e.preventDefault(); back(); return; }
      const k = e.key.toLowerCase(), hit = options.length === 2 && k in YES_NO ? options.find((o) => o.value === YES_NO[k]) : options[KEYS.indexOf(k)];
      if (hit) { e.preventDefault(); reply(hit.value, hit.label); }
    };
    addEventListener("keydown", onKey);
    return () => removeEventListener("keydown", onKey);
  });
  const few = options.length <= 3;
  return (
    <AnimatePresence mode="wait" initial={false}>
      <motion.div key={q.feature} initial={{ opacity: 0, x: 40 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -24, transition: { duration: 0.12 } }} transition={{ duration: 0.28, ease: [0.23, 1, 0.32, 1] }}>
        <h1 className="max-w-[30ch] text-3xl" aria-live="polite">{q.question_vi}</h1>
        <div role="group" aria-label="Trả lời" className={cn("mt-8 flex flex-wrap", few ? "gap-4" : "gap-2.5")}>
          {options.map((o, i) => (
            <button key={o.value} type="button" disabled={waiting} onClick={() => reply(o.value, o.label)}
              className={cn("group inline-flex items-center justify-center gap-3 rounded-lg bg-paper font-display font-bold tracking-tight text-ink transition-[background-color,color,transform] duration-150 ease-out hover:bg-deep hover:text-on-deep active:scale-[0.97]", few ? "h-20 min-w-40 flex-1 px-8 text-xl sm:flex-none sm:min-w-52" : "h-14 px-5 text-lg")}>
              {o.label}<kbd aria-hidden className="font-sans text-sm font-normal text-ink-2 uppercase group-hover:text-on-deep max-md:hidden">{few && options.length === 2 && o.label === "Có" ? "C" : few && options.length === 2 && o.label === "Không" ? "K" : KEYS[i]}</kbd>
            </button>
          ))}
        </div>
      </motion.div>
    </AnimatePresence>
  );
}

/** Kết luận: con số nằm trong câu, việc nên làm tiếp nằm ngay dưới. */
export function Verdict({ talk, prob, start }: { talk: Talk; prob: number; start: number }) {
  const ratio = prob / Math.max(start, 0.001);
  const high = ratio >= 1.25, low = ratio <= 0.8;
  return (
    <motion.div initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.35, ease: [0.23, 1, 0.32, 1] }}>
      <h1 className="max-w-[22ch] text-3xl" aria-live="polite">{high ? "Nên đi xét nghiệm đường huyết" : low ? "Khả năng mắc bệnh thấp" : "Khả năng ngang mức chung"}</h1>
      <p className="mt-4 max-w-[36rem] text-lg">
        Trong 100 người trả lời như bạn, {prob < 0.01 ? "chưa tới 1" : `khoảng ${num(prob * 100, 0)}`} người mắc bệnh. Mức chung là {num(start * 100, 0)}. {high ? "Xét nghiệm HbA1c hoặc đường huyết lúc đói sẽ cho câu trả lời chắc." : "Từ 45 tuổi, ai cũng nên xét nghiệm lại mỗi 1 đến 3 năm."}<SourceDot sources={[TEST_AGE]} />
      </p>
      <div className="mt-7 flex flex-wrap gap-3">
        <LinkButton to="/analyze" size="lg">Nhập kết quả xét nghiệm</LinkButton>
        <Button size="lg" variant="outline" onClick={talk.restart}><RotateCcw />Hỏi lại từ đầu</Button>
        <Button size="lg" variant="ghost" onClick={talk.back}><Undo2 />Sửa câu cuối</Button>
      </div>
    </motion.div>
  );
}
