import { motion } from "motion/react";
import { useState } from "react";
import { useDemoCases } from "@/api/hooks";
import type { DemoCase } from "@/api/types";
import { bmiOf, SCALES } from "@/lib/health";
import { SPRING } from "@/lib/tone";
import { useGlucose } from "@/lib/use-glucose";
import { cn } from "@/lib/utils";
import { LinkButton } from "@/shell/link";
import { Band, Heading } from "@/ui/band";
import { RangeRuler } from "@/ui/range-ruler";
import { Load } from "@/ui/states";

const name = (c: DemoCase) => { const t = c.title.replace(/^Ca \d+:\s*/, ""); return t.charAt(0).toUpperCase() + t.slice(1); };

export function Cases() {
  const query = useDemoCases();
  const g = useGlucose();
  const [picked, setPicked] = useState("ca2");
  return (
    <Band under="clear" className="lg:pb-44">
      <div className="wrap">
        <Heading title="Thử với ba người bệnh mẫu">Mỗi người thiếu một thứ khác nhau, nên lời khuyên cũng khác.</Heading>
        <Load query={query} label="Đang lấy ca mẫu">{(cases) => {
          const now = cases.find((c) => c.id === picked) ?? cases[0];
          if (!now) return null;
          const p = now.profile;
          return (
            <div className="mt-12 grid gap-x-16 gap-y-10 lg:grid-cols-12">
              <div role="group" aria-label="Ca mẫu" className="lg:col-span-6">
                {cases.map((c) => {
                  const on = c.id === now.id;
                  return (
                    <button key={c.id} type="button" aria-pressed={on} onClick={() => setPicked(c.id)} className="relative block w-full border-b px-5 py-6 text-left first:border-t">
                      {on ? <motion.span layoutId="case-fill" transition={SPRING} className="absolute inset-0 bg-soft" /> : null}
                      <span className={cn("relative block font-display text-xl font-bold tracking-tight transition-colors", on ? "text-deep" : "text-ink")}>{name(c)}</span>
                      <span className="relative mt-1 block text-ink-2">{c.subtitle}</span>
                    </button>
                  );
                })}
              </div>
              <div className="lg:col-span-6">
                <div className="space-y-5">
                  <RangeRuler label="HbA1c" scale={SCALES.hba1c} value={p.hba1c} />
                  <RangeRuler label="Đường huyết lúc đói" scale={SCALES.fasting} value={p.glucose} show={g.fromMg} unit={g.label} digits={g.digits} />
                  <RangeRuler label="BMI" scale={SCALES.bmi} value={p.height_cm && p.weight_kg ? bmiOf(p.height_cm, p.weight_kg) : p.bmi} />
                </div>
                <LinkButton to={`/analyze?case=${now.id}`} size="lg" className="mt-6">Xem kết quả của ca này</LinkButton>
              </div>
            </div>
          );
        }}</Load>
      </div>
    </Band>
  );
}
