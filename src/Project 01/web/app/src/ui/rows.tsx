import { ChevronDown, type LucideIcon } from "lucide-react";
import { Accordion } from "radix-ui";
import type { ReactNode } from "react";
import type { Tone } from "@/lib/tone";
import { cn } from "@/lib/utils";

/** Danh sách hàng mở. Cho phép mở nhiều hàng; `single` thì mở hàng này hàng kia tự đóng. */
export function Rows({ children, defaultOpen, single, className }: { children: ReactNode; defaultOpen?: string[]; single?: boolean; className?: string }) {
  const shared = { className: cn("border-t", className) };
  return single
    ? <Accordion.Root type="single" collapsible defaultValue={defaultOpen?.[0]} {...shared}>{children}</Accordion.Root>
    : <Accordion.Root type="multiple" defaultValue={defaultOpen} {...shared}>{children}</Accordion.Root>;
}

type RowProps = {
  id: string; title: ReactNode; note?: ReactNode;
  /** Bên phải hàng: giá, số đo, nút. */
  value?: ReactNode;
  icon?: LucideIcon; tone?: Tone;
  /** Có thì hàng bấm mở được, không có thì là hàng tĩnh. */
  children?: ReactNode;
};
export function Row({ id, title, note, value, icon: Icon, tone, children }: RowProps) {
  const head = (
    <>
      {Icon ? <span className="grid size-11 shrink-0 place-items-center rounded-full bg-strong text-on-strong transition-transform duration-200 ease-out group-hover:scale-108"><Icon className="size-5" aria-hidden /></span> : null}
      <span className="min-w-0 flex-1 text-left">
        <span className="block text-lg leading-snug font-semibold">{title}</span>
        {note ? <span className="mt-0.5 block text-ink-2">{note}</span> : null}
      </span>
      {value !== undefined ? <span className="shrink-0 text-right font-display text-lg font-bold tabular-nums">{value}</span> : null}
    </>
  );
  const line = "flex w-full items-center gap-4 py-4";
  if (!children) return <div data-tone={tone} className={cn("border-b", line)}>{head}</div>;
  return (
    <Accordion.Item value={id} data-tone={tone} className="border-b">
      <Accordion.Header asChild><h3 className="font-sans font-normal tracking-normal">
        <Accordion.Trigger className={cn(line, "group transition-colors hover:text-deep")}>
          {head}<ChevronDown aria-hidden className="size-6 shrink-0 text-deep transition-transform duration-200 ease-out group-data-[state=open]:rotate-180" />
        </Accordion.Trigger>
      </h3></Accordion.Header>
      <Accordion.Content className="overflow-hidden data-[state=closed]:animate-accordion-up data-[state=open]:animate-accordion-down">
        <div className={cn("pb-6", Icon && "sm:pl-15")}>{children}</div>
      </Accordion.Content>
    </Accordion.Item>
  );
}
