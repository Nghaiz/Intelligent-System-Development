import { Environment, Lightformer, PerformanceMonitor } from "@react-three/drei";
import { Canvas, useThree } from "@react-three/fiber";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Group, NeutralToneMapping } from "three";
import { cn } from "@/lib/utils";
import { hasWebGL } from "@/viz/has-webgl";
import { clamp, StillContext, useReducedMotion, useTick } from "./motion";

type StageProps = {
  /** mô tả cho trình đọc màn hình */
  label: string;
  /** ảnh trong public/models/still, hiện khi máy không có WebGL */
  still?: string;
  /** hình phẳng vẽ đúng số liệu, thay cho ảnh khi máy không có WebGL */
  flat?: ReactNode;
  children: ReactNode;
  fov?: number;
  camera?: [number, number, number];
  /** nửa bề rộng vùng nhận bóng */
  span?: number;
  /** màu nền khối, dùng làm ánh sáng hắt từ dưới lên */
  bounce?: string;
  sun?: [number, number, number];
  /** độ sáng chung; 1 là nắng đầy, vật tông sáng dùng khoảng 0,8 để màu không gắt */
  light?: number;
  /** nhãn HTML đặt trên khung vẽ, xem pins.tsx */
  overlay?: ReactNode;
  className?: string;
  onMissed?: () => void;
};

const base = () => import.meta.env.BASE_URL;

/** Khung vẽ dùng chung: nền trong suốt, ánh sáng ban ngày, tự dừng khi khuất, tự giảm nét khi máy chậm. */
export function Stage({ label, still, flat, children, fov = 34, camera = [0, 0, 12], span = 6, bounce = "#ffffff", sun = [4, 8, 6], light = 0.8, overlay, className, onMissed }: StageProps) {
  const host = useRef<HTMLDivElement>(null);
  const [seen, setSeen] = useState(true);
  const [dpr, setDpr] = useState(1.75);
  const calm = useReducedMotion();

  useEffect(() => {
    if (!host.current) return;
    const io = new IntersectionObserver(([e]) => setSeen(e?.isIntersecting ?? true), { rootMargin: "80px" });
    io.observe(host.current);
    return () => io.disconnect();
  }, []);

  return (
    <div ref={host} className={cn("relative size-full select-none", className)}>
      {hasWebGL() ? (
        <><Canvas
          aria-label={label}
          role="img"
          dpr={[1, dpr]}
          shadows="percentage"
          frameloop={!seen ? "never" : calm ? "demand" : "always"}
          camera={{ fov, position: camera, near: 0.1, far: 80 }}
          gl={{ alpha: true, antialias: true, toneMapping: NeutralToneMapping, toneMappingExposure: 1 }}
          onPointerMissed={onMissed}
          style={{ touchAction: "pan-y" }}
        >
          <StillContext value={calm}>
            <PerformanceMonitor onDecline={() => setDpr((d) => Math.max(1, d - 0.4))}>
              <Daylight span={span} bounce={bounce} sun={sun} light={light} />
              {children}
            </PerformanceMonitor>
          </StillContext>
        </Canvas>
        {overlay && <div className="pointer-events-none absolute inset-0 isolate @container overflow-hidden">{overlay}</div>}</>
      ) : flat ? <div role="img" aria-label={label} className="size-full">{flat}</div> : (
        <img src={`${base()}models/still/${still}.webp`} alt={label} className="size-full object-contain" />
      )}
    </div>
  );
}

/** Trời sáng: một nắng có bóng mềm, vòm trời, và mấy tấm sáng lớn để bề mặt mờ có chuyển sắc. */
function Daylight({ span, bounce, sun, light }: { span: number; bounce: string; light: number; sun: [number, number, number] }) {
  return (
    <>
      <hemisphereLight args={["#ffffff", bounce, 1.15 * light]} />
      <directionalLight
        position={sun} intensity={2.1 * light} color="#fff6ea" castShadow
        shadow-mapSize={[2048, 2048]} shadow-radius={5} shadow-normalBias={0.03} shadow-bias={-0.0004}
        shadow-camera-left={-span} shadow-camera-right={span} shadow-camera-top={span} shadow-camera-bottom={-span}
        shadow-camera-near={0.5} shadow-camera-far={40}
      />
      <Environment resolution={128} frames={1} environmentIntensity={0.55 * light}>
        <color attach="background" args={["#e9f0f6"]} />
        <Lightformer form="rect" intensity={2.4} position={[0, 6, 2]} scale={[9, 7, 1]} target={[0, 0, 0]} />
        <Lightformer form="rect" intensity={1.6} position={[-7, 1.5, 3]} scale={[4, 7, 1]} target={[0, 0, 0]} />
        <Lightformer form="circle" intensity={1.8} position={[6, 2, 5]} scale={3.5} target={[0, 0, 0]} color="#fff1dd" />
        <Lightformer form="rect" intensity={0.8} position={[0, -5, 0]} scale={[10, 10, 1]} target={[0, 0, 0]} color={bounce} />
      </Environment>
    </>
  );
}

type TurnProps = {
  children: ReactNode;
  yaw?: number;
  pitch?: number;
  /** giới hạn góc kéo quanh trục đứng; Infinity là xoay tròn */
  yawRange?: number;
  pitchRange?: number;
  /** vòng mỗi giây khi để yên */
  drift?: number;
  /** đu đưa nhẹ khi để yên, tính bằng radian */
  sway?: number;
  enabled?: boolean;
};

/** Kéo ngang để xoay, có quán tính; vuốt dọc trên điện thoại vẫn cuộn trang. */
export function Turntable({ children, yaw = 0, pitch = 0, yawRange = Infinity, pitchRange = 0.45, drift = 0, sway = 0, enabled = true }: TurnProps) {
  const group = useRef<Group>(null);
  const { gl, invalidate } = useThree();
  const s = useRef({ yaw: 0, pitch: 0, vy: 0, vp: 0, down: false, spin: 0, idle: 1 });

  useEffect(() => {
    if (!enabled) return;
    const el = gl.domElement;
    let x = 0; let y = 0; let id = -1;
    const down = (e: PointerEvent) => {
      if (e.button !== 0) return;
      id = e.pointerId; x = e.clientX; y = e.clientY;
      s.current.down = true; s.current.vy = 0; s.current.vp = 0;
      el.style.cursor = "grabbing";
    };
    const move = (e: PointerEvent) => {
      if (e.pointerId !== id) return;
      const k = 5.2 / Math.max(420, el.clientWidth);
      s.current.vy = (e.clientX - x) * k; s.current.vp = (e.clientY - y) * k;
      s.current.yaw += s.current.vy; s.current.pitch += s.current.vp;
      x = e.clientX; y = e.clientY;
      invalidate();
    };
    const up = (e: PointerEvent) => {
      if (e.pointerId !== id) return;
      id = -1; s.current.down = false; el.style.cursor = "grab";
    };
    el.style.cursor = "grab";
    el.addEventListener("pointerdown", down);
    addEventListener("pointermove", move);
    addEventListener("pointerup", up);
    addEventListener("pointercancel", up);
    return () => {
      el.style.cursor = "";
      el.removeEventListener("pointerdown", down);
      removeEventListener("pointermove", move);
      removeEventListener("pointerup", up);
      removeEventListener("pointercancel", up);
    };
  }, [enabled, gl, invalidate]);

  useTick(({ t, dt, ease, still }) => {
    const o = s.current;
    if (!o.down) {
      o.yaw += o.vy; o.pitch += o.vp;
      const f = still ? 0 : Math.exp(-4.5 * dt);
      o.vy *= f; o.vp *= f;
      if (Number.isFinite(yawRange)) o.yaw += (clamp(o.yaw, -yawRange, yawRange) - o.yaw) * ease(9);
      o.pitch += (clamp(o.pitch, -pitchRange, pitchRange) - o.pitch) * ease(9);
    }
    o.idle += ((o.down ? 0 : 1) - o.idle) * ease(1.5);
    o.spin += drift * Math.PI * 2 * dt * o.idle;
    if (group.current) group.current.rotation.set(pitch + o.pitch, yaw + o.yaw + o.spin + (still ? 0 : Math.sin(t * 0.45) * sway * o.idle), 0, "XYZ");
  });
  return <group ref={group}>{children}</group>;
}

/** Bóng đổ xuống một mặt phẳng vô hình, không có viền. */
export function Ground({ y = 0, size = 30, opacity = 0.16, color = "#17202e" }: { y?: number; size?: number; opacity?: number; color?: string }) {
  return (
    <mesh rotation-x={-Math.PI / 2} position-y={y} receiveShadow>
      <planeGeometry args={[size, size]} />
      <shadowMaterial transparent opacity={opacity} color={color} depthWrite={false} />
    </mesh>
  );
}
