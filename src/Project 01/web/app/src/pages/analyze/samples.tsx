import { useDemoCases } from "@/api/hooks";
import type { DemoCase } from "@/api/types";
import { dateTime } from "@/lib/format";
import { cap } from "@/pages/report/facts";
import { seenCases } from "@/pages/report/last-case";
import { AppLink } from "@/shell/link";
import { Band, Heading } from "@/ui/band";
import { Load } from "@/ui/states";

const row = "group block w-full border-b py-5 text-left transition-colors hover:text-deep";

export function Samples({ onPick }: { onPick: (c: DemoCase) => void }) {
  const query = useDemoCases();
  const { list } = seenCases.use();
  return (
    <Band under="clear">
      <div className="wrap grid gap-x-16 gap-y-16 lg:grid-cols-12">
        <div className="lg:col-span-7">
          <Heading title="Chưa có số liệu? Mượn một ca mẫu" />
          <Load query={query} label="Đang lấy ca mẫu">{(cases) => (
            <div className="mt-8 border-t">{cases.map((c) => (
              <button key={c.id} type="button" className={row} onClick={() => onPick(c)}>
                <span className="block font-display text-xl font-bold tracking-tight">{cap(c.title.replace(/^Ca \d+:\s*/, ""))}</span>
                <span className="mt-1 block text-ink-2">{c.subtitle}</span>
              </button>
            ))}</div>
          )}</Load>
        </div>
        {list.length ? (
          <div className="lg:col-span-5">
            <h2 className="text-xl">Đã khám trên máy này</h2>
            <ul className="mt-6 border-t">{list.slice(0, 5).map((c) => (
              <li key={c.id}><AppLink to={`/analyze?case=${c.id}`} className={row}><span className="flex justify-between gap-4 font-semibold">{c.line || "Ca chưa có tên"}<span className="shrink-0 font-normal text-ink-2">{dateTime(c.at)}</span></span><span className="mt-0.5 block text-ink-2">{c.label}</span></AppLink></li>
            ))}</ul>
          </div>
        ) : null}
      </div>
    </Band>
  );
}
