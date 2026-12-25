import { useCallback, useEffect, useRef, useState } from "react";
import { useSearchParams } from "react-router";
import { useCase, useDemoCases } from "@/api/hooks";
import { analyzeStream } from "@/api/stream";
import type { AgentMessage, Analysis, Profile } from "@/api/types";
import { lastProfile } from "@/lib/last-profile";
import { rememberCase } from "@/pages/report/last-case";
import { Report } from "@/pages/report/report";
import { Band } from "@/ui/band";
import { Button } from "@/ui/button";
import { Failed, Loading } from "@/ui/states";
import { ProfileForm, type Draft } from "./form";
import { Running } from "./run";
import { Samples } from "./samples";

const BLANK: Profile = { height_cm: 160, weight_kg: 56 };
const toB64 = (f: File) => new Promise<string>((ok, no) => { const r = new FileReader(); r.onload = () => ok(String(r.result)); r.onerror = () => no(r.error); r.readAsDataURL(f); });
const toTop = () => scrollTo({ top: 0, behavior: "instant" });
const Wait = ({ children }: { children: React.ReactNode }) => <Band fill="soft" className="grid min-h-[70dvh] place-items-center"><div className="text-center">{children}</div></Band>;
type Job = { messages: AgentMessage[]; result: Analysis | null };

export default function Analyze() {
  const [query, setQuery] = useSearchParams();
  const wanted = query.get("case"), sample = wanted && /^ca\d$/.test(wanted) ? wanted : null;
  const demos = useDemoCases();
  const [draft, setDraft] = useState<Draft>(() => ({ profile: lastProfile.get()?.profile ?? BLANK, image: null }));
  const [job, setJob] = useState<Job | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [problems, setProblems] = useState<string[]>([]);
  const [fresh, setFresh] = useState<Analysis | null>(null);
  const abort = useRef<AbortController | null>(null);
  const stored = useCase(wanted && !sample && fresh?.case_id !== wanted ? wanted : null);
  const report = wanted && fresh?.case_id === wanted ? fresh : wanted && !sample ? stored.data : undefined;

  const run = useCallback(async (profile: Profile, image: File | null = null) => {
    abort.current?.abort();
    const mine = new AbortController();
    abort.current = mine;
    setError(null); setProblems([]); setJob({ messages: [], result: null });
    toTop();
    try {
      const image_b64 = image ? await toB64(image) : null;
      const result = await analyzeStream({ profile, image_b64 }, (m) => setJob((j) => (j && !mine.signal.aborted ? { ...j, messages: [...j.messages, m] } : j)), mine.signal);
      if (result.status === "invalid") { setJob(null); setProblems(result.validation.errors.map((e) => e.message)); return; }
      setJob((j) => (j ? { ...j, result } : j));
    } catch (e) { if (!mine.signal.aborted) { setJob(null); setError(e); } }
  }, []);
  useEffect(() => () => abort.current?.abort(), []);

  // Mở bằng /analyze?case=ca2: nạp ca mẫu rồi chạy luôn. Hẹn một nhịp để StrictMode không gọi hai lần
  const demo = sample ? demos.data?.find((d) => d.id === sample) : undefined;
  useEffect(() => {
    if (!demo) return;
    const t = setTimeout(() => { setDraft({ profile: demo.profile, image: null }); void run(demo.profile); }, 30);
    return () => clearTimeout(t);
  }, [demo, run]);
  useEffect(() => { if (report) rememberCase(report); }, [report]);

  const finish = () => {
    const r = job?.result;
    if (!r) return;
    setFresh(r); setJob(null); setQuery({ case: r.case_id }, { replace: !!sample }); toTop();
  };
  const toForm = () => { abort.current?.abort(); setJob(null); setError(null); setQuery({}, { replace: !!sample }); toTop(); };

  if (job) return <Running messages={job.messages} ready={!!job.result} latency={job.result?.audit.latency_ms} onDone={finish} onCancel={toForm} />;
  if (error) return <Wait><Failed error={error} onRetry={() => void run(draft.profile, draft.image)} /><Button variant="link" onClick={toForm}>Quay lại hồ sơ</Button></Wait>;
  if (sample) return <Wait>{demos.isError ? <Failed error={demos.error} onRetry={() => void demos.refetch()} /> : <Loading label="Đang lấy ca mẫu" />}</Wait>;
  if (report) return <Report key={report.case_id} r={report} onEdit={() => { setDraft({ profile: report.profile, image: null }); toForm(); }} />;
  if (wanted) return <Wait>{stored.isError ? <><Failed error={stored.error} onRetry={() => void stored.refetch()} /><Button variant="link" onClick={toForm}>Khám hồ sơ mới</Button></> : <Loading label="Đang mở kết quả" />}</Wait>;
  return (
    <>
      <ProfileForm draft={draft} onChange={setDraft} onRun={(p) => void run(p, draft.image)} problems={problems} />
      <Samples onPick={(c) => { setDraft({ profile: c.profile, image: null }); void run(c.profile); }} />
    </>
  );
}
