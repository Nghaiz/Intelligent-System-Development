import { Check, ExternalLink, Pill } from "lucide-react";
import { motion } from "motion/react";
import { useState } from "react";
import { useDrugs } from "@/api/hooks";
import type { Analysis, Product } from "@/api/types";
import { date, num, vnd } from "@/lib/format";
import { SPRING } from "@/lib/tone";
import { cn } from "@/lib/utils";
import { AppLink } from "@/shell/link";
import { Band, Heading } from "@/ui/band";
import { Button } from "@/ui/button";
import { NearScene, sceneByName } from "@/ui/lazy-scene";
import { Segmented } from "@/ui/segmented";
import { monthly, shortName, stripMonthly, type Basket } from "./cost";

const Molecule = sceneByName<{ drug: string }>("Molecule");
type Props = { r: Analysis; basket: Basket; onBasket: (b: Basket) => void };
type Line = { p: Product; month: number | null; note: string; price: string };

export function PharmacyBand({ r, basket, onBasket }: Props) {
  const ph = r.pharmacy, drugs = useDrugs().data;
  const groups = [...(r.plan?.items ?? []).filter((i) => ph?.products.some((p) => p.drug_id === i.drug_id)).map((i) => ({ value: i.drug_id, label: i.name })), { value: "strip", label: "Que thử" }, { value: "meter", label: "Máy đo" }];
  const [tab, setTab] = useState(groups[0]?.value ?? "strip");
  const [all, setAll] = useState(false);
  if (!ph) return null;
  const isDrug = tab !== "strip" && tab !== "meter", drug = drugs?.find((d) => d.drug_id === tab);
  const lines: Line[] = (isDrug ? ph.products.filter((p) => p.drug_id === tab) : ph.devices.filter((d) => d.kind === tab)).map((p) => {
    if (!isDrug) return { p, month: tab === "strip" ? stripMonthly(r, p) || null : null, price: p.price_vnd ? vnd(p.price_vnd) : "chưa có giá", note: [p.manufacturer, p.strips_per_box ? `hộp ${num(p.strips_per_box)} que` : null].filter(Boolean).join(", ") };
    const m = monthly(r, p);
    return { p, month: m?.vnd ?? null, price: p.declared_price_vnd ? `${vnd(p.declared_price_vnd)} một ${p.declared_unit ?? "viên"}` : "chưa có giá", note: [p.manufacturer, m ? `${num(m.units)} viên mỗi ngày` : "không chia ra đúng liều", p.declared_date ? `giá ngày ${date(p.declared_date)}` : null].filter(Boolean).join(", ") };
  }).sort((a, b) => (a.month ?? 1e12) - (b.month ?? 1e12) || (a.p.price_vnd ?? 0) - (b.p.price_vnd ?? 0));
  const top = Math.max(...lines.map((l) => l.month ?? l.p.price_vnd ?? 0), 1);
  const picked = tab === "strip" ? basket.strip : tab === "meter" ? basket.meter : basket.drugs[tab];
  const pick = (p: Product) => onBasket(tab === "strip" ? { ...basket, strip: p.id } : tab === "meter" ? { ...basket, meter: basket.meter === p.id ? null : p.id } : { ...basket, drugs: { ...basket.drugs, [tab]: p.id } });
  return (
    <Band id="nha-thuoc" tone="mint" data-shot="case-pharmacy">
      <div className="wrap grid gap-x-16 gap-y-10 lg:grid-cols-12">
        <div className="lg:col-span-5">
          <Heading title={ph.locked ? "Chưa có thuốc phải mua" : "Ở nhà thuốc có gì"}>{ph.locked ? ph.note : "Chọn một sản phẩm, tiền một tháng đổi theo."}</Heading>
          {isDrug ? (
            <>
              <NearScene label={`Phân tử ${drug?.ingredients[0] ?? tab}`} fallback={<Fallback />} className="no-print relative mt-6 h-72 lg:h-88">{Molecule ? <Molecule drug={tab} /> : <Fallback />}</NearScene>
              {drug ? <p className="mt-4"><b className="font-semibold">Cần để ý:</b> {drug.risks.join(", ")}.</p> : null}
            </>
          ) : null}
        </div>
        <div className="min-w-0 lg:col-span-7">
          <Segmented label="Loại sản phẩm" value={tab} onChange={(v) => { setTab(v); setAll(false); }} options={groups} />
          <ul className="mt-6 border-t" key={tab}>
            {(all ? lines : lines.slice(0, 6)).map((l) => {
              const on = picked === l.p.id, able = isDrug ? l.month !== null : true;
              return (
                <motion.li key={l.p.id} layout transition={SPRING} className="relative border-b">
                  {on ? <motion.span layoutId="goods" transition={SPRING} className="absolute inset-0 bg-soft" /> : null}
                  <div className="relative flex items-center gap-4 px-3 py-4 sm:px-4">
                    <button type="button" aria-pressed={on} aria-label={`Chọn ${l.p.name}`} disabled={!able} onClick={() => pick(l.p)} className={cn("grid size-9 shrink-0 place-items-center rounded-full border-2 border-deep transition-[background-color,transform] active:scale-90 disabled:border-line", on && "bg-deep text-on-deep")}>{on ? <Check className="size-5" strokeWidth={3} aria-hidden /> : null}</button>
                    <div className="min-w-0 flex-1">
                      <p className="text-lg leading-snug font-semibold">{shortName(l.p)}{l.p.url ? <a href={l.p.url} target="_blank" rel="noreferrer" aria-label={`Trang bán ${l.p.name}`} className="ml-2 inline-block align-middle text-deep hover:text-ink"><ExternalLink className="size-4.5" /></a> : null}</p>
                      <p className="text-sm text-ink-2">{(isDrug || l.month ? [l.price, l.note] : [l.note]).filter(Boolean).join(", ")}</p>
                      <span aria-hidden className="mt-2 block h-2 bg-deep/10"><motion.span className="block h-full origin-left bg-strong" initial={{ scaleX: 0 }} animate={{ scaleX: (l.month ?? (isDrug ? 0 : l.p.price_vnd ?? 0)) / top }} transition={SPRING} /></span>
                    </div>
                    <p className="shrink-0 text-right font-display text-lg font-bold tabular-nums">{l.month ? <>{vnd(l.month)}<span className="block font-sans text-sm font-normal text-ink-2">một tháng</span></> : isDrug ? "" : l.price}</p>
                  </div>
                </motion.li>
              );
            })}
          </ul>
          {lines.length > 6 && !all ? <Button variant="link" className="mt-4" onClick={() => setAll(true)}>Xem đủ {num(lines.length)} sản phẩm</Button> : null}
          <p className="mt-5 text-ink-2">{isDrug ? "Giá kê khai bán buôn, nhà thuốc bán cao hơn một chút. Mua phải có đơn." : "Giá niêm yết trên trang nhà thuốc."} <AppLink to={isDrug ? `/pharmacy?drug=${tab}` : "/pharmacy"} className="font-semibold text-deep underline underline-offset-4">Tra thêm</AppLink></p>
        </div>
      </div>
    </Band>
  );
}
const Fallback = () => <div className="grid h-full place-items-center"><span className="grid size-44 place-items-center rounded-full bg-soft text-deep"><Pill className="size-20" strokeWidth={1.4} aria-hidden /></span></div>;
