import { Vector3 } from "three";
import { seeded } from "./motion";

export type Spot = { id: string; p: Vector3; r: number };

/** Xếp đồ thị ba chiều: nút đẩy nhau, cạnh kéo lại, mọi thứ rơi nhẹ về giữa. `known` là vị trí cũ, giữ để đồ thị không nhảy khi thêm nút. */
export function layout(nodes: { id: string; r: number }[], links: { source: string; target: string }[], known: Map<string, Vector3>, flat = 0.62, wide = 1.55): Spot[] {
  const rnd = seeded(17);
  const index = new Map(nodes.map((n, i) => [n.id, i]));
  const edges = links.flatMap((l) => {
    const a = index.get(l.source); const b = index.get(l.target);
    return a === undefined || b === undefined || a === b ? [] : [[a, b] as const];
  });
  const degree = new Array<number>(nodes.length).fill(0);
  for (const [a, b] of edges) { degree[a]! += 1; degree[b]! += 1; }
  const n = nodes.length;
  const x = new Float32Array(n); const y = new Float32Array(n); const z = new Float32Array(n);
  const vx = new Float32Array(n); const vy = new Float32Array(n); const vz = new Float32Array(n);
  let warm = 0;
  nodes.forEach((node, i) => {
    const old = known.get(node.id);
    if (old) { x[i] = old.x; y[i] = old.y; z[i] = old.z; warm += 1; return; }
    const a = i * 2.39996; const h = 1 - (2 * (i + 0.5)) / n; const s = Math.sqrt(1 - h * h); const R = 3 + n ** 0.4;
    x[i] = Math.cos(a) * s * R + rnd(); y[i] = h * R; z[i] = Math.sin(a) * s * R;
  });
  // cụm nhỏ đứng riêng bị kéo vào mạnh hơn, để cụm chính được chiếm khung
  const root = nodes.map((_, i) => i);
  const find = (i: number): number => { while (root[i] !== i) { root[i] = root[root[i]!]!; i = root[i]!; } return i; };
  for (const [a, b] of edges) root[find(a)] = find(b);
  const bulk = new Map<number, number>();
  nodes.forEach((_, i) => bulk.set(find(i), (bulk.get(find(i)) ?? 0) + 1));
  const pull = nodes.map((_, i) => { const c = bulk.get(find(i)) ?? 1; return c < 8 ? 2.6 : c < n * 0.4 ? 1.7 : 1; });
  const steps = warm > n * 0.6 ? 90 : 260;
  for (let step = 0; step < steps; step += 1) {
    const heat = (1 - step / steps) * (warm > n * 0.6 ? 0.4 : 1) + 0.02;
    for (let i = 0; i < n; i += 1) {
      for (let j = i + 1; j < n; j += 1) {
        let dx = x[i]! - x[j]!; let dy = y[i]! - y[j]!; let dz = z[i]! - z[j]!;
        let d2 = dx * dx + dy * dy + dz * dz;
        if (d2 < 0.01) { dx = rnd() - 0.5; dy = rnd() - 0.5; dz = rnd() - 0.5; d2 = 0.05; }
        const gap = nodes[i]!.r + nodes[j]!.r + 0.35;
        const f = (0.42 / d2 + (d2 < gap * gap ? 0.5 * (gap / Math.sqrt(d2) - 1) : 0)) * heat;
        vx[i]! += dx * f; vy[i]! += dy * f; vz[i]! += dz * f; vx[j]! -= dx * f; vy[j]! -= dy * f; vz[j]! -= dz * f;
      }
    }
    for (const [a, b] of edges) {
      const dx = x[b]! - x[a]!; const dy = y[b]! - y[a]!; const dz = z[b]! - z[a]!;
      const d = Math.hypot(dx, dy, dz) || 0.01;
      const want = 1.1 + nodes[a]!.r + nodes[b]!.r;
      const f = (((d - want) / d) * 0.34 * heat) / Math.min(6, Math.max(1, Math.sqrt(Math.min(degree[a]!, degree[b]!))));
      const wa = degree[b]! / (degree[a]! + degree[b]!); const wb = 1 - wa;
      vx[a]! += dx * f * wa; vy[a]! += dy * f * wa; vz[a]! += dz * f * wa; vx[b]! -= dx * f * wb; vy[b]! -= dy * f * wb; vz[b]! -= dz * f * wb;
    }
    for (let i = 0; i < n; i += 1) {
      const g = 0.04 * heat * pull[i]!;
      vx[i]! -= (x[i]! * g) / wide; vy[i]! -= y[i]! * g * 1.25; vz[i]! -= (z[i]! * g) / flat;
      vx[i]! *= 0.62; vy[i]! *= 0.62; vz[i]! *= 0.62;
      const v = Math.hypot(vx[i]!, vy[i]!, vz[i]!); const cap = v > 1.2 ? 1.2 / v : 1;
      x[i]! += vx[i]! * cap; y[i]! += vy[i]! * cap; z[i]! += vz[i]! * cap;
    }
  }
  // đưa về giữa rồi co cho gần hết các nút nằm trong khung cao 10, rộng 10 * wide
  const mid = (v: Float32Array) => { const s = Float32Array.from(v).sort(); return ((s[Math.floor(n * 0.03)] ?? 0) + (s[Math.ceil(n * 0.97) - 1] ?? 0)) / 2; };
  const [cx, cy, cz] = [mid(x), mid(y), mid(z)];
  const reach = Array.from(x, (_, i) => Math.max(Math.abs(x[i]! - cx) / wide, Math.abs(y[i]! - cy))).sort((a, b) => a - b);
  const k = n < 3 ? 1 : 5 / Math.max(2, reach[Math.ceil(n * 0.985) - 1] ?? 5);
  return nodes.map((node, i) => ({ id: node.id, r: Math.min(0.62, node.r * Math.max(0.55, k)), p: new Vector3((x[i]! - cx) * k, (y[i]! - cy) * k, (z[i]! - cz) * k) }));
}
