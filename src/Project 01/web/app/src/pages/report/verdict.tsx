import { Apple, CalendarClock, Pill, Stethoscope, type LucideIcon } from "lucide-react";
import { lazy } from "react";
import type { Analysis } from "@/api/types";
import type { Tone } from "@/lib/tone";
import { SceneSlot } from "@/ui/scene-slot";
import { caseLine, drugStep, foodStep, headline, marksOf } from "./facts";

const Person = lazy(() => import("@/viz/person"));

function Next({ to, icon: Icon, tone, children }: { to: string; icon: LucideIcon; tone: Tone; children: string }) {
  return (
    <li><a href={`#${to}`} data-tone={tone} className="group flex items-center gap-4 py-2 text-lg leading-snug font-semibold">
      <span className="grid size-12 shrink-0 place-items-center rounded-full bg-strong text-on-strong transition-transform duration-200 ease-out group-hover:scale-110"><Icon className="size-6" aria-hidden /></span>
      <span className="underline decoration-transparent decoration-2 underline-offset-4 transition-colors group-hover:decoration-ink/50">{children}</span>
    </a></li>
  );
}

/** Màn hình đầu của kết quả: kết luận, ba việc tiếp theo, và người bệnh với các chỗ cần để ý. */
export function Verdict({ r }: { r: Analysis }) {
  const p = r.profile, why = r.safety?.requires_human_review ? r.safety.reasons[0] : undefined;
  return (
    <section id="ket-luan" className="band z-10" data-fill="soft" data-paint="sky">
      <div className="wrap grid gap-x-8 pt-8 md:pt-14 lg:min-h-[min(44rem,calc(100dvh-var(--bar)))] lg:grid-cols-12">
        <div className="relative z-10 lg:col-span-6 lg:pb-16">
          <p className="enter-text text-lg text-ink-2">{caseLine(p)}</p>
          <h1 className="enter-text mt-3 text-3xl leading-[1.03]! lg:text-4xl [--i:1]">{headline(r)}</h1>
          <ul className="enter-text mt-7 space-y-1 [--i:2]">
            <Next to="thuoc" icon={r.plan?.status === "locked" ? Stethoscope : Pill} tone="mint">{drugStep(r)}</Next>
            <Next to="an-uong" icon={Apple} tone="honey">{foodStep(r)}</Next>
            {r.followup ? <Next to="hen" icon={CalendarClock} tone="sky">{r.followup.action}</Next> : null}
          </ul>
          {why ? <p className="enter-text mt-6 max-w-[34rem] text-ink-2 [--i:3]"><b className="font-semibold text-ink">Cần bác sĩ xem lại.</b> {why}</p> : null}
        </div>
        <div className="enter-figure no-print relative -mx-5 mb-[calc(var(--hang)*-1)] h-[27rem] min-w-0 sm:h-[34rem] lg:bleed-r lg:col-span-6 lg:-mt-12 lg:ml-0 lg:h-auto">
          <SceneSlot label="Người bệnh và những chỗ cần để ý"><Person cm={p.height_cm ?? 160} kg={p.weight_kg ?? 56} sex={p.sex} age={p.age} marks={marksOf(p, r.symptoms)} className="[--reach:1.25rem] [--room:4.75rem] sm:[--reach:clamp(0.75rem,calc(14.4cqi-3.55rem),2.75rem)] sm:[--room:12rem]" /></SceneSlot>
        </div>
      </div>
    </section>
  );
}
