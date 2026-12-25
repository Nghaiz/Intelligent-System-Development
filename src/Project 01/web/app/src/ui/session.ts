import { useQuery } from "@tanstack/react-query";
import { z } from "zod";
import { api } from "@/api/client";
import { type ChatEvent, chatEventSchema } from "@/api/types";
import { num, pct } from "@/lib/format";
import type { AgentStep } from "./step-text";

const text = z.string();
const rowSchema = z.object({ id: text, created_at: text, title: text.nullable(), n_events: z.number(), first_question: text.nullable() });
const sessionSchema = z.object({
  session_id: text, events: z.array(chatEventSchema.extend({ data: z.record(text, z.unknown()).nullish().transform((d) => d ?? {}) })),
  messages: z.array(z.object({ role: text, content: text })),
});
export type Session = z.infer<typeof sessionSchema>;

/** Các phiên hỏi đáp đã lưu và từng sự kiện trong một phiên. */
export const useSessions = () => useQuery({ queryKey: ["sessions"], queryFn: async ({ signal }) => (await api(z.object({ sessions: z.array(rowSchema) }), "/sessions", { signal })).sessions });
export const useSession = (id: string | null | undefined) => useQuery({ queryKey: ["session", id], enabled: !!id, staleTime: Infinity, queryFn: ({ signal }) => api(sessionSchema, `/sessions/${encodeURIComponent(id ?? "")}`, { signal }) });

const TOPIC: Record<string, string> = {
  risk: "Câu hỏi về nguy cơ.", knowledge: "Câu hỏi kiến thức.", followup: "Câu hỏi tiếp về ca đang mở.", prescription: "Câu hỏi về đơn thuốc.", retina: "Câu hỏi về ảnh võng mạc.",
  greeting: "Lời chào.", out_of_scope: "Câu hỏi ngoài phạm vi.", image: "Câu hỏi kèm ảnh.",
};
const upper = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

function say(agent: string, leg: ChatEvent[], again: boolean): string {
  const note = (leg.findLast((e) => e.kind === "decision")?.detail ?? "").replace(/\.+$/, "");
  const prob = leg.find((e) => e.detail === "predict")?.data.prob;
  if (agent === "Advisor" && note.includes("không cần LLM")) return "Dữ liệu đã đủ, trả lời thẳng không qua mô hình ngôn ngữ.";
  if (agent === "Advisor") return again ? "Viết lại theo góp ý." : "Viết bản nháp câu trả lời.";
  if (agent === "Critic") return note === "đạt" ? "Câu trả lời đạt." : `${upper(note.replace("[n]", "nguồn"))}.`;
  if (agent === "Supervisor") return TOPIC[note] ?? "Nhận câu hỏi, chọn đường đi.";
  if (agent === "Risk" && typeof prob === "number") return `Khả năng mắc bệnh ${pct(prob, 1)}.`;
  if (agent === "Knowledge" && note) return `Tìm được ${note.replace(/^(\d+)/, (d) => num(Number(d), 0))}.`;
  if (agent === "RuleGuard" && note) return `${upper(note.replace("luật cháy", "luật khớp với hồ sơ"))}.`;
  return note ? `${upper(note)}.` : "Đã xong.";
}

/** Gộp chuỗi sự kiện của một lượt hỏi thành các bước, theo đúng thứ tự đã chạy. */
export function stepsOfSession(s: Session): AgentStep[] {
  const legs: { agent: string; events: ChatEvent[] }[] = [];
  for (const e of s.events) {
    if (e.agent === "Graph" || e.agent === "DiaNexus") continue;
    const last = legs.at(-1);
    if (!last || last.agent !== e.agent || (e.kind === "start" && last.events.some((x) => x.kind === "end"))) legs.push({ agent: e.agent, events: [e] });
    else last.events.push(e);
  }
  return legs.map(({ agent, events }, i) => {
    const note = events.findLast((e) => e.kind === "decision")?.detail;
    const veto = agent === "Critic" && note !== undefined && note !== "đạt";
    return {
      id: `${i}-${agent}`, agent, status: events.some((e) => e.kind === "error") ? "error" : veto ? "veto" : "ok",
      text: say(agent, events, legs.slice(0, i).some((l) => l.agent === agent)), ms: Math.round(((events.at(-1)?.t ?? 0) - (events[0]?.t ?? 0)) * 1000),
    };
  });
}
