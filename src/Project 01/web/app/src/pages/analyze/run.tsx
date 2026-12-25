import { FastForward, X } from "lucide-react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { lazy, useEffect, useRef, useState } from "react";
import type { AgentMessage } from "@/api/types";
import { agentLook } from "@/lib/agents";
import { ms } from "@/lib/format";
import { cn } from "@/lib/utils";
import { say } from "@/pages/report/agent-say";
import { Button } from "@/ui/button";
import { SceneSlot } from "@/ui/scene-slot";

const AgentNetwork = lazy(() => import("@/three/scenes/AgentNetwork"));
const PACE = 430, VETO = 1900;

type Props = { messages: readonly AgentMessage[]; ready: boolean; latency?: number; onDone: () => void; onCancel: () => void };

/** Các tác tử làm việc. Luồng thật chạy vài chục mili giây, ở đây phát chậm lại đủ để mắt theo kịp. */
export function Running({ messages, ready, latency, onDone, onCancel }: Props) {
  const calm = useReducedMotion();
  const [at, setAt] = useState(0);
  const done = useRef(onDone);
  useEffect(() => { done.current = onDone; });
  const shown = messages.filter((m) => m.status !== "skipped");
  const now = shown[Math.min(at, shown.length - 1)], veto = now?.status === "veto";
  useEffect(() => {
    if (!shown.length) return;
    if (at < shown.length - 1) { const t = setTimeout(() => setAt((i) => i + 1), calm ? 60 : veto ? VETO : PACE); return () => clearTimeout(t); }
    if (!ready) return;
    const t = setTimeout(() => done.current(), calm ? 200 : 900);
    return () => clearTimeout(t);
  }, [at, shown.length, ready, calm, veto]);
  const [slow, setSlow] = useState(false);
  useEffect(() => { const t = setTimeout(() => setSlow(true), 5000); return () => clearTimeout(t); }, []);
  const Icon = agentLook(now?.agent ?? "Supervisor").icon;
  return (
    <section className="band min-h-[calc(100dvh-var(--bar))] overflow-hidden" data-tone="leaf" data-fill="soft" data-paint="leaf" data-shot="run">
      <div className="absolute inset-x-0 top-40 bottom-44 lg:top-28 lg:bottom-10">
        <SceneSlot label="Mạng tác tử đang xử lý hồ sơ"><AgentNetwork flow="A" active={now?.agent ?? "Supervisor"} done={shown.slice(0, at).map((m) => m.agent)} veto={veto} /></SceneSlot>
      </div>
      <div className="wrap pointer-events-none relative flex min-h-[calc(100dvh-var(--bar))] flex-col justify-between gap-6 pt-8 pb-28 md:pt-12 lg:pb-10">
        <div className="flex min-h-28 items-start gap-5" aria-live="polite">
          <span className={cn("grid size-16 shrink-0 place-items-center rounded-full transition-colors duration-300", veto ? "bg-danger text-on-deep" : "bg-strong text-on-strong")}><Icon className="size-8" aria-hidden /></span>
          <AnimatePresence mode="popLayout" initial={false}>
            <motion.div key={now ? at : slow ? "cho" : "gui"} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, transition: { duration: 0.08 } }} transition={{ duration: 0.2 }} className="max-w-[44rem]">
              <h1 className="text-lg text-deep">{agentLook(now?.agent ?? "Supervisor").label}</h1>
              <p className="mt-1 font-display text-xl font-bold tracking-tight sm:text-2xl">{now ? say(now) : slow ? "Máy chủ đang bận việc khác, hồ sơ xếp hàng chờ." : "Đang gửi hồ sơ."}</p>
            </motion.div>
          </AnimatePresence>
        </div>
        <div className="flex flex-wrap items-end justify-between gap-4">
          <p className="max-w-[20rem] text-ink-2 max-lg:hidden">{latency ? `Cả ca chạy hết ${ms(latency)}. Ở đây phát chậm lại để bạn theo kịp.` : null}</p>
          <div className="pointer-events-auto flex gap-3">
            {ready ? <Button size="lg" onClick={onDone}><FastForward />Xem kết quả ngay</Button> : <Button size="lg" variant="outline" onClick={onCancel}><X />Dừng</Button>}
          </div>
        </div>
      </div>
    </section>
  );
}
