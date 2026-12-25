import { useThree } from "@react-three/fiber";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  BufferGeometry, CanvasTexture, CatmullRomCurve3, CircleGeometry, Color, DoubleSide, type Group, LatheGeometry, type Mesh, type MeshBasicMaterial, MeshPhysicalMaterial, RingGeometry, SphereGeometry, SRGBColorSpace, type Texture, TextureLoader, TorusGeometry, TubeGeometry, Vector2, Vector3,
} from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { Fit } from "../Fit";
import { soft } from "../materials";
import { clamp, seeded, usePointer, useTick } from "../motion";
import { TONES } from "../palette";
import { Ground, Stage, Turntable } from "../Stage";

/**
 * Nhãn cầu tách đôi theo mặt phẳng xích đạo. Chưa có ảnh: mắt khép, nhìn theo con trỏ. Có ảnh: nửa trước mở sang bên,
 * ảnh đáy mắt nằm ở mặt trong nửa sau. `looking`: vòng soi lướt trên ảnh; `done`: vòng dừng quanh ảnh, màu theo mức 0 đến 4.
 */
export type EyeProps = { image?: string; phase: "idle" | "looking" | "done"; grade?: number };

const R = 2; const GRADE = ["#4DB5A1", "#F0B93A", "#F08D72", "#E0644C", "#C43D2B"] as const;

export default function Eye({ image, phase, grade }: EyeProps) {
  const word = !image ? "chưa có ảnh" : phase === "looking" ? "đang xem ảnh" : phase === "done" ? `đã chấm mức ${grade ?? "chưa rõ"}` : "đã có ảnh";
  return (
    <Stage label={`Nhãn cầu cắt mở, ${word}`} still="Eye" fov={30} span={6} bounce={TONES.violet.soft} sun={[-5, 8, 7]}>
      <Ball image={image} phase={phase} grade={grade} />
    </Stage>
  );
}

function Ball({ image, phase, grade }: EyeProps) {
  const roomy = useThree((s) => s.size.width > s.size.height * 1.15);
  const { ref: pointer } = usePointer();
  const photo = usePhoto(image);
  const invalidate = useThree((s) => s.invalidate);
  const open = !!image;
  const whole = useRef<Group>(null); const front = useRef<Group>(null); const ring = useRef<Mesh>(null); const veil = useRef<Mesh>(null);
  const s = useRef({ open: 0, x: 0, y: 0, rx: 0, ry: 0, rr: 0.4 });

  const kit = useMemo(() => {
    const white = soft("#fff7f2", { velvet: 0.5, emissive: "#f6d3c8", emissiveIntensity: 0.2, side: DoubleSide });
    return {
      back: [shell(R - 0.13, R, 0), shell(R - 0.2, R - 0.13, 0), shell(R - 0.27, R - 0.2, 0)] as const,
      front: [shell(R - 0.13, R, 0.62), shell(R - 0.2, R - 0.13, 0.66)] as const,
      bowl: bowl(R - 0.285), nerve: nerve(), veins: veins(), iris: new RingGeometry(0.34, 1.06, 96, 6), collar: new TorusGeometry(1.12, 0.065, 18, 90), glint: [glint(-0.46, 0.4, 0.2, 0.25), glint(0.42, -0.4, 0.09, 0.09)] as const, lens: new SphereGeometry(0.72, 48, 32), cornea: cornea(),
      folds: folds(), ring: new TorusGeometry(1, 0.04, 14, 96), white, choroid: soft("#c9747d", { velvet: 0.5, side: DoubleSide }), retina: soft("#ef9a78", { velvet: 0.5, side: DoubleSide }),
      irisSkin: soft("#ffffff", { map: irisTexture(), velvet: 0.1, side: DoubleSide }), dark: soft("#1a1014", { velvet: 0 }), vein: soft("#eba598"), nerveSkin: soft("#f3d9a8", { velvet: 0.5 }), sheath: soft("#f0b7a4"),
      glass: new MeshPhysicalMaterial({ color: "#ffffff", transparent: true, opacity: 0.2, roughness: 0.08, clearcoat: 1, clearcoatRoughness: 0.06, depthWrite: false }),
      lensSkin: new MeshPhysicalMaterial({ color: "#f4eedd", transparent: true, opacity: 0.72, roughness: 0.32, sheen: 0.5, sheenColor: new Color("#ffffff") }),
      ringSkin: soft("#ffffff", { velvet: 0.2 }),
    };
  }, []);
  const fundus = useMemo(() => soft("#ffffff", { velvet: 0, roughness: 0.8 }), []);
  useEffect(() => {
    fundus.map = photo; fundus.emissiveMap = photo; fundus.emissive.set(photo ? "#ffffff" : "#000000"); fundus.emissiveIntensity = photo ? 0.34 : 0; fundus.color.set(photo ? "#ffffff" : "#ef9a78");
    fundus.needsUpdate = true; invalidate();
  }, [fundus, photo, invalidate]);

  useTick(({ t, ease, still }) => {
    const o = s.current;
    o.open += ((open ? 1 : 0) - o.open) * ease(2.6);
    if (front.current) { front.current.rotation.y = -o.open * 2.18; front.current.position.z = -o.open * 1.3; }
    // khép thì nhìn theo con trỏ, mở thì đứng yên cho người ta xem ảnh
    const look = open ? 0 : 1; const p = pointer.current;
    const gx = p.active && !still ? p.ndc.x : still ? 0 : 0.35 * Math.sin(t * 0.5); const gy = p.active && !still ? p.ndc.y : still ? 0 : 0.2 * Math.sin(t * 0.37 + 1);
    o.y += (gx * 0.55 * look - o.y) * ease(6); o.x += (-gy * 0.38 * look - o.x) * ease(6);
    whole.current?.rotation.set(o.x, o.y, 0);
    if (ring.current && veil.current) {
      const looking = phase === "looking"; const done = phase === "done";
      const tx = looking ? 0.72 * Math.sin(t * 1.25) : 0; const ty = looking ? 0.6 * Math.sin(t * 1.9 + 0.6) : 0; const tr = done ? 1.56 : looking ? 0.46 : 0.001;
      o.rx += (tx - o.rx) * ease(5); o.ry += (ty - o.ry) * ease(5); o.rr += (tr - o.rr) * ease(5);
      const rin = R - 0.3; const depth = -Math.sqrt(Math.max(0.05, rin * rin - (Math.hypot(o.rx, o.ry) + o.rr) ** 2));
      ring.current.position.set(o.rx, o.ry, depth + 0.04); ring.current.scale.set(o.rr, o.rr, done ? 1.2 : 1); ring.current.visible = open && o.rr > 0.02;
      veil.current.position.set(o.rx, o.ry, depth + 0.03); veil.current.scale.setScalar(o.rr);
      const m = veil.current.material as MeshBasicMaterial; m.opacity += ((looking ? 0.16 : 0) - m.opacity) * ease(5); veil.current.visible = open && m.opacity > 0.01;
      kit.ringSkin.color.lerp(TARGET.set(done && grade !== undefined ? (GRADE[clamp(Math.round(grade), 0, 4)] ?? "#ffffff") : "#ffffff"), ease(5));
    }
  });

  const points = useMemo(() => (open
    ? (roomy ? [[-5.15, 0, 0.35], [-3.15, R, 0.35], [-3.15, -R * 1.2, 0.35], [R, R, 0], [R, -R * 1.2, 0]] : [[-R * 1.5, R, 0], [-R * 1.5, -R, 0], [R, R, 0], [R, -R, 0]])
    : [[-R, -R * 1.22, 0], [R, R, 0], [-R, R, 0], [R, -R * 1.22, 0]]).map(([x, y, z]) => new Vector3(x, y, z)), [open, roomy]);

  return (
    <>
      <Fit points={points} dir={open ? [0.06, 0.1, 1] : [0.12, 0.12, 1]} pad={roomy ? [0.1, 0.1] : [0.04, 0.14]} />
      <Turntable yawRange={open ? 0.7 : Infinity} pitchRange={0.45}>
        <group ref={whole}>
          <mesh geometry={kit.back[0]} material={kit.white} castShadow receiveShadow />
          <mesh geometry={kit.back[1]} material={kit.choroid} receiveShadow />
          <mesh geometry={kit.back[2]} material={kit.retina} receiveShadow />
          <mesh geometry={kit.bowl} material={fundus} />
          <mesh geometry={kit.nerve[0]} material={kit.sheath} castShadow receiveShadow />
          <mesh geometry={kit.nerve[1]} material={kit.nerveSkin} castShadow />
          <mesh geometry={kit.veins.back} material={kit.vein} receiveShadow />
          <mesh ref={ring} geometry={kit.ring} material={kit.ringSkin} castShadow />
          <mesh ref={veil}><circleGeometry args={[1, 48]} /><meshBasicMaterial color="#ffffff" transparent opacity={0} depthWrite={false} /></mesh>
          <group position={[-R, 0, 0]}>
            <group ref={front}>
              <group position={[R, 0, 0]}>
                <mesh geometry={kit.front[0]} material={kit.white} castShadow receiveShadow />
                <mesh geometry={kit.front[1]} material={kit.choroid} receiveShadow />
                <mesh geometry={kit.veins.front} material={kit.vein} receiveShadow />
                <group position-z={1.62}>
                  <mesh geometry={kit.iris} material={kit.irisSkin} receiveShadow />
                  <mesh position-z={-0.02} material={kit.dark}><circleGeometry args={[0.4, 48]} /></mesh>
                  <mesh geometry={kit.collar} material={kit.white} castShadow receiveShadow />
                  <mesh geometry={kit.cornea} material={kit.glass} renderOrder={3} />
                  {kit.glint.map((g, i) => <mesh key={i} geometry={g} renderOrder={4}><meshBasicMaterial color="#ffffff" transparent opacity={i ? 0.35 : 0.82} depthWrite={false} toneMapped={false} /></mesh>)}
                </group>
                <mesh geometry={kit.lens} material={kit.lensSkin} position-z={1.22} scale={[1, 1, 0.42]} castShadow renderOrder={2} />
                <mesh geometry={kit.folds} material={kit.choroid} castShadow />
              </group>
            </group>
          </group>
        </group>
      </Turntable>
      <Ground y={-R * 1.25} size={40} opacity={0.12} color={TONES.violet.deep} />
    </>
  );
}
const TARGET = new Color();

/** Ảnh đáy mắt, cắt vuông ở giữa để vòng tròn của ảnh khớp vành chén. */
function usePhoto(src?: string) {
  const [map, setMap] = useState<Texture | null>(null);
  const invalidate = useThree((s) => s.invalidate); const gl = useThree((s) => s.gl);
  useEffect(() => {
    if (!src) return setMap(null);
    let alive = true; let made: Texture | null = null;
    new TextureLoader().loadAsync(src).then((t) => {
      if (!alive) return t.dispose();
      const img = t.image as HTMLImageElement; const k = img.width / img.height;
      t.colorSpace = SRGBColorSpace; t.anisotropy = Math.min(8, gl.capabilities.getMaxAnisotropy()); t.center.set(0.5, 0.5); t.repeat.set(k > 1 ? 1 / k : 1, k > 1 ? 1 : k);
      made = t; setMap(t); invalidate();
    }).catch(() => { if (alive) setMap(null); }); // ảnh hỏng thì giữ màu võng mạc trơn, trang tự báo lỗi tải ảnh
    return () => { alive = false; made?.dispose(); };
  }, [src, gl, invalidate]);
  return map;
}

/** Nửa vỏ cầu có bề dày, trục theo z. `hole` là góc lỗ ở cực (rad); hole = 0 là nửa sau, khác 0 là nửa trước. */
function shell(a: number, b: number, hole: number) {
  const p: Vector2[] = []; const n = 48; const from = hole; const to = Math.PI / 2 - 0.004;
  for (let i = 0; i <= n; i += 1) { const q = from + ((to - from) * i) / n; p.push(new Vector2(Math.sin(q) * b, Math.cos(q) * b)); }
  for (let i = n; i >= 0; i -= 1) { const q = from + ((to - from) * i) / n; p.push(new Vector2(Math.max(1e-4, Math.sin(q) * a), Math.cos(q) * a)); }
  if (hole) p.push(p[0]!.clone());
  const g = new LatheGeometry(split(p), 96);
  g.rotateX(hole ? Math.PI / 2 : -Math.PI / 2);
  return g;
}
/** Nhân đôi điểm ở chỗ gãy góc để cạnh cắt phẳng, không bị bóng loang qua mép. */
function split(p: Vector2[]) {
  const out: Vector2[] = [];
  p.forEach((q, i) => {
    out.push(q);
    const a = p[i - 1]; const b = p[i + 1];
    if (!a || !b) return;
    const u = q.clone().sub(a).normalize(); const v = b.clone().sub(q).normalize();
    if (u.dot(v) < 0.5) out.push(q.clone().addScaledVector(u, -0.004), q.clone(), q.clone().addScaledVector(v, 0.004));
  });
  return out;
}

/** Mặt trong nửa sau, tọa độ ảnh chiếu thẳng từ phía trước nên ảnh nhìn đúng như ảnh chụp. */
function bowl(r: number) {
  const g = new SphereGeometry(r, 96, 64, 0, Math.PI * 2, 0, Math.PI / 2); g.rotateX(-Math.PI / 2);
  const p = g.getAttribute("position"); const uv = g.getAttribute("uv"); const n = g.getAttribute("normal"); const edge = r * 1.03;
  for (let i = 0; i < p.count; i += 1) { uv.setXY(i, 0.5 + p.getX(i) / edge / 2, 0.5 + p.getY(i) / edge / 2); n.setXYZ(i, -n.getX(i), -n.getY(i), -n.getZ(i)); }
  const idx = g.getIndex();
  if (idx) for (let i = 0; i < idx.count; i += 3) { const a = idx.getX(i); idx.setX(i, idx.getX(i + 2)); idx.setX(i + 2, a); }
  return g;
}

function cornea() {
  const rad = 1.32; const max = Math.asin(1.08 / rad); const p: Vector2[] = [];
  for (let i = 0; i <= 30; i += 1) { const q = (max * i) / 30; p.push(new Vector2(Math.max(1e-4, Math.sin(q) * rad), Math.cos(q) * rad - Math.cos(max) * rad)); }
  const g = new LatheGeometry(p.reverse(), 72); g.rotateX(Math.PI / 2);
  return g;
}

/** Mảng phản chiếu trên giác mạc, uốn theo mặt cong. */
function glint(x: number, y: number, w: number, h: number) {
  const g = new CircleGeometry(1, 48); const p = g.getAttribute("position"); const base = Math.sqrt(1.32 ** 2 - 1.08 ** 2);
  for (let i = 0; i < p.count; i += 1) {
    const px = x + p.getX(i) * w; const py = y + p.getY(i) * h;
    p.setXYZ(i, px, py, Math.sqrt(1.325 ** 2 - px * px - py * py) - base);
  }
  return g;
}

function nerve() {
  const path = new CatmullRomCurve3([[0.42, -0.1, -1.8], [0.55, -0.18, -2.3], [0.62, -0.42, -3], [0.4, -0.75, -3.8]].map(([x, y, z]) => new Vector3(x, y, z)));
  return [new TubeGeometry(path, 40, 0.3, 24), new TubeGeometry(new CatmullRomCurve3([...path.getPoints(8), new Vector3(0.33, -0.82, -4)]), 48, 0.2, 20)] as const;
}

/** Mạch máu nhỏ trên củng mạc, tỏa từ sau ra và chẻ nhánh. */
function veins() {
  const rnd = seeded(41);
  const crawl = (out: BufferGeometry[], from: number, to: number, a: number, w: number, depth: number, sign: 1 | -1) => {
    const pts: Vector3[] = []; let ang = a;
    for (let i = 0; i <= 12; i += 1) {
      const q = from + ((to - from) * i) / 12; ang += (rnd() - 0.5) * 0.05;
      pts.push(new Vector3(Math.sin(q) * Math.cos(ang), Math.sin(q) * Math.sin(ang), sign * Math.cos(q)).multiplyScalar(R - 0.002));
      if (depth && i > 3 && i < 10 && rnd() > 0.6) crawl(out, q, q + (to - from) * 0.4, ang + (rnd() - 0.5) * 0.35, w * 0.6, depth - 1, sign);
    }
    out.push(new TubeGeometry(new CatmullRomCurve3(pts), 36, w, 6));
  };
  const front: BufferGeometry[] = []; const back: BufferGeometry[] = [];
  for (let i = 0; i < 10; i += 1) crawl(front, Math.PI / 2 - 0.02, 0.85 + rnd() * 0.3, i * 0.628 + rnd() * 0.3, 0.0095, 1, 1);
  for (let i = 0; i < 9; i += 1) crawl(back, 0.3, 1.32, i * 0.7 + rnd() * 0.3, 0.011, 1, -1);
  return { front: mergeGeometries(front), back: mergeGeometries(back) };
}

/** Thể mi: vòng nếp gấp giữ thủy tinh thể, chỉ thấy khi mở mắt. */
function folds() {
  return mergeGeometries(Array.from({ length: 56 }, (_, i) => {
    const a = (i / 56) * Math.PI * 2; const c = Math.cos(a); const s = Math.sin(a);
    return new TubeGeometry(new CatmullRomCurve3([[1.42, 1.02], [1.22, 1.3], [0.98, 1.38], [0.76, 1.32]].map(([r, z]) => new Vector3(c * r!, s * r!, z))), 10, 0.034, 6);
  }));
}

/** Mống mắt nâu: sợi tỏa tròn nhiều sắc, viền ngoài đậm. */
function irisTexture() {
  const size = 768; const c = document.createElement("canvas"); c.width = size; c.height = size;
  const g = c.getContext("2d"); const rnd = seeded(77);
  if (g) {
    const m = size / 2; const base = g.createRadialGradient(m, m, m * 0.3, m, m, m);
    base.addColorStop(0, "#5b2f1c"); base.addColorStop(0.28, "#a9683a"); base.addColorStop(0.6, "#8a4e2b"); base.addColorStop(0.9, "#5a2f1f"); base.addColorStop(1, "#3a2019");
    g.fillStyle = base; g.fillRect(0, 0, size, size); g.lineCap = "round";
    for (let i = 0; i < 620; i += 1) {
      const a = rnd() * Math.PI * 2; const r0 = m * (0.32 + rnd() * 0.2); const r1 = m * (0.6 + rnd() * 0.36); const b = a + (rnd() - 0.5) * 0.09;
      g.strokeStyle = ["#d99a5c", "#c27d45", "#6d3a22", "#e6b578"][Math.floor(rnd() * 4)]!; g.globalAlpha = 0.16 + rnd() * 0.3; g.lineWidth = 1 + rnd() * 2.6;
      g.beginPath(); g.moveTo(m + Math.cos(a) * r0, m + Math.sin(a) * r0);
      g.quadraticCurveTo(m + Math.cos(b) * (r0 + r1) * 0.5, m + Math.sin(b) * (r0 + r1) * 0.5, m + Math.cos(a + 0.01) * r1, m + Math.sin(a + 0.01) * r1); g.stroke();
    }
  }
  const t = new CanvasTexture(c); t.colorSpace = SRGBColorSpace; t.anisotropy = 8;
  return t;
}
