import { Info, Siren, TriangleAlert } from "lucide-react";
import type { ReactNode } from "react";
import type { Severity } from "@/api/types";
import { cn } from "@/lib/utils";

const LOOK = {
  info: { icon: Info, tone: "sky", box: "bg-soft", dot: "bg-strong text-on-strong" },
  warning: { icon: TriangleAlert, tone: "honey", box: "bg-soft", dot: "bg-strong text-on-strong" },
  urgent: { icon: Siren, tone: undefined, box: "bg-danger-soft", dot: "bg-danger text-on-deep" },
} as const;

/** Cảnh báo, chiếm trọn bề ngang và xếp dọc. Mức urgent là chỗ duy nhất được dùng màu đỏ. */
export function Alert({ severity, title, children, className }: { severity: Severity; title: ReactNode; children?: ReactNode; className?: string }) {
  const { icon: Icon, tone, box, dot } = LOOK[severity];
  return (
    <div role={severity === "urgent" ? "alert" : "note"} data-tone={tone} className={cn("flex items-start gap-4 p-5", box, className)}>
      <span className={cn("grid size-10 shrink-0 place-items-center rounded-full", dot)}><Icon className="size-5" aria-hidden /></span>
      <div className="min-w-0 pt-1.5"><p className="text-lg leading-snug font-semibold">{title}</p>{children ? <div className="mt-1 text-ink-2">{children}</div> : null}</div>
    </div>
  );
}
