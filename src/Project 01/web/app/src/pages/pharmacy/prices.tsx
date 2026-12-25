import { ExternalLink } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import type { Product } from "@/api/types";
import { date, num, vnd } from "@/lib/format";
import { SPRING } from "@/lib/tone";
import { cn } from "@/lib/utils";
import { brand, strengthOf } from "./drugs";

/** Các sản phẩm cùng hoạt chất trên một thước giá. Thanh ngắn là rẻ; giá kê khai cũ quá 3 năm thì ghi rõ. */
export function Prices({ list }: { list: readonly Product[] }) {
  const rows = [...list].sort((a, b) => (a.declared_price_vnd ?? Infinity) - (b.declared_price_vnd ?? Infinity));
  const priced = rows.filter((p) => typeof p.declared_price_vnd === "number");
  const top = Math.max(1, ...priced.map((p) => p.declared_price_vnd ?? 0));
  const units = new Set(priced.map((p) => p.declared_unit));
  return (
    <ul className="border-t">
      <AnimatePresence mode="popLayout" initial={false}>
        {rows.map((p) => {
          const price = p.declared_price_vnd, twin = price && units.size === 1 ? priced.find((x) => strengthOf(x) === strengthOf(p) && (x.declared_price_vnd ?? 0) < price) : undefined;
          const old = p.declared_date ? Date.now() - Date.parse(p.declared_date) > 3 * 365 * 864e5 : false;
          return (
            <motion.li key={p.id} layout transition={SPRING} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0, transition: { duration: 0.1 } }} className="border-b py-5">
              <div className="flex flex-wrap items-baseline justify-between gap-x-8 gap-y-1">
                <h3 className="text-xl">{p.url ? <a href={p.url} target="_blank" rel="noreferrer" className="decoration-strong decoration-[3px] underline-offset-4 hover:underline">{brand(p.name)}<ExternalLink className="ml-2 inline size-4 text-deep" aria-label="xem ở nhà thuốc" /></a> : brand(p.name)}</h3>
                <p className="font-display text-xl font-bold tabular-nums">{price ? <>{vnd(price)}<span className="ml-1.5 font-sans text-base font-normal tracking-normal text-ink-2">mỗi {p.declared_unit}</span></> : <span className="font-sans text-base font-normal tracking-normal text-ink-2">Chưa có giá kê khai</span>}</p>
              </div>
              {price ? <div className="mt-3 h-5 bg-deep/8"><motion.div className="h-full origin-left rounded-r-[4px] bg-strong" initial={{ scaleX: 0 }} whileInView={{ scaleX: price / top }} viewport={{ once: true }} transition={SPRING} /></div> : null}
              <p className="mt-2 flex flex-wrap justify-between gap-x-8 text-ink-2">
                <span>{p.manufacturer ?? ""}</span>
                <span className={cn(old && "font-semibold text-ink")}>{twin?.declared_price_vnd && price ? `Đắt gấp ${num(price / twin.declared_price_vnd, 1)} lần ${brand(twin.name)}. ` : ""}{p.declared_date ? `Kê khai ${date(p.declared_date)}${old ? ", đã cũ" : ""}` : ""}</span>
              </p>
            </motion.li>
          );
        })}
      </AnimatePresence>
    </ul>
  );
}
