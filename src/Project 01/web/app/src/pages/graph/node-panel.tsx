import { useMemo } from "react";
import type { GraphNode } from "@/api/types";
import { num } from "@/lib/format";
import { kindColor, kindName } from "@/three/kinds";
import { relationBack, relationName } from "./relation";
import type { Link } from "./use-graph";

type Props = { node: GraphNode; nodes: readonly GraphNode[]; links: readonly Link[]; onPick: (id: string) => void };

/** Nút đang chọn nối với gì, gom theo từng quan hệ; bấm một tên để đi tiếp. */
export function NodePanel({ node, nodes, links, onPick }: Props) {
  const groups = useMemo(() => {
    const names = new Map(nodes.map((n) => [n.id, n]));
    const out = new Map<string, { type: string; away: boolean; ends: GraphNode[] }>();
    for (const l of links) {
      const away = l.source === node.id;
      if (!away && l.target !== node.id) continue;
      const end = names.get(away ? l.target : l.source);
      if (!end || end.id === node.id) continue;
      const k = `${l.type}-${away}`, g = out.get(k) ?? { type: l.type, away, ends: [] };
      if (!g.ends.some((e) => e.id === end.id)) g.ends.push(end);
      out.set(k, g);
    }
    // Quan hệ có nghĩa với người bệnh đứng trước, lời nhắc trong tài liệu đứng sau
    const last = new Set(["MENTIONS", "CITED_FROM", "PART_OF", "MAPS_TO", "SAME_AS"]);
    return [...out.values()].sort((a, b) => Number(last.has(a.type)) - Number(last.has(b.type)) || b.ends.length - a.ends.length);
  }, [node.id, nodes, links]);
  return (
    <div>
      <p className="flex items-center gap-2 text-ink-2"><span aria-hidden className="size-4 rounded-full" style={{ background: kindColor(node.label) }} />{kindName(node.label)}</p>
      <h2 className="mt-1 text-xl">{node.name}</h2>
      {groups.length ? (
        <dl className="mt-4 max-h-[20rem] space-y-4 overflow-y-auto pr-3 [scrollbar-width:thin]" tabIndex={0} aria-label={`Quan hệ của ${node.name}`}>
          {groups.map((g) => (
            <div key={`${g.type}-${g.away}`}>
              <dt className="font-semibold text-deep first-letter:uppercase">{g.away ? relationName(g.type) : relationBack(g.type)}</dt>
              <dd className="mt-1 flex flex-wrap gap-x-4 gap-y-1">
                {g.ends.slice(0, 6).map((e) => <button key={e.id} type="button" onClick={() => onPick(e.id)} className="max-w-full text-left underline decoration-deep/30 decoration-2 underline-offset-4 transition-colors hover:text-deep hover:decoration-deep">{e.name.length > 60 ? `${e.name.slice(0, 59)}…` : e.name}</button>)}
                {g.ends.length > 6 ? <span className="text-ink-2">và {num(g.ends.length - 6, 0)} nút nữa</span> : null}
              </dd>
            </div>
          ))}
        </dl>
      ) : <p className="mt-3 text-ink-2">Đang lấy các quan hệ của nút này.</p>}
    </div>
  );
}
