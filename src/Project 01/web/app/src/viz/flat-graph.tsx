import { useMemo } from "react";
import { useWidth } from "./use-width";

type Node = { id: string; name: string; color: string };
type Props = { nodes: readonly Node[]; links: readonly { source: string; target: string }[]; at: ReadonlyMap<string, readonly [number, number]>; picked?: string | null; path?: readonly string[]; onPick?: (id: string) => void; label: string };

/** Đồ thị phẳng, dùng khi máy không vẽ được 3D. `at` là vị trí đã xếp sẵn, đơn vị tùy ý. */
export function FlatGraph({ nodes, links, at, picked, path = [], onPick, label }: Props) {
  const [ref, w] = useWidth(900);
  const h = Math.max(420, w * 0.72);
  const { put, degree, near } = useMemo(() => {
    const all = nodes.flatMap((n) => { const p = at.get(n.id); return p ? [p] : []; });
    const xs = all.map((p) => p[0]), ys = all.map((p) => p[1]);
    const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
    const degree = new Map<string, number>(), near = new Set<string>(picked ? [picked] : []);
    for (const l of links) { degree.set(l.source, (degree.get(l.source) ?? 0) + 1); degree.set(l.target, (degree.get(l.target) ?? 0) + 1); if (l.source === picked) near.add(l.target); if (l.target === picked) near.add(l.source); }
    const put = (id: string) => { const p = at.get(id); return p ? ([24 + ((p[0] - x0) / Math.max(1e-6, x1 - x0)) * (w - 48), 24 + ((y1 - p[1]) / Math.max(1e-6, y1 - y0)) * (h - 48)] as const) : null; };
    return { put, degree, near };
  }, [nodes, links, at, picked, w, h]);
  const strong = new Set(path), focus = strong.size > 1 ? strong : picked ? near : null;
  const named = new Set([...nodes].sort((a, b) => (degree.get(b.id) ?? 0) - (degree.get(a.id) ?? 0)).reduce<{ id: string; x: number; y: number }[]>((kept, n) => {
    const p = put(n.id);
    if (p && kept.length < 14 && kept.every((k) => Math.abs(k.y - p[1]) > 20 || Math.abs(k.x - p[0]) > 170)) kept.push({ id: n.id, x: p[0], y: p[1] });
    return kept;
  }, []).map((k) => k.id));
  return (
    <div ref={ref}>
      <svg width={w} height={h} role="img" aria-label={label}>
        {links.map((l, i) => { const a = put(l.source), b = put(l.target); return a && b ? <line key={i} x1={a[0]} y1={a[1]} x2={b[0]} y2={b[1]} stroke="var(--ink-2)" strokeOpacity={focus ? (focus.has(l.source) && focus.has(l.target) ? 0.8 : 0.06) : 0.2} /> : null; })}
        {nodes.map((n) => { const p = put(n.id); if (!p) return null; const on = !focus || focus.has(n.id); return <g key={n.id} opacity={on ? 1 : 0.2} onClick={() => onPick?.(n.id)} className="cursor-pointer"><circle cx={p[0]} cy={p[1]} r={(n.id === picked ? 7 : 4) + Math.sqrt(degree.get(n.id) ?? 0)} fill={n.color}><title>{n.name}</title></circle>{(focus ? on : named.has(n.id)) ? <text x={p[0]} y={p[1] - 12} textAnchor="middle" fontSize={13} fontWeight={600} fill="var(--ink)">{n.name.slice(0, 26)}</text> : null}</g>; })}
      </svg>
    </div>
  );
}
