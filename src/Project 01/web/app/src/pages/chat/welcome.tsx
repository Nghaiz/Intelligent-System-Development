import { lazy, type ReactNode } from "react";
import { Band } from "@/ui/band";
import { SceneSlot } from "@/ui/scene-slot";
import { TOPICS } from "./ask";

const AgentNetwork = lazy(() => import("@/three/scenes/AgentNetwork"));

export const Asks = ({ list, onAsk }: { list: readonly string[]; onAsk: (q: string) => void }) => (
  <ul>{list.map((q) => <li key={q}><button type="button" onClick={() => onAsk(q)} className="w-full rounded-lg py-2.5 text-left text-lg leading-snug underline decoration-deep/30 decoration-2 underline-offset-[6px] transition-colors hover:text-deep hover:decoration-deep">{q}</button></li>)}</ul>
);

export function Welcome({ composer, about, list, onAsk }: { composer: ReactNode; about: ReactNode; list: readonly string[]; onAsk: (q: string) => void }) {
  return (
    <>
      <section className="band z-10" data-fill="soft" data-paint="rose" data-shot="chat">
        <div className="wrap grid items-center gap-x-10 pt-8 md:pt-12 lg:min-h-[min(46rem,calc(100dvh-var(--bar)))] lg:grid-cols-12">
          <div className="relative z-10 lg:col-span-6 lg:pb-20">
            <h1 className="enter-text text-4xl">Bạn muốn hỏi gì?</h1>
            <p className="enter-text mt-4 text-lg text-ink-2 [--i:1]">Câu nào cũng kèm nguồn để bạn tự kiểm.</p>
            <div className="enter-text mt-8 [--i:2]">{composer}{about}</div>
            <div className="enter-text mt-5 [--i:3]"><Asks list={list} onAsk={onAsk} /></div>
          </div>
          <div className="enter-figure relative -mx-5 mb-[calc(var(--hang)*-1)] h-[24rem] min-w-0 sm:h-[30rem] lg:absolute lg:right-0 lg:bottom-[calc(var(--hang)*-1.45)] lg:m-0 lg:h-[36rem] lg:w-[58vw]">
            <SceneSlot label="Mười một tác tử chờ câu hỏi"><AgentNetwork compact flow="B" done={[]} /></SceneSlot>
          </div>
        </div>
      </section>
      <Band under="clear">
        <div className="wrap grid gap-x-12 gap-y-12 md:grid-cols-3">
          {TOPICS.map((t) => <section key={t.name} data-tone={t.tone}><h2 className="border-t-4 border-strong pt-4 pb-2 text-xl">{t.name}</h2><Asks list={t.ask} onAsk={onAsk} /></section>)}
        </div>
      </Band>
    </>
  );
}
