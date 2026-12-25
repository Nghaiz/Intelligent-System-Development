import { CartesianGrid, ComposedChart, Line, ReferenceArea, ReferenceLine, Tooltip, XAxis, YAxis } from "recharts";
import { num } from "@/lib/format";
import { Tip } from "./tip";

export type LinePoint = { x: number; y: number; note?: string };
type Props = {
  points: readonly LinePoint[];
  /** Vùng mục tiêu, tô nền. */
  target?: readonly [number, number]; targetLabel?: string;
  /** Vạch báo động, ví dụ 70 mg/dL. */
  alarm?: number;
  formatX: (x: number) => string; unit: string; digits?: number; domainY?: readonly [number, number]; height?: number; label: string;
};

/** Đường theo thời gian có vùng mục tiêu; điểm ra ngoài vùng đổi màu. */
export function TargetLine({ points, target, targetLabel = "Mục tiêu", alarm, formatX, unit, digits = 0, domainY, height = 340, label }: Props) {
  const color = (y: number) => (alarm !== undefined && y < alarm ? "var(--danger)" : target && y > target[1] ? "var(--coral)" : target && y < target[0] ? "var(--sky)" : "var(--mint)");
  return (
    <div className="w-full">
    <div role="img" aria-label={label} style={{ height }}>
      <ComposedChart responsive data={[...points]} style={{ width: "100%", height: "100%" }} margin={{ top: 16, right: 16, bottom: 4, left: 0 }}>
        <CartesianGrid vertical={false} stroke="var(--line)" />
        {target ? <ReferenceArea y1={target[0]} y2={target[1]} fill="var(--mint)" fillOpacity={0.22} /> : null}
        {alarm !== undefined ? <ReferenceLine y={alarm} stroke="var(--danger)" strokeWidth={2} strokeDasharray="6 5" /> : null}
        <XAxis dataKey="x" type="number" scale="time" domain={["dataMin", "dataMax"]} tickFormatter={formatX} tick={{ fill: "var(--ink-2)", fontSize: 15 }} tickLine={false} axisLine={{ stroke: "var(--ink-2)" }} minTickGap={48} tickMargin={10} height={36} />
        <YAxis domain={domainY ? [...domainY] : ["auto", "auto"]} tickFormatter={(v: number) => num(v, digits)} tick={{ fill: "var(--ink-2)", fontSize: 15 }} tickLine={false} axisLine={false} width={48} />
        <Tooltip cursor={{ stroke: "var(--ink-2)", strokeWidth: 1.5 }} content={({ active, payload }) => {
          const p: unknown = payload?.[0]?.payload;
          if (!active || !p || typeof p !== "object" || !("x" in p) || !("y" in p) || typeof p.x !== "number" || typeof p.y !== "number") return null;
          return <Tip title={formatX(p.x)} rows={[{ value: `${num(p.y, digits)} ${unit}`, color: color(p.y), label: "note" in p && typeof p.note === "string" ? p.note : undefined }]} />;
        }} />
        <Line dataKey="y" type="monotone" stroke="var(--deep)" strokeWidth={3} animationDuration={450} activeDot={{ r: 9, stroke: "var(--paper)", strokeWidth: 3, fill: "var(--deep)" }}
          dot={({ cx, cy, index }) => (typeof cx === "number" && typeof cy === "number" ? <circle key={index} cx={cx} cy={cy} r={6} fill={color(points[index ?? 0]?.y ?? 0)} stroke="var(--paint, var(--paper))" strokeWidth={2} /> : <g key={index} />)} />
      </ComposedChart>
    </div>
      <ul className="mt-2 flex flex-wrap gap-x-6 gap-y-1 text-ink-2">
        {target ? <li className="flex items-center gap-2"><span aria-hidden className="h-4 w-6 bg-[color-mix(in_oklab,var(--mint)_40%,var(--paper))]" />{targetLabel} {num(target[0], digits)} đến {num(target[1], digits)} {unit}</li> : null}
        {alarm !== undefined ? <li className="flex items-center gap-2"><span aria-hidden className="w-6 border-t-2 border-dashed border-danger" />Dưới {num(alarm, digits)} {unit} là hạ đường huyết</li> : null}
      </ul>
    </div>
  );
}
