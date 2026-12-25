import { useThree } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import { BufferGeometry, CatmullRomCurve3, Color, IcosahedronGeometry, Matrix4, Quaternion, TubeGeometry, Vector3, type InstancedMesh, type Mesh } from "three";
import { eag } from "@/lib/health";
import { cellSites, framesToward, hexCrystal, redCell, slitTube, type Frame } from "../geometry";
import { soft } from "../materials";
import { clamp, seeded, smooth, usePointer, useTick } from "../motion";
import { TONES } from "../palette";
import { Stage } from "../Stage";

/**
 * Đoạn động mạch xẻ dọc, hồng cầu trôi bên trong.
 * Mỗi hồng cầu mang số tinh thể đường đúng bằng HbA1c (phần trăm hemoglobin gắn đường);
 * số tinh thể trôi tự do đúng bằng đường huyết trung bình (mg/dL) tính theo ADAG.
 */
export type BloodFlowProps = { a1c: number; interactive?: boolean };

const CELLS = 185;
const SITES = 15;
const FREE = 380;
const R = 1.62; // lòng mạch
const STEPS = 220;
const BEAT = 0.86; // giây mỗi nhịp, khoảng 70 lần một phút
const WIDE = [[-15, -4.4, -9], [-9, -2.9, -6], [-3.4, -1.9, -2.6], [2, -1.2, 0], [6.4, 0.2, 1], [10.6, 2.9, 0], [16, 6.6, -3]] as const;
const TALL = [[7, 9.5, -9], [3.4, 5.6, -5], [1.7, 2.6, -2], [0.6, 0, -0.4], [-1.4, -1.8, 0], [-5, -2.7, -0.6], [-12, -3.5, -3]] as const;

type Cell = { s: number; x: number; y: number; vx: number; vy: number; size: number; q: Quaternion; axis: Vector3; w: number; jitter: number };

export default function BloodFlow({ a1c, interactive = true }: BloodFlowProps) {
  return (
    <Stage label={`Đoạn mạch máu cắt mở, hồng cầu trôi bên trong, HbA1c ${a1c.toFixed(1)}%`} still="BloodFlow" fov={32} camera={[0, 0, 15]} span={9} light={1} bounce={TONES.sky.soft} sun={[-3, 9, 9]}>
      <Vessel a1c={a1c} interactive={interactive} />
    </Stage>
  );
}

function Vessel({ a1c, interactive }: { a1c: number; interactive: boolean }) {
  const tall = useThree((s) => s.size.width / s.size.height < 1.05);
  const cells = useRef<InstancedMesh>(null);
  const bound = useRef<InstancedMesh>(null);
  const free = useRef<InstancedMesh>(null);
  const { aim, ref: pointer } = usePointer();
  const now = useRef(4);

  const { frames, length, walls, veins } = useMemo(() => {
    const curve = new CatmullRomCurve3((tall ? TALL : WIDE).map(([x, y, z]) => new Vector3(x, y, z)), false, "centripetal");
    const toward = tall ? new Vector3(0.35, 0.35, 1) : new Vector3(-0.1, 0.62, 1);
    const frames = framesToward(curve, STEPS, toward.normalize());
    const open = (u: number) => smooth(0.2, 0.4, u) * (1 - smooth(0.8, 0.97, u));
    const gap = (extra: number) => (u: number) => 0.05 + open(u) * (2.15 + extra + 0.1 * Math.sin(u * 37 + extra * 9));
    return {
      frames, length: curve.getLength(),
      walls: [
        slitTube(frames, R, R + 0.13, gap(0)),
        slitTube(frames, R + 0.13, R + 0.42, gap(0.26)),
        slitTube(frames, R + 0.42, R + 0.6, gap(0.56)),
      ],
      veins: smallVessels(frames, R + 0.585, gap(0.56)),
    };
  }, [tall]);
  useEffect(() => () => [...walls, ...veins].forEach((g) => g.dispose()), [walls, veins]);

  const kit = useMemo(() => ({
    cell: redCell(), hex: hexCrystal(), sites: cellSites(SITES),
    intima: soft("#fbd9cf", { velvet: 0.6, emissive: "#f3a593", emissiveIntensity: 0.22 }), media: soft("#e98877", { velvet: 0.5, emissive: "#d8604e", emissiveIntensity: 0.18 }), outer: soft("#f6c0ae", { velvet: 0.6, emissive: "#ef9f88", emissiveIntensity: 0.22 }),
    red: soft("#ffffff", { vertexColors: true, velvet: 0.55, sheenColor: new Color("#ffb3a4"), roughness: 0.5 }),
    honey: soft("#f4b426", { velvet: 0.4, emissive: "#e08a1c", emissiveIntensity: 0.16, sheenColor: new Color("#fff0b8"), roughness: 0.5 }),
    white: soft("#efe9fb", { velvet: 0.7 }),
    artery: soft("#ea8d7c", { emissive: "#d8604e", emissiveIntensity: 0.2 }),
    globule: leukocyte(),
  }), []);

  const sim = useMemo(() => {
    const rnd = seeded(11);
    const list: Cell[] = Array.from({ length: CELLS }, () => {
      const r = Math.sqrt(rnd()) * R * 0.7; const a = rnd() * 6.283;
      return {
        s: rnd() * length, x: Math.cos(a) * r, y: Math.sin(a) * r, vx: 0, vy: 0, size: 0.94 + rnd() * 0.14,
        q: new Quaternion().setFromAxisAngle(new Vector3(rnd() - 0.5, rnd() - 0.5, rnd() - 0.5).normalize(), rnd() * 6.283),
        axis: new Vector3(rnd() - 0.5, rnd() - 0.5, rnd() - 0.5).normalize(), w: 0.25 + rnd() * 0.55, jitter: rnd() - 0.5,
      };
    });
    const sugar = Array.from({ length: FREE }, () => {
      const r = (0.35 + 0.65 * Math.sqrt(rnd())) * R * 0.98;
      return { s: rnd() * length, r, a: (rnd() - 0.5) * 3.6, w: 0.4 + rnd(), size: 0.1 + rnd() * 0.045, axis: new Vector3(rnd() - 0.5, rnd() - 0.5, rnd() - 0.5).normalize(), k: 0 };
    });
    return { list, sugar, white: { s: length * 0.55, x: 0.2, y: 0.1 } };
  }, [length]);

  useEffect(() => {
    const mesh = cells.current;
    if (!mesh) return;
    const rnd = seeded(5); const a = new Color("#d8463c"); const b = new Color("#ee7462"); const c = new Color();
    for (let i = 0; i < CELLS; i += 1) mesh.setColorAt(i, c.copy(a).lerp(b, rnd()));
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  }, []);

  const tmp = useMemo(() => ({ m: new Matrix4(), m2: new Matrix4(), p: new Vector3(), s: new Vector3(), q: new Quaternion(), v: new Vector3(), n: new Vector3() }), []);
  const white = useRef<Mesh>(null);

  useTick(({ t, dt, ease, state }) => {
    if (!cells.current || !bound.current || !free.current) return;
    now.current += (a1c - now.current) * ease(3.2);
    const beat = 0.72 + 0.75 * Math.max(0, Math.sin((t / BEAT) * Math.PI)) ** 4;
    const at = (s: number, x: number, y: number, out: Vector3): Frame => {
      const k = clamp((s / length) * STEPS, 0, STEPS - 0.001); const i = Math.floor(k); const f = frames[i]!; const g = frames[i + 1]!;
      return out.lerpVectors(f.p, g.p, k - i).addScaledVector(f.n, x).addScaledVector(f.b, y), f;
    };
    const wrap = (s: number) => (s > length ? s - length : s);
    const speed = (r: number) => 1.15 * beat * (1 - 0.7 * (r / R) ** 2);
    const { list, sugar } = sim;
    const touch = interactive && pointer.current.active ? aim().ray : null;

    // bạch cầu là vật lớn nhất, các tế bào khác tự tránh
    const w = sim.white;
    w.s = wrap(w.s + speed(0.9) * 0.8 * dt);
    w.x = 0.25 * Math.sin(t * 0.3); w.y = 0.3 * Math.cos(t * 0.23);
    if (white.current) {
      at(w.s, w.x, w.y, tmp.p);
      white.current.position.copy(tmp.p);
      white.current.rotation.set(t * 0.12, t * 0.17, 0);
      white.current.scale.setScalar(0.66 * edge(w.s / length));
    }

    for (const c of list) {
      c.s = wrap(c.s + speed(Math.hypot(c.x, c.y)) * dt);
      c.x += c.vx * dt; c.y += c.vy * dt;
      c.vx *= Math.exp(-2.2 * dt); c.vy *= Math.exp(-2.2 * dt);
    }
    for (let round = 0; round < 2; round += 1) {
      for (let i = 0; i < CELLS; i += 1) {
        const a = list[i]!;
        for (let j = i + 1; j < CELLS; j += 1) {
          const b = list[j]!;
          const ds = b.s - a.s;
          if (ds > 0.8 || ds < -0.8) continue;
          const dx = b.x - a.x; const dy = b.y - a.y;
          const d2 = ds * ds + dx * dx + dy * dy;
          const min = 0.72;
          if (d2 > min * min || d2 < 1e-6) continue;
          const d = Math.sqrt(d2); const k = ((min - d) / d) * 0.12;
          a.s -= ds * k; b.s += ds * k; a.x -= dx * k; a.y -= dy * k; b.x += dx * k; b.y += dy * k;
        }
        const ws = a.s - w.s; const wx = a.x - w.x; const wy = a.y - w.y; const wd = Math.hypot(ws, wx, wy);
        if (wd < 1.15 && wd > 1e-4) { const k = ((1.15 - wd) / wd) * 0.3; a.s += ws * k; a.x += wx * k; a.y += wy * k; }
        const r = Math.hypot(a.x, a.y); const max = R - 0.36 + (a.x > 0 ? 0.3 * (a.x / (r || 1)) : 0);
        if (r > max) { const k = 1 + (max / r - 1) * 0.5; a.x *= k; a.y *= k; }
        if (a.s < 0) a.s += length;
      }
    }

    let n = 0;
    list.forEach((c, i) => {
      const f = at(c.s, c.x, c.y, tmp.p);
      let spin = c.w;
      if (touch) {
        const d2 = touch.distanceSqToPoint(tmp.p);
        if (d2 < 1.7) {
          touch.closestPointToPoint(tmp.p, tmp.v);
          tmp.v.sub(tmp.p).negate().normalize();
          const push = (1.7 - d2) * 5.5 * dt;
          c.vx += tmp.v.dot(f.n) * push; c.vy += tmp.v.dot(f.b) * push; c.s += tmp.v.dot(f.t) * push * 0.25;
          spin += (1.7 - d2) * 2;
        }
      }
      c.q.premultiply(tmp.q.setFromAxisAngle(c.axis, spin * dt));
      const z = c.size * edge(c.s / length);
      tmp.m.compose(tmp.p, c.q, tmp.s.setScalar(z));
      cells.current!.setMatrixAt(i, tmp.m);
      const load = now.current + c.jitter;
      for (let k = 0; k < SITES; k += 1) {
        const grow = clamp(load - k + 0.5);
        if (grow <= 0.01) break;
        tmp.m2.multiplyMatrices(tmp.m, kit.sites[k]!);
        tmp.m2.scale(tmp.s.setScalar(0.085 * (grow < 1 ? 1 + 0.6 * Math.sin(grow * Math.PI) : 1) * grow));
        bound.current!.setMatrixAt(n, tmp.m2); n += 1;
      }
    });
    bound.current.count = n;

    const wanted = eag(now.current);
    sugar.forEach((c, i) => {
      c.k += ((i < wanted ? 1 : 0) - c.k) * ease(5);
      c.s = wrap(c.s + speed(c.r) * 1.12 * dt);
      const r = c.r + 0.08 * Math.sin(t * c.w + i); const a = c.a + 0.15 * Math.sin(t * 0.4 * c.w + i * 2);
      at(c.s, Math.cos(a) * r, Math.sin(a) * r, tmp.p);
      tmp.m.compose(tmp.p, tmp.q.setFromAxisAngle(c.axis, t * c.w + i), tmp.s.setScalar(Math.max(1e-4, c.size * c.k * edge(c.s / length))));
      free.current!.setMatrixAt(i, tmp.m);
    });
    cells.current.instanceMatrix.needsUpdate = true; bound.current.instanceMatrix.needsUpdate = true; free.current.instanceMatrix.needsUpdate = true;

    // mạch nở nhẹ theo nhịp, máy ảnh nhích theo con trỏ
    const ndc = interactive && pointer.current.active ? pointer.current.ndc : null;
    const cam = state.camera;
    cam.position.x += ((ndc ? ndc.x * 0.9 : 0) - cam.position.x) * ease(1.8);
    cam.position.y += ((ndc ? ndc.y * 0.55 : 0) - cam.position.y) * ease(1.8);
    cam.lookAt(0, 0, 0);
  });

  return (
    <group>
      <mesh geometry={walls[0]} material={kit.intima} receiveShadow castShadow />
      <mesh geometry={walls[1]} material={kit.media} receiveShadow castShadow />
      <mesh geometry={walls[2]} material={kit.outer} receiveShadow castShadow />
      {veins.map((g, i) => <mesh key={i} geometry={g} material={kit.artery} receiveShadow />)}
      <instancedMesh ref={cells} args={[kit.cell, kit.red, CELLS]} castShadow receiveShadow frustumCulled={false} />
      <instancedMesh ref={bound} args={[kit.hex, kit.honey, CELLS * SITES]} castShadow frustumCulled={false} />
      <instancedMesh ref={free} args={[kit.hex, kit.honey, FREE]} castShadow receiveShadow frustumCulled={false} />
      <mesh ref={white} geometry={kit.globule} material={kit.white} castShadow receiveShadow />
    </group>
  );
}

const edge = (u: number) => smooth(0, 0.05, u) * (1 - smooth(0.95, 1, u));

/** Mạch nhỏ nuôi thành động mạch, bò và chẻ nhánh trên mặt ngoài, không chạy ra ngoài mép xẻ. */
function smallVessels(frames: Frame[], r: number, gap: (u: number) => number): BufferGeometry[] {
  const out: BufferGeometry[] = []; const last = frames.length - 1;
  const crawl = (from: number, to: number, a: number, turn: number, r0: number, r1: number) => {
    const pts: Vector3[] = [];
    for (let i = 0; i <= 18; i += 1) {
      const k = i / 18; const u = clamp(from + (to - from) * k); const x = u * last; const n = Math.min(last - 1, Math.floor(x));
      const f = frames[n]!; const g = frames[n + 1]!; const w = x - n;
      const raw = a + turn * k + 0.07 * Math.sin(k * 7 + a * 5); const side = Math.sign(a);
      const ang = side * Math.max(raw * side, gap(u) / 2 + 0.16);
      const at = f.p.clone().lerp(g.p, w);
      pts.push(at.addScaledVector(f.n.clone().lerp(g.n, w), Math.cos(ang) * r).addScaledVector(f.b.clone().lerp(g.b, w), Math.sin(ang) * r));
    }
    const curve = new CatmullRomCurve3(pts); const seg = 70; const ring = 9;
    const tube = new TubeGeometry(curve, seg, 1, ring - 1); const p = tube.getAttribute("position"); const v = new Vector3(); const c = new Vector3();
    for (let i = 0; i <= seg; i += 1) {
      curve.getPointAt(i / seg, c); const rad = (r0 + (r1 - r0) * (i / seg)) * (r0 > 0.05 ? smooth(-0.02, 0.12, i / seg) : 1);
      for (let j = 0; j < ring; j += 1) { const q = i * ring + j; v.fromBufferAttribute(p, q).sub(c).multiplyScalar(rad).add(c); p.setXYZ(q, v.x, v.y, v.z); }
    }
    out.push(tube);
  };
  const plan = [[0.0, 0.9, 0.35], [0.03, 0.35, -0.5], [0.12, -0.75, -0.7], [0.3, 1.75, 0.35], [0.42, -1.95, -0.2], [0.55, 2.0, 0.3], [0.7, -1.9, 0.2], [0.78, 1.8, -0.2]] as const;
  for (const [from, a, turn] of plan) {
    crawl(from, from + 0.2, a, turn, 0.05, 0.032);
    crawl(from + 0.198, from + 0.32, a + turn, turn * 0.6, 0.032, 0.004);
    crawl(from + 0.198, from + 0.29, a + turn, -0.35 * Math.sign(turn), 0.03, 0.004);
    crawl(from + 0.09, from + 0.18, a + turn * 0.45, 0.42 * Math.sign(turn), 0.032, 0.004);
  }
  return out;
}

/** Bạch cầu: khối cầu phủ nếp gợn không đều. */
function leukocyte() {
  const g = new IcosahedronGeometry(1, 28);
  const p = g.getAttribute("position"); const v = new Vector3(); const rnd = seeded(3);
  const bumps = Array.from({ length: 70 }, () => ({ c: new Vector3(rnd() - 0.5, rnd() - 0.5, rnd() - 0.5).normalize(), w: 14 + rnd() * 26, h: 0.05 + rnd() * 0.07 }));
  for (let i = 0; i < p.count; i += 1) {
    v.fromBufferAttribute(p, i).normalize();
    let h = 0;
    for (const b of bumps) h = Math.max(h, b.h * Math.exp(-b.w * (1 - v.dot(b.c))));
    v.multiplyScalar(0.96 + h);
    p.setXYZ(i, v.x, v.y, v.z);
  }
  g.computeVertexNormals();
  return g;
}
