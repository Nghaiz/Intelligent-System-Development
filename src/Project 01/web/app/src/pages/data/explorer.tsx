import { ChevronLeft, ChevronRight } from "lucide-react";
import { motion } from "motion/react";
import { useState } from "react";
import { z } from "zod";
import { useDbPage, useDbStats, useDbTables, useMetric } from "@/api/hooks";
import { num, pct } from "@/lib/format";
import { SPRING } from "@/lib/tone";
import { cn } from "@/lib/utils";
import { Band, Heading } from "@/ui/band";
import { Button } from "@/ui/button";
import { Load, Skeleton } from "@/ui/states";
import { Bars } from "@/viz/bars";
import { Figure } from "@/viz/figure";
import { Histogram } from "@/viz/histogram";
import { colName, HIDDEN, sayValue, SETS } from "./sets";

const PAGE = 8;
const one = z.object({ positive_rate: z.number() }).optional();
const summarySchema = z.object({ patients_lab: one, brfss: one, hospital: one, pima: one, frankfurt: one }).transform((d): Record<string, { positive_rate: number } | undefined> => d);
const UNIT: Record<string, string> = { hba1c: "%", bmi: "kg/m²", glucose: "mg/dL", age: "tuổi" };

/** Chọn một trong năm bộ, xem phân bố từng cột và vài dòng thật. */
export function Explorer() {
  const tables = useDbTables(), summary = useMetric("data_summary", summarySchema);
  const [set, setSet] = useState("patients_lab");
  const [col, setCol] = useState("hba1c");
  const [offset, setOffset] = useState(0);
  const open = (t: string) => { setSet(t); setCol(SETS[t]?.col ?? ""); setOffset(0); };
  return (
    <>
      <Band under="clear">
        <div className="wrap">
          <Heading title="Năm bộ dữ liệu" />
          <Load query={tables} skeleton={<Skeleton className="mt-10 h-96" />}>{(all) => (
            <div className="mt-10 grid grid-cols-1 gap-x-20 gap-y-12 lg:grid-cols-12">
              <div role="group" aria-label="Bộ dữ liệu" className="lg:col-span-5">
                {Object.entries(SETS).flatMap(([id, s]) => {
                  const t = all.find((x) => x.name === id), on = id === set, rate = summary.data?.[id]?.positive_rate;
                  return t ? [(
                    <button key={id} type="button" aria-pressed={on} onClick={() => open(id)} className="relative block w-full border-b px-5 py-5 text-left first:border-t">
                      {on ? <motion.span layoutId="set-fill" transition={SPRING} className="absolute inset-0 bg-soft" /> : null}
                      <span className="relative flex items-baseline justify-between gap-4"><span className={cn("font-display text-lg font-bold tracking-tight", on && "text-deep")}>{s.name}</span><span className="font-display text-lg font-bold tabular-nums">{num(t.rows, 0)}</span></span>
                      <span className="relative mt-1 block text-ink-2">{on ? s.use : s.source}</span>
                      {on ? <span className="relative mt-1 block text-sm text-ink-2">{s.source}{rate ? `. ${pct(rate, 0)} dòng là ca dương tính` : ""}.</span> : null}
                    </button>
                  )] : [];
                })}
              </div>
              <div className="lg:col-span-7"><Spread table={set} col={col} /></div>
            </div>
          )}</Load>
        </div>
      </Band>
      <Rows table={set} col={col} onCol={setCol} offset={offset} onOffset={setOffset} />
    </>
  );
}

function Spread({ table, col }: { table: string; col: string }) {
  const stats = useDbStats(table, col);
  return (
    <Load query={stats} skeleton={<Skeleton className="h-96" />}>{({ column: c }) => {
      const spread = c.kind === "num" && c.hist.length > 2;
      const missing = c.null_pct ? `Thiếu ở ${pct(c.null_pct, 0)} số dòng. ` : "";
      const top = [...c.top].sort((a, b) => (a.value.startsWith("[") ? a.value.localeCompare(b.value, "vi", { numeric: true }) : 0)).slice(0, 10);
      return (
        <Figure title={colName(c.name)} note={spread && c.min != null && c.max != null ? `${missing}Thấp nhất ${num(c.min, 1)}, cao nhất ${num(c.max, 1)}. ${num(c.distinct, 0)} giá trị khác nhau.` : `${missing}${num(c.distinct, 0)} giá trị khác nhau.`}>
          {spread ? <Histogram key={`${table}-${c.name}`} bins={c.hist} mean={c.mean} unit={UNIT[c.name]} label={`Phân bố ${colName(c.name)}`} />
            : <Bars key={`${table}-${c.name}`} label={`Số dòng theo ${colName(c.name)}`} format={(v) => num(v, 0)} rows={(c.kind === "num" ? c.hist.map((h) => ({ value: num(h.x0, 1), n: h.n })) : top).map((t) => ({ id: t.value, label: sayValue(c.name, t.value), value: t.n }))} />}
        </Figure>
      );
    }}</Load>
  );
}

function Rows({ table, col, onCol, offset, onOffset }: { table: string; col: string; onCol: (c: string) => void; offset: number; onOffset: (n: number) => void }) {
  const page = useDbPage(table, PAGE, offset);
  return (
    <Band fill="soft">
      <div className="wrap">
        <Load query={page} skeleton={<Skeleton className="h-96" />}>{(p) => {
          const cols = p.columns.map((c) => c.name).filter((c) => !HIDDEN.has(c));
          return (
            <>
              <div className="flex flex-wrap items-end justify-between gap-6">
                <Heading title="Vài dòng thật">Bấm tên cột để xem phân bố của cột đó.</Heading>
                <div className="flex items-center gap-3"><span className="text-ink-2 tabular-nums">{num(p.offset + 1, 0)} đến {num(Math.min(p.offset + p.limit, p.total), 0)}</span>
                  <Button variant="outline" size="icon" aria-label="Các dòng trước" disabled={!p.offset} onClick={() => onOffset(Math.max(0, offset - PAGE))}><ChevronLeft /></Button>
                  <Button variant="outline" size="icon" aria-label="Các dòng sau" disabled={p.offset + p.limit >= p.total} onClick={() => onOffset(offset + PAGE)}><ChevronRight /></Button>
                </div>
              </div>
              <div className="mt-8 overflow-x-auto" role="region" aria-label="Các dòng dữ liệu" tabIndex={0}>
                <table className="w-full text-left tabular-nums">
                  <thead><tr className="border-b-2 border-ink">{cols.map((c) => <th key={c} scope="col" className="pr-7 whitespace-nowrap"><button type="button" aria-pressed={c === col} onClick={() => onCol(c)} className={cn("min-h-12 font-semibold underline-offset-[7px] transition-colors hover:text-deep", c === col ? "text-deep underline decoration-[3px]" : "")}>{colName(c)}</button></th>)}</tr></thead>
                  <tbody>{p.rows.map((r, i) => <tr key={i} className="border-b">{cols.map((c) => { const v = r[c]; return <td key={c} className={cn("py-3 pr-7 whitespace-nowrap", c === col && "font-semibold")}>{v === null || v === undefined ? <span className="text-ink-2">trống</span> : typeof v === "number" && !["Có", "Không"].includes(sayValue(c, String(v))) ? num(v, 2) : sayValue(c, String(v))}</td>; })}</tr>)}</tbody>
                </table>
              </div>
            </>
          );
        }}</Load>
      </div>
    </Band>
  );
}
