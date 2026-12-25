import { useEffect, useMemo, useRef } from "react";
import { Color, type InstancedMesh, Object3D, Vector3 } from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { TONE_HEX } from "@/lib/tone";
import { Fit } from "@/three/Fit";
import { soft } from "@/three/materials";
import { seeded, useTick } from "@/three/motion";
import { Ground, Stage, Turntable } from "@/three/Stage";

const MAX = 60, WIDE = 4, DEEP = 3;
const FRAME = [new Vector3(-2.7, 0, 1.9), new Vector3(2.7, 0, 1.9), new Vector3(-2.7, 0, -1.9), new Vector3(2.7, 0, -1.9), new Vector3(0, 3.7, 0)];

/** Chồng đường viên. Đổi sang món nhẹ hơn thì các viên trên cùng bay đi. */
export default function Sugar({ count }: { count: number }) {
  return (
    <Stage label={`${count} viên đường`} flat={<FlatCubes count={Math.min(MAX, count)} />} fov={28} span={6} bounce={TONE_HEX.honey.soft} sun={[-4, 8, 5]} light={0.9}>
      <Fit points={FRAME} dir={[0, 0.42, 1]} pad={[0.04, 0.06]} />
      <Turntable yaw={-0.5} yawRange={1.4} pitchRange={0.2} sway={0.06}>
        <Ground size={24} opacity={0.18} />
        <Cubes count={Math.min(MAX, count)} />
      </Turntable>
    </Stage>
  );
}

/** Chồng viên nhìn thẳng, mỗi hàng sáu viên, dùng khi máy không có WebGL. */
const FlatCubes = ({ count }: { count: number }) => (
  <svg viewBox="0 0 252 420" className="size-full">{Array.from({ length: count }, (_, i) => <rect key={i} x={(i % 6) * 42 + 2} y={376 - Math.floor(i / 6) * 42} width={38} height={38} rx={6} fill={i % 3 ? "#ffffff" : "#fbf1d8"} />)}</svg>
);

function Cubes({ count }: { count: number }) {
  const mesh = useRef<InstancedMesh>(null);
  const kit = useMemo(() => ({ box: new RoundedBoxGeometry(0.94, 0.94, 0.94, 4, 0.13), skin: soft("#ffffff", { velvet: 0.5, roughness: 0.7 }), dummy: new Object3D(), tint: new Color() }), []);
  useEffect(() => () => { kit.box.dispose(); kit.skin.dispose(); }, [kit]);
  const cubes = useMemo(() => {
    const roll = seeded(5);
    return Array.from({ length: MAX }, (_, i) => {
      const per = WIDE * DEEP, layer = Math.floor(i / per), k = i % per;
      // Lấp từ giữa ra để chồng thấp vẫn cân
      const order = [5, 6, 1, 2, 9, 10, 4, 7, 0, 3, 8, 11][k] ?? k;
      return { x: ((order % WIDE) - (WIDE - 1) / 2) * 1.03 + (roll() - 0.5) * 0.08, y: 0.47 + layer * 0.945, z: (Math.floor(order / WIDE) - (DEEP - 1) / 2) * 1.03 + (roll() - 0.5) * 0.08, turn: (roll() - 0.5) * 0.22, shade: roll(), on: 0, v: 0, h: 7 };
    });
  }, []);
  useTick(({ dt, ease, still }) => {
    const m = mesh.current;
    if (!m) return;
    cubes.forEach((c, i) => {
      const want = i < count;
      if (want) {
        if (c.on < 0.02) { c.h = 5 + i * 0.12; c.v = 0; }
        c.on += (1 - c.on) * ease(14);
        if (still) c.h = 0;
        else if (c.h > 0 || c.v > 0) { c.v -= 30 * dt; c.h += c.v * dt; if (c.h < 0) { c.h = 0; c.v = c.v < -4 ? -c.v * 0.22 : 0; } }
      } else { c.on -= c.on * ease(9); c.h += still ? 0 : (1 - c.on) * dt * 14; }
      const { dummy, tint } = kit;
      dummy.position.set(c.x, c.y + c.h, c.z); dummy.rotation.set(0, c.turn + (want ? 0 : (1 - c.on) * 2), 0); dummy.scale.setScalar(Math.max(0.0001, c.on)); dummy.updateMatrix();
      m.setMatrixAt(i, dummy.matrix); m.setColorAt(i, tint.set("#ffffff").lerp(new Color("#f6e3b6"), c.shade * 0.55));
    });
    m.instanceMatrix.needsUpdate = true;
    if (m.instanceColor) m.instanceColor.needsUpdate = true;
  });
  return <instancedMesh ref={mesh} args={[kit.box, kit.skin, MAX]} castShadow receiveShadow frustumCulled={false} />;
}
