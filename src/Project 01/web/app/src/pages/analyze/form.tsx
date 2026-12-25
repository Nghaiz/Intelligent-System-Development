import { ArrowLeft, Check, HeartPulse } from "lucide-react";
import { motion } from "motion/react";
import { useState } from "react";
import type { Profile } from "@/api/types";
import { SPRING } from "@/lib/tone";
import { cn } from "@/lib/utils";
import { Alert } from "@/ui/alert";
import { Button } from "@/ui/button";
import { clean, firstProblem } from "./catalog";
import { Figure } from "./figure";
import { HabitStep } from "./habits";
import { BodyStep, bodyNote, LabStep, labCount } from "./steps";

export type Draft = { profile: Profile; image: File | null };
type At = 0 | 1 | 2;
const STEPS: { at: At; name: string }[] = [{ at: 0, name: "Cơ thể" }, { at: 1, name: "Xét nghiệm" }, { at: 2, name: "Thói quen" }];

export function ProfileForm({ draft, onChange, onRun, problems }: { draft: Draft; onChange: (d: Draft) => void; onRun: (p: Profile) => void; problems: readonly string[] }) {
  const [at, setAt] = useState<At>(0);
  const [stop, setStop] = useState<string | null>(null);
  const p = draft.profile;
  const set = (change: Partial<Profile>) => { setStop(null); onChange({ ...draft, profile: { ...p, ...change, case_name: undefined } }); };
  const run = () => {
    const bad = firstProblem(p), ready = clean(p);
    if (bad) { setAt(bad.step); setStop(bad.text); return; }
    if (!Object.keys(ready).some((k) => typeof ready[k] === "number" || k === "symptoms_text")) { setAt(0); setStop("Điền ít nhất tuổi, chiều cao và cân nặng rồi chạy."); return; }
    onRun(ready);
  };
  const filled = [!!(p.age && p.height_cm && p.weight_kg), labCount(p) > 0, !!(p.symptoms_text || p.meds?.length || p.comorbidities?.length || p.smoking || p.alcohol)];
  const notes = [bodyNote(p), labCount(p) ? `${labCount(p)} chỉ số` : null, null];
  const next = STEPS[at + 1];
  return (
    <section className="band z-10" data-fill="soft" data-paint="sky" data-shot="form">
      <div className="wrap grid gap-x-14 pt-8 md:pt-12 lg:min-h-[min(50rem,calc(100dvh-var(--bar)))] lg:grid-cols-12">
        <form noValidate onSubmit={(e) => { e.preventDefault(); if (next) setAt(next.at); else run(); }} className="relative z-10 min-w-0 pb-8 lg:col-span-6 lg:pb-20">
          <h1 className="enter-text text-3xl">Khám hồ sơ</h1>
          <p className="enter-text mt-3 text-lg text-ink-2 [--i:1]">Có gì điền nấy. Thiếu xét nghiệm vẫn chạy được.</p>
          <div role="tablist" aria-label="Các bước" className="enter-text mt-6 flex gap-5 border-b [--i:2] sm:gap-8">
            {STEPS.map((s) => (
              <button key={s.at} type="button" role="tab" id={`buoc-${s.at}`} aria-selected={s.at === at} aria-controls="khung-buoc" onClick={() => setAt(s.at)} className={cn("relative flex h-14 items-center gap-2 font-semibold whitespace-nowrap transition-colors sm:text-lg", s.at === at ? "text-deep" : "text-ink-2 hover:text-ink")}>
                {s.name}{filled[s.at] ? <span title={notes[s.at] ?? "Đã có thông tin"} className="grid size-5 place-items-center rounded-full bg-deep text-on-deep"><Check aria-label="đã điền" className="size-3.5" strokeWidth={3} /></span> : null}
                {s.at === at ? <motion.span layoutId="form-step" transition={SPRING} className="absolute inset-x-0 -bottom-px h-1 rounded-full bg-deep" /> : null}
              </button>
            ))}
          </div>
          <div id="khung-buoc" role="tabpanel" aria-labelledby={`buoc-${at}`} className="enter-text pt-7 [--i:3]">
            {at === 0 ? <BodyStep p={p} set={set} /> : at === 1 ? <LabStep p={p} set={set} /> : <HabitStep p={p} set={set} image={draft.image} setImage={(image) => onChange({ ...draft, image })} />}
          </div>
          {stop || problems.length ? <Alert className="mt-6" severity="warning" title={stop ?? "Có số đo chưa hợp lệ"}>{stop ? null : problems.join(" ")}</Alert> : null}
          <div className="mt-7 flex flex-wrap items-center gap-3">
            <Button type="button" size="lg" onClick={run}><HeartPulse />Phân tích hồ sơ</Button>
            {next ? <Button type="submit" size="lg" variant="outline">Điền {next.name.toLowerCase()}</Button> : null}
            {at > 0 ? <Button type="button" variant="ghost" size="icon-lg" aria-label="Bước trước" onClick={() => setAt(at === 2 ? 1 : 0)}><ArrowLeft /></Button> : null}
          </div>
        </form>
        <div className="enter-figure relative -mx-5 mb-[calc(var(--hang)*-1)] h-[26rem] min-w-0 lg:-mt-12 sm:h-[32rem] lg:bleed-r lg:col-span-6 lg:ml-0 lg:h-auto lg:min-h-[38rem]">
          <div className="absolute inset-0 lg:sticky lg:top-(--bar) lg:h-[min(46rem,calc(100dvh-var(--bar)+var(--hang)))]"><Figure profile={p} step={at} /></div>
        </div>
      </div>
    </section>
  );
}
