import { CalendarPlus, ClipboardCopy, MessageCircleQuestion, PencilLine, Printer } from "lucide-react";
import { useMemo } from "react";
import { toast } from "sonner";
import type { Analysis } from "@/api/types";
import { LinkButton } from "@/shell/link";
import { Band } from "@/ui/band";
import { Button } from "@/ui/button";
import { visitDate } from "./facts";
import { downloadIcs, summaryText } from "./summary";

const weekday = new Intl.DateTimeFormat("vi-VN", { weekday: "long" }), long = new Intl.DateTimeFormat("vi-VN", { day: "numeric", month: "long", year: "numeric" });

export function Visit({ r, onEdit }: { r: Analysis; onEdit: () => void }) {
  const f = r.followup, on = useMemo(() => visitDate(f?.window ?? ""), [f]);
  const copy = async () => {
    try { await navigator.clipboard.writeText(summaryText(r)); toast.success("Đã chép tóm tắt, dán gửi bác sĩ được ngay"); }
    catch { toast.error("Trình duyệt không cho chép. Hãy dùng nút In."); }
  };
  const today = /hôm nay/i.test(f?.window ?? "");
  return (
    <Band id="hen" tone="sky" fill="strong">
      <div className="wrap grid items-end gap-x-16 gap-y-10 lg:grid-cols-12">
        <div className="lg:col-span-7">
          <h2 className="text-xl">{f?.action ?? "Hẹn khám lại"}</h2>
          <p className="mt-2 font-display text-3xl leading-[1.05]! font-bold tracking-tight">{today ? "Đi khám ngay hôm nay" : `Khoảng ${weekday.format(on).replace("Thứ", "thứ").replace("Chủ", "chủ")}, ${long.format(on)}`}</p>
          <ul className="mt-7 space-y-2 text-lg">{f?.education.map((e) => <li key={e} className="flex gap-3"><span aria-hidden className="mt-2.5 size-2.5 shrink-0 rounded-full bg-ink" />{e}</li>)}</ul>
        </div>
        <div className="no-print flex flex-wrap gap-3 lg:col-span-5 lg:justify-end">
          <Button size="lg" onClick={() => downloadIcs(r, on)}><CalendarPlus />Lưu vào lịch</Button>
          <Button size="lg" onClick={() => void copy()}><ClipboardCopy />Chép cho bác sĩ</Button>
          <Button size="lg" variant="outline" onClick={() => print()}><Printer />In</Button>
          <Button size="lg" variant="outline" onClick={onEdit}><PencilLine />Sửa hồ sơ</Button>
          <LinkButton to="/chat" size="lg" variant="outline"><MessageCircleQuestion />Hỏi tiếp</LinkButton>
        </div>
      </div>
    </Band>
  );
}
