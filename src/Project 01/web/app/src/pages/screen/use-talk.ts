import { useState } from "react";
import { useScreenNext } from "@/api/hooks";

export type Said = { feature: string; name: string; label: string; before: number; value: number };

const newId = () => crypto.randomUUID().replaceAll("-", "");

/** Cuộc hỏi: câu trả lời tới đâu, máy chủ chọn câu kế tới đó. Lùi lại một câu thì bỏ đúng câu cuối. */
export function useTalk() {
  const [session, setSession] = useState(newId);
  const [said, setSaid] = useState<Said[]>([]);
  const query = useScreenNext(Object.fromEntries(said.map((s) => [s.feature, s.value])), session);
  const now = query.data;
  const waiting = query.isPlaceholderData || query.isPending;
  const reply = (value: number, label: string) => {
    if (!now?.feature || waiting) return;
    const { feature } = now;
    setSaid((list) => [...list, { feature, name: now.labels[feature] ?? feature, label, value, before: now.prob ?? 0 }]);
  };
  return {
    query, now, said, waiting, reply,
    back: () => { if (!waiting) setSaid((list) => list.slice(0, -1)); },
    restart: () => { setSaid([]); setSession(newId()); },
  };
}
export type Talk = ReturnType<typeof useTalk>;
