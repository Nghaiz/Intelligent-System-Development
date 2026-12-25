import { useCallback, type ComponentProps } from "react";
import type { Tone } from "@/lib/tone";
import { cn } from "@/lib/utils";

export type Fill = "paper" | "soft" | "strong" | "solid";
type Props = ComponentProps<"section"> & {
  /** Màu của khối; bỏ trống thì theo màu trang. */
  tone?: Tone;
  fill?: Fill;
  /** Đứng ngay dưới PageHero: "clear" chừa cả hàng cho hình lớn, "beside" cho nội dung nằm cạnh phần hình thò xuống. */
  under?: "clear" | "beside";
  /** Bỏ khoảng đệm trên dưới mặc định. */
  flush?: boolean;
};

/** Khối tràn ngang. Nội dung đặt trong `.wrap`. Khi cuộn tới, nền đi từ màu khối trước sang màu khối này. */
export function Band({ tone, fill = "paper", under, flush, className, ...props }: Props) {
  const ref = useCallback((el: HTMLElement | null) => {
    const prev = el?.previousElementSibling;
    if (!el || under || !(prev instanceof HTMLElement) || !prev.classList.contains("band")) return;
    // Chép biến của khối trước chứ không chép mã màu, để đổi sáng tối vẫn đúng
    const name = prev.dataset.fill === "paper" ? "--paper" : prev.dataset.fill === "soft" ? `--${prev.dataset.paint}-soft` : prev.dataset.fill === "solid" ? `--${prev.dataset.paint}-solid` : `--${prev.dataset.paint}`;
    el.style.setProperty("--from", `var(${name})`);
    el.dataset.blend = "";
  }, [under]);
  return (
    <section ref={ref} data-tone={tone} data-fill={fill} data-paint={tone ?? document.documentElement.dataset.tone ?? "sky"} {...props}
      className={cn("band", !flush && "py-20 md:py-28", under === "clear" && "pt-[calc(var(--hang)+4rem)] md:pt-[calc(var(--hang)+5rem)]", under === "beside" && "pt-[calc(var(--hang)+3rem)] md:pt-20", className)} />
  );
}

/** Tên khối và một câu, dùng ở đầu mỗi Band. */
export function Heading({ title, children, className }: { title: string; children?: React.ReactNode; className?: string }) {
  return (
    <div className={cn("max-w-[36rem]", className)}>
      <h2 className="text-2xl">{title}</h2>
      {children ? <p className="mt-3 text-lg text-balance text-ink-2">{children}</p> : null}
    </div>
  );
}
