import { useReducedMotion } from "motion/react";
import { useEffect, useMemo, useRef } from "react";
import { TONE_HEX, type Tone } from "@/lib/tone";
import { cn } from "@/lib/utils";
import { useWidth } from "./use-width";

export type Cluster = { id: string; label: string; count: number; tone: Tone; /** Tâm cụm theo tỉ lệ khung: [ngang, dọc]. */ at: readonly [number, number] };
type Props = { clusters: readonly Cluster[]; /** Mỗi chấm là bao nhiêu mục. */ per: number; format: (n: number) => string; /** Những mục đang nổi lên, theo thứ tự: id cụm và một khóa để chọn chấm. */ hits?: readonly { cluster: string; key: string }[]; busy?: boolean; label: string; className?: string };

const GOLDEN = Math.PI * (3 - Math.sqrt(5));
const hash = (s: string) => { let h = 7; for (let i = 0; i < s.length; i += 1) h = (h * 31 + s.charCodeAt(i)) | 0; return Math.abs(h); };

/** Kho tài liệu vẽ thành các đĩa chấm, mỗi nguồn một đĩa. Khi tìm, sóng quét qua mọi chấm; chấm trúng phóng to và mang số thứ tự. */
export function DotField({ clusters, per, format, hits = [], busy = false, label, className }: Props) {
  const [ref, w] = useWidth(800);
  const canvas = useRef<HTMLCanvasElement>(null);
  const calm = useReducedMotion();
  const live = useRef({ busy, wave: 0, grown: new Map<number, number>() });
  live.current.busy = busy;
  const gap = Math.max(5.2, Math.min(9.6, w / 92));

  const { dots, lit, reach } = useMemo(() => {
    const dots: { x: number; y: number; c: number; r: number }[] = [];
    const first = new Map<string, readonly [number, number]>();
    clusters.forEach((c, ci) => {
      const n = Math.max(1, Math.round(c.count / per));
      first.set(c.id, [dots.length, n]);
      for (let i = 0; i < n; i += 1) { const r = gap * Math.sqrt(i + 0.5) * 0.98, a = i * GOLDEN; dots.push({ x: Math.cos(a) * r, y: Math.sin(a) * r, c: ci, r: gap * 0.4 }); }
    });
    const lit = new Map<number, { n: number; dx: number; dy: number }>();
    const reach = new Map<string, number>();
    hits.forEach((hit, i) => {
      const [from, n] = first.get(hit.cluster) ?? [0, 0];
      if (!n) return;
      const mates = hits.filter((x) => x.cluster === hit.cluster).length, order = hits.slice(0, i).filter((x) => x.cluster === hit.cluster).length;
      let at = from + (hash(hit.key) % n);
      for (let k = 1; lit.has(at) && k < n; k += 1) at = from + ((hash(hit.key) + k) % n);
      const d = dots[at];
      if (!d) return;
      // Đĩa nhỏ mà nhiều đoạn trúng thì các số xếp thành một chùm quanh tâm, không đè nhau
      const crowd = mates > 1 && gap * Math.sqrt(n) < mates * 22;
      const r = crowd ? 21 * Math.sqrt(order + (mates < 4 ? 0.6 : 0.3)) : 0, a = order * GOLDEN;
      if (crowd) reach.set(hit.cluster, 21 * Math.sqrt(mates) + 18);
      lit.set(at, { n: i + 1, dx: crowd ? Math.cos(a) * r - d.x : 0, dy: crowd ? Math.sin(a) * r - d.y : 0 });
    });
    return { dots, lit, reach };
  }, [clusters, per, gap, hits]);

  useEffect(() => {
    const el = canvas.current, g = el?.getContext("2d"), host = el?.parentElement;
    if (!el || !g || !host) return;
    let raf = 0, seen = true, t0 = performance.now(), prev = t0, H = host.clientHeight;
    const fit = () => { H = host.clientHeight; const k = Math.min(2, devicePixelRatio); el.width = Math.round(w * k); el.height = Math.round(H * k); g.setTransform(k, 0, 0, k, 0, 0); };
    const draw = (now: number) => {
      const t = (now - t0) / 1000, dt = Math.min(0.05, (now - prev) / 1000), s = live.current;
      prev = now;
      s.wave += ((s.busy ? 1 : 0) - s.wave) * (calm ? 1 : 1 - Math.exp(-5 * dt));
      g.clearRect(0, 0, w, H);
      let moving = s.wave > 0.01;
      const top: { x: number; y: number; r: number; n: number; tone: Tone }[] = [];
      const dim = lit.size && !s.busy ? 0.42 : 1;
      dots.forEach((d, i) => {
        const c = clusters[d.c]; if (!c) return;
        const x = c.at[0] * w + d.x, y = c.at[1] * H + d.y, up = lit.get(i);
        const goal = up && !s.busy ? 1 : 0, was = s.grown.get(i) ?? 0, k = calm ? goal : was + (goal - was) * (1 - Math.exp(-9 * dt));
        if (Math.abs(goal - k) > 0.004) moving = true;
        if (k > 0.004) { s.grown.set(i, k); top.push({ x: x + (up?.dx ?? 0) * k, y: y + (up?.dy ?? 0) * k, r: d.r + k * 14, n: up?.n ?? 0, tone: c.tone }); return; }
        s.grown.delete(i);
        const breath = calm ? 0 : Math.sin(t * 0.9 + (x + y) * 0.012) * 0.13;
        const sweep = s.wave * Math.max(0, Math.sin(t * 5 - Math.hypot(x, y - H * 0.4) * 0.016)) ** 4;
        g.globalAlpha = dim; g.fillStyle = sweep > 0.4 ? TONE_HEX[c.tone].deep : TONE_HEX[c.tone].strong;
        g.beginPath(); g.arc(x, y, d.r * (1 + breath + sweep * 0.8), 0, 7); g.fill();
      });
      g.globalAlpha = 1; g.textAlign = "center"; g.textBaseline = "middle"; g.font = '700 16px "Bricolage Grotesque Variable", sans-serif';
      for (const p of top) { g.fillStyle = TONE_HEX[p.tone].deep; g.beginPath(); g.arc(p.x, p.y, p.r, 0, 7); g.fill(); if (p.n && p.r > 11) { g.fillStyle = "#fff"; g.fillText(String(p.n), p.x, p.y + 1); } }
      if (seen && (!calm || moving)) raf = requestAnimationFrame(draw);
    };
    const go = () => { cancelAnimationFrame(raf); prev = performance.now(); raf = requestAnimationFrame(draw); };
    fit(); go();
    const ro = new ResizeObserver(() => { fit(); go(); }), io = new IntersectionObserver(([e]) => { seen = e?.isIntersecting ?? true; if (seen) go(); });
    ro.observe(host); io.observe(host);
    return () => { cancelAnimationFrame(raf); ro.disconnect(); io.disconnect(); };
  }, [dots, lit, clusters, w, calm, busy]);

  return (
    <div ref={ref} role="img" aria-label={label} className={cn("relative size-full", className)}>
      <canvas ref={canvas} className="absolute inset-0 size-full max-w-none" />
      {clusters.map((c) => {
        const r = Math.max(reach.get(c.id) ?? 0, gap * Math.sqrt(Math.max(1, Math.round(c.count / per))));
        const big = r > 110;
        return (
          <p key={c.id} aria-hidden className={cn("absolute w-max -translate-x-1/2 text-center text-sm leading-tight", big && "rounded-lg bg-(--paint)/88 px-3 py-1.5")} style={{ transition: "top 260ms var(--ease-out)", left: `${c.at[0] * 100}%`, top: `calc(${c.at[1] * 100}% + ${r + 8}px)` }}>
            <b className="font-semibold">{c.label}</b><br /><span className="text-ink-2">{format(c.count)}</span>
          </p>
        );
      })}
    </div>
  );
}
