import { X } from "lucide-react";
import { useEffect, useState } from "react";
import type { Profile } from "@/api/types";
import { num } from "@/lib/format";
import { bmiOf, eag, SCALES, type Scale } from "@/lib/health";
import { useGlucose } from "@/lib/use-glucose";
import { Input } from "@/ui/input";
import { NumberField } from "@/ui/number-field";
import { RangeRuler } from "@/ui/range-ruler";
import { Segmented } from "@/ui/segmented";

export type StepProps = { p: Profile; set: (change: Partial<Profile>) => void };

export function BodyStep({ p, set }: StepProps) {
  const cm = p.height_cm, bmi = cm && p.weight_kg ? bmiOf(cm, p.weight_kg) : null;
  return (
    <div className="space-y-5">
      <Segmented label="Giới tính" value={p.sex ?? null} onChange={(sex) => set({ sex })} options={[{ value: "female", label: "Nữ" }, { value: "male", label: "Nam" }]} />
      <div className="grid grid-cols-2 gap-x-4 gap-y-1 sm:gap-x-5">
        <NumberField label="Tuổi" value={p.age ?? null} onChange={(age) => set({ age })} min={1} max={120} />
        <NumberField label="Chiều cao" unit="cm" value={cm ?? null} onChange={(height_cm) => set({ height_cm })} min={50} max={250} />
        <NumberField label="Cân nặng" unit="kg" value={p.weight_kg ?? null} onChange={(weight_kg) => set({ weight_kg })} min={10} max={350} />
        <NumberField label="Vòng eo" unit="cm" value={p.waist_cm ?? null} onChange={(waist_cm) => set({ waist_cm })} min={30} max={250} />
      </div>
      <RangeRuler label="BMI, kéo để đổi cân nặng" scale={SCALES.bmi} value={bmi} onChange={cm ? (v) => set({ weight_kg: Math.round(v * (cm / 100) ** 2) }) : undefined} />
    </div>
  );
}

type LabProps = { label: string; scale: Scale; value: number | null | undefined; onChange: (v: number | null) => void; show?: (v: number) => number; back?: (v: number) => number; unit?: string; digits?: number };
/** Thước kéo được, kèm ô gõ số cho giá trị nằm ngoài thước và nút bỏ trống. */
function LabRuler({ label, scale, value, onChange, show = (v) => v, back = (v) => v, unit, digits = scale.step < 1 ? 1 : 0 }: LabProps) {
  const text = value === null || value === undefined ? "" : String(Number(show(value).toFixed(digits))).replace(".", ",");
  const [typed, setTyped] = useState(text);
  useEffect(() => setTyped(text), [text]);
  const commit = () => {
    if (typed === text) return;
    const v = Number(typed.trim().replace(",", "."));
    if (!typed.trim()) onChange(null); else if (Number.isFinite(v)) onChange(back(v)); else setTyped(text);
  };
  return (
    <RangeRuler label={label} scale={scale} value={value} onChange={onChange} show={show} unit={unit} digits={digits}
      aside={<span className="relative"><Input value={typed} onChange={(e) => setTyped(e.target.value)} onBlur={commit} onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); commit(); } }} inputMode="decimal" placeholder="gõ số" aria-label={`Gõ ${label}`} className="h-10 w-28 pr-9" />
        {text ? <button type="button" aria-label={`Bỏ trống ${label}`} onClick={() => onChange(null)} className="absolute top-0 right-0 grid size-10 place-items-center rounded-full text-ink-2 transition-transform hover:text-deep active:scale-90"><X className="size-4.5" /></button> : null}</span>} />
  );
}

export function LabStep({ p, set }: StepProps) {
  const g = useGlucose();
  return (
    <div className="space-y-5">
      <div>
        <LabRuler label="HbA1c" scale={SCALES.hba1c} value={p.hba1c} onChange={(hba1c) => set({ hba1c })} />
        {p.hba1c ? <p className="text-ink-2">Đường huyết trung bình khoảng {g.withUnit(eag(p.hba1c))}.</p> : null}
      </div>
      <div>
        <LabRuler label="Đường huyết" scale={SCALES.fasting} value={p.glucose} onChange={(glucose) => set({ glucose: glucose === null ? null : Math.round(glucose), glucose_kind: p.glucose_kind ?? "fasting" })} show={g.fromMg} back={g.toMg} unit={g.label} digits={g.digits} />
        <Segmented size="sm" className="mt-1" label="Lúc lấy máu" value={p.glucose_kind ?? "fasting"} onChange={(glucose_kind) => set({ glucose_kind })} options={[{ value: "fasting", label: "Lúc đói" }, { value: "ogtt", label: "Sau uống 75 g đường" }, { value: "random", label: "Bất kỳ" }]} />
      </div>
      <div>
        <LabRuler label="Lọc cầu thận (eGFR)" scale={SCALES.egfr} value={p.egfr} onChange={(egfr) => set({ egfr })} />
        {p.egfr ? null : <NumberField className="max-w-64" label="Hoặc creatinin" unit="µmol/L" value={p.creatinine ? Math.round(p.creatinine * 88.4) : null} onChange={(v) => set({ creatinine: v === null ? null : Number((v / 88.4).toFixed(2)) })} min={9} max={2650} hint={p.age && p.sex ? "Hệ thống tự tính ra eGFR" : "Cần thêm tuổi và giới tính"} />}
      </div>
      <div className="grid grid-cols-2 gap-x-4 sm:gap-x-5">
        <NumberField label="Huyết áp trên" value={p.sbp ?? null} onChange={(sbp) => set({ sbp })} min={50} max={300} step={5} />
        <NumberField label="Huyết áp dưới" value={p.dbp ?? null} onChange={(dbp) => set({ dbp })} min={30} max={200} step={5} hint={p.sbp && p.dbp && p.dbp >= p.sbp ? "Số dưới thường nhỏ hơn số trên" : undefined} />
      </div>
    </div>
  );
}

export const labCount = (p: Profile) => [p.hba1c, p.glucose, p.egfr ?? p.creatinine, p.sbp].filter((v) => typeof v === "number").length;
export const bodyNote = (p: Profile) => (p.height_cm && p.weight_kg ? `BMI ${num(bmiOf(p.height_cm, p.weight_kg))}` : null);
