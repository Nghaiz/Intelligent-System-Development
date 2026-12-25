import { useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { useGlucose } from "@/lib/use-glucose";
import { Band } from "@/ui/band";
import { Button } from "@/ui/button";
import { addReading, book, LOW, removeReading, sampleBook, type SlotId } from "./book";
import { Entry } from "./entry";
import { Habits } from "./habits";
import { LowGuide } from "./low-guide";
import { Log } from "./log";
import { inDays } from "./stats";
import { Tape } from "./tape";
import { type Days, Trends } from "./trends";

export default function DiaryPage() {
  const g = useGlucose();
  const mine = book.use();
  const sample = useMemo(() => sampleBook(), []);
  const [value, setValue] = useState(118);
  const [days, setDays] = useState<Days>("14");
  const [low, setLow] = useState<number | null>(null);
  const [open, setOpen] = useState(false);
  const top = useRef<HTMLElement>(null);
  const all = mine ?? sample;
  const list = useMemo(() => inDays(all, Number(days)), [all, days]);

  const save = (r: { at: string; mg: number; slot: SlotId }) => {
    const row = addReading(r);
    if (r.mg < LOW) { setLow(r.mg); setOpen(true); }
    else toast(`Đã ghi ${g.withUnit(r.mg)}`, { action: { label: "Bỏ", onClick: () => removeReading(row.id) } });
  };
  return (
    <>
      <section ref={top} className="band z-10 flow-root" data-fill="soft" data-paint="coral" data-shot="diary">
        <div className="wrap relative z-10 grid gap-x-16 gap-y-6 pt-8 md:pt-12 lg:grid-cols-12">
          <div className="lg:col-span-5">
            <h1 className="enter-text text-3xl">Sổ đường huyết</h1>
            <p className="enter-text mt-3 text-lg text-balance text-ink-2 [--i:1]">Bấm lên thước đúng số vừa đo, rồi bấm Ghi.</p>
            {mine ? null : (
              <div className="enter-text mt-5 [--i:2]">
                <p className="font-semibold">Đang xem dữ liệu mẫu của một người khác.</p>
                <Button variant="link" onClick={() => book.set([])}>Mở sổ trống của tôi</Button>
              </div>
            )}
            {low !== null && !open ? <Button variant="destructive" className="mt-5" onClick={() => setOpen(true)}>Xem lại cách xử trí hạ đường huyết</Button> : null}
          </div>
          <div className="enter-text [--i:2] lg:col-span-7"><Entry value={value} onChange={setValue} onSave={save} /></div>
        </div>
        <div className="enter-figure relative mt-2 mb-[-4.5rem]"><Tape list={list} value={value} onChange={setValue} /></div>
      </section>
      <Band under="clear" className="pt-36! md:pt-44!"><Trends list={list} days={days} onDays={setDays} sample={!mine} /></Band>
      <Habits list={list} />
      <Log list={all} sample={!mine} />
      <LowGuide mg={low ?? LOW} open={open} onOpenChange={setOpen} onRemeasure={() => { setOpen(false); setLow(null); top.current?.scrollIntoView({ behavior: "smooth" }); }} />
    </>
  );
}
