import { Phone, RotateCcw, Timer } from "lucide-react";
import { motion } from "motion/react";
import { useEffect, useRef, useState } from "react";
import type { Analysis } from "@/api/types";
import { SPRING } from "@/lib/tone";
import { cn } from "@/lib/utils";
import { Button } from "@/ui/button";
import { SourceDot } from "@/ui/sources";

type Hypo = NonNullable<NonNullable<Analysis["lifestyle"]>["hypo"]>;
const WAIT = 15 * 60;
const R = 118, LEN = 2 * Math.PI * R;

function chime() {
  try {
    const ctx = new AudioContext();
    [0, 0.35, 0.7].forEach((t, i) => { const o = ctx.createOscillator(), g = ctx.createGain(); o.frequency.value = [660, 784, 988][i] ?? 784; g.gain.setValueAtTime(0.0001, ctx.currentTime + t); g.gain.exponentialRampToValueAtTime(0.25, ctx.currentTime + t + 0.03); g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + t + 0.5); o.connect(g).connect(ctx.destination); o.start(ctx.currentTime + t); o.stop(ctx.currentTime + t + 0.55); });
    setTimeout(() => void ctx.close(), 1800);
  } catch { /* trình duyệt chặn âm thanh: chữ trên đồng hồ vẫn báo */ }
}

/** Năm bước xử trí hạ đường huyết. Đồng hồ đếm theo giờ thật nên khóa màn hình rồi mở lại vẫn đúng. */
export function HypoGuide({ hypo }: { hypo: Hypo }) {
  const [at, setAt] = useState(0);
  const [until, setUntil] = useState<number | null>(null);
  const [left, setLeft] = useState(WAIT);
  const rang = useRef(false);
  useEffect(() => {
    if (until === null) return;
    const tick = () => { const s = Math.max(0, Math.round((until - Date.now()) / 1000)); setLeft(s); if (s === 0 && !rang.current) { rang.current = true; chime(); navigator.vibrate?.([200, 100, 200]); } };
    tick();
    const t = setInterval(tick, 500);
    return () => clearInterval(t);
  }, [until]);
  const start = () => { rang.current = false; setLeft(WAIT); setUntil(Date.now() + WAIT * 1000); setAt(2); };
  const reset = () => { setUntil(null); setLeft(WAIT); setAt(0); };
  const over = until !== null && left === 0, running = until !== null && left > 0;
  const clock = `${String(Math.floor(left / 60)).padStart(2, "0")}:${String(left % 60).padStart(2, "0")}`;
  return (
    <div className="mt-20 bg-soft py-16 md:py-20 print:mt-6 print:py-5">
      <div className="wrap grid items-center gap-x-16 gap-y-12 lg:grid-cols-12">
        <div className="lg:col-span-7">
          <h2 className="text-2xl">Run tay, vã mồ hôi: làm gì ngay</h2>
          <p className="mt-3 text-lg text-ink-2">{hypo.why}{hypo.at_risk ? "" : " Vẫn nên biết trước."} <SourceDot sources={[{ title: hypo.source }]} /></p>
          <ol className="mt-8">
            {hypo.steps.map((s, i) => (
              <li key={s} className="relative">
                {i === at ? <motion.span layoutId="hypo-step" transition={SPRING} className="absolute inset-0 bg-paper print:hidden" /> : null}
                <button type="button" aria-current={i === at ? "step" : undefined} onClick={() => setAt(i)} className="relative flex w-full items-start gap-4 px-4 py-3.5 text-left">
                  <span className={cn("grid size-9 shrink-0 place-items-center rounded-full font-display text-lg font-bold transition-colors", i === 4 ? "bg-danger text-on-deep" : i <= at ? "bg-deep text-on-deep" : "bg-strong text-on-strong")}>{i === 4 ? <Phone className="size-4.5" aria-hidden /> : i + 1}</span>
                  <span className={cn("pt-1", i === at && "font-semibold")}>{s}</span>
                </button>
              </li>
            ))}
          </ol>
        </div>
        <div className="no-print flex flex-col items-center gap-6 lg:col-span-5">
          <div className="relative size-72" role="timer" aria-label={over ? "Hết 15 phút, đo lại" : `Còn ${clock}`}>
            <svg viewBox="0 0 280 280" className="size-full -rotate-90" aria-hidden>
              <circle cx={140} cy={140} r={R} fill="none" stroke="var(--paper)" strokeWidth={30} />
              <circle cx={140} cy={140} r={R} fill="none" stroke="var(--strong)" strokeWidth={30} strokeDasharray={LEN} strokeDashoffset={LEN * (1 - left / WAIT)} className="transition-[stroke-dashoffset] duration-500 ease-linear" />
            </svg>
            <div className="absolute inset-0 grid place-content-center text-center"><span className="font-display text-3xl font-bold tabular-nums">{over ? "Đo lại" : clock}</span><span className="mt-1 text-ink-2">{over ? "đã đủ 15 phút" : running ? "ngồi yên, đừng lái xe" : "chờ đường ngấm"}</span></div>
          </div>
          {over ? <div className="flex flex-wrap justify-center gap-3"><Button size="lg" onClick={start}><RotateCcw />Vẫn dưới 70, uống lại</Button><Button size="lg" variant="outline" onClick={() => { setUntil(null); setLeft(WAIT); setAt(3); }}>Đã lên rồi</Button></div>
            : running ? <Button size="lg" variant="outline" onClick={reset}>Dừng đồng hồ</Button>
            : <Button size="lg" onClick={start}><Timer />Đã uống đường, bấm giờ</Button>}
        </div>
      </div>
    </div>
  );
}
