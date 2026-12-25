import { FileHeart, MessageCirclePlus, X } from "lucide-react";
import { useEffect, useState } from "react";
import { useSearchParams } from "react-router";
import { useCase } from "@/api/hooks";
import { detachCase, seenCases } from "@/pages/report/last-case";
import { AppLink } from "@/shell/link";
import { Button } from "@/ui/button";
import { askAbout, askNext } from "./ask";
import { Composer } from "./composer";
import { restart, send, stop, useChat } from "./store";
import { TurnView } from "./turn";
import { Welcome } from "./welcome";

export default function Chat() {
  const [query, setQuery] = useSearchParams();
  const { turns } = useChat();
  const asked = query.get("q")?.trim() ?? "", now = !!asked && query.get("gui") === "1";
  const [text, setText] = useState(now ? "" : asked);
  const seen = seenCases.use(), open = seen.list.find((c) => c.id === seen.open);
  const ca = useCase(open?.id).data;
  const last = turns.at(-1), busy = last?.state === "running";
  const ask = (q: string) => { setText(""); void send(q, { caseId: open?.id }); };
  // /chat?q=...&gui=1 thì gửi luôn, rồi bỏ tham số để tải lại trang không gửi lần nữa
  useEffect(() => {
    if (!now) return;
    if (busy) setText(asked); else void send(asked, { caseId: open?.id });
    setQuery({}, { replace: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [now]);
  const composer = (placeholder: string) => <Composer value={text} onChange={setText} onSend={ask} busy={busy} onStop={stop} placeholder={placeholder} autoFocus={!!query.get("q")} />;
  const about = open ? (
    <p className="mt-3 flex items-center gap-2 text-ink-2"><FileHeart className="size-5 shrink-0 text-deep" aria-hidden /><span className="min-w-0 truncate">Hỏi về ca <AppLink to={`/analyze?case=${open.id}`} className="font-semibold text-deep underline underline-offset-4">{open.line}</AppLink></span>
      <Button variant="ghost" size="icon-xs" aria-label="Bỏ gắn ca, hỏi chung" title="Bỏ gắn ca" onClick={detachCase}><X /></Button></p>
  ) : <p className="mt-3 text-ink-2"><AppLink to="/analyze" className="font-semibold text-deep underline underline-offset-4">Khám hồ sơ</AppLink> trước thì câu trả lời sát với bạn hơn.</p>;

  if (!last) return <Welcome composer={composer("Ăn phở có tăng đường không?")} about={about} list={askAbout(ca)} onAsk={ask} />;
  const next = last.state === "done" && !last.result?.question?.options?.length ? askNext(last.q, turns.map((t) => t.q)) : [];
  return (
    <div data-shot="chat" className="flex min-h-[calc(100dvh-var(--bar))] flex-col">
      <h1 className="sr-only">Hỏi đáp</h1>
      <div className="flex-1">{turns.map((t) => <TurnView key={t.id} t={t} last={t === last} />)}</div>
      <div className="no-print sticky bottom-16 z-30 border-t bg-paper lg:bottom-0">
        <div className="wrap py-4">
          {next.length ? <div className="mb-3 flex gap-2 overflow-x-auto [scrollbar-width:none]">{next.map((q) => <Button key={q} variant="secondary" size="sm" onClick={() => ask(q)}>{q}</Button>)}</div> : null}
          <div className="flex items-end gap-3">
            <div className="min-w-0 flex-1">{composer("Hỏi tiếp")}</div>
            <Button variant="outline" size="icon-lg" aria-label="Cuộc trò chuyện mới" title="Cuộc trò chuyện mới" onClick={() => { restart(); setText(""); scrollTo({ top: 0 }); }} className="size-16 rounded-lg"><MessageCirclePlus /></Button>
          </div>
          <div className="max-sm:hidden">{open ? about : null}</div>
        </div>
      </div>
    </div>
  );
}
