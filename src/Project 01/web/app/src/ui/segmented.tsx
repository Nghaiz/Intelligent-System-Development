import { motion } from "motion/react";
import { RadioGroup } from "radix-ui";
import { useId, type ReactNode } from "react";
import { SPRING } from "@/lib/tone";
import { cn } from "@/lib/utils";

export type Option<T extends string> = { value: T; label: ReactNode; disabled?: boolean };

/** Chọn một trong vài lựa chọn ngắn; ô chọn trượt sang chỗ mới. Quá năm lựa chọn thì dùng Select hoặc Combobox. */
export function Segmented<T extends string>({ label, value, onChange, options, size = "default", className }: { label: string; value: T | null; onChange: (v: T) => void; options: readonly Option<T>[]; size?: "sm" | "default"; className?: string }) {
  const id = useId();
  return (
    <RadioGroup.Root aria-label={label} value={value ?? ""} onValueChange={(v) => { const hit = options.find((o) => o.value === v); if (hit) onChange(hit.value); }}
      className={cn("inline-flex max-w-full flex-wrap gap-1 rounded-lg bg-deep/10 p-1", className)}>
      {options.map((o) => (
        <RadioGroup.Item key={o.value} value={o.value} disabled={o.disabled}
          className={cn("relative min-w-0 rounded-[6px] font-semibold text-ink transition-colors duration-150 hover:not-data-[state=checked]:bg-deep/10 disabled:opacity-45 data-[state=checked]:text-on-deep", size === "sm" ? "h-9 px-3 text-sm" : "h-11 px-4 text-base")}>
          {value === o.value ? <motion.span layoutId={id} transition={SPRING} className="absolute inset-0 rounded-[6px] bg-deep" /> : null}
          <span className="relative inline-flex items-center gap-2 [&_svg]:size-5">{o.label}</span>
        </RadioGroup.Item>
      ))}
    </RadioGroup.Root>
  );
}
