import { motion } from "motion/react";
import { pct } from "@/lib/format";
import { cn } from "@/lib/utils";

type Props = { rows: readonly { id: string; label: string; note?: string; values: readonly (number | null)[] }[]; columns: readonly string[]; label: string };

/** Lưới tỉ lệ đạt: đĩa đầy là đạt hết, khuyết bao nhiêu là hỏng bấy nhiêu. Chỗ khuyết tô đỏ nên lỗi hiếm vẫn thấy. */
export function DiscGrid({ rows, columns, label }: Props) {
  const cols = { gridTemplateColumns: `repeat(${columns.length}, minmax(0, 1fr))` };
  return (
    <div className="overflow-x-auto" tabIndex={0} role="region" aria-label={label}>
      <table className="w-full text-center max-sm:block">
        <thead className="max-sm:block"><tr className="max-sm:grid" style={cols}><td className="max-sm:hidden" />{columns.map((c) => <th key={c} scope="col" className="px-2 pb-4 align-bottom font-semibold max-sm:self-end max-sm:px-0.5 max-sm:pb-2 max-sm:text-sm max-sm:leading-tight">{c}</th>)}</tr></thead>
        <tbody className="max-sm:block">{rows.map((r, ri) => (
          <tr key={r.id} className="border-t max-sm:grid" style={cols}>
            <th scope="row" className="py-4 pr-4 text-left font-semibold max-sm:col-span-full max-sm:pb-0">{r.label}{r.note ? <span className="block text-sm font-normal text-ink-2">{r.note}</span> : null}</th>
            {r.values.map((v, i) => (
              <td key={i} className="py-4">
                {v === null ? <span className="text-ink-2">không có</span> : (
                  <span className="inline-flex flex-col items-center gap-1.5">
                    <svg viewBox="-32 -32 64 64" aria-hidden className="size-12 -rotate-90 sm:size-16">
                      <circle r={14} fill="none" stroke="#c43d2b" strokeWidth={v < 1 ? 28 : 0} />
                      <motion.circle r={14} fill="none" stroke="var(--strong)" strokeWidth={28} pathLength={1} initial={{ strokeDasharray: "1 1" }} whileInView={{ strokeDasharray: `${v} 1` }} viewport={{ once: true }} transition={{ duration: 0.8, delay: ri * 0.06 + i * 0.04, ease: [0.23, 1, 0.32, 1] }} />
                    </svg>
                    <span className={cn("tabular-nums", v < 1 && "font-semibold")}>{pct(v, 0)}</span>
                  </span>
                )}
              </td>
            ))}
          </tr>
        ))}</tbody>
      </table>
    </div>
  );
}
