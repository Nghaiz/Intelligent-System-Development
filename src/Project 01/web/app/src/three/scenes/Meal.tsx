import { useThree } from "@react-three/fiber";
import { useEffect, useMemo, useRef, useState } from "react";
import { DoubleSide, type Group, type InstancedMesh, MeshPhysicalMaterial, TorusGeometry, Vector3 } from "three";
import type { Menu } from "@/api/types";
import { Fit } from "../Fit";
import { dishOf, type Dish, type Part } from "../food";
import { shape, VESSELS } from "../food-shapes";
import { soft } from "../materials";
import { useTick } from "../motion";
import { TONES } from "../palette";
import { Pin, type Pins, Track, usePins } from "../pins";
import { Ground, Stage, Turntable } from "../Stage";

export type MealItem = Menu["options"][number]["meals"][number]["items"][number];
/**
 * Một bữa trong thực đơn, mỗi món dựng theo đúng tên và khẩu phần (`name`, `portion`). Đổi `items` thì món cũ nhấc đi, món mới đặt xuống,
 * món giữ nguyên chỉ dời chỗ.
 */
export type MealProps = { items: MealItem[]; slot: "sang" | "trua" | "phu" | "toi" };

const SLOT = { sang: "Bữa sáng", trua: "Bữa trưa", phu: "Bữa phụ", toi: "Bữa tối" } as const;
const BANDS = [TONES.sky.strong, TONES.mint.strong, TONES.coral.strong, TONES.violet.strong, TONES.leaf.strong];
const keyOf = (i: MealItem) => `${i.name}|${i.portion ?? ""}`;
type Placed = { key: string; name: string; dish: Dish; at: Vector3; order: number; gone: boolean };

/** Xếp các món quanh mâm: món to nhất ra trước, các món còn lại vòng phía sau, rồi đẩy nhau cho khỏi chạm. */
function arrange(rooms: number[]): Vector3[] {
  const n = rooms.length; if (n === 0) return [];
  if (n === 1) return [new Vector3()];
  const p = rooms.map((_, i) => { const a = Math.PI / 2 + (i / n) * Math.PI * 2 + (n === 2 ? Math.PI / 2 : 0); const r = 1.05 + n * 0.14; return new Vector3(Math.cos(a) * r, 0, Math.sin(a) * r); });
  for (let k = 0; k < 200; k += 1) {
    for (let i = 0; i < n; i += 1) for (let j = i + 1; j < n; j += 1) {
      const d = p[i]!.clone().sub(p[j]!); const len = d.length() || 0.01; const want = rooms[i]! + rooms[j]! + 0.12;
      if (len < want) { d.multiplyScalar(((want - len) / len) * 0.5); p[i]!.add(d); p[j]!.sub(d); }
    }
    for (let i = 0; i < n; i += 1) p[i]!.multiplyScalar(0.985);
  }
  // tâm vòng tròn nhỏ nhất ôm hết các món về giữa mâm
  const c = new Vector3();
  for (let k = 0; k < 300; k += 1) {
    let far = 0; let max = -1;
    p.forEach((v, i) => { const d = v.distanceTo(c) + rooms[i]!; if (d > max) { max = d; far = i; } });
    c.lerp(p[far]!, 0.5 / (k + 2));
  }
  for (const v of p) v.sub(c);
  return p;
}

export default function Meal({ items, slot }: MealProps) {
  const pins = usePins();
  const sign = items.map(keyOf).join("~");
  const wanted = useMemo(() => {
    const seen = new Map<string, number>();
    const list = items.map((i) => { const k = keyOf(i); const n = seen.get(k) ?? 0; seen.set(k, n + 1); return { key: n ? `${k}#${n}` : k, name: i.name, dish: dishOf(i.name, i.portion ?? "") }; });
    const spots = arrange(list.map((d) => d.dish.room));
    return list.map((d, order): Placed => ({ ...d, order, at: spots[order] ?? new Vector3(), gone: false }));
    // eslint-disable-next-line react-hooks/exhaustive-deps -- chỉ dựng lại khi tên hoặc khẩu phần đổi, `items` là mảng mới ở mỗi lần vẽ
  }, [sign]);
  const [shown, setShown] = useState<Placed[]>(wanted);
  useEffect(() => { setShown((old) => [...wanted, ...old.filter((o) => !wanted.some((w) => w.key === o.key)).map((o) => ({ ...o, gone: true }))]); }, [wanted]);
  const drop = (key: string) => setShown((old) => old.filter((o) => o.key !== key || !o.gone));
  return (
    <Stage label={`${SLOT[slot]}: ${items.map((i) => i.name).join(", ")}`} still="Meal" fov={28} span={5} light={0.8} bounce={TONES.honey.soft} sun={[-4, 8, 3]}
      overlay={shown.map((d) => (
        <Pin key={d.key} pins={pins} id={d.key}>
          <span className="block w-max max-w-40 rounded-lg px-2 py-0.5 text-center text-[13px] leading-snug font-semibold text-balance transition-opacity duration-200 sm:text-[15px]" style={{ background: "var(--paper)", color: "var(--ink)", opacity: d.gone ? 0 : 1 }}>{d.name.replace(" không đường", "")}</span>
        </Pin>
      ))}>
      <Table shown={shown} pins={pins} onGone={drop} />
    </Stage>
  );
}

const circle = (r: number) => Array.from({ length: 12 }, (_, i) => new Vector3(Math.cos((i / 12) * 6.283) * r, 0, Math.sin((i / 12) * 6.283) * r)).concat(new Vector3(0, 1.25, -r * 0.85), new Vector3(-r * 0.5, 1, -r * 0.7), new Vector3(r * 0.5, 1, -r * 0.7));

function useKit() {
  return useMemo(() => ({
    food: soft("#ffffff", { velvet: 0.25, vertexColors: true, side: DoubleSide, roughness: 0.52 }),
    china: soft("#ffffff", { velvet: 0.15, roughness: 0.5 }), wood: soft("#f1cf97", { velvet: 0.3 }), rim: soft("#cf9148"), broth: (color: string) => soft(color, { velvet: 0, roughness: 0.5, clearcoat: 0.35, clearcoatRoughness: 0.3 }),
    glass: new MeshPhysicalMaterial({ color: "#eaf6fb", transparent: true, opacity: 0.32, roughness: 0.5, depthWrite: false }), milk: soft("#fffefa", { velvet: 0.3 }),
    bands: BANDS.map((c) => soft(c)), band: new TorusGeometry(1, 0.016, 8, 96),
  }), []);
}
type Kit = ReturnType<typeof useKit>;

function Table({ shown, pins, onGone }: { shown: Placed[]; pins: Pins; onGone: (key: string) => void }) {
  const kit = useKit();
  const tall = useThree((s) => s.size.width < s.size.height);
  // mâm vừa đủ ôm các món đang có
  const live = shown.filter((d) => !d.gone);
  const reach = Math.round(Math.max(1.7, ...live.map((d) => Math.hypot(d.at.x, d.at.z) + d.dish.room + 0.22)) * 10) / 10;
  const points = useMemo(() => circle(reach), [reach]);
  const tray = useRef<Group>(null); const wide = useRef(reach);
  useTick(({ ease }) => { wide.current += (reach - wide.current) * ease(5); const k = wide.current / 3.36; tray.current?.scale.set(k, 1, k); });
  return (
    <>
      <Fit points={points} dir={tall ? [0, 1.4, 1] : [0, 1.15, 1]} pad={[0.03, 0.05]} />
      <Turntable sway={0.05} pitchRange={0.2}>
        <group ref={tray}>
          <mesh geometry={VESSELS.tray} material={kit.wood} receiveShadow castShadow />
          <mesh geometry={kit.band} material={kit.rim} position-y={0.14} rotation-x={Math.PI / 2} scale={[3.32, 3.32, 1.9]} />
        </group>
        {shown.map((d) => <Served key={d.key} placed={d} kit={kit} pins={pins} onGone={onGone} />)}
      </Turntable>
      <Ground y={-0.14} size={40} opacity={0.15} color={TONES.honey.deep} />
    </>
  );
}

function Served({ placed, kit, pins, onGone }: { placed: Placed; kit: Kit; pins: Pins; onGone: (key: string) => void }) {
  const { dish, at, order, gone, key } = placed;
  const g = useRef<Group>(null);
  const [hover, setHover] = useState(false);
  const s = useRef({ y: 3.2 + order * 0.5, vy: 0, k: 0, x: at.x, z: at.z, wait: order * 0.09, told: false });
  const { vessel, size, broth } = dish;
  const broth_ = useMemo(() => (broth ? kit.broth(broth.color) : null), [broth, kit]);
  useTick(({ dt, ease, still }) => {
    const o = s.current; if (!g.current) return;
    if (gone) {
      o.y += (3.4 - o.y) * ease(4); o.k += (0 - o.k) * ease(6);
      if (!o.told && (still || o.k < 0.03)) { o.told = true; onGone(key); }
    } else if (still) { o.y = 0; o.k = 1; o.x = at.x; o.z = at.z; } else {
      o.wait -= dt; o.x += (at.x - o.x) * ease(7); o.z += (at.z - o.z) * ease(7);
      if (o.wait <= 0) {
        o.k += (1 - o.k) * ease(9);
        o.vy += ((hover ? 0.22 : 0) - o.y) * 90 * dt; o.vy *= Math.exp(-11 * dt); o.y += o.vy * dt;
        if (o.y < 0) { o.y = 0; o.vy *= -0.25; }
      }
    }
    g.current.position.set(o.x, o.y, o.z); g.current.scale.setScalar(Math.max(1e-3, o.k * size)); g.current.visible = o.k > 0.01;
  });
  // món phía sau ghi tên ở mép xa, để tên không nằm đè lên món phía trước
  const label = (dish.room / size) * (vessel === "bowl" ? 0.74 : 0.98);
  return (
    <group ref={g} rotation-y={(order * 0.9) % 0.5 - 0.2} onPointerOver={(e) => { e.stopPropagation(); setHover(true); }} onPointerOut={() => setHover(false)}>
      {vessel === "glass" ? (
        <>
          <mesh geometry={VESSELS.milk} material={kit.milk} castShadow />
          <mesh geometry={VESSELS.glass} material={kit.glass} renderOrder={2} />
        </>
      ) : vessel && <mesh geometry={VESSELS[vessel]} material={kit.china} castShadow receiveShadow />}
      {(vessel === "bowl" || vessel === "plate") && <mesh geometry={kit.band} material={kit.bands[(order + 1) % BANDS.length]} rotation-x={Math.PI / 2} position-y={vessel === "bowl" ? 0.728 : 0.252} scale={vessel === "bowl" ? 0.965 : 1.08} />}
      {broth && broth_ && <mesh position-y={broth.y} rotation-x={-Math.PI / 2} material={broth_} receiveShadow><circleGeometry args={[broth.r, 64]} /></mesh>}
      {dish.parts.map((p) => <Pieces key={p.shape} part={p} kit={kit} />)}
      <Track pins={pins} id={key} position={at.z < -0.35 ? [0, vessel === "glass" ? 1.3 : vessel === "cup" ? 0.95 : vessel === "bowl" ? 0.9 : 0.2, -label * (vessel === "bowl" ? 1.55 : 1.06)] : [0, 0.02, label]} shown={!gone} />
    </group>
  );
}

function Pieces({ part, kit }: { part: Part; kit: Kit }) {
  const mesh = useRef<InstancedMesh>(null);
  const invalidate = useThree((s) => s.invalidate);
  useEffect(() => {
    const m = mesh.current; if (!m) return;
    part.items.forEach((i, n) => { m.setMatrixAt(n, i.m); m.setColorAt(n, i.c); });
    m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true;
    m.computeBoundingSphere(); invalidate();
  }, [part, invalidate]);
  return <instancedMesh ref={mesh} args={[shape(part.shape), kit.food, part.items.length]} castShadow receiveShadow frustumCulled={false} />;
}
