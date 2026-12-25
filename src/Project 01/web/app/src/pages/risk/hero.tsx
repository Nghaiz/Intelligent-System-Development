import { useDeferredValue } from "react";
import { usePredict } from "@/api/hooks";
import { num } from "@/lib/format";
import { SCALES, type Scale } from "@/lib/health";
import { useGlucose } from "@/lib/use-glucose";
import { sceneByName } from "@/ui/lazy-scene";
import { Num } from "@/ui/num";
import { RangeRuler } from "@/ui/range-ruler";
import { SceneSlot } from "@/ui/scene-slot";
import { Failed, Loading, Skeleton } from "@/ui/states";
import { useSettled } from "@/ui/use-settled";
import { HeatMap } from "./heat-map";
import { type Point, profileOf, type Who } from "./person";
import { Pushes } from "./pushes";
import type { Surface } from "./surface-math";

type SceneProps = { surface: Surface; now: { hba1c: number; glucose: number; prob: number }; goal?: Point; onPlace?: (p: Point) => void };
const RiskSurface = sceneByName<SceneProps>("RiskSurface");
/** Mặt nguy cơ chỉ tính tới HbA1c 10 %, thước dừng ở cùng chỗ để điểm không chạy ra ngoài. */
export const A1C: Scale = { ...SCALES.hba1c, max: 10, zones: SCALES.hba1c.zones.map((z) => ({ ...z, to: Math.min(10, z.to) })) };
export const SUGAR: Scale = { ...SCALES.fasting, min: 70, zones: SCALES.fasting.zones.filter((z) => z.to > 70) };

export function Hero({ who, now, goal, onChange, surface }: { who: Who; now: Point; goal: Point; onChange: (p: Point) => void; surface?: Surface }) {
  const g = useGlucose();
  const point = useSettled(now);
  const query = usePredict(profileOf(who, point));
  const risk = query.data;
  const shown = useDeferredValue(now);
  const prob = risk?.prob ?? 0;
  const flat = surface ? <HeatMap surface={surface} now={now} goal={goal} /> : null;
  return (
    <section className="band z-10" data-fill="soft" data-paint="sky" data-shot="risk">
      <div className="lg:min-h-[min(54rem,calc(100dvh-var(--bar)+3rem))] lg:max-[1400px]:min-h-[min(57rem,calc(100dvh-var(--bar)+6rem))]">
        <div className="wrap pointer-events-none relative z-10 grid gap-x-14 gap-y-8 pt-8 md:pt-12 lg:grid-cols-12">
          <div className="pointer-events-auto lg:col-span-5">
            <h1 className="enter-text text-3xl">Thử chỉ số</h1>
            <p className="enter-text mt-3 max-w-[30rem] text-lg text-balance text-ink-2 [--i:1]">Kéo hai thước và xem khả năng mắc bệnh đổi ngay.</p>
            <div className="enter-text mt-6 [--i:2]" aria-live="polite">
              {risk ? (
                <p data-level={risk.label ? "high" : "good"} className="flex flex-wrap items-end gap-x-4">
                  <Num value={prob * 100} digits={prob < 0.1 || prob > 0.99 ? 1 : 0} unit="%" className="font-display text-4xl font-bold" unitClassName="text-2xl" />
                  <span className="mb-3 rounded-lg bg-level px-3 py-1.5 font-semibold text-on-strong transition-colors duration-200">{risk.label ? "Trên" : "Dưới"} ngưỡng {num(risk.threshold * 100, 0)} %</span>
                </p>
              ) : query.isError ? <Failed error={query.error} onRetry={() => void query.refetch()} className="items-start px-0 py-0 text-left [&_svg:first-child]:hidden" /> : <Skeleton className="h-22 w-64" />}
            </div>
          </div>
          <div className="enter-text pointer-events-auto [--i:3] lg:col-span-7 lg:pt-2">
            <div className="grid gap-x-10 gap-y-4 sm:grid-cols-2">
              <RangeRuler label="HbA1c" scale={A1C} value={now.hba1c} onChange={(hba1c) => onChange({ ...now, hba1c })} goal={goal.hba1c} />
              <RangeRuler label="Đường huyết" scale={SUGAR} value={now.glucose} onChange={(glucose) => onChange({ ...now, glucose })} goal={goal.glucose} show={g.fromMg} unit={g.label} digits={g.digits} />
            </div>
            <div className="mt-5 min-h-28">{risk ? <Pushes risk={risk} /> : <Skeleton className="h-28" />}</div>
          </div>
        </div>
        <div className="enter-figure relative mt-6 mb-[calc(var(--hang)*-1)] h-[24rem] sm:h-[30rem] lg:absolute lg:inset-x-0 lg:top-[17rem] lg:max-[1400px]:top-[20.5rem] lg:bottom-[calc(var(--hang)*-1)] lg:m-0 lg:h-auto">
          {surface ? (
            <SceneSlot label={`Mặt nguy cơ theo HbA1c và đường huyết, điểm của bạn ở ${num(prob * 100, 0)} %`} fallback={flat}>
              {RiskSurface ? <RiskSurface surface={surface} now={{ ...shown, prob }} goal={goal} onPlace={(p) => onChange({ hba1c: Math.round(p.hba1c * 10) / 10, glucose: Math.round(p.glucose) })} /> : flat}
            </SceneSlot>
          ) : <Loading label="Đang tính mặt nguy cơ" className="h-full" />}
        </div>
      </div>
    </section>
  );
}
