import { useState } from "react";
import { useSurface } from "@/api/hooks";
import { num } from "@/lib/format";
import { useGlucose } from "@/lib/use-glucose";
import { LinkButton } from "@/shell/link";
import { Band, Heading } from "@/ui/band";
import { Chip } from "@/ui/chips";
import { Num } from "@/ui/num";
import { RangeRuler } from "@/ui/range-ruler";
import { Segmented } from "@/ui/segmented";
import { Slider } from "@/ui/slider";
import { Load } from "@/ui/states";
import { useSettled } from "@/ui/use-settled";
import { A1C, Hero, SUGAR } from "./hero";
import { type Point, useWho } from "./person";
import { between, probAt, type Surface } from "./surface-math";
import { WayDown } from "./way-down";

/** Câu tóm tắt đường đi: chỗ nguy cơ rơi mạnh nhất. */
function story(s: Surface, from: Point, to: Point) {
  const a = probAt(s, from), b = probAt(s, to);
  if (b >= a - 0.005) return "Đích này chưa làm nguy cơ thấp hơn. Thử kéo đích xuống thêm.";
  let best = 0, where = from;
  for (let k = 1; k <= 60; k += 1) {
    const drop = probAt(s, between(from, to, (k - 1) / 60)) - probAt(s, between(from, to, k / 60));
    if (drop > best) { best = drop; where = between(from, to, k / 60); }
  }
  return `Nguy cơ xuống từ ${num(a * 100)} % còn ${num(b * 100)} %. Chỗ rơi mạnh nhất nằm quanh HbA1c ${num(where.hba1c)} %.`;
}

export default function RiskPage() {
  const { who, setWho, now, setNow } = useWho();
  const [goal, setGoal] = useState<Point>({ hba1c: 5.6, glucose: 95 });
  const settled = useSettled(who, 160);
  const surface = useSurface(settled);
  const g = useGlucose();
  return (
    <>
      <Hero who={settled} now={now} goal={goal} onChange={setNow} surface={surface.data} />
      <Band under="clear">
        <div className="wrap">
          <div className="grid gap-x-16 gap-y-8 lg:grid-cols-12">
            <Heading className="lg:col-span-5" title="Đường tới đích">{surface.data ? story(surface.data, now, goal) : null}</Heading>
            <div className="grid gap-x-10 gap-y-4 sm:grid-cols-2 lg:col-span-7">
              <RangeRuler label="HbA1c muốn đạt" scale={A1C} value={goal.hba1c} onChange={(hba1c) => setGoal({ ...goal, hba1c })} />
              <RangeRuler label="Đường huyết muốn đạt" scale={SUGAR} value={goal.glucose} onChange={(glucose) => setGoal({ ...goal, glucose })} show={g.fromMg} unit={g.label} digits={g.digits} />
            </div>
          </div>
        </div>
        <div className="mt-10"><Load query={surface} label="Đang tính đường xuống">{(s) => <WayDown surface={s} from={now} to={goal} />}</Load></div>
      </Band>
      <Band fill="soft">
        <div className="wrap grid gap-x-16 gap-y-10 lg:grid-cols-12">
          <div className="lg:col-span-5">
            <Heading title="Đổi người, đổi mặt nguy cơ">Cùng một HbA1c nhưng tuổi và cân nặng khác thì mặt cao thấp khác.</Heading>
            <p className="mt-6 text-ink-2">Mô hình học từ hồ sơ của nhiều người. Con số cho biết ai hay mắc bệnh hơn, chưa phải chẩn đoán.</p>
            <LinkButton to="/analyze" size="lg" className="mt-8">Khám cả hồ sơ</LinkButton>
          </div>
          <div className="space-y-6 lg:col-span-7">
            <div className="grid gap-x-10 gap-y-4 sm:grid-cols-2">
              <div><p className="flex items-baseline justify-between font-semibold">Tuổi<Num value={who.age} className="font-display text-xl font-bold" /></p><Slider label="Tuổi" min={18} max={90} value={[who.age]} onValueChange={([v]) => { if (v) setWho({ ...who, age: v }); }} /></div>
              <div><p className="flex items-baseline justify-between font-semibold">BMI<Num value={who.bmi} digits={1} className="font-display text-xl font-bold" /></p><Slider label="BMI" min={15} max={45} step={0.5} value={[who.bmi]} onValueChange={([v]) => { if (v) setWho({ ...who, bmi: v }); }} /></div>
            </div>
            <div className="flex flex-wrap gap-4">
              <Segmented label="Giới tính" value={who.sex} onChange={(sex) => setWho({ ...who, sex })} options={[{ value: "female", label: "Nữ" }, { value: "male", label: "Nam" }]} />
              <Segmented label="Hút thuốc" value={who.smoking} onChange={(smoking) => setWho({ ...who, smoking })} options={[{ value: "never", label: "Chưa hút" }, { value: "former", label: "Đã bỏ" }, { value: "current", label: "Đang hút" }]} />
            </div>
            <div className="flex flex-wrap gap-2">
              <Chip on={who.hypertension === 1} onChange={(on) => setWho({ ...who, hypertension: on ? 1 : 0 })}>Tăng huyết áp</Chip>
              <Chip on={who.heart_disease === 1} onChange={(on) => setWho({ ...who, heart_disease: on ? 1 : 0 })}>Bệnh tim</Chip>
            </div>
          </div>
        </div>
      </Band>
    </>
  );
}
