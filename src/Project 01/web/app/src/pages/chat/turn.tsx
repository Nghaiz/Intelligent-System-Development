import { Copy, RotateCw, Route, Square, ThumbsDown, ThumbsUp, Volume2 } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { lazy, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { sendFeedback } from "@/api/hooks";
import { agentLook } from "@/lib/agents";
import { fixed, num } from "@/lib/format";
import { canSpeak, useSpeech } from "@/lib/speech";
import { cn } from "@/lib/utils";
import { Alert } from "@/ui/alert";
import { Button } from "@/ui/button";
import { RiskBar } from "@/ui/risk-bar";
import { SceneSlot } from "@/ui/scene-slot";
import { Answer, spoken, Writing } from "./answer";
import { send, type Turn, useChat } from "./store";

const AgentNetwork = lazy(() => import("@/three/scenes/AgentNetwork"));

export function TurnView({ t, last }: { t: Turn; last: boolean }) {
  const box = useRef<HTMLElement>(null);
  const [replay, setReplay] = useState(false);
  const running = t.state === "running", late = useLate(running && last, t.startedAt), open = (running && late) || replay;
  // Phần lớn câu tra được trong dữ liệu do mã viết, không gọi mô hình ngôn ngữ
  const straight = t.result?.trace.some((e) => e.agent === "Advisor" && e.kind === "decision" && e.detail.includes("không cần LLM"));
  // Đưa câu hỏi mới lên đầu màn hình, sau đó để yên cho người đọc tự cuộn
  useEffect(() => { if (last && t.state === "running") box.current?.scrollIntoView({ block: "start", behavior: "smooth" }); }, [last, t.id, t.state]);
  const now = t.path.at(-1), Icon = agentLook(now ?? "Supervisor").icon;
  return (
    <article ref={box} className="scroll-mt-(--bar)">
      <div className="bg-soft">
        <div className={cn("wrap grid items-center gap-x-12 transition-[padding] duration-300", open ? "pt-10 lg:grid-cols-12 lg:pt-6" : "py-9")}>
          <div className={open ? "lg:col-span-5" : undefined}>
            <h2 className="max-w-[24ch] text-2xl">{t.q}</h2>
            {running ? (
              <div className="mt-5 flex items-center gap-4" aria-live="polite">
                <span className="grid size-12 shrink-0 place-items-center rounded-full bg-strong text-on-strong"><Icon className="size-6" aria-hidden /></span>
                <p><b className="block font-semibold">{now ? agentLook(now).label : "Bắt đầu"}</b><span className="text-ink-2">{t.note}, <Clock from={t.startedAt} /></span></p>
              </div>
            ) : (
              <div className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-1 text-ink-2">
                <span>{t.result ? `Trả lời trong ${t.result.seconds < 1 ? "chưa tới 1" : num(t.result.seconds)} giây${straight ? ", lấy thẳng từ dữ liệu" : `, qua ${num(new Set(t.path).size)} tác tử`}` : t.state === "stopped" ? "Đã dừng giữa chừng" : "Chưa trả lời được"}</span>
                {t.path.length ? <Button variant="link" className="text-base" aria-expanded={replay} onClick={() => setReplay(!replay)}><Route />{replay ? "Cất đường đi" : "Xem đường đi"}</Button> : null}
              </div>
            )}
          </div>
          <AnimatePresence initial={false}>
            {open ? <motion.div key="net" initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={{ duration: 0.35, ease: [0.77, 0, 0.175, 1] }} className="min-w-0 overflow-hidden lg:col-span-7 lg:bleed-r"><div className="relative h-64 lg:h-80">{replay && !running ? <Replay path={t.path} /> : <Net path={t.path} running={running} />}</div></motion.div> : null}
          </AnimatePresence>
        </div>
      </div>
      <div className="wrap py-12 md:py-14"><Body t={t} last={last} /></div>
    </article>
  );
}

/** Lượt xong trong chớp mắt thì không mở mạng tác tử ra rồi đóng lại ngay. */
function useLate(running: boolean, from: number) {
  const [late, setLate] = useState(false);
  useEffect(() => {
    if (!running) return;
    const t = setTimeout(() => setLate(true), Math.max(0, from + 700 - Date.now()));
    return () => clearTimeout(t);
  }, [running, from]);
  return late;
}

const Net = ({ path, running }: { path: readonly string[]; running: boolean }) => (
  <SceneSlot label="Các tác tử đang trả lời câu này"><AgentNetwork compact flow="B" active={running ? path.at(-1) ?? "Supervisor" : undefined} done={running ? path.slice(0, -1) : [...path, "Kết thúc"]} /></SceneSlot>
);
function Replay({ path }: { path: readonly string[] }) {
  const [at, setAt] = useState(1);
  useEffect(() => { if (at > path.length) return; const t = setTimeout(() => setAt((i) => i + 1), 750); return () => clearTimeout(t); }, [at, path.length]);
  return <Net path={path.slice(0, at)} running={at <= path.length} />;
}
function Clock({ from }: { from: number }) {
  const [now, setNow] = useState(from);
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 100); return () => clearInterval(t); }, []);
  const s = Math.max(0, (now - from) / 1000);
  return <><span className="tabular-nums">{fixed(s)} giây</span>{s > 15 ? <span className="block">Máy chủ đang bận, câu này sẽ lâu hơn thường lệ.</span> : null}</>;
}

function Body({ t, last }: { t: Turn; last: boolean }) {
  const r = t.result;
  if (t.state === "failed") return <div className="max-w-3xl"><Alert severity="warning" title={t.busy ? "Máy chủ đang bận một câu khác" : "Lượt này chưa trả lời được"}>{t.busy ? "Mỗi lúc chỉ trả lời được một câu. Chờ chừng nửa phút rồi hỏi lại." : t.error}</Alert>{last ? <Button className="mt-5" onClick={() => void send(t.q)}><RotateCw />Hỏi lại</Button> : null}</div>;
  const again = last && t.state === "stopped" ? <Button variant="outline" className="mt-6" onClick={() => void send(t.q)}><RotateCw />Hỏi lại câu này</Button> : null;
  if (!r) return <>{t.sentences.length || t.state === "running" ? <Writing sentences={t.sentences} live={t.state === "running"} /> : <p className="text-lg text-ink-2">Dừng trước khi có câu nào.</p>}{again}</>;
  const urgent = r.rules.filter((x) => x.severity === "urgent").slice(0, 2);
  return (
    <>
      {urgent.length ? <div className="mb-8 max-w-[44rem] space-y-1">{urgent.map((u) => <Alert key={u.rule_id} severity="urgent" title={u.message} />)}</div> : null}
      <Answer text={r.answer} citations={r.citations} />
      {r.risk && !r.case_id ? <RiskBar className="mt-10 max-w-[44rem]" label="Khả năng mắc bệnh theo điều bạn kể" prob={r.risk.prob} threshold={r.risk.threshold} votes={r.risk.models} /> : null}
      {last && r.question?.options?.length ? (
        <div className="mt-8" role="group" aria-label={r.question.question_vi ?? "Chọn câu trả lời"}>
          <p className="mb-3 text-xl font-semibold">{r.question.question_vi}</p>
          <div className="flex flex-wrap gap-3">{r.question.options.map((o) => <Button key={o.value} size="lg" variant="secondary" onClick={() => { const f = r.question?.feature; void send(`${r.question?.question_vi ?? ""} ${o.label}`.trim(), { profile: f ? { ...r.profile, [f]: o.value } : r.profile }); }}>{o.label}</Button>)}</div>
        </div>
      ) : null}
      <Actions text={r.answer} />
    </>
  );
}

function Actions({ text }: { text: string }) {
  const { speaking, toggle } = useSpeech();
  const session = useChat().session;
  const [rated, setRated] = useState<1 | -1 | null>(null);
  const rate = async (v: 1 | -1) => { setRated(v); try { await sendFeedback(session, v); toast.success("Đã ghi nhận"); } catch { setRated(null); toast.error("Chưa gửi được đánh giá, thử lại sau."); } };
  const copy = async () => { try { await navigator.clipboard.writeText(spoken(text)); toast.success("Đã chép câu trả lời"); } catch { toast.error("Trình duyệt không cho chép."); } };
  return (
    <div className="mt-8 -ml-3 flex flex-wrap items-center gap-1">
      {canSpeak() ? <Button variant="ghost" onClick={() => toggle(spoken(text))}>{speaking ? <Square /> : <Volume2 />}{speaking ? "Dừng đọc" : "Đọc to"}</Button> : null}
      <Button variant="ghost" onClick={() => void copy()}><Copy />Chép</Button>
      <Button variant={rated === 1 ? "secondary" : "ghost"} size="icon" aria-label="Có ích" aria-pressed={rated === 1} onClick={() => void rate(1)}><ThumbsUp /></Button>
      <Button variant={rated === -1 ? "secondary" : "ghost"} size="icon" aria-label="Chưa ổn" aria-pressed={rated === -1} onClick={() => void rate(-1)}><ThumbsDown /></Button>
    </div>
  );
}
