import type { ReactNode } from "react";

/** Khung số liệu hiện khi rê chuột, dùng chung cho mọi biểu đồ. */
export const Tip = ({ title, rows }: { title?: ReactNode; rows: readonly { label?: string; value: ReactNode; color?: string }[] }) => (
  <div className="pointer-events-none rounded-lg bg-ink px-3.5 py-2.5 text-sm text-paper">
    {title ? <p className="opacity-80">{title}</p> : null}
    {rows.map((r, i) => (
      <p key={r.label ?? i} className="flex items-center gap-2 whitespace-nowrap">
        {r.color ? <span aria-hidden className="size-3 rounded-full" style={{ background: r.color }} /> : null}<b className="font-semibold tabular-nums">{r.value}</b>{r.label}
      </p>
    ))}
  </div>
);
