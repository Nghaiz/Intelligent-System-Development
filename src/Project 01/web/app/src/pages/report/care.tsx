import { Check, Dumbbell, Footprints, NotebookPen, Armchair, Ban, Wine, type LucideIcon } from "lucide-react";
import { z } from "zod";
import type { Analysis } from "@/api/types";
import { num } from "@/lib/format";
import { createStored } from "@/lib/stored";
import { cn } from "@/lib/utils";
import { LinkButton } from "@/shell/link";
import { Band, Heading } from "@/ui/band";
import { SourceDot } from "@/ui/sources";
import { cap } from "./facts";
import { FootCheck } from "./foot";
import { HypoGuide } from "./hypo";

export function Care({ r }: { r: Analysis }) {
  const l = r.lifestyle;
  if (!l) return null;
  const m = l.monitoring;
  return (
    <Band id="theo-doi" tone="coral" data-shot="case-care">
      <div className="wrap">
        {m?.needed ? <Week r={r} /> : <Heading title="Chưa cần tự đo hằng tuần">{m?.why} {m?.source ? <SourceDot sources={[{ title: m.source }]} /> : null}</Heading>}
        <Moves r={r} />
      </div>
      {l.hypo ? <HypoGuide hypo={l.hypo} /> : null}
      {l.foot_care.length ? <FootCheck care={l.foot_care} /> : null}
    </Band>
  );
}

const DAYS = ["T2", "T3", "T4", "T5", "T6", "T7", "CN"];
const ticks = createStored("dnx.week-ticks", z.object({ week: z.string(), done: z.array(z.string()) }), { week: "", done: [] });
const monday = () => { const d = new Date(); d.setDate(d.getDate() - ((d.getDay() + 6) % 7)); return d.toISOString().slice(0, 10); };

/** Rải số lần đo đều trong tuần, mỗi lần một thời điểm khác nhau. */
export function spread(times: number, slots: number) {
  const out: { day: number; slot: number }[] = [];
  if (!slots) return out;
  const perDay = times / 7;
  for (let i = 0; i < Math.min(times, 7 * slots); i += 1) out.push(perDay <= 1 ? { day: Math.floor((i * 7) / times), slot: i % slots } : { day: i % 7, slot: Math.floor(i / 7) });
  return out;
}

function Week({ r }: { r: Analysis }) {
  const m = r.lifestyle?.monitoring, week = monday(), saved = ticks.use(), today = (new Date().getDay() + 6) % 7;
  if (!m) return null;
  const done = saved.week === week ? saved.done : [], plan = spread(m.times_per_week, m.schedule.length);
  const flip = (key: string) => ticks.set({ week, done: done.includes(key) ? done.filter((x) => x !== key) : [...done, key] });
  return (
    <div className="grid gap-x-16 gap-y-10 lg:grid-cols-12">
      <div className="lg:col-span-4">
        <Heading title={`Đo ${num(m.times_per_week)} lần mỗi tuần`}>{m.why?.replace(/:.*$/, ".")} {m.source ? <SourceDot sources={[{ title: m.source }]} /> : null}</Heading>
        <ul className="mt-6 space-y-3">{m.targets.map((t) => <li key={t.when}><span className="block text-ink-2">{t.when}</span><span className="font-display text-xl font-bold">{t.range}</span></li>)}</ul>
        <LinkButton to="/diary" variant="outline" className="mt-7"><NotebookPen />Ghi vào sổ</LinkButton>
      </div>
      <div className="lg:col-span-8">
        <table className="w-full table-fixed text-center">
          <caption className="sr-only">Lịch tự đo trong tuần, bấm khi đã đo</caption>
          <thead><tr>{DAYS.map((d, i) => <th key={d} scope="col" className={cn("pb-3 font-semibold", i === today ? "text-deep" : "text-ink-2")}><span className={cn("inline-block rounded-lg px-2 py-0.5 sm:px-3", i === today && "bg-soft")}>{d}</span></th>)}</tr></thead>
          <tbody>{m.schedule.map((name, slot) => [
            <tr key={`${name}-h`}><th scope="colgroup" colSpan={7} className="border-t pt-4 text-left font-normal text-ink-2">{name}</th></tr>,
            <tr key={name}>{DAYS.map((d, day) => {
              const key = `${day}-${slot}`, on = plan.some((p) => p.day === day && p.slot === slot), ok = done.includes(key);
              return <td key={d} className="py-3">{on ? <button type="button" aria-pressed={ok} aria-label={`${name}, ${d}${ok ? ", đã đo" : ""}`} onClick={() => flip(key)} className={cn("mx-auto grid size-11 place-items-center rounded-full transition-[background-color,transform] duration-150 active:scale-90 sm:size-13", ok ? "bg-deep text-on-deep" : "bg-strong text-on-strong hover:scale-108")}>{ok ? <Check className="size-6" strokeWidth={3} aria-hidden /> : <Drop />}</button> : <span aria-hidden className="mx-auto block size-2.5 rounded-full bg-line" />}</td>;
            })}</tr>,
          ])}</tbody>
        </table>
        {m.extra ? <p className="mt-4 text-ink-2">{m.extra} Khoảng {num(m.strips_per_month)} que mỗi tháng.</p> : null}
      </div>
    </div>
  );
}
const Drop = () => <svg viewBox="0 0 24 24" className="size-6" aria-hidden><path d="M12 3c4 5 6 8 6 11a6 6 0 0 1-12 0c0-3 2-6 6-11z" fill="currentColor" /></svg>;

const ICON: Record<string, LucideIcon> = { "Đi bộ": Footprints, "Tập kháng lực": Dumbbell, "Bớt ngồi": Armchair, "Khi nào không tập": Ban, "Rượu bia": Wine };
function Moves({ r }: { r: Analysis }) {
  const l = r.lifestyle;
  if (!l) return null;
  return (
    <div className="mt-20 grid gap-x-16 gap-y-8 lg:grid-cols-12">
      <div className="lg:col-span-4"><h3 className="text-xl">Vận động</h3><p className="mt-3 font-display text-2xl font-bold tracking-tight">{l.fitt.time.split(",")[0]}</p><p className="mt-1 text-lg text-ink-2">{cap(l.fitt.frequency)}, mức {l.fitt.intensity}.</p></div>
      <ul className="grid gap-x-12 gap-y-7 sm:grid-cols-2 lg:col-span-8">{l.items.filter((i) => !/bàn chân/i.test(i.title)).map((i) => { const Icon = ICON[i.title] ?? Dumbbell; return <li key={i.title} className="flex gap-4"><span className="grid size-11 shrink-0 place-items-center rounded-full bg-soft text-deep"><Icon className="size-5.5" aria-hidden /></span><span><b className="block text-lg font-semibold">{i.title}</b>{i.text} <SourceDot sources={[{ title: i.source }]} /></span></li>; })}</ul>
    </div>
  );
}
