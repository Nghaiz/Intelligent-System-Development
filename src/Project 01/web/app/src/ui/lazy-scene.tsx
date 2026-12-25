import { useInView } from "motion/react";
import { lazy, useRef, type ComponentType, type ReactNode } from "react";
import { SceneSlot } from "./scene-slot";

const files = import.meta.glob<{ default: ComponentType<never> }>("../three/scenes/*.tsx");

/** Cảnh 3D gọi theo tên tệp. Chưa có tệp thì trả null để trang dùng hình thay thế. Gọi ở ngoài component. */
export function sceneByName<P extends object>(name: string): ComponentType<P> | null {
  const load = files[`../three/scenes/${name}.tsx`];
  return load ? lazy(load as () => Promise<{ default: ComponentType<P> }>) : null;
}

/** Chỗ đặt cảnh 3D ở giữa trang dài: chỉ dựng khi cuộn gần tới, cuộn xa thì tháo, nên mỗi lúc chỉ một khung vẽ chạy. */
export function NearScene({ label, fallback, children, className }: { label: string; fallback?: ReactNode; children: ReactNode; className?: string }) {
  const box = useRef<HTMLDivElement>(null);
  const near = useInView(box, { margin: "240px" });
  return <div ref={box} className={className}>{near ? <SceneSlot label={label} fallback={fallback}>{children}</SceneSlot> : null}</div>;
}
