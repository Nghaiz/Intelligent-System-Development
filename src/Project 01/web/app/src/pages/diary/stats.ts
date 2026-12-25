import { a1cFromMean } from "@/lib/health";
import { HIGH, LOW, type Reading, SLOTS, type SlotId, slotLabel } from "./book";

export const inDays = (list: readonly Reading[], days: number, now = Date.now()) => list.filter((r) => now - Date.parse(r.at) <= days * 864e5).sort((a, b) => a.at.localeCompare(b.at));

export function summary(list: readonly Reading[]) {
  const n = list.length || 1, mean = list.reduce((s, r) => s + r.mg, 0) / n;
  const low = list.filter((r) => r.mg < LOW).length, high = list.filter((r) => r.mg > HIGH).length;
  return { n: list.length, mean, a1c: a1cFromMean(mean), low: low / n, high: high / n, inside: (list.length - low - high) / n };
}

export type Habit = { slot: SlotId; kind: "high" | "low"; hits: number; of: number };
/** Khung giờ hay lệch: đo từ 3 lần trở lên, và ít nhất 40 % số lần cao, hoặc 2 lần thấp chiếm từ 15 %. */
export function habits(list: readonly Reading[]): Habit[] {
  return SLOTS.flatMap(({ id }) => {
    const mine = list.filter((r) => r.slot === id), of = mine.length;
    if (of < 3) return [];
    const high = mine.filter((r) => r.mg > HIGH).length, low = mine.filter((r) => r.mg < LOW).length;
    const out: Habit[] = [];
    if (high / of >= 0.4) out.push({ slot: id, kind: "high", hits: high, of });
    if (low >= 2 && low / of >= 0.15) out.push({ slot: id, kind: "low", hits: low, of });
    return out;
  }).sort((a, b) => (a.kind === b.kind ? b.hits / b.of - a.hits / a.of : a.kind === "low" ? -1 : 1));
}

export const quantile = (sorted: readonly number[], q: number) => { const at = (sorted.length - 1) * q, i = Math.floor(at); const a = sorted[i] ?? 0; return a + ((sorted[i + 1] ?? a) - a) * (at - i); };

export function downloadCsv(list: readonly Reading[], sample: boolean) {
  const rows = list.map((r) => { const d = new Date(r.at); return [d.toLocaleDateString("vi-VN"), d.toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit" }), slotLabel(r.slot), r.mg, (r.mg / 18.0182).toFixed(1), ...(sample ? ["dữ liệu mẫu"] : [])].join(","); });
  const blob = new Blob(["\ufeff", ["Ngày,Giờ,Lúc đo,mg/dL,mmol/L" + (sample ? ",Ghi chú" : ""), ...rows].join("\r\n")], { type: "text/csv;charset=utf-8" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = `so-duong-huyet-${sample ? "mau-" : ""}${new Date().toISOString().slice(0, 10)}.csv`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
