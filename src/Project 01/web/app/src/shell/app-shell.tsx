import { useEffect, useLayoutEffect, useState, ViewTransition } from "react";
import { Outlet, ScrollRestoration, useLocation, useNavigation } from "react-router";
import { useApplyPrefs } from "@/lib/prefs";
import { Toaster } from "@/ui/sonner";
import { TooltipProvider } from "@/ui/tooltip";
import { BottomBar } from "./bottom-bar";
import { Footer } from "./footer";
import { Palette } from "./palette";
import { sectionOf, toneOf } from "./sections";
import { TopBar } from "./top-bar";

/** Nhớ chỗ vừa bấm để trang mới loang ra từ đó. */
function useSpreadOrigin() {
  useEffect(() => {
    const root = document.documentElement.style;
    const keep = (x: number, y: number) => {
      const top = Math.max(0, y - 68);
      root.setProperty("--px", `${x}px`);
      root.setProperty("--py", `${top}px`);
      root.setProperty("--pr", `${Math.hypot(Math.max(x, innerWidth - x), Math.max(top, innerHeight - top)) + 40}px`);
      root.setProperty("--sy", `${-scrollY}px`);
    };
    const down = (e: PointerEvent) => keep(e.clientX, e.clientY);
    const other = () => keep(innerWidth / 2, 68);
    const key = (e: KeyboardEvent) => { if (e.key === "Enter") other(); };
    addEventListener("pointerdown", down, true);
    addEventListener("popstate", other, true);
    addEventListener("keydown", key, true);
    return () => { removeEventListener("pointerdown", down, true); removeEventListener("popstate", other, true); removeEventListener("keydown", key, true); };
  }, []);
}

export function AppShell() {
  useApplyPrefs();
  useSpreadOrigin();
  const { pathname } = useLocation();
  const { state } = useNavigation();
  const tone = toneOf(pathname);

  // Chỉ chuyển cảnh khi đổi trang; các cập nhật khác trong trang không được loang màu
  const [settled, setSettled] = useState(pathname);
  useEffect(() => { const t = setTimeout(() => setSettled(pathname), 60); return () => clearTimeout(t); }, [pathname]);

  useLayoutEffect(() => {
    document.documentElement.dataset.tone = tone;
    const name = sectionOf(pathname)?.label;
    document.title = name ? `${name} | DiaNexus` : "DiaNexus, trợ lý đái tháo đường";
  }, [tone, pathname]);

  return (
    <TooltipProvider>
      <a href="#noi-dung" className="no-print fixed top-3 left-3 z-[70] -translate-y-20 rounded-lg bg-deep px-4 py-3 font-semibold text-on-deep focus:translate-y-0">Tới nội dung</a>
      <TopBar busy={state === "loading"} />
      <ViewTransition default="none" update={settled === pathname ? "none" : "page"}>
        <main id="noi-dung" tabIndex={-1} className="min-h-[calc(100dvh-var(--bar))] outline-none">
          <Outlet />
        </main>
      </ViewTransition>
      <Footer />
      <BottomBar />
      <Palette />
      <Toaster />
      <ScrollRestoration />
    </TooltipProvider>
  );
}
