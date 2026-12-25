import { lazy, Suspense, useState, type ComponentType, type ReactNode } from "react";
import { useGraphOverview, useMenu, useGraphPath, usePatients, useSurface } from "@/api/hooks";
import type { Tone } from "./palette";

const BloodFlow = lazy(() => import("./scenes/BloodFlow"));

const AgentNetwork = lazy(() => import("./scenes/AgentNetwork"));
const KnowledgeGraph = lazy(() => import("./scenes/KnowledgeGraph"));
const PatientCloud = lazy(() => import("./scenes/PatientCloud"));
const RiskSurface = lazy(() => import("./scenes/RiskSurface"));
const Eye = lazy(() => import("./scenes/Eye"));
const Molecule = lazy(() => import("./scenes/Molecule"));
const Meal = lazy(() => import("./scenes/Meal"));
const Person = lazy(() => import("@/viz/person"));

const q = () => new URLSearchParams(location.search);
const number = (key: string, or: number) => Number(q().get(key) ?? or);

function Frame({ tone, children, tools }: { tone: Tone; children: ReactNode; tools?: ReactNode }) {
  return (
    <div data-tone={tone} className="flex h-dvh flex-col" style={{ background: q().get("bg") ?? "var(--soft)" }}>
      <div className="relative min-h-0 flex-1"><Suspense fallback={null}>{children}</Suspense></div>
      {tools && !q().has("bare") && <div className="flex flex-wrap items-center gap-4 p-4 text-ink">{tools}</div>}
    </div>
  );
}

function BloodDemo() {
  const [a1c, set] = useState(number("a1c", 7));
  return (
    <Frame tone="sky" tools={<label className="flex items-center gap-3">HbA1c {a1c.toFixed(1)}%<input type="range" min={4} max={14} step={0.1} value={a1c} onChange={(e) => set(+e.target.value)} /></label>}>
      <BloodFlow a1c={a1c} />
    </Frame>
  );
}

const RUN: Record<"A" | "B", readonly string[]> = {
  A: ["Supervisor", "Intake", "Risk", "Treatment", "RuleGuard", "Treatment", "RuleGuard", "Nutrition", "Lifestyle", "Pharmacy", "FollowUp", "Monitor"],
  B: ["Supervisor", "Knowledge", "Nutrition", "RuleGuard", "Advisor", "Critic"],
};
function AgentDemo() {
  const [flow, setFlow] = useState<"A" | "B">(q().get("flow") === "B" ? "B" : "A");
  const [step, setStep] = useState(number("step", -1));
  const [picked, pick] = useState<string>();
  const run = RUN[flow];
  return (
    <Frame tone="leaf" tools={<>
      <button type="button" onClick={() => { setFlow(flow === "A" ? "B" : "A"); setStep(-1); }}>Luồng {flow}</button>
      <button type="button" onClick={() => setStep((s) => (s >= run.length ? -1 : s + 1))}>Bước tiếp</button><span>{step < 0 ? "chờ" : run[step] ?? "xong"}</span></>}>
      <AgentNetwork flow={flow} active={run[step]} done={step < 0 ? [] : run.slice(0, step)} veto={flow === "A" && step === 5} picked={picked} onPick={pick} compact={q().has("compact")} />
    </Frame>
  );
}

function GraphDemo() {
  const { data } = useGraphOverview({ origin: q().has("all") ? undefined : "clinical", limit: 300 });
  const [walk, setWalk] = useState(q().has("path"));
  const route = useGraphPath(walk ? "D:metformin" : null, walk ? "CON:ckd" : null).data;
  const [picked, pick] = useState<string | null>(q().get("pick"));
  return (
    <Frame tone="leaf" tools={<><button type="button" onClick={() => setWalk(!walk)}>Đường đi metformin tới bệnh thận</button><button type="button" onClick={() => pick(null)}>Bỏ chọn</button><span>{picked}</span></>}>
      {data && <KnowledgeGraph nodes={data.nodes} links={data.links} path={walk ? route?.order : undefined} picked={picked} onPick={pick} kinds={q().get("kinds")?.split(",")} />}
    </Frame>
  );
}

const AXES = ["scatter", "hba1c", "glucose", "bmi", "age"] as const;
function CloudDemo() {
  const { data } = usePatients();
  const [axis, setAxis] = useState<(typeof AXES)[number]>(AXES.find((a) => a === q().get("axis")) ?? "scatter");
  const [prob, setProb] = useState(q().has("prob"));
  const [row, hover] = useState<number | null>(null);
  return (
    <Frame tone="leaf" tools={<>{AXES.map((a) => <button key={a} type="button" onClick={() => setAxis(a)}>{a}</button>)}<button type="button" onClick={() => setProb(!prob)}>Đổi màu</button><span>{row === null ? "" : data?.points[row]?.join(", ")}</span></>}>
      {data && <PatientCloud data={data} axis={axis} colorBy={prob ? "prob" : "diabetes"} onHover={hover} />}
    </Frame>
  );
}

function RiskDemo() {
  const { data } = useSurface({ age: 58, sex: "female", bmi: 27.5, hypertension: 1 });
  const [at, set] = useState({ hba1c: number("a1c", 7.4), glucose: number("glucose", 170) });
  if (!data) return null;
  const near = (list: number[], v: number) => list.reduce((b, x, k) => (Math.abs(x - v) < Math.abs((list[b] ?? x) - v) ? k : b), 0);
  const prob = data.prob[near(data.hba1c, at.hba1c) * data.glucose.length + near(data.glucose, at.glucose)] ?? 0;
  return (
    <Frame tone="sky" tools={<><label>HbA1c {at.hba1c}<input type="range" min={4} max={10} step={0.1} value={at.hba1c} onChange={(e) => set({ ...at, hba1c: +e.target.value })} /></label>
      <label>Đường huyết {at.glucose}<input type="range" min={70} max={300} value={at.glucose} onChange={(e) => set({ ...at, glucose: +e.target.value })} /></label></>}>
      <RiskSurface surface={data} now={{ ...at, prob }} goal={q().has("nogoal") ? undefined : { hba1c: 5.6, glucose: 110 }} onPlace={set} />
    </Frame>
  );
}

function EyeDemo() {
  const [step, set] = useState(number("step", 0));
  const phase = step === 2 ? "looking" : step === 3 ? "done" : "idle";
  return (
    <Frame tone="violet" tools={<button type="button" onClick={() => set((step + 1) % 4)}>{["Chọn ảnh", "Bắt đầu xem", "Chấm xong", "Bỏ ảnh"][step]}</button>}>
      <Eye image={step ? (q().get("img") ?? "/static/img/retina/grade3_1.jpg") : undefined} phase={phase} grade={step === 3 ? number("grade", 3) : undefined} />
    </Frame>
  );
}

const DRUGS = ["metformin", "gliclazid", "glimepirid", "glibenclamid", "glipizid", "dapagliflozin", "empagliflozin", "sitagliptin", "vildagliptin", "linagliptin", "saxagliptin", "pioglitazon", "acarbose", "semaglutid", "liraglutid", "insulin", "chất lạ"];
function MoleculeDemo() {
  const [drug, set] = useState(q().get("drug") ?? "metformin");
  return <Frame tone="mint" tools={DRUGS.map((d) => <button key={d} type="button" onClick={() => set(d)}>{d}</button>)}><Molecule drug={drug} /></Frame>;
}

const PERSON = { height_cm: 158, weight_kg: 58 };
function MealDemo() {
  const { data } = useMenu(PERSON);
  const [menu, setMenu] = useState(number("menu", 0)); const [option, setOption] = useState(number("option", 0)); const [meal, setMeal] = useState(number("meal", 1));
  const list = data?.menus[menu]?.options[option]?.meals; const now = list?.[meal];
  const typed = q().get("dishes")?.split("~~").map((name) => ({ name, kcal: 0, protein_g: 0, fat_g: 0, carb_g: 0, code: name, portion: "1 phần" }));
  return (
    <Frame tone="honey" tools={<>{data?.menus.map((m, i) => <button key={m.id} type="button" onClick={() => setMenu(i)}>{m.label}</button>)}
      <button type="button" onClick={() => setOption((option + 1) % 3)}>Phương án {option + 1}</button>{list?.map((m, i) => <button key={m.slot} type="button" onClick={() => setMeal(i)}>{m.label}</button>)}</>}>
      {typed ? <Meal items={typed} slot="trua" /> : now && <Meal items={now.items} slot={now.slot} />}
    </Frame>
  );
}

const PersonDemo = () => <Frame tone="sky"><Person cm={162} kg={58} sex="male" age={62} /></Frame>;

/** Mỗi cảnh một bản thử có nút chỉnh, dùng cho /kit/<cảnh>. Tham số trên địa chỉ: ?bare, ?bg=%23fff và các giá trị đầu. */
export const DEMOS: Record<string, ComponentType> = { BloodFlow: BloodDemo, AgentNetwork: AgentDemo, KnowledgeGraph: GraphDemo, PatientCloud: CloudDemo, RiskSurface: RiskDemo, Eye: EyeDemo, Molecule: MoleculeDemo, Meal: MealDemo, Person: PersonDemo };

export default function Demo({ scene }: { scene: string }) {
  const View = DEMOS[scene];
  return View ? <View /> : <p className="p-8">Chưa có cảnh {scene}. Đang có: {Object.keys(DEMOS).join(", ")}.</p>;
}
