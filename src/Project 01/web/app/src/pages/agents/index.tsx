import { Pause, Play } from "lucide-react";
import { useReducedMotion } from "motion/react";
import { lazy, useEffect, useMemo, useRef, useState } from "react";
import { useAgents } from "@/api/hooks";
import { Button } from "@/ui/button";
import { Combobox } from "@/ui/combobox";
import { SceneSlot } from "@/ui/scene-slot";
import { Segmented } from "@/ui/segmented";
import { Reader, Scrub } from "./reader";
import { Speed } from "./speed";
import { Transcript } from "./transcript";
import { useReplay } from "./use-replay";
import { type Flow, useRun, useRuns } from "./use-runs";

const AgentNetwork = lazy(() => import("@/three/scenes/AgentNetwork"));
const FLOWS = [{ value: "A", label: "Khám hồ sơ" }, { value: "B", label: "Hỏi đáp" }] as const;

export default function Agents() {
  const [flow, setFlow] = useState<Flow>("A");
  const [chosen, setChosen] = useState<string | null>(null);
  const [picked, setPicked] = useState<string | null>(null);
  const cards = useAgents();
  const runs = useRuns(flow);
  const run = runs.find((r) => r.id === chosen) ?? runs[0];
  const { steps, analysis, session, error } = useRun(flow, run?.id);
  const replay = useReplay(steps);
  const { at, now, playing, play, pause, seek, reset } = replay;

  // Mở trang là ca đầu tiên tự chạy một lần; tắt chuyển động thì chờ bấm
  const calm = useReducedMotion(), started = useRef(false);
  useEffect(() => {
    if (started.current || calm || !steps.length) return;
    const t = setTimeout(() => { started.current = true; play(); }, 1600);
    return () => clearTimeout(t);
  }, [calm, steps.length, play]);

  const begin = () => { started.current = true; setPicked(null); if (playing) pause(); else play(); };
  const jump = (i: number) => { started.current = true; setPicked(null); seek(i); };
  const pick = (id: string) => { started.current = true; pause(); setPicked((p) => (p === id ? null : id)); };
  const change = (id: string | null, next: Flow = flow) => { started.current = true; reset(); setPicked(null); setChosen(id); setFlow(next); };

  const done = useMemo(() => (at < 0 ? [] : steps.slice(0, at).filter((s) => s.status !== "skipped").map((s) => s.agent)), [steps, at]);
  const before = steps.slice(0, Math.max(0, at)).findLast((s) => s.status !== "skipped");
  const veto = flow === "A" && (now?.status === "veto" || (now?.agent === "Treatment" && before?.status === "veto"));

  return (
    <>
      <section className="band z-10" data-fill="soft" data-paint="leaf" data-shot="agents">
        <div className="flex flex-col lg:block lg:min-h-[max(43rem,min(56rem,calc(100dvh-var(--bar))))]">
          <div className="wrap pointer-events-none relative z-10 grid grid-cols-1 gap-x-16 gap-y-6 pt-8 md:pt-10 lg:grid-cols-12">
            <div className="pointer-events-auto lg:col-span-6">
              <h1 className="enter-text text-3xl">Mười bốn tác&nbsp;tử làm việc</h1>
              <p className="enter-text mt-3 text-lg text-ink-2 [--i:1]">Bấm vào một tác tử để biết nó làm gì.</p>
              <div className="enter-text mt-5 flex flex-wrap items-center gap-3 [--i:2]">
                <Segmented label="Luồng" value={flow} onChange={(f) => change(null, f)} options={FLOWS} />
                <Button onClick={begin} disabled={!steps.length}>{playing ? <Pause /> : <Play />}{playing ? "Dừng" : at < 0 || replay.over ? "Phát lại ca" : "Chạy tiếp"}</Button>
              </div>
            </div>
            <div className="enter-text pointer-events-auto [--i:3] lg:col-span-6 lg:pt-2">
              <Reader card={cards.data?.find((c) => c.id === picked)} replay={replay} steps={steps} onClose={() => setPicked(null)}
                idle={error ? "Chưa lấy được ca này. Chọn ca khác bên dưới." : flow === "A" ? "Mười hai tác tử cùng xem một hồ sơ." : "Câu hỏi khác nhau thì đi đường khác nhau."} />
              <Scrub steps={steps} replay={replay} onSeek={jump} />
            </div>
          </div>
          <div className="enter-figure relative mb-[calc(var(--hang)*-1)] h-[32rem] lg:absolute lg:inset-x-0 lg:top-[13rem] lg:bottom-[calc(var(--hang)*-1)] lg:m-0 lg:h-auto">
            <SceneSlot label={`Mạng tác tử của luồng ${flow === "A" ? "khám hồ sơ" : "hỏi đáp"}`}>
              <AgentNetwork flow={flow} active={now?.agent} done={done} veto={veto} picked={picked ?? undefined} onPick={pick} />
            </SceneSlot>
          </div>
        </div>
      </section>
      <Transcript steps={steps} at={at} onSeek={jump} analysis={analysis} session={session}
        picker={<Combobox label="Chọn ca để phát lại" value={run?.id ?? null} onChange={(id) => change(id)} options={runs.map((r) => ({ value: r.id, label: r.label }))} placeholder="Chưa có ca nào trong nhật ký" />} />
      <Speed cards={cards} />
    </>
  );
}
