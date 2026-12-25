import type { ReactNode } from "react";
import { relationName } from "@/pages/graph/relation";
import type { Analysis } from "@/api/types";
import { AgentSteps } from "@/ui/agent-steps";
import { Band, Heading } from "@/ui/band";
import { PathLine } from "@/ui/path-line";
import type { Session } from "@/ui/session";
import { Loading } from "@/ui/states";
import type { AgentStep } from "@/ui/step-text";

/** "(Metformin)-[:CAUTION_IN]->(eGFR 30 đến < 45)" → hai đầu và quan hệ */
function parsePath(path: string | null | undefined) {
  const m = path?.match(/^\((.+?)\)-\[:(\w+)\]->\((.+)\)$/);
  return m?.[1] && m[2] && m[3] ? { from: m[1], rel: relationName(m[2]), to: m[3] } : null;
}

type Props = { steps: readonly AgentStep[]; at: number; onSeek: (i: number) => void; analysis?: Analysis; session?: Session; picker: ReactNode };

/** Cả ca viết thành lời; bên phải là chỗ bị trả lại, hoặc câu trả lời cuối của lượt hỏi. */
export function Transcript({ steps, at, onSeek, analysis, session, picker }: Props) {
  const rounds = analysis?.plan?.revisions ?? [];
  const answer = session?.messages.findLast((m) => m.role === "assistant")?.content;
  return (
    <Band under="clear" data-shot="agents-flow">
      <div className="wrap grid grid-cols-1 gap-x-16 gap-y-12 lg:grid-cols-12">
        <div className="lg:col-span-6">
          <Heading title="Lời của từng tác tử">Bấm vào một dòng, mạng phía trên nhảy tới đúng bước đó.</Heading>
          <div className="mt-6 max-w-[30rem]">{picker}</div>
          {steps.length ? <AgentSteps className="mt-10" label="Các bước của ca đang chọn" steps={steps} at={at < 0 || at >= steps.length ? undefined : at} onPick={onSeek} /> : <Loading label="Đang lấy ca từ nhật ký" />}
        </div>
        <div className="lg:col-span-6">
          <div className="lg:sticky lg:top-[calc(var(--bar)+3rem)]">
            {rounds.map((r) => (
              <div key={r.round} data-tone="coral">
                <h2 className="text-2xl">Vì sao phương án bị trả lại</h2>
                {r.violations.map((v) => {
                  const p = parsePath(v.path);
                  return (
                    <div key={v.id} className="mt-5">
                      <p className="text-lg">{v.message}</p>
                      {v.source ? <p className="mt-1 text-sm text-ink-2">{v.source}</p> : null}
                      {p ? <PathLine className="mt-8" links={[p.rel]} nodes={[{ id: "a", name: p.from, kind: "thuốc", tone: "mint" }, { id: "b", name: p.to, kind: "tình trạng", tone: "coral" }]} /> : null}
                    </div>
                  );
                })}
                <h3 className="mt-10 text-xl">Phương án sửa thành</h3>
                {r.changes.map((c) => <p key={c} className="mt-2 text-lg">{c}.</p>)}
              </div>
            ))}
            {!rounds.length && analysis ? <><h2 className="text-2xl">Ca này không bị trả lại</h2><p className="mt-4 text-lg text-ink-2">Soát luật đối chiếu phương án với hồ sơ và không thấy điều gì phạm luật.</p></> : null}
            {answer ? <div data-tone="rose"><h2 className="text-2xl">Câu trả lời cuối</h2><p className="mt-5 max-w-[34rem] text-lg whitespace-pre-line">{answer}</p></div> : null}
          </div>
        </div>
      </div>
    </Band>
  );
}
