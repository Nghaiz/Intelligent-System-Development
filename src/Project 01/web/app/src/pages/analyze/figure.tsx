import { AnimatePresence, motion } from "motion/react";
import { lazy, useDeferredValue } from "react";
import type { Profile } from "@/api/types";
import { a1cFromMean, bmiOf } from "@/lib/health";
import { marksOf } from "@/pages/report/facts";
import { SceneSlot } from "@/ui/scene-slot";
import { hasSymptom, SYMPTOMS } from "./catalog";

const Person = lazy(() => import("@/viz/person"));
const BloodFlow = lazy(() => import("@/three/scenes/BloodFlow"));

/** Hình lớn bên phải: người đất nặn đổi vóc theo số đo, tới bước xét nghiệm thì nhìn vào mạch máu. */
export function Figure({ profile: p, step }: { profile: Profile; step: 0 | 1 | 2 }) {
  const a1c = useDeferredValue(p.hba1c ?? (p.glucose ? a1cFromMean(p.glucose) : 5.3));
  const told = SYMPTOMS.filter((s) => hasSymptom(p.symptoms_text ?? "", s.re)).map((s) => s.say);
  const marks = step === 2
    ? marksOf({ ...p, hba1c: null, waist_cm: null, bmi: null, egfr: null }, told, 5)
    : marksOf({ ...p, hba1c: null, egfr: null, sbp: null, hypertension: null, bmi: p.height_cm && p.weight_kg ? bmiOf(p.height_cm, p.weight_kg) : null }, []);
  return (
    <AnimatePresence mode="wait" initial={false}>
      <motion.div key={step === 1 ? "blood" : "body"} className="absolute inset-0" initial={{ opacity: 0, scale: 0.96 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, transition: { duration: 0.12 } }} transition={{ duration: 0.35, ease: [0.23, 1, 0.32, 1] }}>
        {step === 1
          ? <SceneSlot label="Mạch máu, số tinh thể đường đổi theo HbA1c đang nhập"><BloodFlow a1c={Math.min(14, Math.max(4, a1c))} /></SceneSlot>
          : <SceneSlot label="Hình người đổi vóc dáng theo chiều cao và cân nặng"><Person cm={p.height_cm ?? 160} kg={p.weight_kg ?? 56} sex={p.sex} age={p.age} marks={marks} className="[--reach:1.5rem] [--room:6.5rem] sm:[--reach:clamp(0.75rem,calc(20cqi-4.5rem),4.5rem)] sm:[--room:11rem]" /></SceneSlot>}
      </motion.div>
    </AnimatePresence>
  );
}
