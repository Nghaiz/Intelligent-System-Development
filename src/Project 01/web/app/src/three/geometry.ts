import { BufferGeometry, CylinderGeometry, ExtrudeGeometry, Float32BufferAttribute, LatheGeometry, Matrix4, Quaternion, Shape, Vector2, Vector3, type Curve } from "three";

/** Nửa bề dày hồng cầu theo Evans và Fung (1972), x là bán kính đã chia cho đường kính. */
const half = (x: number) => Math.sqrt(Math.max(0, 1 - 4 * x * x)) * (0.0518 + 2.0026 * x * x - 4.491 * x ** 4);

/** Hồng cầu lõm hai mặt, đường kính 1; giữa mỏng nên màu nhạt hơn vành. */
export function redCell(seg = 36, n = 13) {
  const p: Vector2[] = [];
  for (let i = 0; i <= n; i += 1) { const x = 0.5 * Math.sin((i / n) * (Math.PI / 2)); p.push(new Vector2(x, -half(x) * 1.08)); }
  for (let i = n - 1; i >= 0; i -= 1) { const x = 0.5 * Math.sin((i / n) * (Math.PI / 2)); p.push(new Vector2(x, half(x) * 1.08)); }
  const g = new LatheGeometry(p, seg);
  const pos = g.getAttribute("position");
  const col: number[] = [];
  for (let i = 0; i < pos.count; i += 1) {
    const r = Math.hypot(pos.getX(i), pos.getZ(i)) * 2;
    const k = Math.max(0, 1 - r / 0.62) ** 1.2;
    col.push(1 + 0.06 * k, 1 + 0.55 * k, 1 + 0.5 * k);
  }
  g.setAttribute("color", new Float32BufferAttribute(col, 3));
  return g;
}

/** Vị trí và hướng của điểm bám thứ i trên mặt hồng cầu, rải đều bằng góc vàng. */
export function cellSites(count: number) {
  const up = new Vector3(0, 0, 1);
  return Array.from({ length: count }, (_, i) => {
    const a = i * 2.39996 + 0.4;
    const face = i % 3 === 2 ? 0 : i % 3 === 0 ? 1 : -1; // vành, mặt trên, mặt dưới
    const x = face === 0 ? 0.49 : 0.33 + 0.05 * Math.sin(i * 5.1);
    const y = face * half(x) * 1.08;
    const n = face === 0 ? new Vector3(Math.cos(a), 0, Math.sin(a)) : new Vector3(Math.cos(a) * 0.35, face, Math.sin(a) * 0.35).normalize();
    const q = new Quaternion().setFromUnitVectors(up, n);
    return new Matrix4().compose(new Vector3(Math.cos(a) * x, y, Math.sin(a) * x).addScaledVector(n, 0.02), q, new Vector3(1, 1, 1));
  });
}

/** Tinh thể đường: lăng trụ sáu cạnh vát mép, bán kính 1, trục theo z. */
export function hexCrystal(depth = 0.7, bevel = 0.18) {
  const s = new Shape();
  for (let i = 0; i < 6; i += 1) {
    const a = (i / 6) * Math.PI * 2; const r = 1 - bevel;
    if (i) s.lineTo(Math.cos(a) * r, Math.sin(a) * r); else s.moveTo(r, 0);
  }
  s.closePath();
  const g = new ExtrudeGeometry(s, { depth, bevelEnabled: true, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 3, curveSegments: 1 });
  g.translate(0, 0, -depth / 2);
  return g;
}

export type Frame = { p: Vector3; t: Vector3; n: Vector3; b: Vector3 };

/** Khung tọa độ dọc đường cong, trục n luôn quay về phía `toward`, nên khe mở không bị xoắn. */
export function framesToward(curve: Curve<Vector3>, steps: number, toward: Vector3): Frame[] {
  return curve.getSpacedPoints(steps).map((p, i) => {
    const t = curve.getTangentAt(i / steps).normalize();
    const n = toward.clone().addScaledVector(t, -toward.dot(t)).normalize();
    return { p, t, n, b: t.clone().cross(n) };
  });
}

/** Một lớp thành ống có bề dày, xẻ dọc: `gap(u)` là góc mở tại vị trí u, mép xẻ bo tròn. */
export function slitTube(frames: Frame[], rIn: number, rOut: number, gap: (u: number) => number, arc = 44, lip = 8) {
  const mid = (rIn + rOut) / 2; const h = (rOut - rIn) / 2;
  const pos: number[] = []; const idx: number[] = []; const uv: number[] = [];
  const ring = 2 * (arc + 1) + 2 * (lip - 1);
  frames.forEach((f, i) => {
    const u = i / (frames.length - 1);
    const g = gap(u) / 2; const a0 = g; const a1 = Math.PI * 2 - g;
    const put = (a: number, r: number, k: number) => {
      const c = Math.cos(a) * r; const s = Math.sin(a) * r;
      pos.push(f.p.x + f.n.x * c + f.b.x * s, f.p.y + f.n.y * c + f.b.y * s, f.p.z + f.n.z * c + f.b.z * s);
      uv.push(u, k / ring);
    };
    let k = 0;
    for (let j = 0; j <= arc; j += 1) put(a0 + ((a1 - a0) * j) / arc, rOut, k++);
    for (let j = 1; j < lip; j += 1) { const q = (j / lip) * Math.PI; put(a1 + (Math.sin(q) * h) / mid, mid + Math.cos(q) * h, k++); }
    for (let j = 0; j <= arc; j += 1) put(a1 + ((a0 - a1) * j) / arc, rIn, k++);
    for (let j = 1; j < lip; j += 1) { const q = (j / lip) * Math.PI; put(a0 - (Math.sin(q) * h) / mid, mid - Math.cos(q) * h, k++); }
  });
  for (let i = 0; i < frames.length - 1; i += 1) {
    for (let j = 0; j < ring; j += 1) {
      const a = i * ring + j; const b = i * ring + ((j + 1) % ring); const c = a + ring; const d = b + ring;
      idx.push(a, b, c, b, d, c);
    }
  }
  const geo = new BufferGeometry();
  geo.setAttribute("position", new Float32BufferAttribute(pos, 3));
  geo.setAttribute("uv", new Float32BufferAttribute(uv, 2));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  return geo;
}

/** Thanh nối từ a tới b, dùng với hình trụ cao 1 đặt giữa gốc. */
const Y = new Vector3(0, 1, 0);
const dir = new Vector3(); const midp = new Vector3(); const quat = new Quaternion(); const scl = new Vector3();
export function between(m: Matrix4, a: Vector3, b: Vector3, radius: number) {
  dir.subVectors(b, a);
  const len = dir.length() || 1e-6;
  return m.compose(midp.addVectors(a, b).multiplyScalar(0.5), quat.setFromUnitVectors(Y, dir.divideScalar(len)), scl.set(radius, len, radius));
}
export const rod = (seg = 10) => new CylinderGeometry(1, 1, 1, seg, 1, true);
