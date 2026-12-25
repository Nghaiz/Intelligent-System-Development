import { ArrowDown, ArrowUp } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import type { Risk } from "@/api/types";
import { num } from "@/lib/format";
import { SPRING } from "@/lib/tone";
import { useGlucose } from "@/lib/use-glucose";

const SMOKE: Record<string, string> = { never: "chưa hút", former: "đã bỏ", current: "đang hút" };

/** Ba yếu tố đẩy mạnh nhất lúc này. Đổi chỉ số thì thanh dài ngắn theo và các hàng tự đổi chỗ. */
export function Pushes({ risk }: { risk: Risk }) {
  const g = useGlucose();
  const top = [...risk.shap].sort((a, b) => Math.abs(b.contribution) - Math.abs(a.contribution)).slice(0, 3);
  const most = Math.max(3, ...top.map((s) => Math.abs(s.contribution)));
  const say = (feature: string, v: number | string | null) =>
    typeof v === "string" ? (SMOKE[v] ?? (v === "male" ? "nam" : v === "female" ? "nữ" : v)) : v === null ? "" : feature === "glucose" ? g.withUnit(v) : feature === "hba1c" ? `${num(v)} %` : feature === "hypertension" || feature === "heart_disease" ? (v ? "có" : "không") : num(v);
  return (
    <ul className="space-y-2.5" aria-label="Ba yếu tố đẩy mạnh nhất">
      <AnimatePresence mode="popLayout" initial={false}>
        {top.map((s) => {
          const up = s.contribution >= 0, Icon = up ? ArrowUp : ArrowDown;
          return (
            <motion.li key={s.feature} layout transition={SPRING} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0, transition: { duration: 0.1 } }} data-tone={up ? "coral" : "mint"} className="grid grid-cols-[1.75rem_minmax(0,15.5rem)_minmax(0,1fr)] items-center gap-3">
              <span className="grid size-7 place-items-center rounded-full bg-strong text-on-strong"><Icon className="size-4" aria-label={up ? "đẩy lên" : "kéo xuống"} /></span>
              <span className="leading-tight font-semibold">{s.label_vi.replace("Chỉ số khối cơ thể (BMI)", "BMI")} <span className="font-normal text-ink-2">{say(s.feature, s.value)}</span></span>
              <motion.span className="block h-5 origin-left rounded-r-[4px] bg-strong" initial={false} animate={{ scaleX: Math.max(0.012, Math.abs(s.contribution) / most) }} transition={SPRING} />
            </motion.li>
          );
        })}
      </AnimatePresence>
    </ul>
  );
}
