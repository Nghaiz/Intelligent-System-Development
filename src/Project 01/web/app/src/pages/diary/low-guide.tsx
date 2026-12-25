import { Phone, Timer } from "lucide-react";
import { useEffect, useState } from "react";
import { useGlucose } from "@/lib/use-glucose";
import { Button } from "@/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/ui/dialog";
import { SourceDot } from "@/ui/sources";
import { VERY_LOW } from "./book";

const WAIT = 15 * 60;
const HYPO_SOURCE = { title: "QĐ 5481/QĐ-BYT, trang 40, 72" };
const STEPS = [
  "Uống ngay 15 đến 20 g đường pha nước, hoặc ăn uống thứ gì có đường.",
  "Ngồi nghỉ 15 phút rồi đo lại.",
  "Vẫn thấp thì uống thêm một lần như trên.",
  "Về mức bình thường rồi thì ăn nhẹ ngay để không hạ lại.",
];

/** Hiện khi vừa ghi số dưới 70: việc phải làm ngay và đồng hồ 15 phút. Đóng lại đồng hồ vẫn chạy. */
export function LowGuide({ mg, open, onOpenChange, onRemeasure }: { mg: number; open: boolean; onOpenChange: (v: boolean) => void; onRemeasure: () => void }) {
  const g = useGlucose();
  const [end, setEnd] = useState<number | null>(null);
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (end === null) return;
    const t = setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(t);
  }, [end]);
  const left = end === null ? WAIT : Math.max(0, Math.ceil((end - now) / 1000));
  const clock = `${Math.floor(left / 60)}:${String(left % 60).padStart(2, "0")}`;
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[92dvh] gap-0 overflow-y-auto border-0 p-0 sm:max-w-2xl">
        <DialogHeader className="bg-danger p-7 pr-16 text-left text-on-deep">
          <DialogTitle className="text-2xl">{g.withUnit(mg)} là hạ đường huyết</DialogTitle>
          <DialogDescription className="text-lg text-on-deep">{mg < VERY_LOW ? "Mức này nguy hiểm. Làm ngay và nhờ người ở cạnh." : "Làm ngay bốn việc dưới đây."}</DialogDescription>
        </DialogHeader>
        <div className="p-7">
          <ol className="space-y-3 text-lg">{STEPS.map((s, i) => <li key={s} className="flex gap-4"><span className="w-6 shrink-0 font-display text-xl leading-7 font-bold text-danger">{i + 1}</span><span>{s}{i === 0 ? <SourceDot sources={[HYPO_SOURCE]} /> : null}</span></li>)}</ol>
          <div className="mt-6 flex flex-wrap items-center gap-4 border-t pt-6">
            <span role="timer" className="w-40 font-display text-3xl font-bold tabular-nums">{clock}</span>
            {end === null ? <Button size="lg" onClick={() => { setNow(Date.now()); setEnd(Date.now() + WAIT * 1000); }}><Timer />Bắt đầu 15 phút</Button> : <Button size="lg" onClick={() => { setEnd(null); onRemeasure(); }}>{left ? "Đo lại sớm" : "Đến giờ, đo lại"}</Button>}
          </div>
          <p className="mt-6 flex items-start gap-3 bg-danger-soft p-4 font-semibold"><Phone className="mt-0.5 size-5 shrink-0 text-danger" aria-hidden /><span>Lú lẫn, co giật hoặc không tự uống được thì gọi <a href="tel:115" className="underline decoration-2 underline-offset-4">115</a>.</span></p>
        </div>
      </DialogContent>
    </Dialog>
  );
}
