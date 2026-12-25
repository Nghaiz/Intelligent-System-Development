import { invalidate, useFrame, useThree, type RootState } from "@react-three/fiber";
import { createContext, useContext, useEffect, useRef, useSyncExternalStore } from "react";
import { Ray, Vector2 } from "three";

const query = "(prefers-reduced-motion: reduce)";
const subscribe = (cb: () => void) => {
  const m = matchMedia(query);
  m.addEventListener("change", cb);
  return () => m.removeEventListener("change", cb);
};
export const useReducedMotion = () => useSyncExternalStore(subscribe, () => matchMedia(query).matches);

/** Bật khi người dùng tắt chuyển động: cảnh vẽ đúng một khung cho mỗi lần dữ liệu đổi. */
export const StillContext = createContext(false);

export type Tick = {
  /** giây đã chạy, đứng yên khi cảnh khuất */
  t: number;
  dt: number;
  still: boolean;
  /** hệ số tiến dần tới đích trong khung này với tốc độ `rate` mỗi giây; bằng 1 khi tắt chuyển động */
  ease(rate: number): number;
  state: RootState;
};

/** Chạy trước nhãn (Track dùng ưu tiên 0). Không dùng ưu tiên dương: R3F sẽ thôi tự vẽ. */
export function useTick(fn: (tick: Tick) => void, priority = -1) {
  const still = useContext(StillContext);
  const t = useRef(4);
  useEffect(() => { if (still) invalidate(); }); // tắt chuyển động: mỗi lần dữ liệu đổi vẽ lại đúng một khung
  useFrame((state, delta) => {
    const dt = still ? 0 : Math.min(delta, 1 / 20);
    t.current += dt;
    fn({ t: t.current, dt, still, state, ease: (rate) => (still ? 1 : 1 - Math.exp(-rate * dt)) });
  }, priority);
}

/** Con trỏ trên khung vẽ: `active` là đang rê trong khung, `ray` là tia trong không gian cảnh. */
export function usePointer() {
  const { gl, raycaster, camera } = useThree();
  const ref = useRef({ active: false, ndc: new Vector2(), ray: new Ray(), type: "mouse" });
  useEffect(() => {
    const el = gl.domElement.parentElement ?? gl.domElement;
    const move = (e: PointerEvent) => {
      const box = el.getBoundingClientRect();
      ref.current.active = true;
      ref.current.type = e.pointerType;
      ref.current.ndc.set(((e.clientX - box.left) / box.width) * 2 - 1, 1 - ((e.clientY - box.top) / box.height) * 2);
    };
    const leave = () => { ref.current.active = false; };
    el.addEventListener("pointermove", move, { passive: true });
    el.addEventListener("pointerleave", leave);
    el.addEventListener("pointercancel", leave);
    return () => {
      el.removeEventListener("pointermove", move);
      el.removeEventListener("pointerleave", leave);
      el.removeEventListener("pointercancel", leave);
    };
  }, [gl]);
  const aim = () => {
    raycaster.setFromCamera(ref.current.ndc, camera);
    ref.current.ray.copy(raycaster.ray);
    return ref.current;
  };
  return { ref, aim };
}

/** Số ngẫu nhiên có hạt giống, để cảnh lần nào cũng dựng giống nhau. */
export function seeded(seed = 7) {
  let s = seed;
  return () => {
    s = (s * 16807) % 2147483647;
    return s / 2147483647;
  };
}
export const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));
export const smooth = (a: number, b: number, v: number) => {
  const x = clamp((v - a) / (b - a));
  return x * x * (3 - 2 * x);
};
