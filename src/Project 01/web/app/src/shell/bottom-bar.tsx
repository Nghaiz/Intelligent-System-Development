import { LayoutGrid } from "lucide-react";
import { motion } from "motion/react";
import { useState } from "react";
import { useLocation } from "react-router";
import { SPRING } from "@/lib/tone";
import { cn } from "@/lib/utils";
import { Drawer, DrawerContent, DrawerDescription, DrawerTitle, DrawerTrigger } from "@/ui/drawer";
import { AppLink } from "./link";
import { GROUPS, SECTIONS } from "./sections";

const SHORT: Record<string, string> = { "/analyze": "Khám", "/nutrition": "Ăn uống", "/diary": "Sổ", "/chat": "Hỏi đáp" };
const MAIN = SECTIONS.filter((s) => s.to in SHORT);
const CELL = "relative flex h-16 w-full flex-col items-center justify-center gap-0.5 text-sm font-semibold";

/** Thanh dưới trên điện thoại: bốn trang dùng nhiều và nút mở mọi trang. */
export function BottomBar() {
  const { pathname } = useLocation();
  const [open, setOpen] = useState(false);
  const inMain = MAIN.some((s) => s.to === pathname);
  const pill = <motion.span layoutId="bottom-pill" transition={SPRING} className="absolute top-1.5 h-8 w-14 rounded-full bg-soft" />;
  return (
    <nav aria-label="Điều hướng nhanh" style={{ viewTransitionName: "shell-bottom" }} className="no-print fixed inset-x-0 bottom-0 z-40 border-t bg-paper pb-[env(safe-area-inset-bottom)] lg:hidden">
      <ul className="grid grid-cols-5">
        {MAIN.map(({ to, icon: Icon, tone }) => {
          const on = pathname === to;
          return (
            <li key={to}><AppLink to={to} data-tone={tone} aria-current={on ? "page" : undefined} className={cn(CELL, on ? "text-deep" : "text-ink-2")}>
              {on ? pill : null}<Icon className="relative size-5" aria-hidden /><span className="relative">{SHORT[to]}</span>
            </AppLink></li>
          );
        })}
        <li>
          <Drawer open={open} onOpenChange={setOpen}>
            <DrawerTrigger className={cn(CELL, pathname !== "/" && !inMain ? "text-deep" : "text-ink-2")}>
              {pathname !== "/" && !inMain ? pill : null}<LayoutGrid className="relative size-5" aria-hidden /><span className="relative">Tất cả</span>
            </DrawerTrigger>
            <DrawerContent>
              <DrawerTitle className="sr-only">Mọi trang</DrawerTitle>
              <DrawerDescription className="sr-only">Chọn trang muốn mở</DrawerDescription>
              <div className="overflow-y-auto px-4 pt-4 pb-10">
                {GROUPS.map((g) => (
                  <section key={g.label} className="mb-5">
                    <h2 className="mb-1 px-2 text-lg">{g.label}</h2>
                    <ul className="grid grid-cols-2">
                      {g.items.map(({ to, label, icon: Icon, tone }) => (
                        <li key={to}><AppLink to={to} data-tone={tone} onClick={() => setOpen(false)} className="flex min-h-14 items-center gap-3 rounded-lg px-2 font-semibold active:bg-soft">
                          <span className="grid size-10 shrink-0 place-items-center rounded-full bg-strong text-on-strong"><Icon className="size-5" aria-hidden /></span>{label}
                        </AppLink></li>
                      ))}
                    </ul>
                  </section>
                ))}
              </div>
            </DrawerContent>
          </Drawer>
        </li>
      </ul>
    </nav>
  );
}
