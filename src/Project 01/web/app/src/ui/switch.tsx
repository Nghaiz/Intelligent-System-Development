import type * as React from "react";
import { cn } from "cn";
import { Switch as SwitchPrimitive } from "radix-ui";

export function Switch({ className, ...props }: React.ComponentProps<typeof SwitchPrimitive.Root>) {
  return (
    <SwitchPrimitive.Root data-slot="switch" {...props}
      className={cn("inline-flex h-7 w-12 shrink-0 items-center rounded-full bg-field px-1 transition-colors duration-200 data-[state=checked]:bg-deep disabled:opacity-50", className)}>
      <SwitchPrimitive.Thumb className="block size-5 rounded-full bg-paper transition-transform duration-200 ease-out data-[state=checked]:translate-x-5" />
    </SwitchPrimitive.Root>
  );
}
