import { Fragment } from "react";
import { fold } from "@/lib/format";

const PLAIN = new Set("la bao nhieu co khong nen thi va cua cho khi cac nhung duoc mot nao gi the ra sao voi trong toi bi an".split(" "));
const words = (q: string) => [...new Set(q.toLowerCase().split(/[^\p{L}\p{N}]+/u).filter((w) => w.length > 1 && !PLAIN.has(fold(w))))];

/** Đoạn trích cắt quanh chỗ khớp đầu tiên, tô các từ đã tìm (gõ không dấu vẫn khớp chữ có dấu). */
export function Excerpt({ text, q, full }: { text: string; q: string; full: boolean }) {
  const want = words(q);
  const parts = text.split(/([\p{L}\p{N}]+)/u);
  const hit = (p: string) => want.some((w) => w === p.toLowerCase() || w === fold(p));
  const first = Math.max(0, parts.findIndex(hit));
  const from = full ? 0 : Math.max(0, first - 24), to = full ? parts.length : from + 130;
  return (
    <>
      {from > 0 ? "… " : ""}
      {parts.slice(from, to).map((p, i) => (hit(p) ? <mark key={i} className="rounded-[3px] py-0.5">{p}</mark> : <Fragment key={i}>{p}</Fragment>))}
      {to < parts.length ? "…" : ""}
    </>
  );
}
