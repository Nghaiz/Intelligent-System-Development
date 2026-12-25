import { Apple, BookOpenText, Bot, Database, FlaskConical, MessageCircleQuestion, NotebookPen, Pill, ScanEye, ScrollText, Share2, SlidersHorizontal, Stethoscope, ListChecks, type LucideIcon } from "lucide-react";
import type { Tone } from "@/lib/tone";

export type Section = { to: string; label: string; hint: string; icon: LucideIcon; tone: Tone };
export type Group = { label: string; tone: Tone; items: Section[] };

/** Nguồn duy nhất cho thanh trên, thanh dưới, chân trang và ô tìm nhanh. */
export const GROUPS: Group[] = [
  { label: "Khám", tone: "sky", items: [
    { to: "/analyze", label: "Khám tổng hợp", hint: "Nhập hồ sơ, nhận kết luận và kế hoạch", icon: Stethoscope, tone: "sky" },
    { to: "/screen", label: "Sàng lọc nhanh", hint: "Vài câu hỏi, chưa cần xét nghiệm", icon: ListChecks, tone: "sky" },
    { to: "/risk", label: "Thử chỉ số", hint: "Kéo HbA1c xem nguy cơ đổi ra sao", icon: SlidersHorizontal, tone: "sky" },
    { to: "/retina", label: "Ảnh võng mạc", hint: "Chấm mức tổn thương đáy mắt", icon: ScanEye, tone: "violet" },
  ] },
  { label: "Sống khỏe", tone: "honey", items: [
    { to: "/nutrition", label: "Ăn uống", hint: "Thực đơn theo chiều cao, cân nặng", icon: Apple, tone: "honey" },
    { to: "/diary", label: "Sổ đường huyết", hint: "Ghi số đo, xem phần trong mục tiêu", icon: NotebookPen, tone: "coral" },
    { to: "/pharmacy", label: "Nhà thuốc", hint: "Thuốc, máy đo và giá kê khai", icon: Pill, tone: "mint" },
  ] },
  { label: "Hỏi đáp", tone: "rose", items: [
    { to: "/chat", label: "Hỏi đáp", hint: "Hỏi bằng lời, có nguồn đi kèm", icon: MessageCircleQuestion, tone: "rose" },
  ] },
  { label: "Hệ thống", tone: "leaf", items: [
    { to: "/agents", label: "Tác tử", hint: "Mười bốn tác tử làm việc với nhau", icon: Bot, tone: "leaf" },
    { to: "/graph", label: "Đồ thị", hint: "Bệnh, thuốc, thực phẩm nối ra sao", icon: Share2, tone: "leaf" },
    { to: "/search", label: "Tài liệu", hint: "Tìm trong hướng dẫn điều trị", icon: BookOpenText, tone: "leaf" },
    { to: "/data", label: "Dữ liệu", hint: "Năm bộ hồ sơ dùng để học", icon: Database, tone: "leaf" },
    { to: "/lab", label: "Mô hình", hint: "Điểm số của từng mô hình", icon: FlaskConical, tone: "leaf" },
    { to: "/audit", label: "Nhật ký", hint: "Từng ca đã chạy qua những bước nào", icon: ScrollText, tone: "leaf" },
  ] },
];

export const SECTIONS = GROUPS.flatMap((g) => g.items);
const at = (pathname: string, to: string) => pathname === to || pathname.startsWith(`${to}/`);
export const sectionOf = (pathname: string) => SECTIONS.find((s) => at(pathname, s.to));
export const groupOf = (pathname: string) => GROUPS.find((g) => g.items.some((s) => at(pathname, s.to)));
export const toneOf = (pathname: string): Tone => sectionOf(pathname)?.tone ?? "sky";
