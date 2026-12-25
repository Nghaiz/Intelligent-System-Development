import { motion } from "motion/react";
import { useState } from "react";
import type { Tone } from "@/lib/tone";
import { cn } from "@/lib/utils";
import { useWidth } from "./use-width";

export type RankItem = { id: string; label: string; note?: string; tone: Tone };
export type RankColumn = { id: string; label: string; note?: string; items: readonly RankItem[] | null };

/** Nhiều cách xếp hạng đặt cạnh nhau; cùng một mục nối với nhau bằng dải, rê vào thì thấy nó đứng thứ mấy ở từng cách. */
export function RankFlow({ columns, label }: { columns: readonly RankColumn[]; label: string }) {
  const [ref, w] = useWidth(1200);
  const [hot, setHot] = useState<string | null>(null);
  const row = 92, top = 74, cw = w / columns.length, inner = Math.min(cw - 34, 210);
  const rows = Math.max(...columns.map((c) => c.items?.length ?? 0), 1);
  const at = (c: number, r: number) => ({ x: c * cw, y: top + r * row });
  return (
    <div ref={ref} role="group" aria-label={label} className="relative" style={{ height: top + rows * row }} onPointerLeave={() => setHot(null)}>
      <svg width={w} height={top + rows * row} aria-hidden className="absolute inset-0">
        {columns.slice(0, -1).flatMap((c, ci) => (c.items ?? []).flatMap((it, ri) => {
          const to = columns[ci + 1]?.items?.findIndex((x) => x.id === it.id) ?? -1;
          if (to < 0) return [];
          const a = at(ci, ri), b = at(ci + 1, to), x0 = a.x + inner + 4, x1 = b.x - 4, y0 = a.y + 22, y1 = b.y + 22, m = (x0 + x1) / 2;
          return [<motion.path key={`${c.id}-${it.id}`} data-tone={it.tone} d={`M${x0} ${y0}C${m} ${y0} ${m} ${y1} ${x1} ${y1}`} fill="none" stroke="var(--strong)" strokeLinecap="round" initial={{ pathLength: 0 }} animate={{ pathLength: 1, strokeWidth: hot === it.id ? 12 : 6, opacity: hot && hot !== it.id ? 0.2 : 1 }} transition={{ duration: 0.4 }} />];
        }))}
      </svg>
      {columns.map((c, ci) => (
        <div key={c.id}>
          <div className="absolute top-0" style={{ left: ci * cw, width: inner }}><p className="font-semibold">{c.label}</p><p className="text-sm text-ink-2">{c.items ? c.note : "Đang tìm"}</p></div>
          {(c.items ?? []).map((it, ri) => (
            <motion.div key={it.id} data-tone={it.tone} tabIndex={0} onFocus={() => setHot(it.id)} onBlur={() => setHot(null)} onPointerEnter={() => setHot(it.id)} initial={{ opacity: 0 }} animate={{ opacity: hot && hot !== it.id ? 0.4 : 1 }}
              className={cn("absolute flex h-20 items-start gap-2.5 rounded-lg")} style={{ left: ci * cw, top: top + ri * row, width: inner }}>
              <span className={cn("grid size-11 shrink-0 place-items-center rounded-full bg-strong font-display font-bold text-on-strong transition-transform duration-200", hot === it.id && "scale-112")}>{ri + 1}</span>
              <span className="min-w-0 pt-0.5"><span className="line-clamp-2 text-sm leading-snug font-semibold">{it.label}</span>{it.note ? <span className="block truncate text-sm text-ink-2">{it.note}</span> : null}</span>
            </motion.div>
          ))}
        </div>
      ))}
    </div>
  );
}
