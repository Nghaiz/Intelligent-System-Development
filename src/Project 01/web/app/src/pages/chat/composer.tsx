import { Send, Square } from "lucide-react";
import { useLayoutEffect, useRef } from "react";
import { cn } from "@/lib/utils";
import { Button } from "@/ui/button";

type Props = { value: string; onChange: (v: string) => void; onSend: (q: string) => void; busy: boolean; onStop: () => void; placeholder: string; autoFocus?: boolean; className?: string };

/** Ô hỏi: Enter gửi, Shift và Enter xuống dòng, cao dần theo chữ. Lúc đang trả lời nút gửi thành nút dừng. */
export function Composer({ value, onChange, onSend, busy, onStop, placeholder, autoFocus, className }: Props) {
  const box = useRef<HTMLTextAreaElement>(null);
  useLayoutEffect(() => { const el = box.current; if (!el) return; el.style.height = "auto"; el.style.height = `${Math.min(el.scrollHeight + 3, 200)}px`; }, [value]);
  const go = () => { const q = value.trim(); if (q && !busy) onSend(q); };
  return (
    <form onSubmit={(e) => { e.preventDefault(); go(); }} className={cn("relative", className)}>
      <textarea ref={box} rows={1} value={value} maxLength={2000} autoFocus={autoFocus} enterKeyHint="send" aria-label="Câu hỏi của bạn" placeholder={placeholder} onChange={(e) => onChange(e.target.value)}
        onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); go(); } }}
        className="block min-h-16 w-full resize-none rounded-lg border-[1.5px] border-field bg-paper py-4.5 pr-18 pl-5 text-lg leading-snug text-ink transition-colors placeholder:text-ink-2 hover:border-deep focus-visible:border-deep focus-visible:outline-offset-0" />
      {busy ? <Button type="button" size="icon" aria-label="Dừng trả lời" onClick={onStop} className="absolute right-2.5 bottom-2.5"><Square className="fill-current" /></Button>
        : <Button type="submit" size="icon" aria-label="Gửi câu hỏi" disabled={!value.trim()} className="absolute right-2.5 bottom-2.5"><Send /></Button>}
    </form>
  );
}
