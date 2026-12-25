import { Download, Printer, Trash2 } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import { SPRING } from "@/lib/tone";
import { useGlucose } from "@/lib/use-glucose";
import { Band, Heading } from "@/ui/band";
import { Button } from "@/ui/button";
import { levelOf, type Reading, removeReading, restore, slotLabel } from "./book";
import { downloadCsv } from "./stats";

const dayName = new Intl.DateTimeFormat("vi-VN", { weekday: "long", day: "numeric", month: "numeric" });
const clock = new Intl.DateTimeFormat("vi-VN", { hour: "2-digit", minute: "2-digit" });
const STEP = 5;

/** Từng ngày một hàng, các lần đo nằm theo thứ tự giờ. */
export function Log({ list, sample }: { list: readonly Reading[]; sample: boolean }) {
  const g = useGlucose();
  const [shown, setShown] = useState(STEP);
  const days = useMemo(() => {
    const by = new Map<string, Reading[]>();
    for (const r of [...list].sort((a, b) => a.at.localeCompare(b.at))) { const k = new Date(r.at).toDateString(); by.set(k, [...(by.get(k) ?? []), r]); }
    return [...by.values()].reverse();
  }, [list]);
  if (!list.length) return null;
  const drop = (r: Reading) => { removeReading(r.id); toast(`Đã xóa ${g.withUnit(r.mg)}`, { action: { label: "Lấy lại", onClick: () => restore(r) } }); };
  return (
    <Band>
      <div className="wrap">
        <div className="flex flex-wrap items-end justify-between gap-6">
          <Heading title={sample ? "Các lần đo mẫu" : "Các lần đã ghi"}>{sample ? null : "Chỉ lưu trên máy này."}</Heading>
          <div className="no-print flex flex-wrap gap-3">
            <Button variant="secondary" onClick={() => downloadCsv([...list].sort((a, b) => a.at.localeCompare(b.at)), sample)}><Download />Tải tệp CSV</Button>
            <Button variant="secondary" onClick={() => { setShown(days.length); setTimeout(() => print(), 60); }}><Printer />In cho bác sĩ</Button>
          </div>
        </div>
        <ol className="mt-8 border-t">
          {days.slice(0, shown).map((day) => (
            <li key={day[0]?.id} className="grid gap-x-10 gap-y-2 border-b py-4 md:grid-cols-[11rem_minmax(0,1fr)]">
              <h3 className="pt-2 font-sans text-base font-semibold tracking-normal first-letter:uppercase">{dayName.format(new Date(day[0]?.at ?? 0))}</h3>
              <ul className="flex flex-wrap gap-x-8 gap-y-1 max-md:grid max-md:grid-cols-2 max-md:gap-x-3">
                <AnimatePresence initial={false}>
                  {day.map((r) => (
                    <motion.li key={r.id} layout transition={SPRING} exit={{ opacity: 0 }} data-level={levelOf(r.mg)} className="group flex items-center gap-2.5 py-1">
                      <span className="size-3.5 shrink-0 rounded-full bg-level" aria-hidden />
                      <span className="font-display text-lg font-bold tabular-nums">{g.format(r.mg)}</span>
                      <span className="text-sm leading-tight text-ink-2"><span className="block">{clock.format(new Date(r.at))}</span>{slotLabel(r.slot)}</span>
                      {sample ? null : <Button variant="ghost" size="icon-sm" aria-label={`Xóa lần đo ${g.withUnit(r.mg)}`} onClick={() => drop(r)} className="no-print text-ink-2"><Trash2 className="size-4.5" /></Button>}
                    </motion.li>
                  ))}
                </AnimatePresence>
              </ul>
            </li>
          ))}
        </ol>
        {shown < days.length ? <Button variant="outline" className="no-print mt-6" onClick={() => setShown((n) => n + 10)}>Xem thêm {Math.min(10, days.length - shown)} ngày</Button> : null}
      </div>
    </Band>
  );
}
