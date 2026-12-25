import type { ReactNode } from "react";
import type { Tone } from "@/lib/tone";
import { cn } from "@/lib/utils";

type Props = {
  title: string;
  /** Một câu, tối đa 16 từ. */
  lead?: ReactNode;
  /** Hình lớn: cảnh 3D, ảnh hoặc biểu đồ. Tự cao theo khung, thò xuống khối sau một đoạn `--hang`. */
  figure?: ReactNode;
  /** Thao tác chính, nằm dưới câu dẫn. */
  children?: ReactNode;
  tone?: Tone;
  fill?: "soft" | "strong";
  /** split: chữ một bên, hình một bên chạm mép màn hình. stage: hình phủ cả bề ngang, chữ nằm trên hình. */
  layout?: "split" | "stage";
  figureSide?: "right" | "left";
  /** Chiều cao phần hình ở máy tính, mặc định 34rem. */
  figureClassName?: string;
  shot?: string;
};

/** Khung mở đầu dùng cho mọi trang. Khối ngay sau phải có `under`. */
export function PageHero({ title, lead, figure, children, tone, fill = "soft", layout = "split", figureSide = "right", figureClassName, shot }: Props) {
  const text = (
    <>
      <h1 className="enter-text text-3xl">{title}</h1>
      {lead ? <p className="enter-text mt-4 max-w-[34rem] text-lg text-balance text-ink-2 [--i:1]">{lead}</p> : null}
      {children ? <div className="enter-text mt-8 [--i:2]">{children}</div> : null}
    </>
  );
  return (
    <section className="band z-10" data-tone={tone} data-fill={fill} data-paint={tone ?? document.documentElement.dataset.tone ?? "sky"} data-shot={shot}>
      {layout === "stage" ? (
        <div className="flow-root pt-10 md:pt-16 lg:block lg:min-h-[min(46rem,calc(100dvh-var(--bar)))]">
          <div className="wrap pointer-events-none relative z-10 [&_:is(a,button,input,textarea,form,[role=slider],[data-orientation])]:pointer-events-auto">
            <div className="lg:max-w-[36rem]">{text}</div>
          </div>
          <div className={cn("enter-figure relative mb-[calc(var(--hang)*-1)] h-[26rem] sm:h-[32rem] lg:absolute lg:inset-x-0 lg:top-0 lg:bottom-[calc(var(--hang)*-1)] lg:mb-0 lg:h-auto", figureClassName)}>{figure}</div>
        </div>
      ) : (
        <div className="wrap grid items-center gap-x-10 gap-y-8 pt-10 md:pt-14 lg:grid-cols-12">
          <div className={cn("relative z-10 lg:col-span-5 lg:pb-24", !figure && "pb-20 lg:col-span-8", figureSide === "left" && "lg:order-2 lg:col-start-8")}>{text}</div>
          {figure ? (
            <div className={cn("enter-figure relative mb-[calc(var(--hang)*-1)] h-[22rem] min-w-0 sm:h-[28rem] lg:col-span-7 lg:h-[36rem]", figureSide === "right" ? "lg:bleed-r" : "lg:order-1 lg:bleed-l", figureClassName)}>{figure}</div>
          ) : null}
        </div>
      )}
    </section>
  );
}
