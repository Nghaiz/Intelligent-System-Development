import type { UseQueryResult } from "@tanstack/react-query";
import { RotateCw } from "lucide-react";
import type { ReactNode } from "react";
import { ApiError } from "@/api/client";
import { cn } from "@/lib/utils";
import { Button } from "./button";

const Cell = ({ x, y, r, i = 0, move }: { x: number; y: number; r: number; i?: number; move?: boolean }) => (
  <g className={move ? "animate-[cell-drift_1.5s_var(--ease-in-out)_infinite_alternate]" : undefined} style={{ animationDelay: `${i * -0.45}s` }}>
    <circle cx={x} cy={y} r={r} fill="var(--coral)" /><circle cx={x} cy={y} r={r * 0.52} fill="var(--coral-soft)" />
  </g>
);

/** Đang tải: ba hồng cầu trôi. `label` nói đang làm gì. */
export function Loading({ label = "Đang tải", className }: { label?: string; className?: string }) {
  return (
    <div role="status" className={cn("flex flex-col items-center justify-center gap-4 py-12 text-center", className)}>
      <svg viewBox="0 0 150 70" aria-hidden className="w-36 overflow-visible"><Cell x={30} y={36} r={18} move /><Cell x={76} y={34} r={22} i={1} move /><Cell x={124} y={37} r={16} i={2} move /></svg>
      <p className="text-ink-2">{label}</p>
    </div>
  );
}

/** Khung chờ đúng hình của nội dung, dùng khi biết trước kích thước. */
export const Skeleton = ({ className }: { className?: string }) => <div aria-hidden className={cn("animate-pulse rounded-lg bg-deep/12", className)} />;

export function Empty({ title, children, action, className }: { title: string; children?: ReactNode; action?: ReactNode; className?: string }) {
  return (
    <div className={cn("flex flex-col items-center px-4 py-12 text-center", className)}>
      <svg viewBox="0 0 180 110" aria-hidden className="mb-6 w-44">
        <path d="M0 74c40-22 60 14 96 0s50-18 84-4v40H0z" fill="var(--strong)" opacity=".45" /><Cell x={62} y={58} r={26} />
        <path d="M118 18l15 8.6v17.3L118 52.6l-15-8.7V26.6z" fill="var(--honey)" />
      </svg>
      <h2 className="text-xl">{title}</h2>
      {children ? <p className="mt-2 max-w-[42ch] text-ink-2">{children}</p> : null}
      {action ? <div className="mt-6">{action}</div> : null}
    </div>
  );
}

export function Failed({ error, onRetry, className }: { error: unknown; onRetry?: () => void; className?: string }) {
  const api = error instanceof ApiError;
  return (
    <div role="alert" className={cn("flex flex-col items-center px-4 py-12 text-center", className)}>
      <svg viewBox="0 0 180 100" aria-hidden className="mb-6 w-44">
        <path d="M0 50h58" stroke="var(--strong)" strokeWidth="26" strokeLinecap="round" /><path d="M122 50h58" stroke="var(--strong)" strokeWidth="26" strokeLinecap="round" /><Cell x={48} y={50} r={20} />
        <path d="M82 34l8 10M98 34l-6 12M90 58v12" stroke="var(--danger)" strokeWidth="5" strokeLinecap="round" />
      </svg>
      <h2 className="text-xl">{api && error.waiting ? "Máy chủ chưa trả lời" : "Phần này chưa hiện được"}</h2>
      <p className="mt-2 max-w-[46ch] text-ink-2">{api ? error.message : "Có lỗi khi vẽ trang. Tải lại thường là đủ."}</p>
      {onRetry ? <Button className="mt-6" onClick={onRetry}><RotateCw />Thử lại</Button> : null}
    </div>
  );
}

/** Bọc một useQuery: tự hiện tải, lỗi, trống. Trong children dữ liệu chắc chắn có. */
export function Load<T>({ query, children, label, skeleton, empty, isEmpty }: { query: UseQueryResult<T>; children: (data: T) => ReactNode; label?: string; skeleton?: ReactNode; empty?: ReactNode; isEmpty?: (data: T) => boolean }) {
  if (query.data !== undefined) return <>{empty && isEmpty?.(query.data) ? empty : children(query.data)}</>;
  if (query.isError) return <Failed error={query.error} onRetry={() => void query.refetch()} />;
  return <>{skeleton ?? <Loading label={label} />}</>;
}
