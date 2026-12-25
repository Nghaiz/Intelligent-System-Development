import { Check, Clock, Minus, Plus } from "lucide-react";
import { useEffect, useState } from "react";
import { dateTime, num } from "@/lib/format";
import { useGlucose } from "@/lib/use-glucose";
import { Button } from "@/ui/button";
import { Input } from "@/ui/input";
import { Label } from "@/ui/label";
import { Popover, PopoverContent, PopoverTrigger } from "@/ui/popover";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/ui/select";
import { SLOTS, slotAt, type SlotId } from "./book";

const local = (d: Date) => new Date(d.getTime() - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 16);

/** Ô ghi: số đang chọn trên thước, giờ đo và lúc đo đã điền sẵn, thường chỉ còn bấm Ghi. */
export function Entry({ value, onChange, onSave }: { value: number; onChange: (mg: number) => void; onSave: (r: { at: string; mg: number; slot: SlotId }) => void }) {
  const g = useGlucose();
  const [text, setText] = useState("");
  const [typing, setTyping] = useState(false);
  const [when, setWhen] = useState<string | null>(null);
  const [slot, setSlot] = useState<SlotId | null>(null);
  const shown = g.format(value);
  useEffect(() => { if (!typing) setText(shown); }, [shown, typing]);
  const type = (s: string) => { setText(s); const mg = Math.round(g.toMg(Number(s.replace(",", ".")))); if (s && mg >= 20 && mg <= 600) onChange(mg); };
  const nudge = (d: number) => onChange(Math.min(600, Math.max(20, value + d)));
  const date = when ? new Date(when) : new Date();
  const auto = slot ?? slotAt(date);
  const save = () => { onSave({ at: date.toISOString(), mg: value, slot: auto }); setWhen(null); setSlot(null); setTyping(false); };
  return (
    <form onSubmit={(e) => { e.preventDefault(); save(); }} className="w-full">
      <div className="flex items-center gap-3">
        <Button type="button" variant="secondary" size="icon-lg" className="bg-paper" aria-label="Giảm 1" onClick={() => nudge(-1)}><Minus /></Button>
        <label className="flex items-baseline">
          <span className="sr-only">Số đo ({g.label})</span>
          <input value={text} inputMode="decimal" autoComplete="off" onFocus={(e) => { setTyping(true); e.target.select(); }} onBlur={() => setTyping(false)} onChange={(e) => type(e.target.value)}
            className="w-[2.1em] rounded-lg bg-transparent text-center font-display text-4xl font-bold tracking-tight tabular-nums transition-colors hover:bg-paper/50" />
          <span className="text-lg text-ink-2">{g.label}</span>
        </label>
        <Button type="button" variant="secondary" size="icon-lg" className="bg-paper" aria-label="Tăng 1" onClick={() => nudge(1)}><Plus /></Button>
      </div>
      <div className="mt-4 flex flex-wrap gap-3">
        <Select value={auto} onValueChange={(v) => { const hit = SLOTS.find((s) => s.id === v); if (hit) setSlot(hit.id); }}>
          <SelectTrigger aria-label="Lúc đo" className="h-14! w-52 grow border-transparent bg-paper! font-semibold sm:grow-0"><SelectValue /></SelectTrigger>
          <SelectContent>{SLOTS.map((s) => <SelectItem key={s.id} value={s.id}>{s.label}</SelectItem>)}</SelectContent>
        </Select>
        <Popover>
          <PopoverTrigger className="flex h-14 grow items-center gap-2 rounded-lg bg-paper px-4 font-semibold transition-colors hover:bg-paper/70 sm:grow-0"><Clock className="size-5 text-deep" aria-hidden />{when ? dateTime(date.toISOString()) : "Vừa xong"}</PopoverTrigger>
          <PopoverContent className="w-72"><Label htmlFor="when" className="mb-2">Đo lúc nào</Label><Input id="when" type="datetime-local" value={when ?? local(date)} max={local(new Date())} onChange={(e) => setWhen(e.target.value || null)} /></PopoverContent>
        </Popover>
        <Button type="submit" size="lg" className="max-sm:w-full"><Check />Ghi {num(g.fromMg(value), g.digits)}</Button>
      </div>
    </form>
  );
}
