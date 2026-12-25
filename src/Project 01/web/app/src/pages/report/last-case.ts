import { z } from "zod";
import type { Analysis } from "@/api/types";
import { saveProfile } from "@/lib/last-profile";
import { createStored } from "@/lib/stored";
import { caseLine } from "./facts";

const entry = z.object({ id: z.string(), at: z.string(), name: z.string(), line: z.string(), label: z.string(), code: z.string() });
export type SeenCase = z.infer<typeof entry>;

/** Các ca đã mở trên máy này, mới nhất đứng đầu. Trang Hỏi đáp lấy ca đầu tiên để hỏi tiếp. */
export const seenCases = createStored("dnx.cases", z.object({ open: z.string().nullable(), list: z.array(entry) }), { open: null, list: [] });

export function rememberCase(r: Analysis) {
  if (r.status !== "ok") return;
  saveProfile(r.profile);
  const mine: SeenCase = { id: r.case_id, at: new Date().toISOString(), name: r.profile.case_name?.replace(/^Ca \d+:\s*/, "") ?? "", line: caseLine(r.profile), label: r.diagnosis?.label ?? "", code: r.diagnosis?.code ?? "unknown" };
  seenCases.set((s) => {
    const old = s.list.find((c) => c.id === mine.id);
    return { open: mine.id, list: [old ?? mine, ...s.list.filter((c) => c.id !== mine.id && !(c.line === mine.line && c.name === mine.name))].slice(0, 12) };
  });
}
export const detachCase = () => seenCases.set((s) => ({ ...s, open: null }));
