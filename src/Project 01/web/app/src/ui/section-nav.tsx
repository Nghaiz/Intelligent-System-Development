import { motion } from "motion/react";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { SPRING, type Tone } from "@/lib/tone";
import { cn } from "@/lib/utils";

export type NavItem = { id: string; label: string; tone?: Tone };

/** Mục lục dính dưới thanh trên. `id` là id của từng Band; mục đang đọc đậm lên, gạch dưới trượt theo. */
export function SectionNav({ items, end }: { items: readonly NavItem[]; end?: ReactNode }) {
  const [at, setAt] = useState(items[0]?.id);
  const list = useRef<HTMLUListElement>(null);
  const key = items.map((i) => i.id).join();
  useEffect(() => {
    const read = () => {
      const line = innerHeight * 0.35;
      const passed = key.split(",").filter((id) => (document.getElementById(id)?.getBoundingClientRect().top ?? Infinity) < line);
      setAt(passed.at(-1) ?? key.split(",")[0]);
    };
    read();
    addEventListener("scroll", read, { passive: true });
    return () => removeEventListener("scroll", read);
  }, [key]);
  useEffect(() => {
    const ul = list.current;
    const el = ul?.querySelector<HTMLElement>(`[data-id="${at ?? ""}"]`);
    if (ul && el) ul.scrollTo({ left: el.offsetLeft - ul.clientWidth / 2 + el.clientWidth / 2, behavior: "smooth" });
  }, [at]);
  return (
    <nav aria-label="Các phần trong trang" className="no-print sticky top-(--bar) z-30 border-b bg-paper">
      <div className="wrap flex items-center gap-4">
        <ul ref={list} className="relative flex min-w-0 flex-1 gap-6 overflow-x-auto [scrollbar-width:none]">
          {items.map((i) => (
            <li key={i.id} data-id={i.id} data-tone={i.tone}>
              <a href={`#${i.id}`} aria-current={at === i.id ? "location" : undefined} className={cn("relative flex h-14 items-center whitespace-nowrap transition-colors", at === i.id ? "font-semibold text-deep" : "text-ink-2 hover:text-ink")}>
                {i.label}{at === i.id ? <motion.span layoutId="section-line" transition={SPRING} className="absolute inset-x-0 bottom-0 h-1 rounded-full bg-deep" /> : null}
              </a>
            </li>
          ))}
        </ul>
        {end}
      </div>
    </nav>
  );
}
