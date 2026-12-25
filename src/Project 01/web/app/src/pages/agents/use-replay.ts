import { useCallback, useEffect, useState } from "react";
import type { AgentStep } from "@/ui/step-text";

const PACE = 1700, VETO = 3200;

/** Phát lại các bước đã lưu, chậm lại để đọc kịp. `at` là -1 khi chưa chạy, bằng số bước khi đã xong. */
export function useReplay(steps: readonly AgentStep[]) {
  const [at, setAt] = useState(-1);
  const [playing, setPlaying] = useState(false);
  const now = steps[at];
  const skip = now?.status === "skipped";
  useEffect(() => {
    if (!playing) return;
    if (at >= steps.length) { setPlaying(false); return; }
    const t = setTimeout(() => setAt((i) => i + 1), at < 0 || skip ? 0 : now?.status === "veto" ? VETO : PACE);
    return () => clearTimeout(t);
  }, [playing, at, steps.length, now?.status, skip]);
  const play = useCallback(() => { setAt((i) => (i >= steps.length ? -1 : i)); setPlaying(true); }, [steps.length]);
  const pause = useCallback(() => setPlaying(false), []);
  const seek = useCallback((i: number) => { setPlaying(false); setAt(i); }, []);
  const reset = useCallback(() => { setPlaying(false); setAt(-1); }, []);
  return { at, now: skip ? undefined : now, playing, over: at >= steps.length && steps.length > 0, play, pause, seek, reset };
}
export type Replay = ReturnType<typeof useReplay>;
