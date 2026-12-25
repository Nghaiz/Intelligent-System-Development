import { motion } from "motion/react";
import { Tabs as T } from "radix-ui";
import { useId, type ReactNode } from "react";
import { SPRING } from "@/lib/tone";
import { cn } from "@/lib/utils";

/** Đổi nội dung trong cùng một chỗ. `items[].content` chỉ dựng khi được chọn. */
export function Tabs<V extends string>({ label, value, onChange, items, className }: { label: string; value: V; onChange: (v: V) => void; items: readonly { value: V; label: ReactNode; content: ReactNode }[]; className?: string }) {
  const id = useId();
  return (
    <T.Root value={value} onValueChange={(v) => { const hit = items.find((i) => i.value === v); if (hit) onChange(hit.value); }} className={className}>
      <T.List aria-label={label} className="-mx-1 flex gap-6 overflow-x-auto border-b px-1 [scrollbar-width:none]">
        {items.map((i) => (
          <T.Trigger key={i.value} value={i.value} className={cn("relative h-12 shrink-0 text-lg font-semibold whitespace-nowrap transition-colors focus-visible:-outline-offset-3", value === i.value ? "text-deep" : "text-ink-2 hover:text-ink")}>
            {i.label}{value === i.value ? <motion.span layoutId={id} transition={SPRING} className="absolute inset-x-0 bottom-0 h-1 rounded-full bg-deep" /> : null}
          </T.Trigger>
        ))}
      </T.List>
      {items.map((i) => <T.Content key={i.value} value={i.value} className="pt-6 data-[state=active]:animate-in data-[state=active]:fade-in-0 data-[state=active]:duration-200">{i.content}</T.Content>)}
    </T.Root>
  );
}
