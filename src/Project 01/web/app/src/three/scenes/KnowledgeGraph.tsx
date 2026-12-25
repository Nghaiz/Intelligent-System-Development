import { useThree } from "@react-three/fiber";
import { Maximize, Minus, Plus } from "lucide-react";
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type RefObject } from "react";
import { Color, type Group, type InstancedMesh, Matrix4, PerspectiveCamera, Quaternion, SphereGeometry, Vector3 } from "three";
import type { GraphNode } from "@/api/types";
import { useTheme } from "@/lib/prefs";
import { layout } from "../force";
import { between, rod } from "../geometry";
import { kindColor } from "../kinds";
import { soft } from "../materials";
import { clamp, smooth, useTick } from "../motion";
import { TONES } from "../palette";
import { Stage, Turntable } from "../Stage";

/**
 * Đồ thị tri thức. Trang truyền nút và cạnh, cảnh tự xếp chỗ và giữ vị trí cũ khi dữ liệu thêm bớt.
 * `path`: id theo thứ tự, mọi nút của đường đi phải có trong `nodes`; khi có, các nút đó bước ra trước thành một hàng.
 * `kinds`: chỉ hiện các loại này. Thêm so với bản thiết kế: `picked` để trang chọn nút từ ô tìm (bỏ trống thì cảnh tự nhớ nút vừa bấm).
 */
export type KnowledgeGraphProps = {
  nodes: GraphNode[];
  links: { source: string; target: string; type: string }[];
  path?: string[];
  kinds?: string[];
  picked?: string | null;
  onPick?(id: string): void;
};

const MAX_LINKS = 1600;
const HOP = 0.7; // giây mỗi chặng của đường đi
const short = (s: string, max = 26) => (s.length > max ? `${s.slice(0, max - 1).trimEnd()}…` : s);

type View = { zoom: number; hover: number };

export default function KnowledgeGraph({ nodes, links, path, kinds, picked, onPick }: KnowledgeGraphProps) {
  const [own, setOwn] = useState<string | null>(null);
  const focus = picked === undefined ? own : picked;
  const view = useRef<View>({ zoom: 1, hover: -1 });
  const labels = useRef<(HTMLDivElement | null)[]>([]);
  const pick = (id: string | null) => { setOwn(id); if (id) onPick?.(id); };
  const strong = useMemo(() => new Set(path ?? []), [path]);
  const zoom = (k: number) => () => { view.current.zoom = k ? clamp(view.current.zoom * k, 0.6, 6) : 1; };
  return (
    <Stage label={`Đồ thị tri thức gồm ${nodes.length} khái niệm và ${links.length} quan hệ`} still="KnowledgeGraph" fov={32} span={14} bounce={TONES.leaf.soft} sun={[-6, 12, 10]}
      overlay={
        <>
          {nodes.map((n, i) => (
            <div key={n.id} ref={(el) => { labels.current[i] = el; }} className="absolute top-0 left-0 text-center text-[13px] leading-tight font-semibold whitespace-nowrap opacity-0 transition-opacity duration-200"
              style={{ color: "var(--ink)", textShadow: "0 0 2px var(--soft), 0 0 4px var(--soft), 0 0 6px var(--soft)" }}>
              {n.id === focus || strong.has(n.id) ? <span className="block max-w-60 text-[15px] text-balance whitespace-normal">{short(n.name, 90)}</span> : short(n.name)}
            </div>
          ))}
          <div className="pointer-events-auto absolute right-4 bottom-4 z-10 flex gap-2">
            {([["Phóng to", Plus, 1.35], ["Thu nhỏ", Minus, 1 / 1.35], ["Vừa khung", Maximize, 0]] as const).map(([name, Icon, k]) => (
              <button key={name} type="button" aria-label={name} title={name} onClick={() => { zoom(k)(); if (!k) setOwn(null); }}
                className="grid size-10 cursor-pointer place-items-center rounded-full transition-transform duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 active:scale-90" style={{ background: "var(--paper, #fff)", color: "var(--ink)" }}>
                <Icon className="size-[18px]" aria-hidden />
              </button>
            ))}
          </div>
        </>
      }>
      {nodes.length > 0 && <Web nodes={nodes} links={links} path={path} kinds={kinds} focus={focus} onPick={pick} view={view} labels={labels} />}
    </Stage>
  );
}

type WebProps = Omit<KnowledgeGraphProps, "picked" | "onPick"> & { focus: string | null; onPick: (id: string | null) => void; view: RefObject<View>; labels: RefObject<(HTMLDivElement | null)[]> };

function Web({ nodes, links, path, kinds, focus, onPick, view, labels }: WebProps) {
  const theme = useTheme();
  const known = useRef(new Map<string, Vector3>());
  const pan = useRef<Group>(null);
  const balls = useRef<InstancedMesh>(null); const rods = useRef<InstancedMesh>(null); const beads = useRef<InstancedMesh>(null);
  const { gl, size, camera, invalidate } = useThree();

  const upright = size.width < size.height * 0.9;
  const reach = upright ? [5, 7.8] : [7.8, 5.1];
  const tan = Math.tan((32 * Math.PI) / 360);
  const dist = Math.max(reach[1]! / tan, (reach[0]! / tan) * (size.height / size.width));
  useLayoutEffect(() => {
    if (!(camera instanceof PerspectiveCamera)) return;
    camera.position.set(0, 0, dist); camera.lookAt(0, 0, 0);
    camera.near = dist * 0.1; camera.far = dist * 3; camera.updateProjectionMatrix(); invalidate();
  }, [camera, dist, invalidate]);

  const model = useMemo(() => {
    const degree = new Map<string, number>();
    for (const l of links) { degree.set(l.source, (degree.get(l.source) ?? 0) + 1); degree.set(l.target, (degree.get(l.target) ?? 0) + 1); }
    const index = new Map(nodes.map((n, i) => [n.id, i]));
    const usable = links.filter((l) => l.source !== l.target && index.has(l.source) && index.has(l.target));
    // nhiều cạnh quá thì mỗi nút chỉ giữ vài cạnh đầu, để đồ thị còn đọc được
    let kept = usable;
    if (usable.length > MAX_LINKS) {
      const used = new Map<string, number>(); const each = Math.ceil((MAX_LINKS * 1.4) / nodes.length);
      kept = usable.filter((l) => {
        const a = used.get(l.source) ?? 0; const b = used.get(l.target) ?? 0;
        if (Math.min(a, b) >= each) return false;
        used.set(l.source, a + 1); used.set(l.target, b + 1);
        return true;
      }).slice(0, MAX_LINKS);
    }
    const spots = layout(nodes.map((n) => ({ id: n.id, r: 0.15 + 0.075 * Math.sqrt(Math.min(50, degree.get(n.id) ?? 0)) })), kept, known.current);
    if (upright) for (const s of spots) s.p.set(s.p.y, -s.p.x, s.p.z);
    for (const s of spots) known.current.set(s.id, upright ? new Vector3(-s.p.y, s.p.x, s.p.z) : s.p.clone());
    const near = nodes.map(() => new Set<number>());
    for (const l of usable) { const a = index.get(l.source)!; const b = index.get(l.target)!; near[a]!.add(b); near[b]!.add(a); }
    return { spots, index, near, edges: kept.map((l) => [index.get(l.source)!, index.get(l.target)!] as const), colors: nodes.map((n) => new Color(kindColor(n.label))) };
  }, [nodes, links, upright]);

  const live = useRef(new Map<string, { p: Vector3; k: number; c: Color }>());
  const kit = useMemo(() => ({ ball: new SphereGeometry(1, 28, 20), rod: rod(7), white: soft("#ffffff", { velvet: 0.4 }), line: soft("#ffffff", { velvet: 0 }) }), []);
  const chosen = focus === null ? -1 : (model.index.get(focus) ?? -1);
  const route = useMemo(() => (path ?? []).flatMap((id) => { const i = model.index.get(id); return i === undefined ? [] : [i]; }), [path, model]);
  const onRoute = useMemo(() => new Map(route.map((n, i) => [n, i])), [route]);
  const shown = useMemo(() => nodes.map((n, i) => !kinds || kinds.includes(n.label) || onRoute.has(i)), [nodes, kinds, onRoute]);
  const started = useRef(0);
  useEffect(() => { started.current = -1; invalidate(); }, [route, chosen, shown, invalidate]);
  useEffect(() => { view.current.zoom = chosen >= 0 && route.length < 2 ? clamp(4.2 / (1.5 + 0.2 * Math.sqrt(model.near[chosen]!.size)), 1.2, 2.1) : 1; }, [chosen, route, view, model]);

  const screen = useRef<{ x: number; y: number; r: number; z: number }[]>([]);
  // con trỏ: rê để hiện tên, bấm để chọn, bấm chỗ trống để thôi chọn, lăn chuột để phóng sau khi đã bấm vào khung
  useEffect(() => {
    const el = gl.domElement; let x0 = 0; let y0 = 0; let engaged = false;
    const at = (e: PointerEvent) => {
      const box = el.getBoundingClientRect(); const x = e.clientX - box.left; const y = e.clientY - box.top;
      let best = -1; let score = Infinity;
      screen.current.forEach((s, i) => {
        const d = Math.hypot(s.x - x, s.y - y);
        if (s.r > 0 && d < s.r + 7 && d - s.r + s.z * 0.02 < score) { score = d - s.r + s.z * 0.02; best = i; }
      });
      return best;
    };
    const move = (e: PointerEvent) => {
      const i = e.buttons ? -1 : at(e);
      if (i !== view.current.hover) { view.current.hover = i; el.style.cursor = i >= 0 ? "pointer" : "grab"; invalidate(); }
    };
    const down = (e: PointerEvent) => { x0 = e.clientX; y0 = e.clientY; engaged = true; };
    const up = (e: PointerEvent) => {
      if (Math.hypot(e.clientX - x0, e.clientY - y0) > 6) return;
      const i = at(e); onPick(i >= 0 ? nodes[i]!.id : null);
    };
    const leave = () => { view.current.hover = -1; engaged = false; };
    const wheel = (e: WheelEvent) => {
      if (!engaged && !e.ctrlKey && !e.metaKey) return;
      e.preventDefault();
      view.current.zoom = clamp(view.current.zoom * Math.exp(-e.deltaY * 0.0014), 0.6, 6); invalidate();
    };
    el.addEventListener("pointermove", move); el.addEventListener("pointerdown", down); el.addEventListener("pointerup", up); el.addEventListener("pointerleave", leave);
    el.addEventListener("wheel", wheel, { passive: false });
    return () => {
      el.removeEventListener("pointermove", move); el.removeEventListener("pointerdown", down); el.removeEventListener("pointerup", up); el.removeEventListener("pointerleave", leave);
      el.removeEventListener("wheel", wheel);
    };
  }, [gl, nodes, onPick, view, invalidate]);

  const tmp = useMemo(() => ({ m: new Matrix4(), v: new Vector3(), a: new Vector3(), b: new Vector3(), s: new Vector3(), q: new Quaternion(), inv: new Matrix4(), c: new Color(), front: new Vector3() }), []);
  const labelled = useRef(new Set<number>());

  useTick(({ t, ease, still }) => {
    if (!pan.current || !balls.current || !rods.current || !beads.current || !(camera instanceof PerspectiveCamera)) return;
    if (started.current < 0) started.current = t;
    const age = still ? 99 : t - started.current;
    const v = view.current; const walking = route.length > 1;
    const next = camera.zoom + (v.zoom - camera.zoom) * ease(5);
    if (Math.abs(next - camera.zoom) > 1e-4) { camera.zoom = next; camera.updateProjectionMatrix(); }
    const target = chosen >= 0 && !walking ? tmp.v.copy(model.spots[chosen]!.p).negate() : tmp.v.set(0, 0, 0);
    pan.current.position.lerp(target, ease(4));
    pan.current.updateWorldMatrix(true, false);
    tmp.inv.copy(pan.current.matrixWorld).invert();

    const pale = theme === "dark" ? "#46546a" : "#eef3e2";
    const half = tan * dist; const wide = half * camera.aspect;
    tmp.front.copy(camera.position).applyMatrix4(tmp.inv).normalize();
    const now = nodes.map((n, i) => {
      const spot = model.spots[i]!;
      let o = live.current.get(n.id);
      if (!o) { o = { p: spot.p.clone().multiplyScalar(0.2), k: 0, c: new Color(pale) }; live.current.set(n.id, o); }
      const step = onRoute.get(i);
      const hot = walking ? step !== undefined : chosen < 0 || i === chosen || model.near[chosen]!.has(i);
      const come = step === undefined ? 0 : smooth(step * HOP * 0.6, step * HOP * 0.6 + 0.4, age);
      let goal = spot.r * (hot ? 1 : walking ? 0.5 : 0.55) * (i === chosen ? 1.35 : 1) * (v.hover === i ? 1.25 : 1);
      if (walking && step !== undefined) {
        // nút của đường đi bước ra trước thành một hàng, theo hướng nhìn
        const f = route.length > 1 ? step / (route.length - 1) - 0.5 : 0; 
        tmp.a.set(upright ? 0 : f * wide * 1.08, upright ? -f * half * 1.05 : Math.sin(f * 5) * half * 0.12, dist * 0.3).applyMatrix4(tmp.inv);
        o.p.lerp(tmp.a, ease(5)); goal = 0.045 * half * (0.7 + 0.5 * come);
      } else {
        tmp.a.copy(spot.p);
        if (chosen >= 0 && i !== chosen && hot) {
          // lân cận tụ lại quanh nút được chọn, giữ nguyên hướng, dạt về phía người xem
          const heart = model.spots[chosen]!; const room = 1.5 + 0.2 * Math.sqrt(model.near[chosen]!.size) + heart.r;
          tmp.a.sub(heart.p); const len = tmp.a.length() || 1;
          tmp.a.multiplyScalar(clamp(len, room, room * 1.45) / len).add(heart.p).addScaledVector(tmp.front, 0.5);
        }
        o.p.lerp(tmp.a, ease(4));
      }
      if (!shown[i]) goal = 0;
      o.k += (goal - o.k) * ease(7);
      if (hot) tmp.c.copy(model.colors[i]!); else tmp.c.set(pale).lerp(model.colors[i]!, 0.22);
      o.c.lerp(tmp.c, ease(6));
      tmp.m.compose(o.p, tmp.q.identity(), tmp.s.setScalar(Math.max(1e-4, o.k)));
      balls.current!.setMatrixAt(i, tmp.m); balls.current!.setColorAt(i, o.c);
      return o;
    });
    balls.current.count = nodes.length;

    let n = 0;
    const put = (a: Vector3, b: Vector3, r: number, c: Color) => { rods.current!.setMatrixAt(n, between(tmp.m, a, b, r)); rods.current!.setColorAt(n, c); n += 1; };
    const thin = 0.0026 * half; const bold = chosen >= 0 ? clamp(6 / Math.sqrt(model.near[chosen]!.size), 0.9, 2.1) : 1;
    for (const [a, b] of model.edges) {
      if (!shown[a] || !shown[b] || (walking && (onRoute.has(a) || onRoute.has(b)))) continue;
      const hot = !walking && (chosen < 0 || a === chosen || b === chosen);
      if (hot && chosen >= 0) tmp.c.copy(model.colors[a === chosen ? b : a]!).lerp(new Color(TONES.leaf.deep), 0.15);
      else if (hot) tmp.c.set(theme === "dark" ? "#7f8da6" : "#a9bb7c");
      else tmp.c.set(theme === "dark" ? "#38445a" : "#d3e0b2");
      put(now[a]!.p, now[b]!.p, (hot && chosen >= 0 ? thin * bold : hot ? thin : thin * 0.7) / Math.sqrt(camera.zoom), tmp.c);
    }
    tmp.c.set(TONES.coral.strong).lerp(new Color(TONES.coral.deep), 0.2);
    let dots = 0;
    for (let i = 1; i < route.length; i += 1) {
      const a = now[route[i - 1]!]!.p; const b = now[route[i]!]!.p;
      const grow = smooth((i - 1) * HOP + 0.5, i * HOP + 0.5, age);
      if (grow > 0) put(a, tmp.b.lerpVectors(a, b, grow), thin * 5, tmp.c);
      const u = still ? 0.5 : ((age * 0.55 - (i - 1)) % Math.max(1, route.length - 1) + route.length - 1) % (route.length - 1);
      if (grow >= 1 && u >= 0 && u < 1) {
        tmp.m.compose(tmp.a.lerpVectors(a, b, u), tmp.q.identity(), tmp.s.setScalar(0.018 * half));
        beads.current.setMatrixAt(dots, tmp.m); dots += 1;
      }
    }
    rods.current.count = n; beads.current.count = dots;
    for (const m of [balls.current, rods.current, beads.current]) { m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true; }

    // nhãn: nút quan trọng được chọn chỗ trước, nhãn nào đè lên nhãn đã đặt thì ẩn
    const scale = (size.height / 2) * camera.zoom / Math.tan((camera.fov * Math.PI) / 360);
    const order = nodes.map((_, i) => {
      const o = now[i]!;
      tmp.a.copy(o.p).applyMatrix4(pan.current!.matrixWorld);
      const away = tmp.a.distanceTo(camera.position);
      tmp.a.project(camera);
      screen.current[i] = { x: ((tmp.a.x + 1) / 2) * size.width, y: ((1 - tmp.a.y) / 2) * size.height, r: shown[i] ? (o.k * scale) / away : 0, z: away };
      const lead = walking ? (onRoute.has(i) ? 1e4 : -1) : i === chosen ? 1e4 : chosen >= 0 && !model.near[chosen]!.has(i) ? -1 : model.spots[i]!.r * 100 - away * 0.4;
      return { i, w: (i === v.hover ? 2e4 : lead) + (labelled.current.has(i) ? 6 : 0) };
    }).sort((a, b) => b.w - a.w);
    const crowd = clamp((size.width * size.height) / 9e5, 0.4, 1.4);
    const taken: [number, number, number, number][] = []; const kept = new Set<number>();
    for (const { i, w } of order) {
      const el = labels.current[i]; const s = screen.current[i]!;
      if (!el) continue;
      const force = w >= 1e4;
      const inside = s.r > 0 && s.x > 0 && s.x < size.width && s.y > 0 && s.y < size.height - 8;
      let ok = inside && w > 0 && (force || (kept.size < (chosen >= 0 ? 44 : 30) * camera.zoom * crowd && s.r > 3));
      if (ok) {
        const wd = force ? Math.min(240, nodes[i]!.name.length * 8.4) : Math.min(26, nodes[i]!.name.length) * 7.1; const h = force ? 16 * Math.ceil((nodes[i]!.name.length * 8.4) / 240) + 6 : 16;
        const x = Math.max(wd / 2 + size.width * 0.05, Math.min(size.width - wd / 2 - 14, s.x)); // giữ trọn chữ trong khung
        const y = s.y + s.r + 3; const box: [number, number, number, number] = [x - wd / 2, y, x + wd / 2, y + h];
        if (!force && taken.some((q) => box[0] < q[2] + 5 && box[2] > q[0] - 5 && box[1] < q[3] + 2 && box[3] > q[1] - 2)) ok = false;
        else { taken.push(box); el.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0) translateX(-50%)`; el.style.zIndex = force ? "3" : "1"; }
      }
      const opacity = ok ? "1" : "0";
      if (el.style.opacity !== opacity) el.style.opacity = opacity;
      if (ok) kept.add(i);
    }
    labelled.current = kept;
  }, 0);

  return (
    <>
      <Turntable drift={focus || route.length ? 0 : 0.006} pitchRange={1.1}>
        <group ref={pan}>
          <instancedMesh key={`n${nodes.length}`} ref={balls} args={[kit.ball, kit.white, nodes.length]} castShadow receiveShadow frustumCulled={false} />
          <instancedMesh key={`l${model.edges.length + route.length}`} ref={rods} args={[kit.rod, kit.line, model.edges.length + route.length + 1]} receiveShadow frustumCulled={false} />
          <instancedMesh key={`b${route.length}`} ref={beads} args={[kit.ball, kit.white, route.length + 1]} frustumCulled={false} />
        </group>
      </Turntable>
    </>
  );
}
