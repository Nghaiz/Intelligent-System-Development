import { useEffect, useMemo, useRef } from "react";
import { Color, type InstancedMesh, LatheGeometry, Object3D, SphereGeometry, Vector2, Vector3 } from "three";
import { TONE_HEX } from "@/lib/tone";
import { Fit } from "@/three/Fit";
import { soft } from "@/three/materials";
import { seeded, useTick } from "@/three/motion";
import { Ground, Stage } from "@/three/Stage";
import { useWidth } from "@/viz/use-width";

const PEOPLE = 100;
const SKINS = ["#f3bd9b", "#e2a47f", "#f6cdb0", "#cf9170"];
const HAIR = ["#3a2c2a", "#54392f", "#2a2230", "#c9ccd3"];
/** Nửa đường bao thân: gấu áo xòe nhẹ, vai tròn, thu lại ở cổ. */
const OUTLINE = [[0.001, 0], [0.2, 0], [0.225, 0.03], [0.21, 0.16], [0.18, 0.36], [0.185, 0.48], [0.165, 0.57], [0.11, 0.63], [0.055, 0.655], [0.05, 0.72]].map(([x, y]) => new Vector2(x, y));
const CALM = new Color("#ffffff"), SICK = new Color(TONE_HEX.coral.strong);

/** Một trăm người. `sick` người đầu tiên theo một thứ tự ngẫu nhiên cố định đổi sang màu cam và nhún một cái khi đổi. */
export default function Crowd({ sick }: { sick: number }) {
  const [ref, w] = useWidth(1200);
  const cols = w < 640 ? 10 : w < 1000 ? 15 : 20;
  return (
    <div ref={ref} className="size-full">
      <Stage label={`Trong 100 người trả lời giống bạn, khoảng ${sick} người mắc bệnh`} flat={<FlatCrowd cols={cols} sick={sick} />} fov={30} span={11} bounce={TONE_HEX.sky.soft} sun={[-5, 9, 7]} light={0.86}>
        <People key={cols} cols={cols} sick={sick} />
      </Stage>
    </div>
  );
}

/** Một trăm người vẽ phẳng, dùng khi máy không có WebGL. */
const FlatCrowd = ({ cols, sick }: { cols: number; sick: number }) => (
  <svg viewBox={`0 0 ${cols * 30} ${Math.ceil(PEOPLE / cols) * 44}`} className="size-full">
    {Array.from({ length: PEOPLE }, (_, i) => <g key={i} transform={`translate(${(i % cols) * 30 + 15} ${Math.floor(i / cols) * 44})`}><circle cy={9} r={7} fill={SKINS[i % SKINS.length]} /><path d="M-9 38v-12a9 9 0 0 1 18 0v12z" fill={(i * 37) % PEOPLE < sick ? TONE_HEX.coral.strong : "#ffffff"} /></g>)}
  </svg>
);

function People({ cols, sick }: { cols: number; sick: number }) {
  const rows = Math.ceil(PEOPLE / cols);
  const bodies = useRef<InstancedMesh>(null), heads = useRef<InstancedMesh>(null), hairs = useRef<InstancedMesh>(null);
  const kit = useMemo(() => ({ body: new LatheGeometry(OUTLINE, 28), head: new SphereGeometry(0.165, 24, 18), hair: new SphereGeometry(0.178, 24, 14, 0, Math.PI * 2, 0, Math.PI * 0.5), dark: soft("#ffffff", { velvet: 0.3 }), cloth: soft("#ffffff", { velvet: 0.4 }), skin: soft("#ffffff", { velvet: 0.3 }), dummy: new Object3D(), tint: new Color() }), []);
  useEffect(() => () => { kit.body.dispose(); kit.head.dispose(); kit.hair.dispose(); kit.dark.dispose(); kit.cloth.dispose(); kit.skin.dispose(); }, [kit]);
  const crowd = useMemo(() => {
    const roll = seeded(31), list = Array.from({ length: PEOPLE }, (_, i) => {
      const r = Math.floor(i / cols), c = i % cols;
      return { x: (c - (cols - 1) / 2 + (r % 2 ? 0.25 : -0.25)) * 0.74 + (roll() - 0.5) * 0.2, z: (r - (rows - 1) / 2) * 0.92 + (roll() - 0.5) * 0.24, tall: 0.88 + roll() * 0.26, turn: (roll() - 0.5) * 1.2, beat: roll() * 6, skin: Math.floor(roll() * SKINS.length), hair: Math.floor(roll() * HAIR.length), order: roll(), rank: 0, mix: 0, hop: 0 };
    });
    [...list].sort((a, b) => a.order - b.order).forEach((p, k) => { p.rank = k; });
    return list;
  }, [cols, rows]);
  const frame = useMemo(() => { const x = (cols / 2) * 0.74, z = (rows / 2) * 0.92; return [new Vector3(-x, 0, z), new Vector3(x, 0, z), new Vector3(-x, 0.95, -z), new Vector3(x, 0.95, -z)]; }, [cols, rows]);

  useTick(({ t, dt, ease, still }) => {
    const b = bodies.current, h = heads.current, c = hairs.current;
    if (!b || !h || !c) return;
    crowd.forEach((p, i) => {
      const goal = p.rank < sick ? 1 : 0;
      if (Math.abs(goal - p.mix) > 0.5 && p.hop <= 0) p.hop = 1;
      p.mix += (goal - p.mix) * ease(6);
      p.hop = Math.max(0, p.hop - dt * 2.1);
      const up = still ? 0 : Math.sin(p.hop * Math.PI) * 0.42 + Math.abs(Math.sin(t * 1.1 + p.beat)) * 0.018;
      const { dummy, tint } = kit;
      dummy.position.set(p.x, up, p.z); dummy.rotation.set(0, p.turn + (still ? 0 : Math.sin(t * 0.5 + p.beat) * 0.2), 0); dummy.scale.set(1, p.tall, 0.84); dummy.updateMatrix();
      b.setMatrixAt(i, dummy.matrix); b.setColorAt(i, tint.copy(CALM).lerp(SICK, p.mix));
      dummy.position.y = 0.79 * p.tall + up; dummy.scale.setScalar(1); dummy.updateMatrix();
      h.setMatrixAt(i, dummy.matrix); h.setColorAt(i, tint.set(SKINS[p.skin] ?? "#f3bd9b"));
      dummy.position.y += 0.018; dummy.rotation.x = -0.42; dummy.updateMatrix();
      c.setMatrixAt(i, dummy.matrix); c.setColorAt(i, tint.set(HAIR[p.hair] ?? "#3a2c2a"));
    });
    c.instanceMatrix.needsUpdate = true; b.instanceMatrix.needsUpdate = true; h.instanceMatrix.needsUpdate = true;
    if (b.instanceColor) b.instanceColor.needsUpdate = true;
    if (c.instanceColor) c.instanceColor.needsUpdate = true;
    if (h.instanceColor) h.instanceColor.needsUpdate = true;
  });
  return (
    <>
      <Fit points={frame} dir={[0, 0.52, 1]} pad={[0.01, 0.06]} />
      <Ground size={60} opacity={0.2} />
      <instancedMesh ref={bodies} args={[kit.body, kit.cloth, PEOPLE]} castShadow receiveShadow frustumCulled={false} />
      <instancedMesh ref={hairs} args={[kit.hair, kit.dark, PEOPLE]} castShadow frustumCulled={false} />
      <instancedMesh ref={heads} args={[kit.head, kit.skin, PEOPLE]} castShadow receiveShadow frustumCulled={false} />
    </>
  );
}
