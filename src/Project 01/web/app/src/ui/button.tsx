import * as React from "react"
import { cva, type VariantProps } from "class-variance-authority"
import { cn } from "cn"
import { Slot } from "radix-ui"

/** Cao 40 (sm), 48 (mặc định), 56 (lg). Biến thể: default đậm, strong màu tươi, secondary nền nhạt, outline, ghost, link. */
const buttonVariants = cva(
  "inline-flex shrink-0 items-center justify-center gap-2 rounded-lg text-base font-semibold whitespace-nowrap select-none transition-[background-color,color,transform,border-color] duration-150 ease-out active:scale-[0.97] disabled:pointer-events-none disabled:opacity-50 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-5",
  {
    variants: {
      variant: {
        default: "bg-deep text-on-deep hover:bg-[color-mix(in_oklab,var(--deep)_86%,var(--strong))]",
        strong: "bg-strong text-on-strong hover:bg-[color-mix(in_oklab,var(--strong)_84%,var(--deep))]",
        destructive: "bg-danger text-on-deep hover:bg-[color-mix(in_oklab,var(--danger)_88%,var(--ink))]",
        outline: "border-[1.5px] border-deep/45 text-deep hover:border-deep hover:bg-deep/8",
        secondary: "bg-soft text-deep hover:bg-[color-mix(in_oklab,var(--soft)_72%,var(--strong))]",
        ghost: "text-ink hover:bg-ink/7",
        link: "h-auto! px-0! text-deep underline decoration-deep/35 decoration-2 underline-offset-[6px] hover:decoration-deep active:scale-100",
      },
      size: {
        default: "h-12 px-5 has-[>svg]:pr-5 has-[>svg]:pl-4",
        xs: "h-8 gap-1.5 px-2.5 text-sm",
        sm: "h-10 px-4 text-sm has-[>svg]:pl-3",
        lg: "h-14 px-7 has-[>svg]:pl-5",
        icon: "size-11 rounded-full",
        "icon-xs": "size-7 rounded-full [&_svg:not([class*='size-'])]:size-4",
        "icon-sm": "size-9 rounded-full",
        "icon-lg": "size-14 rounded-full [&_svg:not([class*='size-'])]:size-6",
      },
    },
    defaultVariants: { variant: "default", size: "default" },
  }
)

function Button({
  className,
  variant = "default",
  size = "default",
  asChild = false,
  ...props
}: React.ComponentProps<"button"> &
  VariantProps<typeof buttonVariants> & {
    asChild?: boolean
  }) {
  const Comp = asChild ? Slot.Root : "button"

  return (
    <Comp
      data-slot="button"
      data-variant={variant}
      data-size={size}
      className={cn(buttonVariants({ variant, size, className }))}
      {...props}
    />
  )
}

export { Button, buttonVariants }
