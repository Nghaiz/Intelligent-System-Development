import { AnimatePresence, motion } from "motion/react";
import { useState } from "react";
import type { Drug } from "@/api/types";
import { SCALES } from "@/lib/health";
import { lastProfile } from "@/lib/last-profile";
import { SPRING } from "@/lib/tone";
import { cn } from "@/lib/utils";
import { Band, Heading } from "@/ui/band";
import { RangeRuler } from "@/ui/range-ruler";
import { SourceDot } from "@/ui/sources";
import { rankOf, renalAt, SAY } from "./drugs";

/** Kéo eGFR xuống, các nhóm thuốc phải giảm hoặc bỏ trồi lên đầu. */
export function Kidney({ drugs, active, onPick }: { drugs: readonly Drug[]; active: string; onPick: (id: string) => void }) {
  const last = lastProfile.use()?.profile.egfr;
  const [egfr, setEgfr] = useState(Math.min(120, Math.max(0, Math.round(last ?? 38))));
  const rows = drugs.filter((d) => d.renal.length || d.ingredients.length).map((d) => ({ d, ...renalAt(d, egfr) })).sort((a, b) => rankOf(b.verdict) - rankOf(a.verdict));
  return (
    <Band fill="soft" id="than">
      <div className="wrap grid gap-x-16 gap-y-10 lg:grid-cols-12">
        <div className="lg:sticky lg:top-28 lg:col-span-5 lg:self-start">
          <Heading title="Thận yếu thì thuốc nào phải đổi">Kéo thước tới eGFR ghi trên phiếu xét nghiệm.</Heading>
          <RangeRuler className="mt-8" label="eGFR" scale={SCALES.egfr} value={egfr} onChange={setEgfr} />
          <p className="mt-6">Đừng tự bỏ thuốc hay đổi liều. Mang danh sách này hỏi bác sĩ.</p>
        </div>
        <ul className="border-t border-deep/20 lg:col-span-7" aria-live="polite">
          <AnimatePresence initial={false}>
            {rows.map(({ d, verdict, rule }) => {
              const say = SAY[verdict];
              return (
                <motion.li key={d.drug_id} layout transition={SPRING} data-level={say.level} className="border-b border-deep/20 py-4">
                  <div className="flex items-center justify-between gap-4">
                    <h3 className="text-xl">{d.ingredients.length ? <button type="button" aria-pressed={active === d.drug_id} onClick={() => onPick(d.drug_id)} className="text-left decoration-strong decoration-[3px] underline-offset-4 hover:underline">{d.name}</button> : d.name}</h3>
                    <span className={cn("shrink-0 rounded-lg px-3 py-1.5 font-semibold transition-colors duration-200", verdict === "ok" ? "text-ink-2" : "bg-level text-on-strong")}>{say.label}</span>
                  </div>
                  {rule ? <p className="mt-1 max-w-[56ch]">{rule.message}<SourceDot sources={[{ title: rule.source }]} /></p> : null}
                </motion.li>
              );
            })}
          </AnimatePresence>
        </ul>
      </div>
    </Band>
  );
}
