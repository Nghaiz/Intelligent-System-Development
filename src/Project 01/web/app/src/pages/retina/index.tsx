import { ImageUp } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useEffect, useRef, useState } from "react";
import { useRetinaSamples } from "@/api/hooks";
import { SPRING } from "@/lib/tone";
import { cn } from "@/lib/utils";
import { Band, Heading } from "@/ui/band";
import { Button } from "@/ui/button";
import { sceneByName } from "@/ui/lazy-scene";
import { SceneSlot } from "@/ui/scene-slot";
import { Loading } from "@/ui/states";
import { GRADES, labelOf } from "./grades";
import { Result } from "./result";
import { useReading } from "./use-reading";

const Eye = sceneByName<{ image?: string; phase: "idle" | "looking" | "done"; grade?: number }>("Eye");
/** Máy chủ trả đường dẫn /static/...; chạy thử bằng Vite thì cùng tệp đó nằm ở public. */
const local = (src: string) => `${import.meta.env.BASE_URL}${src.replace(/^\/static\//, "")}`;

export default function RetinaPage() {
  const { reading, error, read, readSample, busy } = useReading();
  const samples = useRetinaSamples();
  const file = useRef<HTMLInputElement>(null);
  const out = useRef<HTMLDivElement>(null);
  const [over, setOver] = useState(false);
  const done = !!reading?.result;
  useEffect(() => { if (done) out.current?.scrollIntoView({ behavior: "smooth", block: "center" }); }, [done]);
  const list = samples.data?.samples ?? [];
  const flat = <img src={reading?.photo ?? local(list[4] ?? "/static/img/retina/grade2_1.jpg")} alt="" className="mx-auto aspect-square h-full rounded-full bg-black object-cover" />;
  return (
    <>
      <section className="band z-10" data-fill="soft" data-paint="violet" data-shot="retina"
        onDragOver={(e) => { e.preventDefault(); setOver(true); }} onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setOver(false); }}
        onDrop={(e) => { e.preventDefault(); setOver(false); const f = e.dataTransfer.files[0]; if (f) void read(f, f.name); }}>
        <div className="wrap grid items-center gap-x-10 gap-y-6 pt-10 lg:min-h-[min(48rem,calc(100dvh-var(--bar)))] lg:grid-cols-12 lg:pt-6">
          <div className="enter-figure relative max-lg:order-2 h-[24rem] min-w-0 sm:h-[30rem] lg:bleed-l lg:col-span-7 lg:-mr-10! lg:[mask-image:linear-gradient(to_right,#000_93%,transparent)] mb-[calc(var(--hang)*-1)] lg:h-[46rem]">
            <SceneSlot label="Nhãn cầu cắt mở, ảnh đáy mắt nằm ở mặt trong" fallback={flat}>{Eye ? <Eye image={reading?.photo} phase={done ? "done" : busy ? "looking" : "idle"} grade={reading?.result?.grade} /> : flat}</SceneSlot>
          </div>
          <div className="relative z-10 lg:col-span-5 lg:pb-16">
            <h1 className="enter-text text-3xl">Đọc ảnh đáy mắt</h1>
            <p className="enter-text mt-4 text-lg text-balance text-ink-2 [--i:1]">Mô hình chấm mức tổn thương và chỉ ra chỗ nó nhìn vào.</p>
            <div className="enter-text mt-7 [--i:2]">
              <Button size="lg" onClick={() => file.current?.click()} disabled={busy} className={cn(over && "scale-105")}><ImageUp />{over ? "Thả ảnh ra" : "Chọn ảnh, hoặc thả vào đây"}</Button>
              <input ref={file} type="file" accept="image/png,image/jpeg" className="sr-only" tabIndex={-1} aria-label="Chọn ảnh đáy mắt" onChange={(e) => { const f = e.target.files?.[0]; if (f) void read(f, f.name); e.target.value = ""; }} />
              {error ? <p role="alert" className="mt-3 font-semibold">{error}</p> : null}
            </div>
            <p className="enter-text mt-9 text-lg font-semibold [--i:3]">Hoặc thử một ảnh thật, đã có bác sĩ chấm</p>
            <div className="enter-text mt-4 grid max-w-[27rem] grid-cols-5 gap-3 [--i:3]">
              {list.map((s) => {
                const on = reading?.name === s, grade = labelOf(s);
                return (
                  <button key={s} type="button" aria-pressed={on} disabled={busy} onClick={() => void readSample(s)} aria-label={`Ảnh mẫu mức ${grade ?? "?"}, ${GRADES[grade ?? 0]?.short ?? ""}`} className="group relative aspect-square rounded-full transition-transform duration-150 ease-out active:scale-95">
                    {on ? <motion.span layoutId="sample" transition={SPRING} className="absolute -inset-1.5 rounded-full bg-ink" /> : null}
                    <img src={local(s)} alt="" className="relative size-full rounded-full bg-black object-cover transition-transform duration-200 ease-out group-hover:scale-106" />
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </section>
      <Band under="clear" className="scroll-mt-20">
        <div ref={out}>
          <AnimatePresence mode="wait" initial={false}>
            {reading?.result ? <motion.div key={reading.name} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0, transition: { duration: 0.1 } }}><Result result={reading.result} photo={reading.photo} label={reading.label} /></motion.div>
              : busy ? <motion.div key="busy" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}><Loading label="Đang đọc ảnh" className="min-h-96" /></motion.div> : <Scale key="scale" onPick={(i) => { const hit = list.find((s) => labelOf(s) === i); if (hit) void readSample(hit); }} />}
          </AnimatePresence>
        </div>
      </Band>
    </>
  );
}

/** Trước khi có ảnh: năm mức đi từ nhẹ tới nặng, bấm mức nào thì đọc ảnh mẫu của mức đó. */
function Scale({ onPick }: { onPick: (grade: number) => void }) {
  return (
    <div className="wrap">
      <Heading title="Năm mức tổn thương">Bấm một mức để đọc ảnh mẫu của mức đó.</Heading>
      <ol className="mt-12 grid gap-x-6 gap-y-8 sm:grid-cols-2 lg:grid-cols-5">
        {GRADES.map((g, i) => (
          <li key={g.short}>
            <button type="button" onClick={() => onPick(i)} className="group block w-full text-left">
              <img src={`${import.meta.env.BASE_URL}img/retina/grade${i}_1.jpg`} alt="" loading="lazy" className="aspect-square w-full rounded-full bg-black object-cover transition-transform duration-300 ease-out group-hover:scale-103" />
              <span className="mt-5 block font-display text-xl font-bold group-hover:text-deep">{i}. {g.short}</span>
              <span className="mt-1 block">{g.sign}</span>
            </button>
          </li>
        ))}
      </ol>
    </div>
  );
}
