import { X } from "lucide-react";
import { lazy, useMemo, useState } from "react";
import { useSearchParams } from "react-router";
import type { GraphNode } from "@/api/types";
import { num } from "@/lib/format";
import type { Tone } from "@/lib/tone";
import { cn } from "@/lib/utils";
import { kindColor, kindName } from "@/three/kinds";
import { Band, Heading } from "@/ui/band";
import { Button } from "@/ui/button";
import { PathLine } from "@/ui/path-line";
import { SceneSlot } from "@/ui/scene-slot";
import { Segmented } from "@/ui/segmented";
import { Failed, Loading } from "@/ui/states";
import { hasWebGL } from "@/viz/has-webgl";
import { NodePanel } from "./node-panel";
import { NodeSearch } from "./node-search";
import { relationBack, relationName } from "./relation";
import { type Layer, useGraph } from "./use-graph";
import { Whole } from "./whole";

const KnowledgeGraph = lazy(() => import("@/three/scenes/KnowledgeGraph"));
const Flat = lazy(() => import("./flat"));
const START = [{ a: "LC:00003431", b: "CON:egfr_lt30", say: "Vì sao suy thận nặng không dùng Glucophage" }, { a: "LC:00017456", b: "CON:ckd", say: "Vì sao bệnh thận mạn hay dùng Jardiance" }] as const;
const TONE: Record<string, Tone> = { Drug: "mint", DrugClass: "mint", Product: "mint", Compound: "mint", Food: "honey", Condition: "coral", Disease: "coral", Complication: "coral", SideEffect: "coral", Symptom: "coral", Guideline: "sky", GuidelineRule: "sky", Document: "sky", Gene: "rose", Pathway: "rose" };

export default function Graph() {
  const [params, setParams] = useSearchParams();
  const picked = params.get("id"), to = params.get("to");
  const [layer, setLayer] = useState<Layer>("clinical");
  const [off, setOff] = useState<ReadonlySet<string>>(new Set());
  const [known, setKnown] = useState<ReadonlyMap<string, GraphNode>>(new Map());
  const { base, around, all, path, order } = useGraph(layer, picked, to);
  const find = (id: string | null) => (id ? all.nodes.find((n) => n.id === id) ?? known.get(id) : undefined);
  const node = find(picked), end = find(to);
  const go = (id: string | null, next: string | null = null) => setParams({ ...(id ? { id } : {}), ...(next ? { to: next } : {}) }, { replace: true, preventScrollReset: true });
  const remember = (n: GraphNode | undefined) => { if (n) setKnown((m) => new Map(m).set(n.id, n)); };
  const counts = useMemo(() => { const m = new Map<string, number>(); for (const n of all.nodes) m.set(n.label, (m.get(n.label) ?? 0) + 1); return [...m].sort((a, b) => b[1] - a[1]); }, [all.nodes]);
  const kinds = useMemo(() => (off.size ? counts.map(([k]) => k).filter((k) => !off.has(k)) : undefined), [counts, off]);
  const flip = (k: string) => setOff((s) => { const next = new Set(s); if (!next.delete(k)) next.add(k); return next; });
  const scene = { nodes: all.nodes, links: all.links, path: order, kinds, picked, onPick: (id: string) => go(id) };
  const steps = order?.map((id) => all.nodes.find((n) => n.id === id)).filter((n) => n !== undefined);

  return (
    <>
      <section className="band z-10" data-fill="soft" data-paint="leaf" data-shot="graph">
        <div className="relative flex flex-col lg:min-h-[max(44rem,calc(100dvh-var(--bar)-1rem))]">
          <div className="wrap pointer-events-none relative z-10 pt-8 md:pt-10">
            <div className="pointer-events-auto lg:w-[23rem]">
              <h1 className="enter-text text-3xl lg:whitespace-nowrap">Đồ thị tri thức</h1>
              <div className="enter-text mt-6 space-y-3 [--i:1]">
                <NodeSearch label="Tìm một khái niệm" placeholder="Metformin, phở, suy thận" value={picked} name={node?.name} onChange={(id, n) => { remember(n); go(id); }} />
                {picked ? <NodeSearch label="Tìm đường tới khái niệm khác" placeholder="Tìm đường tới" value={to} name={end?.name} onChange={(id, n) => { remember(n); go(picked, id); }} /> : null}
              </div>
              <div className="enter-text mt-6 [--i:2] lg:min-h-[17rem]" aria-live="polite">
                {node && !order ? <NodePanel node={node} nodes={around?.nodes ?? []} links={around?.links ?? []} onPick={(id) => go(id)} /> : null}
                {order && steps ? <p className="font-display text-xl font-bold tracking-tight">{node?.name} tới {end?.name}: {num(order.length - 1, 0)} bước.</p> : null}
                {to && path.isError ? <p className="font-semibold">{path.error.message}</p> : null}
                {to && path.data && path.data.order.length === 0 ? <p className="font-semibold">Hai khái niệm này chưa có đường nối.</p> : null}
                {!picked ? <ul className="space-y-1.5">{START.map((s) => <li key={s.a}><Button variant="link" className="text-left whitespace-normal" onClick={() => go(s.a, s.b)}>{s.say}</Button></li>)}</ul> : <Button variant="outline" size="sm" className="mt-5" onClick={() => go(null)}><X />Xem cả đồ thị</Button>}
              </div>
            </div>
          </div>
          <div className="enter-figure relative h-[34rem] lg:absolute lg:top-0 lg:right-0 lg:bottom-18 lg:left-[max(26rem,calc((100vw-80rem)/2+24rem))] lg:h-auto lg:[mask-image:linear-gradient(to_right,transparent,#000_2rem),linear-gradient(to_top,transparent,#000_2rem)] lg:[mask-composite:intersect]">
            <SceneSlot label={`Đồ thị ${num(all.nodes.length, 0)} khái niệm, ${num(all.links.length, 0)} quan hệ`} fallback={<Flat {...scene} />} loading={<Loading label="Đang xếp đồ thị" className="h-full" />}>
              {base.isError ? <Failed error={base.error} onRetry={() => void base.refetch()} className="h-full justify-center" /> : !base.data ? <Loading label="Đang đọc đồ thị" className="h-full" /> : hasWebGL() ? <KnowledgeGraph {...scene} /> : <Flat {...scene} />}
            </SceneSlot>
          </div>
          <div className="wrap relative z-10 mt-auto flex flex-wrap items-center gap-x-6 gap-y-3 pt-6 pb-6 lg:pointer-events-none lg:[&>*]:pointer-events-auto">
            <Segmented size="sm" label="Lớp đồ thị" value={layer} onChange={(l) => { setLayer(l); setOff(new Set()); }} options={[{ value: "clinical", label: "Lâm sàng" }, { value: "all", label: "Toàn bộ" }]} />
            <ul className="flex flex-wrap gap-x-1 lg:pointer-events-none!" aria-label="Lọc theo loại">
              {counts.slice(0, 9).map(([k, n]) => (
                <li key={k} className="pointer-events-auto"><button type="button" aria-pressed={!off.has(k)} onClick={() => flip(k)} className={cn("flex min-h-11 items-center gap-2 rounded-lg px-2.5 transition-[opacity,background-color] hover:bg-deep/8", off.has(k) && "line-through opacity-55")}>
                  <span aria-hidden className="size-4 rounded-full" style={{ background: kindColor(k) }} />{kindName(k)}<span className="text-ink-2 tabular-nums">{num(n, 0)}</span>
                </button></li>
              ))}
            </ul>
          </div>
        </div>
      </section>
      {order && steps && steps.length > 1 ? (
        <Band>
          <div className="wrap">
            <Heading title={`Từ ${node?.name ?? ""} tới ${end?.name ?? ""}`}>Bấm một nút để xem nó còn nối với gì.</Heading>
            <PathLine key={order.join()} className="mt-12" onPick={(id) => { go(id); scrollTo({ top: 0, behavior: "smooth" }); }} active={picked ?? undefined}
              nodes={steps.map((n) => ({ id: n.id, name: n.name, kind: kindName(n.label), tone: TONE[n.label] ?? "leaf" }))}
              links={order.slice(1).map((id, i) => { const a = order[i], l = path.data?.links.find((x) => (x.source === a && x.target === id) || (x.source === id && x.target === a)); return !l ? "nối với" : l.source === a ? relationName(l.type) : relationBack(l.type); })} />
          </div>
        </Band>
      ) : null}
      <Whole fill={order ? "soft" : "paper"} />
    </>
  );
}
