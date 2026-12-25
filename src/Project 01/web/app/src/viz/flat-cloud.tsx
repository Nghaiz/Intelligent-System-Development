import { useEffect, useRef } from "react";
import { num } from "@/lib/format";
import { useWidth } from "./use-width";

type Props = { points: readonly { x: number; y: number; color: string }[]; xLabel: string; yLabel: string; label: string; height?: number };

/** Đám điểm phẳng trên hai trục, dùng khi máy không vẽ được 3D. */
export function FlatCloud({ points, xLabel, yLabel, label, height = 520 }: Props) {
  const [ref, w] = useWidth(800);
  const canvas = useRef<HTMLCanvasElement>(null);
  const xs = points.map((p) => p.x), ys = points.map((p) => p.y);
  const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  useEffect(() => {
    const el = canvas.current, g = el?.getContext("2d");
    if (!el || !g) return;
    const k = Math.min(2, devicePixelRatio);
    el.width = w * k; el.height = height * k; g.setTransform(k, 0, 0, k, 0, 0); g.clearRect(0, 0, w, height); g.globalAlpha = 0.65;
    points.forEach((p, i) => { g.fillStyle = p.color; g.beginPath(); g.arc(60 + ((p.x - x0) / Math.max(1e-9, x1 - x0)) * (w - 80) + Math.sin(i * 12.9898) * 7, height - 56 - ((p.y - y0) / Math.max(1e-9, y1 - y0)) * (height - 80) + Math.cos(i * 78.233) * 7, 3.2, 0, 7); g.fill(); });
  }, [points, w, height, x0, x1, y0, y1]);
  return (
    <div ref={ref} role="img" aria-label={label} className="relative" style={{ height }}>
      <canvas ref={canvas} className="absolute inset-0 size-full max-w-none" />
      <p className="absolute right-4 bottom-0 left-[60px] flex justify-between text-sm text-ink-2"><span>{num(x0, 1)}</span><span className="font-semibold text-ink">{xLabel}</span><span>{num(x1, 1)}</span></p>
      <p className="absolute top-0 left-0 text-sm text-ink-2">{num(y1, 0)}<b className="ml-2 font-semibold text-ink">{yLabel}</b></p><p className="absolute bottom-12 left-0 text-sm text-ink-2">{num(y0, 0)}</p>
    </div>
  );
}
