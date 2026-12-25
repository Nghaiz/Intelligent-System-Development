import { useState } from "react";
import { fixed, num } from "@/lib/format";
import { SERIES } from "@/lib/tone";
import { Band, Heading } from "@/ui/band";
import { Segmented } from "@/ui/segmented";
import { Load } from "@/ui/states";
import { Bars } from "@/viz/bars";
import { Confusion } from "@/viz/confusion";
import { CurvePlot } from "@/viz/curve-plot";
import { Figure } from "@/viz/figure";
import { GRADES } from "@/pages/retina/grades";
import { useRetinaScore } from "./metrics";

const GRADE = GRADES.map((g) => g.short);
const NET = { efficientnet_b0: "EfficientNet-B0", resnet34: "ResNet-34" } as const;
type Net = keyof typeof NET;

export function Retina() {
  const query = useRetinaScore();
  const [net, setNet] = useState<Net>("efficientnet_b0");
  return (
    <Band tone="violet" fill="soft" id="vong-mac">
      <div className="wrap">
        <Load query={query} label="Đang lấy điểm chấm ảnh">{(d) => {
          const t = d.models[net]?.test;
          if (!t) return null;
          const worst = t.per_class_f1.indexOf(Math.min(...t.per_class_f1)), row = t.confusion[worst] ?? [];
          const missed = (row[0] ?? 0) / Math.max(1, row.reduce((a, b) => a + b, 0));
          return (
            <>
              <div className="flex flex-wrap items-end justify-between gap-6">
                <Heading title="Chấm ảnh võng mạc">{num(t.n, 0)} ảnh kiểm tra. Mức {GRADE[worst]?.toLowerCase()} khó nhất: {num(missed * 100, 0)} % ảnh bị chấm thành không bệnh.</Heading>
                <Segmented label="Mạng chấm ảnh" value={net} onChange={setNet} options={(Object.keys(NET) as Net[]).map((k) => ({ value: k, label: NET[k] }))} />
              </div>
              <div className="mt-12 grid grid-cols-1 gap-x-16 gap-y-14 lg:grid-cols-12">
                <Figure className="lg:col-span-7" title="Chấm nhầm sang mức nào"><Confusion label="Ma trận nhầm lẫn năm mức" labels={GRADE} matrix={t.confusion} /></Figure>
                <div className="space-y-14 lg:col-span-5">
                  <Figure title="F1 từng mức" note={`Độ đồng thuận với bác sĩ (kappa) ${fixed(t.qwk, 3)}.`}><Bars label="F1 từng mức" max={1} format={(v) => fixed(v, 2)} rows={t.per_class_f1.map((v, i) => ({ id: String(i), label: GRADE[i] ?? String(i), value: v }))} /></Figure>
                </div>
                <Figure className="lg:col-span-12" title="Lúc học" note="Kappa trên tập kiểm định sau mỗi vòng. Học thêm nữa cũng không khá hơn nên dừng." keys={(Object.keys(NET) as Net[]).map((k, i) => ({ label: NET[k], color: SERIES[i] ?? "" }))}>
                  <CurvePlot height={320} label="Kappa theo vòng học" xLabel="Vòng học" yLabel="Kappa" xDomain={[0, 15]} yDomain={[0.5, 0.75]} active={net} curves={(Object.keys(NET) as Net[]).map((k, i) => ({ id: k, label: NET[k], color: SERIES[i] ?? "", points: (d.models[k]?.history ?? []).map((h) => [h.epoch, h.val_qwk] as const) }))} />
                </Figure>
              </div>
            </>
          );
        }}</Load>
      </div>
    </Band>
  );
}
