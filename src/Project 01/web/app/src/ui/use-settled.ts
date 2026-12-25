import { useEffect, useState } from "react";

/** Giá trị sau khi người dùng ngừng đổi `wait` ms: thanh kéo chạy mượt mà máy chủ không bị gọi dồn. */
export function useSettled<T>(value: T, wait = 90): T {
  const [settled, set] = useState(value);
  useEffect(() => { const t = setTimeout(() => set(value), wait); return () => clearTimeout(t); }, [value, wait]);
  return settled;
}
