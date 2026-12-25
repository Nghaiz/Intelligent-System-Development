import { createBrowserRouter, Navigate, type RouteObject } from "react-router";
import { AppShell } from "./shell/app-shell";
import { LinkButton } from "./shell/link";
import { PageError } from "./shell/page-error";
import { PAGES } from "./shell/pages";
import { Band } from "./ui/band";
import { Empty, Loading } from "./ui/states";

const pages: RouteObject[] = Object.entries(PAGES).map(([path, load]) => ({
  path,
  // Trang cũ đứng yên tới khi trang mới tải xong, nên không có màn hình trắng giữa hai trang
  lazy: { Component: async () => (await load()).default },
  ErrorBoundary: PageError,
}));

const Lost = () => (
  <Band fill="soft" className="grid min-h-[70dvh] place-items-center">
    <Empty title="Không có trang này" action={<LinkButton to="/">Về trang chủ</LinkButton>}>Địa chỉ có thể đã đổi, hoặc gõ nhầm một chữ.</Empty>
  </Band>
);

export const router = createBrowserRouter([
  {
    Component: AppShell,
    ErrorBoundary: PageError,
    HydrateFallback: () => <div className="grid min-h-dvh place-items-center bg-soft"><Loading label="Đang mở DiaNexus" /></div>,
    children: [
      ...pages,
      { path: "/kit/*", lazy: { Component: async () => (await import("./pages/kit")).default }, ErrorBoundary: PageError },
      { path: "/consult", element: <Navigate to="/chat" replace /> },
      { path: "/logs", element: <Navigate to="/audit" replace /> },
      { path: "*", Component: Lost },
    ],
  },
]);
