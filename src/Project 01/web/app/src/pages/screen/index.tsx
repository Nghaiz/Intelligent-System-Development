import { lazy, useRef } from "react";
import { SceneSlot } from "@/ui/scene-slot";
import { Load } from "@/ui/states";
import { After } from "./after";
import { Ask, Verdict } from "./ask";
import { Meter } from "./meter";
import { useTalk } from "./use-talk";

const Crowd = lazy(() => import("./crowd"));

export default function ScreenPage() {
  const talk = useTalk();
  const start = useRef(0);
  return (
    <Load query={talk.query} label="Đang chọn câu hỏi đầu tiên">{(q) => {
      const prob = q.prob ?? 0;
      const first = talk.said[0]?.before ?? prob;
      if (!talk.said.length && !talk.waiting) start.current = prob;
      const base = start.current || first;
      return (
        <>
          <section className="band z-10" data-fill="soft" data-paint="sky" data-shot="screen">
            <div className="wrap relative z-10 flex flex-col pt-8 md:pt-12">
              <Meter prob={prob} start={base} trail={talk.said.map((s) => s.before)} asked={talk.said.length} onBack={talk.back} />
              <div className="enter-text mt-8 min-h-[19rem]">{q.stop ? <Verdict talk={talk} prob={prob} start={base} /> : <Ask talk={talk} q={q} />}</div>
            </div>
            <div className="enter-figure relative mb-[calc(var(--hang)*-1)] h-[22rem] sm:h-[25rem] lg:h-[28rem]">
              <SceneSlot label={`Một trăm người, khoảng ${Math.round(prob * 100)} người mắc bệnh`}><Crowd sick={Math.round(prob * 100)} /></SceneSlot>
            </div>
          </section>
          <After talk={talk} q={q} prob={prob} />
        </>
      );
    }}</Load>
  );
}
