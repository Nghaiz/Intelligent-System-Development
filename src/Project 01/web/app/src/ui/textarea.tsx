import type * as React from "react";
import { cn } from "cn";
import { fieldClass } from "./input";

export function Textarea({ className, ...props }: React.ComponentProps<"textarea">) {
  return <textarea data-slot="textarea" className={cn(fieldClass, "field-sizing-content h-auto min-h-28 py-3", className)} {...props} />;
}
