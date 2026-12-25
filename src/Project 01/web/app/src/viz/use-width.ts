import { useCallback, useState } from "react";

/** Bề rộng thật của khung, để SVG vẽ đúng điểm ảnh và chữ không bị co. */
export function useWidth(initial = 640) {
  const [width, setWidth] = useState(initial);
  const ref = useCallback((el: HTMLElement | null) => {
    if (!el) return;
    const watch = new ResizeObserver(([e]) => { if (e) setWidth(Math.max(240, Math.round(e.contentRect.width))); });
    watch.observe(el);
    return () => watch.disconnect();
  }, []);
  return [ref, width] as const;
}
