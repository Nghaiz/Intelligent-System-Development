import {
  BufferGeometry, CapsuleGeometry, CatmullRomCurve3, CircleGeometry, Color, Float32BufferAttribute, LatheGeometry, Matrix4, SphereGeometry, TorusGeometry, TubeGeometry, Vector2, Vector3,
} from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { seeded } from "./motion";

/** Các khối gốc của món ăn. Mỗi khối cỡ 1, từng món nhân lên và tô màu theo bản sao. */
const flatNormalsOff = (g: BufferGeometry) => { g.computeVertexNormals(); return g; };
const white = (g: BufferGeometry) => { g.setAttribute("color", new Float32BufferAttribute(new Float32Array(g.getAttribute("position").count * 3).fill(1), 3)); return g; };
const merge = (list: BufferGeometry[]) => {
  const g = mergeGeometries(list.map((x) => { const y = x.index ? x.toNonIndexed() : x; for (const k of Object.keys(y.attributes)) if (!["position", "normal", "color"].includes(k)) y.deleteAttribute(k); return y; }));
  if (!g) throw new Error("Không ghép được hình món ăn");
  return g;
};
const paint = (g: BufferGeometry, c: string) => { const k = new Color(c); const n = g.getAttribute("position").count; const a = new Float32Array(n * 3); for (let i = 0; i < n; i += 1) a.set([k.r, k.g, k.b], i * 3); g.setAttribute("color", new Float32BufferAttribute(a, 3)); return g; };

/** Lá dài 1 theo trục x, gốc ở 0, uốn vồng và gập nhẹ theo gân giữa. */
function leaf(wide: number, bend: number, wave = 0) {
  const pos: number[] = []; const idx: number[] = []; const col: number[] = []; const U = 14; const V = 6;
  for (let i = 0; i <= U; i += 1) for (let j = 0; j <= V; j += 1) {
    const u = i / U; const v = (j / V) * 2 - 1; const w = wide * Math.sin(Math.PI * u ** 0.75) ** 0.85;
    pos.push(u, Math.sin(u * Math.PI) * bend - u * u * bend * 0.8 + Math.abs(v) * w * 0.28 + wave * Math.sin(u * 17 + v * 2) * Math.abs(v), v * w);
    const k = Math.abs(v) < 0.2 ? 1.28 : 1 - 0.1 * Math.abs(v); col.push(k, k, k);
  }
  for (let i = 0; i < U; i += 1) for (let j = 0; j < V; j += 1) { const a = i * (V + 1) + j; idx.push(a, a + 1, a + V + 1, a + 1, a + V + 2, a + V + 1); }
  const g = new BufferGeometry(); g.setAttribute("position", new Float32BufferAttribute(pos, 3)); g.setAttribute("color", new Float32BufferAttribute(col, 3)); g.setIndex(idx);
  return flatNormalsOff(g);
}

/** Tôm cong, đốt sáng tối xen nhau, có đuôi xòe. */
function shrimp() {
  const N = 40; const M = 12; const pos: number[] = []; const col: number[] = []; const idx: number[] = [];
  for (let i = 0; i <= N; i += 1) {
    const u = i / N; const a = -0.5 + u * 4.1; const spine = 0.36 + 0.04 * u; const cx = Math.cos(a) * spine; const cy = Math.sin(a) * spine;
    const seg = 0.012 * Math.abs(Math.sin(u * Math.PI * 6)); const r = (0.19 * (1 - u) ** 0.55 + 0.045) * (u < 0.06 ? 0.5 + u * 8 : 1) + seg;
    const k = 0.5 + 0.5 * Math.cos(u * Math.PI * 12);
    for (let j = 0; j <= M; j += 1) {
      const b = (j / M) * Math.PI * 2; const o = Math.cos(b) * r;
      pos.push(cx + Math.cos(a) * o, cy + Math.sin(a) * o, Math.sin(b) * r * 0.8); col.push(1, 0.78 + 0.34 * k, 0.72 + 0.4 * k);
    }
  }
  for (let i = 0; i < N; i += 1) for (let j = 0; j < M; j += 1) { const a = i * (M + 1) + j; idx.push(a, a + M + 1, a + 1, a + 1, a + M + 1, a + M + 2); }
  const g = new BufferGeometry(); g.setAttribute("position", new Float32BufferAttribute(pos, 3)); g.setAttribute("color", new Float32BufferAttribute(col, 3)); g.setIndex(idx); g.computeVertexNormals();
  const end = 3.6; const fin = (t: number) => leaf(0.34, 0.05).applyMatrix4(new Matrix4().makeScale(0.26, 0.26, 0.26)).rotateX(Math.PI / 2).rotateZ(end + Math.PI / 2 + t).translate(Math.cos(end) * 0.4, Math.sin(end) * 0.4, 0);
  return merge([g, fin(-0.35), fin(0), fin(0.35)]);
}

/** Con cá nằm nghiêng, dài 2 theo trục x, dày theo y. */
function fish() {
  const N = 30; const M = 18; const pos: number[] = []; const col: number[] = []; const idx: number[] = [];
  for (let i = 0; i <= N; i += 1) {
    const u = i / N; const h = 0.42 * Math.sin(Math.PI * Math.min(1, u * 0.9 + 0.06)) ** 0.72 + 0.03; const x = -1 + u * 1.62;
    for (let j = 0; j <= M; j += 1) {
      const b = (j / M) * Math.PI * 2; pos.push(x, Math.sin(b) * h * 0.42, Math.cos(b) * h);
      const back = 0.82 + 0.24 * Math.cos(b + 0.4); const cut = u > 0.3 && u < 0.82 && Math.sin(b) > 0.2 && Math.abs(((u * 9) % 1) - 0.5) < 0.09 ? 0.6 : 1; const k = (u < 0.24 ? 0.85 : 1) * back * cut; col.push(k, k, k);
    }
  }
  for (let i = 0; i < N; i += 1) for (let j = 0; j < M; j += 1) { const a = i * (M + 1) + j; idx.push(a, a + 1, a + M + 1, a + 1, a + M + 2, a + M + 1); }
  const g = new BufferGeometry(); g.setAttribute("position", new Float32BufferAttribute(pos, 3)); g.setAttribute("color", new Float32BufferAttribute(col, 3)); g.setIndex(idx); g.computeVertexNormals();
  const fin = (s: number, rot: number, x: number, z: number) => leaf(0.28, 0.02).scale(s, s, s).rotateY(rot).translate(x, 0.02, z);
  const eye = paint(new SphereGeometry(0.05, 10, 8), "#1a1a1a").translate(-0.78, 0.13, -0.05);
  return merge([g, fin(0.62, 0.42, 0.52, 0), fin(0.62, -0.42, 0.52, 0), fin(0.6, 0.5, -0.35, -0.3), fin(0.4, -0.7, -0.2, 0.34), eye]);
}

/** Búi sợi bún: nhiều vòng sợi xếp thành vồng thấp, bán kính 1. */
function nest(thick: number, sides: number, count: number, seed: number) {
  const rnd = seeded(seed);
  return merge(Array.from({ length: count }, () => {
    const pts: Vector3[] = []; const cx = (rnd() - 0.5) * 0.7; const cz = (rnd() - 0.5) * 0.7; const r = 0.3 + rnd() * 0.42; const a0 = rnd() * 6.28; const turn = (1.1 + rnd() * 0.9) * (rnd() > 0.5 ? 1 : -1); const lift = rnd() * 0.12; const ell = 0.55 + rnd() * 0.45;
    for (let i = 0; i <= 16; i += 1) {
      const a = a0 + (i / 16) * Math.PI * 2 * turn; let x = cx + Math.cos(a) * r; let z = cz + Math.sin(a) * r * ell; const d = Math.hypot(x, z); if (d > 0.93) { x *= 0.93 / d; z *= 0.93 / d; }
      pts.push(new Vector3(x, lift + 0.2 * (1 - d * d) + 0.05 * Math.sin(i * 1.7 + a0), z));
    }
    return white(new TubeGeometry(new CatmullRomCurve3(pts), 72, thick, sides));
  }));
}

const lathe = (p: readonly (readonly [number, number])[], seg = 64) => new LatheGeometry(p.map(([x, y]) => new Vector2(x, y)), seg);
/** Múi: phần sáu quả cầu; vỏ và ruột tách riêng để tô hai màu. */
const wedgeSkin = () => new SphereGeometry(1, 14, 18, 0, Math.PI / 3);
const wedgeFace = () => merge([0, Math.PI / 3].map((a, i) => white(new CircleGeometry(0.985, 20, -Math.PI / 2, Math.PI).rotateY(i ? Math.PI - a : Math.PI).translate(0, 0, 0))));

function corn() {
  const list: BufferGeometry[] = []; const rnd = seeded(5);
  for (let i = 0; i < 30; i += 1) {
    const u = (i + 0.5) / 30; const r = 0.27 * Math.sin(Math.PI * (0.12 + u * 0.8)) ** 0.5; const n = 13;
    for (let j = 0; j < n; j += 1) { const a = (j / n) * 6.2832 + (i % 2) * 0.12; list.push(paint(new SphereGeometry(0.05, 7, 5).scale(0.62, 1, 1.12), rnd() > 0.86 ? "#fff3bf" : "#ffffff").translate(-0.95 + u * 1.9, Math.cos(a) * r, Math.sin(a) * r)); }
  }
  return merge(list);
}

export const SHAPES = {
  ball: () => white(new SphereGeometry(1, 20, 14)),
  grain: () => white(new SphereGeometry(1, 8, 6)),
  slab: () => white(new RoundedBoxGeometry(1, 1, 1, 3, 0.16)),
  stick: () => white(new CapsuleGeometry(0.5, 1, 6, 12).scale(1, 0.5, 1)),
  ring: () => white(new TorusGeometry(0.74, 0.26, 12, 26).rotateX(Math.PI / 2)),
  thin: () => white(new TorusGeometry(0.8, 0.2, 7, 14).rotateX(Math.PI / 2)),
  coin: () => white(lathe([[0.001, -0.5], [0.9, -0.5], [0.98, -0.42], [1, -0.3], [1, 0.3], [0.98, 0.42], [0.9, 0.5], [0.001, 0.5]], 32)),
  dome: () => white(new SphereGeometry(1, 28, 14, 0, Math.PI * 2, 0, Math.PI / 2)),
  face: () => white(new CircleGeometry(1, 32).rotateX(-Math.PI / 2)),
  pear: () => white(lathe(Array.from({ length: 33 }, (_, i) => { const u = i / 32; const a = -Math.PI / 2 + u * Math.PI; return [Math.max(0.001, Math.cos(a) * (u < 0.45 ? 1 : 1 - 0.5 * Math.sin(((u - 0.45) / 0.55) * Math.PI * 0.62))), Math.sin(a) * (u < 0.5 ? 0.95 : 1.42)] as const; }), 40)),
  leaf: () => leaf(0.24, 0.16), broad: () => leaf(0.4, 0.2, 0.02), curl: () => leaf(0.5, 0.42, 0.05),
  shrimp, fish, corn, wedgeSkin: () => white(wedgeSkin()), wedgeFace,
  noodle: () => nest(0.027, 7, 26, 3), ribbon: () => nest(0.042, 4, 20, 8), glassy: () => nest(0.02, 6, 30, 12),
} satisfies Record<string, () => BufferGeometry>;
export type ShapeName = keyof typeof SHAPES;

const made = new Map<ShapeName, BufferGeometry>();
export function shape(name: ShapeName) {
  let g = made.get(name);
  if (!g) { g = SHAPES[name](); made.set(name, g); }
  return g;
}

/** Đồ đựng, dày và bo miệng; đáy ở y = 0. */
export const VESSELS = {
  plate: lathe([[0.001, 0.03], [0.5, 0.03], [0.52, 0], [0.6, 0], [0.62, 0.04], [0.86, 0.13], [1.06, 0.2], [1.1, 0.22], [1.1, 0.25], [1.06, 0.255], [0.88, 0.19], [0.74, 0.125], [0.6, 0.1], [0.001, 0.095]], 80),
  bowl: lathe([[0.001, 0.05], [0.36, 0.05], [0.37, 0], [0.45, 0], [0.47, 0.08], [0.68, 0.22], [0.86, 0.44], [0.96, 0.68], [0.985, 0.72], [0.96, 0.735], [0.93, 0.7], [0.82, 0.46], [0.64, 0.26], [0.4, 0.14], [0.001, 0.12]], 80),
  tray: lathe([[0.001, -0.14], [3.15, -0.14], [3.3, -0.06], [3.36, 0.1], [3.33, 0.14], [3.27, 0.13], [3.2, 0.03], [3.12, 0], [0.001, 0]], 128),
  glass: lathe([[0.001, 0], [0.3, 0], [0.33, 0.03], [0.4, 1.1], [0.37, 1.1], [0.31, 0.07], [0.001, 0.06]], 56),
  milk: lathe([[0.001, 0.07], [0.305, 0.07], [0.36, 0.88], [0.001, 0.88]], 56),
  cup: lathe([[0.001, 0], [0.32, 0], [0.35, 0.03], [0.47, 0.62], [0.5, 0.64], [0.5, 0.67], [0.45, 0.67], [0.43, 0.6], [0.001, 0.56]], 56),
} as const;
export type VesselName = keyof typeof VESSELS;
