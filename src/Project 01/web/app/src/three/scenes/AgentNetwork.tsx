import { useThree } from "@react-three/fiber";
import { CircleCheckBig } from "lucide-react";
import { useEffect, useMemo, useRef } from "react";
import {
  CatmullRomCurve3, Color, CubicBezierCurve3, type Curve, type Group, type InstancedMesh, LatheGeometry, Matrix4, type Mesh, Quaternion, SphereGeometry, TorusGeometry, TubeGeometry, Vector2, Vector3,
} from "three";
import { useAgentGraph } from "@/api/hooks";
import { agentLook } from "@/lib/agents";
import { useTheme } from "@/lib/prefs";
import { cn } from "@/lib/utils";
import { Fit } from "../Fit";
import { soft } from "../materials";
import { smooth, useTick } from "../motion";
import { ALERT, TONES, type Tone } from "../palette";
import { Pin, type Pins, Track, usePins } from "../pins";
import { Ground, Stage, Turntable } from "../Stage";

/**
 * Mạng tác tử: mỗi tác tử một khối tròn trên bệ, đường nối đọc từ /api/v1/agents/graph.
 * `done` theo đúng thứ tự đã chạy (được phép lặp), `active` là tác tử đang làm; hạt chạy trên đường vừa đi qua.
 * Không có `done` lẫn `active` thì cảnh ở trạng thái chờ. `compact`: chỉ hiện tên tác tử đang làm, dùng cho khung nhỏ.
 */
export type AgentNetworkProps = { flow: "A" | "B"; active?: string; done: readonly string[]; veto?: boolean; picked?: string; onPick?(id: string): void; compact?: boolean };

const TONE: Record<string, Tone> = {
  Supervisor: "leaf", Intake: "sky", Risk: "sky", Retina: "violet", Knowledge: "leaf", Treatment: "mint", RuleGuard: "coral", Nutrition: "honey",
  Lifestyle: "coral", Pharmacy: "mint", FollowUp: "sky", Monitor: "leaf", Advisor: "rose", Critic: "violet",
};
const toneOf = (id: string) => TONES[TONE[id] ?? "leaf"];
const END = "Kết thúc";
/** Vị trí trên mặt bàn: x sang phải, z về phía người xem. */
const SPOTS: Record<"A" | "B", Record<string, readonly [number, number]>> = {
  A: {
    Supervisor: [-6.3, 0.1], Intake: [-4.3, -1.5], Risk: [-1.9, -1.6], Knowledge: [0.3, -2.9], Retina: [0.5, -0.5], Treatment: [2.7, -1.6], RuleGuard: [5.4, -1.2],
    Nutrition: [5, 1.9], Lifestyle: [2.6, 2.4], Pharmacy: [0.2, 2.4], FollowUp: [-2.1, 2.3], Monitor: [-4.4, 1.9],
  },
  B: {
    Supervisor: [-6.3, 0.1], Intake: [-4.1, -1.9], Risk: [-1.9, -3.1], Retina: [0.6, -3], Knowledge: [-1.1, -0.1], RuleGuard: [-2.7, 2.7],
    Nutrition: [1.7, -0.9], Pharmacy: [2.5, 1.2], Lifestyle: [0.4, 2.8], Advisor: [4.7, 0.2], Critic: [4.9, -2.7], [END]: [6.6, 1.9],
  },
};
/** Bệ và ống nối: sáng trên nền sáng, xám xanh trên nền tối để chữ trắng đọc được. */
const BASE = { light: { dish: "#fdfefb", pipe: "#ffffff", off: "#f4f7ee", pull: 0.72 }, dark: { dish: "#3d4a60", pipe: "#56657f", off: "#3d4a60", pull: 0.66 } } as const;
const R = 0.6; const HOVER = 0.72;

export default function AgentNetwork(props: AgentNetworkProps) {
  const graph = useAgentGraph().data?.[props.flow];
  const pins = usePins();
  const { flow, active, done, veto, picked, onPick, compact } = props;
  const waiting = !active && done.length === 0;
  const stateOf = (id: string): State => (veto && id === "RuleGuard" ? "veto" : active === id ? "active" : waiting || done.includes(id) ? "on" : "off");
  const now = active ? `, đang làm: ${agentLook(active).label}` : "";
  return (
    <Stage label={`Mạng tác tử luồng ${flow}${now}`} still="AgentNetwork" fov={30} span={9} bounce={TONES.leaf.soft} sun={[-4, 10, 5]}
      overlay={graph?.nodes.map((id) => (
        <Pin key={`${flow}-${id}`} pins={pins} id={id}><Badge id={id} state={stateOf(id)} picked={picked === id} onPick={onPick} compact={compact} /></Pin>
      ))}>
      {graph && <Network key={flow} {...props} edges={graph.edges} names={graph.nodes} pins={pins} stateOf={stateOf} waiting={waiting} />}
    </Stage>
  );
}

type State = "active" | "on" | "off" | "veto";

/** Biểu tượng nằm trên khối tròn, tên ngay dưới; cả hai là một nút bấm khi có onPick. */
function Badge({ id, state, picked, onPick, compact }: { id: string; state: State; picked: boolean; onPick?: (id: string) => void; compact?: boolean }) {
  const end = id === END;
  const { label, icon } = agentLook(id);
  const Icon = end ? CircleCheckBig : icon;
  const tone = toneOf(id);
  const dim = useTheme() === "dark" && state === "off";
  const body = (
    <>
      <span className="grid size-[calc(var(--r,20px)*2)] place-items-center transition-opacity duration-300" style={{ color: state === "veto" ? "#fff" : dim ? tone.soft : tone.deep, opacity: state === "off" ? 0.6 : 1 }}>
        <Icon strokeWidth={1.9} className="size-[calc(var(--r,20px)*0.92)]" aria-hidden />
      </span>
      {(!compact || state === "active" || state === "veto") && (
        <span className={cn("absolute top-full left-1/2 -translate-x-1/2 text-[13px] font-semibold whitespace-nowrap", state === "active" || picked ? "pt-[calc(var(--r,20px)*0.68)]" : "pt-1", !compact && "sm:text-[15px]")} style={{ color: "var(--ink)" }}>{end ? "Trả lời xong" : label}</span>
      )}
    </>
  );
  if (!onPick || end) return <div className="relative">{body}</div>;
  return (
    <button type="button" aria-pressed={picked} aria-label={`Xem tác tử ${label}`} onClick={() => onPick(id)}
      className="pointer-events-auto relative block cursor-pointer rounded-full outline-offset-4 transition-transform duration-200 hover:scale-110 focus-visible:outline-2 active:scale-95" style={{ outlineColor: tone.deep }}>{body}</button>
  );
}

type Edge = { source: string; target: string; label: string; back: boolean };
type Line = Edge & { id: string; curve: Curve<Vector3> };

function useKit() {
  return useMemo(() => ({
    ball: new SphereGeometry(R, 48, 32), dish: dish(), bead: new SphereGeometry(0.115, 16, 12), ring: new TorusGeometry(R * 1.42, 0.045, 12, 80),
    dish_: soft("#fdfefb", { velvet: 0.2 }), bead_: soft("#ffffff", { velvet: 0.3 }),
  }), []);
}
type Kit = ReturnType<typeof useKit>;

function Network({ flow, active, done, veto, picked, compact, edges, names, pins, stateOf, waiting }: AgentNetworkProps & { edges: Edge[]; names: string[]; pins: Pins; stateOf: (id: string) => State; waiting: boolean }) {
  const tall = useThree((s) => s.size.width / s.size.height < 0.95);
  const kit = useKit();
  const base = BASE[useTheme()];
  useEffect(() => { kit.dish_.color.set(base.dish); }, [kit, base]);
  const spots = useMemo(() => new Map(names.map((id, i) => {
    const [x, z] = SPOTS[flow][id] ?? [i - names.length / 2, 4];
    return [id, tall ? new Vector3(-z * 1.05, 0, x * 0.98) : new Vector3(x, 0, z)];
  })), [flow, names, tall]);

  const lines = useMemo(() => edges.flatMap((e): Line[] => {
    const a = spots.get(e.source); const b = spots.get(e.target);
    if (!a || !b) return [];
    const twin = edges.some((o) => o.source === e.target && o.target === e.source);
    return [{ ...e, id: `${e.source}>${e.target}`, curve: a === b ? loop(a) : arch(a, b, e.target === END, twin) }];
  }), [edges, spots]);

  // từ thứ tự đã chạy suy ra đường đã đi: mỗi bước nối với bước trước gần nhất có đường tới nó
  const { trail, live } = useMemo(() => {
    const has = new Set(edges.map((e) => `${e.source}>${e.target}`));
    const steps = active ? [...done, active] : done;
    const trail = new Set<string>(); let live: string | null = null;
    steps.forEach((id, i) => {
      for (let j = i - 1; j >= 0; j -= 1) {
        const key = `${steps[j]}>${id}`;
        if (!has.has(key)) continue;
        trail.add(key);
        if (active && i === steps.length - 1) live = key;
        return;
      }
    });
    return { trail, live: veto ? "RuleGuard>Treatment" : live };
  }, [active, done, edges, veto]);
  const points = useMemo(() => [...spots.values()].flatMap((p) => [p.clone().add(new Vector3(-0.7, 0, 0.6)), p.clone().add(new Vector3(0.7, 1.5, 0))]), [spots]);

  return (
    <>
      <Fit points={points} dir={tall ? [0, 1.55, 1] : [0, 0.86, 1]} pad={compact ? [0.03, 0.04] : tall ? [0.1, 0.05] : [0.04, 0.08]} />
      <Turntable yawRange={0.5} pitchRange={0.14} sway={0.05}>
        <Ground size={40} opacity={0.13} color="#33421a" />
        {lines.map((l) => (
          <Pipe key={l.id} curve={l.curve} width={live === l.id || trail.has(l.id) ? 0.055 : flow === "B" ? 0.022 : 0.045} color={veto && l.id === live ? ALERT : l.id === live || trail.has(l.id) ? toneOf(l.source).strong : base.pipe} />
        ))}
        <Beads lines={lines} live={live} waiting={waiting} kit={kit} />
        {[...spots].map(([id, p]) => (
          <Agent key={id} id={id} at={p} kit={kit} compact={compact} picked={picked === id} pins={pins} state={stateOf(id)} />
        ))}
      </Turntable>
    </>
  );
}

const WHITE = new Color("#ffffff");
type AgentProps = { id: string; at: Vector3; state: State; picked: boolean; pins: Pins; compact?: boolean; kit: Kit };

function Agent({ id, at, state, picked, pins, compact, kit }: AgentProps) {
  const end = id === END;
  const tone = toneOf(id);
  const ball = useRef<Group>(null); const ring = useRef<Mesh>(null);
  const mat = useMemo(() => soft(tone.strong, { velvet: 0.4 }), [tone]);
  const ringMat = useMemo(() => soft(tone.deep), [tone]);
  const base = BASE[useTheme()];
  const colors = useMemo(() => ({
    active: new Color(tone.strong), on: new Color(tone.strong), off: new Color(tone.strong).lerp(new Color(base.off), base.pull), veto: new Color(ALERT).lerp(WHITE, 0.1),
  }), [tone, base]);
  const phase = at.x * 1.3 + at.z;
  const spring = useRef({ k: 0.2, v: 0, wide: 0 });

  useTick(({ t, dt, ease, still }) => {
    const g = ball.current;
    if (!g) return;
    const big = state === "active" ? 1.3 : state === "veto" ? 1.2 : state === "off" ? 0.86 : 1;
    const goal = (end ? 0.62 : 1) * big * (picked ? 1.1 : 1) * (compact ? 1.12 : 1);
    const s = spring.current;
    if (still) s.k = goal;
    else { s.v += ((goal - s.k) * 170 - s.v * 15) * dt; s.k += s.v * dt; }
    s.wide += ((state === "active" || picked ? 1 : 0) - s.wide) * ease(7);
    g.scale.setScalar(s.k);
    g.position.y = HOVER + (s.k - 1) * 0.5 + (state === "active" ? 0.12 : 0) + (still ? 0 : 0.045 * Math.sin(t * 1.1 + phase));
    g.position.x = state === "veto" && !still ? 0.05 * Math.sin(t * 30) * Math.exp(-((t * 1.4) % 4) * 2) : 0; // lắc đầu
    mat.color.lerp(colors[state], ease(6)); mat.sheenColor.copy(mat.color).lerp(WHITE, 0.55);
    if (ring.current) { ring.current.scale.setScalar(0.001 + s.wide); ring.current.visible = s.wide > 0.02; }
  });

  return (
    <group position={at}>
      <mesh geometry={kit.dish} material={kit.dish_} castShadow receiveShadow scale={end ? 0.66 : 1} />
      <mesh ref={ring} geometry={kit.ring} material={ringMat} position-y={0.17} rotation-x={-Math.PI / 2} castShadow />
      <group ref={ball} position-y={HOVER}>
        <mesh geometry={kit.ball} material={mat} castShadow receiveShadow />
        <Track pins={pins} id={id} r={R} />
      </group>
    </group>
  );
}

function Pipe({ curve, color, width }: { curve: Curve<Vector3>; color: string; width: number }) {
  const tube = useMemo(() => new TubeGeometry(curve, 56, width, 10), [curve, width]);
  useEffect(() => () => tube.dispose(), [tube]);
  const mat = useMemo(() => soft("#ffffff", { velvet: 0.2 }), []);
  const goal = useMemo(() => new Color(color), [color]);
  useTick(({ ease }) => { mat.color.lerp(goal, ease(5)); });
  return <mesh geometry={tube} material={mat} castShadow receiveShadow />;
}

const PER = 5;
/** Hạt dữ liệu: dày và nhanh trên đường đang chạy, lác đác khi chờ. */
function Beads({ lines, live, waiting, kit }: { lines: Line[]; live: string | null; waiting: boolean; kit: Kit }) {
  const mesh = useRef<InstancedMesh>(null);
  const tmp = useMemo(() => ({ m: new Matrix4(), p: new Vector3(), s: new Vector3(), q: new Quaternion(), c: new Color() }), []);
  const grown = useRef<number[]>([]);
  useTick(({ t, ease }) => {
    if (!mesh.current) return;
    let n = 0;
    lines.forEach((l, i) => {
      const on = l.id === live;
      const size = (grown.current[i] ?? 0) + ((on ? 1.15 : waiting ? 0.8 : 0) - (grown.current[i] ?? 0)) * ease(5);
      grown.current[i] = size;
      if (size < 0.02) return;
      const count = on ? PER : 1;
      if (on) tmp.c.set("#ffffff"); else tmp.c.set(toneOf(l.source).strong);
      for (let j = 0; j < count; j += 1) {
        const u = on ? (t * (1.9 / l.curve.getLength()) + j / count) % 1 : ((t * 0.16 + i * 0.37) % 1) * 2.4;
        if (u > 1) continue;
        l.curve.getPointAt(u, tmp.p);
        tmp.m.compose(tmp.p, tmp.q, tmp.s.setScalar(size * smooth(0, 0.12, u) * (1 - smooth(0.88, 1, u))));
        mesh.current!.setMatrixAt(n, tmp.m); mesh.current!.setColorAt(n, tmp.c); n += 1;
      }
    });
    mesh.current.count = n;
    mesh.current.instanceMatrix.needsUpdate = true;
    if (mesh.current.instanceColor) mesh.current.instanceColor.needsUpdate = true;
  });
  return <instancedMesh ref={mesh} args={[kit.bead, kit.bead_, lines.length * PER]} castShadow frustumCulled={false} />;
}

/** Bệ tròn thấp, mép bo, giữa trũng. */
function dish() {
  const r = R * 1.18; const h = 0.13; const b = 0.055;
  const p = [new Vector2(0.001, 0), new Vector2(r - b, 0)];
  for (let i = 0; i <= 6; i += 1) { const a = -Math.PI / 2 + (i / 6) * Math.PI; p.push(new Vector2(r - b + Math.cos(a) * b, h / 2 + Math.sin(a) * (h / 2))); }
  p.push(new Vector2(r * 0.72, h), new Vector2(r * 0.6, h * 0.55), new Vector2(0.001, h * 0.4));
  return new LatheGeometry(p, 56);
}

/** Đường nối nằm sát mặt bàn, luồn dưới các bệ ở giữa; cặp đường ngược chiều lượn sang hai bên để không đè nhau. */
function arch(a: Vector3, b: Vector3, small: boolean, twin: boolean) {
  const d = b.clone().sub(a); const len = d.length(); d.divideScalar(len);
  const side = new Vector3(-d.z, 0, d.x);
  const r = R * 0.98; const bow = twin ? 0.62 : 0.05 * len;
  const p0 = a.clone().addScaledVector(d, r).addScaledVector(side, twin ? 0.16 : 0).setY(0.07);
  const p3 = b.clone().addScaledVector(d, small ? -R * 0.6 : -r).addScaledVector(side, twin ? 0.16 : 0).setY(0.07);
  const c0 = p0.clone().lerp(p3, 0.3).addScaledVector(side, bow).setY(0.07);
  const c1 = p0.clone().lerp(p3, 0.7).addScaledVector(side, bow).setY(0.07);
  return new CubicBezierCurve3(p0, c0, c1, p3);
}
const loop = (a: Vector3) => new CatmullRomCurve3(
  ([[-0.45, 0.1, 0.55], [-0.95, 0.35, 0.9], [-1.3, 0.55, 0.35], [-1.1, 0.35, -0.2], [-0.68, 0.1, -0.15]] as const).map(([x, y, z]) => new Vector3(a.x + x, y, a.z + z)), false, "centripetal");
