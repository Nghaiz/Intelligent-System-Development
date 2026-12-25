import { ChevronDown } from "lucide-react";
import { cn } from "@/lib/utils";
import { AnimatePresence, motion } from "motion/react";
import { useMemo, useState } from "react";
import { useCase, useCases } from "@/api/hooks";
import type { Analysis, Severity } from "@/api/types";
import { dateTime, fixed, num } from "@/lib/format";
import { SCALES, type Scale } from "@/lib/health";
import { useGlucose } from "@/lib/use-glucose";
import { Alert } from "@/ui/alert";
import { Band } from "@/ui/band";
import { Button } from "@/ui/button";
import { RangeRuler } from "@/ui/range-ruler";
import { RiskBar } from "@/ui/risk-bar";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/ui/select";
import { SourceDot } from "@/ui/sources";
import { Num } from "@/ui/num";

/** Vòng eo khuyến cáo cho người Việt: nam dưới 90 cm, nữ dưới 80 cm. */
const waistScale = (male: boolean): Scale => ({ min: 60, max: 130, step: 1, unit: "cm", source: "QĐ 5481/QĐ-BYT, trang 28", zones: [{ to: male ? 90 : 80, label: "Trong mức", level: "good" }, { to: 130, label: "Vượt mức", level: "high" }] });
const ORDER: Severity[] = ["urgent", "warning", "info"];

/** Số đo trên thước, so được với một ca trước; nguy cơ; ba cảnh báo quan trọng nhất. */
export function Labs({ r }: { r: Analysis }) {
  const g = useGlucose(), p = r.profile;
  const [than, setThan] = useState<string | null>(null);
  const before = useCase(than).data?.profile;
  const fasting = p.glucose_kind !== "ogtt" && p.glucose_kind !== "random";
  return (
    <Band under="clear" className="pb-16!">
      <div className="wrap grid gap-x-16 gap-y-14 lg:grid-cols-12">
        <div className="lg:col-span-7">
          <div className="flex flex-wrap items-center justify-between gap-4"><h2 className="text-2xl">Số đo</h2><Earlier r={r} value={than} onChange={setThan} /></div>
          <div className="mt-8 space-y-4 print:grid print:grid-cols-2 print:gap-x-10 print:space-y-0">
            {p.hba1c ? <RangeRuler label="HbA1c" scale={SCALES.hba1c} value={p.hba1c} previous={before?.hba1c} goal={r.plan?.target?.hba1c_max} aside={<Delta now={p.hba1c} was={before?.hba1c} digits={1} />} /> : <RangeRuler label="HbA1c" scale={SCALES.hba1c} value={null} />}
            {p.glucose ? <RangeRuler label={fasting ? "Đường huyết lúc đói" : p.glucose_kind === "ogtt" ? "Đường huyết sau uống 75 g đường" : "Đường huyết bất kỳ"} scale={SCALES.fasting} value={p.glucose} previous={before?.glucose} show={g.fromMg} unit={g.label} digits={g.digits} goal={fasting ? r.plan?.target?.fpg_max : null} aside={<Delta now={g.fromMg(p.glucose)} was={before?.glucose ? g.fromMg(before.glucose) : null} digits={g.digits} />} /> : <RangeRuler label="Đường huyết lúc đói" scale={SCALES.fasting} value={null} show={g.fromMg} digits={g.digits} />}
            {p.egfr ? <RangeRuler label="Lọc cầu thận (eGFR)" scale={SCALES.egfr} value={p.egfr} previous={before?.egfr} aside={<Delta now={p.egfr} was={before?.egfr} />} /> : null}
            {p.bmi ? <RangeRuler label="BMI" scale={SCALES.bmi} value={p.bmi} previous={before?.bmi} aside={<Delta now={p.bmi} was={before?.bmi} digits={1} />} /> : null}
            {p.waist_cm ? <RangeRuler label="Vòng eo" scale={waistScale(p.sex === "male")} value={p.waist_cm} previous={before?.waist_cm} /> : null}
          </div>
          {r.plan?.target?.hba1c ? <p className="mt-3 text-ink-2">Vạch đậm là mức cần đạt: HbA1c {r.plan.target.hba1c}, đường huyết đói {r.plan.target.fpg}. <SourceDot sources={[{ title: r.plan.target.source }]} /></p> : null}
        </div>
        <div className="space-y-10 lg:col-span-5"><RiskSide r={r} /><Alerts r={r} /></div>
      </div>
    </Band>
  );
}

function Delta({ now, was, digits = 0 }: { now: number; was: number | null | undefined; digits?: number }) {
  if (was === null || was === undefined) return null;
  const d = Number((now - was).toFixed(digits));
  return <span className="font-semibold text-ink-2">{d === 0 ? "không đổi" : `${d > 0 ? "tăng" : "giảm"} ${fixed(Math.abs(d), digits)}`}</span>;
}

function Earlier({ r, value, onChange }: { r: Analysis; value: string | null; onChange: (id: string | null) => void }) {
  const rows = useCases(50).data;
  const options = useMemo(() => {
    const ok = (rows ?? []).filter((c) => c.status === "ok" && c.lab_mode !== "none" && c.case_id !== r.case_id);
    const same = ok.filter((c) => c.case_name && c.case_name === r.profile.case_name).slice(0, 1);
    const seen = new Set<string>();
    return [...same, ...ok.filter((c) => !same.includes(c) && c.case_name !== r.profile.case_name)].filter((c) => { const k = `${c.case_name}${c.diagnosis}`; if (seen.has(k)) return false; seen.add(k); return true; }).slice(0, 8);
  }, [rows, r]);
  if (!options.length) return null;
  return (
    <Select value={value ?? "none"} onValueChange={(v) => onChange(v === "none" ? null : v)}>
      <SelectTrigger aria-label="So với ca trước" className={cn("max-w-full min-w-52", !value && "no-print")}><SelectValue /></SelectTrigger>
      <SelectContent>
        <SelectItem value="none">So với ca trước</SelectItem>
        {options.map((c) => <SelectItem key={c.case_id} value={c.case_id}>{c.case_name?.replace(/^Ca \d+:\s*/, "") ?? c.diagnosis ?? "Ca không tên"}, {dateTime(c.created_at)}</SelectItem>)}
      </SelectContent>
    </Select>
  );
}

function RiskSide({ r }: { r: Analysis }) {
  const k = r.risk;
  if (!k) return null;
  const s = k.score, over = k.prob >= k.threshold;
  return (
    <>
      {s ? (
        <div data-level={s.band === "high" ? "high" : s.band === "moderate" ? "watch" : "good"}>
          <div className="flex items-end justify-between gap-4"><p className="font-semibold">Điểm nguy cơ FINDRISC</p><Num value={s.total} unit={`/ ${num(s.max)}`} className="font-display text-2xl font-bold" unitClassName="text-lg" /></div>
          <div className="mt-3 flex h-5 gap-1" aria-hidden>{Array.from({ length: s.max }, (_, i) => <motion.span key={i} initial={{ scaleY: 0.3 }} whileInView={{ scaleY: 1 }} viewport={{ once: true }} transition={{ delay: i * 0.02 }} className={i < s.total ? "flex-1 bg-level" : "flex-1 bg-ink/12"} />)}</div>
          <p className="mt-3 text-lg">Mức {s.band_label}, {s.ten_year}.{s.complete === false ? ` Còn ${num(s.missing.length)} mục chưa trả lời nên điểm thật có thể cao hơn.` : ""} <SourceDot sources={[{ title: s.source }]} /></p>
        </div>
      ) : null}
      <div>
        <RiskBar label={k.mode === "full" ? "Khả năng đang mắc bệnh" : "Mô hình sàng lọc"} prob={k.prob} threshold={k.threshold} votes={k.models} />
        <p className="mt-2 text-ink-2">{k.mode === "screening" && s && s.band !== "low" && !over ? "Mô hình đoán thấp vì hồ sơ thiếu nhiều mục. Lúc này nên tin triệu chứng và đi xét nghiệm." : k.agreement === 1 ? `Cả ${num(k.models.length)} mô hình đều ${over ? "vượt" : "dưới"} ngưỡng.` : `${num(Math.round((k.agreement ?? 0) * k.models.length))} trên ${num(k.models.length)} mô hình cùng ý.`}</p>
      </div>
      {r.retina ? <div className="flex items-center gap-5"><img src={`data:image/png;base64,${r.retina.gradcam_png_b64}`} alt="Vùng ảnh đáy mắt mô hình chú ý" className="size-32 rounded-full object-cover" /><p className="text-lg font-semibold">Ảnh đáy mắt mức {num(r.retina.grade)}: {r.retina.label_vi}</p></div> : null}
    </>
  );
}

function Alerts({ r }: { r: Analysis }) {
  const [open, setOpen] = useState(false);
  // Luật thuốc và cảnh báo khẩn quan trọng hơn lời nhắc chung
  const rank = (a: { id: string; severity: Severity }) => ORDER.indexOf(a.severity) * 10 + (a.id.startsWith("SAF") ? 0 : 1);
  const all = [...(r.safety?.alerts ?? [])].sort((a, b) => rank(a) - rank(b));
  const top = all.filter((a) => a.severity !== "info").slice(0, 3), rest = all.filter((a) => !top.includes(a));
  if (!all.length) return null;
  const line = (a: (typeof all)[number]) => <Alert key={a.id} severity={a.severity} title={<>{a.message}{a.source ? <SourceDot sources={[{ title: a.source }]} /> : null}</>} />;
  return (
    <section aria-label="Cảnh báo">
      <div className="space-y-1">{top.map(line)}</div>
      {rest.length ? <Button variant="link" className="mt-4" aria-expanded={open} onClick={() => setOpen(!open)}>{open ? "Thu gọn" : `${top.length ? "Thêm " : ""}${num(rest.length)} lưu ý khác`}<ChevronDown className={open ? "rotate-180 transition-transform" : "transition-transform"} /></Button> : null}
      <AnimatePresence initial={false}>{open ? <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={{ duration: 0.25, ease: [0.23, 1, 0.32, 1] }} className="overflow-hidden"><div className="space-y-1 pt-4">{rest.map(line)}</div></motion.div> : null}</AnimatePresence>
    </section>
  );
}
