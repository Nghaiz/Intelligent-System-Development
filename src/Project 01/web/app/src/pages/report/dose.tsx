import { AnimatePresence, motion } from "motion/react";
import { useState } from "react";
import { useDrugs } from "@/api/hooks";
import type { Analysis, Drug } from "@/api/types";
import { num } from "@/lib/format";
import type { Level, Scale, Zone } from "@/lib/health";
import { SPRING } from "@/lib/tone";
import { cn } from "@/lib/utils";
import { Num } from "@/ui/num";
import { RangeRuler } from "@/ui/range-ruler";
import { Segmented } from "@/ui/segmented";
import { SourceDot } from "@/ui/sources";
import type { DoseCut } from "./facts";

const TABLET = 500;

/** Liều trước và sau vòng soát: mỗi viên thuốc là 500 mg, viên vượt trần rời đi. */
export function DoseReview({ cut, why, source }: { cut: DoseCut; why: string; source?: string | null }) {
  const [after, setAfter] = useState<"truoc" | "sau">("sau");
  const mg = after === "sau" ? cut.to : cut.from, count = Math.min(10, Math.round(mg / TABLET));
  return (
    <div>
      <Segmented label="Bản đang xem" value={after} onChange={setAfter} options={[{ value: "truoc", label: "Đang uống" }, { value: "sau", label: "Sau khi soát" }]} />
      <div className="mt-6 flex flex-wrap items-end gap-x-6"><Num value={mg} unit="mg mỗi ngày" className="font-display text-4xl font-bold" unitClassName="text-lg font-semibold" /></div>
      <div className="mt-6 flex min-h-16 flex-wrap gap-3" role="img" aria-label={`${count} viên ${TABLET} mg`}>
        <AnimatePresence initial={false}>
          {Array.from({ length: count }, (_, i) => (
            <motion.span key={i} layout transition={SPRING} initial={{ opacity: 0, y: -26, rotate: -20 }} animate={{ opacity: 1, y: 0, rotate: 0 }} exit={{ opacity: 0, y: 40, rotate: 35 }}
              className={cn("relative grid h-14 w-28 place-items-center rounded-full font-semibold", i * TABLET >= cut.to ? "bg-(--coral) text-on-strong" : "bg-strong text-on-strong")}>
              <span className="absolute inset-y-2 left-1/2 w-0.5 bg-ink/25" aria-hidden /><span className="flex w-full justify-around text-sm" aria-hidden><span>500</span><span>mg</span></span>
            </motion.span>
          ))}
        </AnimatePresence>
      </div>
      <p className="mt-6 max-w-[38rem] text-lg">{after === "sau" ? why : `Đang vượt trần ${num(cut.from - cut.to, 0)} mg. Đừng tự giảm, hãy gọi bác sĩ kê đơn.`} {source ? <SourceDot sources={[{ title: source }]} /> : null}</p>
    </div>
  );
}

const LEVEL: Record<Drug["renal"][number]["action"], Level> = { avoid: "high", reduce: "watch", caution: "watch" };
function scaleOf(d: Drug): Scale | null {
  const bands = d.renal.map((x) => ({ from: x.egfr_from ?? 0, to: x.egfr_to ?? x.egfr_lt ?? 0, level: LEVEL[x.action], label: x.action === "avoid" ? "Không dùng" : x.max_mg_day ? `Tối đa ${num(x.max_mg_day, 0)} mg` : x.action === "reduce" ? "Giảm liều" : "Thận trọng" })).filter((b) => b.to > 0).sort((a, b) => a.to - b.to);
  if (!bands.length) return null;
  const zones: Zone[] = bands.map(({ to, label, level }) => ({ to, label, level }));
  return { min: 0, max: 120, step: 1, unit: "mL/phút", source: d.source, zones: [...zones, { to: 120, label: "Liều thường", level: "good" }] };
}

/** Liều được phép đổi theo eGFR: kéo thử để biết khi thận khá lên hoặc yếu đi thì sao. */
export function DoseByKidney({ r }: { r: Analysis }) {
  const drugs = useDrugs().data;
  const mine = r.profile.egfr ?? null;
  const [egfr, setEgfr] = useState(mine ?? 75);
  const rows = (r.plan?.items ?? []).flatMap((i) => { const d = drugs?.find((x) => x.drug_id === i.drug_id), scale = d && scaleOf(d); return d && scale ? [{ d, scale }] : []; });
  if (!rows.length) return null;
  return (
    <div>
      <h3 className="text-xl">Thận quyết định liều</h3>
      <p className="mt-1 text-ink-2">{mine ? `Chấm tròn là eGFR ${num(mine, 0)} của người này. Kéo để thử mức khác.` : "Chưa có eGFR. Kéo để xem liều đổi thế nào."}</p>
      <div className="mt-6 space-y-6">
        {rows.map(({ d, scale }) => {
          const hit = d.renal.find((x) => egfr >= (x.egfr_from ?? 0) && egfr < (x.egfr_to ?? x.egfr_lt ?? 0));
          return (
            <div key={d.drug_id}>
              <RangeRuler label={`${d.name} khi eGFR là`} scale={scale} value={egfr} onChange={setEgfr} previous={mine} />
              <p>{hit?.message ?? `${d.dose_note ?? "Dùng liều thường"}.`} <SourceDot sources={[{ title: hit?.source ?? d.source }]} /></p>
            </div>
          );
        })}
      </div>
    </div>
  );
}
