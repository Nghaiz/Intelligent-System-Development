import { Shuffle } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useState } from "react";
import type { Analysis, MenuOption, Swap } from "@/api/types";
import { num } from "@/lib/format";
import { SPRING, type Tone } from "@/lib/tone";
import { cn } from "@/lib/utils";
import { LinkButton } from "@/shell/link";
import { Band, Heading } from "@/ui/band";
import { Button } from "@/ui/button";
import { NearScene, sceneByName } from "@/ui/lazy-scene";
import { Num } from "@/ui/num";
import { Segmented } from "@/ui/segmented";
import { SourceDot } from "@/ui/sources";

type Meal = MenuOption["meals"][number];
const MealScene = sceneByName<{ items: Meal["items"]; slot: Meal["slot"] }>("Meal");
const TONE: Record<Meal["slot"], Tone> = { sang: "honey", trua: "coral", phu: "leaf", toi: "violet" };
const ORDER: Meal["slot"][] = ["sang", "trua", "phu", "toi"];
const SALT = 2.54; // g muối trên mỗi g natri

export function Eating({ r }: { r: Analysis }) {
  const n = r.nutrition;
  const [style, setStyle] = useState<string | null>(null);
  const [turns, setTurns] = useState<Record<string, number>>({});
  const [slot, setSlot] = useState<Meal["slot"]>("trua");
  if (!n) return null;
  const menus = n.menus.filter((m) => m.options.length), menu = menus.find((m) => m.id === style) ?? menus[0];
  const at = menu ? (turns[menu.id] ?? 0) % menu.options.length : 0, option = menu?.options[at];
  const meals = option ? [...option.meals].sort((a, b) => ORDER.indexOf(a.slot) - ORDER.indexOf(b.slot)) : [];
  const now = meals.find((m) => m.slot === slot) ?? meals[0];
  return (
    <Band id="an-uong" tone="honey" fill="soft" data-shot="case-menu">
      <div className="wrap">
        <div className="flex flex-wrap items-end justify-between gap-x-10 gap-y-5">
          <Heading title={n.kcal ? `Một ngày ăn ${num(n.kcal, 0)} kcal` : "Cần chiều cao để lên thực đơn"}>{menu?.note ?? n.menu_why} {n.kcal_basis ? <SourceDot sources={[{ title: n.kcal_basis }, ...(n.menu_source ? [{ title: n.menu_source, url: n.menu_url }] : [])]} /> : null}</Heading>
          {menu ? <div className="flex flex-wrap gap-3">
            <Segmented label="Kiểu ăn" value={menu.id} onChange={setStyle} options={menus.map((m) => ({ value: m.id, label: m.label }))} />
            <Button variant="outline" className="h-13" onClick={() => setTurns((t) => ({ ...t, [menu.id]: at + 1 }))} disabled={menu.options.length < 2}><Shuffle />Đổi món, {num(at + 1)}/{num(menu.options.length)}</Button>
          </div> : null}
        </div>
        {option && now ? (
          <>
            {MealScene ? <NearScene label={`${now.label}: ${now.items.map((i) => i.name).join(", ")}`} className="no-print relative mt-4 h-80 lg:h-104"><MealScene items={now.items} slot={now.slot} /></NearScene> : null}
            <div className={cn("flex flex-col gap-1 lg:flex-row print:flex-row", MealScene ? "mt-2" : "mt-10")}>
              {meals.map((m) => (
                <motion.section key={m.slot} layout transition={SPRING} data-tone={TONE[m.slot]} style={{ flexGrow: Math.max(m.kcal, 280), flexBasis: 0 }} className="min-w-0">
                  <button type="button" aria-pressed={m === now} onClick={() => setSlot(m.slot)} className={cn("print-keep flex h-18 w-full items-center justify-between gap-2 px-4 transition-[background-color] duration-200 print:h-10 print:bg-strong print:text-on-strong", m === now ? "bg-solid text-white" : "bg-strong text-on-strong")}><span className="font-display text-lg font-bold">{m.label}</span><Num value={m.kcal} unit="kcal" className="font-semibold" /></button>
                  <ul className={cn("px-4 pt-4", m !== now && "max-lg:not-print:hidden")}><AnimatePresence mode="popLayout" initial={false}>{m.items.map((d) => (
                    <motion.li key={d.code} layout transition={SPRING} initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, transition: { duration: 0.1 } }} className="flex items-baseline justify-between gap-3 py-1.5">
                      <span className="leading-snug font-semibold">{d.name}<span className="block text-sm font-normal text-ink-2">{d.portion}</span></span><span className="text-sm text-ink-2 tabular-nums">{num(d.kcal, 0)}</span>
                    </motion.li>
                  ))}</AnimatePresence></ul>
                </motion.section>
              ))}
            </div>
            <Balance option={option} goal={n.macros ?? null} kcal={n.kcal ?? null} />
          </>
        ) : null}
        <Swaps swaps={n.swaps} mine={!!r.profile.foods?.length} />
        <ul className="mt-14 grid gap-x-14 gap-y-4 lg:grid-cols-2">{n.notes.map((x) => <li key={x.text} className="flex gap-4"><span aria-hidden className="mt-2.5 size-2.5 shrink-0 rounded-full bg-strong" /><span>{x.text} <SourceDot sources={[{ title: x.source }]} /></span></li>)}</ul>
        <LinkButton to="/nutrition" size="lg" className="mt-10">Tìm thêm món</LinkButton>
      </div>
    </Band>
  );
}

const PARTS = [["carb_pct", "Tinh bột", "honey"], ["protein_pct", "Đạm", "coral"], ["fat_pct", "Béo", "leaf"]] as const;
function Balance({ option, goal, kcal }: { option: MenuOption; goal: { carb_pct: number; protein_pct: number; fat_pct: number } | null; kcal: number | null }) {
  const t = option.total;
  return (
    <div className="mt-12 grid items-end gap-x-16 gap-y-8 lg:grid-cols-12">
      <p className="text-lg lg:col-span-4"><Num value={t.kcal} unit="kcal" className="font-display text-2xl font-bold" unitClassName="text-lg" /><span className="block">{kcal ? `${Math.abs(t.kcal - kcal) < 1 ? "đúng bằng" : `${t.kcal > kcal ? "hơn" : "kém"} ${num(Math.abs(t.kcal - kcal), 0)} so với`} mức cần. ` : ""}{t.sodium_mg ? `Khoảng ${num((t.sodium_mg * SALT) / 1000)} g muối.` : ""}</span></p>
      <div className="lg:col-span-8">
        <div className="flex h-12 gap-0.5" aria-hidden>{PARTS.map(([k, , tone]) => <motion.div key={k} layout transition={SPRING} data-tone={tone} style={{ flexGrow: t[k], flexBasis: 0 }} className="bg-strong first:rounded-l-lg last:rounded-r-lg" />)}</div>
        <ul className="mt-3 flex flex-wrap justify-between gap-x-8 gap-y-1">{PARTS.map(([k, label, tone]) => <li key={k} data-tone={tone} className="flex items-center gap-2"><span aria-hidden className="size-3.5 rounded-full bg-strong" />{label} <Num value={t[k]} unit="%" className="font-semibold" />{goal ? <span className="text-ink-2">nên {num(goal[k], 0)} %</span> : null}</li>)}</ul>
      </div>
    </div>
  );
}

const giTone = (gi: number): Tone => (gi >= 70 ? "coral" : gi > 55 ? "honey" : "leaf");
function Swaps({ swaps, mine }: { swaps: readonly Swap[]; mine: boolean }) {
  const [done, setDone] = useState<string[]>([]);
  if (!swaps.length) return null;
  return (
    <div className="mt-20">
      <h3 className="text-xl">{mine ? "Món bạn hay ăn" : "Đổi món làm đường lên nhanh"}</h3>
      <p className="mt-1 text-ink-2">Chỉ số GI càng thấp, đường huyết lên càng chậm. {swaps[0] ? <SourceDot sources={[{ title: swaps[0].source, url: swaps[0].url }]} /> : null}</p>
      <ul className="mt-6 grid gap-x-14 border-t lg:grid-cols-2">
        {swaps.map((s) => {
          const on = done.includes(s.food) && !!s.swap, gi = on ? s.swap_gi : s.gi;
          return (
            <li key={s.food} className="flex items-center gap-5 border-b py-5">
              <div className="min-w-0 flex-1" data-tone={gi ? giTone(gi) : undefined}>
                <p className="flex items-baseline justify-between gap-4"><AnimatePresence mode="popLayout" initial={false}><motion.span key={on ? "b" : "a"} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -10 }} transition={{ duration: 0.18 }} className="text-lg font-semibold">{on ? s.swap : s.food}</motion.span></AnimatePresence><span className="shrink-0 font-semibold">GI {gi ? <Num value={gi} /> : "chưa rõ"}</span></p>
                <span aria-hidden className="mt-2 block h-3 bg-deep/12"><motion.span className="block h-full origin-left bg-strong transition-colors duration-300" initial={false} animate={{ scaleX: (gi ?? 0) / 100 }} transition={SPRING} /></span>
              </div>
              {s.swap ? <Button variant={on ? "secondary" : "default"} size="sm" className="w-28" aria-pressed={on} onClick={() => setDone((d) => (on ? d.filter((x) => x !== s.food) : [...d, s.food]))}>{on ? "Trả lại" : "Đổi món"}</Button> : <span className="w-28 text-sm text-ink-2">Giữ, ăn vừa phần</span>}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
