import { House, Pill, Share2, UserRound, Utensils, type LucideIcon } from "lucide-react";
import { useDeferredValue, useEffect, useState } from "react";
import { useNavigate } from "react-router";
import { useDemoCases, useDrugs, useFoods, useSuggest } from "@/api/hooks";
import { looseFilter } from "@/lib/match";
import type { Tone } from "@/lib/tone";
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/ui/command";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/ui/dialog";
import { preload } from "./pages";
import { setPalette, usePalette } from "./palette-state";
import { SECTIONS } from "./sections";

function Row({ value, icon: Icon, tone, label, hint, onPick, force }: { value: string; icon: LucideIcon; tone: Tone; label: string; hint?: string | null; onPick: () => void; force?: boolean }) {
  return (
    <CommandItem value={value} onSelect={onPick} forceMount={force} data-tone={tone} className="cursor-pointer gap-3.5">
      <span className="grid size-9 shrink-0 place-items-center rounded-full bg-strong"><Icon className="size-[18px]! text-on-strong!" aria-hidden /></span>
      <span className="min-w-0 truncate font-semibold">{label}</span>
      {hint ? <span className="ml-auto max-w-[45%] shrink-0 truncate text-sm text-ink-2 max-sm:hidden">{hint}</span> : null}
    </CommandItem>
  );
}

/** Dữ liệu chỉ tải khi ô tìm đã mở. */
function Body({ go }: { go: (to: string) => void }) {
  const [q, setQ] = useState("");
  const late = useDeferredValue(q);
  const cases = useDemoCases();
  const foods = useFoods();
  const drugs = useDrugs();
  const ideas = useSuggest(late);
  const typed = q.trim().length > 0;
  return (
    <Command filter={looseFilter} loop>
      <CommandInput value={q} onValueChange={setQ} placeholder="Tìm món, thuốc, trang..." />
      <CommandList className="p-2">
        <CommandEmpty>Chưa thấy "{q}". Thử một từ ngắn hơn, có dấu hay không dấu đều được.</CommandEmpty>
        <CommandGroup heading="Trang">
          <Row value="Trang chủ" icon={House} tone="sky" label="Trang chủ" onPick={() => go("/")} />
          {SECTIONS.map((s) => <Row key={s.to} value={`${s.label} ${s.hint}`} icon={s.icon} tone={s.tone} label={s.label} hint={s.hint} onPick={() => go(s.to)} />)}
        </CommandGroup>
        {cases.data?.length ? <CommandGroup heading="Ca mẫu">
          {cases.data.map((c) => <Row key={c.id} value={`${c.title} ${c.subtitle}`} icon={UserRound} tone="sky" label={c.title} hint={c.subtitle} onPick={() => go(`/analyze?case=${c.id}`)} />)}
        </CommandGroup> : null}
        {typed && foods.data?.swaps.length ? <CommandGroup heading="Món ăn">
          {foods.data.swaps.map((f) => <Row key={f.food} value={`món ${f.food}`} icon={Utensils} tone="honey" label={f.food} hint={f.swap ? `đổi sang ${f.swap}` : null} onPick={() => go(`/nutrition?food=${encodeURIComponent(f.food)}`)} />)}
        </CommandGroup> : null}
        {typed && drugs.data?.length ? <CommandGroup heading="Thuốc">
          {drugs.data.map((d) => <Row key={d.drug_id} value={`thuốc ${d.name} ${d.drug_class}`} icon={Pill} tone="mint" label={d.name} hint={d.drug_class} onPick={() => go(`/pharmacy?drug=${encodeURIComponent(d.drug_id)}`)} />)}
        </CommandGroup> : null}
        {typed && ideas.data?.length ? <CommandGroup heading="Khái niệm trong đồ thị" forceMount>
          {ideas.data.slice(0, 6).map((n) => <Row key={n.id} force value={`kn ${n.id}`} icon={Share2} tone="leaf" label={n.name} hint={n.label} onPick={() => go(`/graph?id=${encodeURIComponent(n.id)}`)} />)}
        </CommandGroup> : null}
      </CommandList>
    </Command>
  );
}

export function Palette() {
  const open = usePalette();
  const navigate = useNavigate();
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") { e.preventDefault(); setPalette(!open); }
    };
    addEventListener("keydown", onKey);
    return () => removeEventListener("keydown", onKey);
  }, [open]);
  const go = (to: string) => { setPalette(false); preload(to); void navigate(to); };
  return (
    <Dialog open={open} onOpenChange={setPalette}>
      <DialogContent showCloseButton={false} className="top-[12vh] translate-y-0 gap-0 overflow-hidden p-0 sm:max-w-2xl">
        <DialogTitle className="sr-only">Tìm nhanh</DialogTitle>
        <DialogDescription className="sr-only">Gõ tên trang, ca mẫu, món ăn, thuốc hoặc khái niệm rồi nhấn Enter</DialogDescription>
        <Body go={go} />
      </DialogContent>
    </Dialog>
  );
}
