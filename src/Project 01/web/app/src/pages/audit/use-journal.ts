import { useMemo } from "react";
import type { z } from "zod";
import { useAudit, useCases } from "@/api/hooks";
import type { auditRowSchema } from "@/api/types";
import { useSessions } from "@/ui/session";

export type AuditRow = z.infer<typeof auditRowSchema>;
export type Kind = "back" | "chat" | "cut" | "smooth";
export type Entry = { id: string; kind: Kind; title: string; outcome: string; row: AuditRow; caseId: string | null; sessionId: string | null; review: boolean };

const upper = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** Ghép nhật ký với tên ca và câu hỏi, rồi viết mỗi lượt chạy thành một câu. */
export function useJournal() {
  const audit = useAudit(200), cases = useCases(200), sessions = useSessions();
  const entries = useMemo(() => (audit.data ?? []).map((row): Entry => {
    const c = cases.data?.find((x) => x.case_id === row.case_id);
    const s = sessions.data?.find((x) => x.id === row.session_id);
    const backs = row.agents.filter((a) => a.status === "veto").length;
    const broken = row.agents.some((a) => a.status === "error");
    const kind: Kind = row.flow === "B" ? "chat" : row.status !== "ok" ? "cut" : backs ? "back" : "smooth";
    const rewrites = row.agents.filter((a) => a.agent === "Advisor").length - 1;
    const outcome = kind === "chat" ? (rewrites > 0 ? `Phản biện trả lại ${rewrites} lần rồi mới cho gửi câu trả lời.` : "Câu trả lời đạt ngay từ bản đầu.")
      : kind === "cut" ? "Dừng ở Tiếp nhận vì số liệu ngoài khoảng hợp lệ."
      : broken ? "Có tác tử gặp lỗi nên kết quả thiếu một phần."
      : kind === "back" ? `Soát luật trả phương án lại ${backs === 1 ? "một lần" : `${backs} lần`}. ${row.reasons[0] ?? ""}`.trim()
      : row.reasons[0] ?? "Đi thẳng một mạch, không bị trả lại.";
    return {
      id: row.request_id, kind, row, outcome, caseId: row.flow === "A" ? row.case_id : null, sessionId: row.session_id, review: row.requires_human_review,
      title: s?.first_question ?? (c?.case_name ? upper(c.case_name.replace(/^Ca \d+:\s*/, "")) : row.flow === "B" ? "Một câu hỏi" : kind === "cut" ? "Hồ sơ nhập sai" : "Hồ sơ không tên"),
    };
  }), [audit.data, cases.data, sessions.data]);
  return { audit, entries };
}
