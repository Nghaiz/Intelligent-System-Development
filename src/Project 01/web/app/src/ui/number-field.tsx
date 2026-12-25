import { Minus, Plus } from "lucide-react";
import { useEffect, useId, useState } from "react";
import { cn } from "@/lib/utils";
import { fieldClass } from "./input";

const show = (v: number | null, digits: number) => (v === null ? "" : String(Number(v.toFixed(digits))).replace(".", ","));
const parse = (s: string) => { const v = Number(s.trim().replace(",", ".")); return s.trim() === "" || Number.isNaN(v) ? null : v; };

type Props = { label: string; value: number | null; onChange: (v: number | null) => void; min: number; max: number; step?: number; unit?: string; digits?: number; hint?: string; placeholder?: string; className?: string };

/** Ô số: gõ dấu phẩy hay chấm đều được, có nút tăng giảm, báo khi ngoài khoảng. Để trống trả về null. */
export function NumberField({ label, value, onChange, min, max, step = 1, unit, digits = step < 1 ? 1 : 0, hint, placeholder, className }: Props) {
  const id = useId();
  const [text, setText] = useState(show(value, digits));
  const [touched, setTouched] = useState(false);
  useEffect(() => { setText((t) => (parse(t) === value ? t : show(value, digits))); }, [value, digits]);
  const out = touched && value !== null && (value < min || value > max);
  const nudge = (d: number) => onChange(Number(Math.min(max, Math.max(min, (value ?? min) + d)).toFixed(digits)));
  const side = "absolute top-1/2 grid size-10 -translate-y-1/2 place-items-center rounded-full text-deep transition-[background-color,transform] hover:bg-soft active:scale-90";
  return (
    <div className={cn("min-w-0", className)}>
      <label htmlFor={id} className="mb-1.5 block font-semibold">{label}{unit ? <span className="font-normal text-ink-2"> ({unit})</span> : null}</label>
      <div className="relative">
        <button type="button" tabIndex={-1} aria-label={`Giảm ${label}`} onClick={() => nudge(-step)} className={cn(side, "left-1")}><Minus className="size-5" /></button>
        <input id={id} inputMode="decimal" autoComplete="off" value={text} placeholder={placeholder} aria-invalid={out || undefined} aria-describedby={`${id}-n`}
          onChange={(e) => { setText(e.target.value); onChange(parse(e.target.value)); }} onBlur={() => { setTouched(true); setText(show(value, digits)); }}
          onKeyDown={(e) => { if (e.key === "ArrowUp") { e.preventDefault(); nudge(step); } if (e.key === "ArrowDown") { e.preventDefault(); nudge(-step); } }}
          className={cn(fieldClass, "px-12 text-center text-lg font-semibold tabular-nums")} />
        <button type="button" tabIndex={-1} aria-label={`Tăng ${label}`} onClick={() => nudge(step)} className={cn(side, "right-1")}><Plus className="size-5" /></button>
      </div>
      <p id={`${id}-n`} className={cn("mt-1 min-h-[1lh] text-sm", out ? "font-semibold text-danger" : "text-ink-2")}>{out ? `Nhập trong khoảng ${show(min, digits)} đến ${show(max, digits)}` : hint}</p>
    </div>
  );
}
