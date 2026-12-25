import { Check, ChevronsUpDown } from "lucide-react";
import { useState, type ReactNode } from "react";
import { looseFilter } from "@/lib/match";
import { cn } from "@/lib/utils";
import { Command, CommandEmpty, CommandInput, CommandItem, CommandList } from "./command";
import { fieldClass } from "./input";
import { Popover, PopoverContent, PopoverTrigger } from "./popover";

export type ComboOption = { value: string; label: string; hint?: string; keywords?: string };
type Props = {
  label: string; value: string | null; onChange: (v: string) => void; options: readonly ComboOption[]; placeholder?: string;
  /** Có thì tìm ở máy chủ: trang tự đổi `options` theo chữ đang gõ. */
  onSearch?: (q: string) => void; selected?: ReactNode; className?: string;
};

/** Chọn trong danh sách dài, gõ để tìm, không cần dấu. */
export function Combobox({ label, value, onChange, options, placeholder = "Chọn", onSearch, selected, className }: Props) {
  const [open, setOpen] = useState(false);
  const now = options.find((o) => o.value === value);
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger role="combobox" aria-label={label} aria-expanded={open} className={cn(fieldClass, "flex items-center justify-between gap-3 text-left", className)}>
        <span className={cn("truncate", !now && !selected && "text-ink-2")}>{selected ?? now?.label ?? placeholder}</span><ChevronsUpDown aria-hidden className="size-5 shrink-0 text-ink-2" />
      </PopoverTrigger>
      <PopoverContent align="start" className="w-(--radix-popover-trigger-width) min-w-72 p-0">
        <Command filter={looseFilter} shouldFilter={!onSearch}>
          <CommandInput placeholder="Gõ để tìm" onValueChange={onSearch} />
          <CommandList className="max-h-72 p-1.5">
            <CommandEmpty>Không thấy mục nào khớp.</CommandEmpty>
            {options.map((o) => (
              <CommandItem key={o.value} value={`${o.label} ${o.keywords ?? ""} ${o.value}`} onSelect={() => { onChange(o.value); setOpen(false); }}>
                <span className="min-w-0"><span className="block truncate">{o.label}</span>{o.hint ? <span className="block truncate text-sm text-ink-2">{o.hint}</span> : null}</span>
                {o.value === value ? <Check className="ml-auto" /> : null}
              </CommandItem>
            ))}
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}
