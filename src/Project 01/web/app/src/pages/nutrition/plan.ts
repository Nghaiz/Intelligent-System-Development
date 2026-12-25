import type { z } from "zod";
import type { Menu, MenuOption, menuPlanSchema } from "@/api/types";
import type { Tone } from "@/lib/tone";

export type Plan = z.infer<typeof menuPlanSchema>;
export type Meal = MenuOption["meals"][number];
export type Slot = Meal["slot"];
export type Turns = Partial<Record<Slot, number>>;

const ORDER: Slot[] = ["sang", "trua", "phu", "toi"];
export const SLOT_TONE: Record<Slot, Tone> = { sang: "honey", trua: "coral", phu: "leaf", toi: "violet" };

/** Thực đơn đang xem: mỗi bữa lấy từ phương án của riêng nó, nên đổi bữa trưa thì bữa tối giữ nguyên. */
export function dayOf(menu: Menu, turns: Turns): Meal[] {
  const slots = ORDER.filter((s) => menu.options.some((o) => o.meals.some((m) => m.slot === s)));
  return slots.flatMap((s) => {
    const choices = menu.options.flatMap((o) => o.meals.filter((m) => m.slot === s));
    const hit = choices[(turns[s] ?? 0) % Math.max(1, choices.length)];
    return hit ? [hit] : [];
  });
}

export function totalOf(day: readonly Meal[]) {
  const sum = { kcal: 0, protein: 0, fat: 0, carb: 0 };
  for (const m of day) for (const d of m.items) { sum.kcal += d.kcal; sum.protein += d.protein_g; sum.fat += d.fat_g; sum.carb += d.carb_g; }
  const energy = sum.carb * 4 + sum.protein * 4 + sum.fat * 9 || 1;
  return { ...sum, pct: { carb: (sum.carb * 400) / energy, protein: (sum.protein * 400) / energy, fat: (sum.fat * 900) / energy } };
}
