import { useSyncExternalStore } from "react";
import type { z } from "zod";

/** Kho nhỏ lưu trên máy: đọc qua hook, ghi ở bất cứ đâu, đồng bộ giữa các thẻ trình duyệt. Dữ liệu hỏng thì về mặc định. */
export function createStored<S extends z.ZodType>(key: string, schema: S, initial: z.infer<S>) {
  type T = z.infer<S>;
  const listeners = new Set<() => void>();
  const read = (): T => {
    try {
      const raw = localStorage.getItem(key);
      const parsed = raw === null ? null : schema.safeParse(JSON.parse(raw));
      return parsed?.success ? parsed.data : initial;
    } catch {
      return initial;
    }
  };
  let value = read();
  const emit = () => listeners.forEach((fn) => fn());
  addEventListener("storage", (e) => {
    if (e.key === key) { value = read(); emit(); }
  });
  const set = (next: T | ((prev: T) => T)) => {
    value = typeof next === "function" ? (next as (prev: T) => T)(value) : next;
    try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* bộ nhớ trình duyệt bị khóa: giữ trong phiên này */ }
    emit();
  };
  const subscribe = (fn: () => void) => { listeners.add(fn); return () => { listeners.delete(fn); }; };
  return { get: () => value, set, use: () => useSyncExternalStore(subscribe, () => value) };
}
