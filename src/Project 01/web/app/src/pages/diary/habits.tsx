import { TrendingDown, TrendingUp } from "lucide-react";
import { useGlucose } from "@/lib/use-glucose";
import { LinkButton } from "@/shell/link";
import { Band, Heading } from "@/ui/band";
import { SourceDot } from "@/ui/sources";
import { HIGH, LOW, type Reading, slotLabel } from "./book";
import { habits } from "./stats";

const WALK = { title: "QĐ 5481/QĐ-BYT, trang 28" };

/** Khung giờ hay lệch, viết thành câu và kèm một việc làm được. */
export function Habits({ list }: { list: readonly Reading[] }) {
  const g = useGlucose();
  const found = habits(list);
  if (!list.length) return null;
  return (
    <Band fill="strong">
      <div className="wrap">
        <Heading title={found.length ? "Những giờ hay lệch" : "Chưa thấy giờ nào hay lệch"}>{found.length ? null : "Cần ít nhất ba lần đo ở cùng một lúc trong ngày mới nhận ra được."}</Heading>
        <ul className="mt-10 grid gap-x-16 gap-y-12 lg:grid-cols-2">
          {found.slice(0, 4).map((h) => {
            const up = h.kind === "high", Icon = up ? TrendingUp : TrendingDown;
            return (
              <li key={h.slot + h.kind} className="flex gap-5">
                <span className="grid size-14 shrink-0 place-items-center rounded-full bg-ink text-paper dark:text-white"><Icon className="size-7" aria-hidden /></span>
                <div>
                  <h3 className="text-xl">{slotLabel(h.slot)} hay {up ? "cao" : "thấp"}</h3>
                  <p className="mt-1 text-lg">{h.hits} trong {h.of} lần đo {up ? `trên ${g.withUnit(HIGH)}` : `dưới ${g.withUnit(LOW)}`}.</p>
                  <p className="mt-2">{up ? "Bớt phần tinh bột của bữa ngay trước đó, đi bộ 10 đến 15 phút sau ăn." : "Đừng bỏ bữa trước đó. Nếu đang dùng insulin hoặc sulfonylurea, báo bác sĩ để xem lại liều."}{up ? <SourceDot sources={[WALK]} /> : null}</p>
                  {up ? <LinkButton to="/nutrition" variant="link" className="mt-3">Xem món đổi được</LinkButton> : null}
                </div>
              </li>
            );
          })}
        </ul>
      </div>
    </Band>
  );
}
