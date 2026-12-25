import { motion } from "motion/react";
import { useState } from "react";
import { SCALES } from "@/lib/health";
import { SPRING } from "@/lib/tone";
import { useGlucose } from "@/lib/use-glucose";
import { Num } from "@/ui/num";
import { RangeRuler } from "@/ui/range-ruler";
import { Segmented } from "@/ui/segmented";
import { SourceDot } from "@/ui/sources";
import { Empty } from "@/ui/states";
import { Tabs } from "@/ui/tabs";
import { TargetLine } from "@/viz/target-line";
import { HIGH, LOW, type Reading, slotLabel } from "./book";
import { DayChart } from "./day-chart";
import { summary } from "./stats";

export type Days = "7" | "14" | "30" | "90";
const SPAN: Record<Days, string> = { "7": "7 ngày", "14": "14 ngày", "30": "30 ngày", "90": "3 tháng" };

export function Trends({ list, days, onDays, sample }: { list: readonly Reading[]; days: Days; onDays: (d: Days) => void; sample: boolean }) {
  const g = useGlucose();
  const [view, setView] = useState<"gio" | "ngay">("gio");
  const s = summary(list);
  const pick = <Segmented size="sm" label="Khoảng thời gian" value={days} onChange={onDays} options={(["7", "14", "30", "90"] as const).map((v) => ({ value: v, label: SPAN[v] }))} />;
  if (!list.length) return <div className="wrap"><div className="mb-6">{pick}</div><Empty title="Chưa có lần đo nào">Ghi vài lần đo ở trên, biểu đồ và phần trăm trong khoảng sẽ hiện ở đây.</Empty></div>;
  const parts = [{ id: "low", level: "low", v: s.low }, { id: "in", level: "good", v: s.inside }, { id: "high", level: "high", v: s.high }];
  return (
    <div className="wrap">
      <div className="grid items-end gap-x-16 gap-y-8 lg:grid-cols-12">
        <div className="lg:col-span-7">
          <h2 className="text-2xl leading-[1.25]!"><Num value={s.inside * 100} unit="%" /> số lần đo nằm trong khoảng {g.format(LOW)} đến {g.withUnit(HIGH)}<SourceDot sources={[{ title: "ADA Standards of Care 2025, mục 6" }]} /></h2>
          <div className="mt-6 flex h-9 gap-0.5" aria-hidden>{parts.map((p) => <motion.span key={p.id} data-level={p.level} className="min-w-0 bg-level" initial={false} animate={{ flexGrow: Math.max(0.0001, p.v) }} style={{ flexBasis: 0 }} transition={SPRING} />)}</div>
          <p className="mt-3 text-lg"><Num value={s.low * 100} unit="%" className="font-semibold" /> thấp, <Num value={s.high * 100} unit="%" className="font-semibold" /> cao, tính trên {s.n} lần đo{sample ? " mẫu" : ""}.</p>
        </div>
        <div className="lg:col-span-5">{pick}</div>
      </div>
      <Tabs className="mt-14" label="Kiểu xem" value={view} onChange={setView} items={[
        { value: "gio", label: "Theo giờ trong ngày", content: <DayChart list={list} /> },
        { value: "ngay", label: "Theo từng ngày", content: <TargetLine height={420} label="Đường huyết theo thời gian" points={list.map((r) => ({ x: Date.parse(r.at), y: g.fromMg(r.mg), note: slotLabel(r.slot) }))} target={[g.fromMg(LOW), g.fromMg(HIGH)]} alarm={g.fromMg(LOW)} unit={g.label} digits={g.digits} formatX={(x) => new Date(x).toLocaleDateString("vi-VN", { day: "numeric", month: "numeric" })} /> },
      ]} />
      <div className="mt-20 grid gap-x-16 gap-y-8 lg:grid-cols-12">
        <div className="lg:col-span-5"><h2 className="text-2xl">HbA1c ước tính</h2><p className="mt-3 text-lg text-ink-2">Suy từ trung bình {g.withUnit(s.mean)}.<SourceDot sources={[{ title: "Nghiên cứu ADAG, Diabetes Care 2008, tập 31, trang 1473" }]} /> Đo càng đều trong ngày thì càng sát. Kết quả ở phòng xét nghiệm mới là số chính thức.</p></div>
        <div className="lg:col-span-7"><RangeRuler label="Theo các lần đo đã ghi" scale={SCALES.hba1c} value={s.a1c} goal={7} /></div>
      </div>
    </div>
  );
}
