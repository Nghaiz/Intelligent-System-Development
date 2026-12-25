import { useThree } from "@react-three/fiber";
import { useEffect, useMemo, useRef, useState } from "react";
import { CapsuleGeometry, Color, type Group, type InstancedMesh, Matrix4, Quaternion, SphereGeometry, Vector3 } from "three";
import { Fit } from "../Fit";
import { between, rod } from "../geometry";
import { soft } from "../materials";
import { clamp, usePointer, useTick } from "../motion";
import { loadMolecule, type Mol } from "../molecule";
import { TONES } from "../palette";
import { Pin, type Pins, Track, usePins } from "../pins";
import { Ground, Stage, Turntable } from "../Stage";

/**
 * Cấu trúc hoạt chất dựng từ tệp SDF của PubChem trong public/molecules (nguồn ở nguon.json). `drug` là tên như ở /api/v1/drugs.
 * Semaglutid và liraglutid chỉ có bản 2D nên vẽ phẳng; insulin vẽ theo trình tự axit amin; chất không có dữ liệu thì hiện viên nang.
 */
export type MoleculeProps = { drug: string };

const LOOK: Record<string, { color: string; r: number }> = {
  C: { color: "#5f7391", r: 0.4 }, H: { color: "#ffffff", r: 0.25 }, N: { color: TONES.sky.strong, r: 0.42 }, O: { color: "#ee7a63", r: 0.41 }, S: { color: TONES.honey.strong, r: 0.52 }, F: { color: TONES.leaf.strong, r: 0.38 },
  Cl: { color: TONES.mint.strong, r: 0.5 }, A: { color: TONES.sky.strong, r: 0.55 }, B: { color: TONES.violet.strong, r: 0.55 },
};
const look = (el: string) => LOOK[el] ?? { color: TONES.rose.strong, r: 0.42 };

export default function Molecule({ drug }: MoleculeProps) {
  const [mol, setMol] = useState<Mol | null | undefined>(undefined);
  const [atom, setAtom] = useState<string | null>(null);
  const pins = usePins();
  useEffect(() => {
    const stop = new AbortController();
    loadMolecule(drug, import.meta.env.BASE_URL, stop.signal).then((m) => { setMol(m); setAtom(null); }, (e: unknown) => { if (!stop.signal.aborted) { console.error(e); setMol(null); } });
    return () => stop.abort();
  }, [drug]);
  return (
    <Stage label={mol ? `Cấu trúc phân tử ${drug}, ${mol.atoms.length} hạt` : `Viên thuốc ${drug}`} still="Molecule" fov={28} span={9} bounce={TONES.mint.soft} sun={[-5, 9, 8]}
      overlay={
        <>
          <Pin pins={pins} id="atom"><span className="block -translate-y-9 rounded-lg px-2.5 py-1 text-[15px] font-semibold whitespace-nowrap" style={{ background: "var(--ink)", color: "var(--paper)", opacity: atom ? 1 : 0 }}>{atom}</span></Pin>
          {mol && <span className="absolute right-4 bottom-3 text-[13px]" style={{ color: "var(--ink-2)" }}>{mol.note}</span>}
        </>
      }>
      {mol && <Structure key={drug} mol={mol} pins={pins} onAtom={setAtom} />}
      {mol === null && <Pill />}
    </Stage>
  );
}

function Structure({ mol, pins, onAtom }: { mol: Mol; pins: Pins; onAtom: (name: string | null) => void }) {
  const balls = useRef<InstancedMesh>(null); const rods = useRef<InstancedMesh>(null); const spot = useRef<Group>(null);
  const { aim, ref: pointer } = usePointer();
  const invalidate = useThree((s) => s.invalidate);
  const big = mol.atoms.length > 120;
  const kit = useMemo(() => ({ ball: new SphereGeometry(1, big ? 18 : 36, big ? 12 : 24), rod: rod(big ? 8 : 18), skin: soft("#ffffff", { velvet: 0.35 }) }), [big]);
  // mỗi liên kết hai nửa, mỗi nửa mang màu nguyên tử của nó; liên kết đôi, ba thì vẽ hai, ba thanh song song
  const sticks = useMemo(() => {
    const out: { a: Vector3; b: Vector3; r: number; el: string; far: number }[] = [];
    const v = new Vector3(); const side = new Vector3();
    for (const k of mol.bonds) {
      const a = mol.atoms[k.a]!; const b = mol.atoms[k.b]!; const n = Math.min(3, Math.max(1, k.order));
      side.subVectors(b.p, a.p).cross(v.set(0, 0, 1)); if (side.lengthSq() < 0.01) side.set(1, 0, 0); side.normalize();
      const r = k.order === 0 ? 0.16 : n === 1 ? (a.el === "H" || b.el === "H" ? 0.09 : 0.13) : 0.075;
      for (let i = 0; i < n; i += 1) {
        const off = (i - (n - 1) / 2) * 0.24; const p = a.p.clone().addScaledVector(side, off); const q = b.p.clone().addScaledVector(side, off); const m = p.clone().lerp(q, 0.5); const far = m.length();
        out.push({ a: p, b: m, r, el: k.order === 0 ? "S" : a.el, far }, { a: m, b: q, r, el: k.order === 0 ? "S" : b.el, far });
      }
    }
    return out;
  }, [mol]);
  const reach = useMemo(() => mol.atoms.reduce((m, a) => Math.max(m, a.p.length()), 1), [mol]);
  const points = useMemo(() => {
    const x = Math.max(...mol.atoms.map((a) => Math.abs(a.p.x))) + 0.6; const y = Math.max(...mol.atoms.map((a) => Math.abs(a.p.y))) + 0.6;
    return [new Vector3(-x, -y, 0), new Vector3(x, y, 0), new Vector3(-x * 0.7, -y, x * 0.5), new Vector3(x * 0.7, y, x * 0.5)];
  }, [mol]);
  useEffect(() => {
    const c = new Color();
    mol.atoms.forEach((a, i) => balls.current?.setColorAt(i, c.set(look(a.el).color)));
    sticks.forEach((s, i) => rods.current?.setColorAt(i, c.set(look(s.el).color)));
    for (const m of [balls.current, rods.current]) if (m?.instanceColor) m.instanceColor.needsUpdate = true;
    invalidate();
  }, [mol, sticks, invalidate]);

  const born = useRef(-1); const hot = useRef({ i: -1, k: mol.atoms.map(() => 0) });
  const tmp = useMemo(() => ({ m: new Matrix4(), inv: new Matrix4(), q: new Quaternion(), s: new Vector3(), v: new Vector3() }), []);
  useTick(({ t, ease, still }) => {
    if (!balls.current || !rods.current) return;
    if (born.current < 0) born.current = t;
    const age = still ? 9 : t - born.current;
    const grown = (far: number) => { const u = clamp((age - (far / reach) * 0.55) / 0.5); return u >= 1 ? 1 : 1 - (1 - u) ** 3 * (1 - 2.2 * u); };
    let best = -1; let near = Infinity;
    if (pointer.current.active && age > 0.8) {
      const ray = aim().ray.clone().applyMatrix4(tmp.inv.copy(balls.current.matrixWorld).invert());
      mol.atoms.forEach((a, i) => {
        const along = tmp.v.subVectors(a.p, ray.origin).dot(ray.direction); const off = Math.sqrt(Math.max(0, tmp.v.lengthSq() - along * along));
        if (off < look(a.el).r * (big ? 0.9 : 1.05) && along < near) { near = along; best = i; }
      });
    }
    if (best !== hot.current.i) { hot.current.i = best; onAtom(best < 0 ? null : mol.atoms[best]!.name); }
    mol.atoms.forEach((a, i) => {
      const k = hot.current.k; k[i]! += ((i === best ? 1 : 0) - k[i]!) * ease(14);
      balls.current!.setMatrixAt(i, tmp.m.compose(a.p, tmp.q, tmp.s.setScalar(Math.max(1e-4, look(a.el).r * (big ? 0.85 : 1) * grown(a.p.length()) * (1 + 0.28 * k[i]!)))));
    });
    sticks.forEach((s, i) => rods.current!.setMatrixAt(i, between(tmp.m, s.a, s.b, Math.max(1e-4, s.r * grown(s.far)))));
    if (spot.current && best >= 0) spot.current.position.copy(mol.atoms[best]!.p);
    balls.current.instanceMatrix.needsUpdate = true; rods.current.instanceMatrix.needsUpdate = true;
  });

  const floor = -Math.max(...mol.atoms.map((a) => Math.abs(a.p.y))) - 1.9;
  return (
    <>
      <Fit points={points} dir={[0, 0.16, 1]} pad={[0.08, 0.14]} />
      <Turntable drift={big ? 0 : 0.022} sway={big ? 0.35 : 0} pitchRange={0.9}>
        <instancedMesh ref={balls} args={[kit.ball, kit.skin, mol.atoms.length]} castShadow receiveShadow frustumCulled={false} />
        <instancedMesh ref={rods} args={[kit.rod, kit.skin, Math.max(1, sticks.length)]} castShadow receiveShadow frustumCulled={false} />
        <group ref={spot}><Track pins={pins} id="atom" /></group>
      </Turntable>
      <Ground y={floor} size={80} opacity={0.12} color={TONES.mint.deep} />
    </>
  );
}

const PILL_BOX = [new Vector3(-2, -1.6, 0), new Vector3(2, 1.4, 0)];
/** Hình dự phòng: một viên nang. */
function Pill() {
  const kit = useMemo(() => {
    const g = new CapsuleGeometry(0.62, 1.7, 24, 48); const cap = new CapsuleGeometry(0.66, 0.62, 24, 48);
    return { g, cap, white: soft("#ffffff"), mint: soft(TONES.mint.strong) };
  }, []);
  return (
    <>
      <Fit points={PILL_BOX} dir={[0, 0.2, 1]} pad={[0.2, 0.15]} />
      <Turntable drift={0.05}>
        <group rotation={[0.2, 0, -1]}><mesh geometry={kit.g} material={kit.white} castShadow receiveShadow /><mesh geometry={kit.cap} material={kit.mint} position-y={0.56} castShadow receiveShadow /></group>
      </Turntable>
      <Ground y={-1.6} opacity={0.12} color={TONES.mint.deep} />
    </>
  );
}
