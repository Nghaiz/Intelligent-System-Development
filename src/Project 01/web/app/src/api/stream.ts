import { z } from "zod";
import { ApiError, api, request } from "./client";
import { type AgentMessage, type Analysis, type ChatEvent, type ChatResult, type Profile, agentMessageSchema, analysisSchema, chatEventSchema, chatResultSchema } from "./types";

type Frame = { event: string; data: unknown };
const EDGE = /\r?\n\r?\n/;

/** Đọc SSE từ fetch nên dùng được cả với POST. Hủy bằng AbortController. */
async function* frames(res: Response): AsyncGenerator<Frame> {
  if (!res.body) throw new ApiError(0, "Máy chủ không trả luồng dữ liệu.");
  const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
  let buffer = "";
  try {
    for (;;) {
      const { value, done } = await reader.read();
      buffer += value ?? "";
      for (let hit = EDGE.exec(buffer); hit; hit = EDGE.exec(buffer)) {
        const block = buffer.slice(0, hit.index);
        buffer = buffer.slice(hit.index + hit[0].length);
        const lines = block.split(/\r?\n/);
        const data = lines.filter((l) => l.startsWith("data:")).map((l) => l.slice(5).trimStart()).join("\n");
        const event = lines.find((l) => l.startsWith("event:"))?.slice(6).trim() ?? "message";
        if (data) yield { event, data: JSON.parse(data) };
      }
      if (done) return;
    }
  } finally {
    reader.cancel().catch(() => undefined);
  }
}

const errorSchema = z.object({ error: z.string() });

/** Phân tích hồ sơ có báo từng tác tử. Trả kết quả đầy đủ khi xong. */
export async function analyzeStream(
  body: { profile: Profile; session_id?: string | null; image_b64?: string | null },
  onAgent: (message: AgentMessage) => void,
  signal?: AbortSignal,
): Promise<Analysis> {
  const res = await request("/v1/analyze/stream", { json: body, signal });
  for await (const { event, data } of frames(res)) {
    if (event === "agent") onAgent(agentMessageSchema.parse(data));
    else if (event === "result") return analysisSchema.parse(data);
    else if (event === "error") throw new ApiError(500, errorSchema.parse(data).error);
  }
  throw new ApiError(0, "Luồng phân tích dừng giữa chừng.");
}

export type ChatRequest = { query: string; session_id?: string | null; case_id?: string | null; profile?: Profile | null; image_b64?: string | null };

/**
 * Một lượt hỏi đáp. `onEvent` nhận mọi bước, câu trả lời từng câu tới ở kind = "sentence".
 * Lượt sau gửi lại `sessionId` để hệ thống nhớ ngữ cảnh.
 */
export async function chatStream(body: ChatRequest, onEvent: (event: ChatEvent) => void, signal?: AbortSignal): Promise<{ sessionId: string; result: ChatResult }> {
  const { session_id: sessionId } = await api(z.object({ session_id: z.string() }), "/chat", { json: body, signal });
  const res = await request(`/chat/${encodeURIComponent(sessionId)}/stream`, { signal });
  for await (const { event, data } of frames(res)) {
    if (event === "done") break;
    if (event !== "ev") continue;
    const ev = chatEventSchema.parse(data);
    if (ev.kind === "fatal") throw new ApiError(500, ev.detail);
    if (ev.kind === "result") return { sessionId, result: chatResultSchema.parse(ev.data) };
    onEvent(ev);
  }
  throw new ApiError(0, "Lượt hỏi đáp dừng giữa chừng.");
}
