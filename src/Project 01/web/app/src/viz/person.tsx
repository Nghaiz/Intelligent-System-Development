import { useEffect, useMemo, useRef, type CSSProperties } from "react";
import { CapsuleGeometry, Color, type Group, LatheGeometry, type Mesh, SphereGeometry, TorusGeometry, Vector2, Vector3 } from "three";
import type { Level } from "@/lib/health";
import { TONE_HEX, type Tone } from "@/lib/tone";
import { cn } from "@/lib/utils";
import { Fit } from "@/three/Fit";
import { soft } from "@/three/materials";
import { clamp, useTick } from "@/three/motion";
import { Pin, type Pins, Track, usePins } from "@/three/pins";
import { Ground, Stage, Turntable } from "@/three/Stage";

export type Spot = "eyes" | "mouth" | "neck" | "heart" | "liver" | "kidney" | "bladder" | "waist" | "hand" | "leg" | "feet";
export type Mark = {
  id: string; at: Spot; side: "left" | "right";
  /** Dòng to và dòng nhỏ dưới nó. */
  label: string; note?: string; level?: Level;
};
export type PersonProps = { cm: number; kg: number; sex?: "male" | "female" | null; age?: number | null; marks?: readonly Mark[]; tone?: Tone; className?: string };

/** Người đất nặn: cao thấp theo chiều cao, đầy đặn theo BMI, tóc bạc từ 60 tuổi. `marks` là nhãn chỉ vào từng chỗ trên người. */
export default function Person({ cm, kg, sex, age, marks = [], tone = "sky", className }: PersonProps) {
  const pins = usePins();
  return (
    <Stage className={className} label={`Người cao ${cm} cm, nặng ${kg} kg${marks.length ? `. ${marks.map((m) => `${m.label} ${m.note ?? ""}`).join(". ")}` : ""}`} flat={<FlatPerson marks={marks} />} fov={26} span={2.4} bounce={TONE_HEX[tone].soft} sun={[2, 7, 4]}
      overlay={marks.map((m) => <Pin key={m.id} pins={pins} id={m.id}><Callout {...m} /></Pin>)}>
      <Fit points={FRAME} dir={[0, 0.1, 1]} pad={[0.02, 0.05]} />
      <Turntable yawRange={0.7} pitchRange={0.08} sway={0.12}>
        <Ground size={8} opacity={0.16} />
        <Body cm={cm} kg={kg} sex={sex ?? null} age={age ?? null} tone={tone} marks={marks} pins={pins} />
      </Turntable>
    </Stage>
  );
}

/** Ảnh tĩnh và các nhãn viết thành danh sách, dùng khi máy không có WebGL. */
const FlatPerson = ({ marks }: { marks: readonly Mark[] }) => (
  <div className="flex h-full items-center justify-center gap-6">
    <img src={`${import.meta.env.BASE_URL}models/still/Person.webp`} alt="" className="h-full min-w-0 object-contain" />
    {marks.length ? <ul className="shrink-0 space-y-3">{marks.map((m) => <li key={m.id} data-level={m.level} className="flex items-start gap-2.5"><span aria-hidden className={cn("mt-1.5 size-3.5 rounded-full border-2 border-ink", m.level ? "bg-level" : "bg-paper")} /><span><span className="block font-display text-lg leading-tight font-bold">{m.label}</span>{m.note ? <span className="text-sm">{m.note}</span> : null}</span></li>)}</ul> : null}
  </div>
);

/** Khung ngắm cố định, để người cao và người thấp nhìn ra khác nhau. */
const FRAME = [new Vector3(-0.42, 0, 0), new Vector3(0.42, 0, 0), new Vector3(0, 1.93, 0), new Vector3(0, -0.06, 0.3)];

/** Điểm nằm giữa mặt, giữa thân cần vạch dài hơn để nhãn ra khỏi đầu và cánh tay. */
const INNER = new Set<Spot>(["heart", "liver", "kidney", "bladder", "neck"]);
const HEAD = new Set<Spot>(["eyes", "mouth"]);
const HEAD_REACH = { "--away": "calc(var(--reach, 5.5rem) + 3rem)" } as CSSProperties;
const INNER_REACH = { "--away": "calc(var(--reach, 5.5rem) + 3.75rem)" } as CSSProperties;
/** Vạch từ bụng dưới phải vượt qua bàn tay; còn nhãn ở bàn tay nằm xa trục thân nhất nên hẹp chỗ hơn. */
const LOW_REACH = { "--away": "calc(var(--reach, 5.5rem) + clamp(3.75rem, 14cqi, 5.5rem))" } as CSSProperties;
const HAND_REACH = { "--off": "8.5rem" } as CSSProperties;

function Callout({ at, label, note, level, side }: Mark) {
  const left = side === "left";
  return (
    <div data-level={level} style={at === "bladder" ? LOW_REACH : INNER.has(at) ? INNER_REACH : HEAD.has(at) ? HEAD_REACH : at === "hand" ? HAND_REACH : undefined} className="relative size-0">
      <span className={cn("absolute top-0 size-4 -translate-1/2 rounded-full border-[3px] border-ink", level ? "bg-level" : "bg-paper")} />
      <span className={cn("absolute top-0 h-0.5 w-(--away,var(--reach,5.5rem)) -translate-y-1/2 bg-ink", left ? "right-2" : "left-2")} />
      <span className={cn("absolute top-0 w-max max-w-(--room,11rem) -translate-y-1/2 leading-tight sm:max-w-[min(var(--room,11rem),calc(50cqi-var(--away,var(--reach,5.5rem))-var(--off,4.25rem)))]", left ? "right-[calc(var(--away,var(--reach,5.5rem))+1rem)] text-right" : "left-[calc(var(--away,var(--reach,5.5rem))+1rem)]")}>
        <span className="block font-display text-base leading-tight font-bold sm:text-[clamp(1rem,3.2cqi,var(--text-xl))]">{label}</span>
        {note ? <span className="mt-0.5 block text-sm leading-snug text-ink">{note}</span> : null}
      </span>
    </div>
  );
}

const SKIN = "#f3bd9b";
/** Nửa đường bao thân, tính từ hông lên cổ, với độ đầy đặn `g` (1 là vừa người). */
function outline(g: number) {
  const belly = 0.158 * g ** 1.75;
  const key: [number, number][] = [[0.001, 0.66], [0.13 * g, 0.665], [0.172 * g ** 1.25, 0.73], [Math.max(belly, 0.13), 0.9], [0.168 * g ** 1.1, 1.06], [0.176 * g ** 0.7, 1.16], [0.135, 1.235], [0.062, 1.275], [0.056, 1.33]];
  const out: Vector2[] = [];
  for (let i = 0; i < key.length - 1; i += 1) {
    const p = [key[Math.max(0, i - 1)], key[i], key[i + 1], key[Math.min(key.length - 1, i + 2)]] as [number, number][];
    for (let j = 0; j < 6; j += 1) out.push(new Vector2(Math.max(0.001, spline(p, 0, j / 6)), spline(p, 1, j / 6)));
  }
  out.push(new Vector2(0.056, 1.33));
  return out;
}
function spline(p: [number, number][], k: 0 | 1, t: number) {
  const [a, b, c, d] = p.map((v) => v[k]) as [number, number, number, number];
  return 0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3);
}
const DEEP = 0.76; // thân người dẹt theo chiều trước sau

/** Chỗ đặt nhãn trên mặt trước của người. */
function spotAt(at: Spot, g: number, side: "left" | "right"): [number, number, number] {
  const x = side === "left" ? -1 : 1;
  switch (at) {
    case "eyes": return [0.062 * x, 1.49, 0.17];
    case "mouth": return [0.03 * x, 1.4, 0.175];
    case "neck": return [0.04 * x, 1.29, 0.06];
    case "heart": return [0.06, 1.11, 0.13 * g];
    case "liver": return [-0.09, 0.99, 0.125 * g];
    case "kidney": return [0.1 * x * g, 0.93, 0.115 * g ** 1.6];
    case "bladder": return [0.02 * x, 0.76, 0.13 * g];
    case "waist": return [0.15 * x * g ** 1.7, 0.86, 0.04];
    case "hand": return [(0.27 + 0.08 * (g - 1)) * x + 0.02 * x, 0.71, 0.05];
    case "leg": return [0.1 * x, 0.4, 0.07];
    case "feet": return [0.1 * x, 0.06, 0.12];
  }
}

function Body({ cm, kg, sex, age, tone, marks, pins }: { cm: number; kg: number; sex: "male" | "female" | null; age: number | null; tone: Tone; marks: readonly Mark[]; pins: Pins }) {
  const bmi = kg / (cm / 100) ** 2;
  const goal = { g: clamp(Math.sqrt(bmi / 21.5), 0.8, 1.42), s: clamp(cm / 165, 0.72, 1.24) };
  const now = useRef({ g: goal.g, s: goal.s, built: 0 });
  const root = useRef<Group>(null), torso = useRef<Mesh>(null), limbs = useRef<Group>(null), head = useRef<Group>(null), eyes = useRef<Group>(null);
  const grey = (age ?? 40) >= 60;
  const mat = useMemo(() => ({
    skin: soft(SKIN, { velvet: 0.4 }), shirt: soft(TONE_HEX[tone].strong, { velvet: 0.4 }), pants: soft(new Color(TONE_HEX[tone].deep).lerp(new Color(TONE_HEX[tone].strong), 0.22), { velvet: 0.06 }),
    hair: soft(grey ? "#c9ccd3" : "#3a2c2a", { velvet: 0.25 }), ink: soft("#2a2230", { velvet: 0 }), shoe: soft("#ffffff", { velvet: 0.2 }), lip: soft("#c4604f", { velvet: 0 }), cheek: soft("#f0a184", { velvet: 0.5 }),
  }), [tone, grey]);
  const geo = useMemo(() => ({
    ball: new SphereGeometry(1, 40, 28), leg: new CapsuleGeometry(0.078, 0.55, 10, 24), arm: new CapsuleGeometry(0.046, 0.4, 10, 20), sleeve: new CapsuleGeometry(0.063, 0.13, 10, 20),
    smile: new TorusGeometry(0.042, 0.0075, 10, 24, Math.PI * 0.8), cap: new SphereGeometry(1, 40, 24, 0, Math.PI * 2, 0, Math.PI * 0.52),
  }), []);
  useEffect(() => () => { Object.values(geo).forEach((g) => g.dispose()); }, [geo]);

  useTick(({ t, ease, still }) => {
    const n = now.current;
    n.g += (goal.g - n.g) * ease(7); n.s += (goal.s - n.s) * ease(7);
    if (torso.current && Math.abs(n.built - n.g) > 0.0015) {
      torso.current.geometry.dispose();
      torso.current.geometry = new LatheGeometry(outline(n.g), 44);
      n.built = n.g;
    }
    const thick = n.g ** 1.1, breath = still ? 0 : Math.sin(t * 1.7) * 0.006;
    root.current?.scale.set(0.35 + 0.65 * n.s, n.s, 0.35 + 0.65 * n.s);
    torso.current?.scale.set(1 + breath, 1, DEEP * (1 + breath * 2));
    limbs.current?.children.forEach((el) => {
      const side = el.name.endsWith("l") ? -1 : 1;
      if (el.name.startsWith("leg")) { el.scale.set(thick, 1, thick); el.position.x = side * 0.088 * thick; }
      else { el.scale.set(0.6 + 0.4 * thick, 1, 0.6 + 0.4 * thick); el.position.x = side * (0.168 * n.g ** 0.7 + 0.012); el.rotation.z = side * (0.2 + 0.36 * (n.g - 1) + breath * 2); }
    });
    if (head.current) { head.current.rotation.z = still ? 0 : Math.sin(t * 0.7) * 0.035; head.current.rotation.y = still ? 0 : Math.sin(t * 0.43) * 0.12; head.current.position.y = breath * 0.6; }
    eyes.current?.scale.set(1, !still && t % 4.2 < 0.12 ? 0.12 : 1, 1);
  });

  const Ball = ({ at, r, m }: { at: [number, number, number]; r: [number, number, number]; m: keyof typeof mat }) => <mesh geometry={geo.ball} material={mat[m]} position={at} scale={r} castShadow receiveShadow />;
  return (
    <group ref={root}>
      <mesh ref={torso} material={mat.shirt} castShadow receiveShadow />
      <group ref={limbs}>
        {(["l", "r"] as const).map((k) => (
          <group key={`leg${k}`} name={`leg${k}`}>
            <mesh geometry={geo.leg} material={mat.pants} position-y={0.42} castShadow receiveShadow />
            <Ball at={[0, 0.045, 0.045]} r={[0.066, 0.05, 0.115]} m="shoe" />
          </group>
        ))}
        {(["l", "r"] as const).map((k) => (
          <group key={`arm${k}`} name={`arm${k}`} position-y={1.165}>
            <mesh geometry={geo.arm} material={mat.skin} position-y={-0.235} castShadow receiveShadow />
            <mesh geometry={geo.sleeve} material={mat.shirt} position-y={-0.075} castShadow receiveShadow />
          </group>
        ))}
      </group>
      <group ref={head}>
        <Ball at={[0, 1.47, 0]} r={[0.158, 0.172, 0.155]} m="skin" />
        {[-1, 1].map((x) => <Ball key={x} at={[0.155 * x, 1.455, 0]} r={[0.024, 0.036, 0.022]} m="skin" />)}
        <mesh geometry={geo.cap} material={mat.hair} position={[0, 1.492, -0.012]} scale={[0.172, 0.17, 0.17]} rotation-x={-0.42} castShadow />
        <Ball at={[0, 1.475, -0.05]} r={[0.168, 0.158, 0.125]} m="hair" />
        {sex === "female" ? null : <Ball at={[0.035, 1.612, 0.075]} r={[0.105, 0.04, 0.07]} m="hair" />}
        {sex === "female" ? <><Ball at={[0, 1.43, -0.085]} r={[0.165, 0.185, 0.095]} m="hair" /><Ball at={[0, 1.655, -0.075]} r={[0.07, 0.06, 0.065]} m="hair" /></> : null}
        <group ref={eyes} position={[0, 1.475, 0]}>{[-1, 1].map((x) => <Ball key={x} at={[0.055 * x, 0, 0.147]} r={[0.0135, 0.018, 0.009]} m="ink" />)}</group>
        {[-1, 1].map((x) => <Ball key={x} at={[0.088 * x, 1.43, 0.124]} r={[0.024, 0.016, 0.01]} m="cheek" />)}
        <mesh geometry={geo.smile} material={mat.lip} position={[0, 1.44, 0.149]} rotation={[0.12, 0, Math.PI * 1.1]} />
      </group>
      {marks.map((m) => <Track key={m.id} pins={pins} id={m.id} position={spotAt(m.at, goal.g, m.side)} />)}
    </group>
  );
}
