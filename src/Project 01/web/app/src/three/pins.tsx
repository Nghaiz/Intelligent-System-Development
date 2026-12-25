import { useFrame, type ThreeElements } from "@react-three/fiber";
import { useCallback, useRef, useState, type ReactNode } from "react";
import { PerspectiveCamera, Vector3, type Group } from "three";

/** Nhãn HTML bám theo vật 3D. Nhãn nằm ngoài Canvas (prop `overlay` của Stage), trong Canvas chỉ có `Track` báo vị trí. */
export type Pins = Map<string, HTMLElement>;
export const usePins = (): Pins => useState(() => new Map<string, HTMLElement>())[0];

export function Pin({ pins, id, children, className }: { pins: Pins; id: string; children: ReactNode; className?: string }) {
  const bind = useCallback((el: HTMLDivElement | null) => {
    if (!el) return;
    pins.set(id, el);
    return () => { if (pins.get(id) === el) pins.delete(id); };
  }, [pins, id]);
  return <div ref={bind} className={className} style={{ position: "absolute", left: 0, top: 0, visibility: "hidden", willChange: "transform" }}>{children}</div>;
}

const at = new Vector3();
type TrackProps = Omit<ThreeElements["group"], "id"> & {
  pins: Pins;
  id: string;
  /** bán kính vật trong cảnh; bán kính trên màn hình có ở biến CSS --r của nhãn */
  r?: number;
  shown?: boolean;
  /** giữ trọn nhãn trong khung khi vật ở sát mép */
  keep?: boolean;
};
/** Đặt cạnh vật cần gắn nhãn. Vật gần máy ảnh thì nhãn nằm trên. */
export function Track({ pins, id, r = 0, shown = true, keep = false, ...group }: TrackProps) {
  const ref = useRef<Group>(null);
  const half = useRef({ text: "", w: 0 });
  useFrame(({ camera, size }) => {
    const el = pins.get(id);
    if (!el || !ref.current || !(camera instanceof PerspectiveCamera)) return;
    ref.current.getWorldPosition(at);
    const dist = at.distanceTo(camera.position);
    const scale = r ? ref.current.matrixWorld.getMaxScaleOnAxis() : 0;
    at.project(camera);
    const ok = shown && at.z < 1 && Math.abs(at.x) < 1.25 && Math.abs(at.y) < 1.25;
    el.style.visibility = ok ? "visible" : "hidden";
    if (!ok) return;
    if (r) el.style.setProperty("--r", `${((r * scale * size.height) / (2 * Math.tan((camera.fov * Math.PI) / 360) * dist)).toFixed(1)}px`);
    let x = ((at.x + 1) / 2) * size.width;
    if (keep) {
      const text = el.textContent ?? "";
      if (half.current.text !== text) half.current = { text, w: el.offsetWidth / 2 + 6 };
      x = Math.min(size.width - half.current.w, Math.max(half.current.w, x));
    }
    el.style.transform = `translate3d(${x.toFixed(1)}px, ${((1 - at.y) / 2 * size.height).toFixed(1)}px, 0) translate(-50%, -50%)`;
    el.style.zIndex = String(Math.round((1 - at.z) * 1e5) % 1e6);
  });
  return <group ref={ref} {...group} />;
}
