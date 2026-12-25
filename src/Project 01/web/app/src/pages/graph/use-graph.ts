import { useEffect, useMemo, useState } from "react";
import { useGraphAround, useGraphOverview, useGraphPath } from "@/api/hooks";
import type { GraphNode } from "@/api/types";

export type Link = { source: string; target: string; type: string };
export type Layer = "clinical" | "all";
type Bag = { nodes: GraphNode[]; links: Link[] };
const key = (l: Link) => `${l.source}|${l.type}|${l.target}`;
const join = (...bags: (Bag | undefined)[]): Bag => {
  const nodes = new Map<string, GraphNode>(), links = new Map<string, Link>();
  for (const b of bags) { b?.nodes.forEach((n) => nodes.set(n.id, n)); b?.links.forEach((l) => links.set(key(l), l)); }
  return { nodes: [...nodes.values()], links: [...links.values()] };
};

/** Lớp đang xem, cộng lân cận của những nút đã mở và đường đi giữa hai nút. */
export function useGraph(layer: Layer, picked: string | null, to: string | null) {
  const base = useGraphOverview(layer === "clinical" ? { origin: "clinical", limit: 300 } : { limit: 160 });
  const around = useGraphAround(picked ? { id: picked, hops: 1, limit: 60 } : null);
  const path = useGraphPath(picked, to);
  const here = picked && around.data?.nodes.some((n) => n.id === picked) ? around.data : undefined;
  const [opened, setOpened] = useState<Bag>({ nodes: [], links: [] });
  useEffect(() => { if (here) setOpened((o) => join(o, here)); }, [here]);
  useEffect(() => { setOpened({ nodes: [], links: [] }); }, [layer]);
  const order = to && picked !== to ? path.data?.order : undefined;
  const all = useMemo(() => join(base.data, opened, order ? path.data : undefined), [base.data, opened, order, path.data]);
  return { base, around: here, all, path, order };
}
