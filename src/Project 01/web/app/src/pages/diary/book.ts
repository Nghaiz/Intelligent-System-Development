import { z } from "zod";
import { createStored } from "@/lib/stored";

export const SLOTS = [
  { id: "sang-truoc", label: "Trước bữa sáng", from: 4.5 }, { id: "sang-sau", label: "Sau bữa sáng", from: 8 },
  { id: "trua-truoc", label: "Trước bữa trưa", from: 10.5 }, { id: "trua-sau", label: "Sau bữa trưa", from: 12.5 },
  { id: "toi-truoc", label: "Trước bữa tối", from: 16 }, { id: "toi-sau", label: "Sau bữa tối", from: 19 },
  { id: "ngu", label: "Trước khi ngủ", from: 21.5 }, { id: "dem", label: "Trong đêm", from: 24 },
] as const;
export type SlotId = (typeof SLOTS)[number]["id"];
const ids = SLOTS.map((s) => s.id);
export const slotLabel = (id: SlotId) => SLOTS.find((s) => s.id === id)?.label ?? "";
export const hourOf = (iso: string) => { const d = new Date(iso); return d.getHours() + d.getMinutes() / 60; };
/** Đoán lúc đo theo giờ, người dùng đổi lại được. */
export const slotAt = (d: Date): SlotId => { const h = d.getHours() + d.getMinutes() / 60; return SLOTS.findLast((s) => h >= s.from)?.id ?? "dem"; };

const readingSchema = z.object({ id: z.string(), at: z.string(), mg: z.number().min(20).max(600), slot: z.enum(ids) });
export type Reading = z.infer<typeof readingSchema>;

/** Khoảng mục tiêu dùng cho phần trăm trong khoảng: đồng thuận quốc tế 2019, ADA lấy lại trong Standards of Care. */
export const LOW = 70, HIGH = 180, VERY_LOW = 54;
export const levelOf = (mg: number) => (mg < LOW ? "low" : mg > HIGH ? "high" : "good");

/** `null` là chưa ghi gì: trang hiện dữ liệu mẫu. */
export const book = createStored("dnx.diary", z.array(readingSchema).nullable(), null);
export const addReading = (r: Omit<Reading, "id">) => { const row = { ...r, id: crypto.randomUUID() }; book.set((list) => [...(list ?? []), row]); return row; };
export const removeReading = (id: string) => book.set((list) => (list ?? []).filter((r) => r.id !== id));
export const restore = (r: Reading) => book.set((list) => [...(list ?? []), r]);

/** Mười bốn ngày mẫu của một người hay cao sau bữa tối và thỉnh thoảng thấp trước bữa trưa. */
export function sampleBook(today = new Date()): Reading[] {
  let s = 11;
  const roll = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
  const plan: { slot: SlotId; hour: number; mean: number; spread: number; often: number }[] = [
    { slot: "sang-truoc", hour: 6.3, mean: 121, spread: 26, often: 1 }, { slot: "sang-sau", hour: 9, mean: 156, spread: 34, often: 0.7 },
    { slot: "trua-truoc", hour: 11.2, mean: 92, spread: 36, often: 0.75 }, { slot: "trua-sau", hour: 13.8, mean: 158, spread: 34, often: 0.75 },
    { slot: "toi-truoc", hour: 17.8, mean: 118, spread: 26, often: 0.8 }, { slot: "toi-sau", hour: 20.3, mean: 201, spread: 42, often: 0.95 }, { slot: "ngu", hour: 22, mean: 148, spread: 34, often: 0.5 },
  ];
  const out: Reading[] = [];
  for (let day = 14; day >= 1; day -= 1) for (const p of plan) {
    const skip = roll() > p.often, v = p.mean + (roll() + roll() + roll() - 1.5) * p.spread * 1.7, shift = (roll() - 0.5) * 0.9;
    if (skip) continue;
    const at = new Date(today); at.setDate(at.getDate() - day); at.setHours(0, Math.round((p.hour + shift) * 60), 0, 0);
    out.push({ id: `mau-${day}-${p.slot}`, at: at.toISOString(), mg: Math.max(52, Math.round(v)), slot: p.slot });
  }
  return out;
}
