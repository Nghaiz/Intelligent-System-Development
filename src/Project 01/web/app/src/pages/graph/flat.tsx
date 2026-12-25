import { useMemo } from "react";
import { Vector3 } from "three";
import type { GraphNode } from "@/api/types";
import { layout } from "@/three/force";
import { kindColor } from "@/three/kinds";
import { FlatGraph } from "@/viz/flat-graph";
import type { Link } from "./use-graph";

type Props = { nodes: GraphNode[]; links: Link[]; path?: string[]; kinds?: string[]; picked: string | null; onPick: (id: string) => void };

/** Bản phẳng của đồ thị: xếp bằng cùng bộ lực với cảnh 3D rồi ép dẹt. */
export default function Flat({ nodes, links, path, kinds, picked, onPick }: Props) {
  const at = useMemo(() => new Map(layout(nodes.map((n) => ({ id: n.id, r: 0.2 })), links, new Map<string, Vector3>(), 0.05).map((s) => [s.id, [s.p.x, s.p.y] as const])), [nodes, links]);
  const shown = nodes.filter((n) => !kinds || kinds.includes(n.label) || path?.includes(n.id));
  return <FlatGraph label="Đồ thị tri thức dạng phẳng" nodes={shown.map((n) => ({ id: n.id, name: n.name, color: kindColor(n.label) }))} links={links} at={at} picked={picked} path={path} onPick={onPick} />;
}
