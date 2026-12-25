import { z } from "zod";
import { useMetric } from "@/api/hooks";
import type { Tone } from "@/lib/tone";
import type { Cluster } from "@/viz/dot-field";

const count = z.record(z.string(), z.number());
const schema = z.object({ chunks: z.number(), docs: z.number(), by_source: count, by_lang: count, docs_by_source: count });
export const useLibrary = () => useMetric("kb_chunks", schema);

/** Chỗ của từng đĩa trong khung hình: [ngang, dọc], máy lớn rồi tới điện thoại. */
type Spot = { label: string; tone: Tone; wide: readonly [number, number]; tall: readonly [number, number] };
const SOURCES: Record<string, Spot> = {
  europepmc: { label: "Europe PMC", tone: "sky", wide: [0.66, 0.46], tall: [0.68, 0.36] },
  wikipedia_vi: { label: "Wikipedia tiếng Việt", tone: "honey", wide: [0.13, 0.36], tall: [0.2, 0.84] },
  medlineplus: { label: "MedlinePlus", tone: "mint", wide: [0.24, 0.64], tall: [0.55, 0.88] },
  niddk: { label: "NIDDK", tone: "violet", wide: [0.27, 0.13], tall: [0.87, 0.84] },
  cdc: { label: "CDC", tone: "rose", wide: [0.07, 0.62], tall: [0.12, 0.06] },
  who: { label: "WHO", tone: "sky", wide: [0.08, 0.13], tall: [0.12, 0.26] },
  bo_y_te: { label: "Bộ Y tế", tone: "coral", wide: [0.1, 0.87], tall: [0.19, 0.56] },
};
/** Bản dịch tiếng Việt của MedlinePlus nằm chung một đĩa. */
export const homeOf = (source: string) => (source === "medlineplus_vi" ? "medlineplus" : source);
export const sourceName = (source: string) => SOURCES[homeOf(source)]?.label ?? source;
export const sourceTone = (source: string): Tone => SOURCES[homeOf(source)]?.tone ?? "leaf";

export function clustersOf(bySource: Record<string, number>, tall: boolean): Cluster[] {
  const total = new Map<string, number>();
  for (const [s, n] of Object.entries(bySource)) total.set(homeOf(s), (total.get(homeOf(s)) ?? 0) + n);
  return [...total].flatMap(([id, n]): Cluster[] => { const s = SOURCES[id]; return s ? [{ id, label: s.label, tone: s.tone, count: n, at: tall ? s.tall : s.wide }] : []; });
}
