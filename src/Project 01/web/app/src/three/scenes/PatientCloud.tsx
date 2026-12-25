import { useThree } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import { Color, IcosahedronGeometry, type InstancedMesh, Matrix4, Quaternion, Vector3 } from "three";
import type { z } from "zod";
import type { patientsSchema } from "@/api/types";
import { useTheme } from "@/lib/prefs";
import { Fit } from "../Fit";
import { between, rod } from "../geometry";
import { soft } from "../materials";
import { clamp, seeded, useTick } from "../motion";
import { TONES } from "../palette";
import { Pin, type Pins, Track, usePins } from "../pins";
import { Ground, Stage, Turntable } from "../Stage";

export type Patients = z.infer<typeof patientsSchema>;
export type CloudAxis = "scatter" | "hba1c" | "glucose" | "bmi" | "age";
/**
 * Mỗi hạt là một hồ sơ thật. `scatter`: HbA1c, đường huyết và BMI trên ba trục; các trục còn lại: biểu đồ cột xếp bằng chính các hạt,
 * người có đái tháo đường nằm trên cùng mỗi cột. `onHover(row)` trả số thứ tự trong `data.points`.
 */
export type PatientCloudProps = { data: Patients; axis: CloudAxis; colorBy: "diabetes" | "prob"; onHover?(row: number | null): void };

const COL = { hba1c: 0, glucose: 1, bmi: 2, age: 3 } as const;
type Field = keyof typeof COL;
const NAME: Record<Field, string> = { hba1c: "HbA1c (%)", glucose: "Đường huyết (mg/dL)", bmi: "BMI (kg/m²)", age: "Tuổi" };
const BINS: Record<Field, { from: number; to: number; step: number; label: number }> = {
  hba1c: { from: 3.25, to: 9.25, step: 0.5, label: 1 }, glucose: { from: 70, to: 310, step: 20, label: 2 }, bmi: { from: 10, to: 54, step: 4, label: 1 }, age: { from: 0, to: 85, step: 5, label: 2 },
};
const DOT = 0.078; const GAP = 0.165;
type Tick = { id: string; text: string; at: Vector3; title?: boolean };
type Plan = { spots: Vector3[]; ticks: Tick[]; lines: [Vector3, Vector3][]; box: Vector3[]; dir: readonly [number, number, number] };

export default function PatientCloud({ data, axis, colorBy, onHover }: PatientCloudProps) {
  const pins = usePins();
  const plan = useMemo(() => (axis === "scatter" ? scatter(data) : columns(data, axis)), [data, axis]);
  return (
    <Stage label={axis === "scatter" ? `${data.points.length} hồ sơ người bệnh theo HbA1c, đường huyết và BMI` : `Phân bố ${NAME[axis]} của ${data.points.length} hồ sơ`} still="PatientCloud" fov={30} span={9} bounce={TONES.leaf.soft} sun={[-6, 11, 7]}
      overlay={plan.ticks.map((k) => (
        <Pin key={`${axis}-${k.id}`} pins={pins} id={k.id}>
          <span className={k.title ? "text-[15px] font-semibold whitespace-nowrap" : "text-[13px] tabular-nums"} style={{ color: k.title ? "var(--ink)" : "var(--ink-2)" }}>{k.text}</span>
        </Pin>
      ))}>
      <Fit points={plan.box} dir={plan.dir} pad={[0.03, 0.04]} />
      <Turntable yawRange={axis === "scatter" ? Infinity : 0.7} pitchRange={0.35} sway={axis === "scatter" ? 0.16 : 0.05}>
        <Dots data={data} plan={plan} colorBy={colorBy} onHover={onHover} />
        <Axes plan={plan} pins={pins} />
      </Turntable>
    </Stage>
  );
}

function scatter({ points }: Patients): Plan {
  const rnd = seeded(31); const jig = (k: number) => (rnd() + rnd() - 1) * k;
  const X = (v: number) => ((v - 3.5) / 5.5) * 11 - 5.5; const Y = (v: number) => ((clamp(v, 10, 55) - 10) / 45) * 5; const Z = (v: number) => 3 - ((v - 80) / 220) * 6;
  // HbA1c và đường huyết trong dữ liệu chỉ có một ít giá trị lặp lại, nên xê dịch nhẹ để các hạt không chồng khít
  const spots = points.map((p) => new Vector3(X(p[0]) + jig(0.2), Y(p[2]) + 0.1, Z(p[1]) + jig(0.16)));
  const at = (x: number, y: number, z: number) => new Vector3(x, y, z);
  const ticks: Tick[] = [4, 5, 6, 7, 8, 9].map((v) => ({ id: `x${v}`, text: String(v), at: at(X(v), 0, 3.75) }));
  for (const v of [100, 150, 200, 250, 300]) ticks.push({ id: `z${v}`, text: String(v), at: at(6.15, 0, Z(v)) });
  for (const v of [20, 30, 40, 50]) ticks.push({ id: `y${v}`, text: String(v), at: at(-6.1, Y(v), -3.4) });
  ticks.push({ id: "xt", text: NAME.hba1c, at: at(0, 0, 4.6), title: true }, { id: "zt", text: "Đường huyết", at: at(6.2, 0, -4.7), title: true }, { id: "yt", text: "BMI", at: at(-6.1, Y(50) + 0.75, -3.4), title: true });
  const lines: [Vector3, Vector3][] = [[at(-5.7, 0, 3.4), at(5.7, 0, 3.4)], [at(5.7, 0, 3.4), at(5.7, 0, -3.4)], [at(-5.7, 0, 3.4), at(-5.7, 0, -3.4)], [at(-5.7, 0, -3.4), at(5.7, 0, -3.4)], [at(-5.7, 0, -3.4), at(-5.7, Y(52), -3.4)]];
  return { spots, ticks, lines, box: [at(-6.8, 0, 4.4), at(6.9, 0, 4.2), at(-6, 5.9, -3.4), at(6, 5, -3.4)], dir: [0.42, 0.46, 1] };
}

function columns({ points }: Patients, axis: Field): Plan {
  const { from, to, step, label } = BINS[axis]; const n = Math.round((to - from) / step); const c = COL[axis];
  const groups: number[][] = Array.from({ length: n }, () => []);
  points.forEach((p, i) => groups[clamp(Math.floor((p[c] - from) / step + 1e-6), 0, n - 1)]!.push(i));
  const most = Math.max(...groups.map((g) => g.length));
  const pitch = 12.4 / n; const across = Math.max(3, Math.floor((pitch * 0.86) / GAP)); const deep = Math.max(5, Math.round(most / across / 30));
  const spots = points.map(() => new Vector3()); let high = 0;
  groups.forEach((g, b) => {
    g.sort((i, j) => points[i]![5] - points[j]![5] || points[i]![4] - points[j]![4]);
    const x0 = (b - (n - 1) / 2) * pitch;
    g.forEach((i, k) => {
      const layer = Math.floor(k / (across * deep)); const r = k % (across * deep);
      spots[i]!.set(x0 + ((r % across) - (across - 1) / 2) * GAP, DOT + layer * GAP * 0.94, (Math.floor(r / across) - (deep - 1) / 2) * GAP);
      high = Math.max(high, spots[i]!.y);
    });
  });
  const front = (deep * GAP) / 2;
  const ticks: Tick[] = groups.flatMap((_, b) => (b % label === 0 ? [{ id: `x${b}`, text: String(axis === "hba1c" ? from + step * b + step / 2 : from + step * b), at: new Vector3((b - (n - 1) / 2) * pitch - (axis === "hba1c" ? 0 : pitch / 2), 0, front + 0.55) }] : []));
  ticks.push({ id: "xt", text: NAME[axis], at: new Vector3(0, 0, front + 1.35), title: true });
  const w = (n * pitch) / 2 + 0.1; const z = front + 0.2;
  return { spots, ticks, lines: [[new Vector3(-w, 0, z), new Vector3(w, 0, z)]], box: [new Vector3(-w, 0, front + 1.4), new Vector3(w, 0, front + 1.4), new Vector3(-w, high + 0.2, 0), new Vector3(w, high + 0.2, 0)], dir: [0.05, 0.28, 1] };
}

function Axes({ plan, pins }: { plan: Plan; pins: Pins }) {
  const dark = useTheme() === "dark";
  const mat = useMemo(() => soft(dark ? "#8f9db8" : "#8fa06a", { velvet: 0 }), [dark]);
  const geo = useMemo(() => rod(8), []);
  const bars = useMemo(() => plan.lines.map(([a, b]) => between(new Matrix4(), a, b, 0.018)), [plan]);
  return (
    <>
      <Ground size={60} opacity={0.12} color="#33421a" />
      {bars.map((m, i) => <mesh key={i} geometry={geo} material={mat} matrixAutoUpdate={false} matrix={m} />)}
      {plan.ticks.map((k) => <Track key={k.id} pins={pins} id={k.id} position={k.at} keep={k.title} />)}
    </>
  );
}

const LOW = new Color(TONES.sky.strong); const CALM = new Color(TONES.mint.strong).lerp(new Color("#ffffff"), 0.25); const MID = new Color(TONES.honey.strong); const HIGH = new Color(TONES.coral.strong).lerp(new Color("#e2543a"), 0.45);

function Dots({ data, plan, colorBy, onHover }: { data: Patients; plan: Plan; colorBy: "diabetes" | "prob"; onHover?: (row: number | null) => void }) {
  const mesh = useRef<InstancedMesh>(null);
  const { gl, camera, size, raycaster, invalidate } = useThree();
  const count = data.points.length;
  const geo = useMemo(() => {
    const g = new IcosahedronGeometry(1, 2); const p = g.getAttribute("position"); const n = g.getAttribute("normal"); // pháp tuyến cầu để hạt ít mặt vẫn tròn
    for (let i = 0; i < p.count; i += 1) n.setXYZ(i, p.getX(i), p.getY(i), p.getZ(i));
    return g;
  }, []);
  const mat = useMemo(() => soft("#ffffff", { velvet: 0.3 }), []);
  const motion = useRef({ from: [] as Vector3[], now: [] as Vector3[], t: 9, tone: 0, delay: new Float32Array(0), color: [] as Color[] });
  const hover = useRef({ row: -1, k: 0, last: -1 });

  useEffect(() => {
    const m = motion.current; const rnd = seeded(9);
    if (m.now.length !== count) {
      m.now = plan.spots.map((p) => new Vector3(p.x * 1.5, 7 + rnd() * 3, p.z * 1.5));
      m.delay = Float32Array.from({ length: count }, () => rnd());
      m.color = plan.spots.map(() => new Color("#ffffff"));
    }
    m.from = m.now.map((p) => p.clone()); m.t = 0; invalidate();
  }, [plan, count, invalidate]);
  useEffect(() => { motion.current.tone = 0; invalidate(); }, [colorBy, data, invalidate]);

  // tìm hạt gần tia nhất trong không gian của đám hạt
  useEffect(() => {
    if (!onHover) return;
    const el = gl.domElement; const inv = new Matrix4(); const v = new Vector3(); const ndc = new Vector3();
    const set = (row: number) => { if (row !== hover.current.row) { hover.current.row = row; onHover(row < 0 ? null : row); invalidate(); } };
    const move = (e: PointerEvent) => {
      if (e.buttons || !mesh.current) return set(-1);
      const box = el.getBoundingClientRect();
      ndc.set(((e.clientX - box.left) / box.width) * 2 - 1, 1 - ((e.clientY - box.top) / box.height) * 2, 0);
      raycaster.ray.origin.setFromMatrixPosition(camera.matrixWorld);
      raycaster.ray.direction.set(ndc.x, ndc.y, 0.5).unproject(camera).sub(raycaster.ray.origin).normalize();
      const ray = raycaster.ray.clone().applyMatrix4(inv.copy(mesh.current.matrixWorld).invert());
      let best = -1; let near = Infinity;
      motion.current.now.forEach((p, i) => {
        const along = v.subVectors(p, ray.origin).dot(ray.direction);
        const off = Math.sqrt(Math.max(0, v.lengthSq() - along * along));
        if (off < DOT * 1.25 && along < near) { near = along; best = i; }
      });
      set(best);
    };
    const leave = () => set(-1);
    el.addEventListener("pointermove", move); el.addEventListener("pointerleave", leave);
    return () => { el.removeEventListener("pointermove", move); el.removeEventListener("pointerleave", leave); };
  }, [gl, camera, raycaster, onHover, size, invalidate]);

  const tmp = useMemo(() => ({ m: new Matrix4(), q: new Quaternion(), s: new Vector3(), c: new Color() }), []);
  useTick(({ dt, ease, still }) => {
    const o = mesh.current; const m = motion.current; const h = hover.current;
    if (!o || m.now.length !== count) return;
    const flying = m.t < 2.4; const painting = m.tone < 1.4;
    if (!flying && !painting && h.k < 0.001 && h.row < 0) return;
    m.t += still ? 9 : dt; m.tone += still ? 9 : dt;
    if (h.row >= 0) h.last = h.row;
    h.k += ((h.row >= 0 ? 1 : 0) - h.k) * ease(12);
    for (let i = 0; i < count; i += 1) {
      if (flying) {
        const u = clamp((m.t - m.delay[i]! * 0.75) / 1.25); const e = u < 0.5 ? 4 * u ** 3 : 1 - (-2 * u + 2) ** 3 / 2;
        m.now[i]!.lerpVectors(m.from[i]!, plan.spots[i]!, e); m.now[i]!.y += Math.sin(u * Math.PI) * 0.7;
      }
      if (painting) {
        const p = data.points[i]!;
        if (colorBy === "diabetes") tmp.c.copy(p[5] ? HIGH : LOW);
        else if (p[4] < data.threshold / 2) tmp.c.lerpColors(LOW, CALM, (p[4] / data.threshold) * 2); else if (p[4] < data.threshold) tmp.c.lerpColors(CALM, MID, (p[4] / data.threshold) * 2 - 1); else tmp.c.lerpColors(MID, HIGH, clamp((p[4] - data.threshold) / 0.4));
        m.color[i]!.lerp(tmp.c, ease(5)); o.setColorAt(i, m.color[i]!);
      }
      tmp.m.compose(m.now[i]!, tmp.q, tmp.s.setScalar(DOT * (i === h.last ? 1 + 1.6 * h.k : 1)));
      o.setMatrixAt(i, tmp.m);
    }
    o.instanceMatrix.needsUpdate = true; if (o.instanceColor) o.instanceColor.needsUpdate = true;
  });
  return <instancedMesh key={count} ref={mesh} args={[geo, mat, count]} castShadow receiveShadow frustumCulled={false} />;
}
