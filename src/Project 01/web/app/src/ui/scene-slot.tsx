import { Component, Suspense, type ReactNode } from "react";
import { Loading } from "./states";

/**
 * Chỗ đặt cảnh 3D: bọc Suspense và lỗi riêng, nên cảnh hỏng thì trang vẫn dùng được.
 * `label` mô tả hình cho máy đọc màn hình. `fallback` là hình tĩnh khi cảnh lỗi.
 */
export class SceneSlot extends Component<{ label: string; children: ReactNode; fallback?: ReactNode; loading?: ReactNode }, { broken: boolean }> {
  state = { broken: false };
  static getDerivedStateFromError() { return { broken: true }; }
  componentDidCatch(error: unknown) { console.warn("Cảnh 3D dừng", error); }
  render() {
    const { label, children, fallback = null, loading } = this.props;
    return (
      <div role="group" aria-label={label} className="absolute inset-0">
        {this.state.broken ? fallback : <Suspense fallback={loading ?? fallback ?? <Loading label="Đang dựng hình" className="h-full" />}>{children}</Suspense>}
      </div>
    );
  }
}
