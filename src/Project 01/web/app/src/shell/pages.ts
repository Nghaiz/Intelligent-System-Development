import type { ComponentType } from "react";

type PageModule = { default: ComponentType };

/** Mỗi trang một chunk, export default một component. Thêm trang: một dòng ở đây và một dòng ở sections.ts. */
export const PAGES: Record<string, () => Promise<PageModule>> = {
  "/": () => import("@/pages/home"),
  "/analyze": () => import("@/pages/analyze"),
  "/screen": () => import("@/pages/screen"),
  "/risk": () => import("@/pages/risk"),
  "/retina": () => import("@/pages/retina"),
  "/nutrition": () => import("@/pages/nutrition"),
  "/diary": () => import("@/pages/diary"),
  "/pharmacy": () => import("@/pages/pharmacy"),
  "/chat": () => import("@/pages/chat"),
  "/agents": () => import("@/pages/agents"),
  "/graph": () => import("@/pages/graph"),
  "/search": () => import("@/pages/search"),
  "/data": () => import("@/pages/data"),
  "/lab": () => import("@/pages/lab"),
  "/audit": () => import("@/pages/audit"),
};

/** Tải trước khi con trỏ chạm vào liên kết, để bấm là mở ngay. */
export const preload = (to: string) => { PAGES[to.split(/[?#]/)[0] ?? ""]?.().catch(() => undefined); };
