import { Shuffle } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useDeferredValue, useMemo, useState } from "react";
import { useMenu } from "@/api/hooks";
import type { MenuOption } from "@/api/types";
import { num } from "@/lib/format";
import { SPRING, type Tone } from "@/lib/tone";
import { LinkButton } from "@/shell/link";
import { Band, Heading } from "@/ui/band";
import { Button } from "@/ui/button";
import { Num } from "@/ui/num";
import { Segmented } from "@/ui/segmented";
import { Slider } from "@/ui/slider";
import { Load } from "@/ui/states";

const SLOT: Record<MenuOption["meals"][number]["slot"], Tone> = { sang: "honey", trua: "coral", phu: "leaf", toi: "violet" };
const ORDER = ["sang", "trua", "phu", "toi"];

function Day({ option }: { option: MenuOption }) {
  const meals = [...option.meals].sort((a, b) => ORDER.indexOf(a.slot) - ORDER.indexOf(b.slot));
  return (
    <div className="flex flex-col gap-x-1 gap-y-8 lg:flex-row">
      {meals.map((m) => (
        <motion.section key={m.slot} layout transition={SPRING} data-tone={SLOT[m.slot]} style={{ flexGrow: Math.max(m.kcal, 260), flexBasis: 0 }} className="min-w-0">
          <div className="flex h-20 items-center justify-between gap-2 bg-strong px-4 text-on-strong"><h3 className="text-lg">{m.label}</h3><Num value={m.kcal} unit="kcal" className="font-semibold" /></div>
          <ul className="px-4 pt-4">
            <AnimatePresence mode="popLayout" initial={false}>
              {m.items.map((d) => (
                <motion.li key={d.code} layout transition={SPRING} initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, transition: { duration: 0.1 } }} className="py-1.5 text-lg leading-snug font-semibold">
                  {d.name}<span className="block text-base font-normal text-ink-2">{d.portion}</span>
                </motion.li>
              ))}
            </AnimatePresence>
          </ul>
        </motion.section>
      ))}
    </div>
  );
}

export function MenuBand() {
  const [cm, setCm] = useState(160);
  const [kg, setKg] = useState(58);
  const [style, setStyle] = useState<string | null>(null);
  const [turn, setTurn] = useState(0);
  const body = useMemo(() => ({ height_cm: cm, weight_kg: kg }), [cm, kg]);
  const query = useMenu(useDeferredValue(body));
  return (
    <Band tone="honey" fill="soft" className="lg:pt-40">
      <div className="wrap">
        <div className="grid gap-x-16 gap-y-8 lg:grid-cols-12">
          <Heading className="lg:col-span-6" title="Thực đơn một ngày, vừa với cơ thể bạn" />
          <div className="grid gap-x-10 gap-y-4 sm:grid-cols-2 lg:col-span-6">
            <div><p className="flex justify-between font-semibold">Chiều cao<Num value={cm} unit="cm" /></p><Slider label="Chiều cao" min={140} max={190} value={[cm]} valueText={`${cm} cm`} onValueChange={([v]) => { if (v) setCm(v); }} /></div>
            <div><p className="flex justify-between font-semibold">Cân nặng<Num value={kg} unit="kg" /></p><Slider label="Cân nặng" min={35} max={110} value={[kg]} valueText={`${kg} kg`} onValueChange={([v]) => { if (v) setKg(v); }} /></div>
          </div>
        </div>
        <Load query={query} label="Đang lên thực đơn">{(plan) => {
          const menu = plan.menus.find((m) => m.id === style) ?? plan.menus[0];
          const option = menu?.options[turn % Math.max(1, menu.options.length)];
          if (!menu || !option) return null;
          return (
            <>
              <div className="mt-10 mb-6 flex flex-wrap items-center gap-4">
                <Segmented label="Kiểu ăn" value={menu.id} onChange={(v) => { setStyle(v); setTurn(0); }} options={plan.menus.map((m) => ({ value: m.id, label: m.label }))} />
                <Button variant="outline" onClick={() => setTurn((t) => t + 1)}><Shuffle />Đổi phương án</Button>
                <p className="text-lg lg:ml-auto">Cả ngày <Num value={option.total.kcal} unit="kcal" className="font-bold" />, bạn cần {num(plan.kcal, 0)}</p>
              </div>
              <Day option={option} />
            </>
          );
        }}</Load>
        <LinkButton to="/nutrition" size="lg" className="mt-12">Lập thực đơn của tôi</LinkButton>
      </div>
    </Band>
  );
}
