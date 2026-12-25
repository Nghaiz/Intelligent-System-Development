import { useSyncExternalStore } from "react";
import { z } from "zod";
import { ApiError } from "@/api/client";
import { chatStream } from "@/api/stream";
import { type ChatEvent, chatResultSchema, type Profile } from "@/api/types";
import { AGENTS } from "@/lib/agents";

const turnSchema = z.object({
  id: z.number(), q: z.string(), state: z.enum(["running", "done", "stopped", "failed"]), startedAt: z.number(), sentences: z.array(z.string()),
  /** Tác tử theo thứ tự đã chạy, được lặp; phần tử cuối đang làm. */
  path: z.array(z.string()), note: z.string(), result: chatResultSchema.optional(), error: z.string().optional(), busy: z.boolean().optional(),
});
export type Turn = z.infer<typeof turnSchema>;
const chatSchema = z.object({ session: z.string(), turns: z.array(turnSchema) });
type Chat = z.infer<typeof chatSchema>;
const KEY = "dnx.chat";
const newId = () => crypto.randomUUID().replaceAll("-", "");

// Giữ ngoài component để sang trang khác rồi quay lại vẫn còn, câu đang trả lời vẫn chạy tiếp
let chat: Chat = restore() ?? { session: newId(), turns: [] };
/** Tải lại trang thì mở lại cuộc trò chuyện của thẻ này; câu đang trả lời dở coi như đã dừng. */
function restore(): Chat | null {
  try {
    const kept = chatSchema.safeParse(JSON.parse(sessionStorage.getItem(KEY) ?? "null"));
    return kept.success ? { ...kept.data, turns: kept.data.turns.map((t) => (t.state === "running" ? { ...t, state: "stopped" } : t)) } : null;
  } catch { return null; }
}
let abort: AbortController | null = null;
const listeners = new Set<() => void>();
const put = (next: Chat) => {
  chat = next;
  try { sessionStorage.setItem(KEY, JSON.stringify(next)); } catch { /* hết chỗ lưu: vẫn dùng được trong thẻ đang mở */ }
  listeners.forEach((f) => f());
};
export const useChat = () => useSyncExternalStore((f) => { listeners.add(f); return () => { listeners.delete(f); }; }, () => chat);
const edit = (id: number, change: (t: Turn) => Partial<Turn>) => put({ ...chat, turns: chat.turns.map((t) => (t.id === id ? { ...t, ...change(t) } : t)) });

const TOOL: Record<string, string> = {
  parse_profile: "Đọc số liệu trong câu hỏi", rules_evaluate: "Soát theo bộ luật an toàn", predict: "Ước lượng nguy cơ", kb_search: "Tìm trong kho tài liệu", kg_entities: "Nhận ra các khái niệm", kg_subgraph: "Đi theo đồ thị tri thức", kb_thresholds: "Tra ngưỡng chẩn đoán",
  retina_grade: "Chấm ảnh đáy mắt", rl_next_question: "Chọn câu cần hỏi thêm", clin_find_food: "Tìm món ăn", clin_swaps: "Tìm món thay thế", clin_guideline: "Đọc hướng dẫn điều trị", clin_products: "Tra sản phẩm", clin_devices: "Tra máy đo", clin_drugs: "Đọc thẻ thuốc", clin_safety: "Kiểm an toàn thuốc", clin_targets: "Tra mức cần đạt", findrisc: "Chấm thang FINDRISC",
};
const START: Record<string, string> = { Supervisor: "Xem câu hỏi thuộc loại nào", Intake: "Đọc thông tin bạn kể", Knowledge: "Tìm tài liệu liên quan", RuleGuard: "Soát theo bộ luật an toàn", Advisor: "Viết câu trả lời", Critic: "Kiểm từng câu với nguồn", Nutrition: "Tra bảng món ăn", Pharmacy: "Tra nhà thuốc", Lifestyle: "Xem lời khuyên vận động", Risk: "Ước lượng nguy cơ", Retina: "Xem ảnh đáy mắt" };

function onEvent(id: number, ev: ChatEvent) {
  if (ev.kind === "sentence") { edit(id, (t) => ({ sentences: [...t.sentences, ev.detail] })); return; }
  if (!(ev.agent in AGENTS)) return;
  if (ev.kind === "start") edit(id, (t) => ({ path: [...t.path, ev.agent], note: START[ev.agent] ?? "", ...(ev.agent === "Advisor" && t.path.includes("Critic") ? { sentences: [], note: "Viết lại câu chưa đủ nguồn" } : {}) }));
  else if (ev.kind === "tool" && TOOL[ev.detail]) edit(id, () => ({ note: TOOL[ev.detail] ?? "" }));
}

export async function send(q: string, about: { caseId?: string | null; profile?: Profile | null } = {}) {
  if (chat.turns.at(-1)?.state === "running") return;
  const id = Date.now(), mine = new AbortController(), session = chat.session;
  abort = mine;
  put({ ...chat, turns: [...chat.turns, { id, q, state: "running", startedAt: id, sentences: [], path: [], note: "Đang gửi câu hỏi" }] });
  for (let tries = 0; ; tries += 1) {
    try {
      const { result } = await chatStream({ query: q, session_id: session, case_id: about.caseId ?? null, profile: about.profile ?? null }, (ev) => { if (!mine.signal.aborted) onEvent(id, ev); }, mine.signal);
      edit(id, () => ({ state: "done", result }));
      return;
    } catch (e) {
      if (mine.signal.aborted) return;
      // Máy chủ mỗi lúc chỉ trả lời một lượt; lượt vừa bấm dừng cần vài giây mới nhả
      if (e instanceof ApiError && e.status === 503 && /lượt/.test(e.message) && tries < 14) { edit(id, () => ({ note: "Máy chủ đang bận một câu khác, tự thử lại" })); await new Promise((ok) => setTimeout(ok, 1500)); if (mine.signal.aborted) return; continue; }
      edit(id, () => ({ state: "failed", busy: e instanceof ApiError && e.status === 503, error: e instanceof ApiError ? e.message : "Có lỗi khi đọc câu trả lời." }));
      return;
    }
  }
}
export function stop() {
  abort?.abort();
  const last = chat.turns.at(-1);
  if (last?.state === "running") edit(last.id, () => ({ state: "stopped" }));
}
export function restart() { stop(); put({ session: newId(), turns: [] }); }
