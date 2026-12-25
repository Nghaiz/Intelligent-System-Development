import NumberFlow from "@number-flow/react";
import { cn } from "@/lib/utils";

/** Con số chạy mượt khi đổi giá trị, viết theo kiểu Việt (7,4). `digits` là số chữ số thập phân giữ nguyên. */
export function Num({ value, digits = 0, unit, className, unitClassName }: { value: number; digits?: number; unit?: string; className?: string; unitClassName?: string }) {
  return (
    <span className={cn("whitespace-nowrap tabular-nums", className)}>
      <NumberFlow value={value} locales="vi-VN" format={{ minimumFractionDigits: digits, maximumFractionDigits: digits }} respectMotionPreference willChange />
      {unit ? <span className={cn("ml-[0.25em] tracking-normal", unitClassName)}>{unit}</span> : null}
    </span>
  );
}
