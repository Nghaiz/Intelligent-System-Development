import type { ComponentProps } from "react";
import { Link } from "react-router";
import { Button } from "@/ui/button";
import { preload } from "./pages";

/** Liên kết trong website: tải trước trang đích khi rê hoặc focus. Dùng thay cho <a> và <Link>. */
export function AppLink({ to, onPointerEnter, onFocus, ...props }: Omit<ComponentProps<typeof Link>, "to"> & { to: string }) {
  return (
    <Link to={to} {...props}
      onPointerEnter={(e) => { preload(to); onPointerEnter?.(e); }}
      onFocus={(e) => { preload(to); onFocus?.(e); }} />
  );
}

/** Nút dẫn sang trang khác. */
export function LinkButton({ to, children, ...props }: Omit<ComponentProps<typeof Button>, "asChild"> & { to: string }) {
  return <Button asChild {...props}><AppLink to={to}>{children}</AppLink></Button>;
}
