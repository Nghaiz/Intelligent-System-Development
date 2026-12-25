import { useMemo } from "react";
import { useAudit, useCase, useCases } from "@/api/hooks";
import { useSession, useSessions, stepsOfSession } from "@/ui/session";
import { stepsOf } from "@/ui/step-text";

export type Flow = "A" | "B";
export type Run = { id: string; label: string };

/** Những ca có thể phát lại: mỗi hồ sơ hoặc câu hỏi một lần, ca có bước bị trả lại đứng trước. */
export function useRuns(flow: Flow) {
  const cases = useCases(100), audit = useAudit(200), sessions = useSessions();
  return useMemo((): Run[] => {
    const back = (r: { agents: { agent: string; status: string }[] }) => r.agents.filter((a) => a.status === "veto").length * 10 + r.agents.length;
    const rows = (audit.data ?? []).filter((r) => r.flow === flow).sort((a, b) => back(b) - back(a));
    const seen = new Set<string>();
    return rows.flatMap((r): Run[] => {
      const label = flow === "A" ? cases.data?.find((c) => c.case_id === r.case_id && c.status === "ok")?.case_name : sessions.data?.find((s) => s.id === r.session_id)?.first_question;
      const id = flow === "A" ? r.case_id : r.session_id;
      const name = label?.replace(/^Ca \d+:\s*/, "");
      if (!name || !id || seen.has(name) || r.agents.some((a) => a.status === "error")) return [];
      seen.add(name);
      return [{ id, label: name.charAt(0).toUpperCase() + name.slice(1) }];
    });
  }, [flow, cases.data, audit.data, sessions.data]);
}

export function useRun(flow: Flow, id: string | undefined) {
  const a = useCase(flow === "A" ? id : null), b = useSession(flow === "B" ? id : null);
  const steps = useMemo(() => (flow === "A" ? (a.data ? stepsOf(a.data) : []) : b.data ? stepsOfSession(b.data) : []), [flow, a.data, b.data]);
  return { steps, analysis: flow === "A" ? a.data : undefined, session: flow === "B" ? b.data : undefined, error: flow === "A" ? a.error : b.error, loading: flow === "A" ? a.isLoading : b.isLoading };
}
