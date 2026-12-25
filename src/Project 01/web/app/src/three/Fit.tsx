import { useThree } from "@react-three/fiber";
import { useLayoutEffect, useRef } from "react";
import { PerspectiveCamera, Vector3 } from "three";
import { useTick } from "./motion";

type FitProps = { points: Vector3[]; dir: readonly [number, number, number]; pad?: readonly [number, number]; /** điểm giữa khung lệch bao nhiêu, phần của nửa khung */ shift?: readonly [number, number] };

/**
 * Đặt máy ảnh theo hướng `dir` sao cho mọi điểm nằm gọn trong khung, chừa lề `pad` (phần của nửa khung: ngang, dọc).
 * Lần đầu và khi khung đổi cỡ thì đặt ngay; khi điểm hoặc hướng đổi thì máy ảnh lướt sang.
 */
export function Fit({ points, dir, pad = [0.12, 0.16], shift = [0, 0] }: FitProps) {
  const camera = useThree((s) => s.camera);
  const width = useThree((s) => s.size.width);
  const height = useThree((s) => s.size.height);
  const invalidate = useThree((s) => s.invalidate);
  const goal = useRef({ size: "", position: new Vector3(), look: new Vector3(), at: new Vector3(), moving: false });
  const [dx, dy, dz] = dir; const [px, py] = pad; const [sx, sy] = shift;

  useLayoutEffect(() => {
    if (!(camera instanceof PerspectiveCamera) || !points.length) return;
    const probe = new PerspectiveCamera(camera.fov, width / height);
    const away = new Vector3(dx, dy, dz).normalize();
    const target = points.reduce((a, p) => a.add(p), new Vector3()).divideScalar(points.length);
    const right = new Vector3(); const up = new Vector3(); const v = new Vector3();
    const tan = Math.tan((camera.fov * Math.PI) / 360); const aspect = width / height;
    let dist = 10;
    for (let round = 0; round < 40; round += 1) {
      probe.position.copy(target).addScaledVector(away, dist);
      probe.lookAt(target);
      probe.updateMatrixWorld();
      right.setFromMatrixColumn(probe.matrixWorld, 0); up.setFromMatrixColumn(probe.matrixWorld, 1);
      let x0 = Infinity; let x1 = -Infinity; let y0 = Infinity; let y1 = -Infinity;
      for (const p of points) {
        v.copy(p).applyMatrix4(probe.matrixWorldInverse);
        const w = Math.max(0.1, -v.z) * tan;
        x0 = Math.min(x0, v.x / (w * aspect)); x1 = Math.max(x1, v.x / (w * aspect)); y0 = Math.min(y0, v.y / w); y1 = Math.max(y1, v.y / w);
      }
      target.addScaledVector(right, ((x0 + x1) / 2 - sx) * dist * tan * aspect * 0.8).addScaledVector(up, ((y0 + y1) / 2 - sy) * dist * tan * 0.8);
      const over = Math.max((x1 - x0) / 2 / (1 - px), (y1 - y0) / 2 / (1 - py));
      dist = Math.min(80, Math.max(0.5, dist * (1 + (over - 1) * 0.7)));
    }
    const g = goal.current;
    g.position.copy(target).addScaledVector(away, dist); g.look.copy(target);
    camera.near = Math.max(0.05, dist / 60); camera.far = dist * 6;
    camera.updateProjectionMatrix();
    const size = `${width}x${height}`;
    if (g.size !== size) {
      g.size = size; g.at.copy(g.look); camera.position.copy(g.position); camera.lookAt(g.at); camera.updateMatrixWorld();
    } else g.moving = true;
    invalidate();
  }, [camera, points, dx, dy, dz, px, py, sx, sy, width, height, invalidate]);

  useTick(({ ease }) => {
    const g = goal.current;
    if (!g.moving) return;
    camera.position.lerp(g.position, ease(3.4)); g.at.lerp(g.look, ease(3.4)); camera.lookAt(g.at);
    camera.updateMatrixWorld(); // nhãn tính vị trí ngay trong khung này
    if (camera.position.distanceToSquared(g.position) < 1e-6) g.moving = false;
  });
  return null;
}
