import { useInView, useReducedMotion } from "motion/react";
import { useEffect, useRef } from "react";
import { usePatients } from "@/api/hooks";
import { TONE_HEX } from "@/lib/tone";
import { useWidth } from "@/viz/use-width";

const H = 440;
const WELL = TONE_HEX.sky.strong, SICK = "#E0603F";
/** Số ngẫu nhiên cố định theo chỉ số, để các chấm trùng trị số không chồng khít lên nhau. */
const shake = (i: number, k: number) => { const s = Math.sin(i * 12.9898 + k * 78.233) * 43758.5453; return s - Math.floor(s) - 0.5; };

/** Mỗi chấm một hồ sơ có thật, đặt theo HbA1c và đường huyết; các chấm bay về chỗ khi cuộn tới. */
export function PatientDots() {
  const { data } = usePatients();
  const [ref, w] = useWidth(600);
  const canvas = useRef<HTMLCanvasElement>(null);
  const seen = useInView(canvas, { once: true, amount: 0.3 });
  const calm = useReducedMotion();
  useEffect(() => {
    const el = canvas.current, ctx = el?.getContext("2d");
    if (!el || !ctx || !data || !seen) return;
    const dpr = Math.min(2, devicePixelRatio);
    el.width = w * dpr; el.height = H * dpr;
    const dots = data.points.map(([a1c, glucose, , , , sick], i) => ({
      x: 12 + ((a1c - 3.5) / 5.5) * (w - 24) + shake(i, 1) * w * 0.045, y: H - 12 - ((glucose - 70) / 235) * (H - 24) + shake(i, 2) * 30, sick: sick === 1, wait: Math.abs(shake(i, 3)) * 0.8,
    })).sort((a, b) => Number(a.sick) - Number(b.sick));
    const start = performance.now();
    let frame = 0;
    const draw = (now: number) => {
      const t = calm ? 9 : (now - start) / 1100;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, H);
      for (const d of dots) {
        const k = 1 - (1 - Math.min(1, Math.max(0, t - d.wait))) ** 4;
        ctx.globalAlpha = k * (d.sick ? 0.95 : 0.8);
        ctx.fillStyle = d.sick ? SICK : WELL;
        ctx.beginPath();
        ctx.arc(d.x, H - (H - d.y) * k, d.sick ? 3.4 : 2.6, 0, 7);
        ctx.fill();
      }
      if (t < 1.5) frame = requestAnimationFrame(draw);
    };
    frame = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(frame);
  }, [data, seen, w, calm]);
  return (
    <figure className="min-w-0">
      <div ref={ref}><canvas ref={canvas} style={{ width: w, height: H }} role="img" aria-label="Bốn nghìn hồ sơ rải theo HbA1c và đường huyết, người mắc bệnh nằm ở góc cao" /></div>
      <figcaption className="mt-3 flex flex-wrap lg:pr-10 justify-between gap-x-6 text-base font-normal">
        <span>HbA1c tăng sang phải, đường huyết tăng lên trên</span>
        <span className="flex items-center gap-2"><span aria-hidden className="size-3 rounded-full" style={{ background: SICK }} />có bệnh<span aria-hidden className="ml-3 size-3 rounded-full" style={{ background: WELL }} />không bệnh</span>
      </figcaption>
    </figure>
  );
}
