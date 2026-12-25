import { Table2 } from "lucide-react";
import { useState, type ReactNode } from "react";
import { cn } from "@/lib/utils";

export type Key = { label: string; color: string };
type Props = { title: string; note?: ReactNode; keys?: readonly Key[]; /** Bảng số của chính biểu đồ này, mở khi cần. */ table?: ReactNode; aside?: ReactNode; children: ReactNode; className?: string; shot?: string };

/** Khung chung của mọi biểu đồ: tên, chú giải, hình, bảng số. */
export function Figure({ title, note, keys, table, aside, children, className, shot }: Props) {
  const [open, setOpen] = useState(false);
  return (
    <figure className={cn("min-w-0", className)} data-shot={shot} data-mute>
      <figcaption className="mb-4 flex flex-wrap items-start justify-between gap-x-6 gap-y-2">
        <div><h3 className="text-xl">{title}</h3>{note ? <p className="mt-1 max-w-[60ch] text-ink-2">{note}</p> : null}</div>
        <div className="flex items-center gap-2">{aside}
          {table ? <button type="button" aria-expanded={open} onClick={() => setOpen(!open)} className="inline-flex h-10 items-center gap-2 rounded-lg px-3 font-semibold text-deep max-sm:-ml-3 transition-colors hover:bg-deep/8"><Table2 aria-hidden className="size-5" />{open ? "Xem hình" : "Xem bảng"}</button> : null}
        </div>
      </figcaption>
      {keys && keys.length > 1 ? <ul className="mb-3 flex flex-wrap gap-x-5 gap-y-1">{keys.map((k) => <li key={k.label} className="flex items-center gap-2"><span aria-hidden className="size-3.5 rounded-full" style={{ background: k.color }} />{k.label}</li>)}</ul> : null}
      {open && table ? table : children}
    </figure>
  );
}
