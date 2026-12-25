import { RefreshCw } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import type { Menu } from "@/api/types";
import { num } from "@/lib/format";
import { SPRING } from "@/lib/tone";
import { Button } from "@/ui/button";
import { Num } from "@/ui/num";
import { Segmented } from "@/ui/segmented";
import { SourceDot } from "@/ui/sources";
import { type Meal, type Plan, SLOT_TONE, type Slot, totalOf } from "./plan";

const MACRO = [{ key: "carb", goal: "carb_pct", label: "Tinh bột", tone: "honey" }, { key: "protein", goal: "protein_pct", label: "Đạm", tone: "coral" }, { key: "fat", goal: "fat_pct", label: "Chất béo", tone: "leaf" }] as const;

/** Cả ngày: mỗi bữa một dải ngang, tên bữa bên trái, món bên phải, đổi riêng từng bữa. */
export function Day({ plan, menu, day, onStyle, onTurn }: { plan: Plan; menu: Menu; day: readonly Meal[]; onStyle: (id: string) => void; onTurn: (s: Slot) => void }) {
  const total = totalOf(day), gap = Math.round(total.kcal - plan.kcal);
  return (
    <div className="wrap">
      <div className="grid items-end gap-x-16 gap-y-6 lg:grid-cols-12">
        <div className="lg:col-span-6"><h2 className="text-2xl">Thực đơn cả ngày</h2><p className="mt-3 max-w-[34rem] text-lg text-ink-2">{menu.note}</p></div>
        <div className="lg:col-span-6 lg:text-right"><Segmented label="Kiểu ăn" value={menu.id} onChange={onStyle} options={plan.menus.map((m) => ({ value: m.id, label: m.label }))} /></div>
      </div>
      <ul className="mt-10">
        {day.map((m) => (
          <li key={m.slot} data-tone={SLOT_TONE[m.slot]} className="grid border-b border-paper bg-soft md:grid-cols-[13rem_minmax(0,1fr)_auto] md:items-stretch">
            <div className="flex items-baseline justify-between gap-3 bg-strong px-6 py-5 text-on-strong md:flex-col md:justify-center">
              <h3 className="text-xl">{m.label}</h3><Num value={m.kcal} unit="kcal" className="font-semibold" />
            </div>
            <ul className="flex flex-wrap items-center gap-x-9 gap-y-3 px-6 py-6">
              <AnimatePresence mode="popLayout" initial={false}>
                {m.items.map((d) => (
                  <motion.li key={d.code} layout transition={SPRING} initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, transition: { duration: 0.1 } }}>
                    <span className="block text-lg leading-snug font-semibold">{d.name}</span><span className="text-ink-2">{d.portion}, {num(d.kcal, 0)} kcal</span>
                  </motion.li>
                ))}
              </AnimatePresence>
            </ul>
            <div className="flex items-center px-6 max-md:pb-6"><Button variant="outline" onClick={() => onTurn(m.slot)} aria-label={`Đổi món ${m.label.toLowerCase()}`}><RefreshCw />Đổi món</Button></div>
          </li>
        ))}
      </ul>
      <div className="mt-10 grid items-start gap-x-16 gap-y-8 lg:grid-cols-12">
        <div className="lg:col-span-5">
          <p className="text-lg">Cả ngày <Num value={total.kcal} unit="kcal" className="font-display text-2xl font-bold" unitClassName="text-xl" /></p>
          <p className="mt-1 text-ink-2">{Math.abs(gap) < 20 ? "Vừa đúng mức bạn cần." : `${gap > 0 ? "Nhiều" : "Ít"} hơn mức bạn cần ${num(Math.abs(gap), 0)} kcal.`} {plan.kcal_basis}.{plan.menu_source ? <SourceDot sources={[{ title: plan.menu_source, url: plan.menu_url }]} /> : null}</p>
        </div>
        <dl className="space-y-4 lg:col-span-7">
          {MACRO.map((k) => {
            const now = total.pct[k.key], goal = plan.macros[k.goal];
            return (
              <div key={k.key} data-tone={k.tone} className="grid grid-cols-[6rem_minmax(0,1fr)_4rem] items-center gap-4">
                <dt className="font-semibold">{k.label}</dt>
                <dd className="relative h-6 bg-deep/8" title={`Mục tiêu ${goal} %`}><motion.span className="absolute inset-y-0 left-0 rounded-r-[4px] bg-strong" initial={false} animate={{ width: `${now}%` }} transition={SPRING} /><span className="absolute -inset-y-1 w-1 -translate-x-1/2 rounded-full bg-ink" style={{ left: `${goal}%` }} /></dd>
                <dd className="text-right"><Num value={now} unit="%" className="font-semibold" /></dd>
              </div>
            );
          })}
          <p className="text-ink-2">Phần năng lượng từ mỗi chất. Vạch đậm là mục tiêu.</p>
        </dl>
      </div>
    </div>
  );
}
