import { cn } from "@/lib/utils";

/** Hồng cầu nhìn nghiêng ôm một tinh thể đường. */
export function Logo({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 40 40" aria-hidden className={cn("size-9", className)}>
      <circle cx="20" cy="20" r="19" fill="var(--coral)" />
      <circle cx="20" cy="20" r="10.5" fill="var(--coral-soft)" />
      <path d="M20 12.6l6.4 3.7v7.4L20 27.4l-6.4-3.7v-7.4z" fill="var(--honey)" />
    </svg>
  );
}
