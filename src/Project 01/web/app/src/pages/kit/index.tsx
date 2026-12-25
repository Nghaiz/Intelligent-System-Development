import { Activity, Droplet, Eye, Pill } from "lucide-react";
import { lazy, Suspense, useState } from "react";
import { useParams } from "react-router";
import { toast } from "sonner";
import { ApiError } from "@/api/client";
import { bmiOf, SCALES } from "@/lib/health";
import { SERIES, TONES } from "@/lib/tone";
import { useGlucose } from "@/lib/use-glucose";
import { Alert } from "@/ui/alert";
import { Band, Heading } from "@/ui/band";
import { ChangeList, CompareSlider } from "@/ui/before-after";
import { Button } from "@/ui/button";
import { Checkbox } from "@/ui/checkbox";
import { Chip, Tag } from "@/ui/chips";
import { Combobox } from "@/ui/combobox";
import { DataTable } from "@/ui/data-table";
import { Input } from "@/ui/input";
import { Label } from "@/ui/label";
import { NumberField } from "@/ui/number-field";
import { PageHero } from "@/ui/page-hero";
import { PathLine } from "@/ui/path-line";
import { RangeRuler } from "@/ui/range-ruler";
import { RiskBar } from "@/ui/risk-bar";
import { Row, Rows } from "@/ui/rows";
import { SectionNav } from "@/ui/section-nav";
import { Segmented } from "@/ui/segmented";
import { Slider } from "@/ui/slider";
import { Cited, SourceDot } from "@/ui/sources";
import { Empty, Failed, Loading } from "@/ui/states";
import { SumBar } from "@/ui/sum-bar";
import { Tabs } from "@/ui/tabs";
import { Bars } from "@/viz/bars";
import { Confusion } from "@/viz/confusion";
import { CurvePlot } from "@/viz/curve-plot";
import { Figure } from "@/viz/figure";
import { RunDots } from "@/viz/run-dots";
import { TargetLine } from "@/viz/target-line";
import { Waterfall } from "@/viz/waterfall";

const SceneDemo = lazy(() => import("@/three/demo"));
const SRC = [{ n: 1, title: "QĐ 5481/QĐ-BYT, trang 9", quote: "HbA1c từ 6,5 % trở lên, xét nghiệm bằng phương pháp đã chuẩn hóa." }];
const T0 = Date.UTC(2026, 11, 1);
const LINE = [132, 118, 171, 96, 66, 124, 189, 143, 112, 101, 127, 158].map((y, i) => ({ x: T0 + i * 864e5, y }));
const curve = (k: number) => Array.from({ length: 41 }, (_, i) => [i / 40, (i / 40) ** k] as const);

/** Dữ liệu ở trang này chỉ để xem thành phần, không phải số đo của hệ thống. */
export default function Kit() {
  const scene = useParams()["*"];
  const g = useGlucose();
  const [a1c, setA1c] = useState(7.4);
  const [mg, setMg] = useState(148);
  const [kg, setKg] = useState<number | null>(66);
  const [slot, setSlot] = useState<"sang" | "trua" | "toi">("sang");
  const [tab, setTab] = useState<"a" | "b">("a");
  const [on, setOn] = useState(true);
  const [pick, setPick] = useState<string | null>(null);
  const [food, setFood] = useState<string | null>(null);
  const [cheap, setCheap] = useState(false);
  if (scene) return <Suspense fallback={<Loading />}><SceneDemo scene={scene} /></Suspense>;
  return (
    <>
      <PageHero title="Bộ thành phần" lead="Mọi trang ghép từ những mảnh này. Số liệu ở đây là số giả để thử."
        figure={<img src="/img/retina/grade2_1.jpg" alt="Ảnh đáy mắt mẫu" className="absolute top-0 right-0 aspect-square h-full rounded-full object-cover lg:right-24" />}>
        <div className="flex flex-wrap gap-3"><Button size="lg">Nút chính</Button><Button size="lg" variant="outline">Nút phụ</Button></div>
      </PageHero>
      <Band under="beside" id="chi-so">
        <div className="wrap"><Heading title="Chỉ số">Kéo nút tròn, hoặc dùng phím mũi tên.</Heading>
          <div className="mt-12 grid gap-x-16 gap-y-12 lg:grid-cols-2">
            <RangeRuler label="HbA1c" scale={SCALES.hba1c} value={a1c} onChange={setA1c} goal={7} previous={8.6} />
            <RangeRuler label="Đường huyết lúc đói" scale={SCALES.fasting} value={mg} onChange={setMg} show={g.fromMg} unit={g.label} digits={g.digits} />
            <RangeRuler label="BMI" scale={SCALES.bmi} value={kg ? bmiOf(158, kg) : null} />
            <RiskBar label="Khả năng mắc bệnh" prob={Math.min(0.98, Math.max(0.01, (a1c - 4.5) / 6))} threshold={0.43} votes={[{ name: "A", prob: 0.38 }, { name: "B", prob: 0.51 }, { name: "C", prob: 0.62 }]} />
          </div>
        </div>
      </Band>
      <SectionNav items={[{ id: "chi-so", label: "Chỉ số" }, { id: "nhap", label: "Nhập liệu", tone: "honey" }, { id: "hang", label: "Hàng mở", tone: "mint" }, { id: "duong", label: "Đường đi", tone: "leaf" }, { id: "bieu-do", label: "Biểu đồ" }, { id: "tinh-trang", label: "Trạng thái", tone: "rose" }]} />
      <Band tone="honey" fill="soft" id="nhap"><div className="wrap"><Heading title="Nhập liệu" />
        <div className="mt-10 grid gap-x-16 gap-y-8 lg:grid-cols-2">
          <div className="space-y-6">
            <div className="grid grid-cols-2 gap-4"><NumberField label="Cân nặng" unit="kg" value={kg} onChange={setKg} min={30} max={200} /><NumberField label="HbA1c" unit="%" step={0.1} value={a1c} onChange={(v) => { if (v !== null) setA1c(v); }} min={4} max={14} /></div>
            <Segmented label="Bữa" value={slot} onChange={setSlot} options={[{ value: "sang", label: "Sáng" }, { value: "trua", label: "Trưa" }, { value: "toi", label: "Tối" }]} />
            <div className="flex flex-wrap gap-2"><Chip on={on} onChange={setOn}>Khát nước</Chip><Chip on={!on} onChange={() => setOn(!on)}>Tiểu đêm</Chip></div>
            <Slider label="Cân nặng" min={30} max={120} value={[kg ?? 30]} onValueChange={([v]) => { if (v) setKg(v); }} />
          </div>
          <div className="space-y-6">
            <div><Label htmlFor="ten" className="mb-1.5">Tên món</Label><Input id="ten" placeholder="phở bò" /></div>
            <Combobox label="Món ăn" value={food} onChange={setFood} options={[{ value: "pho", label: "Phở bò", hint: "GI 60" }, { value: "bun", label: "Bún chả" }, { value: "com", label: "Cơm gạo lứt" }]} placeholder="Chọn món" />
            <Label><Checkbox checked={on} onCheckedChange={(v) => setOn(v === true)} />Đã khám bàn chân</Label>
            <div className="flex flex-wrap items-center gap-3"><Button>Lưu</Button><Button variant="strong">Màu tươi</Button><Button variant="secondary">Nhạt</Button><Button variant="ghost">Trơn</Button><Button variant="link">Chữ</Button><Button variant="outline" onClick={() => toast("Đã chép tóm tắt")}>Báo nhỏ</Button><Button disabled>Khóa</Button></div>
          </div>
        </div></div></Band>
      <Band tone="mint" fill="paper" id="hang"><div className="wrap grid gap-14 lg:grid-cols-12"><div className="lg:col-span-7"><Heading title="Hàng mở" />
        <Rows className="mt-8" defaultOpen={["1"]}>
          <Row id="1" icon={Pill} title="Metformin 500 mg" note="Uống trong bữa ăn" value="1.200 ₫">Chỉnh liều khi eGFR dưới 45. <SourceDot sources={SRC} /></Row>
          <Row id="2" icon={Droplet} tone="coral" title="Que thử" value="7.900 ₫">Một hộp 50 que.</Row>
          <Row id="3" icon={Eye} tone="violet" title="Khám mắt mỗi năm" />
        </Rows></div>
        <div className="space-y-12 lg:col-span-5"><SumBar label="Chi phí một tháng" unit="₫" parts={[{ id: "a", label: "Metformin", value: cheap ? 36000 : 72000, tone: "mint" }, { id: "b", label: "Que thử", value: 158000, tone: "coral" }, { id: "c", label: "Gliclazid", value: 84000, tone: "sky" }]} /><Button variant="outline" onClick={() => setCheap(!cheap)}>Đổi sản phẩm</Button>
          <ChangeList changes={[{ id: "1", text: "Metformin 2000 mg", note: "Vượt trần khi eGFR 38", state: "removed" }, { id: "2", text: "Metformin 1000 mg", state: "added" }, { id: "3", text: "Khám lại sau 3 tháng", state: "kept" }]} /></div></div></Band>
      <Band tone="leaf" fill="soft" id="duong"><div className="wrap"><Heading title="Đường đi trong đồ thị" />
        <PathLine className="mt-10" active={pick ?? undefined} onPick={setPick} nodes={[{ id: "1", name: "Suy thận", kind: "Bệnh", tone: "coral" }, { id: "2", name: "eGFR thấp", kind: "Chỉ số", tone: "sky" }, { id: "3", name: "Metformin", kind: "Thuốc", tone: "mint" }, { id: "4", name: "Nhiễm toan lactic", kind: "Biến cố", tone: "honey" }]} links={["làm giảm", "giới hạn liều", "có thể gây"]} />
        <Cited className="mt-16" sources={SRC}><p className="text-lg">Chẩn đoán đái tháo đường khi HbA1c từ 6,5 % trở lên, cần làm lại lần hai nếu chưa có triệu chứng rõ.</p></Cited>
        <Tabs className="mt-14" label="Kiểu ăn" value={tab} onChange={setTab} items={[{ value: "a", label: "Cơm nhà", content: <p>Cơm, món mặn, rau và canh.</p> }, { value: "b", label: "Ăn ngoài", content: <p>Bún, phở, cơm phần.</p> }]} />
      </div></Band>
      <Band fill="paper" id="bieu-do"><div className="wrap grid gap-x-16 gap-y-20 lg:grid-cols-2">
        <Figure className="lg:col-span-2" title="Đường huyết hai tuần" table={<DataTable caption="Đường huyết" rows={LINE} rowKey={(r) => String(r.x)} columns={[{ key: "d", head: "Ngày", cell: (r) => new Date(r.x).toLocaleDateString("vi-VN"), sort: (r) => r.x }, { key: "v", head: "Số đo", right: true, cell: (r) => r.y, sort: (r) => r.y }]} />}>
          <TargetLine label="Đường huyết theo ngày" points={LINE.map((p) => ({ x: p.x, y: g.fromMg(p.y) }))} target={[g.fromMg(80), g.fromMg(130)]} alarm={g.fromMg(70)} unit={g.label} digits={g.digits} formatX={(x) => new Date(x).toLocaleDateString("vi-VN", { day: "numeric", month: "numeric" })} /></Figure>
        <Figure title="Đường ROC" keys={[{ label: "Mô hình A", color: SERIES[0] }, { label: "Mô hình B", color: SERIES[1] }]}><CurvePlot label="ROC" xLabel="Báo nhầm" yLabel="Bắt đúng" diagonal="Đoán bừa" curves={[{ id: "a", label: "Mô hình A", color: SERIES[0], points: curve(0.12) }, { id: "b", label: "Mô hình B", color: SERIES[1], points: curve(0.3) }]} /></Figure>
        <Figure title="Đẩy lên, kéo xuống"><Waterfall label="SHAP" base={-2.1} steps={[{ id: "1", label: "HbA1c", value: "8,4", contribution: 2.4 }, { id: "2", label: "Tuổi", value: "62", contribution: 0.7 }, { id: "3", label: "BMI", value: "23", contribution: -0.4 }, { id: "4", label: "Hút thuốc", contribution: 0.1 }]} /></Figure>
        <Figure title="Năm lần chạy"><RunDots label="PR-AUC" axis="PR-AUC" domain={[0.8, 0.9]} active={pick} onPick={setPick} rows={[{ id: "m1", label: "XGBoost", runs: [0.881, 0.878, 0.884, 0.88, 0.879] }, { id: "m2", label: "MLP", runs: [0.852, 0.861, 0.848, 0.857, 0.863] }, { id: "m3", label: "Hồi quy", runs: [0.821, 0.82, 0.822, 0.819, 0.821] }]} /></Figure>
        <Figure title="Thanh ngang"><Bars label="Ví dụ" active={pick} onPick={setPick} rows={TONES.map((t, i) => ({ id: t, label: t, value: 1 - i * 0.12, tone: t }))} /></Figure>
        <Figure title="Ma trận nhầm lẫn"><Confusion label="Mẫu" labels={["Không", "Nhẹ", "Nặng"]} matrix={[[90, 8, 2], [12, 60, 9], [1, 7, 33]]} /></Figure>
        <Figure title="So trước và sau"><CompareSlider className="aspect-square max-w-md" beforeLabel="Ảnh gốc" afterLabel="Vùng chú ý" before={<img src="/img/retina/grade3_1.jpg" alt="Ảnh gốc" className="size-full object-cover" />} after={<img src="/img/retina/grade3_1.jpg" alt="Vùng chú ý" className="size-full object-cover hue-rotate-180" />} /></Figure>
      </div></Band>
      <Band tone="rose" fill="soft" id="tinh-trang"><div className="wrap"><div className="max-w-4xl"><Alert severity="info" title="Nên đo lại sau 3 tháng" /><Alert severity="warning" title="eGFR 38, cần giảm liều">Trần 1.000 mg mỗi ngày.</Alert><Alert severity="urgent" title="Đi cấp cứu ngay" /></div>
        <div className="mt-6 flex flex-wrap gap-2">{TONES.map((t) => <Tag key={t} tone={t}>{t}</Tag>)}<Tag><Activity className="size-4" />có biểu tượng</Tag></div>
        <div className="grid items-start lg:grid-cols-3"><Loading label="Đang soát thuốc" /><Empty title="Chưa có số đo nào" action={<Button>Ghi số đầu tiên</Button>}>Ghi ba ngày là vẽ được đường đi.</Empty><Failed error={new ApiError(503, "Dịch vụ đồ thị đang khởi động.")} onRetry={() => undefined} /></div></div></Band>
      {(["strong", "solid"] as const).map((fill) => <Band key={fill} fill={fill} tone="sky"><div className="wrap"><Heading title={`Khối ${fill}`}>Chữ tự đổi màu cho đủ tương phản. <SourceDot sources={SRC} /></Heading><div className="mt-6 flex gap-3"><Button>Nút</Button><Button variant="outline">Nút phụ</Button></div></div></Band>)}
    </>
  );
}
