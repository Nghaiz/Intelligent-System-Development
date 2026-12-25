import { useState } from "react";
import { num, pct } from "@/lib/format";
import { cn } from "@/lib/utils";

/** Ma trận nhầm lẫn: hàng là nhãn thật, cột là dự đoán. Màu theo tỉ lệ trong hàng nên lớp hiếm vẫn đọc được. */
export function Confusion({ matrix, labels, label }: { matrix: readonly (readonly number[])[]; labels: readonly string[]; label: string }) {
  const [hot, setHot] = useState<readonly [number, number] | null>(null);
  const cell = hot ? matrix[hot[0]]?.[hot[1]] : undefined;
  const sum = (r: readonly number[] | undefined) => (r ?? []).reduce((a, b) => a + b, 0) || 1;
  return (
    <div className="overflow-x-auto">
      <table aria-label={label} className="w-full min-w-[20rem] table-fixed border-separate border-spacing-0.5 text-center tabular-nums">
        <thead><tr><td />{labels.map((l, j) => <th key={l} scope="col" className={cn("px-1 pb-2 align-bottom text-sm font-semibold", hot?.[1] === j ? "text-ink" : "text-ink-2")}>{l}</th>)}</tr></thead>
        <tbody>{matrix.map((row, i) => (
          <tr key={labels[i]}>
            <th scope="row" className={cn("w-28 pr-3 text-right text-sm font-semibold", hot?.[0] === i ? "text-ink" : "text-ink-2")}>{labels[i]}</th>
            {row.map((v, j) => {
              const share = v / sum(row);
              return <td key={j} onPointerEnter={() => setHot([i, j])} onPointerLeave={() => setHot(null)} className={cn("h-16 text-lg font-semibold text-on-strong outline-ink transition-[outline-width]", hot?.[0] === i && hot[1] === j && "outline-3")} style={{ background: `color-mix(in oklab, var(--strong) ${Math.round(12 + share * 88)}%, #fff)` }}>{num(v, 0)}</td>;
            })}
          </tr>
        ))}</tbody>
      </table>
      <p className="mt-3 min-h-[1lh] text-ink-2">{hot && cell !== undefined ? `Thật là ${labels[hot[0]]}, đoán ${labels[hot[1]]}: ${num(cell, 0)} ca, ${pct(cell / sum(matrix[hot[0]]))} của hàng.` : "Hàng là nhãn thật, cột là dự đoán."}</p>
    </div>
  );
}
