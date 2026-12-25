import { Search } from "lucide-react";
import { useId, useState } from "react";
import type { Drug, Product } from "@/api/types";
import { looseFilter } from "@/lib/match";
import { cn } from "@/lib/utils";
import { Input } from "@/ui/input";
import { brand, type Pick, sameSubstance } from "./drugs";

type Hit = Pick & { key: string; label: string; hint: string };

/** Ô tìm lớn: gõ hoạt chất hoặc tên trên vỉ thuốc, không cần dấu; mũi tên và Enter để chọn. */
export function Finder({ drugs, products, onPick }: { drugs: readonly Drug[]; products: readonly Product[]; onPick: (p: Pick) => void }) {
  const [q, setQ] = useState("");
  const [open, setOpen] = useState(false);
  const [at, setAt] = useState(0);
  const id = useId();
  const all: Hit[] = [
    ...drugs.flatMap((d) => d.ingredients.map((s) => ({ key: d.drug_id + s, drug: d.drug_id, substance: s, label: s, hint: d.drug_class === s ? d.name : d.drug_class }))),
    ...products.flatMap((p) => {
      const d = drugs.find((x) => x.drug_id === p.drug_id), s = d?.ingredients.find((x) => sameSubstance(p, x) && !/^insulin$/i.test(x)) ?? d?.ingredients[0];
      return d && s ? [{ key: p.id, drug: d.drug_id, substance: s, label: brand(p.name), hint: `Hoạt chất ${s}` }] : [];
    }),
  ];
  const hits = q.trim() ? all.map((h) => ({ h, score: looseFilter(`${h.label} ${h.hint}`, q) })).filter((x) => x.score > 0).sort((a, b) => b.score - a.score).slice(0, 7).map((x) => x.h) : [];
  const choose = (h: Hit) => { onPick({ drug: h.drug, substance: h.substance }); setQ(""); setOpen(false); };
  const show = open && q.trim() !== "";
  return (
    <div className="relative max-w-[30rem]" onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget)) setOpen(false); }}>
      <Search className="pointer-events-none absolute top-5 left-5 size-6 text-deep" aria-hidden />
      <Input value={q} role="combobox" aria-expanded={show} aria-controls={id} aria-autocomplete="list" aria-activedescendant={show && hits[at] ? `${id}-${at}` : undefined} aria-label="Tìm hoạt chất hoặc tên thuốc" placeholder="Metformin, Glucophage, Forxiga"
        onFocus={() => setOpen(true)} onChange={(e) => { setQ(e.target.value); setAt(0); setOpen(true); }} className="h-16 border-transparent bg-paper pl-14 text-lg"
        onKeyDown={(e) => {
          if (e.key === "ArrowDown") { e.preventDefault(); setAt((i) => Math.min(hits.length - 1, i + 1)); }
          if (e.key === "ArrowUp") { e.preventDefault(); setAt((i) => Math.max(0, i - 1)); }
          if (e.key === "Enter" && hits[at]) { e.preventDefault(); choose(hits[at]); }
          if (e.key === "Escape") setOpen(false);
        }} />
      {show ? (
        <ul id={id} role="listbox" aria-label="Kết quả" className="absolute inset-x-0 top-[4.5rem] z-30 rounded-lg bg-raised p-1.5 shadow-xl shadow-ink/15">
          {hits.length ? hits.map((h, i) => (
            <li key={h.key} id={`${id}-${i}`} role="option" aria-selected={i === at} onPointerEnter={() => setAt(i)} onPointerDown={(e) => { e.preventDefault(); choose(h); }} className={cn("cursor-pointer rounded-[6px] px-4 py-2.5", i === at && "bg-soft")}>
              <span className="block font-semibold">{h.label}</span><span className="block text-sm text-ink-2">{h.hint}</span>
            </li>
          )) : <li className="px-4 py-3 text-ink-2">Chưa có thuốc nào tên như vậy trong danh mục.</li>}
        </ul>
      ) : null}
    </div>
  );
}
