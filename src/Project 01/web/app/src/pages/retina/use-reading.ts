import { useRef, useState } from "react";
import { ApiError } from "@/api/client";
import { useGradeRetina } from "@/api/hooks";
import type { RetinaResult } from "@/api/types";
import { labelOf } from "./grades";
import { squareOf } from "./square";

const MAX = 8 << 20;
export type Reading = { photo: string; name: string; label: number | null; result?: RetinaResult };

/** Một lượt đọc ảnh: chuẩn bị ảnh nét, gửi cho mô hình, giữ kết quả. Chọn ảnh khác giữa chừng thì bỏ lượt cũ. */
export function useReading() {
  const grade = useGradeRetina();
  const turn = useRef(0);
  const [reading, setReading] = useState<Reading | null>(null);
  const [error, setError] = useState<string | null>(null);

  const read = async (file: Blob, name: string) => {
    const mine = ++turn.current;
    setError(null);
    if (!["image/png", "image/jpeg"].includes(file.type)) { setError("Chỉ nhận ảnh PNG hoặc JPEG."); return; }
    if (file.size > MAX) { setError("Ảnh vượt 8 MB. Chọn ảnh nhỏ hơn."); return; }
    try {
      const photo = await squareOf(file);
      if (mine !== turn.current) return;
      setReading({ photo, name, label: labelOf(name) });
      const [result] = await Promise.all([grade.mutateAsync(file), new Promise((done) => setTimeout(done, 1600))]);
      if (mine === turn.current) setReading({ photo, name, label: labelOf(name), result });
    } catch (e) {
      if (mine !== turn.current) return;
      setReading(null);
      setError(e instanceof ApiError ? e.message : "Không mở được ảnh này. Thử một ảnh khác.");
    }
  };
  const readSample = async (src: string) => {
    try { await read(await (await fetch(src)).blob(), src); } catch { setError("Không tải được ảnh mẫu."); }
  };
  return { reading, error, read, readSample, busy: !!reading && !reading.result };
}
