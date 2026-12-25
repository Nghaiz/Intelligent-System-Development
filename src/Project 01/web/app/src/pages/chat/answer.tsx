import { ExternalLink } from "lucide-react";
import { motion } from "motion/react";
import { Fragment, type ReactNode } from "react";
import type { Citation } from "@/api/types";
import { SourceDot } from "@/ui/sources";

type Block = { kind: "p" | "ul" | "ol"; lines: string[] };
const BULLET = /^[-*•]\s+/, NUMBER = /^\d+[.)]\s+/;

export function blocksOf(text: string): Block[] {
  const out: Block[] = [];
  for (const raw of text.split(/\n+/)) {
    const line = raw.trim().replace(/^#+\s*/, "");
    if (!line) continue;
    const kind = BULLET.test(line) ? "ul" : NUMBER.test(line) ? "ol" : "p", clean = line.replace(BULLET, "").replace(NUMBER, ""), last = out.at(-1);
    if (kind !== "p" && last?.kind === kind) last.lines.push(clean); else out.push({ kind, lines: [clean] });
  }
  return out;
}
const cited = (s: string) => [...s.matchAll(/\[(\d{1,2})\]/g)].map((m) => Number(m[1]));
export const spoken = (s: string) => s.replace(/\s*\[\d{1,2}\]/g, "").replace(/\*\*/g, "");

/** Chữ đậm và số nguồn trong một dòng. */
function Line({ text, sources }: { text: string; sources: readonly Citation[] }): ReactNode {
  return text.replace(/\s+(\[\d{1,2}\])/g, "$1").split(/(\*\*.+?\*\*|\[\d{1,2}\])/).map((part, i) => {
    const n = /^\[(\d+)\]$/.exec(part)?.[1], hit = n ? sources.find((c) => c.n === Number(n)) : undefined;
    if (n) return hit ? <SourceDot key={i} sources={[hit]} label={`Nguồn ${n}`} /> : null;
    return part.startsWith("**") ? <strong key={i} className="font-semibold">{part.slice(2, -2)}</strong> : <Fragment key={i}>{part}</Fragment>;
  });
}

const quote = (t: string) => { const s = t.trim(); return /[.!?…)]$/.test(s) ? s : `${s.slice(0, Math.max(s.lastIndexOf(" "), 40))}...`; };

/** Câu trả lời đã xong: mỗi đoạn có nguồn của nó ở lề phải, ngang đúng dòng; nguồn đã hiện thì không lặp lại. */
export function Answer({ text, citations }: { text: string; citations: readonly Citation[] }) {
  const seen = new Set<number>();
  return (
    <div className="space-y-6">
      {blocksOf(text).map((b, i) => {
        const fresh = [...new Set(b.lines.flatMap(cited))].filter((n) => !seen.has(n)).flatMap((n) => { const c = citations.find((x) => x.n === n); return c ? [c] : []; });
        fresh.forEach((c) => seen.add(c.n));
        const List = b.kind === "ol" ? "ol" : "ul";
        return (
          <div key={i} className="grid gap-x-16 xl:grid-cols-[minmax(0,44rem)_minmax(0,1fr)]">
            {b.kind === "p" ? <p className="text-lg leading-[1.65]!"><Line text={b.lines[0] ?? ""} sources={citations} /></p>
              : <List className="space-y-3">{b.lines.map((l, j) => <li key={j} className="flex gap-4 text-lg leading-[1.6]!"><span aria-hidden className={b.kind === "ol" ? "w-6 shrink-0 font-display font-bold text-deep" : "mt-3 size-2.5 shrink-0 rounded-full bg-strong"}>{b.kind === "ol" ? j + 1 : null}</span><span><Line text={l} sources={citations} /></span></li>)}</List>}
            {fresh.length ? (
              <aside aria-label="Nguồn của đoạn bên" className="space-y-5 max-xl:hidden">{fresh.map((c) => (
                <motion.div key={c.n} initial={{ opacity: 0, x: 12 }} animate={{ opacity: 1, x: 0 }} transition={{ duration: 0.3, delay: 0.08 * c.n, ease: [0.23, 1, 0.32, 1] }} className="flex gap-3 text-sm">
                  <span className="grid size-7 shrink-0 place-items-center rounded-full bg-strong font-semibold text-on-strong">{c.n}</span>
                  <div className="min-w-0"><p className="font-semibold">{c.url ? <a href={c.url} target="_blank" rel="noreferrer" className="underline decoration-deep/40 decoration-2 underline-offset-4 hover:decoration-deep">{c.title}<ExternalLink aria-label="mở trang ngoài" className="ml-1 inline size-3.5" /></a> : c.title}</p>{c.quote ? <p className="mt-1 line-clamp-3 text-ink-2">{quote(c.quote)}</p> : null}</div>
                </motion.div>
              ))}</aside>
            ) : null}
          </div>
        );
      })}
    </div>
  );
}

/** Câu trả lời đang viết: từng câu hiện ra khi máy chủ gửi tới. */
export function Writing({ sentences, live }: { sentences: readonly string[]; live: boolean }) {
  return (
    <p className="max-w-[44rem] text-lg leading-[1.65]!" aria-live="polite">
      {sentences.map((s, i) => <motion.span key={i} initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.35 }}>{spoken(s).replace(BULLET, "")} </motion.span>)}
      {live ? <span aria-hidden className="ml-1 inline-flex gap-1.5 align-middle">{[0, 1, 2].map((i) => <span key={i} className="size-2.5 animate-bounce rounded-full bg-strong" style={{ animationDelay: `${i * 120}ms` }} />)}</span> : null}
    </p>
  );
}
