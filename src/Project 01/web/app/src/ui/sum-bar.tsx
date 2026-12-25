import { motion } from "motion/react";
import { useState } from "react";
import { num } from "@/lib/format";
import { SPRING, type Tone } from "@/lib/tone";
import { cn } from "@/lib/utils";
import { Num } from "./num";

export type Part = { id: string; label: string; value: number; tone: Tone };

/** Thanh cộng dồn: các phần nối nhau thành tổng, đổi một phần thì cả thanh co giãn. Rê hoặc focus để làm nổi một phần. */
export function SumBar({ label, parts, unit, digits = 0, className }: { label: string; parts: readonly Part[]; unit: string; digits?: number; className?: string }) {
  const [hot, setHot] = useState<string | null>(null);
  const total = parts.reduce((s, p) => s + p.value, 0);
  return (
    <div className={cn("w-full", className)}>
      <div className="flex flex-wrap items-end justify-between gap-x-6">
        <p className="font-semibold">{label}</p>
        <Num value={total} digits={digits} unit={unit} className="font-display text-2xl font-bold" unitClassName="text-lg font-semibold" />
      </div>
      <div className="mt-3 flex h-14 gap-0.5" aria-hidden>
        {parts.filter((p) => p.value > 0).map((p) => (
          <motion.div key={p.id} layout transition={SPRING} data-tone={p.tone} style={{ flexGrow: p.value, flexBasis: 0 }} onPointerEnter={() => setHot(p.id)} onPointerLeave={() => setHot(null)}
            className={cn("min-w-1 bg-strong transition-opacity duration-150 first:rounded-l-lg last:rounded-r-lg", hot && hot !== p.id && "opacity-35")} />
        ))}
      </div>
      <ul className="mt-4 grid gap-x-8 sm:grid-cols-2">
        {parts.map((p) => (
          <li key={p.id} data-tone={p.tone} tabIndex={0} onPointerEnter={() => setHot(p.id)} onPointerLeave={() => setHot(null)} onFocus={() => setHot(p.id)} onBlur={() => setHot(null)}
            className={cn("flex items-baseline gap-3 py-1.5 transition-opacity duration-150", hot && hot !== p.id && "opacity-50")}>
            <span aria-hidden className="size-3.5 shrink-0 translate-y-0.5 rounded-full bg-strong" />
            <span className="min-w-0 flex-1">{p.label}</span>
            <span className="font-semibold whitespace-nowrap tabular-nums">{num(p.value, digits)} {unit}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
