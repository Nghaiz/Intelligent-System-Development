import { ChevronDown, Search } from "lucide-react";
import { motion } from "motion/react";
import { NavigationMenu as Nav } from "radix-ui";
import { useEffect, useState } from "react";
import { useLocation } from "react-router";
import { SPRING } from "@/lib/tone";
import { cn } from "@/lib/utils";
import { AppLink, LinkButton } from "./link";
import { Logo } from "./logo";
import { openPalette } from "./palette-state";
import { GROUPS, groupOf, type Section } from "./sections";
import { Tools } from "./tools";

function MenuRow({ item }: { item: Section }) {
  const here = useLocation().pathname === item.to;
  const Icon = item.icon;
  return (
    <Nav.Link asChild active={here}>
      <AppLink to={item.to} data-tone={item.tone} className="group flex items-center gap-4 rounded-lg px-3 py-2.5 transition-colors hover:bg-soft focus-visible:outline-offset-0">
        <span className="grid size-11 shrink-0 place-items-center rounded-full bg-strong text-on-strong transition-transform duration-200 ease-out group-hover:scale-110"><Icon className="size-5" aria-hidden /></span>
        <span className="min-w-0">
          <span className={cn("block font-semibold", here ? "text-deep" : "text-ink")}>{item.label}</span>
          <span className="block text-sm text-ink-2">{item.hint}</span>
        </span>
      </AppLink>
    </Nav.Link>
  );
}

const TOP = "relative flex h-11 items-center gap-1 rounded-lg px-3.5 font-semibold transition-colors hover:bg-ink/6 data-[state=open]:bg-ink/6";

export function TopBar({ busy }: { busy: boolean }) {
  const { pathname } = useLocation();
  const current = groupOf(pathname);
  const [stuck, setStuck] = useState(false);
  useEffect(() => {
    const read = () => setStuck(scrollY > 12);
    read();
    addEventListener("scroll", read, { passive: true });
    return () => removeEventListener("scroll", read);
  }, [pathname]);

  return (
    <header style={{ viewTransitionName: "shell-top" }}
      className={cn("no-print sticky top-0 z-40 h-(--bar) border-b transition-colors duration-300", stuck ? "border-line bg-paper" : "border-transparent bg-soft")}>
      <div className="wrap flex h-full items-center gap-2">
        <AppLink to="/" aria-label="DiaNexus, về trang chủ" className="mr-3 flex items-center gap-2.5 rounded-lg font-display text-lg font-bold tracking-tight">
          <Logo /> DiaNexus
        </AppLink>

        <Nav.Root delayDuration={80} aria-label="Điều hướng chính" className="relative max-lg:hidden">
          <Nav.List className="flex items-center">
            {GROUPS.map((g) => {
              const on = current === g;
              const only = g.items.length === 1 ? g.items[0] : undefined;
              const line = on ? <motion.span layoutId="top-line" transition={SPRING} className="absolute inset-x-3.5 -bottom-0.5 h-[3px] rounded-full bg-deep" /> : null;
              return (
                <Nav.Item key={g.label} className="relative">
                  {only ? (
                    <Nav.Link asChild active={on}><AppLink to={only.to} className={cn(TOP, on && "text-deep")}>{g.label}{line}</AppLink></Nav.Link>
                  ) : (
                    <>
                      <Nav.Trigger className={cn(TOP, "group", on && "text-deep")}>
                        {g.label}<ChevronDown aria-hidden className="size-4 transition-transform duration-200 group-data-[state=open]:rotate-180" />{line}
                      </Nav.Trigger>
                      <Nav.Content className="absolute top-full left-0 pt-3 data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=closed]:duration-100 data-[state=open]:animate-in data-[state=open]:fade-in-0 data-[state=open]:slide-in-from-top-1 data-[state=open]:duration-200">
                        <div className={cn("grid gap-0.5 rounded-lg border bg-raised p-2 shadow-[0_16px_40px_-12px_rgb(23_32_46/0.28)]", g.items.length > 4 ? "w-[44rem] grid-cols-2" : "w-[25rem]")}>
                          {g.items.map((item) => <MenuRow key={item.to} item={item} />)}
                        </div>
                      </Nav.Content>
                    </>
                  )}
                </Nav.Item>
              );
            })}
          </Nav.List>
        </Nav.Root>

        <div className="ml-auto flex items-center gap-1.5">
          <button type="button" onClick={openPalette} aria-label="Tìm nhanh, phím tắt Ctrl K"
            className="flex h-11 items-center gap-2.5 rounded-lg px-3 text-ink-2 transition-colors hover:bg-ink/6 xl:bg-ink/6 xl:pr-2">
            <Search className="size-5" aria-hidden />
            <span className="max-xl:hidden">Tìm món, thuốc, trang</span>
            <kbd className="rounded-sm bg-paper px-2 py-0.5 font-sans text-sm font-semibold max-xl:hidden">Ctrl K</kbd>
          </button>
          <Tools />
          <LinkButton to="/analyze" size="sm" className="ml-1.5 h-11 max-sm:hidden">Khám hồ sơ</LinkButton>
        </div>
      </div>
      {busy ? <span role="progressbar" aria-label="Đang mở trang" className="absolute inset-x-0 -bottom-px h-[3px] origin-left animate-[bar-run_1.2s_var(--ease-out)_infinite] bg-deep" /> : null}
    </header>
  );
}
