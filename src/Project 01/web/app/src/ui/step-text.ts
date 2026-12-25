import type { AgentMessage, AgentStatus, Analysis } from "@/api/types";
import { ms, num, pct } from "@/lib/format";
import type { Tone } from "@/lib/tone";

/** Thời gian của một bước; dưới 0,1 ms thì không viết số 0. */
export const stepTime = (v: number) => (v < 0.1 ? "dưới 0,1 ms" : ms(v));

/** Một lượt làm việc của một tác tử, đã viết thành lời. */
export type AgentStep = { id: string; agent: string; status: AgentStatus; text: string; ms: number | null };

/** Màu của từng tác tử, trùng với cảnh AgentNetwork. */
const TONE: Record<string, Tone> = {
  Supervisor: "leaf", Intake: "sky", Risk: "sky", Retina: "violet", Knowledge: "leaf", Treatment: "mint", RuleGuard: "coral", Nutrition: "honey",
  Lifestyle: "coral", Pharmacy: "mint", FollowUp: "sky", Monitor: "leaf", Advisor: "rose", Critic: "violet",
};
export const agentTone = (id: string): Tone => TONE[id] ?? "leaf";

const PLAN: Record<string, string> = { locked: "Khóa thuốc vì chưa có xét nghiệm.", none: "Chưa cần dùng thuốc.", lifestyle: "Ưu tiên đổi lối sống trước." };
const LAB: Record<string, string> = { none: "Hồ sơ chưa có xét nghiệm.", partial: "Hồ sơ có một phần xét nghiệm.", full: "Hồ sơ đủ xét nghiệm." };
const stop = (s: string) => (/[.!?]$/.test(s) ? s : `${s}.`);
const list = (v: unknown) => (Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : []);
const str = (v: unknown) => (typeof v === "string" ? v : "");
const n = (v: unknown) => (typeof v === "number" ? v : null);

function say(m: AgentMessage, refused: string | undefined): string {
  const p = m.payload;
  if (m.status === "error") return "Tác tử này gặp lỗi, các tác tử sau vẫn làm tiếp.";
  if (m.status === "skipped") return p.why ? `Bỏ qua, ${str(p.why)}.` : "Bỏ qua.";
  switch (m.agent) {
    case "Supervisor": return "Nhận hồ sơ, giao cho cả đội.";
    case "Intake": return m.evidence.length ? stop(m.evidence.join(". ")) : LAB[str(p.lab_mode)] ?? "Đã kiểm hồ sơ.";
    case "Risk": return n(p.prob) === null ? "Đã ước lượng nguy cơ." : `Khả năng mắc bệnh ${pct(n(p.prob) ?? 0, 1)}${m.evidence[0] ? `, nặng nhất là ${m.evidence[0].split(": +")[0]}` : ""}.`;
    case "Treatment": return p.round ? stop(list(p.changes).join(". ") || "Sửa phương án") : PLAN[str(p.status)] ?? stop(str(p.tier) || "Đã lập phương án tham khảo");
    case "RuleGuard": return m.status === "veto" ? stop(refused ?? "Phương án phạm luật an toàn") : m.status === "warning" ? "Phương án đạt, kèm lưu ý cho bác sĩ." : "Phương án đạt.";
    case "Nutrition": return n(p.kcal) === null ? "Gợi ý món thay thế." : `${num(n(p.kcal) ?? 0, 0)} kcal mỗi ngày${n(p.swaps) ? `, đổi ${num(n(p.swaps) ?? 0, 0)} món` : ""}.`;
    case "Lifestyle": return n(p.self_test_per_week) ? `Tự đo đường huyết ${num(n(p.self_test_per_week) ?? 0, 0)} lần mỗi tuần, kèm lịch vận động.` : "Xếp lịch vận động trong tuần.";
    case "Pharmacy": return p.locked === true ? "Không gợi ý thuốc cho ca này." : `Tìm được ${num(n(p.products) ?? 0, 0)} sản phẩm.`;
    case "FollowUp": return stop(str(p.action) || "Đã hẹn khám lại");
    case "Monitor": return "Ghi cả ca vào nhật ký.";
    default: return m.evidence[0] ? stop(m.evidence[0]) : "Đã xong.";
  }
}

/** Đổi nhật ký của một ca thành các bước đọc được. Lần trả lại thứ i lấy lời từ vòng sửa thứ i của phương án. */
export function stepsOf(a: Analysis): AgentStep[] {
  let round = 0;
  return a.audit.messages.map((m, i) => {
    const refused = m.agent === "RuleGuard" && m.status === "veto" ? a.plan?.revisions[round++]?.violations.map((v) => v.message).join(" ") : undefined;
    return { id: `${i}-${m.agent}`, agent: m.agent, status: m.status, text: say(m, refused), ms: m.latency_ms };
  });
}
