import type * as React from "react";
import { cn } from "cn";
import { Slider as SliderPrimitive } from "radix-ui";

/** Thanh kéo. `label` bắt buộc để máy đọc màn hình gọi tên được từng nút. */
export function Slider({ className, value, defaultValue, label, valueText, ...props }: React.ComponentProps<typeof SliderPrimitive.Root> & { label: string; valueText?: string }) {
  const thumbs = value ?? defaultValue ?? [0];
  return (
    <SliderPrimitive.Root data-slot="slider" value={value} defaultValue={defaultValue} {...props}
      className={cn("group relative flex h-11 w-full cursor-pointer touch-none items-center select-none data-[disabled]:pointer-events-none data-[disabled]:opacity-50", className)}>
      <SliderPrimitive.Track className="relative h-2 w-full grow rounded-full bg-deep/18">
        <SliderPrimitive.Range className="absolute h-full rounded-full bg-deep" />
      </SliderPrimitive.Track>
      {thumbs.map((_, i) => (
        <SliderPrimitive.Thumb key={i} aria-label={label} aria-valuetext={valueText}
          className="block size-6 rounded-full border-[3px] border-deep bg-paper transition-transform duration-150 ease-out hover:scale-115 active:scale-125" />
      ))}
    </SliderPrimitive.Root>
  );
}
