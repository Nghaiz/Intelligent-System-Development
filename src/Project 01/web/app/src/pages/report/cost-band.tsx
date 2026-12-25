import { TrendingDown } from "lucide-react";
import type { Analysis, Product } from "@/api/types";
import { num, vnd } from "@/lib/format";
import type { Tone } from "@/lib/tone";
import { Band, Heading } from "@/ui/band";
import { Button } from "@/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/ui/select";
import { SumBar, type Part } from "@/ui/sum-bar";
import { SourceDot } from "@/ui/sources";
import { monthly, shortName, stripMonthly, type Basket } from "./cost";

const TONES: Tone[] = ["mint", "sky", "violet", "leaf"];
type Choice = { key: string; label: string; tone: Tone; value: string | null; options: { p: Product; vnd: number }[]; set: (id: string) => Basket };

export function Cost({ r, basket, onBasket }: { r: Analysis; basket: Basket; onBasket: (b: Basket) => void }) {
  const cost = r.pharmacy?.cost;
  if (!cost) return null;
  const priced = (list: Product[], f: (p: Product) => number | null) => list.flatMap((p) => { const v = f(p); return v ? [{ p, vnd: v }] : []; }).sort((a, b) => a.vnd - b.vnd);
  const rows: Choice[] = [
    ...cost.items.map((i, n): Choice => ({ key: i.drug_id, label: r.plan?.items.find((x) => x.drug_id === i.drug_id)?.name ?? i.product, tone: TONES[n % TONES.length] ?? "mint", value: basket.drugs[i.drug_id] ?? null, options: priced(r.pharmacy?.products.filter((p) => p.drug_id === i.drug_id) ?? [], (p) => monthly(r, p)?.vnd ?? null), set: (id) => ({ ...basket, drugs: { ...basket.drugs, [i.drug_id]: id } }) })),
    { key: "strip", label: "Que thử", tone: "coral" as const, value: basket.strip, options: priced(r.pharmacy?.devices.filter((d) => d.kind === "strip") ?? [], (p) => stripMonthly(r, p)), set: (id: string) => ({ ...basket, strip: id }) },
  ].filter((c) => c.options.length);
  const parts: Part[] = rows.map((c) => ({ id: c.key, label: c.label, tone: c.tone, value: c.options.find((o) => o.p.id === c.value)?.vnd ?? 0 }));
  const total = parts.reduce((s, p) => s + p.value, 0), least = rows.reduce((s, c) => s + (c.options[0]?.vnd ?? 0), 0);
  const cheapest = rows.reduce<Basket>((b, c) => { const id = c.options[0]?.p.id; if (!id) return b; return c.key === "strip" ? { ...b, strip: id } : { ...b, drugs: { ...b.drugs, [c.key]: id } }; }, basket);
  const meter = r.pharmacy?.devices.find((d) => d.id === basket.meter);
  return (
    <Band id="chi-phi" tone="sky" fill="soft" data-shot="case-cost">
      <div className="wrap grid gap-x-16 gap-y-12 lg:grid-cols-12">
        <div className="lg:col-span-7">
          <Heading title="Một tháng tốn bao nhiêu" />
          <SumBar className="mt-8" label="Đang chọn" unit="₫" parts={parts} />
          <div className="mt-8 flex flex-wrap items-center gap-x-6 gap-y-3">
            <Button size="lg" disabled={total <= least} onClick={() => onBasket(cheapest)}><TrendingDown />Chọn loại rẻ nhất</Button>
            <p className="text-lg" aria-live="polite">{total > least ? <>Bớt được <b className="font-semibold">{vnd(total - least)}</b> mỗi tháng.</> : "Đây đã là mức thấp nhất."}</p>
          </div>
        </div>
        <div className="space-y-6 lg:col-span-5 lg:pt-24 print:grid print:grid-cols-3 print:gap-x-6 print:space-y-0">
          {rows.map((c) => (
            <div key={c.key} data-tone={c.tone}>
              <p className="mb-2 font-semibold" id={`gia-${c.key}`}>{c.label}</p>
              <Select value={c.value ?? undefined} onValueChange={(id) => onBasket(c.set(id))}>
                <SelectTrigger aria-labelledby={`gia-${c.key}`} className="w-full"><SelectValue placeholder="Chọn sản phẩm" /></SelectTrigger>
                <SelectContent>{c.options.map((o) => <SelectItem key={o.p.id} value={o.p.id}>{shortName(o.p)}, {vnd(o.vnd)}</SelectItem>)}</SelectContent>
              </Select>
            </div>
          ))}
          {meter?.price_vnd ? <p className="text-lg">Thêm một lần mua máy {shortName(meter)}: <b className="font-semibold">{vnd(meter.price_vnd)}</b>.</p> : null}
          {cost.missing.length ? <p className="text-ink-2">Chưa tính được {num(cost.missing.length)} thuốc vì không quy ra số viên mỗi ngày.</p> : null}
          <p className="text-ink-2">Giá bán buôn kê khai, liều thật do bác sĩ quyết định. <SourceDot sources={[{ title: "Cục Quản lý Dược, giá kê khai", quote: cost.note }]} /></p>
        </div>
      </div>
    </Band>
  );
}
