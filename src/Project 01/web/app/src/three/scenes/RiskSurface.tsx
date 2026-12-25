import { useThree } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import {
  BufferAttribute, BufferGeometry, Color, type Group, type InstancedMesh, Matrix4, type Mesh, type MeshPhysicalMaterial, Quaternion, Raycaster, SphereGeometry, Vector2, Vector3,
} from "three";
import type { z } from "zod";
import type { surfaceSchema } from "@/api/types";
import { fixed, pct } from "@/lib/format";
import { useGlucose } from "@/lib/use-glucose";
import { Fit } from "../Fit";
import { rod } from "../geometry";
import { soft } from "../materials";
import { clamp, useTick } from "../motion";
import { TONES } from "../palette";
import { Pin, type Pins, Track, usePins } from "../pins";
import { Ground, Stage, Turntable } from "../Stage";

export type Surface = z.infer<typeof surfaceSchema>;
/**
 * Mặt nguy cơ: chiều cao là xác suất, đã làm trơn để nhìn; con số trên nhãn lấy nguyên từ `now.prob`.
 * Đường đậm là ngưỡng của mô hình. Thêm so với bản thiết kế: `onPlace` báo HbA1c và đường huyết (mg/dL) khi người dùng bấm lên mặt.
 */
export type RiskSurfaceProps = {
  surface: Surface;
  now: { hba1c: number; glucose: number; prob: number };
  goal?: { hba1c: number; glucose: number };
  onPlace?(at: { hba1c: number; glucose: number }): void;
};

const W = 9.4; const D = 6.4; const H = 2.7; const FOOT = -0.55; const NX = 130; const NZ = 92; const BALL = 0.27;
const RAMP = [TONES.sky.strong, "#8fd0bf", TONES.honey.strong, "#ec7a5c"];
const range = (a: number[]) => [a[0] ?? 0, a[a.length - 1] ?? 1] as const;

/** Độ cao trơn trên lưới NX × NZ: trung bình có trọng số Gauss của các ô quanh từng điểm. */
function heightsOf(s: Surface) {
  const nx = s.hba1c.length; const nz = s.glucose.length; const sig = 0.85;
  const out = new Float32Array(NX * NZ);
  for (let a = 0; a < NX; a += 1) for (let b = 0; b < NZ; b += 1) {
    const x = (a / (NX - 1)) * (nx - 1); const z = (1 - b / (NZ - 1)) * (nz - 1);
    let sum = 0; let all = 0;
    for (let i = Math.max(0, Math.floor(x) - 2); i <= Math.min(nx - 1, Math.floor(x) + 3); i += 1) {
      for (let j = Math.max(0, Math.floor(z) - 2); j <= Math.min(nz - 1, Math.floor(z) + 3); j += 1) {
        const w = Math.exp(-((i - x) ** 2 + (j - z) ** 2) / (2 * sig * sig));
        sum += w * (s.prob[i * nz + j] ?? 0); all += w;
      }
    }
    out[a * NZ + b] = (sum / all) * H;
  }
  return out;
}

export default function RiskSurface(props: RiskSurfaceProps) {
  const pins = usePins();
  const { format, label } = useGlucose();
  const { surface, now, goal } = props;
  const [h0, h1] = range(surface.hba1c); const [g0, g1] = range(surface.glucose);
  const ticksX = Array.from({ length: Math.floor(h1) - Math.ceil(h0) + 1 }, (_, i) => Math.ceil(h0) + i);
  const ticksZ = [100, 150, 200, 250, 300].filter((g) => g >= g0 && g <= g1);
  const small = "text-[13px] tabular-nums whitespace-nowrap"; const title = "text-[15px] font-semibold whitespace-nowrap";
  const halo = { color: "#17202E", textShadow: "0 0 3px #fff, 0 0 6px #fff" };
  return (
    <Stage label={`Mặt nguy cơ theo HbA1c và đường huyết. Vị trí hiện tại: HbA1c ${fixed(now.hba1c, 1)}%, nguy cơ ${pct(now.prob)}`} still="RiskSurface" fov={30} span={8} bounce={TONES.sky.soft} sun={[-6, 8, 5]}
      overlay={
        <>
          {ticksX.map((v) => <Pin key={v} pins={pins} id={`x${v}`}><span className={small} style={{ color: "var(--ink-2)" }}>{v}</span></Pin>)}
          {ticksZ.map((v) => <Pin key={v} pins={pins} id={`z${v}`}><span className={small} style={{ color: "var(--ink-2)" }}>{format(v)}</span></Pin>)}
          <Pin pins={pins} id="xt"><span className={title} style={{ color: "var(--ink)" }}>HbA1c (%)</span></Pin>
          <Pin pins={pins} id="zt"><span className={`${title} block sm:-translate-x-1/2`} style={{ color: "var(--ink)" }}>Đường huyết<span className="max-sm:hidden"> ({label})</span></span></Pin>
          <Pin pins={pins} id="now"><span className="block -translate-y-9 text-center text-[20px] leading-none font-semibold" style={halo}>{pct(now.prob)}</span></Pin>
          {goal && <Pin pins={pins} id="goal"><span className="block -translate-y-4 text-[15px] font-semibold" style={halo}>Đích</span></Pin>}
        </>
      }>
      <Land {...props} pins={pins} ticksX={ticksX} ticksZ={ticksZ} />
    </Stage>
  );
}

const BOX = [[-W / 2 - 0.9, FOOT, D / 2 + 1], [W / 2 + 0.5, FOOT, D / 2 + 0.6], [-W / 2 - 1.9, FOOT, 0.4], [-W / 2, 0.6, -D / 2], [W / 2, H + 0.7, -D / 2]].map(([x, y, z]) => new Vector3(x, y, z));

function Land({ surface, now, goal, onPlace, pins, ticksX, ticksZ }: RiskSurfaceProps & { pins: Pins; ticksX: number[]; ticksZ: number[] }) {
  const { gl, camera, invalidate } = useThree();
  const roomy = useThree((s) => s.size.width > s.size.height * 1.3); // khung rộng: chừa góc trên cho chữ và thanh kéo
  const [h0, h1] = range(surface.hba1c); const [g0, g1] = range(surface.glucose);
  const X = (a: number) => (clamp((a - h0) / (h1 - h0)) - 0.5) * W; const Z = (g: number) => (0.5 - clamp((g - g0) / (g1 - g0))) * D;
  const heights = useMemo(() => heightsOf(surface), [surface]);
  const geo = useMemo(block, []);
  const mat = useMemo(() => strata(surface.threshold), [surface.threshold]);
  const land = useRef<Mesh>(null); const ball = useRef<Group>(null); const flag = useRef<Group>(null); const dots = useRef<InstancedMesh>(null);
  const state = useRef({ h: new Float32Array(NX * NZ), busy: true, born: false, x: 0, z: 0, vx: 0, vz: 0, q: new Quaternion() });
  useEffect(() => { state.current.busy = true; invalidate(); }, [heights, invalidate]);

  const kit = useMemo(() => ({
    ball: rolling(), bead: new SphereGeometry(0.07, 14, 10), pole: rod(10), skin: soft("#ffffff", { vertexColors: true, velvet: 0.3 }), white: soft("#ffffff"), mint: soft(TONES.mint.strong),
  }), []);
  const tmp = useMemo(() => ({ m: new Matrix4(), q: new Quaternion(), s: new Vector3(1, 1, 1), axis: new Vector3(), a: new Vector3() }), []);

  useTick(({ t, dt, ease, still }) => {
    const s = state.current;
    if (s.busy) {
      let left = 0; const k = ease(4.5);
      for (let i = 0; i < s.h.length; i += 1) { const d = heights[i]! - s.h[i]!; s.h[i]! += d * k; left = Math.max(left, Math.abs(d)); }
      if (left < 0.002) { s.h.set(heights); s.busy = false; }
      raise(geo, s.h);
    }
    const level = (x: number, z: number) => {
      const u = clamp(x / W + 0.5) * (NX - 1); const v = clamp(z / D + 0.5) * (NZ - 1);
      const i = Math.min(NX - 2, Math.floor(u)); const j = Math.min(NZ - 2, Math.floor(v)); const a = u - i; const b = v - j;
      return (s.h[i * NZ + j]! * (1 - b) + s.h[i * NZ + j + 1]! * b) * (1 - a) + (s.h[(i + 1) * NZ + j]! * (1 - b) + s.h[(i + 1) * NZ + j + 1]! * b) * a;
    };
    // bi lăn theo lò xo, quay đúng quãng đường đã đi
    const gx = X(now.hba1c); const gz = Z(now.glucose);
    if (still || !s.born) { s.x = gx; s.z = gz; s.born = true; }
    s.vx += ((gx - s.x) * 42 - s.vx * 9.5) * dt; s.vz += ((gz - s.z) * 42 - s.vz * 9.5) * dt;
    const mx = s.vx * dt; const mz = s.vz * dt;
    s.x = clamp(s.x + mx, -W / 2, W / 2); s.z = clamp(s.z + mz, -D / 2, D / 2);
    const e = 0.06;
    tmp.a.set(level(s.x - e, s.z) - level(s.x + e, s.z), 2 * e, level(s.x, s.z - e) - level(s.x, s.z + e)).normalize();
    const step = Math.hypot(mx, mz);
    if (step > 1e-6) s.q.premultiply(tmp.q.setFromAxisAngle(tmp.axis.set(mz, 0, -mx).normalize(), step / BALL));
    if (ball.current) {
      ball.current.position.set(s.x + tmp.a.x * BALL, level(s.x, s.z) + tmp.a.y * BALL, s.z + tmp.a.z * BALL);
      ball.current.children[0]?.quaternion.copy(s.q);
    }
    if (!dots.current) return;
    let n = 0;
    if (goal) {
      const ex = X(goal.hba1c); const ez = Z(goal.glucose); const len = Math.hypot(ex - s.x, ez - s.z);
      flag.current?.position.set(ex, level(ex, ez), ez);
      const count = Math.min(60, Math.floor(len / 0.24));
      for (let i = 1; i < count; i += 1) {
        const u = (i + (still ? 0 : (t * 1.4) % 1)) / count;
        if (u * len < BALL * 1.3 || u >= 1) continue;
        const x = s.x + (ex - s.x) * u; const z = s.z + (ez - s.z) * u;
        dots.current.setMatrixAt(n, tmp.m.compose(tmp.a.set(x, level(x, z) + 0.05, z), tmp.q.identity(), tmp.s)); n += 1;
      }
    }
    dots.current.count = n; dots.current.instanceMatrix.needsUpdate = true;
  });

  useEffect(() => {
    if (!onPlace) return;
    const el = gl.domElement; const cast = new Raycaster(); let x0 = 0; let y0 = 0;
    const down = (e: PointerEvent) => { x0 = e.clientX; y0 = e.clientY; };
    const up = (e: PointerEvent) => {
      if (Math.hypot(e.clientX - x0, e.clientY - y0) > 6 || !land.current) return;
      const box = el.getBoundingClientRect();
      cast.setFromCamera(new Vector2(((e.clientX - box.left) / box.width) * 2 - 1, 1 - ((e.clientY - box.top) / box.height) * 2), camera);
      land.current.geometry.computeBoundingSphere();
      const hit = cast.intersectObject(land.current)[0];
      if (!hit) return;
      const p = land.current.worldToLocal(hit.point.clone());
      onPlace({ hba1c: Math.round((h0 + clamp(p.x / W + 0.5) * (h1 - h0)) * 10) / 10, glucose: Math.round(g0 + clamp(0.5 - p.z / D) * (g1 - g0)) });
    };
    el.addEventListener("pointerdown", down); el.addEventListener("pointerup", up);
    return () => { el.removeEventListener("pointerdown", down); el.removeEventListener("pointerup", up); };
  }, [gl, camera, onPlace, h0, h1, g0, g1]);

  return (
    <>
      <Fit points={BOX} dir={[-0.5, 0.72, 1]} pad={roomy ? [0.04, 0.13] : [0.1, 0.1]} shift={roomy ? [0, -0.1] : [0, 0]} />
      <Turntable yawRange={0.9} pitchRange={0.3} sway={0.04}>
        <Ground y={FOOT} size={50} opacity={0.14} color={TONES.sky.deep} />
        <mesh ref={land} geometry={geo} material={mat} castShadow receiveShadow frustumCulled={false} />
        <group ref={ball}>
          <mesh geometry={kit.ball} material={kit.skin} castShadow />
          <Track pins={pins} id="now" position-y={BALL} />
        </group>
        {goal && (
          <group ref={flag}>
            <mesh geometry={kit.pole} material={kit.white} scale={[0.028, 1, 0.028]} position-y={0.5} castShadow />
            <mesh position={[0.25, 0.83, 0]} material={kit.mint} castShadow><boxGeometry args={[0.46, 0.3, 0.035]} /></mesh>
            <Track pins={pins} id="goal" position={[0.2, 1.05, 0]} />
          </group>
        )}
        <instancedMesh ref={dots} args={[kit.bead, kit.white, 64]} castShadow frustumCulled={false} />
        {ticksX.map((v) => <Track key={`x${v}`} pins={pins} id={`x${v}`} position={[X(v), FOOT, D / 2 + 0.4]} />)}
        {ticksZ.map((v) => <Track key={`z${v}`} pins={pins} id={`z${v}`} position={[-W / 2 - 0.45, FOOT, Z(v)]} />)}
        <Track pins={pins} id="xt" position={[0, FOOT, D / 2 + 1.05]} />
        <Track pins={pins} id="zt" keep position={roomy ? [-W / 2 - 1.05, FOOT, 0.4] : [-W / 2 + 0.4, FOOT, -D / 2 - 1.6]} />
      </Turntable>
    </>
  );
}

const SIDES = [[0, 1], [1, 0], [0, -1], [-1, 0]] as const;
/** Khối đất: mặt trên là lưới NX × NZ, bốn vách dựng xuống đáy, đỉnh vách trùng mép mặt trên. */
function block() {
  const top = NX * NZ; const rim: { r: number; side: number }[] = [];
  for (let i = 0; i < NX; i += 1) rim.push({ r: i * NZ + NZ - 1, side: 0 });
  for (let j = NZ - 1; j >= 0; j -= 1) rim.push({ r: (NX - 1) * NZ + j, side: 1 });
  for (let i = NX - 1; i >= 0; i -= 1) rim.push({ r: i * NZ, side: 2 });
  for (let j = 0; j < NZ; j += 1) rim.push({ r: j, side: 3 });
  const count = top + rim.length * 2;
  const pos = new Float32Array(count * 3); const nor = new Float32Array(count * 3); const idx: number[] = [];
  for (let i = 0; i < NX; i += 1) for (let j = 0; j < NZ; j += 1) {
    const k = (i * NZ + j) * 3; pos[k] = (i / (NX - 1) - 0.5) * W; pos[k + 2] = (j / (NZ - 1) - 0.5) * D; nor[k + 1] = 1;
    if (i < NX - 1 && j < NZ - 1) { const a = i * NZ + j; idx.push(a, a + 1, a + NZ, a + 1, a + NZ + 1, a + NZ); }
  }
  rim.forEach(({ r, side }, n) => {
    const [sx, sz] = SIDES[side]!;
    for (const [w, y] of [[0, 0], [1, FOOT]] as const) {
      const k = (top + n * 2 + w) * 3; pos[k] = pos[r * 3]!; pos[k + 1] = y; pos[k + 2] = pos[r * 3 + 2]!; nor[k] = sx; nor[k + 2] = sz;
    }
    if (n < rim.length - 1 && rim[n + 1]!.side === side) { const a = top + n * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
  });
  const g = new BufferGeometry();
  g.setAttribute("position", new BufferAttribute(pos, 3)); g.setAttribute("normal", new BufferAttribute(nor, 3)); g.setIndex(idx);
  g.userData.rim = rim.map((o) => o.r);
  return g;
}
function raise(g: BufferGeometry, h: Float32Array) {
  const p = g.getAttribute("position"); const n = g.getAttribute("normal"); const rim: number[] = g.userData.rim;
  const sx = W / (NX - 1); const sz = D / (NZ - 1);
  for (let i = 0; i < NX; i += 1) for (let j = 0; j < NZ; j += 1) {
    const k = i * NZ + j; p.setY(k, h[k]!);
    const i0 = Math.max(0, i - 1); const i1 = Math.min(NX - 1, i + 1); const j0 = Math.max(0, j - 1); const j1 = Math.min(NZ - 1, j + 1);
    const gx = (h[i0 * NZ + j]! - h[i1 * NZ + j]!) / ((i1 - i0) * sx); const gz = (h[i * NZ + j0]! - h[i * NZ + j1]!) / ((j1 - j0) * sz); const l = Math.hypot(gx, 1, gz);
    n.setXYZ(k, gx / l, 1 / l, gz / l);
  }
  rim.forEach((r, m) => p.setY(NX * NZ + m * 2, h[r]!));
  p.needsUpdate = true; n.needsUpdate = true;
}

/** Màu theo độ cao, đường đồng mức mỗi 10 %, đường đậm ở ngưỡng của mô hình. */
function strata(threshold: number): MeshPhysicalMaterial {
  const m = soft("#ffffff", { velvet: 0.15 });
  m.onBeforeCompile = (s) => {
    s.uniforms.uRamp = { value: RAMP.map((c) => new Color(c)) }; s.uniforms.uCut = { value: threshold }; s.uniforms.uInk = { value: new Color("#7a2a17") };
    s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nvarying float vH; varying float vUp;").replace("#include <begin_vertex>", `#include <begin_vertex>\nvH = position.y / ${H.toFixed(2)}; vUp = normal.y;`);
    s.fragmentShader = s.fragmentShader.replace("#include <common>", "#include <common>\nvarying float vH; varying float vUp; uniform vec3 uRamp[4]; uniform float uCut; uniform vec3 uInk;")
      .replace("#include <color_fragment>", `#include <color_fragment>
        float h = clamp(vH, 0., 1.); float wide = max(fwidth(vH), 1e-5);
        vec3 c = h < .33 ? mix(uRamp[0], uRamp[1], h / .33) : h < .62 ? mix(uRamp[1], uRamp[2], (h - .33) / .29) : mix(uRamp[2], uRamp[3], (h - .62) / .38);
        c = mix(c, vec3(1.), vUp < .001 ? .28 : 0.);
        float ring = abs(fract(vH * 10. - .5) - .5) / (wide * 10.);
        c = mix(c, vec3(1.), .6 * (1. - smoothstep(.5, 1.5, ring)) * step(.05, vH) * smoothstep(.0006, .002, wide));
        c = mix(c, uInk, (1. - smoothstep(1.4, 2.4, abs(vH - uCut) / wide)) * .85);
        diffuseColor.rgb = c;`);
  };
  return m;
}

/** Bi hai màu có đai trắng, để thấy nó lăn. */
function rolling() {
  const g = new SphereGeometry(BALL, 48, 32); const p = g.getAttribute("position"); const c = new Float32Array(p.count * 3);
  const a = new Color(TONES.sky.deep); const b = new Color("#ffffff");
  for (let i = 0; i < p.count; i += 1) { const q = Math.abs(p.getY(i) / BALL) < 0.26 ? b : a; c.set([q.r, q.g, q.b], i * 3); }
  g.setAttribute("color", new BufferAttribute(c, 3));
  return g;
}
