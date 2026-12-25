import { Send, Stethoscope } from "lucide-react";
import { lazy, useDeferredValue, useState, type FormEvent } from "react";
import { useNavigate } from "react-router";
import { eag, SCALES } from "@/lib/health";
import { useGlucose } from "@/lib/use-glucose";
import { LinkButton } from "@/shell/link";
import { Button } from "@/ui/button";
import { Input } from "@/ui/input";
import { Num } from "@/ui/num";
import { RangeRuler } from "@/ui/range-ruler";
import { SceneSlot } from "@/ui/scene-slot";

const BloodFlow = lazy(() => import("@/three/scenes/BloodFlow"));

function Ask() {
  const [q, setQ] = useState("");
  const navigate = useNavigate();
  const send = (e: FormEvent) => { e.preventDefault(); void navigate(q.trim() ? `/chat?q=${encodeURIComponent(q.trim())}&gui=1` : "/chat"); };
  return (
    <form onSubmit={send} className="relative w-full sm:w-[23rem]">
      <Input value={q} onChange={(e) => setQ(e.target.value)} aria-label="Câu hỏi của bạn" placeholder="Ăn phở có tăng đường không?" enterKeyHint="send" className="h-14 border-transparent pr-16" />
      <Button type="submit" variant="ghost" size="icon" aria-label="Hỏi ngay" className="absolute top-1.5 right-1.5 text-deep"><Send /></Button>
    </form>
  );
}

export function Hero() {
  const [a1c, setA1c] = useState(7.2);
  const shown = useDeferredValue(a1c);
  const g = useGlucose();
  return (
    <section className="band z-10" data-fill="soft" data-paint="sky" data-shot="home">
      <div className="flow-root lg:block lg:min-h-[min(48rem,calc(100dvh-var(--bar)))]">
        <div className="wrap pointer-events-none relative z-10 grid gap-x-12 gap-y-10 pt-8 md:pt-12 lg:grid-cols-12">
          <div className="pointer-events-auto lg:col-span-7">
            <h1 className="enter-text text-4xl">Nhìn thấy đường trong máu</h1>
            <p className="enter-text mt-5 max-w-[34rem] text-lg text-balance [--i:1]">Đọc xét nghiệm, gợi ý bữa ăn và thuốc, điều nào cũng kèm nguồn.</p>
            <div className="enter-text mt-7 flex flex-wrap gap-3 [--i:2]">
              <LinkButton to="/analyze" size="lg"><Stethoscope />Khám hồ sơ</LinkButton>
              <Ask />
            </div>
          </div>
          <div className="enter-text pointer-events-auto [--i:3] lg:col-span-5 lg:pt-3">
            <RangeRuler label="HbA1c" scale={SCALES.hba1c} value={a1c} onChange={setA1c} />
            <p className="mt-1 text-lg">Đường huyết trung bình khoảng <Num value={g.fromMg(eag(a1c))} digits={g.digits} unit={g.label} className="font-bold" /></p>
          </div>
        </div>
        <div className="enter-figure relative mt-4 mb-[calc(var(--hang)*-1)] h-[30rem] lg:absolute lg:inset-x-0 lg:top-[7.5rem] lg:bottom-[calc(var(--hang)*-1)] lg:m-0 lg:h-auto">
          <SceneSlot label="Mạch máu cắt mở, số tinh thể đường đổi theo HbA1c đang chọn"><BloodFlow a1c={shown} /></SceneSlot>
        </div>
      </div>
    </section>
  );
}
