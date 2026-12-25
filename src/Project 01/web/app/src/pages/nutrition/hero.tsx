import { RefreshCw } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import type { Slot, Meal as MealOf } from "./plan";
import { SPRING } from "@/lib/tone";
import { cn } from "@/lib/utils";
import { Button } from "@/ui/button";
import { Chip } from "@/ui/chips";
import { sceneByName } from "@/ui/lazy-scene";
import { Num } from "@/ui/num";
import { SceneSlot } from "@/ui/scene-slot";
import { Slider } from "@/ui/slider";
import { Loading } from "@/ui/states";

const Scene = sceneByName<{ items: MealOf["items"]; slot: Slot }>("Meal");
export type Body = { cm: number; kg: number; ckd: boolean };
type Props = { body: Body; onBody: (b: Body) => void; kcal?: number; day: readonly MealOf[]; slot: Slot; onSlot: (s: Slot) => void; onTurn: (s: Slot) => void };

/** Bên trái là cơ thể bạn, bên phải là mâm cơm đúng món của bữa đang chọn. */
export function Hero({ body, onBody, kcal, day, slot, onSlot, onTurn }: Props) {
  const meal = day.find((m) => m.slot === slot) ?? day[0];
  return (
    <section className="band z-10" data-fill="soft" data-paint="honey" data-shot="nutrition">
      <div className="wrap grid gap-x-12 gap-y-8 pt-8 md:pt-12 lg:grid-cols-12">
        <div className="relative z-10 lg:col-span-5 lg:pb-16">
          <h1 className="enter-text text-3xl">Hôm nay ăn gì</h1>
          <p className="enter-text mt-4 text-lg text-balance text-ink-2 [--i:1]">Mâm cơm vừa với chiều cao và cân nặng của bạn.</p>
          <div className="enter-text mt-8 max-w-[27rem] space-y-3 [--i:2]">
            <div><p className="flex items-baseline justify-between font-semibold">Chiều cao<Num value={body.cm} unit="cm" className="font-display text-xl font-bold" /></p><Slider label="Chiều cao" min={130} max={200} value={[body.cm]} valueText={`${body.cm} cm`} onValueChange={([v]) => { if (v) onBody({ ...body, cm: v }); }} /></div>
            <div><p className="flex items-baseline justify-between font-semibold">Cân nặng<Num value={body.kg} unit="kg" className="font-display text-xl font-bold" /></p><Slider label="Cân nặng" min={35} max={130} value={[body.kg]} valueText={`${body.kg} kg`} onValueChange={([v]) => { if (v) onBody({ ...body, kg: v }); }} /></div>
            <Chip on={body.ckd} onChange={(ckd) => onBody({ ...body, ckd })}>Có bệnh thận mạn</Chip>
          </div>
          {kcal ? <p className="enter-text mt-7 text-lg [--i:3]">Mỗi ngày bạn cần khoảng <Num value={kcal} unit="kcal" className="font-display text-xl font-bold" unitClassName="text-lg" /></p> : null}
        </div>
        <div className="relative min-w-0 lg:col-span-7">
          <div className="enter-text relative z-10 flex flex-wrap items-center justify-between gap-3 [--i:2]">
            <div role="group" aria-label="Bữa" className="flex gap-6">
              {day.map((m) => {
                const on = m.slot === meal?.slot;
                return <button key={m.slot} type="button" aria-pressed={on} onClick={() => onSlot(m.slot)} className={cn("relative h-12 text-lg font-semibold transition-colors", on ? "text-deep" : "text-ink-2 hover:text-ink")}>{m.label.replace("Bữa ", "").replace(/^./, (c) => c.toUpperCase())}{on ? <motion.span layoutId="meal-line" transition={SPRING} className="absolute inset-x-0 bottom-0 h-1 rounded-full bg-deep" /> : null}</button>;
              })}
            </div>
            {meal ? <Button onClick={() => onTurn(meal.slot)}><RefreshCw />Đổi món bữa này</Button> : null}
          </div>
          <div className="enter-figure relative mb-[calc(var(--hang)*-1)] h-[21rem] sm:h-[28rem] lg:bleed-r lg:h-[34rem]">
            {meal ? <SceneSlot label={`${meal.label}: ${meal.items.map((d) => d.name).join(", ")}`} fallback={<Names meal={meal} />}>{Scene ? <Scene items={meal.items} slot={meal.slot} /> : <Names meal={meal} />}</SceneSlot> : <Loading label="Đang dọn mâm" className="h-full" />}
          </div>
        </div>
      </div>
    </section>
  );
}

/** Tên món cỡ lớn, dùng khi máy không dựng được mâm cơm 3D. */
const Names = ({ meal }: { meal: MealOf }) => (
  <ul className="flex h-full flex-col justify-center pb-16">
    <AnimatePresence mode="popLayout" initial={false}>
      {meal.items.map((d) => <motion.li key={d.code} layout transition={SPRING} initial={{ opacity: 0, x: 40 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0 }} className="font-display text-2xl leading-tight font-bold tracking-tight">{d.name}</motion.li>)}
    </AnimatePresence>
  </ul>
);
