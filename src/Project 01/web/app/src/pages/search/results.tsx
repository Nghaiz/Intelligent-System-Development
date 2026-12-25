import { ExternalLink, Quote, Share2, Type, type LucideIcon } from "lucide-react";
import { motion } from "motion/react";
import { useState } from "react";
import type { z } from "zod";
import type { searchSchema } from "@/api/types";
import { SPRING } from "@/lib/tone";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/ui/tooltip";
import { Excerpt } from "./excerpt";
import { sourceName, sourceTone } from "./library";

export type Hit = z.infer<typeof searchSchema>["results"][number];
const WAYS: Record<string, { icon: LucideIcon; label: string }> = {
  bm25: { icon: Type, label: "Khớp từ" }, dense: { icon: Quote, label: "Khớp nghĩa" }, graph: { icon: Share2, label: "Theo đồ thị" },
};

/** Đoạn trích là chính; số trùng với chấm đang nổi trên hình. */
export function Results({ hits, q }: { hits: readonly Hit[]; q: string }) {
  return <ol>{hits.map((h, i) => <motion.li key={h.chunk_id} layout="position" transition={SPRING} initial={{ opacity: 0 }} animate={{ opacity: 1 }}><One hit={h} q={q} order={i + 1} /></motion.li>)}</ol>;
}

function One({ hit: h, q, order }: { hit: Hit; q: string; order: number }) {
  const [full, setFull] = useState(false);
  return (
    <article data-tone={sourceTone(h.source)} className="grid grid-cols-1 gap-x-12 gap-y-4 border-b py-9 lg:grid-cols-12">
      <div className="flex items-start gap-4 lg:col-span-3">
        <span aria-hidden className="grid size-11 shrink-0 place-items-center rounded-full bg-strong font-display text-lg font-bold text-on-strong">{order}</span>
        <div><p className="font-semibold">{sourceName(h.source)}</p><p className="text-sm text-ink-2">{h.lang === "vi" ? "Tiếng Việt" : "Tiếng Anh"}{h.page ? `, trang ${h.page}` : ""}</p></div>
      </div>
      <div className="min-w-0 lg:col-span-7">
        <blockquote className="text-lg"><Excerpt text={h.text} q={q} full={full} /></blockquote>
        <p className="mt-4 text-ink-2">{h.title}</p>
        <p className="mt-3 flex flex-wrap gap-x-6 gap-y-2 font-semibold text-deep">
          <button type="button" aria-expanded={full} onClick={() => setFull(!full)} className="underline decoration-deep/35 decoration-2 underline-offset-[6px] hover:decoration-deep">{full ? "Thu gọn" : "Đọc cả đoạn"}</button>
          {h.url?.startsWith("http") ? <a href={h.url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 underline decoration-deep/35 decoration-2 underline-offset-[6px] hover:decoration-deep">Mở trang gốc<ExternalLink aria-hidden className="size-4" /></a> : null}
        </p>
      </div>
      <ul className="flex gap-2 lg:col-span-2 lg:justify-end" aria-label="Cách tìm ra đoạn này">
        {Object.entries(WAYS).map(([id, w]) => {
          const on = h.retrievers.includes(id);
          return (
            <li key={id}><Tooltip><TooltipTrigger className={on ? "grid size-11 place-items-center rounded-full bg-soft text-deep" : "grid size-11 place-items-center rounded-full text-ink-2 opacity-45"} aria-label={`${w.label}: ${on ? "có" : "không"}`}><w.icon aria-hidden className="size-5" /></TooltipTrigger><TooltipContent>{on ? w.label : `${w.label}: không thấy đoạn này`}</TooltipContent></Tooltip></li>
          );
        })}
      </ul>
    </article>
  );
}
