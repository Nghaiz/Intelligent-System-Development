import { AnimatePresence, motion } from "motion/react";
import { useState } from "react";
import { SPRING } from "@/lib/tone";
import { cn } from "@/lib/utils";
import { LinkButton } from "@/shell/link";
import { GRADES } from "@/pages/retina/grades";
import { Band, Heading } from "@/ui/band";

const photo = (i: number) => `${import.meta.env.BASE_URL}img/retina/grade${i}_1.jpg`;

export function RetinaBand() {
  const [at, setAt] = useState(2);
  const now = GRADES[at] ?? GRADES[0];
  return (
    <Band tone="violet" fill="strong" flush className="z-10 lg:h-[30rem]">
      <div className="wrap grid h-full items-center gap-x-16 gap-y-10 py-16 lg:grid-cols-12 lg:py-0">
        <div className="relative mx-auto aspect-square w-full max-w-[24rem] overflow-hidden rounded-full lg:col-span-6 lg:-my-24 lg:max-w-none">
          <AnimatePresence initial={false}>
            <motion.img key={at} src={photo(at)} width={800} height={800} alt={`Ảnh đáy mắt mẫu, mức ${at}: ${now.short}`} className="absolute inset-0 size-full scale-[1.06] object-cover"
              initial={{ clipPath: "circle(0% at 50% 50%)" }} animate={{ clipPath: "circle(75% at 50% 50%)" }} exit={{ opacity: 0.99 }} transition={{ duration: 0.55, ease: [0.23, 1, 0.32, 1] }} />
          </AnimatePresence>
        </div>
        <div className="lg:col-span-6">
          <Heading title="Đáy mắt cho biết bệnh đã đi tới đâu" />
          <div role="group" aria-label="Mức tổn thương" className="relative mt-10 flex justify-between">
            <span aria-hidden className="absolute inset-x-6 top-6 h-1 -translate-y-1/2 bg-ink/30" />
            {GRADES.map((g, i) => (
              <button key={g.short} type="button" aria-pressed={i === at} aria-label={`Mức ${i}, ${g.short}`} onClick={() => setAt(i)}
                className={cn("relative grid size-12 place-items-center rounded-full font-display text-lg font-bold transition-[background-color,transform] duration-200 ease-out hover:scale-110 active:scale-95", i !== at && "bg-[color-mix(in_oklab,#fff_45%,var(--strong))]")}>
                {i === at ? <motion.span layoutId="grade-dot" transition={SPRING} className="absolute -inset-1.5 rounded-full bg-ink" /> : null}<span className={cn("relative", i === at && "text-white")}>{i}</span>
              </button>
            ))}
          </div>
          <div aria-live="polite" className="mt-8 min-h-28"><p className="font-display text-xl font-bold">{now.short}</p><p className="mt-1 text-lg">{now.sign}</p></div>
          <LinkButton to="/retina" size="lg">Chấm ảnh của bạn</LinkButton>
        </div>
      </div>
    </Band>
  );
}
