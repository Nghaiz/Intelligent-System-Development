import type { Reading } from "./book";

export const MIN = 40, MAX = 320, SIDE = 0.055;
export type Bead = { id: string; x: number; y: number; r: number; mg: number; at: string };
const SIZES = [38, 34, 30, 26, 22, 18, 15, 12, 10, 8];

export const xOf = (mg: number, w: number) => { const side = Math.max(20, w * SIDE); return side + ((Math.min(MAX, Math.max(MIN, mg)) - MIN) / (MAX - MIN)) * (w - side * 2); };
export const mgAt = (x: number, w: number) => { const side = Math.max(20, w * SIDE); return Math.min(MAX, Math.max(MIN, Math.round(MIN + ((x - side) / (w - side * 2)) * (MAX - MIN)))); };

/** Xếp bi thành cột theo số đo, cũ nằm dưới. Bi to nhất có thể mà cột cao nhất vẫn vừa khung. Tọa độ tính bằng điểm ảnh, y từ đáy lên. */
export function layBeads(list: readonly Reading[], w: number, h: number): Bead[] {
  const x0 = xOf(MIN, w);
  for (const size of SIZES) {
    if (size > w / 11) continue;
    const pile = new Map<number, number>();
    const out = list.map((r) => {
      const col = Math.round((xOf(r.mg, w) - x0) / size), k = pile.get(col) ?? 0;
      pile.set(col, k + 1);
      return { id: r.id, mg: r.mg, at: r.at, r: size / 2, x: x0 + col * size, y: size / 2 + k * size * 0.97 };
    });
    if (Math.max(0, ...pile.values()) * size <= h * 0.86 || size === SIZES.at(-1)) return out;
  }
  return [];
}
