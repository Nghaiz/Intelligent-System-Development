import type { ReactNode } from "react";
import { useStatus } from "@/api/hooks";
import { AppLink } from "@/shell/link";
import { Band } from "@/ui/band";
import { Num } from "@/ui/num";
import { PatientDots } from "./patient-dots";
import { Load, Skeleton } from "@/ui/states";

const Go = ({ to, children }: { to: string; children: ReactNode }) => (
  <AppLink to={to} className="whitespace-nowrap border-b-[3px] border-strong transition-colors hover:text-deep">{children}</AppLink>
);

/** Quy mô phía sau, viết thành một câu; mỗi con số dẫn tới trang của nó. */
export function DataBand() {
  const status = useStatus();
  return (
    <Band tone="leaf" fill="soft">
      <div className="wrap grid items-center gap-x-16 gap-y-12 lg:grid-cols-12">
        <div className="lg:col-span-6">
        <h2 className="sr-only">Dữ liệu phía sau</h2>
        <Load query={status} skeleton={<Skeleton className="h-60" />}>{(s) => (
          <p className="font-display text-2xl leading-[1.35]! font-bold tracking-tight">
            Học từ <Go to="/data"><Num value={s.db.rows ?? 0} unit="dòng dữ liệu" /></Go>, đối chiếu <Go to="/graph"><Num value={s.neo4j.edges ?? 0} unit="mối liên hệ" /></Go> và <Go to="/search"><Num value={s.chunks ?? 0} unit="đoạn tài liệu" /></Go>.
          </p>
        )}</Load>
        <p className="mt-8 max-w-[40rem] text-lg">Điểm số từng mô hình, kể cả chỗ còn yếu, nằm ở <Go to="/lab">trang Mô hình</Go>.</p>
        </div>
        <div className="lg:bleed-r lg:col-span-6"><PatientDots /></div>
      </div>
    </Band>
  );
}
