import { motion } from "motion/react";
import type { RetinaResult } from "@/api/types";
import { num } from "@/lib/format";
import { SPRING } from "@/lib/tone";
import { cn } from "@/lib/utils";
import { LinkButton } from "@/shell/link";
import { CompareSlider } from "@/ui/before-after";
import { SourceDot } from "@/ui/sources";
import { GRADES, gradeInfo, RECALL } from "./grades";

/** Ảnh nét ở dưới, màu của vùng chú ý phủ lên trên, nên vẫn thấy rõ mạch máu ở chỗ mô hình nhìn vào. */
const Heat = ({ photo, map }: { photo: string; map: string }) => (
  <span className="relative block size-full bg-black">
    <img src={photo} alt="" className="size-full object-cover" />
    <img src={map} alt="Vùng mô hình chú ý, đỏ là mạnh nhất" className="absolute inset-0 size-full object-cover opacity-90 mix-blend-color" />
    <img src={map} alt="" className="absolute inset-0 size-full object-cover opacity-45" />
  </span>
);

/** Năm cột dựng trên thang 0 đến 4: cột cao là mức mô hình nghiêng về. */
function Chances({ result, label }: { result: RetinaResult; label: number | null }) {
  return (
    <ol className="grid grid-cols-5 items-start gap-1.5" aria-label="Xác suất từng mức">
      {GRADES.map((g, i) => {
        const p = result.probs[i] ?? 0, on = i === result.grade;
        return (
          <li key={g.short} className="text-center">
            <div className="relative h-44">
              <motion.span className="absolute inset-x-0 bottom-0 h-34" initial={{ y: 134 }} animate={{ y: 136 * (1 - Math.max(0.015, p)) }} transition={{ ...SPRING, delay: i * 0.05 }}>
                <span className={cn("absolute inset-x-0 bottom-full mb-1.5 whitespace-nowrap tabular-nums", on ? "font-display text-xl font-bold" : "text-ink-2")}>{num(p * 100, p < 0.1 ? 1 : 0)} %</span>
                <span className={cn("block h-full", on ? "bg-deep" : "bg-strong")} style={{ clipPath: `inset(0 0 ${100 - Math.max(1.5, p * 100)}% 0)` }} />
              </motion.span>
            </div>
            <p className={cn("mt-3 font-display text-lg font-bold", on && "text-deep")}>{i}</p>
            <p className={cn("text-sm leading-tight", on ? "font-semibold" : "text-ink-2")}>{g.short}</p>
            {label === i ? <p className="mt-1 text-sm leading-tight font-semibold text-deep">bác sĩ chấm</p> : null}
          </li>
        );
      })}
    </ol>
  );
}

export function Result({ result, photo, label }: { result: RetinaResult; photo: string; label: number | null }) {
  const now = gradeInfo(result.grade);
  // Ảnh mẫu có nhãn nặng hơn thì hẹn khám theo nhãn, không theo máy
  const visit = gradeInfo(Math.max(result.grade, label ?? 0));
  return (
    <div className="wrap grid items-center gap-x-16 gap-y-12 lg:grid-cols-12">
      <CompareSlider className="isolate aspect-square bg-black max-lg:-mx-5 md:max-lg:-mx-10 lg:bleed-l lg:col-span-7" beforeLabel="Ảnh gốc" afterLabel="Vùng chú ý"
        before={<img src={photo} alt="Ảnh đáy mắt đang đọc" className="size-full object-cover" />} after={<Heat photo={photo} map={`data:image/png;base64,${result.gradcam_png_b64}`} />} />
      <div className="lg:col-span-5" aria-live="polite">
        <h2 className="text-3xl">Mức {result.grade}, {now.short.toLowerCase()}</h2>
        <p className="mt-4 text-lg">{now.sign}</p>
        <div className="mt-10"><Chances result={result} label={label} /></div>
        {label !== null && label !== result.grade ? <p className="mt-6">Bác sĩ chấm ảnh mẫu này mức {label}, mô hình chấm lệch {Math.abs(label - result.grade)} mức.</p> : null}
        <p className="mt-6 max-w-[34rem] text-lg font-semibold">{visit.next}<SourceDot sources={[RECALL]} /></p>
        <p className="mt-1 text-ink-2">Máy đọc để tham khảo. Bác sĩ mắt là người kết luận.</p>
        <LinkButton to="/analyze" size="lg" className="mt-7">Khám cả hồ sơ</LinkButton>
      </div>
    </div>
  );
}
