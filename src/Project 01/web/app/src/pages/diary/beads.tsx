import { useThree } from "@react-three/fiber";
import { useEffect, useLayoutEffect, useMemo, useRef } from "react";
import { Color, type InstancedMesh, Object3D, PerspectiveCamera, SphereGeometry } from "three";
import { TONE_HEX } from "@/lib/tone";
import { soft } from "@/three/materials";
import { useTick } from "@/three/motion";
import { Stage } from "@/three/Stage";
import type { Bead } from "./bead-layout";
import { levelOf } from "./book";

const UNIT = 40; // điểm ảnh cho một đơn vị cảnh
const CAP = 900;
const TINT = { low: new Color(TONE_HEX.sky.strong), good: new Color(TONE_HEX.mint.strong), high: new Color("#e8694c") };

/** Mỗi lần đo là một viên bi rơi xuống đúng chỗ của nó trên thước. Trục x khớp từng điểm ảnh với thước HTML bên dưới. */
export default function Beads({ beads, w, h, label }: { beads: readonly Bead[]; w: number; h: number; label: string }) {
  return (
    <Stage label={label} flat={<FlatPile beads={beads} w={w} h={h} />} fov={20} span={w / UNIT / 2 + 1} bounce={TONE_HEX.coral.soft} sun={[-3.4, 8, 9]} light={0.86}>
      <PixelCamera h={h} />
      <mesh position-z={-1.1} receiveShadow><planeGeometry args={[w / UNIT + 20, h / UNIT + 20]} /><shadowMaterial transparent opacity={0.13} color="#8b2f1a" depthWrite={false} /></mesh>
      <Pile beads={beads} w={w} h={h} />
    </Stage>
  );
}

/** Cùng chỗ, cùng cỡ với bản 3D, dùng khi máy không có WebGL. */
const FlatPile = ({ beads, w, h }: { beads: readonly Bead[]; w: number; h: number }) => (
  <svg width={w} height={h}>{beads.map((b) => <circle key={b.id} cx={b.x} cy={h - b.y} r={b.r * 0.97} fill={`#${TINT[levelOf(b.mg)].getHexString()}`} />)}</svg>
);

function PixelCamera({ h }: { h: number }) {
  const camera = useThree((s) => s.camera), invalidate = useThree((s) => s.invalidate);
  useLayoutEffect(() => {
    if (!(camera instanceof PerspectiveCamera)) return;
    camera.position.set(0, 0, h / UNIT / 2 / Math.tan((camera.fov * Math.PI) / 360));
    camera.lookAt(0, 0, 0); camera.near = 1; camera.far = 120; camera.updateProjectionMatrix(); invalidate();
  }, [camera, h, invalidate]);
  return null;
}

type Body = { x: number; y: number; r: number; v: number; wait: number; goal: Bead | null; mg: number; spin: number };
function Pile({ beads, w, h }: { beads: readonly Bead[]; w: number; h: number }) {
  const mesh = useRef<InstancedMesh>(null);
  const bodies = useRef(new Map<string, Body>());
  const invalidate = useThree((s) => s.invalidate);
  const kit = useMemo(() => ({ ball: new SphereGeometry(1, 28, 20), skin: soft("#ffffff", { velvet: 0.45, roughness: 0.5 }), dummy: new Object3D() }), []);
  useEffect(() => () => { kit.ball.dispose(); kit.skin.dispose(); }, [kit]);
  useEffect(() => {
    const all = bodies.current, first = all.size === 0, seen = new Set(beads.map((b) => b.id));
    beads.forEach((b, i) => {
      const old = all.get(b.id);
      if (old) old.goal = b;
      else all.set(b.id, { x: b.x, y: h + 30 + (first ? 0 : 60), r: b.r, v: 0, wait: first ? (i / Math.max(1, beads.length)) * 0.75 : 0, goal: b, mg: b.mg, spin: i });
    });
    all.forEach((o, id) => { if (!seen.has(id)) o.goal = null; });
    invalidate();
  }, [beads, h, invalidate]);

  useTick(({ dt, ease, still }) => {
    const m = mesh.current;
    if (!m) return;
    let i = 0;
    bodies.current.forEach((o, id) => {
      if (!o.goal) { o.r -= o.r * ease(12); if (still || o.r < 0.6) { bodies.current.delete(id); return; } }
      else {
        o.r += (o.goal.r - o.r) * ease(8); o.x += (o.goal.x - o.x) * ease(8);
        if (still) o.y = o.goal.y;
        else if ((o.wait -= dt) <= 0) {
          const floor = o.goal.y;
          if (o.y > floor + 0.5 || Math.abs(o.v) > 30) {
            o.v -= 2600 * dt; o.y += o.v * dt;
            if (o.y < floor) { o.y = floor; o.v = o.v < -140 ? -o.v * 0.28 : 0; }
          } else { o.y += (floor - o.y) * ease(10); o.v = 0; }
        }
      }
      if (i >= CAP) return;
      const { dummy } = kit;
      dummy.position.set((o.x - w / 2) / UNIT, (o.y - h / 2) / UNIT, Math.sin(o.spin * 2.4) * 0.12); dummy.scale.setScalar((o.r * 0.97) / UNIT); dummy.updateMatrix();
      m.setMatrixAt(i, dummy.matrix); m.setColorAt(i, TINT[levelOf(o.mg)]);
      i += 1;
    });
    m.count = i;
    m.instanceMatrix.needsUpdate = true;
    if (m.instanceColor) m.instanceColor.needsUpdate = true;
  });
  return <instancedMesh ref={mesh} args={[kit.ball, kit.skin, CAP]} castShadow receiveShadow frustumCulled={false} />;
}
