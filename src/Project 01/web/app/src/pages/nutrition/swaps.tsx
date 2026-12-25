import { ArrowLeftRight, Search, X } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { lazy, useEffect, useRef, useState } from "react";
import { useFoods } from "@/api/hooks";
import type { Swap } from "@/api/types";
import { num } from "@/lib/format";
import { SPRING } from "@/lib/tone";
import { Band, Heading } from "@/ui/band";
import { Button } from "@/ui/button";
import { Input } from "@/ui/input";
import { NearScene } from "@/ui/lazy-scene";
import { Num } from "@/ui/num";
import { SourceDot } from "@/ui/sources";
import { Load } from "@/ui/states";
import { useSettled } from "@/ui/use-settled";

const Sugar = lazy(() => import("./sugar"));
const CUBE = 4; // g glucose trong một viên
const START = ["Cơm gạo trắng", "Khoai lang nướng", "Mì sợi tươi"];
const giLevel = (gi: number) => (gi >= 70 ? { level: "high", say: "cao" } : gi > 55 ? { level: "watch", say: "vừa" } : { level: "good", say: "thấp" });

type Mine = { food: Swap; swapped: boolean };
const loadOf = (m: Mine) => (m.swapped ? m.food.swap_gl : m.food.gl) ?? 0;

/** Bàn đổi món: thêm món hay ăn, bấm đổi, chồng đường viên thấp xuống ngay. */
export function Swaps({ ask }: { ask: string | null }) {
  const all = useFoods("", 200);
  const [q, setQ] = useState("");
  const [mine, setMine] = useState<Mine[] | null>(null);
  const typed = useSettled(q.trim(), 220);
  const found = useFoods(typed, 20);
  const box = useRef<HTMLDivElement>(null);
  const list = mine ?? START.flatMap((name) => { const food = all.data?.swaps.find((s) => s.food === name); return food ? [{ food, swapped: false }] : []; });
  const add = (food: Swap) => { setMine([{ food, swapped: false }, ...list.filter((m) => m.food.food !== food.food)]); setQ(""); };

  // Tới từ ô tìm nhanh: /nutrition?food=... thì điền sẵn tên món và cuộn tới đây
  useEffect(() => { if (ask) { setQ(ask); box.current?.scrollIntoView({ block: "start" }); } }, [ask]);

  const hits = typed === q.trim() ? (found.data?.swaps ?? []).slice(0, 6) : [];
  const before = list.reduce((s, m) => s + (m.food.gl ?? 0), 0), now = list.reduce((s, m) => s + loadOf(m), 0);
  const source = list[0]?.food;
  return (
    <Band fill="strong" id="doi-mon" data-shot="nutrition-swap">
      <div ref={box} className="wrap grid gap-x-16 gap-y-10 lg:grid-cols-12">
        <div className="min-w-0 lg:col-span-7">
          <Heading title="Đổi món cho nhẹ đường">GI cho biết đường lên nhanh hay chậm. Tải đường huyết tính cả khẩu phần.{source ? <SourceDot sources={[{ title: source.source, url: source.url }]} /> : null}</Heading>
          <div className="relative mt-8 max-w-[30rem]">
            <Search className="pointer-events-none absolute top-4 left-4 size-6" aria-hidden />
            <Input value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter" && hits[0]) add(hits[0]); }} aria-label="Tìm món hay ăn" placeholder="Bạn hay ăn món gì?" className="h-14 border-transparent bg-white pl-13 text-lg" />
          </div>
          {q.trim() ? (
            <div className="mt-3 flex min-h-11 flex-wrap items-center gap-2" aria-live="polite">
              {hits.length ? hits.map((s) => <Button key={s.food} variant="outline" onClick={() => add(s)}>{s.food}</Button>) : found.isFetching || typed !== q.trim() ? <p>Đang tìm</p> : <p>Chưa có số đo cho món này. Thử tên món chính, ví dụ "bún tươi".</p>}
            </div>
          ) : null}
          <p className="sticky top-(--bar) z-10 mt-6 flex items-baseline justify-between bg-strong py-3 text-lg lg:hidden">Tải đường huyết<Num value={now} className="font-display text-2xl font-bold" /></p>
          <Load query={all} label="Đang lấy bảng món ăn">{() => (
            <ul className="border-t border-ink/25 lg:mt-8">
              <AnimatePresence initial={false}>
                {list.map((m) => {
                  const { food, swapped } = m, gi = swapped ? food.swap_gi : food.gi, look = gi ? giLevel(gi) : null, gl = swapped ? food.swap_gl : food.gl;
                  return (
                    <motion.li key={food.food} layout transition={SPRING} initial={{ opacity: 0, y: -14 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, transition: { duration: 0.1 } }} className="flex flex-wrap items-center gap-x-5 gap-y-3 border-b border-ink/25 py-4">
                      <div className="min-w-48 flex-1">
                        <AnimatePresence mode="wait" initial={false}><motion.p key={swapped ? "b" : "a"} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8, transition: { duration: 0.08 } }} transition={{ duration: 0.2 }} className="font-display text-xl font-bold tracking-tight">{swapped ? food.swap : food.food}</motion.p></AnimatePresence>
                        <p className="mt-1">{look && gi ? <>GI {num(gi, 0)}, {look.say}. </> : "Chưa có GI. "}{gl !== null && gl !== undefined ? `Tải đường huyết ${num(gl, 0)}.` : "Chưa có số tải đường huyết."}</p>
                      </div>
                      {food.swap ? <Button onClick={() => setMine(list.map((x) => (x === m ? { ...x, swapped: !x.swapped } : x)))} aria-pressed={swapped} variant={swapped ? "outline" : "default"}><ArrowLeftRight />{swapped ? "Trả lại món cũ" : `Đổi sang ${food.swap.toLowerCase()}`}</Button> : <span className="font-semibold">Giữ món này được</span>}
                      <Button variant="ghost" size="icon-sm" aria-label={`Bỏ ${food.food}`} onClick={() => setMine(list.filter((x) => x !== m))}><X /></Button>
                    </motion.li>
                  );
                })}
              </AnimatePresence>
              {list.length ? null : <li className="py-8 text-lg">Tìm một món ở trên để bắt đầu.</li>}
            </ul>
          )}</Load>
          {list.some((m) => m.food.swap && !m.swapped) ? <Button size="lg" className="mt-6" onClick={() => setMine(list.map((m) => ({ ...m, swapped: !!m.food.swap })))}>Đổi hết một lượt</Button> : null}
        </div>
        <div className="min-w-0 lg:sticky lg:top-24 lg:col-span-5 lg:self-start" aria-live="polite">
          <p className="text-lg max-lg:hidden">Tải đường huyết các món này</p>
          <p className="flex flex-wrap items-baseline gap-x-5 max-lg:hidden"><Num value={now} className="font-display text-4xl font-bold" />{now < before ? <span className="text-lg">giảm từ {num(before, 0)}</span> : null}</p>
          <NearScene label={`${Math.round(now / CUBE)} viên đường`} className="relative mt-2 h-[24rem] lg:bleed-r lg:h-[30rem]"><Sugar count={Math.round(now / CUBE)} /></NearScene>
          <p>Mỗi viên tương ứng {CUBE} g đường glucose.</p>
        </div>
      </div>
    </Band>
  );
}
