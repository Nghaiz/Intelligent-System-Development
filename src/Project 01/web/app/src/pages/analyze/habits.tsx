import { Activity, Cigarette, ImagePlus, Pill, Stethoscope, X } from "lucide-react";
import { useEffect, useState } from "react";
import { Button } from "@/ui/button";
import { Chip } from "@/ui/chips";
import { Input } from "@/ui/input";
import { Label } from "@/ui/label";
import { NumberField } from "@/ui/number-field";
import { Row, Rows } from "@/ui/rows";
import { Segmented } from "@/ui/segmented";
import { Textarea } from "@/ui/textarea";
import { CONDITIONS, FLAGS, hasSymptom, MEDS, SYMPTOMS, toggleSymptom } from "./catalog";
import type { StepProps } from "./steps";

const flip = (list: readonly string[] | null | undefined, id: string) => (list?.includes(id) ? list.filter((x) => x !== id) : [...(list ?? []), id]);
const names = (list: readonly (readonly [string, string])[], on: (id: string) => boolean) => list.filter(([id]) => on(id)).map(([, label]) => label).join(", ");
const Pick = ({ children }: { children: React.ReactNode }) => <div className="flex flex-wrap gap-2">{children}</div>;
type YesNo = "1" | "0";
const asYesNo = (v: unknown): YesNo | null => (v === 1 || v === true ? "1" : v === 0 || v === false ? "0" : null);

export function HabitStep({ p, set, image, setImage }: StepProps & { image: File | null; setImage: (f: File | null) => void }) {
  const text = p.symptoms_text ?? "", isOn = (k: string) => p[k] === 1 || p[k] === true;
  const flagNote = [names(FLAGS, isOn), names(CONDITIONS, (k) => !!p.comorbidities?.includes(k))].filter(Boolean).join(", ");
  return (
    <Rows single defaultOpen={["trieu-chung"]}>
      <Row id="trieu-chung" icon={Activity} tone="coral" title="Triệu chứng" note={text || "Chưa chọn"}>
        <Pick>{SYMPTOMS.map((s) => <Chip key={s.label} on={hasSymptom(text, s.re)} onChange={() => set({ symptoms_text: toggleSymptom(text, s) })}>{s.label}</Chip>)}</Pick>
        <Label htmlFor="ke" className="mt-5 mb-1.5">Hoặc kể bằng lời</Label>
        <Textarea id="ke" rows={2} maxLength={1000} value={text} onChange={(e) => set({ symptoms_text: e.target.value })} placeholder="Khát nước, đêm dậy đi tiểu hai lần" />
      </Row>
      <Row id="benh" icon={Stethoscope} tone="violet" title="Bệnh đang có" note={flagNote || "Chưa chọn"}>
        <Pick>
          {FLAGS.filter(([k]) => k !== "pregnant" || p.sex !== "male").map(([k, label]) => <Chip key={k} on={isOn(k)} onChange={(on) => set({ [k]: on ? 1 : null })}>{label}</Chip>)}
          {CONDITIONS.map(([k, label]) => <Chip key={k} on={!!p.comorbidities?.includes(k)} onChange={() => set({ comorbidities: flip(p.comorbidities, k) })}>{label}</Chip>)}
        </Pick>
        <Button type="button" variant="link" className="mt-4" onClick={() => set(Object.fromEntries(FLAGS.filter(([k]) => !isOn(k)).map(([k]) => [k, 0])))}>Ngoài ra không có bệnh nào khác</Button>
      </Row>
      <Row id="thuoc" icon={Pill} tone="mint" title="Thuốc đang uống" note={names(MEDS, (k) => !!p.meds?.includes(k)) || "Chưa chọn"}>
        <Pick>{MEDS.map(([k, label]) => <Chip key={k} on={!!p.meds?.includes(k)} onChange={() => set({ meds: flip(p.meds, k) })}>{label}</Chip>)}</Pick>
        {p.meds?.includes("metformin") ? <NumberField className="mt-5 max-w-72" label="Metformin mỗi ngày" unit="mg" step={500} min={0} max={5000} value={p.metformin_mg_day ?? null} onChange={(metformin_mg_day) => set({ metformin_mg_day })} /> : null}
      </Row>
      <Row id="song" icon={Cigarette} tone="honey" title="Sinh hoạt" note={[p.phys_activity === 1 && "có vận động", p.smoking === "current" && "đang hút thuốc", p.alcohol === "regular" && "uống rượu bia thường xuyên", p.foods?.length && `hay ăn ${p.foods.join(", ")}`].filter(Boolean).join(", ") || "Chưa chọn"}>
        <div className="grid gap-5">
          <Ask label="Hút thuốc"><Segmented size="sm" label="Hút thuốc" value={p.smoking ?? null} onChange={(smoking) => set({ smoking })} options={[{ value: "never", label: "Chưa hút" }, { value: "former", label: "Đã bỏ" }, { value: "current", label: "Đang hút" }]} /></Ask>
          <Ask label="Rượu bia"><Segmented size="sm" label="Rượu bia" value={p.alcohol ?? null} onChange={(alcohol) => set({ alcohol })} options={[{ value: "none", label: "Không" }, { value: "sometimes", label: "Thỉnh thoảng" }, { value: "regular", label: "Thường xuyên" }]} /></Ask>
          <Ask label="Vận động 30 phút mỗi ngày"><Segmented<YesNo> size="sm" label="Vận động" value={asYesNo(p.phys_activity)} onChange={(v) => set({ phys_activity: v === "1" ? 1 : 0 })} options={[{ value: "1", label: "Có" }, { value: "0", label: "Chưa" }]} /></Ask>
          <Ask label="Ăn rau, trái cây hằng ngày"><Segmented<YesNo> size="sm" label="Rau, trái cây" value={asYesNo(p.veggies)} onChange={(v) => set({ veggies: v === "1" ? 1 : 0 })} options={[{ value: "1", label: "Có" }, { value: "0", label: "Chưa" }]} /></Ask>
          <Foods value={p.foods ?? []} onChange={(foods) => set({ foods })} />
        </div>
      </Row>
      <Row id="anh" icon={ImagePlus} tone="violet" title="Ảnh đáy mắt" note={image?.name ?? "Có ảnh thì chấm luôn, không có thì bỏ qua"}>
        <Photo image={image} setImage={setImage} />
      </Row>
    </Rows>
  );
}

const Ask = ({ label, children }: { label: string; children: React.ReactNode }) => <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2"><p className="font-semibold">{label}</p>{children}</div>;
const split = (s: string) => s.split(/[,;]/).map((x) => x.trim()).filter(Boolean);

function Foods({ value, onChange }: { value: readonly string[]; onChange: (v: string[]) => void }) {
  const key = value.join(", ");
  const [text, setText] = useState(key);
  useEffect(() => setText((t) => (split(t).join(", ") === key ? t : key)), [key]);
  return <div><Label htmlFor="mon" className="mb-1.5">Món hay ăn</Label><Input id="mon" value={text} placeholder="phở, cơm trắng" onChange={(e) => { setText(e.target.value); onChange(split(e.target.value)); }} /></div>;
}

function Photo({ image, setImage }: { image: File | null; setImage: (f: File | null) => void }) {
  const [src, setSrc] = useState<string>();
  useEffect(() => { if (!image) { setSrc(undefined); return; } const u = URL.createObjectURL(image); setSrc(u); return () => URL.revokeObjectURL(u); }, [image]);
  return (
    <div className="flex items-center gap-5">
      {src ? <img src={src} alt="Ảnh đáy mắt đã chọn" className="size-24 rounded-full object-cover" /> : null}
      <Button variant="outline" asChild><label className="cursor-pointer focus-within:outline-3"><ImagePlus />{image ? "Đổi ảnh" : "Chọn ảnh"}<input type="file" accept="image/png,image/jpeg" className="sr-only" onChange={(e) => setImage(e.target.files?.[0] ?? null)} /></label></Button>
      {image ? <Button type="button" variant="ghost" size="icon" aria-label="Bỏ ảnh" onClick={() => setImage(null)}><X /></Button> : null}
    </div>
  );
}
