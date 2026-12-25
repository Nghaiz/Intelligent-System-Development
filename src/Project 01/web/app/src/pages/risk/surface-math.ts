import type { z } from "zod";
import type { surfaceSchema } from "@/api/types";
import type { Point } from "./person";

export type Surface = z.infer<typeof surfaceSchema>;

const spot = (axis: readonly number[], v: number) => {
  const last = axis.length - 1;
  const at = axis.findIndex((x) => x > v);
  if (at === 0) return [0, 0] as const;
  if (at < 0) return [last, 0] as const;
  const a = axis[at - 1] ?? 0, b = axis[at] ?? 1;
  return [at - 1, (v - a) / (b - a)] as const;
};

/** Nguy cơ tại một điểm bất kỳ, nội suy giữa bốn điểm lưới mà mô hình đã chấm. */
export function probAt(s: Surface, p: Point) {
  const [i, u] = spot(s.hba1c, p.hba1c), [j, v] = spot(s.glucose, p.glucose);
  const w = s.glucose.length;
  const at = (a: number, b: number) => s.prob[Math.min(a, s.hba1c.length - 1) * w + Math.min(b, w - 1)] ?? 0;
  return (at(i, j) * (1 - v) + at(i, j + 1) * v) * (1 - u) + (at(i + 1, j) * (1 - v) + at(i + 1, j + 1) * v) * u;
}

export const between = (a: Point, b: Point, t: number): Point => ({ hba1c: a.hba1c + (b.hba1c - a.hba1c) * t, glucose: a.glucose + (b.glucose - a.glucose) * t });
