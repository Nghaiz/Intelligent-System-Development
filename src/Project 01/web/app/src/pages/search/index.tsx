import { Search as SearchIcon } from "lucide-react";
import { useMemo, useState, type FormEvent } from "react";
import { useSearchParams } from "react-router";
import { useSearch } from "@/api/hooks";
import { num } from "@/lib/format";
import { Band } from "@/ui/band";
import { Button } from "@/ui/button";
import { Input } from "@/ui/input";
import { PageHero } from "@/ui/page-hero";
import { Empty, Load } from "@/ui/states";
import { DotField } from "@/viz/dot-field";
import { useWidth } from "@/viz/use-width";
import { Compare } from "./compare";
import { clustersOf, homeOf, useLibrary } from "./library";
import { Results } from "./results";

const TRY = ["HbA1c bao nhiêu là đái tháo đường", "metformin khi suy thận", "xử trí hạ đường huyết", "chăm sóc bàn chân"];
const PER = 50;

export default function Search() {
  const [params, setParams] = useSearchParams();
  const q = params.get("q")?.trim() ?? "";
  const [text, setText] = useState(q);
  const library = useLibrary();
  const found = useSearch(q, "hybrid_rerank", 8);
  const fresh = found.data?.q === q ? found.data : undefined;
  const [ref, w] = useWidth(800);
  const clusters = useMemo(() => (library.data ? clustersOf(library.data.by_source, w < 560) : []), [library.data, w]);
  const hits = useMemo(() => (q && fresh ? fresh.results.map((r) => ({ cluster: homeOf(r.source), key: r.chunk_id })) : []), [q, fresh]);
  const go = (v: string) => { const next = v.trim(); setText(next); setParams(next ? { q: next } : {}, { preventScrollReset: true }); };
  const send = (e: FormEvent) => { e.preventDefault(); go(text); };

  return (
    <>
      <PageHero title="Tìm trong tài liệu" shot="search" figureClassName="h-[37rem] sm:h-[38rem] lg:h-[41rem]"
        lead={library.data ? `${num(library.data.chunks, 0)} đoạn từ ${num(library.data.docs, 0)} tài liệu. Mỗi chấm là ${PER} đoạn.` : "Hỏi bằng tiếng Việt vẫn ra tài liệu tiếng Anh."}
        figure={<div ref={ref} className="absolute inset-0">{library.data ? <DotField clusters={clusters} per={PER} hits={hits} busy={!!q && !fresh && !found.isError} format={(n) => `${num(n, 0)} đoạn`} label={`Kho tài liệu theo nguồn${hits.length ? `, ${hits.length} đoạn trúng đang nổi lên` : ""}`} /> : null}</div>}>
        <form onSubmit={send} role="search" className="relative">
          <Input value={text} onChange={(e) => setText(e.target.value)} aria-label="Tìm trong tài liệu" placeholder="Ngưỡng HbA1c" enterKeyHint="search" maxLength={400} className="h-16 border-transparent pr-20 text-lg" />
          <Button type="submit" size="icon" aria-label="Tìm" className="absolute top-2 right-2 size-12"><SearchIcon /></Button>
        </form>
        <ul className="mt-4 flex flex-col items-start gap-1.5">
          {TRY.map((t) => <li key={t}><Button variant="link" className="text-left whitespace-normal" onClick={() => go(t)}>{t}</Button></li>)}
        </ul>
      </PageHero>
      {q ? (
        <Band under="clear">
          <div className="wrap" aria-live="polite">
            <Load query={found} label="Đang tìm. Lần đầu có thể mất khoảng mười giây" isEmpty={(d) => d.results.length === 0} empty={<Empty title="Không có đoạn nào khớp">Thử ít từ hơn, hoặc dùng tên thuốc và tên xét nghiệm.</Empty>}>
              {(d) => <><h2 className="text-2xl">{d.results.length} đoạn sát nhất với “{d.q}”</h2><Results hits={d.results} q={d.q} /></>}
            </Load>
          </div>
        </Band>
      ) : <Band under="clear"><div className="wrap"><p className="max-w-[44ch] font-display text-xl font-bold tracking-tight">Gõ một câu hỏi, các đoạn trúng sẽ nổi lên từ kho.</p></div></Band>}
      {q ? <Compare key={q} q={q} /> : null}
    </>
  );
}
