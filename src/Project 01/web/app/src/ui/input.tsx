import type * as React from "react";
import { cn } from "cn";

export const fieldClass = "h-12 w-full min-w-0 rounded-lg border-[1.5px] border-field bg-paper px-4 text-base text-ink transition-colors placeholder:text-ink-2 hover:border-deep focus-visible:border-deep focus-visible:outline-offset-0 disabled:pointer-events-none disabled:opacity-50 aria-invalid:border-danger";
export function Input({ className, type, ...props }: React.ComponentProps<"input">) {
  return <input type={type} data-slot="input" className={cn(fieldClass, className)} {...props} />;
}
