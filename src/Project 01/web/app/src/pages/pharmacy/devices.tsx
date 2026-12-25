import { useState } from "react";
import type { Product } from "@/api/types";
import { date, vnd } from "@/lib/format";
import { Band, Heading } from "@/ui/band";
import { Num } from "@/ui/num";
import { Slider } from "@/ui/slider";
import { Bars } from "@/viz/bars";

/** Que thử tính theo tiền mỗi que, vì hộp 25 và hộp 50 không so thẳng được. */
export function Devices({ list }: { list: readonly Product[] }) {
  const [week, setWeek] = useState(14);
  const strips = list.filter((p) => p.kind === "strip" && p.price_vnd && p.strips_per_box).map((p) => ({ id: p.id, label: p.name.replace("Que thử đường huyết ", ""), note: `hộp ${p.strips_per_box} que, ${vnd(p.price_vnd ?? 0)}`, value: (p.price_vnd ?? 0) / (p.strips_per_box ?? 1) })).sort((a, b) => a.value - b.value);
  const meters = list.filter((p) => p.kind === "meter" && p.price_vnd).map((p) => ({ id: p.id, label: p.name.replace("Máy đo đường huyết ", "").replace("tự động ", ""), value: p.price_vnd ?? 0 })).sort((a, b) => a.value - b.value);
  const [pick, setPick] = useState<string | null>(null);
  const strip = strips.find((s) => s.id === pick) ?? strips[0];
  const seen = list[0]?.fetched_at;
  if (!strip) return null;
  const month = (week * 52) / 12;
  return (
    <Band tone="coral" fill="paper" id="may-do">
      <div className="wrap">
        <div className="grid items-end gap-x-16 gap-y-8 lg:grid-cols-12">
          <Heading className="lg:col-span-6" title="Tiền que thử mới là tiền lâu dài">Mỗi loại máy chỉ nhận que của nó, nên xem giá que trước khi mua máy.</Heading>
          <div className="lg:col-span-6">
            <p className="text-lg">Đo <Num value={week} className="font-bold" /> lần mỗi tuần bằng {strip.label} thì hết khoảng</p>
            <Num value={Math.round((month * strip.value) / 1000) * 1000} unit="₫ một tháng" className="font-display text-2xl font-bold" unitClassName="text-xl" />
            <Slider label="Số lần đo mỗi tuần" min={2} max={28} value={[week]} valueText={`${week} lần`} onValueChange={([v]) => { if (v) setWeek(v); }} />
          </div>
        </div>
        <div className="mt-14 grid gap-x-16 gap-y-14 lg:grid-cols-12">
          <div className="min-w-0 lg:col-span-7"><h3 className="mb-5 text-xl">Giá mỗi que</h3><Bars label="Giá mỗi que thử" rows={strips} format={vnd} active={strip.id} onPick={setPick} /></div>
          <div className="min-w-0 lg:col-span-5"><h3 className="mb-5 text-xl">Máy đo</h3><ul className="border-t">{meters.map((m) => <li key={m.id} className="flex items-baseline justify-between gap-4 border-b py-3.5"><span className="font-semibold">{m.label}</span><span className="font-display text-lg font-bold tabular-nums">{vnd(m.value)}</span></li>)}</ul>
            {seen ? <p className="mt-4 text-sm text-ink-2">Giá niêm yết ở nhathuoclongchau.com.vn, xem ngày {date(seen)}.</p> : null}</div>
        </div>
      </div>
    </Band>
  );
}
