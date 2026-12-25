import { ArrowDown, ArrowUp, Minus } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { z } from "zod";
import { useMetric } from "@/api/hooks";
import type { ScreenQuestion } from "@/api/types";
import { fixed, num } from "@/lib/format";
import { SPRING } from "@/lib/tone";
import { Band, Heading } from "@/ui/band";
import { Load } from "@/ui/states";
import { Bars } from "@/viz/bars";
import type { Talk } from "./use-talk";

/** Từng câu đã trả lời đẩy nguy cơ lên hay kéo xuống bao nhiêu. */
function Trail({ talk, prob }: { talk: Talk; prob: number }) {
  const rows = talk.said.map((s, i) => ({ ...s, move: (talk.said[i + 1]?.before ?? prob) - s.before }));
  if (!rows.length) return <p className="text-lg text-ink-2">Trả lời câu đầu tiên, câu đó sẽ hiện ở đây cùng mức nó làm nguy cơ thay đổi.</p>;
  return (
    <ol>
      <AnimatePresence initial={false}>
        {[...rows].reverse().map((r) => {
          const flat = Math.abs(r.move) < 0.005, Icon = flat ? Minus : r.move > 0 ? ArrowUp : ArrowDown;
          return (
            <motion.li key={r.feature} layout transition={SPRING} initial={{ opacity: 0, y: -12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} data-tone={flat ? "sky" : r.move > 0 ? "coral" : "mint"} className="flex items-center gap-4 border-b py-3.5">
              <span className="grid size-9 shrink-0 place-items-center rounded-full bg-strong text-on-strong"><Icon className="size-5" aria-hidden /></span>
              <span className="min-w-0 flex-1 leading-snug"><span className="font-semibold">{r.name}</span> <span className="text-ink-2">{r.label}</span></span>
              <span className="shrink-0 font-semibold tabular-nums">{flat ? "gần như không đổi" : `${r.move > 0 ? "thêm" : "bớt"} ${num(Math.abs(r.move) * 100, 1)} người`}</span>
            </motion.li>
          );
        })}
      </AnimatePresence>
    </ol>
  );
}

const point = z.object({ k: z.number(), auc: z.number() });
const rlSchema = z.object({
  n_test: z.number(), policies: z.record(z.string(), z.object({ curve: z.array(point) })),
  dqn_adaptive: z.record(z.string(), z.array(z.object({ auc: z.number(), questions: z.number() }))),
});
const mean = (v: number[]) => v.reduce((a, b) => a + b, 0) / Math.max(1, v.length);

/** Bốn cách hỏi ở cùng số câu, trên cùng tập kiểm tra. */
function Proof() {
  const query = useMetric("rl_compare", rlSchema);
  return (
    <Load query={query} label="Đang lấy kết quả so sánh">{(m) => {
      const runs = Object.values(m.dqn_adaptive).sort((a, b) => b.length - a.length)[0] ?? [];
      const asked = mean(runs.map((r) => r.questions)), k = Math.round(asked);
      const auc = (name: string, q: number) => m.policies[name]?.curve.find((c) => c.k === q)?.auc ?? 0;
      const rows = [
        { id: "full", label: "Hỏi đủ 21 câu", value: auc("fixed_importance", 21), tone: "sky" as const },
        { id: "dqn", label: `Tự chọn câu, trung bình ${num(asked, 0)} câu`, value: mean(runs.map((r) => r.auc)), tone: "mint" as const },
        { id: "random", label: `Hỏi ngẫu nhiên ${k} câu`, value: auc("random", k), tone: "sky" as const },
      ];
      return (
        <>
          <Bars label="AUC của từng cách hỏi" rows={rows} max={1} format={(v) => fixed(v, 3)} />
          <p className="mt-4 text-ink-2">AUC trên {num(m.n_test, 0)} người ở tập kiểm tra. Đoán bừa được 0,5, đúng hết được 1.</p>
        </>
      );
    }}</Load>
  );
}

/** Năm câu có giá trị nhất lúc này theo mô hình chọn câu. */
function Why({ q }: { q: ScreenQuestion }) {
  const rows = Object.entries(q.q_values).filter(([id, v]) => id !== "stop" && v > 0).sort((a, b) => b[1] - a[1]).slice(0, 5).map(([id, value]) => ({ id, label: q.labels[id] ?? id, value }));
  if (!rows.length) return null;
  return <><h3 className="text-xl">Vì sao hỏi câu này</h3><p className="mt-1 mb-4 text-ink-2">Thanh dài là câu đáng hỏi hơn ở thời điểm này.</p><Bars label="Giá trị từng câu hỏi" rows={rows} active={q.feature} /></>;
}

export function After({ talk, q, prob }: { talk: Talk; q: ScreenQuestion; prob: number }) {
  return (
    <>
      <Band under="clear">
        <div className="wrap grid gap-x-16 gap-y-12 lg:grid-cols-12">
          <div className="lg:col-span-7"><Heading title="Bạn đã trả lời" className="mb-6" /><Trail talk={talk} prob={prob} /></div>
          <div className="lg:col-span-5 lg:pt-3">{q.stop ? null : <Why q={q} />}</div>
        </div>
      </Band>
      <Band fill="soft">
        <div className="wrap grid gap-x-16 gap-y-8 lg:grid-cols-12">
          <Heading className="lg:col-span-5" title="Hỏi ít mà vẫn gần bằng hỏi hết">Mỗi câu trả lời quyết định câu kế tiếp, nên hai người có thể được hỏi hai bộ câu khác nhau.</Heading>
          <div className="lg:col-span-7"><Proof /></div>
        </div>
      </Band>
    </>
  );
}
