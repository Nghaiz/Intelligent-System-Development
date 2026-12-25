import { ArrowDown, ArrowUp } from "lucide-react";
import { useState, type ReactNode } from "react";
import { num } from "@/lib/format";
import { cn } from "@/lib/utils";

export type Column<T> = { key: string; head: string; cell: (row: T) => ReactNode; /** Có thì bấm tiêu đề để sắp xếp. */ sort?: (row: T) => number | string; right?: boolean };

/** Bảng chỉ có vạch ngang, cuộn ngang trên máy nhỏ, cột đầu đứng yên. */
export function DataTable<T>({ rows, columns, caption, rowKey, className }: { rows: readonly T[]; columns: readonly Column<T>[]; caption: string; rowKey: (row: T, i: number) => string; className?: string }) {
  const [by, setBy] = useState<{ key: string; up: boolean } | null>(null);
  const pick = columns.find((c) => c.key === by?.key)?.sort;
  const list = pick ? [...rows].sort((a, b) => { const x = pick(a), y = pick(b); return (typeof x === "number" && typeof y === "number" ? x - y : String(x).localeCompare(String(y), "vi")) * (by?.up ? 1 : -1); }) : rows;
  return (
    <div className={cn("overflow-x-auto", className)} tabIndex={0} role="region" aria-label={caption}>
      <table className="w-full border-collapse text-left tabular-nums">
        <caption className="sr-only">{caption}</caption>
        <thead><tr className="border-b-2 border-ink">
          {columns.map((c, i) => (
            <th key={c.key} scope="col" aria-sort={by?.key === c.key ? (by.up ? "ascending" : "descending") : undefined} className={cn("py-3 pr-6 font-semibold whitespace-nowrap", c.right && "text-right", i === 0 && "sticky left-0 bg-(--paint,var(--paper))")}>
              {c.sort ? <button type="button" onClick={() => setBy({ key: c.key, up: by?.key === c.key ? !by.up : false })} className="inline-flex items-center gap-1 hover:text-deep">{c.head}{by?.key === c.key ? (by.up ? <ArrowUp className="size-4" /> : <ArrowDown className="size-4" />) : null}</button> : c.head}
            </th>
          ))}
        </tr></thead>
        <tbody>{list.map((r, ri) => (
          <tr key={rowKey(r, ri)} className="border-b transition-colors hover:bg-deep/6">
            {columns.map((c, i) => { const v = c.cell(r); return <td key={c.key} className={cn("py-3 pr-6", c.right && "text-right", i === 0 && "sticky left-0 bg-(--paint,var(--paper)) font-semibold")}>{typeof v === "number" ? num(v, 3) : v}</td>; })}
          </tr>
        ))}</tbody>
      </table>
    </div>
  );
}
