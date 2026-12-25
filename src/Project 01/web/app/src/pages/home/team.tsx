import { Pause, Play } from "lucide-react";
import { motion, useInView, useReducedMotion } from "motion/react";
import { useEffect, useMemo, useRef, useState } from "react";
import { useAudit } from "@/api/hooks";
import { agentLook } from "@/lib/agents";
import { ms } from "@/lib/format";
import { cn } from "@/lib/utils";
import { LinkButton } from "@/shell/link";
import { Band, Heading } from "@/ui/band";
import { Button } from "@/ui/button";
import { useWidth } from "@/viz/use-width";

const LINE = ["Supervisor", "Intake", "Risk", "Treatment", "RuleGuard", "Nutrition", "Lifestyle", "Pharmacy", "FollowUp", "Monitor"];
const SAY: Record<string, string> = {
  Supervisor: "Xem yêu cầu thuộc loại nào rồi giao việc.", Intake: "Kiểm từng con số, đọc triệu chứng.", Risk: "Tính khả năng mắc bệnh và nói vì sao.",
  Treatment: "Chọn thuốc theo hướng dẫn của Bộ Y tế.", RuleGuard: "Đối chiếu thuốc với chức năng thận và bệnh kèm.", Nutrition: "Lên ba kiểu thực đơn trong ngày.",
  Lifestyle: "Xếp lịch vận động và lịch tự đo đường huyết.", Pharmacy: "Tra sản phẩm, cộng chi phí một tháng.", FollowUp: "Hẹn ngày khám lại.", Monitor: "Ghi lại cả ca để kiểm tra về sau.",
};
type Step = { agent: string; veto: boolean };
/** Dùng khi nhật ký chưa có ca nào bị trả lại: trình tự của ca mẫu 2. */
const SAMPLE: Step[] = ["Supervisor", "Intake", "Risk", "Treatment", "RuleGuard", "Treatment", "RuleGuard", "Nutrition", "Lifestyle", "Pharmacy", "FollowUp", "Monitor"].map((agent, i) => ({ agent, veto: i === 4 }));

/** Phát lại một ca trong nhật ký, chậm lại để nhìn được từng bước. */
export function Team() {
  const audit = useAudit();
  const real = audit.data?.find((r) => r.flow === "A" && r.agents.some((a) => a.status === "veto"));
  const steps = useMemo(() => real?.agents.filter((a) => a.status !== "skipped" && LINE.includes(a.agent)).map((a) => ({ agent: a.agent, veto: a.status === "veto" })) ?? SAMPLE, [real]);
  const [at, setAt] = useState(0);
  const [paused, setPaused] = useState(false);
  const calm = useReducedMotion();
  const box = useRef<HTMLDivElement>(null);
  const seen = useInView(box, { amount: 0.4 });
  const [ref, w] = useWidth(1200);
  const now = steps[at % steps.length] ?? { agent: "Supervisor", veto: false };
  const running = seen && !paused && !calm;
  useEffect(() => {
    if (!running) return;
    const t = setTimeout(() => setAt((i) => (i + 1) % steps.length), now.veto ? 2600 : 1500);
    return () => clearTimeout(t);
  }, [running, at, now.veto, steps.length]);

  const cols = w < 720 ? 2 : w < 1000 ? 5 : 10;
  const gapY = 124, top = cols === 10 ? 120 : 50;
  const spot = (id: string) => {
    const i = Math.max(0, LINE.indexOf(id)), r = Math.floor(i / cols), c = i % cols;
    const col = r % 2 ? cols - 1 - c : c;
    return { x: ((col + 0.5) / cols) * w, y: top + r * gapY };
  };
  const done = new Set(steps.slice(0, at + 1).map((s) => s.agent));
  const from = spot("RuleGuard"), to = spot("Treatment"), here = spot(now.agent);
  const Icon = agentLook(now.agent).icon;
  const height = top + (Math.ceil(LINE.length / cols) - 1) * gapY + 84;

  return (
    <Band tone="leaf">
      <div className="wrap" ref={box}>
        <div className="grid items-end gap-x-16 gap-y-6 lg:grid-cols-12">
          <Heading className="lg:col-span-7" title="Mười tác tử chuyền tay nhau một ca">Thuốc nào phạm luật an toàn thì bị trả về làm lại.</Heading>
          <div className="flex flex-wrap gap-3 lg:col-span-5 lg:justify-end">
            {calm ? null : <Button variant="secondary" size="lg" onClick={() => setPaused(!paused)}>{paused ? <Play /> : <Pause />}{paused ? "Chạy tiếp" : "Dừng lại"}</Button>}
            <LinkButton to="/agents" size="lg">Xem mạng tác tử</LinkButton>
          </div>
        </div>
        <div ref={ref} className="relative mt-10" style={{ height }}>
          <svg width={w} height={height} aria-hidden className="absolute inset-0">
            <path d={LINE.map((id, i) => { const p = spot(id); return `${i ? "L" : "M"}${p.x} ${p.y}`; }).join("")} fill="none" stroke="var(--soft)" strokeWidth={14} strokeLinejoin="round" />
            <path d={`M${from.x} ${from.y - 46}C${from.x} ${from.y - 116} ${to.x} ${to.y - 116} ${to.x} ${to.y - 46}`} fill="none" stroke={now.veto ? "var(--danger)" : "var(--soft)"} strokeWidth={6} strokeDasharray="1 13" strokeLinecap="round" className={cn("transition-[stroke] duration-300", cols !== 10 && "hidden")} />
          </svg>
          <motion.span aria-hidden initial={false} animate={{ x: here.x - 44, y: here.y - 44 }} transition={{ type: "spring", stiffness: 120, damping: 20 }} className={cn("absolute top-0 left-0 size-22 rounded-full transition-colors duration-300", now.veto ? "bg-danger" : "bg-strong")} />
          {LINE.map((id) => {
            const p = spot(id), look = agentLook(id), on = id === now.agent;
            return (
              <button key={id} type="button" aria-pressed={on} onClick={() => { setPaused(true); setAt(Math.max(0, steps.findLastIndex((s) => s.agent === id))); }} className="group absolute w-28 -translate-x-1/2 text-center" style={{ left: p.x, top: p.y - 32 }}>
                <span className={cn("mx-auto grid size-16 place-items-center rounded-full transition-colors duration-300", on ? (now.veto ? "text-on-deep" : "text-on-strong") : done.has(id) ? "bg-strong text-on-strong" : "bg-soft text-deep group-hover:bg-strong group-hover:text-on-strong")}><look.icon className={cn("size-6 transition-transform duration-300", on && "scale-130")} aria-hidden /></span>
                <span className={cn("mx-auto mt-4 block w-fit bg-paper px-1.5 leading-tight", on ? "font-semibold text-ink" : "text-ink-2")}>{look.label}</span>
              </button>
            );
          })}
        </div>
        <div className="mt-6 flex min-h-24 items-start gap-4 border-t-2 border-strong pt-5">
          <Icon className={cn("mt-1 size-8 shrink-0", now.veto ? "text-danger" : "text-deep")} aria-hidden />
          <p className="text-xl font-semibold">{now.veto ? `Trả lại: ${real?.reasons[0] ?? "Liều đang dùng vượt trần theo chức năng thận."}` : SAY[now.agent]}</p>
          {real?.latency_ms ? <p className="ml-auto max-w-[15rem] shrink-0 text-right text-sm text-ink-2 max-md:hidden">Phát lại một ca trong nhật ký. Lúc chạy, cả ca mất {ms(real.latency_ms)}.</p> : null}
        </div>
      </div>
    </Band>
  );
}
