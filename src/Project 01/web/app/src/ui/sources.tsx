import { BookOpenText, ExternalLink } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";
import { Popover, PopoverContent, PopoverTrigger } from "./popover";

export type Source = { n?: number; title: string; url?: string | null; quote?: string | null };

function Entry({ s }: { s: Source }) {
  return (
    <div className="text-sm">
      <p className="font-semibold">{s.n ? `${s.n}. ` : ""}{s.url ? <a href={s.url} target="_blank" rel="noreferrer" className="underline decoration-deep/40 decoration-2 underline-offset-4 hover:decoration-deep">{s.title}<ExternalLink aria-label="mở trang ngoài" className="ml-1 inline size-3.5" /></a> : s.title}</p>
      {s.quote ? <p className="mt-1 line-clamp-4 text-ink-2">{s.quote}</p> : null}
    </div>
  );
}

/** Nút nhỏ hiện nguồn khi bấm. Đặt cuối câu hoặc cuối hàng. */
export function SourceDot({ sources, label = "Nguồn" }: { sources: readonly Source[]; label?: string }) {
  if (!sources.length) return null;
  return (
    <Popover>
      <PopoverTrigger aria-label={`${label}: ${sources.map((s) => s.title).join(", ")}`} className="mx-1 inline-grid h-7 min-w-7 place-items-center rounded-full bg-deep/12 px-1.5 align-middle text-sm font-semibold text-deep transition-colors hover:bg-strong hover:text-on-strong">
        {sources.length === 1 && sources[0]?.n ? sources[0].n : <BookOpenText className="size-4" aria-hidden />}
      </PopoverTrigger>
      <PopoverContent className="w-80 space-y-4">{sources.map((s) => <Entry key={`${s.n ?? ""}${s.title}`} s={s} />)}</PopoverContent>
    </Popover>
  );
}

/** Một đoạn có nguồn ở lề phải trên màn hình rộng; màn hẹp thì gom vào nút bấm cuối đoạn. */
export function Cited({ sources, children, className }: { sources: readonly Source[]; children: ReactNode; className?: string }) {
  return (
    <div className={cn("grid gap-x-12 xl:grid-cols-[minmax(0,1fr)_16rem]", className)}>
      <div className="min-w-0">{children}<span className="xl:hidden"><SourceDot sources={sources} /></span></div>
      {sources.length ? <aside aria-label="Nguồn" className="space-y-3 border-t-2 border-strong pt-2 max-xl:hidden">{sources.map((s) => <Entry key={`${s.n ?? ""}${s.title}`} s={s} />)}</aside> : null}
    </div>
  );
}
