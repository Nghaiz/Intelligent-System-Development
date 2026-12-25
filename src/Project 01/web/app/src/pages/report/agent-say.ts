import type { AgentMessage } from "@/api/types";
import { num, pct, vnd } from "@/lib/format";

const LAB: Record<string, string> = { none: "chưa có xét nghiệm nào", partial: "mới có một phần xét nghiệm", full: "đủ HbA1c và đường huyết" };
const count = (v: unknown) => (Array.isArray(v) ? v.length : typeof v === "number" ? v : 0);

/** Một câu kể tác tử vừa làm được gì, lấy từ đúng nội dung thông điệp. */
export function say(m: AgentMessage): string {
  const p = m.payload;
  switch (m.agent) {
    case "Supervisor": return p.image ? "Nhận hồ sơ kèm ảnh đáy mắt, giao cho cả nhóm." : "Nhận hồ sơ, giao việc cho cả nhóm.";
    case "Intake": return m.status === "error" ? "Có số đo ngoài khoảng hợp lệ, dừng ở đây." : `Đọc xong hồ sơ: ${LAB[String(p.lab_mode)] ?? "đã đọc"}${count(p.symptoms) ? `, ${count(p.symptoms)} triệu chứng` : ""}.`;
    case "Risk": return typeof p.prob === "number" ? `Khả năng mắc bệnh ${pct(p.prob)}${p.agreement === 1 ? ", năm mô hình cùng ý" : ", các mô hình chưa thống nhất"}.` : "Đã ước lượng nguy cơ.";
    case "Retina": return m.status === "skipped" ? "Không có ảnh đáy mắt nên nghỉ lượt này." : "Đã chấm ảnh đáy mắt.";
    case "Knowledge": return "Mô hình và xét nghiệm trái nhau, đã tra lại ngưỡng.";
    case "Treatment": {
      const change = Array.isArray(p.changes) ? p.changes[0] : undefined;
      if (typeof change === "string") return `Sửa lại: ${change}.`;
      return p.status === "locked" ? "Chưa đủ căn cứ nên không nêu thuốc." : p.status === "draft" ? `Đề xuất ${count(p.drugs)} nhóm thuốc.` : "Ở mức này chưa cần thuốc.";
    }
    case "RuleGuard": return m.status === "veto" ? "Có liều vượt giới hạn an toàn. Trả về làm lại." : `Đối chiếu ${count(p.rules)} luật, không còn vi phạm.`;
    case "Nutrition": return typeof p.kcal === "number" ? `Lên thực đơn ${num(p.kcal, 0)} kcal, ${count(p.menus)} phương án.` : "Thiếu chiều cao nên chưa lên được thực đơn.";
    case "Lifestyle": return count(p.self_test_per_week) ? `Xếp lịch tự đo ${count(p.self_test_per_week)} lần mỗi tuần.` : "Xếp lịch vận động trong tuần.";
    case "Pharmacy": {
      const cost = p.monthly_vnd;
      return p.locked ? "Chưa có thuốc để tra, chỉ xem máy đo và que thử." : `Tìm được ${count(p.products)} sản phẩm${Array.isArray(cost) && typeof cost[0] === "number" ? `, từ ${vnd(cost[0])} mỗi tháng` : ""}.`;
    }
    case "FollowUp": return typeof p.action === "string" ? `${p.action}.` : "Đã hẹn ngày khám.";
    case "Monitor": return "Ghi cả ca vào nhật ký.";
    default: return m.evidence[0] ?? "Xong việc.";
  }
}
