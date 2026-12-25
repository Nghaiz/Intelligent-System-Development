import { lazy, useMemo, useState } from "react";
import type { z } from "zod";
import { usePatients } from "@/api/hooks";
import type { patientsSchema } from "@/api/types";
import { num, pct } from "@/lib/format";
import { TONE_HEX } from "@/lib/tone";
import { SceneSlot } from "@/ui/scene-slot";
import { Segmented } from "@/ui/segmented";
import { Failed, Loading } from "@/ui/states";
import { FlatCloud } from "@/viz/flat-cloud";
import { hasWebGL } from "@/viz/has-webgl";

const PatientCloud = lazy(() => import("@/three/scenes/PatientCloud"));
type Patients = z.infer<typeof patientsSchema>;
const AXES = [{ value: "scatter", label: "Cả ba" }, { value: "hba1c", label: "HbA1c" }, { value: "glucose", label: "Đường huyết" }, { value: "bmi", label: "BMI" }, { value: "age", label: "Tuổi" }] as const;
type Axis = (typeof AXES)[number]["value"];
/** Mốc để nói một câu về từng chỉ số: cột nào, từ bao nhiêu, đọc thế nào. */
const MARK = { hba1c: [0, 6.5, "HbA1c từ 6,5 %"], glucose: [1, 200, "đường huyết từ 200 mg/dL"], bmi: [2, 30, "BMI từ 30"], age: [3, 60, "từ 60 tuổi"] } as const;

function sentence(d: Patients, axis: Axis) {
  const share = (rows: Patients["points"]) => rows.filter((p) => p[5] === 1).length / Math.max(1, rows.length);
  if (axis === "scatter") return `${num(d.points.length, 0)} người lấy ngẫu nhiên từ ${num(d.total, 0)} hồ sơ, ${pct(share(d.points), 0)} có bệnh.`;
  const whole = (v: number) => pct(v, 0).replace(" ", "\u00a0");
  const [col, at, say] = MARK[axis], high = d.points.filter((p) => p[col] >= at), low = d.points.filter((p) => p[col] < at);
  return `Trong nhóm ${say} trở lên, ${whole(share(high))} có bệnh. Nhóm còn lại là ${whole(share(low))}.`;
}

export function Hero() {
  const query = usePatients(), d = query.data;
  const [axis, setAxis] = useState<Axis>("scatter");
  const [by, setBy] = useState<"diabetes" | "prob">("diabetes");
  const [row, setRow] = useState<number | null>(null);
  const p = row === null ? undefined : d?.points[row];
  const say = useMemo(() => (d ? sentence(d, axis) : ""), [d, axis]);
  const flat = useMemo(() => (d?.points ?? []).map((q) => ({ x: q[axis === "scatter" ? 0 : MARK[axis][0]], y: axis === "scatter" || axis === "hba1c" ? q[1] : q[0], color: q[5] ? TONE_HEX.coral.strong : TONE_HEX.sky.strong })), [d, axis]);
  const keys = by === "diabetes" ? [["sky", "Không bệnh"], ["coral", "Có bệnh"]] : [["sky", "Đoán thấp"], ["honey", "Lưng chừng"], ["coral", "Đoán cao"]];
  return (
    <section className="band z-10" data-fill="soft" data-paint="leaf" data-shot="data">
      <div className="relative flex flex-col lg:min-h-[max(43rem,calc(100dvh-var(--bar)-4rem))]">
        <div className="wrap pointer-events-none relative z-10 pt-8 md:pt-10">
          <div className="pointer-events-auto lg:w-[24rem]">
            <h1 className="enter-text text-3xl">Mỗi hạt là một người</h1>
            <p className="enter-text mt-4 min-h-[4.5rem] text-lg [--i:1]" aria-live="polite">{say}</p>
            <div className="enter-text mt-6 space-y-4 [--i:2]">
              <Segmented size="sm" className="gap-0.5 p-0.5 max-sm:[&>button]:px-1.5" label="Xếp theo" value={axis} onChange={setAxis} options={AXES} />
              <Segmented label="Tô màu theo" value={by} onChange={setBy} size="sm" options={[{ value: "diabetes", label: "Thực tế" }, { value: "prob", label: "Mô hình đoán" }]} />
              <ul className="flex flex-wrap gap-x-5 gap-y-1">{keys.map(([tone, label]) => <li key={label} data-tone={tone} className="flex items-center gap-2"><span aria-hidden className="size-4 rounded-full bg-strong" />{label}</li>)}</ul>
            </div>
            <div className="mt-7 hidden min-h-28 lg:block" aria-live="polite">
              {p ? <><p className="font-display text-xl font-bold tracking-tight">{num(p[3], 0)} tuổi, HbA1c {num(p[0], 1)} %</p><p className="mt-1">Đường huyết {num(p[1], 0)} mg/dL, BMI {num(p[2], 1)}. Mô hình đoán {pct(p[4], 0)}, thực tế {p[5] ? "có bệnh" : "không bệnh"}.</p></> : <p className="text-ink-2">Rê vào một hạt để xem đó là ai. Kéo để xoay.</p>}
            </div>
          </div>
        </div>
        <div className="enter-figure relative mb-[calc(var(--hang)*-1)] h-[30rem] lg:absolute lg:top-0 lg:right-[3vw] lg:bottom-[calc(var(--hang)*-1)] lg:left-[max(24rem,calc((100vw-80rem)/2+23rem))] lg:m-0 lg:h-auto lg:[mask-image:linear-gradient(to_right,transparent,#000_2rem)]">
          <SceneSlot label="Đám mây hồ sơ người bệnh">
            {query.isError ? <Failed error={query.error} onRetry={() => void query.refetch()} className="h-full justify-center" /> : !d ? <Loading label="Đang lấy hồ sơ. Lần đầu máy chủ phải chạy mô hình nên hơi lâu" className="h-full" />
              : hasWebGL() ? <PatientCloud data={d} axis={axis} colorBy={by} onHover={setRow} />
              : <div className="p-10"><FlatCloud label="Hồ sơ người bệnh trên hai trục" points={flat} xLabel={axis === "scatter" ? "HbA1c" : AXES.find((a) => a.value === axis)?.label ?? ""} yLabel={axis === "scatter" || axis === "hba1c" ? "Đường huyết" : "HbA1c"} /></div>}
          </SceneSlot>
        </div>
      </div>
    </section>
  );
}
