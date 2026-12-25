import { useState } from "react";
import type { Profile } from "@/api/types";
import { bmiOf } from "@/lib/health";
import { lastProfile } from "@/lib/last-profile";

export type Who = { age: number; sex: "male" | "female"; bmi: number; hypertension: 0 | 1; heart_disease: 0 | 1; smoking: "never" | "former" | "current" };
export type Point = { hba1c: number; glucose: number };

const smoke = (s: string | null | undefined): Who["smoking"] => (s === "current" || s === "former" ? s : "never");
const keep = (v: number | null | undefined, lo: number, hi: number, or: number) => (v ? Math.min(hi, Math.max(lo, v)) : or);

/** Bắt đầu từ hồ sơ gần nhất nếu có, không thì từ một người mẫu. */
export function useWho() {
  const last = lastProfile.use()?.profile;
  const [who, setWho] = useState<Who>(() => ({
    age: keep(last?.age, 18, 90, 55), sex: last?.sex ?? "male", hypertension: last?.hypertension ?? 0, heart_disease: last?.heart_disease ?? 0, smoking: smoke(last?.smoking),
    bmi: Math.round(keep(last?.height_cm && last.weight_kg ? bmiOf(last.height_cm, last.weight_kg) : last?.bmi, 15, 45, 26) * 10) / 10,
  }));
  const [now, setNow] = useState<Point>(() => ({ hba1c: keep(last?.hba1c, 4, 10, 7.4), glucose: keep(last?.glucose, 70, 300, 150) }));
  return { who, setWho, now, setNow, known: !!last };
}

export const profileOf = (who: Who, p: Point): Profile => ({ ...who, hba1c: p.hba1c, glucose: p.glucose });
