import { useState } from "react";
import { useSuggest } from "@/api/hooks";
import type { GraphNode } from "@/api/types";
import { kindName } from "@/three/kinds";
import { Combobox } from "@/ui/combobox";

/** Ô tìm một khái niệm, gợi ý lấy từ toàn đồ thị nên gõ không dấu vẫn ra. */
export function NodeSearch({ label, placeholder, value, name, onChange }: { label: string; placeholder: string; value: string | null; name?: string; onChange: (id: string, node: GraphNode | undefined) => void }) {
  const [q, setQ] = useState("");
  const found = useSuggest(q);
  const list = q.trim().length > 1 ? (found.data ?? []).slice(0, 12) : [];
  return <Combobox label={label} placeholder={placeholder} value={value} selected={value ? name : undefined} onSearch={setQ} onChange={(id) => onChange(id, list.find((n) => n.id === id))} options={list.map((n) => ({ value: n.id, label: n.name, hint: kindName(n.label) }))} className="border-transparent" />;
}
