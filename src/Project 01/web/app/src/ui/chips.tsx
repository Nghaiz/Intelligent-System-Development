import { Check } from "lucide-react";
import type { ReactNode } from "react";
import type { Tone } from "@/lib/tone";
import { cn } from "@/lib/utils";

/** Nhãn bấm được để bật tắt (triệu chứng, bệnh kèm, bộ lọc). */
export function Chip({ on, onChange, children, tone }: { on: boolean; onChange: (on: boolean) => void; children: ReactNode; tone?: Tone }) {
  return (
    <button type="button" aria-pressed={on} data-tone={tone} onClick={() => onChange(!on)}
      className={cn("inline-flex min-h-11 items-center gap-2 rounded-lg border-[1.5px] px-4 text-left font-semibold transition-[background-color,border-color,color,transform] duration-150 ease-out active:scale-[0.97]", on ? "border-strong bg-strong text-on-strong" : "border-deep/35 text-ink hover:border-deep hover:bg-deep/6")}>
      {on ? <Check aria-hidden className="size-4.5 shrink-0" /> : null}{children}
    </button>
  );
}

/** Nhãn chỉ để đọc. */
export const Tag = ({ children, tone, className }: { children: ReactNode; tone?: Tone; className?: string }) => (
  <span data-tone={tone} className={cn("inline-flex items-center gap-1.5 rounded-lg bg-strong px-2.5 py-1 text-sm font-semibold text-on-strong", className)}>{children}</span>
);
