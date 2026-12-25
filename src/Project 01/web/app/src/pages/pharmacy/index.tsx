import { AnimatePresence, motion } from "motion/react";
import { useMemo, useState } from "react";
import { useSearchParams } from "react-router";
import { useDrugs, usePharmacy } from "@/api/hooks";
import { SPRING } from "@/lib/tone";
import { cn } from "@/lib/utils";
import { Band } from "@/ui/band";
import { sceneByName } from "@/ui/lazy-scene";
import { SceneSlot } from "@/ui/scene-slot";
import { SourceDot } from "@/ui/sources";
import { Empty, Load } from "@/ui/states";
import { useSettled } from "@/ui/use-settled";
import { Devices } from "./devices";
import { GOOD, type Pick, sameSubstance, sceneName } from "./drugs";
import { Finder } from "./finder";
import { Kidney } from "./kidney";
import { Prices } from "./prices";

const Molecule = sceneByName<{ drug: string }>("Molecule");

export default function PharmacyPage() {
  const drugs = useDrugs();
  const shelf = usePharmacy();
  const [params, setParams] = useSearchParams();
  const [substance, setSubstance] = useState<string | null>(null);
  const usable = useMemo(() => (drugs.data ?? []).filter((d) => d.ingredients.length), [drugs.data]);
  const drug = usable.find((d) => d.drug_id === params.get("drug")) ?? usable[0];
  const now = drug?.ingredients.find((s) => s === substance) ?? drug?.ingredients[0] ?? "Metformin";
  const pick = (p: Pick) => { setSubstance(p.substance); setParams({ drug: p.drug }, { replace: true, preventScrollReset: true }); };
  const pickDrug = (id: string) => { const d = usable.find((x) => x.drug_id === id); if (d?.ingredients[0]) { pick({ drug: id, substance: d.ingredients[0] }); scrollTo({ top: 0, behavior: "smooth" }); } };
  const scene = useSettled(sceneName(now), 60);
  const list = (shelf.data?.products ?? []).filter((p) => p.drug_id === drug?.drug_id && sameSubstance(p, now));
  return (
    <>
      <section className="band z-10" data-fill="soft" data-paint="mint" data-shot="pharmacy">
        <div className="wrap grid gap-x-10 gap-y-6 pt-10 md:pt-14 lg:grid-cols-12">
          <div className="relative z-20 lg:order-2 lg:col-span-6 lg:pb-16">
            <h1 className="enter-text text-3xl">Nhà thuốc</h1>
            <p className="enter-text mt-4 mb-7 text-lg text-balance text-ink-2 [--i:1]">Tìm thuốc, so giá kê khai và xem giới hạn khi thận yếu.</p>
            <div className="enter-text relative z-20 [--i:2]"><Finder drugs={usable} products={shelf.data?.products ?? []} onPick={pick} /></div>
            <div role="group" aria-label="Nhóm thuốc" className="enter-text mt-8 flex flex-wrap gap-x-6 gap-y-1 [--i:3]">
              {usable.map((d) => {
                const on = d.drug_id === drug?.drug_id;
                return <button key={d.drug_id} type="button" aria-pressed={on} onClick={() => pick({ drug: d.drug_id, substance: d.ingredients[0] ?? "" })} className={cn("relative py-1.5 text-lg font-semibold transition-colors", on ? "text-deep" : "text-ink-2 hover:text-ink")}>{d.name}{on ? <motion.span layoutId="drug-line" transition={SPRING} className="absolute inset-x-0 bottom-0 h-1 rounded-full bg-deep" /> : null}</button>;
              })}
            </div>
          </div>
          <div className="enter-figure relative mb-[calc(var(--hang)*-1)] h-[22rem] min-w-0 sm:h-[28rem] lg:order-1 lg:bleed-l lg:col-span-6 lg:h-[40rem]">
            <SceneSlot label={`Cấu trúc phân tử ${now}`}>{Molecule ? <Molecule drug={scene} /> : null}</SceneSlot>
          </div>
        </div>
      </section>
      <Band under="clear">
        <Load query={drugs} label="Đang mở danh mục thuốc">{() => (drug ? (
          <div className="wrap grid gap-x-16 gap-y-10 lg:grid-cols-12">
            <div className="min-w-0 lg:col-span-5">
              <AnimatePresence mode="wait" initial={false}>
                <motion.div key={now} initial={{ opacity: 0, x: -16 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, transition: { duration: 0.08 } }} transition={{ duration: 0.25, ease: [0.23, 1, 0.32, 1] }}>
                  <h2 className="text-2xl">{now}</h2>
                  <p className="mt-1 text-lg text-ink-2">{drug.drug_class}</p>
                </motion.div>
              </AnimatePresence>
              {drug.ingredients.length > 1 ? <div role="group" aria-label="Hoạt chất trong nhóm" className="mt-4 flex flex-wrap gap-2">{drug.ingredients.map((s) => <button key={s} type="button" aria-pressed={s === now} onClick={() => setSubstance(s)} className={cn("h-10 rounded-lg px-3.5 font-semibold transition-colors", s === now ? "bg-deep text-on-deep" : "bg-soft text-deep hover:bg-strong hover:text-on-strong")}>{s}</button>)}</div> : null}
              {drug.dose_note ? <p className="mt-6 text-lg">{drug.dose_note}.<SourceDot sources={[{ title: drug.source }]} /></p> : null}
              {drug.benefits.length ? <p className="mt-4"><b className="font-semibold">Có lợi thêm cho</b> {drug.benefits.map((b) => GOOD[b] ?? b).join(", ")}.</p> : null}
              {drug.risks.length ? <p className="mt-2"><b className="font-semibold">Cần để ý</b> {drug.risks.join(", ")}.</p> : null}
              <p className="mt-6 text-ink-2">Thuốc kê đơn, chỉ mua khi có đơn của bác sĩ.</p>
            </div>
            <div className="min-w-0 lg:col-span-7">
              <Load query={shelf} label="Đang lấy giá">{() => (list.length ? (
                <>
                  <h2 className="mb-6 text-2xl">{list.length === 1 ? "Một sản phẩm" : `${list.length} sản phẩm cùng hoạt chất`}</h2>
                  <Prices key={now} list={list} />
                  <p className="mt-4 text-ink-2">Giá bán buôn dự kiến mà doanh nghiệp kê khai với Cục Quản lý Dược. Giá ở quầy có thể cao hơn.</p>
                </>
              ) : <Empty title={`Chưa có sản phẩm nào chứa ${now}`}>Danh mục mới lấy những thuốc đang bán trên trang của nhà thuốc.</Empty>)}</Load>
            </div>
          </div>
        ) : null)}</Load>
      </Band>
      {drugs.data ? <Kidney drugs={drugs.data} active={drug?.drug_id ?? ""} onPick={pickDrug} /> : null}
      {shelf.data ? <Devices list={shelf.data.devices} /> : null}
    </>
  );
}
